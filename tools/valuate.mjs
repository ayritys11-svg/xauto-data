// Ajaa 3-portaisen verotusarvolaskennan (tools/valuation.mjs).
//   node tools/valuate.mjs --listings            -> data/valuation.json (kaikki sivun autot, ei vaikuta sivuun)
//   node tools/valuate.mjs --backtest            -> takaisintesti konsoliin
//   node tools/valuate.mjs --car '{"vin":"1FT...","make":"Ford","model":"F-150",...}'  -> yhden auton JSON-erittely
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { makeNormalizer, buildMarket, buildRatios, tier2, choose, valuate, askDiscount, fuelClass, driveClass } from "./valuation.mjs";
import { extract } from "./features.mjs";
import { loadVero, tier1b as T1B } from "./vero-data.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const S = J("config/settings.json");
const N = makeNormalizer(J("data/model_alias.json"));
const NOW = new Date();
const mkt = buildMarket(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "data/nettiauto.json.gz")))), N, NOW);
const LIST = J("data/listings.json").cars;
const NH = J("data/vin_cache.json");
const VD = loadVero(ROOT, N, ["ha"]);
const tier1b = process.argv.includes("--no-vero") ? null : (car) => T1B(car, VD, { N, fuelClass, driveClass, now: NOW.toISOString().slice(0, 10) });
const X = (vin) => { try { return J("data/x/" + vin + ".json"); } catch { return null; } };

// Sivun autot laskentamuotoon. Taso 1 = sivun nykyinen arvio (calc.js-moottori + fetch-listings.mjs).
function fromListing(c) {
  const x = X(c.vin), a = (x && x.a) || {};
  return {
    car: { vin: c.vin, title: c.title, nh: NH[c.vin] || {}, make: c.make, model: String(c.model), trim: c.trim, year: c.year, km: c.km, fuel: c.fuel, drive: c.drivetrain, kw: a.kw || 0, cc: a.cc || 0, body: c.body, reg: c.year + "-07-01", priceUsd: c.priceUsd, fx: c.fx, state: c.state },
    t1: a.V ? { V: a.V, s: a.s, n: a.n, level: a.level, p: a.p, pSrc: a.pSrc, pLo: Math.min(a.p, ...(a.pRange || []), a.same ? a.same.p : a.p), pHi: Math.max(a.p, ...(a.pRange || []), a.same ? a.same.p : a.p), noCompare: !!c.noCompare } : null,
    old: { fiPrice: c.fiPrice, total: c.total && c.total.mid, conf: c.confidence }
  };
}
const ROWS = LIST.map(fromListing);
const hiT1 = (t1) => t1 && !t1.noCompare && (t1.n || 0) >= 3 && (t1.s || 1) <= 0.15;
const ageOf = (y) => Math.max(0, mkt.yNow - (y + 0.5));
const ratioSamples = ROWS.filter((r) => hiT1(r.t1)).map((r) => ({ vin: r.car.vin, make: N.make(r.car.make), age: ageOf(r.car.year), V: r.t1.V, usEur: r.car.priceUsd / r.car.fx }));
const ratios = buildRatios(ratioSamples);

const args = process.argv.slice(2);
const pct = (x) => (x * 100).toFixed(1) + " %";
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };

if (args.includes("--car")) {
  const car = JSON.parse(args[args.indexOf("--car") + 1]);
  car.fx = car.fx || S.usdEurFallback; car.nh = car.nh || NH[car.vin] || {}; car.km = car.km ?? Math.round((car.mileageMiles || 0) * 1.60934);
  let tier1 = null;
  if (car.co2 != null || car.ev) {
    const { loadEngine } = await import("../scripts/engine.mjs");
    const E = loadEngine(ROOT), M = E.M(), reg = car.reg || car.year + "-07-01", W = reg >= "2018-09-01";
    tier1 = () => {
      const r = M.rate(reg, car.co2 || 0, W, !!car.ev);
      const e = M.estimate({ reg, co2: car.ev ? 100 : car.co2, wltp: W, ev: false, make: N.make(car.make) === car.make.toUpperCase() ? car.make : car.make, model: car.model, kw: car.kw || 0, km: car.km, fu: car.fu });
      return e && e.V ? { V: e.V, s: e.s, n: e.n, level: e.level, p: r ? r.p : null, pSrc: r && r.src } : r ? { V: 0, n: 0, p: r.p, pSrc: r.src } : null;
    };
  }
  console.log(JSON.stringify(valuate(car, { N, mkt, ratios, S, tier1, extract, tier1b }), null, 2));
  process.exit(0);
}

if (args.includes("--listings") || args.includes("--backtest")) {
  const out = ROWS.map((r) => valuate(r.car, { N, mkt, ratios, S, tier1: () => r.t1, extract, tier1b }));
  const byTier = {}; out.forEach((o) => { const k = (o.tier || "-") + " " + (o.reliability || "-"); byTier[k] = (byTier[k] || 0) + 1; });
  if (args.includes("--listings")) {
    fs.writeFileSync(path.join(ROOT, "data/valuation.json"), JSON.stringify({ updated: NOW.toISOString(), count: out.length, byTier, cars: out }));
    console.log("data/valuation.json:", out.length, "autoa", byTier);
  }
  if (args.includes("--backtest")) {
    console.log("\n=== Laskentataso sivun", out.length, "autolle ===\n", byTier);

    // A) Taso 2, leave-one-out Nettiautossa: ennustetaan jokaisen ilmoituksen pyyntihinta muista ilmoituksista
    const errA = [], byModel = {}, errAF = [], byModelF = {};
    for (const [k, rows] of mkt.by) for (const r of rows) {
      const fi = { make: k.split("|")[0], model: k.split("|")[1], year: r.year, km: r.km, fuel: r.fc === "HYB" ? "hybrid" : r.fc === "EV" ? "electric" : r.fc === "D" ? "diesel" : "petrol", drive: r.dc === "4WD" ? "awd" : r.dc ? "fwd" : "", kw: r.kw };
      const t = tier2(fi, mkt, N, { exclude: r.id });
      if (!t || t.none) continue;
      const t2f = tier2({ ...fi, features: Object.keys(r.f), trimTokens: r.tt }, mkt, N, { exclude: r.id });
      const e = Math.abs(t.ask / r.price - 1), ef = Math.abs(t2f.ask / r.price - 1); errA.push(e); errAF.push(ef);
      (byModel[k] = byModel[k] || []).push(e); (byModelF[k] = byModelF[k] || []).push(ef);
    }
    console.log("\n=== A) Taso 2 ristiinvalidointi (Nettiauton pyyntihinta muista ilmoituksista) ===");
    console.log("ennusteita", errA.length, "/", [...mkt.by.values()].reduce((a, b) => a + b.length, 0), "· mediaanivirhe", pct(med(errA)), "-> varusteilla", pct(med(errAF)), "· 80 % alle", pct(q(errA, 0.8)), "->", pct(q(errAF, 0.8)));
    for (const [k, a] of Object.entries(byModel).sort((x, y) => y[1].length - x[1].length)) console.log("  ", k.padEnd(28), String(a.length).padStart(4), "mediaanivirhe", pct(med(a)), "-> varusteilla", pct(med(byModelF[k])));

    // B) Taso 2 vs. Taso 1 (Veron päätöksiin perustuva arvio) autoilla, joilla molemmat
    const ratB = [], detB = {};
    ROWS.forEach((r) => { if (!hiT1(r.t1)) return; const t = tier2(r.car, mkt, N); if (!t || t.none) return;
      const x = t.V / r.t1.V; ratB.push(x); const k = N.key(r.car.make, r.car.model); (detB[k] = detB[k] || []).push(x); });
    console.log("\n=== B) Taso 2 (Nettiauto miinus vähennys) / Taso 1 (Veron päätökset), luotettavat Taso 1 -arviot ===");
    console.log("autoja", ratB.length, "· mediaanisuhde", med(ratB).toFixed(3), "· mediaaniero", pct(med(ratB.map((x) => Math.abs(x - 1)))));
    for (const [k, a] of Object.entries(detB)) console.log("  ", k.padEnd(28), String(a.length).padStart(4), "suhde", med(a).toFixed(3));

    // C) Taso 3, 5-kertainen ristiinvalidointi luotettavilla Taso 1 -arvioilla
    const errC = [];
    for (let f = 0; f < 5; f++) {
      const tr = ratioSamples.filter((_, i) => i % 5 !== f), te = ratioSamples.filter((_, i) => i % 5 === f), R = buildRatios(tr);
      for (const s of te) { const g = R.get(s.make, s.age); if (g) errC.push(Math.abs(s.usEur * g.k / s.V - 1)); }
    }
    console.log("\n=== C) Taso 3 (USA-hinta x kerroin) vs. Taso 1, 5-kertainen ristiinvalidointi ===");
    console.log("autoja", errC.length, "· mediaanivirhe", pct(med(errC)), "· 80 % alle", pct(q(errC, 0.8)));

    // D) Ennen / jälkeen: Suomen arvo ja säästö sivun autoissa
    const dV = [], changed = [];
    out.forEach((o, i) => { const old = ROWS[i].old; if (!o.taxable_value_eur || !old.fiPrice) return; const d = o.taxable_value_eur / old.fiPrice - 1; dV.push(d); if (Math.abs(d) > 0.05) changed.push({ t: o.title, old: old.fiPrice, uusi: o.taxable_value_eur, taso: o.tier, rel: o.reliability }); });
    const newOnly = out.filter((o, i) => o.taxable_value_eur && !ROWS[i].old.fiPrice).length;
    const cheaperOld = ROWS.filter((r) => r.old.fiPrice && r.old.total && r.old.total < r.old.fiPrice).length;
    const cheaperNew = out.filter((o) => o.saving_vs_finland_eur > 0).length;
    console.log("\n=== D) Ennen / jälkeen sivun autoissa ===");
    console.log("Suomen arvo muuttui yli 5 %:", changed.length, "/", dV.length, "· mediaanimuutos", pct(med(dV)), "· uusia arvioita (ennen ei vertailua):", newOnly);
    console.log("Suomen hintaa halvempia: ennen", cheaperOld, "· jälkeen", cheaperNew, "/", out.length);
    changed.sort((a, b) => Math.abs(b.uusi / b.old - 1) - Math.abs(a.uusi / a.old - 1)).slice(0, 12).forEach((c) => console.log("  ", c.t.padEnd(48), c.old, "->", c.uusi, "taso", c.taso, c.rel));
    console.log("\nPyyntihintavähennys iän mukaan:", [0, 2, 5, 8, 12].map((a) => a + " v " + pct(askDiscount(a))).join(", "));
  }
  process.exit(0);
}
console.log("Käyttö: node tools/valuate.mjs --listings | --backtest | --car '{...}'");
