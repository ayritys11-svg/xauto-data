// Laskentamoottorin regressiotesti: ajaa calc.js:n moottorin (engine.mjs) kiinteillä syötteillä ja vertaa
// tuloksia tallennettuun tulokseen tests/engine-golden.json. Aja aina calc.js/calc-data.js/calc-co2.js/calc-vero.js-muutosten jälkeen.
//   node scripts/engine-test.mjs           -> vertaa (exit 1 jos ero)
//   node scripts/engine-test.mjs --update  -> tallentaa uuden vertailutuloksen (vain kun kaavaa on tarkoituksella muutettu)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const RD = Date, T0 = RD.parse("2026-12-07T12:00:00Z"); // päivä kiinnitetty: arvio riippuu tämän päivän päivämäärästä
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [T0])); } static now() { return T0; } };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { loadEngine } = await import("./engine.mjs");
const X = loadEngine(ROOT), M = X.M();
const CARS = [
  ["TOYOTA", "RAV4 HYBRID", 131, "2021-04-13", "HB"], ["FORD", "MUSTANG", 336, "2019-05-01", "B"], ["FORD", "F150", 298, "2018-10-10", "B"],
  ["RAM", "1500", 295, "2020-03-01", "B"], ["TESLA", "MODEL Y", 378, "2023-09-01", "E"], ["VOLKSWAGEN", "GOLF", 85, "2016-02-01", "B"],
  ["DODGE", "CHALLENGER", 280, "2015-06-01", "B"], ["CHEVROLET", "CORVETTE", 370, "2021-08-01", "B"], ["BMW", "X5", 195, "2012-05-01", "D"],
  ["VOLVO", "V70", 120, "2005-03-15", "D"], ["MERCEDES-BENZ", "E 300", 180, "2001-06-01", "B"], ["JEEP", "WRANGLER", 209, "2019-07-01", "B"],
];
const out = [];
for (const [mk, md, kw, reg, fu] of CARS) {
  const W = reg >= "2018-09-01";
  for (const co2 of [0, 150, 250]) { out.push(M.rate(reg, co2, W, false)); out.push(M.estimate({ reg, co2, wltp: W, ev: false, make: mk, model: md, kw, km: 60000, fu })); }
  out.push(M.estimate({ reg, co2: 100, wltp: W, ev: fu === "E", make: mk, model: md, kw, km: 30000, price: 30000 }));
  out.push(X.anP(mk, md, kw, reg), X.sameCar(mk, md, kw, reg), X.empP(mk, md, kw, reg), X.epaLookup(mk, md, reg, 0), X.lookupCo2(mk, md, kw, reg, fu, 0), X.anResolve(mk, md, kw));
}
const got = JSON.stringify(out, null, 0).replace(/},/g, "},\n"), file = path.join(ROOT, "tests/engine-golden.json");
if (process.argv.includes("--update") || !fs.existsSync(file)) { fs.writeFileSync(file, got); console.log("Tallennettu", file, out.length, "tulosta"); process.exit(0); }
const want = fs.readFileSync(file, "utf8");
if (got === want) { console.log("OK: moottori laskee", out.length, "tulosta täsmälleen kuten ennen."); process.exit(0); }
const g = got.split("\n"), w = want.split("\n"), i = g.findIndex((l, k) => l !== w[k]);
console.error("VIRHE: tulos muuttui (rivi " + (i + 1) + ")\n  ennen: " + (w[i] || "").slice(0, 300) + "\n  nyt:   " + (g[i] || "").slice(0, 300)); process.exit(1);
