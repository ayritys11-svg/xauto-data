// NHTSA:n ilmaiset rajapinnat (ei avainta): takaisinkutsut, kuluttajien viat ja törmäystestitähdet malli + vuosimalli -tasolla.
// Tulos välimuistiin (data/nhtsa_extra.json), joten sama malli haetaan vain kerran ja päivitetään harvoin.
import fs from "node:fs";
import path from "node:path";

const TTL_DAYS = 14, CONC = 3, BUDGET_MS = 8 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Yritetään uudelleen: NHTSA:n rajapinta on ajoittain hidas tai palauttaa 5xx / 429
const J = async (u) => {
  let err;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(u, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60000) });
      if (r.ok) return await r.json();
      err = new Error("HTTP " + r.status);
      if (r.status !== 429 && r.status < 500) break;
    } catch (e) { err = e; }
    await sleep(1500 * (a + 1));
  }
  throw err;
};
const q = encodeURIComponent;

async function one(make, model, year) {
  const base = `make=${q(make)}&model=${q(model)}&modelYear=${year}`;
  const o = { t: Date.now() };
  // Takaisinkutsut
  const rc = await J(`https://api.nhtsa.gov/recalls/recallsByVehicle?${base}`);
  const R = (rc.results || []).slice().sort((a, b) => String(b.ReportReceivedDate).split("/").reverse().join("").localeCompare(String(a.ReportReceivedDate).split("/").reverse().join("")));
  o.rc = { n: R.length, items: R.slice(0, 6).map((x) => [x.ReportReceivedDate, String(x.Component || "").split(":")[0], x.NHTSACampaignNumber, x.parkIt ? 1 : 0]) };
  // Kuluttajien ilmoittamat viat: vain lukumäärät
  const cp = await J(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${base}`);
  const C = cp.results || [], by = {};
  let crash = 0, fire = 0, inj = 0, dead = 0;
  for (const x of C) {
    for (const k of String(x.components || "").split(",")) { const t = k.trim().split(":")[0]; if (t) by[t] = (by[t] || 0) + 1; }
    if (x.crash) crash++; if (x.fire) fire++; inj += +x.numberOfInjuries || 0; dead += +x.numberOfDeaths || 0;
  }
  o.cp = { n: cp.count != null ? cp.count : C.length, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4), crash, fire, inj, dead };
  // Törmäystestitähdet (NCAP)
  try {
    const v = await J(`https://api.nhtsa.gov/SafetyRatings/modelyear/${year}/make/${q(make)}/model/${q(model)}`);
    for (const r of (v.Results || []).slice(0, 4)) {
      const d = (await J(`https://api.nhtsa.gov/SafetyRatings/VehicleId/${r.VehicleId}`)).Results?.[0];
      if (!d) continue;
      const n = (x) => (/^\d$/.test(String(x)) ? +x : null);
      const nc = { o: n(d.OverallRating), f: n(d.OverallFrontCrashRating), s: n(d.OverallSideCrashRating), r: n(d.RolloverRating) };
      if (nc.o) { o.nc = nc; break; }
    }
  } catch (e) { /* ei testitulosta tälle mallille */ }
  return o;
}

export async function nhtsaExtra(root, cars) {
  const p = path.join(root, "data/nhtsa_extra.json");
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) {}
  const key = (c) => [c.year, c.make, c.model].join("|").toUpperCase();
  const keys = new Map();
  for (const c of cars) if (c.year && c.make && c.model) keys.set(key(c), c);
  const old = Date.now() - TTL_DAYS * 864e5;
  const todo = [...keys].filter(([k]) => !(cache[k] && cache[k].t > old));
  console.log(`NHTSA-lisätiedot: ${keys.size} mallia, haetaan ${todo.length}`);
  const t0 = Date.now();
  let i = 0, ok = 0, fail = 0;
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (i < todo.length && Date.now() - t0 < BUDGET_MS) {
      const [k, c] = todo[i++];
      try { cache[k] = await one(c.make, c.model, c.year); ok++; } catch (e) { fail++; if (fail <= 8) console.error("NHTSA", k, e.message); }
    }
  }));
  console.log(`NHTSA-lisätiedot valmis: ${ok} haettu, ${fail} epäonnistui, ${todo.length - ok - fail} jäi seuraavaan ajoon`);
  const live = new Set(keys.keys());
  for (const k of Object.keys(cache)) if (!live.has(k)) delete cache[k];
  fs.writeFileSync(p, JSON.stringify(cache));
  return { cache, key };
}
