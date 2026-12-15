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
export function rakenna(L, limit = LIMIT) {
  return { updated: L.updated, fx: L.fx, fxT: L.fxT, mock: !!L.mock, count: (L.cars || []).length, slim: true, cars: valitse(L.cars || [], limit) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8"));
  const out = rakenna(L);
  if (!out.cars.length) { console.log("Etusivun data: ei autoja, tiedostoa ei kirjoiteta"); process.exit(0); }
  fs.writeFileSync(path.join(ROOT, "data/etusivu.json"), JSON.stringify(out));
  console.log(`Etusivun data: ${out.cars.length} autoa, ${(JSON.stringify(out).length / 1024).toFixed(0)} kt (koko kanta ${out.count})`);
}
