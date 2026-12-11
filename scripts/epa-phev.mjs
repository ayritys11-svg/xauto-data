// Varataulukko USA-lataushybridien EPA-CO2-lukemille (config/epa-phev.json, lähde: Patrikin antama 11.12.2026).
// Käytetään vain CARB-verosäästöhuomautukseen, kun data/epa_co2.json:sta ei löydy riviä. Ei koske veroa tai hintaa.
import fs from "node:fs";
import path from "node:path";
const up = (s) => String(s || "").toUpperCase().trim();
export function loadEpaPhev(root) { return JSON.parse(fs.readFileSync(path.join(root, "config/epa-phev.json"), "utf8")); }
// Palauttaa g/km (EPA tailpipe) tai 0. Vain lataushybridille (ptype PB).
export function epaPhevCo2(cfg, { make, model, trim, year, ptype }) {
  if (ptype !== "PB" || !cfg || !Array.isArray(cfg.rivit)) return 0;
  const mk = up(make), txt = (up(model) + " " + up(trim)).trim(), y = +year;
  for (const r of cfg.rivit) {
    if (mk !== up(r.merkki) || !(y >= r.vuosi[0] && y <= r.vuosi[1]) || !(r.co2 > 0)) continue;
    if (new RegExp(r.malli).test(txt)) return r.co2;
  }
  return 0;
}
if (process.argv[1] && process.argv[1].endsWith("epa-phev.mjs") && process.argv.includes("--mock")) {
  const cfg = loadEpaPhev(path.resolve(path.dirname(process.argv[1]), ".."));
  console.log(cfg.rivit.length, "riviä", epaPhevCo2(cfg, { make: "Jeep", model: "Wrangler", trim: "4xe Sahara", year: 2023, ptype: "PB" }));
}
