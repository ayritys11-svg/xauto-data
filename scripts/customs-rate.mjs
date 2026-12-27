// Tullin vahvistama kuukausikurssi (USD → EUR) tullausarvon laskentaan (tulli + maahantuonnin ALV).
// Auton ostohinta ja rahti maksetaan pankin päiväkurssilla (EKP:n päiväkurssi, ks. fetch-listings.mjs usdEur()),
// mutta tulli ja ALV lasketaan Tullin kuukausikurssilla (Patrik 8.12.2026).
//
// Sääntö (unionin tullikoodeksin täytäntöönpanoasetus EU 2015/2447, 146 art.): kuukauden kurssi = EKP:n viitekurssi
// edellisen kuukauden toiseksi viimeiseltä keskiviikolta (jos sinä päivänä ei julkaistu kurssia, viimeisin sitä ennen).
// Tulli julkaisee kurssit sivulla tulli.fi → Valuuttakurssit (-/cr/VVVV-K). Avointa XML/CSV-rajapintaa ei ole (tarkistettu 8.12.2026).
//
// Haku järjestyksessä (luotettava varajärjestelmä):
//   0) config/rates.json → kasin["VVVV-KK"]           (käsin vahvistettu, voittaa aina)
//   1) config/rates.json → kuukaudet["VVVV-KK"], src "Tulli"   (jo haettu tältä kuulta, ei haeta uudelleen)
//   2) tulli.fi:n kuukausisivu (USD-rivi; tarkistetaan että kurssi on ±3 % EKP-säännön kurssista, jos se on tiedossa)
//   3) EKP-sääntö: EKP:n 90 päivän historiasta edellisen kuun toiseksi viimeisen keskiviikon kurssi (sama kuin Tullin oma laskenta)
//   4) config/rates.json → viimeisin tallennettu kuukausi
//   5) pankin päiväkurssi (EKP) ja lopuksi settings.json → usdEurFallback
// Kurssi on muodossa 1 EUR = x USD (kuten EKP), eli euromäärä = USD / kurssi.
import fs from "node:fs";
import path from "node:path";

const RATES = "config/rates.json";
const kkOf = (d) => d.toISOString().slice(0, 7);
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

// Toiseksi viimeinen keskiviikko kuukaudessa (m = 1–12) → "VVVV-KK-PP"
export function penultimateWednesday(y, m) {
  const last = new Date(Date.UTC(y, m, 0)); // kuun viimeinen päivä
  const back = (last.getUTCDay() - 3 + 7) % 7; // päiviä taaksepäin viimeiseen keskiviikkoon
  return iso(y, m - 1, last.getUTCDate() - back - 7);
}
// Kuukauden "VVVV-KK" kurssin päivä: edellisen kuun toiseksi viimeinen keskiviikko
export function ruleDate(kk) {
  const [y, m] = kk.split("-").map(Number);
  return m === 1 ? penultimateWednesday(y - 1, 12) : penultimateWednesday(y, m - 1);
}
// EKP:n historiatiedosto (eurofxref-hist-90d.xml) → { "VVVV-KK-PP": USD-kurssi }
export function parseEcbHist(xml, cur = "USD") {
  const out = {};
  for (const m of String(xml || "").matchAll(/time=['"](\d{4}-\d{2}-\d{2})['"]\s*>([\s\S]*?)<\/Cube>/g)) {
    const u = m[2].match(new RegExp("currency=['\"]" + cur + "['\"]\\s+rate=['\"]([\\d.]+)['\"]"));
    if (u) out[m[1]] = +u[1];
  }
  return out;
}
// EKP-säännön kurssi kuukaudelle: sääntöpäivän kurssi tai viimeisin sitä ennen julkaistu (enintään 7 pv)
export function ecbRule(hist, kk) {
  const want = ruleDate(kk);
  const days = Object.keys(hist || {}).filter((d) => d <= want).sort();
  const d = days[days.length - 1];
  if (!d || (Date.parse(want) - Date.parse(d)) / 864e5 > 7) return null;
  return { rate: hist[d], date: d };
}
// Tullin valuuttakurssisivu (HTML) → USD-kurssi tai null. Sivun voimassaolojaksosta tarkistetaan kuukausi, jos jakso näkyy.
export function parseTulli(html, kk, cur = "USD") {
  const t = String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  const m = t.match(new RegExp("\\b" + cur + "\\b\\s+(\\d+[.,]\\d{2,6})\\b"));
  if (!m) return null;
  const rate = +m[1].replace(",", ".");
  if (!(rate > 0.5 && rate < 2)) return null;
  const [y, mo] = kk.split("-");
  const periods = [...t.matchAll(/\b01\.(\d{1,2})\.(\d{4})\b/g)].map((x) => x[2] + "-" + x[1].padStart(2, "0"));
  if (periods.length && !periods.includes(y + "-" + mo)) return null; // sivu on toiselta kuulta
  return rate;
}
export function tulliUrl(kk) {
  const [y, m] = kk.split("-").map(Number);
  return "https://tulli.fi/en/about-us/materials/currency-conversion-rates/-/cr/" + y + "-" + m;
}

// Valitsee kurssin varajärjestyksessä. Puhdas funktio (testattavissa ilman verkkoa).
// file = config/rates.json sisältö, tulli = Tullin sivulta jäsennetty kurssi tai null, rule = ecbRule() tai null, bank = { rate, date }
export function pickCustomsRate({ kk, file, tulli, rule, bank, fallback }) {
  const F = file || {}, K = F.kuukaudet || {};
  if (F.kasin && +F.kasin[kk] > 0) return { rate: +F.kasin[kk], kk, src: "Tulli (vahvistettu käsin)" };
  if (K[kk] && K[kk].src === "Tulli" && +K[kk].usd > 0) return { rate: +K[kk].usd, kk, src: "Tulli" };
  if (tulli && (!rule || Math.abs(tulli / rule.rate - 1) <= 0.03)) return { rate: tulli, kk, src: "Tulli" };
  if (rule) return { rate: rule.rate, kk, src: "EKP " + rule.date + " (Tullin laskusääntö)", date: rule.date };
  if (K[kk] && +K[kk].usd > 0) return { rate: +K[kk].usd, kk, src: K[kk].src };
  const last = Object.keys(K).filter((k) => k < kk && +K[k].usd > 0).sort().pop();
  if (last) return { rate: +K[last].usd, kk: last, src: (K[last].src || "Tulli") + " (viimeisin tallennettu, " + last + ")" };
  if (bank && bank.rate > 0) return { rate: bank.rate, kk, src: "pankin päiväkurssi (EKP " + bank.date + ")" };
  return { rate: fallback, kk, src: "asetukset (usdEurFallback)" };
}

async function get(url, ms = 20000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { signal: ac.signal, headers: { "user-agent": "xauto-data/1.0" } }); return r.ok ? await r.text() : null; }
  catch (e) { return null; } finally { clearTimeout(t); }
}

// Yöajon kutsu: hakee ja tallentaa kuluvan kuun Tullin kurssin config/rates.json-tiedostoon. mock = ei verkkoa eikä kirjoitusta.
export async function customsRate({ ROOT, today, bank, fallback, mock }) {
  const kk = kkOf(today || new Date()), fp = path.join(ROOT, RATES);
  let file = {}; try { file = JSON.parse(fs.readFileSync(fp, "utf8")); } catch (e) {}
  const K = file.kuukaudet || {};
  if (mock) return pickCustomsRate({ kk, file: {}, tulli: null, rule: null, bank: null, fallback }); // testiajo: aina usdEurFallback, ei verkkoa
  const cached = (file.kasin && +file.kasin[kk] > 0) || (K[kk] && K[kk].src === "Tulli");
  let rule = null, tulli = null;
  if (!cached) {
    rule = ecbRule(parseEcbHist(await get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml")), kk);
    tulli = parseTulli(await get(tulliUrl(kk)), kk);
    if (tulli == null) tulli = parseTulli(await get("https://tulli.fi/en/about-us/materials/currency-conversion-rates"), kk);
  }
  const R = pickCustomsRate({ kk, file, tulli, rule, bank, fallback });
  // Tallennetaan vain Tullin tai EKP-säännön kurssi (ei pankin kurssia eikä vanhaa kuukautta tämän kuun nimellä)
  const srcN = R.src.startsWith("Tulli") ? "Tulli" : "EKP-sääntö";
  if (!cached && R.kk === kk && /^(Tulli|EKP)/.test(R.src) && !(K[kk] && K[kk].src === srcN && K[kk].usd === R.rate)) {
    K[kk] = { usd: R.rate, src: srcN, ...(rule ? { ekpPaiva: rule.date, ekp: rule.rate } : {}), haettu: new Date().toISOString().slice(0, 10) };
    const keep = Object.keys(K).sort().slice(-24); // 2 vuotta talteen
    file.kuukaudet = Object.fromEntries(keep.map((k) => [k, K[k]]));
    try { fs.writeFileSync(fp, JSON.stringify(file, null, 1) + "\n"); } catch (e) { console.error("rates.json ei tallentunut:", e.message); }
  }
  return R;
}

// Kanadan dollari (27.12.2026): sama sääntö ja varajärjestys kuin USD:llä. Kurssit config/rates.json → kuukaudetCad / kasinCad (1 EUR = x CAD).
// Palauttaa null, jos mitään kurssia ei saada (silloin käytetään eBayn USD-muunnosta, ei arvattua CAD-kurssia).
export async function customsRateCad({ ROOT, today, bank }) {
  const kk = kkOf(today || new Date()), fp = path.join(ROOT, RATES);
  let file = {}; try { file = JSON.parse(fs.readFileSync(fp, "utf8")); } catch (e) {}
  const K = file.kuukaudetCad || {}, F = { kasin: file.kasinCad || {}, kuukaudet: Object.fromEntries(Object.entries(K).map(([k, v]) => [k, { usd: v.cad, src: v.src }])) };
  const cached = +F.kasin[kk] > 0 || (K[kk] && K[kk].src === "Tulli");
  let rule = null, tulli = null;
  if (!cached) {
    rule = ecbRule(parseEcbHist(await get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml"), "CAD"), kk);
    tulli = parseTulli(await get(tulliUrl(kk)), kk, "CAD");
  }
  const R = pickCustomsRate({ kk, file: F, tulli, rule, bank, fallback: null });
  if (!(R.rate > 0)) return null;
  const srcN = R.src.startsWith("Tulli") ? "Tulli" : "EKP-sääntö";
  if (!cached && R.kk === kk && /^(Tulli|EKP)/.test(R.src) && !(K[kk] && K[kk].src === srcN && K[kk].cad === R.rate)) {
    K[kk] = { cad: R.rate, src: srcN, ...(rule ? { ekpPaiva: rule.date, ekp: rule.rate } : {}), haettu: new Date().toISOString().slice(0, 10) };
    file.kuukaudetCad = Object.fromEntries(Object.keys(K).sort().slice(-24).map((k) => [k, K[k]]));
    try { fs.writeFileSync(fp, JSON.stringify(file, null, 1) + "\n"); } catch (e) { console.error("rates.json (CAD) ei tallentunut:", e.message); }
  }
  return R;
}
