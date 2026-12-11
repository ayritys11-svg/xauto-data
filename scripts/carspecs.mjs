// CarSpecsAPI: auton valmistajan ilmoittama kokonaismassa (fullWeightKg) autoveron massataulukkoon (Patrik 10.12.2026).
// Miksi: NHTSA vPIC antaa vain GVWR-painoluokan (esim. Class 1D 2 268–2 722 kg). Luokan leveys (≈ 450 kg) on ≈ 50 g/km CO2:ta ja
// useita prosenttiyksiköitä autoveroa. CarSpecsAPI kertoo versiokohtaisen kokonaismassan, joten haarukka kapenee.
//
// Rajapinta (virallinen dokumentaatio https://carspecsapi.com/docs, tarkistettu 11.12.2026; carspecsapi.pages.dev on vanha kopio,
// jonka osoite api.carspecsapi.com ei toimi: yöajo 11.12. "fetch failed"):
//   https://carspecsapi.com/api/v2, otsikko X-API-Key, vastaus { success, data, meta }. Ei hakuparametreja, vain polkuja:
//   GET /cars/makes → [{id,name}]  GET /cars/makes/{id}/models → [{id,name}]  GET /cars/models/{id}/generations → [{id,name,yearFrom,yearTo}]
//   GET /cars/generations/{id}/trims → [{id,trim,...}]  GET /cars/trims/{id} → { fullWeightKg (= kokonaismassa), curbWeightKg, ... }
//   Id:t voivat olla merkkijonoja. yearTo puuttuu tuotannossa olevalta sukupolvelta.
//   Vuorokausiraja (Free 100, Starter 1 500, Pro 6 000), nollautuu UTC-keskiyöllä: 429 RATE_LIMIT_EXCEEDED → lopetus.
//   Sekuntiraja (Free 3/s, Starter 10/s): 429 BURST_LIMIT_EXCEEDED + Retry-After → odotus ja yksi uusi yritys. Kutsujen väli minVaeliMs (400 ms).
//   VIN-dekooderi (POST /vin-decoder/decode) antaa vain saman GVWR-luokan tekstinä, joten sitä ei käytetä.
//
// Välimuisti data/carspecs_cache.json: kaikki vastaukset (merkit, mallit, sukupolvet, versiot, versioiden massat) tallennetaan
// pysyvästi, joten samaa mallia ei haeta rajapinnasta kahdesti. Ei osumaa → uusi yritys vasta config/carspecs.json uusintaPaivaa päästä.
// calc() (fetch-listings.mjs) on synkroninen: get() lukee vain välimuistin. want() jonottaa puuttuvat, refresh() hakee ne ennen laskentaa.
// Virheet (avain puuttuu, aikakatkaisu, 401/403/429/5xx) eivät koskaan kaada yöajoa: haku lopetetaan ja käytetään config/kokonaismassa.json-taulukkoa.
//   node scripts/carspecs.mjs --mock   -> testi ilman verkkoa (tests/fixtures/carspecs-mock.json)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://carspecsapi.com/api/v2";
const up = (x) => String(x || "").trim().toUpperCase().replace(/\s+/g, " ");
const nz = (x) => up(x).replace(/[^A-Z0-9]/g, "");
// Merkkialiakset: ilmoituksen merkki → CarSpecsAPI:n mahdolliset nimet
const MAKE_ALIAS = { RAM: ["RAM", "DODGE"], "MERCEDES BENZ": ["MERCEDES-BENZ", "MERCEDES"], "MERCEDES-BENZ": ["MERCEDES-BENZ", "MERCEDES"], CHEVY: ["CHEVROLET"], VW: ["VOLKSWAGEN"] };

// Mallinimen vastaavuus: F150 = F-150, "GRAND CHEROKEE L" → "GRAND CHEROKEE", RAM "1500" → DODGE "RAM 1500"
export function modelMatch(list, model, make) {
  const m = nz(model), cand = [m, nz(make) === "RAM" ? "RAM" + m : null].filter(Boolean);
  let best = null;
  for (const x of list || []) {
    const n = nz(x.name);
    if (!n) continue;
    const sc = cand.includes(n) ? 3 : cand.some((c) => c.indexOf(n) === 0 && n.length >= 3) ? 2 : cand.some((c) => n.indexOf(c) === 0 && c.length >= 3) ? 1 : 0;
    if (sc && (!best || sc > best.sc || (sc === best.sc && n.length > best.n.length))) best = { sc, n, x };
  }
  return best ? best.x : null;
}

// Sukupolvi, jonka vuosiväli kattaa vuosimallin (kapein väli voittaa). yearTo null = tuotannossa.
export function genFor(gens, year) {
  const y = +year || 0;
  return (gens || []).filter((g) => (+g.yearFrom || 0) <= y && (g.yearTo == null || +g.yearTo >= y))
    .sort((a, b) => ((a.yearTo ?? 9999) - a.yearFrom) - ((b.yearTo ?? 9999) - b.yearFrom))[0] || null;
}

// Versiot, joiden massa haetaan: ilmoituksen varustelutasoa vastaavat ensin, muuten levitys (ensimmäinen, keskimmäinen, viimeinen)
export function pickTrims(trims, trim, n = 3) {
  const L = (trims || []).slice();
  const hit = trim ? L.filter((x) => trimIs(trim, x.trim)) : [];
  const out = [...hit];
  for (const i of [0, Math.floor(L.length / 2), L.length - 1, 1, L.length - 2]) if (out.length < n && L[i] && !out.includes(L[i])) out.push(L[i]);
  return out.slice(0, n);
}

// Ilmoituksen varustelutaso alkaa version sanoilla (sanaraja): "Lariat SuperCrew" = Lariat, mutta "XLT" ei ole "XL"
const words = (x) => up(x).replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter(Boolean);
export function trimIs(trim, name) { const a = words(trim), b = words(name); return b.length > 0 && b.length <= a.length && b.every((w, i) => a[i] === w); }

// Kelpaako rajapinnan massa: järkevä väli ja suurempi kuin omamassa
export function validKg(spec, [lo, hi] = [900, 6000]) {
  const g = +(spec && (spec.fullWeightKg ?? spec.grossWeightKg)), c = +(spec && spec.curbWeightKg) || 0;
  return g >= lo && g <= hi && (!c || g > c) ? Math.round(g) : null;
}

export function loadCarSpecs(root, { now = new Date(), cfgFile = "config/carspecs.json", cacheFile = "data/carspecs_cache.json" } = {}) {
  const cacheP = path.join(root, cacheFile);
  let cfg = { kaytossa: false };
  try { cfg = JSON.parse(fs.readFileSync(path.join(root, cfgFile), "utf8")); } catch (e) {}
  let cache = { v: 1, makes: null, models: {}, gens: {}, trims: {}, specs: {}, malli: {}, usage: {} };
  try { cache = Object.assign(cache, JSON.parse(fs.readFileSync(cacheP, "utf8"))); } catch (e) {}
  const day = now.toISOString().slice(0, 10), queue = new Map();
  const key = (make, model, year) => up(make) + "|" + up(model) + "|" + (+year || 0);
  const old = (at, d) => !at || (now - new Date(at + "T00:00:00Z")) / 86400000 >= d;

  // Välimuistista: { lo, hi, n, trim?, src } tai null. Synkroninen (calc()). Jos ilmoituksen varustelutaso vastaa haettua versiota,
  // palautetaan sen versio massa, muuten haettujen versioiden vaihteluväli.
  function get(make, model, year, trim = "") {
    if (!cfg.kaytossa) return null;
    const e = cache.malli[key(make, model, year)];
    if (!e || !e.kg) return null;
    const nm = e.name || up(make) + " " + up(model);
    const m = trim && e.tk ? Object.entries(e.tk).filter(([k]) => trimIs(trim, k)).sort((a, b) => nz(b[0]).length - nz(a[0]).length)[0] : null;
    if (m) return { lo: m[1], hi: m[1], n: 1, trim: m[0], src: "CarSpecsAPI (" + nm + " " + m[0] + ")" };
    return { lo: e.kg[0], hi: e.kg[1], n: e.n || 1, src: "CarSpecsAPI (" + nm + (e.trims ? ": " + e.trims : "") + ")" };
  }
  // Jonoon, jos ei vielä haettu (tai ei-osuman uusinta-aika on kulunut). prio pienempi = ensin (0 = vPIC ei antanut GVWR:ää).
  function want(make, model, year, { trim = "", prio = 1 } = {}) {
    if (!cfg.kaytossa || !make || !model || !(+year > 1980)) return;
    const k = key(make, model, year), e = cache.malli[k];
    if (e && (e.kg || !old(e.at, cfg.uusintaPaivaa || 180))) return;
    const q = queue.get(k);
    if (q) { q.cnt++; q.prio = Math.min(q.prio, prio); if (!q.trim && trim) q.trim = trim; }
    else queue.set(k, { make, model, year: +year, trim, prio, cnt: 1 });
  }

  // Hakee jonon (prio, sitten yleisimmät ensin). api(url) = testin korvike: palauttaa { status, json, headers? }.
  async function refresh({ log = console.log, api = null, key: apiKey = (process.env.CARSPECS_API_KEY || "").trim() } = {}) {
    const res = { calls: 0, found: 0, none: 0, err: 0, stop: "" };
    if (!cfg.kaytossa || !queue.size) return res;
    if (!api && !apiKey) { log("CarSpecsAPI: CARSPECS_API_KEY puuttuu, käytetään config/kokonaismassa.json-taulukkoa"); res.stop = "ei avainta"; return res; }
    const u = cache.usage && cache.usage.day === day ? cache.usage : (cache.usage = { day, calls: 0 });
    const maxRun = cfg.maxKutsujaAjo || 60, maxDay = cfg.maxKutsujaVrk || 90, ms = cfg.aikakatkaisuMs || 15000, listDays = cfg.listaUusintaPaivaa || 180;
    let left = Infinity; const t0 = Date.now(), maxMs = (cfg.maxSekunnitAjo || 180) * 1000;
    class Stop extends Error {}
    // Yksi kutsu: aikakatkaisu, kiintiö, 401/403/429 → lopetus, 404 → null, muut virheet → poikkeus (ei tallenneta välimuistiin)
    const gap = cfg.minVaeliMs ?? 400, sleep = (t) => new Promise((r) => setTimeout(r, t));
    let last = 0;
    async function raw(p) {
      if (api) return api(BASE + p);
      const w = last + gap - Date.now(); if (w > 0) await sleep(w);
      last = Date.now();
      const x = await fetch(BASE + p, { headers: { "X-API-Key": apiKey, Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
      let j = null; try { j = await x.json(); } catch (e) {}
      return { status: x.status, json: j, headers: { remaining: x.headers.get("x-ratelimit-remaining"), retry: x.headers.get("retry-after") } };
    }
    async function call(p) {
      if (res.calls >= maxRun) throw new Stop("maxKutsujaAjo");
      if (u.calls >= maxDay) throw new Stop("maxKutsujaVrk");
      if (left <= (cfg.varaus ?? 3)) throw new Stop("rajapinnan vuorokausiraja");
      if (Date.now() - t0 > maxMs) throw new Stop("aikaraja " + (maxMs / 1000) + " s");
      res.calls++; u.calls++;
      let r = await raw(p);
      const code = (r) => (r.json && r.json.error && r.json.error.code) || "";
      // Sekuntiraja: odota Retry-After (enintään 10 s) ja yritä kerran uudelleen
      if (r.status === 429 && code(r) === "BURST_LIMIT_EXCEEDED") { await sleep(Math.min(10, +(r.headers && r.headers.retry) || 1) * 1000); res.calls++; u.calls++; r = await raw(p); }
      if (r.headers && r.headers.remaining != null && r.headers.remaining !== "") left = +r.headers.remaining;
      if (r.status === 401 || r.status === 403) throw new Stop("HTTP " + r.status + " " + code(r) + " (avain tai oikeus)");
      if (r.status === 429) throw new Stop("HTTP 429 " + (code(r) || "(vuorokausiraja)"));
      if (r.status === 404 || r.status === 400) return null;
      if (r.status !== 200 || !r.json || r.json.success === false) throw new Error("HTTP " + r.status + " " + code(r));
      return r.json.data;
    }
    const list = async (slot, id, p) => {
      const c = id == null ? cache[slot] : cache[slot][id];
      if (c && !old(c.at, listDays)) return c.list;
      const d = await call(p), v = { at: day, list: Array.isArray(d) ? d : [] };
      if (id == null) cache[slot] = v; else cache[slot][id] = v;
      return v.list;
    };
    const jobs = [...queue.values()].sort((a, b) => a.prio - b.prio || b.cnt - a.cnt);
    for (const q of jobs) {
      const k = key(q.make, q.model, q.year);
      try {
        const makes = await list("makes", null, "/cars/makes");
        const names = MAKE_ALIAS[up(q.make)] || [up(q.make)];
        let mdl = null, mk = null;
        for (const nm of names) {
          const m = makes.find((x) => nz(x.name) === nz(nm)); if (!m) continue;
          const hit = modelMatch(await list("models", m.id, "/cars/makes/" + m.id + "/models"), q.model, q.make);
          if (hit) { mdl = hit; mk = m; break; }
        }
        const gen = mdl ? genFor(await list("gens", mdl.id, "/cars/models/" + mdl.id + "/generations"), q.year) : null;
        if (!gen) { cache.malli[k] = { at: day, none: mdl ? "ei sukupolvea vuodelle" : "mallia ei löydy" }; res.none++; queue.delete(k); continue; }
        const trims = pickTrims(await list("trims", gen.id, "/cars/generations/" + gen.id + "/trims"), q.trim, cfg.versioitaPerSukupolvi || 3);
        const kg = [], used = [], tk = {};
        for (const t of trims) {
          let s = cache.specs[t.id];
          if (!s) { const d = await call("/cars/trims/" + t.id); s = cache.specs[t.id] = { at: day, kg: validKg(d, cfg.massaRaja), curb: d && d.curbWeightKg ? Math.round(+d.curbWeightKg) : null, year: d && d.year || null }; }
          if (s.kg) { kg.push(s.kg); used.push(t.trim); if (t.trim) tk[t.trim] = s.kg; }
        }
        if (kg.length) { cache.malli[k] = { at: day, kg: [Math.min(...kg), Math.max(...kg)], n: kg.length, name: (mk.name + " " + mdl.name + " " + (gen.name || "")).trim(), trims: used.join(", ").slice(0, 120), tk }; res.found++; }
        else { cache.malli[k] = { at: day, none: "ei kokonaismassaa" }; res.none++; }
        queue.delete(k);
      } catch (e) {
        if (e instanceof Stop) { res.stop = e.message; break; }
        log("CarSpecsAPI:", q.make, q.model, q.year, e.name === "TimeoutError" ? "aikakatkaisu" : e.message + (e.cause ? " (" + (e.cause.code || e.cause.message || e.cause) + ")" : ""));
        if (++res.err >= (cfg.maxVirheita || 5)) { res.stop = "liian monta virhettä"; break; }
      }
    }
    if (!api || cfg._kirjoita) try { fs.mkdirSync(path.dirname(cacheP), { recursive: true }); fs.writeFileSync(cacheP, JSON.stringify(cache)); } catch (e) { log("CarSpecsAPI: välimuistin tallennus epäonnistui", e.message); }
    log("CarSpecsAPI: kutsuja", res.calls, "(vrk", u.calls + ")", "massoja", res.found, "ei osumaa", res.none, "jonossa", queue.size, res.stop ? "(" + res.stop + ")" : "");
    return res;
  }
  return { cfg, cache, queue, get, want, refresh, key };
}

// Testi ilman verkkoa: node scripts/carspecs.mjs --mock
export async function mockApi(F) {
  return async (url) => {
    const p = url.replace(BASE, "");
    if (F.status && F.status[p]) return { status: F.status[p], json: null };
    if (!(p in F.api)) return { status: 404, json: { success: false } };
    return { status: 200, json: { success: true, data: F.api[p], meta: {} }, headers: { remaining: "50" } };
  };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv.includes("--mock")) {
  const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const F = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/carspecs-mock.json"), "utf8"));
  const os = await import("node:os"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "csp-"));
  fs.mkdirSync(path.join(tmp, "config")); fs.writeFileSync(path.join(tmp, "config/carspecs.json"), JSON.stringify({ ...F.config, _kirjoita: true }));
  const fail = (m, x) => { console.error("VIRHE (carspecs):", m, JSON.stringify(x)); process.exit(1); };
  const now = new Date("2026-12-10T12:00:00Z");
  let C = loadCarSpecs(tmp, { now });
  // 1) Avain puuttuu → ei kutsuja, ei kaatumista
  C.want("FORD", "MUSTANG", 2019);
  const r0 = await C.refresh({ key: "", log: () => {} });
  if (r0.calls !== 0 || r0.stop !== "ei avainta" || C.get("FORD", "MUSTANG", 2019) !== null) fail("ei avainta", r0);
  // 2) Haku: Mustang (F-150 nimellä F150, RAM 1500 → DODGE RAM 1500), tuntematon malli → none
  C.want("FORD", "F150", 2021, { trim: "Lariat" }); C.want("RAM", "1500", 2020); C.want("FORD", "MUSTANG", 2019, { prio: 0 }); C.want("FOO", "BAR", 2020);
  const r1 = await C.refresh({ api: await mockApi(F), log: () => {} });
  const mu = C.get("FORD", "MUSTANG", 2019), f1 = C.get("FORD", "F150", 2021, "Lariat SuperCrew"), f1x = C.get("FORD", "F150", 2021), ram = C.get("RAM", "1500", 2020);
  if (!mu || mu.lo !== F.expect.mustang[0] || mu.hi !== F.expect.mustang[1]) fail("Mustang", mu);
  if (!f1 || f1.lo !== F.expect.f150Lariat || f1.hi !== F.expect.f150Lariat) fail("F-150 Lariat (versio)", f1);
  if (!f1x || f1x.lo !== F.expect.f150[0] || f1x.hi !== F.expect.f150[1]) fail("F-150 (versioiden väli, null-massa ohitetaan)", f1x);
  if (!ram || ram.lo !== F.expect.ram[0]) fail("RAM → DODGE RAM 1500", ram);
  if (C.get("FOO", "BAR", 2020) !== null || !C.cache.malli["FOO|BAR|2020"].none) fail("tuntematon malli", C.cache.malli["FOO|BAR|2020"]);
  // 3) Pysyvä välimuisti: uusi lataus, samat mallit → 0 kutsua
  C = loadCarSpecs(tmp, { now });
  C.want("FORD", "MUSTANG", 2019); C.want("FORD", "F150", 2021); C.want("FOO", "BAR", 2020);
  const r2 = await C.refresh({ api: async () => fail("kutsu välimuistista huolimatta", 0), log: () => {} });
  if (r2.calls !== 0 || C.get("FORD", "MUSTANG", 2019).lo !== F.expect.mustang[0]) fail("välimuisti", r2);
  // 4) Saman sukupolven toinen vuosi: vain välimuistin listat ja versiot → 0 kutsua
  C.want("FORD", "MUSTANG", 2020); const r3 = await C.refresh({ api: async () => fail("kutsu (sama sukupolvi)", 0), log: () => {} });
  if (r3.calls !== 0 || !C.get("FORD", "MUSTANG", 2020)) fail("sama sukupolvi", r3);
  // 5) Virheet: 500 → ei välimuistiin eikä kaadu; 429 → lopetus; aikakatkaisu → ei kaadu
  C = loadCarSpecs(tmp, { now });
  C.want("CHEVROLET", "CAMARO", 2019);
  const r4 = await C.refresh({ api: async (u) => (u.endsWith("/models") ? { status: 500, json: null } : (await mockApi(F))(u)), log: () => {} });
  if (C.cache.malli["CHEVROLET|CAMARO|2019"] || r4.calls < 1) fail("HTTP 500 ei saa tallentua", C.cache.malli["CHEVROLET|CAMARO|2019"]);
  C = loadCarSpecs(tmp, { now }); C.want("CHEVROLET", "CAMARO", 2019);
  const r5 = await C.refresh({ api: async () => ({ status: 429, json: null }), log: () => {} });
  if (r5.stop.indexOf("429") < 0) fail("429 lopettaa", r5);
  C = loadCarSpecs(tmp, { now }); C.want("CHEVROLET", "CAMARO", 2019);
  const r6 = await C.refresh({ api: async () => { const e = new Error("aikakatkaisu"); e.name = "TimeoutError"; throw e; }, log: () => {} });
  if (r6.stop && r6.stop !== "liian monta virhettä") fail("aikakatkaisu", r6);
  // 5b) Sekuntiraja: 429 BURST_LIMIT_EXCEEDED → odotus ja uusi yritys; 429 RATE_LIMIT_EXCEEDED → lopetus
  { const T3 = fs.mkdtempSync(path.join(os.tmpdir(), "csp-")); fs.mkdirSync(path.join(T3, "config")); fs.writeFileSync(path.join(T3, "config/carspecs.json"), JSON.stringify(F.config));
    let n = 0; const ok = await mockApi(F);
    C = loadCarSpecs(T3, { now }); C.want("FORD", "MUSTANG", 2019);
    const rb = await C.refresh({ api: async (u) => (++n === 2 ? { status: 429, json: { success: false, error: { code: "BURST_LIMIT_EXCEEDED" } }, headers: { retry: "0" } } : ok(u)), log: () => {} });
    if (!C.get("FORD", "MUSTANG", 2019) || rb.stop) fail("BURST_LIMIT_EXCEEDED → uusi yritys", rb);
    C = loadCarSpecs(T3, { now }); C.want("CHEVROLET", "CAMARO", 2019);
    const rr = await C.refresh({ api: async () => ({ status: 429, json: { success: false, error: { code: "RATE_LIMIT_EXCEEDED" } } }), log: () => {} });
    if (rr.stop.indexOf("RATE_LIMIT_EXCEEDED") < 0) fail("RATE_LIMIT_EXCEEDED lopettaa", rr);
    fs.rmSync(T3, { recursive: true, force: true }); }
  // 6) Kiintiö: maxKutsujaAjo rajoittaa
  const T2 = fs.mkdtempSync(path.join(os.tmpdir(), "csp-")); fs.mkdirSync(path.join(T2, "config"));
  fs.writeFileSync(path.join(T2, "config/carspecs.json"), JSON.stringify({ ...F.config, maxKutsujaAjo: 2 }));
  C = loadCarSpecs(T2, { now }); C.want("FORD", "MUSTANG", 2019);
  const r7 = await C.refresh({ api: await mockApi(F), log: () => {} });
  if (r7.calls !== 2 || r7.stop !== "maxKutsujaAjo") fail("maxKutsujaAjo", r7);
  fs.rmSync(tmp, { recursive: true, force: true }); fs.rmSync(T2, { recursive: true, force: true });
  if (BASE !== "https://carspecsapi.com/api/v2") fail("perusosoite (https://carspecsapi.com/docs)", BASE);
  console.log("OK: carspecs (Mustang", mu.lo + "–" + mu.hi, "kg, F-150", f1x.lo + "–" + f1x.hi, "kg (Lariat", f1.lo + "), RAM", ram.lo, "kg; kutsuja", r1.calls, "→ välimuistista 0)");
}
