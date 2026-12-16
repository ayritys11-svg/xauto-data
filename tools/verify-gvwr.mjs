// Kertaluonteinen kokonaismassataulukon (config/kokonaismassa.json) tarkistus (Patrik 15.12.2026). Ajetaan GitHub Actionsissa
// (.github/workflows/verify-gvwr.yml, workflow_dispatch), jossa NHTSA vPIC on tavoitettavissa. Maksuton, ei avaimia.
//
// Mitä tarkistetaan (rehellisesti, lähteiden rajoissa):
//   1) NHTSA vPIC: sivun autojen VIN-dekoodauksen GVWR on painoLUOKKA (esim. "Class 2E: 6,001 - 7,000 lb (2,722 - 3,175 kg)"), ei tarkka kilttiarvo.
//      Saman mallin (ja vuosirajan) VIN-luokkien yhdiste on NHTSA:n vahvistama kaista. Taulukon väli [min, max] hyväksytään, jos se mahtuu kaistaan (±tol).
//      Jos osuu osittain, väli rajataan kaistaan; jos ei osu lainkaan, väli korvataan kaistalla. Luokkatieto tulee repon välimuistista
//      (data/vin_cache.json) ja --verkko-tilassa lisäksi suoraan vPIC:stä (enintään --max-vin VIN:ää, ei kirjoita välimuistia).
//   2) EPA Test Car List (data/epa_etw.json): testipaino − 300 lb = ajopaino; kokonaismassan pitää olla ajopainoa suurempi mutta ei kohtuuttoman paljon
//      (uskottavuustarkistus). EPA ei kerro GVWR:ää, joten se EI koskaan muuta arvoa eikä riitä yksin "vahvistetuksi".
//   Valmistajan tyyppikilven tarkkaa kg-lukua kumpikaan lähde ei anna: vahvistettu = "NHTSA-luokan sisällä", ei "kilvestä luettu".
// Käyttö:
//   node tools/verify-gvwr.mjs [--verkko] [--max-vin 400] [--apply] [--root .]
//   --apply kirjoittaa config/kokonaismassa.json:iin lähteet (`lahteet`-kartta) ja rajaa ristiriitaiset välit; raportti aina data/gvwr_tarkistus.json.
import fs from "node:fs";
import path from "node:path";

const A = process.argv.slice(2), has = (f) => A.includes(f), val = (f, d) => { const i = A.indexOf(f); return i >= 0 && A[i + 1] ? A[i + 1] : d; };
const ROOT = path.resolve(val("--root", "."));
const NET = has("--verkko"), APPLY = has("--apply"), MAXVIN = +val("--max-vin", 400), TOL = 100, LB = 0.45359237;
const today = new Date().toISOString().slice(0, 10);
const up = (s) => String(s || "").toUpperCase().trim();
const z = (s) => up(s).replace(/[^A-Z0-9]/g, "");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

// NHTSA GVWR-teksti → [kg_min, kg_max] (sama tulkinta kuin scripts/vehicle-class.mjs gvwrRange)
export function gvwrRange(s) {
  const m = String(s || "").match(/\(([\d,]+)\s*-\s*([\d,]+)\s*kg\)/i);
  if (m) return [+m[1].replace(/,/g, ""), +m[2].replace(/,/g, "")];
  const o = String(s || "").match(/([\d,]+)\s*lb\s*or less/i);
  if (o) return [0, Math.round(+o[1].replace(/,/g, "") * LB)];
  const g = String(s || "").match(/(?:Class 8|more than|over)\s*([\d,]+)/i);
  if (g) return [Math.round(+g[1].replace(/,/g, "") * LB), 99999];
  return null;
}
// Taulukkoavain MERKKI|MALLI[|vuosiraja] vs. auto (sama sääntö kuin scripts/verotusarvo.mjs gvwrFor)
export function rowMatches(key, make, model, year) {
  const [m1, m2, yr] = key.split("|"), mk = up(make), md = up(model);
  if (!(m1 === mk || (m1 === "DODGE" && mk === "RAM") || (m1 === "RAM" && mk === "DODGE"))) return false;
  if (!(md === m2 || md.indexOf(m2 + " ") === 0 || md.replace(/[\s-]/g, "") === m2.replace(/[\s-]/g, ""))) return false;
  if (yr) { const [a, b] = yr.split("-").map((x) => (x ? +x : null)); if ((a && year < a) || (b && year > b)) return false; }
  return true;
}
// Rivin tarkistus annetuista todisteista. cls = [[lo,hi], ...] NHTSA-luokat; curb = { lo, hi } kg tai null. Palauttaa { status, lo, hi, ... }
export function judge(range, cls, curb) {
  let [lo, hi] = range, status, note = "";
  if (cls.length) {
    const cl = Math.min(...cls.map((c) => c[0])), ch = Math.max(...cls.map((c) => c[1]));
    if (lo >= cl - TOL && hi <= ch + TOL) status = "vahvistettu-luokka";
    else if (cls.length < 2) { status = "ristiriita-ei-muutettu"; note = `vain ${cls.length} VIN, luokka ${cl}–${ch} kg ei osu; ei muutettu`; }
    else if (Math.min(hi, ch + TOL) >= Math.max(lo, cl - TOL)) { lo = Math.max(lo, cl); hi = Math.min(hi, ch + TOL); status = "rajattu"; note = `rajattu NHTSA-luokkaan ${cl}–${ch} kg`; }
    else { lo = cl; hi = Math.min(ch, cl + 1500); status = "korvattu"; note = `ei osunut NHTSA-luokkaan ${cl}–${ch} kg, korvattu luokalla`; }
  } else status = "ei-vahvistettu";
  let epa = null;
  if (curb) {
    // GVWR > ajopaino (+ vähintään ~250 kg kantavuus) ja enintään ajopaino + ~1 800 kg (henkilöautot, maasturit, kevyet pickupit)
    epa = hi >= curb.lo + 250 && lo <= curb.hi + 1800 ? "uskottava" : "ristiriita";
  }
  return { status, lo, hi, note, epa };
}

const T = read("config/kokonaismassa.json"), rows = Object.entries(T.mallit);
const L = read("data/listings.json").cars || [];
let VC = {}; try { VC = read("data/vin_cache.json"); } catch (e) {}
let E = null; try { E = read("data/epa_etw.json"); } catch (e) {}

// VIN:t malleittain
const byRow = new Map(rows.map(([k]) => [k, []]));
for (const c of L) { if (!c.vin) continue; for (const [k] of rows) if (rowMatches(k, c.make, c.model, +c.year)) byRow.get(k).push(c.vin); }
// Verkosta puuttuvat luokat (vain --verkko): NHTSA vPIC DecodeVINValuesBatch, ei kirjoita välimuistia
const NEW = {};
if (NET) {
  const need = [...new Set([...byRow.values()].flat())].filter((v) => !(VC[v] && VC[v].GVWR)).slice(0, MAXVIN);
  for (let i = 0; i < need.length; i += 50) {
    const b = need.slice(i, i + 50);
    try {
      const r = await fetch("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVINValuesBatch/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "User-Agent": "xauto-data/1.0 (+https://github.com/ayritys11-svg/xauto-data)" }, body: "format=json&data=" + encodeURIComponent(b.join(";")), signal: AbortSignal.timeout(30000) });
      if (!r.ok) { console.log("vPIC HTTP", r.status); break; }
      for (const x of (await r.json()).Results || []) if (x.VIN && x.GVWR) NEW[x.VIN] = x.GVWR;
    } catch (e) { console.log("vPIC-haku epäonnistui:", e.message); break; }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log("vPIC: haettu", Object.keys(NEW).length, "uutta GVWR-luokkaa,", need.length, "VIN:ää yritetty");
}

const report = { at: today, verkko: NET, rivit: [], yhteenveto: {} };
const out = JSON.parse(JSON.stringify(T)); out.lahteet = { ...(T.lahteet || {}) };
for (const [k, range] of rows) {
  // Patrikin antamat haarukat (16.12.2026) ovat voimassa: työkalu ei kirjoita niitä yli eikä rajaa niitä
  if (T.lahteet && T.lahteet[k] && T.lahteet[k].src === "Patrikin antama") { report.rivit.push({ avain: k, vanha: range, uusi: range, tila: "vahvistettu-patrik", vin: 0, luokkia: 0, luokat: [], epaAjopaino: null, epa: null }); continue; }
  const vins = byRow.get(k), cls = [], names = new Set();
  for (const v of vins) { const g = (VC[v] && VC[v].GVWR) || NEW[v], r = gvwrRange(g); if (r && r[1] < 99999) { cls.push(r); names.add(String(g).replace(/^Class\s+/i, "").slice(0, 60)); } }
  // EPA: ajopaino ≈ (testipaino − 300 lb) kg:ksi, mallin kaikki rivit taulukon vuosirajan sisällä
  const [m1, m2, yr] = k.split("|"); let curb = null;
  const D = E && E.d && E.d[m1 === "RAM" ? "DODGE" : m1];
  if (D) {
    const [a, b] = (yr || "").split("-").map((x) => (x ? +x : null)); let lo = Infinity, hi = 0;
    for (const [em, rs] of Object.entries(D)) if (z(em).indexOf(z(m2)) === 0) for (const r of rs) if ((!a || r[0] >= a) && (!b || r[0] <= b)) { lo = Math.min(lo, r[1]); hi = Math.max(hi, r[2]); }
    if (hi) curb = { lo: Math.round((lo - 300) * LB), hi: Math.round((hi - 300) * LB) };
  }
  const j = judge(range, cls, curb);
  const src = j.status === "ei-vahvistettu" ? "ei vahvistettu (Clauden arvio" + (curb ? "; EPA-ajopaino " + curb.lo + "–" + curb.hi + " kg: " + j.epa : "") + ")"
    : "NHTSA vPIC" + (curb ? "/EPA" : "") + " (GVWR-luokka" + (j.status === "vahvistettu-luokka" ? ", väli mahtuu luokkaan" : ", " + j.note) + ")";
  report.rivit.push({ avain: k, vanha: range, uusi: [j.lo, j.hi], tila: j.status, vin: vins.length, luokkia: cls.length, luokat: [...names].slice(0, 4), epaAjopaino: curb, epa: j.epa });
  out.lahteet[k] = { src: j.status === "ei-vahvistettu" ? "ei vahvistettu" : j.status === "ristiriita-ei-muutettu" ? "ristiriita (ei muutettu)" : curb ? "NHTSA/EPA" : "NHTSA", tila: j.status, luokka: [...names].slice(0, 2), vin: cls.length, ...(j.epa ? { epa: j.epa } : {}), tark: today };
  if (APPLY && (j.status === "rajattu" || j.status === "korvattu")) out.mallit[k] = [j.lo, j.hi];
  void src;
}
for (const r of report.rivit) report.yhteenveto[r.tila] = (report.yhteenveto[r.tila] || 0) + 1;
report.yhteenveto.epaRistiriita = report.rivit.filter((r) => r.epa === "ristiriita").length;
console.log("Kokonaismassataulukko (", rows.length, "riviä ):", JSON.stringify(report.yhteenveto));
for (const r of report.rivit) if (r.tila !== "vahvistettu-luokka" && r.tila !== "ei-vahvistettu" || r.epa === "ristiriita") console.log(" -", r.avain, r.vanha.join("–"), "→", r.uusi.join("–"), r.tila, r.epa === "ristiriita" ? "(EPA-ristiriita)" : "", r.luokat.join(" | "));
fs.writeFileSync(path.join(ROOT, "data/gvwr_tarkistus.json"), JSON.stringify(report, null, 1));
if (APPLY) {
  out._lahteet = "Tarkistus " + today + " (tools/verify-gvwr.mjs): lahteet[avain] kertoo, mihin rivi perustuu. tila vahvistettu-luokka = väli mahtuu NHTSA vPIC:n GVWR-luokkien kaistaan (luokka on painoväli, EI tyyppikilven tarkka luku); rajattu/korvattu = ristiriitainen väli korjattu luokkaan; ei-vahvistettu = ei NHTSA-luokkaa saatavilla, arvo on edelleen Clauden arvio. EPA-testipaino on vain uskottavuustarkistus.";
  fs.writeFileSync(path.join(ROOT, "config/kokonaismassa.json"), JSON.stringify(out, null, 2) + "\n");
  console.log("Kirjoitettu config/kokonaismassa.json ja data/gvwr_tarkistus.json");
}
