// Suomen markkinahinta Nettiautosta: saman mallin ja käyttövoiman myynnissä olevat autot (vuosi ±1, km ±35 000; harvoilla ±2 v ja ±60 000 km).
// Data: data/nettiauto.json.gz (tools/fetch-nettiauto.mjs). Teho ±20 %. Palauttaa { n, med, lo, hi, w } tai null, jos verrokkeja alle 3.
// Mukana myös Nettiauton ulkomailla myytävät (esim. Tallinna) ja verottamattomat ilmoitukset Suomen verollisiksi muunnettuina (naHinta, 15.12.2026).
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";

const fuelKey = (f) => {
  f = String(f || "").toLowerCase();
  if (/sähkö|electric$|^electric/.test(f) && !/hybrid/.test(f)) return "ev";
  if (/hybrid|hybridi/.test(f)) return "hy";
  if (/diesel/.test(f)) return "di";
  return "pe";
};
// Ulkomainen / verottamaton ilmoitus: { abroad: true } tai { taxFree: true } (muuten ei kenttiä, data pysyy tiiviinä)
const TAXFREE_RE = /\b(verottamaton|veroton|verot(?:ta)? maksamatta|autovero(?:a)? maksamatta|ilman autoveroa|ei verotettu|tax[- ]?free)\b/i;
export function ulkomainen(x) {
  const c = String(x.country ?? "").toUpperCase();
  if ((c && c !== "FI") || /suomen ulkopuolella/i.test(String(x.region ?? ""))) return { abroad: true };
  if (x.taxFree === true || TAXFREE_RE.test([x.variant, x.shortText, x.priceTaxNote, x.title].filter(Boolean).join(" "))) return { taxFree: true };
  return {};
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Ulkomaisen tai verottamattoman Nettiauto-ilmoituksen hinta Suomen verollisena vastineena (Verohallinnon takaisinmaksukaava, kuten
// scripts/verotusarvo.mjs takaisinmaksu): hinta / (1 + maan ALV) × 1,255 / (1 − veroprosentti). Suomessa verottamaton: ALV 25,5 % →
// hinta / (1 − p). p = kohdeauton veroprosentti (sama malli → sama CO2-luokka). Ilman p:tä null (ilmoitusta ei voi verrata).
// Suomen verollinen ilmoitus palautetaan sellaisenaan. alv = config/eu-verrokit.json → alv (maa → osuus), tuntematon maa 0,21.
export function naHinta(r, p, alv = {}, vatFi = 0.255) {
  if (!r || !(r.price > 0)) return null;
  const f = r.abroad || r.taxFree ? r : { ...r, ...ulkomainen(r) };
  if (!f.abroad && !f.taxFree) return r.price;
  if (typeof p !== "number" || !(p >= 0 && p < 100)) return null;
  const vat = f.abroad ? (alv[String(r.country || "").toUpperCase()] ?? 0.21) : vatFi;
  return (r.price / (1 + vat)) * (1 + vatFi) / (1 - p / 100);
}

export function loadNettiauto(root) {
  const p = path.join(root, "data/nettiauto.json.gz");
  if (!fs.existsSync(p)) return null;
  const by = {};
  for (const c of JSON.parse(zlib.gunzipSync(fs.readFileSync(p)))) {
    if (!c.price || c.price < 1000 || !c.year) continue;
    Object.assign(c, ulkomainen(c)); // vanhat rivit ilman lippua: alue "Suomen ulkopuolella"
    const k = norm(c.make) + "|" + norm(c.model) + "|" + fuelKey(c.fuel);
    (by[k] = by[k] || []).push(c);
  }
  return by;
}

// car.p / car.autovero.p = veroprosentti: ulkomaiset ja verottamattomat ilmoitukset muunnetaan Suomen verolliseksi (naHinta), muuten ne jätetään pois.
// alv = maa → ALV (config/eu-verrokit.json). Tulos { n, nUlk (muunnettuja ulkomaisia/verottamattomia), med, lo, hi, w }.
export function fiMarket(by, car, alv = {}) {
  if (!by) return null;
  const pv = car.p != null ? car.p : car.autovero && car.autovero.p;
  const pool = (by[norm(car.make) + "|" + norm(car.model) + "|" + fuelKey(car.fuel)] || [])
    .map((c) => (c.abroad || c.taxFree ? { ...c, price: naHinta(c, pv, alv), ulk: 1 } : c)).filter((c) => c.price > 0);
  const km = car.km || 0, hp = car.hp || (car.autovero && car.autovero.kw ? car.autovero.kw / 0.7355 : 0);
  // Teho ±20 %, kun se tiedetään molemmista (esim. Mustang EcoBoost vs. V8 ovat eri hintaisia)
  const hpOk = (c) => !hp || !c.hp || Math.abs(c.hp - hp) / hp <= 0.2;
  for (const [dy, dk, w] of [[1, 35000, 0], [2, 60000, 1]]) {
    const rows = pool.filter((c) => Math.abs(c.year - car.year) <= dy && (c.km == null || !km || Math.abs(c.km - km) <= dk) && hpOk(c));
    const hit = rows.map((c) => c.price).sort((a, b) => a - b), nUlk = rows.filter((c) => c.ulk).length;
    if (hit.length < 3) continue;
    const cut = hit.length >= 10 ? Math.floor(hit.length * 0.1) : 0, x = hit.slice(cut, hit.length - cut);
    const q = (f) => x[Math.min(x.length - 1, Math.floor(f * x.length))];
    return { n: hit.length, ...(nUlk ? { nUlk } : {}), med: Math.round(q(0.5) / 100) * 100, lo: Math.round(q(0.25) / 100) * 100, hi: Math.round(q(0.75) / 100) * 100, w };
  }
  return null;
}
