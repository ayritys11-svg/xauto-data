// Hakee Nettiauton henkilöautoilmoitukset Apifyn kautta (automation_craft/nettiauto-scraper)
// ja tallentaa ne tiiviinä: data/nettiauto.json.gz + data/nettiauto_meta.json.
// Asetukset: config/nettiauto.json. Avain: env APIFY_TOKEN.
// Jatka kesken jäänyttä ajoa: node tools/fetch-nettiauto.mjs <runId>
import fs from "node:fs";
import zlib from "node:zlib";

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error("APIFY_TOKEN puuttuu"); process.exit(1); }
const ACTOR = "automation_craft~nettiauto-scraper";
const API = "https://api.apify.com/v2";
const cfg = JSON.parse(fs.readFileSync("config/nettiauto.json", "utf8"));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(path, opts = {}) {
  const url = `${API}${path}${path.includes("?") ? "&" : "?"}token=${TOKEN}`;
  for (let i = 0; ; i++) {
    let r, err;
    try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(120000) }); if (r.ok) return await r.json(); err = `${r.status} ${(await r.text()).slice(0, 300)}`; }
    catch (e) { err = String(e); }
    console.log(`Apify-kutsu epäonnistui (${i + 1}): ${err}`);
    if (i >= 8) throw new Error(`${path}: ${err}`);
    await sleep(5000 * (i + 1));
  }
}

let runId = process.argv[2] || cfg.resumeRunId;
if (!runId) {
  // Vain mallit, joita on Velon omilla sivuilla (data/listings.json)
  const L = JSON.parse(fs.readFileSync("data/listings.json", "utf8")).cars;
  const models = [...new Set([...L.map(c => `${c.make} ${c.model}`), ...(cfg.extraModels || [])])].sort(); // extraModels: Nettiauton eri nimet (esim. Chrysler 300C)
  console.log("Mallit:", models.join(", "));
  const input = {
    models,
    ...(cfg.minYear ? { minYear: cfg.minYear } : {}),
    vehicleKinds: ["car"],
    status: "forSale",
    sort: cfg.sort || "priceAsc",
    includeDetails: !!cfg.includeDetails,
    maxItems: cfg.maxItems,
    maxRunSeconds: 5 * 3600,
  };
  const r = await api(`/acts/${ACTOR}/runs?memory=1024`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
  });
  runId = r.data.id;
  console.log("Ajo käynnistetty:", runId);
}

let run;
const t0 = Date.now();
while (true) {
  run = (await api(`/actor-runs/${runId}?waitForFinish=60`)).data;
  if (!["READY", "RUNNING"].includes(run.status)) break;
  console.log(`${Math.round((Date.now() - t0) / 60000)} min, tila ${run.status}`);
  if (Date.now() - t0 > 5.6 * 3600e3) { console.error("Aikaraja, jatka: node tools/fetch-nettiauto.mjs " + runId); process.exit(1); }
}
console.log("Ajo päättyi:", run.status);

const rows = [];
for (let off = 0; ; off += 5000) {
  const items = await api(`/datasets/${run.defaultDatasetId}/items?clean=true&limit=5000&offset=${off}`);
  rows.push(...items);
  if (items.length < 5000) break;
}

const num = v => (v == null || v === "" || isNaN(+v) ? null : +v);
const cars = rows
  .filter(x => x.make && num(x.price))
  .map(x => ({
    id: x.id ?? x.adId ?? null,
    url: x.url ?? x.adUrl ?? null,
    make: x.make, model: x.model, variant: x.variant ?? null,
    year: num(x.year), km: num(x.mileageKm), price: num(x.price), total: num(x.priceTotal),
    fuel: x.fuel ?? null, gearbox: x.gearbox ?? null, drive: x.drive ?? null, body: x.bodyType ?? null,
    kw: num(x.powerKw), hp: num(x.powerHp), engine: num(x.engineSizeL),
    reg: x.firstRegistration ?? null, region: x.region ?? null, seller: x.sellerType ?? null,
  }));

// Suojaus: tyhjä tai selvästi vajaa haku ei saa korvata toimivaa dataa (esim. tuntematon mallinimi kaataa koko haun)
const prevN = fs.existsSync("data/nettiauto.json.gz") ? JSON.parse(zlib.gunzipSync(fs.readFileSync("data/nettiauto.json.gz"))).length : 0;
if (!cfg.merge && cars.length < Math.max(50, prevN * 0.5)) {
  const bad = rows.find(x => x.type === "status" && x.status === "invalid");
  console.error(`Vain ${cars.length} autoa (aiemmin ${prevN}), dataa ei korvata.` + (bad ? " Syy: " + bad.message : ""));
  process.exit(1);
}

// Yhdistä aiempiin (sama päivä/viikko): uusi tieto korvaa vanhan saman ilmoituksen
let prev = [];
if (cfg.merge && fs.existsSync("data/nettiauto.json.gz")) prev = JSON.parse(zlib.gunzipSync(fs.readFileSync("data/nettiauto.json.gz")));
const byId = new Map(prev.map(c => [c.id, c]));
for (const c of cars) byId.set(c.id, c);
const all = [...byId.values()];
fs.writeFileSync("data/nettiauto.json.gz", zlib.gzipSync(JSON.stringify(all)));
const meta = {
  updated: new Date().toISOString(), runId, status: run.status, rowsRaw: rows.length, carsThisRun: cars.length, cars: all.length,
  costUsd: run.usageTotalUsd ?? null, fieldsSeen: [...new Set(rows.flatMap(Object.keys))].sort(),
  searches: rows.filter(x => x.searchTotal != null && !x.make).slice(0, 50),
  sample: rows.find(x => x.make) ?? rows[0] ?? null,
};
fs.writeFileSync("data/nettiauto_meta.json", JSON.stringify(meta, null, 1));
console.log(`Tallennettu ${all.length} autoa, kustannus ${meta.costUsd} USD`);
