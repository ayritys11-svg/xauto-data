// EU-verrokkihinnat harvinaisten mallien takaisinmaksumenetelmään (Patrik 9.12.2026, Verohallinnon ohje).
// Lähteet järjestyksessä: a) Saksa = eBay.de (Browse API, EBAY_DE, kategoria 9801 Automobile, samat EBAY_CLIENT_ID/SECRET-avaimet, 0 € lisäkulu)
//                         + config/eu-verrokit.json DE-havainnot, b) Ruotsi = config/eu-verrokit.json ruotsi (SEK -> EUR),
//                         c) muut EU-maat = config/eu-verrokit.json havainnot (esim. mobile.de / AutoScout24 -käsihavainnot).
// Välimuisti data/eu_market.json: avain MERKKI|MALLI|VUOSI, sama malli haetaan eBaysta uudelleen vasta jaahyPaivaa (30) päästä.
// calc() (fetch-listings.mjs) on synkroninen: get() lukee vain välimuistin ja taulukot, puuttuvat eBay-haut jonotetaan (want) ja
// haetaan refresh()-kutsulla ajon lopussa, minkä jälkeen kyseiset autot lasketaan uudelleen.
//   node scripts/eu-market.mjs --mock   -> testi ilman verkkoa (tests/fixtures/eu-market-mock.json)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { token } from "./ebay-fetcher.mjs";

const up = (x) => String(x || "").trim().toUpperCase().replace(/\s+/g, " ");
const nz = (x) => up(x).replace(/[\s-]/g, "");
const median = (a) => { const x = a.slice().sort((p, q) => p - q), n = x.length; return n ? (n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2) : null; };
const q = (a, f) => { const x = a.slice().sort((p, r) => p - r); return x[Math.min(x.length - 1, Math.max(0, Math.round((x.length - 1) * f)))]; };

// Hintajoukon tunnusluvut: ylin ja alin 10 % pois (6+ havaintoa), mediaani ja kvartiilit
export function stats(prices) {
  let x = prices.filter((p) => p > 0).sort((a, b) => a - b);
  if (x.length >= 6) { const c = Math.max(1, Math.floor(x.length * 0.1)); x = x.slice(c, x.length - c); }
  if (!x.length) return null;
  return { n: x.length, med: Math.round(median(x)), lo: Math.round(q(x, 0.25)), hi: Math.round(q(x, 0.75)) };
}

// eBay.de-hakutuloksesta vuosimalli otsikosta (EZ 05/2022, Bj. 2022, 2022) ja hinta euroina. Vaurio-/osa-ilmoitukset pois.
const BAD = /unfall|defekt|motorschaden|getriebeschaden|bastler|export|teile|ersatzteil|ohne motor|hagel|totalschaden|miete|leasing/i;
export function parseDe(items, { make, model, year, tol = 1, minEur = 2000 }) {
  const mk = up(make), mdz = nz(model), out = [];
  for (const it of items || []) {
    const t = String(it.title || ""), T = nz(t);
    if (BAD.test(t) || T.indexOf(mdz) < 0 || (T.indexOf(nz(mk)) < 0 && !(mk === "RAM" && /DODGE/.test(T)))) continue;
    if (!it.price || it.price.currency !== "EUR") continue;
    const eur = +it.price.value; if (!(eur >= minEur)) continue;
    const ys = [...t.matchAll(/(?:EZ|Bj\.?|Baujahr|MJ)?\s*(?:\d{1,2}\/)?\b(19[89]\d|20[0-3]\d)\b/gi)].map((m) => +m[1]);
    if (!ys.length || !ys.some((y) => Math.abs(y - year) <= tol)) continue;
    out.push({ id: it.itemId, eur, y: ys.find((y) => Math.abs(y - year) <= tol) });
  }
  return out;
}

export function loadEuMarket(root, { now = new Date() } = {}) {
  const cfgP = path.join(root, "config/eu-verrokit.json"), cacheP = path.join(root, "data/eu_market.json");
  let cfg = { kaytossa: false };
  try { cfg = JSON.parse(fs.readFileSync(cfgP, "utf8")); } catch (e) {}
  let cache = { v: 1, malli: {} };
  try { cache = JSON.parse(fs.readFileSync(cacheP, "utf8")); cache.malli = cache.malli || {}; } catch (e) {}
  const tol = cfg.vuosiToleranssi ?? 1, minN = cfg.minOsumat || 3, VAT = cfg.alv || { DE: 0.19, SE: 0.25 };
  const queue = new Map(), day = now.toISOString().slice(0, 10);
  const key = (make, model, year) => up(make) + "|" + up(model) + "|" + year;
  const hit = (o, make, model, year) => up(o.merkki) === up(make) && (nz(o.malli) === nz(model) || nz(model).indexOf(nz(o.malli)) === 0) && Math.abs(+o.vuosi - year) <= tol;
  const fresh = (e) => e && e.at && (now - new Date(e.at + "T00:00:00Z")) / 86400000 < (cfg.jaahyPaivaa || 30);

  // Paras EU-verrokki: Saksa (eBay.de + DE-havainnot) → Ruotsi → muut maat (eniten havaintoja). Palauttaa { country, med, lo, hi, n, vat, src } tai null.
  function get(make, model, year, { models } = {}) {
    if (!cfg.kaytossa) return null;
    const names = [...new Set([model, ...(models || [])].filter(Boolean))];
    // a) Saksa
    const de = [], deSrc = new Set();
    const c = names.map((m) => cache.malli[key(make, m, year)]).find((e) => e && e.de);
    if (c) { de.push(...c.de.p); deSrc.add("eBay.de"); }
    else if (cfg.ebayDe && cfg.ebayDe.kaytossa && !names.some((m) => fresh(cache.malli[key(make, m, year)]))) queue.set(key(make, names[0], year), { make, model: names[0], year });
    for (const o of cfg.havainnot || []) if (up(o.maa) === "DE" && names.some((m) => hit(o, make, m, year)) && o.hintaEur > 0) { de.push(+o.hintaEur); deSrc.add(o.lahde || "DE-havainto"); }
    let s = stats(de);
    if (s && s.n >= minN) return { country: "DE", ...s, vat: VAT.DE ?? 0.19, src: [...deSrc].join(" + ") };
    // b) Ruotsi (SEK -> EUR)
    const se = [], seSrc = new Set();
    for (const o of cfg.ruotsi || []) if (names.some((m) => hit(o, make, m, year)) && o.hintaSek > 0) { se.push(o.hintaSek * (cfg.sekEur || 0.087)); seSrc.add(o.lahde || "Ruotsi"); }
    s = stats(se);
    if (s && s.n >= minN) return { country: "SE", ...s, vat: VAT.SE ?? 0.25, src: [...seSrc].join(" + ") + " (SEK × " + (cfg.sekEur || 0.087) + ")" };
    // c) Muut EU-maat
    const by = {};
    for (const o of cfg.havainnot || []) { const m = up(o.maa); if (m === "DE" || !(VAT[m] >= 0) || !(o.hintaEur > 0) || !names.some((x) => hit(o, make, x, year))) continue; (by[m] = by[m] || { p: [], s: new Set() }).p.push(+o.hintaEur); by[m].s.add(o.lahde || m); }
    const best = Object.entries(by).map(([m, v]) => ({ m, s: stats(v.p), src: [...v.s].join(" + ") })).filter((x) => x.s && x.s.n >= minN).sort((a, b) => b.s.n - a.s.n)[0];
    if (best) return { country: best.m, ...best.s, vat: VAT[best.m], src: best.src };
    return null;
  }

  // Hakee jonossa olevat mallit eBay.de:stä (enintään maxHautAjo, yhteinen eBayn vuorokausikiintiö). api(url) = testin korvike fetchille.
  async function refresh({ S = {}, log = console.log, api = null } = {}) {
    const E = cfg.ebayDe || {}, res = { calls: 0, found: 0, stop: "" };
    if (!cfg.kaytossa || !E.kaytossa || !queue.size) return res;
    const id = (process.env.EBAY_CLIENT_ID || "").trim(), sec = (process.env.EBAY_CLIENT_SECRET || "").trim();
    if (!api && (!id || !sec)) { log("EU-verrokit: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET puuttuu, eBay.de ohitetaan"); return res; }
    const usageP = path.join(root, "data/ebay_usage.json"), maxVrk = (S.ebay && S.ebay.hakuKutsujaMaxVrk) || 4500;
    let usage = { day, search: 0, items: 0, item: 0 };
    if (!api) try { const u = JSON.parse(fs.readFileSync(usageP, "utf8")); if (u.day === day) usage = Object.assign(usage, u); } catch (e) {}
    let tok = null;
    for (const { make, model, year } of queue.values()) {
      if (res.calls >= (E.maxHautAjo || 40)) { res.stop = "maxHautAjo"; break; }
      if (usage.search + usage.item >= maxVrk) { res.stop = "eBayn vuorokausikiintiö"; break; }
      const url = "https://api.ebay.com/buy/browse/v1/item_summary/search?" + new URLSearchParams({ q: (up(make) === "RAM" ? "Dodge RAM " : make + " ") + model, category_ids: String(E.kategoria || 9801),
        filter: "itemLocationCountry:DE,price:[" + (E.minHintaEur || 2000) + "..],priceCurrency:EUR,buyingOptions:{FIXED_PRICE|BEST_OFFER}", limit: "200" }).toString();
      res.calls++; usage.search++; usage.de = (usage.de || 0) + 1;
      let j = null;
      try {
        if (api) { const a = await api(url); j = a.status === 200 ? a.json : null; }
        else {
          tok = tok || await token(id, sec);
          const r = await fetch(url, { headers: { Authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": E.marketplace || "EBAY_DE", "Accept-Language": "de-DE" }, signal: AbortSignal.timeout(30000) });
          if (r.status === 429) { res.stop = "eBay 429"; break; }
          j = r.ok ? await r.json() : null;
          if (!r.ok) log("EU-verrokit: eBay.de HTTP", r.status, make, model);
        }
      } catch (e) { log("EU-verrokit:", e.message); res.stop = "virhe"; break; }
      if (!j) continue;
      const P = parseDe(j.itemSummaries, { make, model, year, tol, minEur: E.minHintaEur || 2000 });
      cache.malli[key(make, model, year)] = { at: day, ...(P.length ? { de: { p: P.map((x) => x.eur), ids: P.slice(0, 30).map((x) => x.id), src: "eBay.de" } } : {}) };
      if (P.length) res.found++;
      queue.delete(key(make, model, year));
    }
    if (!api) {
      fs.writeFileSync(cacheP, JSON.stringify(cache));
      fs.writeFileSync(usageP, JSON.stringify(usage));
    }
    log("EU-verrokit: eBay.de-hakuja", res.calls, "osumia", res.found, res.stop ? "(" + res.stop + ")" : "");
    return res;
  }
  return { cfg, cache, queue, get, refresh, key };
}

// Testi ilman verkkoa: node scripts/eu-market.mjs --mock
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv.includes("--mock")) {
  const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
  const F = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/eu-market-mock.json"), "utf8"));
  const tmp = fs.mkdtempSync(path.join((await import("node:os")).tmpdir(), "eum-"));
  fs.mkdirSync(path.join(tmp, "config")); fs.mkdirSync(path.join(tmp, "data"));
  fs.writeFileSync(path.join(tmp, "config/eu-verrokit.json"), JSON.stringify(F.config));
  const EU = loadEuMarket(tmp, { now: new Date("2026-12-09T12:00:00Z") });
  const fail = (m, x) => { console.error("VIRHE (eu-market):", m, JSON.stringify(x)); process.exit(1); };
  if (EU.get("FORD", "BRONCO", 2022) !== null || EU.queue.size !== 1) fail("tyhjä välimuisti → jonoon", [...EU.queue.keys()]);
  await EU.refresh({ api: async (u) => ({ status: 200, json: F.ebayDe[new URL(u).searchParams.get("q")] || { itemSummaries: [] } }), log: () => {} });
  const de = EU.get("FORD", "BRONCO", 2022);
  if (!de || de.country !== "DE" || de.n !== F.expect.deN || de.med !== F.expect.deMed) fail("Saksa (eBay.de)", de);
  const se = EU.get("CHEVROLET", "TAHOE", 2021);
  if (!se || se.country !== "SE" || se.med !== F.expect.seMed) fail("Ruotsi (SEK)", se);
  const nl = EU.get("DODGE", "DURANGO", 2021);
  if (!nl || nl.country !== "NL" || nl.vat !== 0.21) fail("muu EU-maa", nl);
  console.log("OK: eu-market (Saksa", de.n, "ilmoitusta, mediaani", de.med, "€; Ruotsi", se.med, "€; NL", nl.med, "€)");
}
