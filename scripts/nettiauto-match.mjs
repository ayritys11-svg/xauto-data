// Suomen markkinahinta Nettiautosta: saman mallin ja käyttövoiman myynnissä olevat autot (vuosi ±1, km ±35 000; harvoilla ±2 v ja ±60 000 km).
// Data: data/nettiauto.json.gz (tools/fetch-nettiauto.mjs). Teho ±20 %. Palauttaa { n, med, lo, hi, w } tai null, jos verrokkeja alle 3.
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
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function loadNettiauto(root) {
  const p = path.join(root, "data/nettiauto.json.gz");
  if (!fs.existsSync(p)) return null;
  const by = {};
  for (const c of JSON.parse(zlib.gunzipSync(fs.readFileSync(p)))) {
    if (!c.price || c.price < 1000 || !c.year) continue;
    const k = norm(c.make) + "|" + norm(c.model) + "|" + fuelKey(c.fuel);
    (by[k] = by[k] || []).push(c);
  }
  return by;
}

export function fiMarket(by, car) {
  if (!by) return null;
  const pool = by[norm(car.make) + "|" + norm(car.model) + "|" + fuelKey(car.fuel)] || [];
  const km = car.km || 0, hp = car.hp || (car.autovero && car.autovero.kw ? car.autovero.kw / 0.7355 : 0);
  // Teho ±20 %, kun se tiedetään molemmista (esim. Mustang EcoBoost vs. V8 ovat eri hintaisia)
  const hpOk = (c) => !hp || !c.hp || Math.abs(c.hp - hp) / hp <= 0.2;
  for (const [dy, dk, w] of [[1, 35000, 0], [2, 60000, 1]]) {
    const hit = pool.filter((c) => Math.abs(c.year - car.year) <= dy && (c.km == null || !km || Math.abs(c.km - km) <= dk) && hpOk(c)).map((c) => c.price).sort((a, b) => a - b);
    if (hit.length < 3) continue;
    const cut = hit.length >= 10 ? Math.floor(hit.length * 0.1) : 0, x = hit.slice(cut, hit.length - cut);
    const q = (f) => x[Math.min(x.length - 1, Math.floor(f * x.length))];
    return { n: hit.length, med: Math.round(q(0.5) / 100) * 100, lo: Math.round(q(0.25) / 100) * 100, hi: Math.round(q(0.75) / 100) * 100, w };
  }
  return null;
}
