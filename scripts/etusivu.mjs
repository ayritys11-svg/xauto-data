#!/usr/bin/env node
// Etusivun kevyt data (Patrik 15.12.2026): data/etusivu.json = vain etusivulla heti näytettävät autot (sama valinta kuin
// listings.js featured()) + kokonaismäärä. Sivu piirtää kortit siitä heti (muutama kt) ja lataa koko data/listings.json rinnalla.
// Jos tiedosto puuttuu tai on vanha, sivu toimii kuten ennen (koko data piirtää kortit). Ei muuta mitään muuta.
// Käyttö: node scripts/etusivu.mjs   (ajetaan listings.yml / fbmp.yml / vin-refresh.yml:ssä ennen Tallenna-vaihetta)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
export const LIMIT = 12;
// Sama järjestys kuin listings.js featured(): ensin säästävät (suurin säästö ensin) vuorotellen eri malleista, sitten harvinaisimmat
export function valitse(cars, limit = LIMIT) {
  const withImg = cars.filter((c) => c.img && !c.hintaTarkistus);
  const good = withImg.filter((c) => c.saving > 0).sort((a, b) => b.saving - a.saving);
  const rest = withImg.filter((c) => !(c.saving > 0)).sort((a, b) => (a.fleet || 0) - (b.fleet || 0));
  function rounds(list, max) {
    const g = {}, order = [], out = [];
    list.forEach((c) => { const k = c.make + "|" + c.model; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(c); });
    for (let r = 0; r < 60 && out.length < max; r++) { let added = false; order.forEach((k) => { if (out.length < max && g[k][r]) { out.push(g[k][r]); added = true; } }); if (!added) break; }
    return out;
  }
  let pick = rounds(good, limit); if (pick.length < limit) pick = pick.concat(rounds(rest, limit - pick.length));
  return pick;
}
// Kevyt hakuluettelo (16.12.2026): kaikki sivun merkit ja mallit sekä muutama valikkolista, jotta etusivun hakupalkki ja valikot
// ovat heti täynnä ilman koko data/listings.json -tiedostoa. mm = merkki -> mallit (sama nimeäminen kuin listings.js modelName),
// fu/bo/ge/dr = käyttövoimat, korimallit, vaihteistot ja vetotavat (raaka-arvot), yr = [vanhin, uusin] vuosimalli.
export function luettelo(cars) {
  const mm = {}, set = { fu: new Set(), bo: new Set(), ge: new Set(), dr: new Set() };
  let y0 = 9999, y1 = 0;
  for (const c of cars) {
    if (!c.make) continue;
    const m = /^\d/.test(c.model || "") ? c.make + " " + c.model : c.model || "";
    (mm[c.make] ||= new Set()).add(m);
    if (c.fuel) set.fu.add(c.fuel); if (c.body) set.bo.add(c.body === "Avoauto" ? "Sedan" : c.body);
    if (c.transmission) set.ge.add(c.transmission); if (c.drivetrain) set.dr.add(c.drivetrain);
    if (c.year) { y0 = Math.min(y0, c.year); y1 = Math.max(y1, c.year); }
  }
  const out = { mm: {}, fu: [...set.fu].sort(), bo: [...set.bo].sort(), ge: [...set.ge].sort(), dr: [...set.dr].sort(), yr: y1 ? [y0, y1] : null };
  Object.keys(mm).sort().forEach((k) => { out.mm[k] = [...mm[k]].filter(Boolean).sort(); });
  return out;
}
// Etusivun hakukortin luvut ilman valintoja (Patrik 16.12.2026): count = "Hae (N autoa)", ng = "Vain Suomen hintaa halvemmat (N)",
// nr = "Vain harvinaiset mallit Suomessa (N)". Samat säännöt kuin listings.js ok() (saving > 0) ja isRare() (fleet < RARE), joten luku ei vaihdu,
// kun koko data korvaa kevyen. RARE on sama kuin listings.js:n `var RARE = 1500` (engine-test vertaa).
export const RARE = 1500;
export function luvut(cars) {
  return { ng: cars.filter((c) => c.saving != null && c.saving > 0).length, nr: cars.filter((c) => c.fleet != null && c.fleet < RARE).length };
}
export function rakenna(L, limit = LIMIT) {
  const cars = L.cars || [];
  return { updated: L.updated, fx: L.fx, fxT: L.fxT, mock: !!L.mock, count: cars.length, slim: true, lite: { ...luettelo(cars), ...luvut(cars) }, cars: valitse(cars, limit) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8"));
  const out = rakenna(L);
  if (!out.cars.length) { console.log("Etusivun data: ei autoja, tiedostoa ei kirjoiteta"); process.exit(0); }
  fs.writeFileSync(path.join(ROOT, "data/etusivu.json"), JSON.stringify(out));
  console.log(`Etusivun data: ${out.cars.length} autoa, ${Object.keys(out.lite.mm).length} merkkiä, ${(JSON.stringify(out).length / 1024).toFixed(0)} kt (koko kanta ${out.count})`);
}
