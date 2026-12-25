// Tarkkuusmittari (25.12.2026): ennustetaan Veron todelliset päätökset käyttäen vain aiempia tietoja. Vain luku, ei muuta mitään.
// Mittaa sivun mallit: (1) moottorin arvio, (2) tuoreet 12 kk päätökset (tier1b, >= 5 kpl), (3) vanha yhdistelmä,
// sekä ennen 2008 autojen todellisen veroprosentin vs. moottorin ikäluokkataulukko.
// Ei mittaa Nettiauto-tarkennusta eikä kilometrikorjausta.
//   node tools/backtest-tarkkuus.mjs [alku] [loppu]   (oletus: aineiston viimeinen kuukausi)
// Huom. moottorin valmiit taulukot (autovero_core, analog) on rakennettu 31.10.2026 asti: sitä vanhemmat kuukaudet suosivat moottoria.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeNormalizer, fuelClass, driveClass } from "./valuation.mjs";
import { loadVero, tier1b } from "./vero-data.mjs";
import { loadEngine } from "../scripts/engine.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const N = makeNormalizer(read("data/model_alias.json"));
const VD = loadVero(ROOT, N, ["ha"]);
const FROM = process.argv[2] || VD.end.slice(0, 7) + "-01", TO = process.argv[3] || "9999";
const RD = Date, NOW = RD.parse(FROM);
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const M = loadEngine(ROOT).M();

const site = new Map();
for (const c of read("data/listings.json").cars) site.set(N.key(c.make, String(c.model)), [c.make, String(c.model)]);
const fuel = { B: ["bensiini", "Bensiini"], D: ["diesel", "Diesel"], HYB: ["hybrid", "Hybridi"], EV: ["sähkö", "Sähkö"] };
const res = [];
for (const [k, [mk, md]] of site) for (const r of VD.by.get(k) || []) {
  if (r.dec < FROM || r.dec >= TO) continue;
  const E = M.estimate({ reg: r.reg, co2: 100, wltp: r.reg >= "2018-09-01", ev: false, make: mk.toUpperCase(), model: md.toUpperCase(), kw: r.kw, km: r.kmK * 1000, fu: fuel[r.fc][1] });
  const B = tier1b({ make: mk, model: md, reg: r.reg, km: r.kmK * 1000, fuel: fuel[r.fc][0], drive: r.dc === "4WD" ? "awd" : "fwd", kw: r.kw }, VD, { N, fuelClass, driveClass, now: FROM, before: FROM });
  if (!E || E.error || !(E.V > 0) || (E.n || 0) < 3 || !B || !(B.n >= 5) || !B.last12) continue;
  const w1 = 1 / Math.max(E.s || 0.3, 0.04) ** 2, w2 = 1 / B.s ** 2;
  res.push({ V: r.V, engine: { V: E.V, s: E.s || 0.3 }, recent: B, blend: { V: Math.exp((w1 * Math.log(E.V) + w2 * Math.log(B.V)) / (w1 + w2)), s: 1 / Math.sqrt(w1 + w2) } });
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const pct = (x) => (x * 100).toFixed(1) + " %";
console.log("Päätökset", FROM, "–", TO === "9999" ? VD.end : TO, "· vertailtavia", res.length);
for (const [name, key] of [["moottori", "engine"], ["yhdistelmä (vanha)", "blend"], ["tuoreet 12 kk (uusi)", "recent"]]) {
  if (!res.length) break;
  const e = res.map((x) => Math.abs(x[key].V / x.V - 1));
  console.log(name.padEnd(22), "mediaanivirhe", pct(med(e)), "· ±10 %:", pct(e.filter((v) => v <= 0.1).length / e.length),
    "· 80 %:n haarukkaan osui", pct(res.filter((x) => Math.abs(Math.log(x.V / x[key].V)) <= 1.28 * x[key].s).length / res.length));
}
const old = [];
for (const rows of loadVero(ROOT, N).by.values()) for (const r of rows) {
  const y = +r.reg.slice(0, 4);
  if (r.dec < FROM || r.dec >= TO || y >= 2008 || y < 1958 || !(r.tax > 0)) continue;
  const p = M.estimate({ reg: r.reg, co2: 0, make: "X", model: "X", kw: r.kw, km: 0 }).p;
  old.push({ y, cc: r.cc, real: r.p, ours: p });
}
console.log("\nEnnen 2008: päätöksiä", old.length, "· veroprosentti (mediaani)");
for (const [lo, hi] of [[1958, 1992], [1993, 1997], [1998, 2002], [2003, 2007]]) for (const big of [false, true]) {
  const L = old.filter((x) => x.y >= lo && x.y <= hi && (x.cc >= 4000) === big);
  if (L.length) console.log(" ", lo + "–" + hi, big ? ">= 4,0 l" : "<  4,0 l", "n", L.length, "· Vero", med(L.map((x) => x.real)), "% · moottori", med(L.map((x) => x.ours)), "%");
}
