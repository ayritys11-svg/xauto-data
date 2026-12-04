// Takaisintesti oikeilla Veron päätöksillä: ennustetaan jokainen sivun mallien päätös (8–10/2026)
// käyttäen vain sitä aiempia päätöksiä (tools/vero-data.mjs: tier1b). Verrataan verotusarvoa ja autoveroa €.
//   node tools/backtest-vero.mjs [alkupäivä]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeNormalizer, fuelClass, driveClass } from "./valuation.mjs";
import { loadVero, tier1b } from "./vero-data.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const N = makeNormalizer(JSON.parse(fs.readFileSync(path.join(ROOT, "data/model_alias.json"), "utf8")));
const VD = loadVero(ROOT, N, ["ha"]);
const site = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8")).cars.map((c) => N.key(c.make, String(c.model))));
const from = process.argv[2] || "2026-08-01";
const back = { B: "bensiini", D: "diesel", HYB: "hybrid", EV: "sähkö" };
const res = [], by = {};
for (const k of site) for (const r of VD.by.get(k) || []) {
  if (r.dec < from) continue;
  const [mk, md] = k.split("|");
  const t = tier1b({ make: mk, model: md, reg: r.reg, km: r.kmK * 1000, fuel: back[r.fc], drive: r.dc === "4WD" ? "awd" : "fwd", kw: r.kw }, VD, { N, fuelClass, driveClass, now: r.dec, before: r.dec });
  if (!t || !t.n) continue;
  const eV = t.V / r.V - 1, eT = r.tax > 0 ? (t.V * t.p / 100) / r.tax - 1 : null;
  const inR = r.V >= t.lo * 0.999 && r.V <= t.hi * 1.001;
  res.push({ k, eV, eT, n: t.n, last12: t.last12, inR, sV: eV }); (by[k] = by[k] || []).push({ eV, eT });
}
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const P = (x) => (x * 100).toFixed(1) + " %";
const sum = (L, lab) => {
  const v = L.map((x) => Math.abs(x.eV)), t = L.filter((x) => x.eT != null).map((x) => Math.abs(x.eT));
  console.log(lab.padEnd(30), String(L.length).padStart(4), "| verotusarvo: mediaani", P(med(v)), "keski", P(mean(v)), "±5 %:", P(v.filter((x) => x <= 0.05).length / v.length), "±10 %:", P(v.filter((x) => x <= 0.1).length / v.length),
    "| autovero €:", t.length ? "mediaani " + P(med(t)) + " keski " + P(mean(t)) + " ±5 %: " + P(t.filter((x) => x <= 0.05).length / t.length) + " ±10 %: " + P(t.filter((x) => x <= 0.1).length / t.length) : "(sähkö 0 €)");
};
console.log("Päätöksiä yhteensä", VD.n, "· uusin", VD.end, "· testi", from, "alkaen, sivun mallit\n");
sum(res, "KAIKKI");
sum(res.filter((x) => x.last12 && x.n >= 5), "vähintään 5 tuoretta verrokkia");
sum(res.filter((x) => x.n < 5), "alle 5 verrokkia");
console.log("harha (mediaani, etumerkillinen)", P(med(res.map((x) => x.sV))));
console.log("80 %:n haarukkaan osui", P(res.filter((x) => x.inR).length / res.length), "\n");
for (const [k, L] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) sum(L, k);
