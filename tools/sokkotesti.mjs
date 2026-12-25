// Sokkotesti (Patrik 25.12.2026): otetaan valmiista Veron päätöksistä auto, piilotetaan verotusarvo, veroprosentti ja autovero,
// lasketaan ne sivun omilla lähteillä (moottori, aiemmat päätökset, Traficom-CO2) ja verrataan päätökseen. Vain luku.
//   node tools/sokkotesti.mjs [siemen] [alku]   (yksi arvottu auto yksityiskohtaisesti + yhteenveto kaikista alku-päivän jälkeisistä)
// Rehellisyys: vertailuun käytetään vain ennen päätöspäivää tehtyjä päätöksiä; moottorin taulukot on rakennettu 31.10.2026 asti, joten alku >= 1.11.2026.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { makeNormalizer, fuelClass, driveClass } from "./valuation.mjs";
import { loadVero, tier1b } from "./vero-data.mjs";
import { loadEngine } from "../scripts/engine.mjs";
import { fiMarket, loadNettiauto } from "../scripts/nettiauto-match.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const N = makeNormalizer(read("data/model_alias.json"));
const SEED = +process.argv[2] || 1, FROM = process.argv[3] || "2026-11-01";
const VD = loadVero(ROOT, N, ["ha", "pa"]);
const RD = Date;
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [RD.parse(FROM)])); } static now() { return RD.parse(FROM); } };
const X = loadEngine(ROOT), M = X.M();
let NA = null; try { NA = loadNettiauto(ROOT); } catch (_) {}

const rows = [];
for (const f of fs.readdirSync(path.join(ROOT, "data/vero")).filter((f) => /^\d{4}_(ha|pa)\.json\.gz$/.test(f)))
  for (const sh of JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "data/vero", f)))).sheets) {
    const H = sh.header, i = (h) => H.indexOf(h);
    if (i("Merkki") < 0 || i("Verotusarvo") < 0) continue;
    for (const r of sh.rows) {
      const d = (v) => String(v).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
      const c = { make: String(r[i("Merkki")]), model: String(r[i("Malli")]), cc: +r[i("Cm3")] || 0, fuelTxt: String(r[i("Käyttövoima")]), body: r[i("Korimalli")], drive: r[i("Vetotapa")], kw: +r[i("Kw")] || 0,
        dec: d(r[i("Päätöspäivä")]), reg: d(r[i("Ensirekisteröintipäivä")]), km: (+r[i("Ajokm/1000")] || 0) * 1000, V: +r[i("Verotusarvo")], p: +r[i("Veroprosentti")], tax: +r[i("Autovero")] };
      if (c.dec >= FROM && /^\d{4}-/.test(c.reg) && c.V > 500) rows.push(c);
    }
  }

function predict(c) {
  const s = c.fuelTxt.toLowerCase(), ev = s === "sähkö", hyb = / ja sähkö/.test(s), die = /diesel/.test(s);
  const ptype = ev ? "E" : hyb ? (die ? "HD" : "HB") : die ? "D" : "B";
  const fuel = ev ? "sähkö" : hyb ? "hybrid" : die ? "diesel" : "bensiini";
  const fu = ev ? "Sähkö" : hyb ? "Hybridi" : die ? "Diesel" : "Bensiini";
  const mk = c.make.toUpperCase(), md = c.model.toUpperCase(), wltp = c.reg >= "2018-09-01";
  // Veroprosentti: sähkö 0-taulukko, ennen 2008 ikäluokka, muuten Traficom-CO2 -> verotaulukko
  let p = null, co2 = null, pSrc = "";
  if (!ev && c.reg < "2008-01-01") { const e = M.estimate({ reg: c.reg, co2: 0, make: mk, model: md, kw: c.kw, km: c.km, cc: c.cc }); p = e.p; pSrc = e.pSource; }
  else {
    if (!ev) { const l = X.lookupCo2(mk, md, c.kw, c.reg, ptype, c.cc); if (l && !l.none) { const list = l.choose ? l.choose.map((x) => x.v).sort((a, b) => a - b) : null; co2 = list ? list[list.length >> 1] : l.v; } }
    if (ev || co2 != null) { const r = M.rate(c.reg, co2 || 0, wltp, ev); if (r && r.p != null) { p = r.p; pSrc = ev ? "sähköauto" : "Traficom CO2 " + co2 + " g/km"; } }
  }
  // Verotusarvo kuten yöajossa: >= 5 tuoretta päätöstä sellaisenaan, muuten moottori + aiemmat päätökset
  const E = M.estimate({ reg: c.reg, co2: 100, wltp, ev: false, make: mk, model: md, kw: c.kw, km: c.km, fu, cc: c.cc });
  const B = tier1b({ make: c.make, model: c.model, reg: c.reg, km: c.km, fuel, drive: /neliveto/i.test(c.drive || "") ? "awd" : "fwd", kw: c.kw }, VD, { N, fuelClass, driveClass, now: c.dec, before: c.dec });
  const e = E && !E.error && E.V > 0 ? E : null, b = B && B.n >= 1 && B.V > 0 ? B : null;
  let V = null, how = "";
  if (b && b.n >= 5 && b.last12) { V = b.V; how = "tuoreet päätökset (" + b.n + ")"; }
  else if (e && b && (e.n || 0) >= 3) { const a = 1 / Math.max(e.s || 0.3, 0.04) ** 2, w = 1 / b.s ** 2; V = Math.exp((a * Math.log(e.V) + w * Math.log(b.V)) / (a + w)); how = "moottori (" + e.n + ") + aiemmat päätökset (" + b.n + ")"; }
  else if (e) { V = e.V; how = "moottori (" + (e.n || 0) + " päätöstä)"; }
  else if (b) { V = b.V; how = "aiemmat päätökset (" + b.n + ")"; }
  return { V, p, co2, pSrc, how, engine: e && e.V, recent: b && b.V };
}

const res = rows.map((c) => ({ c, x: predict(c) }));
const eur = (v) => (v == null ? "–" : Math.round(v).toLocaleString("fi-FI") + " €");
const diff = (a, b) => (a == null || !(b > 0) ? "" : " (" + (a >= b ? "+" : "") + ((a / b - 1) * 100).toFixed(1) + " %)");

// Arvottu esimerkkiauto (siemenluku, toistettava): polttomoottori, vero > 0, laskettavissa
const can = res.filter((r) => r.c.tax > 0 && r.x.V && r.x.p != null);
let h = SEED; h = (h * 2654435761) % 4294967296;
const { c, x } = can[h % can.length];
let na = null; try { na = NA && fiMarket(NA.by || NA, { make: c.make, model: c.model, fuel: c.fuelTxt, year: +c.reg.slice(0, 4), km: c.km, hp: Math.round(c.kw / 0.7355), p: c.p }); } catch (_) {}
console.log("ARVOTTU AUTO (siemen " + SEED + ")");
console.log(`${c.make} ${c.model}, ${c.cc} cm³, ${c.kw} kW, ${c.fuelTxt}, ${c.drive || "?"}, ${c.body || "?"}, ensirek. ${c.reg}, ${c.km} km, päätös ${c.dec}`);
console.log("Verotusarvo   laskuri", eur(x.V), "· päätös", eur(c.V) + diff(x.V, c.V), "·", x.how);
console.log("Veroprosentti laskuri", x.p, "% · päätös", c.p, "% ·", x.pSrc);
console.log("Autovero      laskuri", eur(x.V * x.p / 100), "· päätös", eur(c.tax) + diff(x.V * x.p / 100, c.tax));
if (na) console.log("Lisälähde Nettiauto (pyyntihinta, ei verotusarvo):", eur(na.med), "n =", na.n);

const med = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
const stat = (name, list) => {
  if (!list.length) return;
  const eV = list.map((r) => Math.abs(r.x.V / r.c.V - 1)), t = list.filter((r) => r.c.tax > 0 && r.x.p != null), eT = t.map((r) => Math.abs(r.x.V * r.x.p / 100 - r.c.tax)), rT = t.map((r) => Math.abs(r.x.V * r.x.p / 100 / r.c.tax - 1));
  const pct = (a, k) => Math.round(100 * a.filter((v) => v <= k).length / a.length);
  console.log(name.padEnd(26), "n", String(list.length).padStart(5), "· arvon mediaanivirhe", (med(eV) * 100).toFixed(1), "% (±10 %:", pct(eV, 0.1) + " %)",
    t.length ? "· veron mediaanivirhe " + Math.round(med(eT)) + " € / " + (med(rT) * 100).toFixed(1) + " % (±10 %: " + pct(rT, 0.1) + " %, ±25 %: " + pct(rT, 0.25) + " %) n " + t.length : "");
};
const ok = res.filter((r) => r.x.V);
console.log(`\nKAIKKI päätökset ${FROM} – ${VD.end}: ${res.length}, laskettiin ${ok.length}, veroprosentti puuttui ${ok.filter((r) => r.x.p == null).length}`);
stat("Kaikki", ok);
stat("2018– autot", ok.filter((r) => r.c.reg >= "2018"));
stat("2008–2017", ok.filter((r) => r.c.reg >= "2008" && r.c.reg < "2018"));
stat("Ennen 2008", ok.filter((r) => r.c.reg < "2008"));
stat("Tuoreet päätökset >= 5", ok.filter((r) => r.x.how.startsWith("tuoreet")));
stat("Harvinaiset (< 5 tuoretta)", ok.filter((r) => !r.x.how.startsWith("tuoreet")));
const P = ok.filter((r) => r.c.tax > 0 && r.x.p != null);
for (const [n, l] of [["2008 ja uudemmat", P.filter((r) => r.c.reg >= "2008")], ["ennen 2008", P.filter((r) => r.c.reg < "2008")]])
  console.log("Veroprosentti " + n + ": n", l.length, "· ±1 %-yks:", Math.round(100 * l.filter((r) => Math.abs(r.x.p - r.c.p) <= 1).length / l.length), "% · ±3 %-yks:", Math.round(100 * l.filter((r) => Math.abs(r.x.p - r.c.p) <= 3).length / l.length), "% · mediaaniero", med(l.map((r) => Math.abs(r.x.p - r.c.p))).toFixed(1), "%-yks");
