// EU-verrokkihinnat harvinaisten mallien takaisinmaksumenetelmään (Patrik 9.12.2026, Verohallinnon ohje).
// Lähteet järjestyksessä: a) Saksa = eBay.de (Browse API, EBAY_DE, kategoria 9801 Automobile, samat EBAY_CLIENT_ID/SECRET-avaimet, 0 € lisäkulu)
//                         + config/eu-verrokit.json DE-havainnot, b) Ruotsi = config/eu-verrokit.json ruotsi (SEK -> EUR),
//                         c) muut EU-maat = config/eu-verrokit.json havainnot (esim. mobile.de / AutoScout24 -käsihavainnot).
// Välimuisti data/eu_market.json: avain MERKKI|MALLI|VUOSI, sama malli haetaan eBaysta uudelleen vasta jaahyPaivaa (30) päästä.
// 11.12.2026: Ruotsi haetaan nyt myös automaattisesti Wayke.se:n julkisilta hakusivuilta (config wayke; robots.txt sallii /sok, llms.txt kuvaa sen),
// SEK -> EUR EKP:n kurssilla. AutoScout24:ää EI haravoida (robots.txt kieltää /lst-hakusivut ja listing-search-api:n kaikilta boteilta).
// Kohdennus: vain mallit, joille ei ole Suomen vertailuhintaa (fetch-listings.mjs euFor); Wayke lisäksi vain, jos Veron päätöksiä < 10 JA Nettiaudosta ei löydy markkinahintaa (noSe, 11.12.2026). Enintään maxUudetMallitAjo (10) mallia / ajo, 90 pv välimuisti.
// Varapalvelu (SCRAPFLY_API_KEY / SCRAPINGBEE_API_KEY / FIRECRAWL_API_KEY) vain, jos suora haku Waykeen saa 403/429; kaikki haut try/catch + 15 s aikakatkaisu.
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


// Wayke.se-hakusivu (palvelinpuolella renderöity; schema.org JSON-LD jos saatavilla, muuten /objekt/-linkkien tekstit) -> [{ sek, y, name }]
const slug = (x) => String(x || "").trim().toLowerCase().replace(/[^a-z0-9åäö]+/g, "-").replace(/^-|-$/g, "");
// Ruotsin markkinan nimet (Patrik 15.12.2026, wayke.se/llms.txt: tuntemattomat slugit pudotetaan ja sivu ohjataan): Ford F-sarja = "f-serien", RAM on oma merkki
export function waykePolku(make, model) {
  const mk = slug(make), md = slug(model);
  if (mk === "ford" && /^f-?\d{3}($|-)/.test(md)) return ["ford", "f-serien"];
  if (mk === "dodge" && /^ram($|-)/.test(md)) return ["ram", md.replace(/^ram-?/, "") || "ram"];
  if (mk === "ram") return ["ram", md.replace(/^ram-?/, "") || md];
  if (mk === "chevrolet" && /^silverado/.test(md)) return ["chevrolet", "silverado"];
  return [mk, md];
}
const stripTags = (t) => { for (let i = 0; i < 20; i++) { const u = t.replace(/<script\b[\s\S]*?<\/script\s*[^>]*>|<style\b[\s\S]*?<\/style\s*[^>]*>/gi, " ").replace(/<[^>]+>/g, " "); if (u === t) return u; t = u; } return t; };
const txt = (h) => stripTags(String(h || "")).replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
export function parseWayke(html, { make, model, year, tol = 1, minSek = 20000 }) {
  const mk = nz(make), md = nz(model), items = [], seen = new Set();
  const push = (name, sek, y, id) => {
    const T = nz(name);
    if (md === "BRONCO" && /BRONCOSPORT/.test(T)) return;
    if (!(sek >= minSek) || !y || Math.abs(y - year) > tol || BAD.test(name) || T.indexOf(md) < 0 || (T.indexOf(mk) < 0 && !(mk === "RAM" && /DODGE/.test(T)))) return;
    const k = id || name + sek + y; if (seen.has(k)) return; seen.add(k);
    items.push({ sek: Math.round(sek), y, name: String(name).slice(0, 80) });
  };
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    const t = [].concat(o["@type"] || []).join(" ");
    if (/Car|Vehicle|Product/.test(t) && o.offers) {
      const of = [].concat(o.offers)[0] || {}, price = +String(of.price ?? of.lowPrice ?? "").replace(/\s/g, "");
      const ys = String(o.vehicleModelDate || o.modelDate || o.productionDate || o.dateVehicleFirstRegistered || "").match(/(19|20)\d\d/);
      const nm = [o.brand && (o.brand.name || o.brand), o.name, o.model && (o.model.name || o.model)].filter((x) => typeof x === "string").join(" ");
      if ((!of.priceCurrency || of.priceCurrency === "SEK")) push(nm, price, ys ? +ys[0] : 0, o.url || o["@id"]);
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
  };
  for (const m of String(html || "").matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1])); } catch (e) {} }
  if (!items.length) { // varalla: /objekt/-linkkien näkyvä teksti ("Ford Mustang … Årsmodell 2017 … 299 900 kr")
    for (const m of String(html || "").matchAll(/<a[^>]+href="(\/objekt\/[^"#?]+)[^>]*>([\s\S]*?)<\/a>/gi)) {
      const t = txt(m[2]); if (/kr\s*\/\s*mån/i.test(t)) continue;
      const pr = t.match(/(\d{1,3}(?:[\s ]\d{3})+|\d{5,7})\s*kr\b(?!\s*\/)/i), ys = t.match(/(?:Årsmodell|Modellår)?\s*\b((?:19|20)\d\d)\b/);
      if (pr && ys) push(t, +pr[1].replace(/[\s ]/g, ""), +ys[1], m[1]);
    }
  }
  return items;
}

export async function ecbSekEur(fallback = 0.087, get = null) {
  try {
    const t = get ? await get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml") : await (await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { signal: AbortSignal.timeout(15000) })).text();
    const m = String(t).match(/currency=['"]SEK['"]\s+rate=['"]([\d.]+)['"]/);
    if (m && +m[1] > 5 && +m[1] < 20) return { rate: 1 / +m[1], src: "EKP" };
  } catch (e) {}
  return { rate: fallback, src: "asetukset" };
}

// robots.txt-tarkistus (Patrik 15.12.2026): ennen Wayke-hakua luetaan robots.txt kerran ajossa ja haetaan vain sallittuja polkuja (User-agent: * -ryhmän Disallow/Allow,
// pisin täsmäävä sääntö voittaa). Jos robots.txt ei lataudu, jatketaan vain /sok-polulla, jonka sivusto itse sallii ja llms.txt kuvaa. Ei estojen kiertoa.
export function robotsSallii(txt, pathname, agent = "xauto-data") {
  const groups = []; let cur = null, lastUa = false;
  for (const raw of String(txt || "").split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!lastUa) { cur = { ua: [], rules: [] }; groups.push(cur); } cur.ua.push(v.toLowerCase()); lastUa = true; }
    else if (cur && (k === "disallow" || k === "allow")) { cur.rules.push({ allow: k === "allow", path: v }); lastUa = false; }
    else lastUa = false;
  }
  const a = agent.toLowerCase(), g = groups.find((x) => x.ua.some((u) => u && a.includes(u))) || groups.find((x) => x.ua.includes("*"));
  if (!g) return true;
  let best = null;
  for (const r of g.rules) { if (!r.path) continue; if (pathname.startsWith(r.path) && (!best || r.path.length >= best.path.length)) best = r; }
  return !best || best.allow;
}
// Asialliset otsakkeet: tunnistautuva User-Agent (ei esiinny selaimena), tavalliset Accept-otsakkeet ja ruotsin kieli
const WAYKE_HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; xauto-data/1.0; +https://github.com/ayritys11-svg/xauto-data)", Accept: "text/html,application/xhtml+xml,application/json", "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8" };
// Yksi sivu: suora haku (15 s) → 403/429/virhe → varapalvelu (jos avain GitHub Secretsissä, enintään maxKutsujaAjo / ajo). Palauttaa { status, text, via } tai null.
function makePageFetcher(W, log) {
  let direct = true, fb = 0, diag = 0, robots = null, blocked = 0;
  const varaOk = !!(W.varapalvelu && W.varapalvelu.kaytossa === true); // maksulliset varapalvelut (estojen ohitus) vain jos ne on erikseen sallittu config/eu-verrokit.json:ssa
  const T = (W.aikakatkaisuMs || 15000), maxFb = (W.varapalvelu && W.varapalvelu.maxKutsujaAjo) || 8;
  const viaService = async (url) => {
    const e = process.env; let r = null, via = "";
    if (e.SCRAPFLY_API_KEY) { via = "Scrapfly"; r = await fetch("https://api.scrapfly.io/scrape?" + new URLSearchParams({ key: e.SCRAPFLY_API_KEY.trim(), url, asp: "true", country: "se" }), { signal: AbortSignal.timeout(T * 3) }); if (r.ok) { const j = await r.json(); return { status: 200, text: (j.result && j.result.content) || "", via }; } }
    else if (e.SCRAPINGBEE_API_KEY) { via = "ScrapingBee"; r = await fetch("https://app.scrapingbee.com/api/v1/?" + new URLSearchParams({ api_key: e.SCRAPINGBEE_API_KEY.trim(), url, render_js: "false" }), { signal: AbortSignal.timeout(T * 3) }); if (r.ok) return { status: 200, text: await r.text(), via }; }
    else if (e.FIRECRAWL_API_KEY) { via = "Firecrawl"; r = await fetch("https://api.firecrawl.dev/v1/scrape", { method: "POST", headers: { Authorization: "Bearer " + e.FIRECRAWL_API_KEY.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ url, formats: ["rawHtml"] }), signal: AbortSignal.timeout(T * 3) }); if (r.ok) { const j = await r.json(); return { status: 200, text: (j.data && j.data.rawHtml) || "", via }; } }
    else return null;
    log("EU-verrokit: varapalvelu " + via + " HTTP " + (r && r.status)); return null;
  };
  // Workerin kautta (report-worker /wayke, 16.12.2026): Cloudflaren IP, sama tunnistautuva UA ja robots.txt; salaisuus vain ympäristömuuttujista.
  const WK = W.worker || {}, wUrl = (process.env.WAYKE_WORKER_URL || "").trim().replace(/\/$/, ""), wSec = (process.env.WAYKE_SECRET || "").trim();
  let wOk = WK.kaytossa !== false && !!wUrl && !!wSec, wFail = 0;
  const viaWorker = async (url) => {
    const pth = new URL(url).pathname.replace(/^\/sok\//, "");
    const r = await fetch(wUrl + "/wayke?path=" + encodeURIComponent(pth), { headers: { "x-wayke-secret": wSec }, signal: AbortSignal.timeout(T * 2) });
    if (!r.ok) { log("EU-verrokit: Worker HTTP " + r.status); if (++wFail >= 2) wOk = false; return undefined; }
    const j = await r.json();
    if (j.status === 200) { wFail = 0; return { status: 200, text: j.text || "", via: j.via || "worker" }; }
    if (j.status === 404) return { status: 200, text: "", via: "worker (404)" };
    if (j.status === 451) { log("EU-verrokit: Worker: " + (j.err || "robots.txt kieltää")); return null; } // robots kieltää: ei suoraa hakuakaan
    log("EU-verrokit: Wayke (Worker) HTTP " + j.status + " server=" + (j.server || "-")); if (++wFail >= 2) wOk = false; return undefined; // 403/429: ei kiertoa, suora haku varalla
  };
  return async (url) => {
    let st = 0;
    if (wOk) { try { const w = await viaWorker(url); if (w !== undefined) return w; } catch (e) { log("EU-verrokit: Worker-haku epäonnistui:", e.message); if (++wFail >= 2) wOk = false; } }
    if (direct) {
      try {
        if (robots === null) { // robots.txt kerran ajossa
          try { const rr = await fetch(new URL("/robots.txt", url).href, { headers: WAYKE_HEADERS, signal: AbortSignal.timeout(T) }); robots = rr.ok ? await rr.text() : ""; } catch (e) { robots = ""; }
        }
        if (!robotsSallii(robots, new URL(url).pathname)) { log("EU-verrokit: Wayke: robots.txt kieltää " + new URL(url).pathname + ", ei haeta"); return null; }
        const r = await fetch(url, { headers: WAYKE_HEADERS, signal: AbortSignal.timeout(T) });
        st = r.status; if (r.ok) { blocked = 0; return { status: 200, text: await r.text(), via: "suora" }; }
        // 404 = ei tuloksia / tuntematon polku (ei esto): tyhjä sivu, jolloin tulos (ei osumia) tallentuu 90 pv välimuistiin eikä lasketa epäonnistumiseksi (13.12.2026)
        if (st === 404) return { status: 200, text: "", via: "suora (404)" };
        // Diagnoosi (15.12.2026): estotyyppi näkyy lokissa (palvelin, Cloudflare-otsake, vastauksen alku), jotta syy 403:een voidaan tunnistaa oikealla ajolla
        if (diag++ < 5) { let b = ""; try { b = (await r.text()).replace(/\s+/g, " ").slice(0, 120); } catch (e) {} log("EU-verrokit: Wayke HTTP " + st + " " + url + " | server=" + (r.headers.get("server") || "-") + " cf-mitigated=" + (r.headers.get("cf-mitigated") || "-") + " type=" + (r.headers.get("content-type") || "-") + " | " + b); }
        if (st === 403 || st === 429) { blocked++; if (st === 429 || blocked >= 2) direct = false; } // sivusto estää / pyytää hidastamaan: ei jatketa suoraan eikä yritetä kiertää
      } catch (e) { log("EU-verrokit: Wayke-haku epäonnistui:", e.name === "TimeoutError" ? "aikakatkaisu " + T / 1000 + " s" : e.message); st = -1; }
    }
    if (varaOk && (st === 403 || st === 429 || !direct) && fb < maxFb) { fb++; try { return await viaService(url); } catch (e) { log("EU-verrokit: varapalvelu:", e.message); } }
    return null;
  };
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
  const age = (d) => d ? (now - new Date(d + "T00:00:00Z")) / 86400000 : Infinity;
  const jaahy = cfg.jaahyPaivaa || 90, W = cfg.wayke || {};
  const deFresh = (e) => e && age(e.at) < jaahy;                      // eBay.de haettu (tai yritetty) < 90 pv sitten
  const seFresh = (e) => e && age(e.seAt) < jaahy;                    // Wayke haettu (tai yritetty) < 90 pv sitten
  // noSe = mallilla on >= 10 Veron päätöstä tai Suomen markkinahinta Nettiaudosta → Wayke-hakua ei tarvita (Patrik 11.12.2026)
  const need = (e, noSe) => !!((cfg.ebayDe && cfg.ebayDe.kaytossa && !deFresh(e)) || (W.kaytossa && !noSe && !seFresh(e)));

  // Paras EU-verrokki: Saksa (eBay.de + DE-havainnot) → Ruotsi → muut maat (eniten havaintoja). Palauttaa { country, med, lo, hi, n, vat, src } tai null.
  function get(make, model, year, { models, noSe = false, prio = false } = {}) {
    if (!cfg.kaytossa) return null;
    const names = [...new Set([model, ...(models || [])].filter(Boolean))];
    // a) Saksa
    const de = [], deSrc = new Set();
    const c = names.map((m) => cache.malli[key(make, m, year)]).find((e) => e && e.de);
    if (c) { de.push(...c.de.p); deSrc.add("eBay.de"); }
    for (const o of cfg.havainnot || []) if (up(o.maa) === "DE" && names.some((m) => hit(o, make, m, year)) && o.hintaEur > 0) { de.push(+o.hintaEur); deSrc.add(o.lahde || "DE-havainto"); }
    let s = stats(de);
    if (s && s.n >= minN) return { country: "DE", ...s, vat: VAT.DE ?? 0.19, src: [...deSrc].join(" + ") };
    // Ei riittävästi Saksan havaintoja: jonotetaan haku (eBay.de ja/tai Wayke), jos jokin lähde on vanhentunut (> jaahyPaivaa, 90 pv)
    if (!names.some((m) => !need(cache.malli[key(make, m, year)], noSe))) { const k = key(make, names[0], year), q = queue.get(k); queue.set(k, { make, model: names[0], year, noSe: !!noSe && (!q || q.noSe), prio: !!prio || !!(q && q.prio) }); }
    // b) Ruotsi (Wayke-välimuisti EUR + käsin ylläpidetty SEK-taulukko)
    const se = [], seSrc = new Set();
    const cs = names.map((m) => cache.malli[key(make, m, year)]).find((e) => e && e.se);
    if (cs) { se.push(...cs.se.p); seSrc.add(cs.se.src || "Wayke"); }
    for (const o of cfg.ruotsi || []) if (names.some((m) => hit(o, make, m, year)) && o.hintaSek > 0) { se.push(o.hintaSek * (cfg.sekEur || 0.087)); seSrc.add(o.lahde || "Ruotsi"); }
    s = stats(se);
    if (s && s.n >= minN) return { country: "SE", ...s, vat: VAT.SE ?? 0.25, src: [...seSrc].join(" + ") + " (SEK → EUR)" };
    // c) Muut EU-maat
    const by = {};
    for (const o of cfg.havainnot || []) { const m = up(o.maa); if (m === "DE" || !(VAT[m] >= 0) || !(o.hintaEur > 0) || !names.some((x) => hit(o, make, x, year))) continue; (by[m] = by[m] || { p: [], s: new Set() }).p.push(+o.hintaEur); by[m].s.add(o.lahde || m); }
    const best = Object.entries(by).map(([m, v]) => ({ m, s: stats(v.p), src: [...v.s].join(" + ") })).filter((x) => x.s && x.s.n >= minN).sort((a, b) => b.s.n - a.s.n)[0];
    if (best) return { country: best.m, ...best.s, vat: VAT[best.m], src: best.src };
    return null;
  }

  // Hakee jonossa olevat mallit: enintään maxUudetMallitAjo (10) eri mallia / ajo. Yksi malli = yksi eBay.de-haku (kaikki jonon vuodet) + Wayke (vuodet ±tol).
  // api(url) / apiSe(url) / ecb = testin korvikkeet. Kaikki haut try/catch: virhe ohittaa mallin eikä kaada yöajoa.
  async function refresh({ S = {}, log = console.log, api = null, apiSe = null, sekEur = null } = {}) {
    const E = cfg.ebayDe || {}, res = { calls: 0, found: 0, foundSe: 0, models: 0, wayke: 0, stop: "" };
    const doDe = !!(cfg.kaytossa && E.kaytossa), doSe = !!(cfg.kaytossa && W.kaytossa);
    if (!queue.size || !(doDe || doSe)) return res;
    const maxM = cfg.maxUudetMallitAjo || 10, byModel = new Map();
    for (const q of queue.values()) { const k = up(q.make) + "|" + up(q.model), b = byModel.get(k) || byModel.set(k, { make: q.make, model: q.model, years: [], seYears: [], prio: false }).get(k); b.prio = b.prio || !!q.prio; b.years.push(q.year); if (!q.noSe) b.seYears.push(q.year); }
    const id = (process.env.EBAY_CLIENT_ID || "").trim(), sec = (process.env.EBAY_CLIENT_SECRET || "").trim();
    const deOk = doDe && (api || (id && sec));
    if (doDe && !deOk) log("EU-verrokit: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET puuttuu, eBay.de ohitetaan");
    const usageP = path.join(root, "data/ebay_usage.json"), maxVrk = (S.ebay && S.ebay.hakuKutsujaMaxVrk) || 4500;
    let usage = { day, search: 0, items: 0, item: 0 };
    if (!api) try { const u = JSON.parse(fs.readFileSync(usageP, "utf8")); if (u.day === day) usage = Object.assign(usage, u); } catch (e) {}
    // wayke.kaytossa false (16.12.2026, Cloudflare-haaste): ei sivuhakua lainkaan, ei Workeria, ei robots.txt:ää eikä SEK-kurssia (myös testikorvikkeella)
    const page = !doSe ? null : apiSe ? async (u) => { const a = await apiSe(u); return a && a.status === 200 ? { status: 200, text: a.text, via: "testi" } : null; } : makePageFetcher(W, log);
    const fx = doSe && page ? (sekEur ? { rate: sekEur, src: "testi" } : await ecbSekEur(cfg.sekEur || 0.087)) : null;
    let tok = null, deStop = false, seStop = false;
    // Kokonaisaikaraja (11.12.2026): EU-haut eivät saa venyttää yöajoa, vaikka yksittäiset haut hidastuisivat (oletus 6 min, config maxSekuntiaAjo)
    const deadline = Date.now() + (cfg.maxSekuntiaAjo || 360) * 1000;
    // Täysin uudet mallit (Uuden mallin tiedonhakija, 15.12.2026) ensimmäisenä: maxUudetMallitAjo-raja ei saa jättää niitä jonon hännille (järjestys muuten ennallaan)
    for (const { make, model, years, seYears } of [...byModel.values()].sort((a, b) => (b.prio ? 1 : 0) - (a.prio ? 1 : 0))) {
      if (res.models >= maxM) { res.stop = "maxUudetMallitAjo"; break; }
      if (Date.now() > deadline) { res.stop = "aikaraja"; log("EU-verrokit: aikaraja täynnä, loput mallit seuraavassa ajossa"); break; }
      res.models++;
      const ent = {}; for (const y of years) ent[y] = cache.malli[key(make, model, y)] || {};
      // a) Saksa: eBay.de
      if (deOk && !deStop && years.some((y) => !deFresh(ent[y]))) {
        if (res.calls >= (E.maxHautAjo || 40)) deStop = true;
        else if (usage.search + usage.item >= maxVrk) { deStop = true; res.stop = "eBayn vuorokausikiintiö"; }
        else {
          const url = "https://api.ebay.com/buy/browse/v1/item_summary/search?" + new URLSearchParams({ q: (up(make) === "RAM" ? "Dodge RAM " : make + " ") + model, category_ids: String(E.kategoria || 9801),
            filter: "itemLocationCountry:DE,price:[" + (E.minHintaEur || 2000) + "..],priceCurrency:EUR,buyingOptions:{FIXED_PRICE|BEST_OFFER}", limit: "200" }).toString();
          res.calls++; usage.search++; usage.de = (usage.de || 0) + 1;
          try {
            let j = null;
            if (api) { const a = await api(url); j = a.status === 200 ? a.json : null; }
            else {
              tok = tok || await token(id, sec);
              const r = await fetch(url, { headers: { Authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": E.marketplace || "EBAY_DE", "Accept-Language": "de-DE" }, signal: AbortSignal.timeout(15000) });
              if (r.status === 429) { deStop = true; res.stop = "eBay 429"; }
              else { j = r.ok ? await r.json() : null; if (!r.ok) log("EU-verrokit: eBay.de HTTP", r.status, make, model); }
            }
            if (j) for (const y of years) {
              const P = parseDe(j.itemSummaries, { make, model, year: y, tol, minEur: E.minHintaEur || 2000 });
              ent[y] = Object.assign(ent[y], { at: day }); delete ent[y].de;
              if (P.length) { ent[y].de = { p: P.map((x) => x.eur), ids: P.slice(0, 30).map((x) => x.id), src: "eBay.de" }; res.found++; }
            }
          } catch (e) { log("EU-verrokit: eBay.de:", e.name === "TimeoutError" ? "aikakatkaisu 15 s" : e.message); deStop = true; }
        }
      }
      // b) Ruotsi: Wayke.se (vuodet y-tol..y+tol, yksi sivu / vuosi, 1,5 s väli) vain vuosille, joilta puuttuu Nettiauto-hinta ja >= 10 Veron päätöstä (seYears)
      if (page && !seStop && seYears.some((y) => !seFresh(ent[y]))) {
        const ys = [...new Set(seYears.flatMap((y) => Array.from({ length: 2 * tol + 1 }, (_, i) => y - tol + i)))].filter((y) => y >= 1980).sort(), got = [];
        let ok = true, fails = 0;
        for (const y of ys) {
          if (res.wayke >= (W.maxHautAjo || 30)) { seStop = true; ok = false; break; }
          res.wayke++;
          try {
            const r = await page("https://www.wayke.se/sok/" + waykePolku(make, model).join("/") + "/" + y);
            if (!r) { ok = false; if (++fails >= 3) { seStop = true; break; } continue; }
            got.push(...parseWayke(r.text, { make, model, year: y, tol: 0, minSek: W.minHintaSek || 20000 }).map((x) => ({ ...x, id: x.name + x.sek })));
          } catch (e) { log("EU-verrokit: Wayke:", e.message); ok = false; }
          if (!apiSe) await new Promise((r2) => setTimeout(r2, W.valiMs || 1500));
        }
        if (ok || got.length) for (const y of seYears) {
          const P = [...new Map(got.filter((x) => Math.abs(x.y - y) <= tol).map((x) => [x.id, x])).values()];
          ent[y] = Object.assign(ent[y], { seAt: day }); delete ent[y].se;
          if (P.length) { ent[y].se = { p: P.map((x) => Math.round(x.sek * fx.rate)), src: "Wayke", kurssi: +fx.rate.toFixed(5), kurssiLahde: fx.src }; res.foundSe++; }
        }
      }
      for (const y of years) { cache.malli[key(make, model, y)] = ent[y]; queue.delete(key(make, model, y)); }
    }
    if (!api && !apiSe) {
      try { fs.writeFileSync(cacheP, JSON.stringify(cache)); fs.writeFileSync(usageP, JSON.stringify(usage)); } catch (e) { log("EU-verrokit: tallennus:", e.message); }
    }
    log("EU-verrokit: malleja", res.models, "| eBay.de-hakuja", res.calls, "osumia", res.found, "| Wayke-sivuja", res.wayke, "osumia", res.foundSe, res.stop ? "(" + res.stop + ")" : "");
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
  // Wayke (Ruotsi): HTML-fixtuuri -> JSON-LD ja varalla linkkiteksti; SEK -> EUR; 10 mallin raja; virhe ei kaada
  const tmp2 = fs.mkdtempSync(path.join((await import("node:os")).tmpdir(), "eum2-"));
  fs.mkdirSync(path.join(tmp2, "config")); fs.mkdirSync(path.join(tmp2, "data"));
  fs.writeFileSync(path.join(tmp2, "config/eu-verrokit.json"), JSON.stringify({ ...F.config, jaahyPaivaa: 90, maxUudetMallitAjo: 2, wayke: { kaytossa: true, maxHautAjo: 30 } }));
  const W = loadEuMarket(tmp2, { now: new Date("2026-12-09T12:00:00Z") });
  const wl = [];
  const gw = (mk, md, y) => { const r = W.get(mk, md, y); return r; };
  for (const [mk, md] of [["FORD", "BRONCO"], ["JEEP", "WRANGLER"], ["DODGE", "DURANGO"]]) gw(mk, md, 2022);
  const urls = [];
  const rs = await W.refresh({ apiSe: async (u) => { urls.push(u); if (/ford\/bronco\/202[123]$/.test(u)) return { status: 200, text: F.wayke.html }; if (/jeep/.test(u)) return { status: 403, text: "" }; return { status: 200, text: "<html></html>" }; }, sekEur: 0.09, log: (...a) => wl.push(a.join(" ")) });
  if (rs.models !== 2 || rs.stop !== "maxUudetMallitAjo") fail("10 mallin raja (testissä 2)", rs);
  const sw = W.cache.malli["FORD|BRONCO|2022"];
  if (!sw || !sw.se || sw.se.p.length !== F.expect.wayke.n || sw.se.p.sort((a, b) => a - b)[0] !== F.expect.wayke.min) fail("Wayke-ilmoitukset", sw);
  if (!urls.some((u) => /\/sok\/ford\/bronco\/2021$/.test(u))) fail("Wayke-URL", urls);
  { const t = [["Ford", "F-150", "ford/f-serien"], ["FORD", "F250", "ford/f-serien"], ["Ford", "F-350 Super Duty", "ford/f-serien"], ["Ford", "Mustang", "ford/mustang"], ["Dodge", "RAM 1500", "ram/1500"], ["Tesla", "Model Y", "tesla/model-y"]];
    for (const [a, b, c] of t) if (waykePolku(a, b).join("/") !== c) fail("Wayke-mallinimi " + a + " " + b, waykePolku(a, b)); }
  if (WAYKE_HEADERS.Accept !== "text/html,application/xhtml+xml,application/json" || WAYKE_HEADERS["Accept-Language"] !== "sv-SE,sv;q=0.9,en;q=0.8") fail("Wayke-otsakkeet", WAYKE_HEADERS);
  const sew = W.get("FORD", "BRONCO", 2022);
  if (!sew || sew.country !== "SE" || sew.n !== F.expect.wayke.n || sew.vat !== 0.25) fail("Ruotsi takaisinmaksu-syöte", sew);
  if (W.queue.has("DODGE|DURANGO|2022") === false) fail("raja-ylittävä malli jää jonoon", [...W.queue.keys()]);
  // Kohdennus (Patrik 11.12.2026): noSe (Nettiauto-hinta löytyy tai >= 10 Veron päätöstä) → ei Wayke-hakua (eBay.de ennallaan)
  const W3 = loadEuMarket(tmp2, { now: new Date("2026-12-09T12:00:00Z") }); W3.cache.malli = {};
  W3.get("TOYOTA", "TUNDRA", 2022, { noSe: true }); W3.get("GMC", "YUKON", 2022);
  // eBay.de on testikonfiguraatiossa päällä, joten malli jonoutuu yhä Saksan hakuun, mutta noSe-lipulla (Wayke ohitetaan)
  if ((W3.queue.get("TOYOTA|TUNDRA|2022") || { noSe: true }).noSe !== true || !W3.queue.has("GMC|YUKON|2022") || W3.queue.get("GMC|YUKON|2022").noSe) fail("Wayke-kohdennus: noSe-lippu", [...W3.queue.values()]);
  const u3 = []; await W3.refresh({ apiSe: async (u) => { u3.push(u); return { status: 200, text: "<html></html>" }; }, sekEur: 0.09, log: () => {} });
  if (u3.some((u) => /tundra/.test(u)) || !u3.some((u) => /yukon/.test(u))) fail("Wayke-kohdennus: URLit", u3);
  // Wayke pois päältä (Patrik 16.12.2026, Cloudflare-haaste): ei yhtään Wayke-kutsua, ei virhelokia; eBay.de ja ruotsi-taulukko toimivat ennallaan
  { const tmp5 = fs.mkdtempSync(path.join((await import("node:os")).tmpdir(), "eum5-"));
    fs.mkdirSync(path.join(tmp5, "config")); fs.mkdirSync(path.join(tmp5, "data"));
    fs.writeFileSync(path.join(tmp5, "config/eu-verrokit.json"), JSON.stringify({ ...F.config, wayke: { kaytossa: false, worker: { kaytossa: false } } }));
    const W5 = loadEuMarket(tmp5, { now: new Date("2026-12-09T12:00:00Z") }); W5.get("GMC", "YUKON", 2022); W5.get("FORD", "BRONCO", 2022);
    const u5 = [], q5 = [], l5 = [];
    const r5 = await W5.refresh({ api: async (u) => { q5.push(u); return { status: 200, json: F.ebayDe[new URL(u).searchParams.get("q")] || { itemSummaries: [] } }; }, apiSe: async (u) => { u5.push(u); return { status: 200, text: "<html></html>" }; }, sekEur: 0.09, log: (...a) => l5.push(a.join(" ")) });
    if (u5.length || r5.wayke !== 0 || l5.some((x) => /Wayke (HTTP|-haku|:)|Wayke \(Worker\)|robots/.test(x))) fail("Wayke pois: kutsuja tai virhelokia", { u5, l5 });
    if (!q5.length) fail("Wayke pois: eBay.de pitää yhä hakea", q5);
    const s5 = loadEuMarket(tmp5, { now: new Date("2026-12-09T12:00:00Z") }).get("CHEVROLET", "TAHOE", 2021);
    if (!s5 || s5.country !== "SE") fail("Wayke pois: ruotsi-taulukko käytössä", s5);
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, "config/eu-verrokit.json"), "utf8"));
    if (real.wayke && real.wayke.kaytossa === false && real.wayke.worker && real.wayke.worker.kaytossa !== false) fail("Wayke pois: myös worker.kaytossa false", real.wayke.worker); }
  // Täysin uudet mallit (Uuden mallin tiedonhakija, 15.12.2026): prio-lippu vie mallin jonon kärkeen, vaikka se tulisi jonoon viimeisenä (raja 1 malli / ajo)
  { const W4 = loadEuMarket(tmp2, { now: new Date("2026-12-09T12:00:00Z") }); W4.cache.malli = {}; W4.cfg.maxUudetMallitAjo = 1;
    W4.get("TOYOTA", "TUNDRA", 2022, { noSe: true }); W4.get("GMC", "YUKON", 2022); W4.get("RIVIAN", "R2T", 2027, { noSe: true, prio: true });
    if (!W4.queue.get("RIVIAN|R2T|2027").prio || W4.queue.get("GMC|YUKON|2022").prio) fail("prio-lippu jonossa", [...W4.queue.values()]);
    const u4 = []; await W4.refresh({ api: async (u) => { u4.push(new URL(u).searchParams.get("q")); return { status: 200, json: { itemSummaries: [] } }; }, log: () => {} });
    if (u4.length !== 1 || !/R2T/i.test(u4[0])) fail("uusi malli haetaan ensimmäisenä (raja 1 malli / ajo)", u4); }
  const html2 = parseWayke(F.wayke.linkHtml, { make: "FORD", model: "MUSTANG", year: 2021, tol: 1 });
  if (html2.length !== 1 || html2[0].sek !== 569900) fail("Wayke linkkiteksti-varapolku", html2);
  // robots.txt (Waykein oikea sisältö 14.12.2026): /sok sallittu, /api/ ja /listor kielletty; pisin sääntö voittaa; Allow ohittaa lyhyemmän Disallow'in
  const RB = "User-agent: *\nDisallow: /oidc/\nDisallow: /api/\nDisallow: /auth\nDisallow: /listor\nDisallow: /profil\n";
  if (!robotsSallii(RB, "/sok/ford/bronco/2021") || robotsSallii(RB, "/api/x") || robotsSallii(RB, "/listor") || !robotsSallii("", "/api/x") || !robotsSallii("User-agent: *\nDisallow: /sok\nAllow: /sok/ford", "/sok/ford/bronco") || robotsSallii("User-agent: *\nDisallow: /sok\nAllow: /sok/ford", "/sok/jeep")) fail("robots.txt-tulkinta", 0);
  // Sivuhaku: 403 ei saa kiertää maksullisella varapalvelulla (varapalvelu.kaytossa false) eikä lähettää selaimeksi tekeytyvää tunnistetta
  { const calls = []; const realFetch = globalThis.fetch; globalThis.fetch = async (u, o) => { calls.push([String(u), o && o.headers]); return String(u).endsWith("/robots.txt") ? new Response(RB, { status: 200 }) : new Response("blocked", { status: 403, headers: { server: "test" } }); };
    try { const pf = makePageFetcher({ varapalvelu: { kaytossa: false } }, () => {}); process.env.SCRAPFLY_API_KEY = "x"; const r1 = await pf("https://www.wayke.se/sok/ford/bronco/2021"), r2 = await pf("https://www.wayke.se/sok/ford/bronco/2022"), r3 = await pf("https://www.wayke.se/sok/ford/bronco/2023");
      delete process.env.SCRAPFLY_API_KEY;
      if (r1 || r2 || r3 || calls.some((c) => /scrapfly|scrapingbee|firecrawl/.test(c[0]))) fail("Wayke 403: ei varapalvelua / ei kiertoa", calls.map((c) => c[0]));
      if (calls.filter((c) => /\/sok\//.test(c[0])).length !== 2) fail("Wayke: 2 estoa lopettaa suoran haun", calls.map((c) => c[0]));
      if (!/^Mozilla\/5\.0 \(compatible; xauto-data/.test(calls[1][1]["User-Agent"]) || /Chrome|Safari\//.test(calls[1][1]["User-Agent"])) fail("Wayke: tunnistautuva User-Agent", calls[1][1]);
    } finally { globalThis.fetch = realFetch; } }
  // Worker-reitti (16.12.2026): haku kulkee Workerin /wayke-reitin kautta salaisuusotsakkeella; Workerin 403 → suora haku varalla (ei kiertoa); ilman ympäristömuuttujia ei Workeria
  { const calls = []; const realFetch = globalThis.fetch; process.env.WAYKE_WORKER_URL = "https://w.example/"; process.env.WAYKE_SECRET = "s3";
    globalThis.fetch = async (u, o) => { calls.push([String(u), o && o.headers]); if (String(u).startsWith("https://w.example/wayke")) return new Response(JSON.stringify({ status: 200, text: "<html>ok</html>", via: "worker" }), { status: 200 }); return new Response("x", { status: 403 }); };
    try { const pf = makePageFetcher({}, () => {}); const r = await pf("https://www.wayke.se/sok/ford/bronco/2021");
      if (!r || r.text !== "<html>ok</html>" || calls.length !== 1 || calls[0][0] !== "https://w.example/wayke?path=ford%2Fbronco%2F2021" || calls[0][1]["x-wayke-secret"] !== "s3") fail("Worker-reitti", calls);
      calls.length = 0; globalThis.fetch = async (u, o) => { calls.push(String(u)); return new Response("no", { status: 403 }); };
      const pf2 = makePageFetcher({}, () => {}); await pf2("https://www.wayke.se/sok/ford/bronco/2021"); await pf2("https://www.wayke.se/sok/ford/bronco/2022"); await pf2("https://www.wayke.se/sok/ford/bronco/2023");
      if (calls.filter((c) => c.startsWith("https://w.example")).length !== 2 || calls.some((c) => /scrapfly|scrapingbee|firecrawl/.test(c))) fail("Worker 403: 2 yritystä, ei kiertoa", calls);
      delete process.env.WAYKE_WORKER_URL; calls.length = 0; await makePageFetcher({}, () => {})("https://www.wayke.se/sok/ford/bronco/2021");
      if (calls.some((c) => /w\.example/.test(c))) fail("ilman WAYKE_WORKER_URL ei Workeria", calls);
    } finally { globalThis.fetch = realFetch; delete process.env.WAYKE_WORKER_URL; delete process.env.WAYKE_SECRET; } }
  console.log("OK: eu-market Wayke (", sew.n, "ilmoitusta, mediaani", sew.med, "€; 403 → ohitus; 2 mallia/ajo)");
  console.log("OK: eu-market (Saksa", de.n, "ilmoitusta, mediaani", de.med, "€; Ruotsi", se.med, "€; NL", nl.med, "€)");
}
