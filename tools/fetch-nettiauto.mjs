// Hakee Nettiauton henkilöautoilmoitukset Apifyn kautta (automation_craft/nettiauto-scraper)
// ja tallentaa ne tiiviinä: data/nettiauto.json.gz + data/nettiauto_meta.json.
// Asetukset: config/nettiauto.json. Avain: env APIFY_TOKEN.
// Täysi ajo (nettiauto.yml, joka toisen kuun 1. päivä, taysiKuukaudet): node tools/fetch-nettiauto.mjs
// Jatka kesken jäänyttä ajoa:                          node tools/fetch-nettiauto.mjs <runId>
// Uusien mallien pikahaku (listings.yml, joka yö):     node tools/fetch-nettiauto.mjs --uudet
//   Hakee vain mallit, joita on sivulla mutta joille ei ole Nettiauto-dataa. Tiukat rajat:
//   config/nettiauto.json → uudetMallit (mallia / yö, rivejä / yö, sama malli uudelleen vasta X päivän päästä).
// Budjetti (config/nettiauto.json → budjetti): yhteinen katto kalenterikuukaudelle (kkMaxUsd, ~4 €), josta pikahaulle varattu
//   osuus (pikahakuVarausUsd, ~2 €) on etusijalla: täysi ajo saa käyttää vain sen, mikä jää varauksen jälkeen, ja enintään
//   taysiAjoMaxUsd / ajo. Jokainen Apify-ajo käynnistetään kulukatolla (maxTotalChargeUsd), joten katto ei ylity kesken ajon.
//   Kun kuukauden raha on käytetty, Apifya ei kutsuta ennen seuraavaa kuuta; vanha data säilyy.
// Tila: data/nettiauto_state.json (hylätyt mallinimet, kokeillut mallit, kulutus kuukausittain).
// Tuntematon mallinimi (Nettiauto hylkää koko haun, maksu 0,01 $) poistetaan tai lyhennetään ja haku käynnistetään uudelleen.
import fs from "node:fs";
import zlib from "node:zlib";
import { ulkomainen } from "../scripts/nettiauto-match.mjs";

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error("APIFY_TOKEN puuttuu"); process.exit(1); }
const ACTOR = "automation_craft~nettiauto-scraper";
const API = "https://api.apify.com/v2";
const cfg = JSON.parse(fs.readFileSync("config/nettiauto.json", "utf8"));
const UUDET = process.argv.includes("--uudet");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DATA = "data/nettiauto.json.gz", STATE = "data/nettiauto_state.json";
const DAY = 864e5, now = new Date(), month = now.toISOString().slice(0, 7);
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

// 4xx-virheitä (paitsi 408/429) ei yritetä uudelleen: esim. Apify-tilin kuukausiraja (403 platform-feature-disabled) ei korjaannu odottamalla
async function api(path, opts = {}) {
  const url = `${API}${path}${path.includes("?") ? "&" : "?"}token=${TOKEN}`;
  for (let i = 0; ; i++) {
    let r, err, status = 0, type = null;
    try {
      r = await fetch(url, { ...opts, signal: AbortSignal.timeout(120000) });
      if (r.ok) return await r.json();
      status = r.status;
      const txt = await r.text();
      try { type = JSON.parse(txt).error?.type ?? null; } catch {}
      err = `${r.status} ${txt.slice(0, 300)}`;
    } catch (e) { err = String(e); }
    console.log(`Apify-kutsu epäonnistui (${i + 1}): ${err}`);
    if (i >= 8 || (status >= 400 && status < 500 && status !== 408 && status !== 429)) throw Object.assign(new Error(`${path}: ${err}`), { status, type });
    await sleep(5000 * (i + 1));
  }
}
// Apify-tilin oma kuukausiraja (Free-taso 5 $ / laskutuskausi, sisältää myös muut kuin Nettiauto-ajot). Null = ei saatu selville.
async function accountLimit() {
  try {
    const d = (await api("/users/me/limits")).data;
    const max = d?.limits?.maxMonthlyUsageUsd, used = d?.current?.monthlyUsageUsd;
    if (typeof max !== "number" || typeof used !== "number") return null;
    return { left: r4(max - used), max, used: r4(used), resetAt: d.monthlyUsageCycle?.endAt ?? null };
  } catch (e) { console.log("Apify-tilin rajaa ei saatu:", e.message); return null; }
}
const LIMIT_RE = /maximum usage|monthly usage|usage cycle/i;
const isLimitErr = (e) => e?.type === "platform-feature-disabled" || LIMIT_RE.test(e?.message || "");

const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : {};
state.refused ||= {}; state.tried ||= {}; state.usd ||= {};
for (const [k, v] of Object.entries(state.usd)) if (typeof v === "number") state.usd[k] = { pika: 0, taysi: v };
const B = { kkMaxUsd: 4.3, pikahakuVarausUsd: 2.15, taysiAjoMaxUsd: 2.15, minAjoUsd: 0.05, ...(cfg.budjetti || {}) };
const kk = (state.usd[month] ||= { pika: 0, taysi: 0 });
// Paljonko tämä ajo saa enintään maksaa (USD): pikahaku ensin varauksestaan ja sen jälkeen yhteisestä jäännöksestä, täysi ajo vain varauksen ulkopuolelta
function budget(kind) {
  const left = B.kkMaxUsd - kk.pika - kk.taysi;
  // Pikahaulle oma kuukausikatto (pikahakuKkMaxUsd, oletus = varaus), jotta Nettiauton osuus on ennustettava ja FB saa loput tilin 5 $:sta
  if (kind === "pika") return Math.max(0, Math.min(B.pikahakuVarausUsd, left, (B.pikahakuKkMaxUsd ?? B.pikahakuVarausUsd) - kk.pika)); // yksi pikahaku enintään varauksen verran
  const reserved = Math.max(0, B.pikahakuVarausUsd - kk.pika);
  return Math.max(0, Math.min(B.taysiAjoMaxUsd, left - reserved));
}
// Hylätty nimi kokeillaan uudelleen 90 päivän päästä (Nettiauto voi lisätä mallin listaansa)
for (const [k, d] of Object.entries(state.refused)) if (now - new Date(d) > 90 * DAY) delete state.refused[k];
const saveState = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
const readData = () => (fs.existsSync(DATA) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(DATA))) : []);

async function waitRun(runId, limitMs) {
  const t0 = Date.now();
  while (true) {
    const run = (await api(`/actor-runs/${runId}?waitForFinish=60`)).data;
    if (!["READY", "RUNNING"].includes(run.status)) return run;
    console.log(`${Math.round((Date.now() - t0) / 60000)} min, tila ${run.status}`);
    if (Date.now() - t0 > limitMs) { console.error("Aikaraja, jatka: node tools/fetch-nettiauto.mjs " + runId); process.exit(1); }
  }
}
async function items(datasetId) {
  const rows = [];
  for (let off = 0; ; off += 5000) {
    const x = await api(`/datasets/${datasetId}/items?clean=true&limit=5000&offset=${off}`);
    rows.push(...x);
    if (x.length < 5000) return rows;
  }
}

// Käynnistää haun; jos Nettiauto hylkää mallinimen, se lyhennetään (Ford F-250 Super Duty → Ford F-250) tai poistetaan ja haku käynnistetään uudelleen.
async function search(models, maxItems, maxRunSeconds, limitMs, capUsd, known = () => false) {
  models = models.filter(m => !state.refused[m]);
  let usd = 0;
  for (let i = 0; i < (cfg.maxHylkays || 15) && models.length; i++) {
    const cap = r4(capUsd - usd);
    if (cap < B.minAjoUsd) { console.log(`Budjetti ei riitä uuteen ajoon (${cap} USD jäljellä)`); break; }
    const input = {
      models,
      ...(cfg.minYear ? { minYear: cfg.minYear } : {}),
      vehicleKinds: ["car"], status: "forSale", sort: cfg.sort || "priceAsc",
      includeDetails: !!cfg.includeDetails, maxItems, maxRunSeconds,
    };
    let r;
    try { r = await api(`/acts/${ACTOR}/runs?memory=1024&maxTotalChargeUsd=${cap}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }); }
    catch (e) { if (isLimitErr(e)) return { run: null, rows: [], models, usd, limit: true }; throw e; }
    console.log("Ajo käynnistetty:", r.data.id, `kulukatto ${cap} USD, mallit:`, models.join(", "));
    const run = await waitRun(r.data.id, limitMs);
    usd += run.usageTotalUsd || 0;
    // Apify keskeytti ajon tilin kuukausirajan takia: osittaista tulosta ei käytetä eikä uusia ajoja käynnistetä
    if (run.status !== "SUCCEEDED" && LIMIT_RE.test(run.statusMessage || "")) return { run, rows: [], models, usd, limit: true };
    const rows = await items(run.defaultDatasetId);
    const bad = rows.find(x => x.type === "status" && x.status === "invalid" && x.setting === "models");
    const name = bad && models[bad.position - 1];
    if (!name) return { run, rows, models, usd };
    console.log(`Nettiauto hylkäsi mallinimen "${name}" (${bad.message})`);
    state.refused[name] = now.toISOString().slice(0, 10);
    const w = name.split(" "), shorter = w.length > 2 ? w.slice(0, -1).join(" ") : null;
    models = models.filter(m => m !== name);
    if (shorter && !models.includes(shorter) && !state.refused[shorter] && !known(shorter)) models.push(shorter); // pikahaussa ei jo haettua mallia
  }
  return { run: null, rows: [], models, usd };
}
const limitMsg = (lim) => `Apify-tilin kuukausiraja on täynnä${lim ? ` (${lim.used} / ${lim.max} USD, nollautuu ${lim.resetAt ?? "?"})` : ""}. Apifya ei kutsuta ennen nollautumista; vanha data säilyy.`;

const num = v => (v == null || v === "" || isNaN(+v) ? null : +v);
const toCars = rows => rows
  .filter(x => x.make && num(x.price))
  .map(x => ({
    id: x.id ?? x.adId ?? null,
    url: x.url ?? x.adUrl ?? null,
    make: x.make, model: x.model, variant: x.variant ?? null,
    year: num(x.year), km: num(x.mileageKm), price: num(x.price), total: num(x.priceTotal),
    fuel: x.fuel ?? null, gearbox: x.gearbox ?? null, drive: x.drive ?? null, body: x.bodyType ?? null,
    kw: num(x.powerKw), hp: num(x.powerHp), engine: num(x.engineSizeL),
    reg: x.firstRegistration ?? null, region: x.region ?? null, seller: x.sellerType ?? null,
    // Ulkomailla myytävät (Nettiauto "Suomen ulkopuolella", esim. Tallinna) ja Suomessa verottamattomat: hinta ei sisällä Suomen autoveroa.
    // Ne pidetään mukana, ja käyttäjä (tools/valuation.mjs tier2, scripts/nettiauto-match.mjs) muuntaa hinnan takaisinmaksukaavalla (15.12.2026).
    country: x.country ?? null, ...ulkomainen(x),
  }));
const siteModels = () => {
  // Vain mallit, joita on Velon omilla sivuilla (data/listings.json)
  const L = JSON.parse(fs.readFileSync("data/listings.json", "utf8")).cars;
  return [...new Set([...L.map(c => `${c.make} ${c.model}`), ...(cfg.extraModels || [])])].sort(); // extraModels: Nettiauton eri nimet (esim. Chrysler 300C)
};

// Mallin paino pikahaun järjestykseen: sivun autojen ostohinnat yhteensä (USD), "Merkki Malli" → summa
const siteWeight = () => {
  const w = {};
  for (const c of JSON.parse(fs.readFileSync("data/listings.json", "utf8")).cars) { const k = `${c.make} ${c.model}`; w[k] = (w[k] || 0) + (+c.priceUsd || 1); }
  return w;
};

// ---------- Uusien mallien pikahaku (joka yö, tiukka budjetti) ----------
if (UUDET) {
  const U = cfg.uudetMallit || {};
  const stop = (why) => { console.log("Pikahaku ohitettu:", why); saveState(); process.exit(0); };
  if (!U.paalla) stop("pois päältä (config/nettiauto.json → uudetMallit.paalla)");
  if ((U.ohitaPaivat || []).includes(now.getUTCDate())) stop("täyden ajon päivä");
  let cap = budget("pika");
  if (cap < B.minAjoUsd) stop(`kuukauden budjetti käytetty (pikahaku ${kk.pika} + täysi ${kk.taysi} / ${B.kkMaxUsd} USD)`);
  const lim = await accountLimit();
  if (lim) { if (lim.left < B.minAjoUsd) stop(limitMsg(lim)); cap = Math.min(cap, lim.left); }
  const prev = readData();
  // Vertailu ilman välilyöntejä: "Land Rover" + "Range Rover Sport" = "landroverrangeroversport" (aiemmin split(" ") luki
  // monisanaisen merkin väärin, ja jo haettu Range Rover Sport näytti puuttuvalta, 15.12.2026)
  const have = new Set(prev.map(c => norm(c.make) + norm(c.model)));
  const fresh = (m) => !state.tried[m] || now - new Date(state.tried[m]) > (U.uudelleenPaivat || 30) * DAY;
  const known = (m) => have.has(norm(m));
  // Järjestys: eniten verotusarvoa sivulla (autojen määrä × hinta) ensin, jotta kalleimmat harvinaiset mallit (esim. Lamborghini Urus,
  // 16 autoa × ~250 000 €) saavat Nettiauto-verrokit ennen halpoja (aiemmin aakkosjärjestys: Urus olisi ollut ~100 yön päässä).
  const wt = siteWeight();
  // Täysin uudet mallit (data/uudet_mallit.json, Uuden mallin tiedonhakija 15.12.2026: ei massa-, RoRo- eikä EPA-taulukossa) ensimmäisenä, sen jälkeen sivun arvon mukaan
  const uusiSet = (() => { try { return new Set(JSON.parse(fs.readFileSync("data/uudet_mallit.json", "utf8")).mallit.map(m => norm(m.make) + norm(m.model))); } catch (e) { return new Set(); } })();
  const isNew = (m) => { for (const k of uusiSet) { if (norm(m) === k) return true; } return false; };
  const missing = siteModels().filter(m => !known(m) && !state.refused[m] && fresh(m)).sort((a, b) => (isNew(b) ? 1 : 0) - (isNew(a) ? 1 : 0) || (wt[b] || 0) - (wt[a] || 0) || a.localeCompare(b));
  if (!missing.length) stop("ei uusia malleja ilman Nettiauto-dataa");
  const pick = missing.slice(0, U.maxMalliaYo || 3);
  for (const m of pick) state.tried[m] = now.toISOString().slice(0, 10);
  console.log(`Uudet mallit ilman hintadataa: ${missing.length}, haetaan nyt: ${pick.join(", ")}`);
  const res = await search(pick, U.maxItems || 150, U.maxRunSeconds || 900, 25 * 60e3, cap, known);
  kk.pika = r4(kk.pika + res.usd);
  if (res.limit) { for (const m of pick) delete state.tried[m]; stop(limitMsg(null)); } // mallit kokeillaan uudelleen, kun raja nollautuu
  const cars = toCars(res.rows);
  if (cars.length) {
    const byId = new Map(prev.map(c => [c.id, c]));
    for (const c of cars) byId.set(c.id, c);
    fs.writeFileSync(DATA, zlib.gzipSync(JSON.stringify([...byId.values()])));
  }
  saveState();
  console.log(`Pikahaku: ${cars.length} autoa lisätty, kustannus ${res.usd.toFixed(4)} USD, kuukausi: pikahaku ${kk.pika} + täysi ${kk.taysi} / ${B.kkMaxUsd} USD`);
  process.exit(0);
}

// ---------- Täysi ajo / jatkoajo ----------
let run, rows;
const resume = process.argv.slice(2).find(a => !a.startsWith("--")) || cfg.resumeRunId;
if (resume) {
  run = await waitRun(resume, 5.6 * 3600e3);
  rows = await items(run.defaultDatasetId);
  kk.taysi = r4(kk.taysi + (run.usageTotalUsd || 0));
} else {
  // Täysi ajo vain joka toinen kuukausi (Patrik 15.12.2026, config/nettiauto.json → taysiKuukaudet): vapautuva Apify-budjetti siirtyy Facebook-hauille.
  // Jatkoajo (runId) ja pikahaku eivät kuulu rajaukseen.
  const kkNro = now.getUTCMonth() + 1;
  if (Array.isArray(cfg.taysiKuukaudet) && !cfg.taysiKuukaudet.includes(kkNro)) { console.log(`Täysi ajo ohitettu: kuukausi ${kkNro} ei ole täyden ajon kuukausi (taysiKuukaudet ${cfg.taysiKuukaudet.join(",")}). Vanha data säilyy, Apifya ei kutsuta.`); saveState(); process.exit(0); }
  let cap = budget("taysi");
  const lim = await accountLimit();
  if (lim) {
    if (lim.left < B.minAjoUsd) { console.error("Täysi ajo ohitettu: " + limitMsg(lim)); saveState(); process.exit(1); }
    cap = Math.min(cap, lim.left);
  }
  if (cap < B.minAjoUsd) { console.log(`Täysi ajo ohitettu: kuukauden budjetti ei riitä (pikahaku ${kk.pika} + täysi ${kk.taysi} / ${B.kkMaxUsd} USD, pikahaulle varattu ${B.pikahakuVarausUsd}). Vanha data säilyy.`); saveState(); process.exit(0); }
  const models = siteModels();
  console.log("Mallit:", models.join(", "));
  const res = await search(models, cfg.maxItems, 5 * 3600, 5.6 * 3600e3, cap);
  ({ run, rows } = res);
  kk.taysi = r4(kk.taysi + res.usd);
  if (res.limit) { console.error("Täysi ajo keskeytyi: " + limitMsg(null)); saveState(); process.exit(1); }
  for (const m of res.models) state.tried[m] = now.toISOString().slice(0, 10);
}
saveState();
if (!run) { console.error("Kaikki mallinimet hylättiin, dataa ei korvata."); process.exit(1); }
console.log("Ajo päättyi:", run.status);
const runId = run.id;
const cars = toCars(rows);

// Suojaus: tyhjä tai selvästi vajaa haku ei saa korvata toimivaa dataa (esim. tuntematon mallinimi kaataa koko haun)
const prevN = readData().length;
if (!cfg.merge && cars.length < Math.max(50, prevN * 0.5)) {
  const bad = rows.find(x => x.type === "status" && x.status === "invalid");
  console.error(`Vain ${cars.length} autoa (aiemmin ${prevN}), dataa ei korvata.` + (bad ? " Syy: " + bad.message : ""));
  process.exit(1);
}

// Yhdistä aiempiin (sama päivä/viikko): uusi tieto korvaa vanhan saman ilmoituksen
// Täysi ajo lukee hakutulokset halvimmasta alkaen (Apify: yli 1 500 auton haku hintakaistoittain), joten kalleimmat mallit voivat jäädä
// maxItems-rajan ulkopuolelle. Aiemmin haettujen mallien rivit, joita uusi ajo ei palauttanut lainkaan, säilytetään (15.12.2026).
const newKeys = new Set(cars.map(c => norm(c.make) + norm(c.model)));
const prev = cfg.merge ? readData() : readData().filter(c => !newKeys.has(norm(c.make) + norm(c.model)));
if (!cfg.merge && prev.length) console.log(`Säilytetään ${prev.length} aiempaa ilmoitusta malleista, joita tämä ajo ei palauttanut`);
const byId = new Map(prev.map(c => [c.id, c]));
for (const c of cars) byId.set(c.id, c);
const all = [...byId.values()];
fs.writeFileSync(DATA, zlib.gzipSync(JSON.stringify(all)));
const meta = {
  updated: new Date().toISOString(), runId, status: run.status, rowsRaw: rows.length, carsThisRun: cars.length, cars: all.length,
  costUsd: run.usageTotalUsd ?? null, fieldsSeen: [...new Set(rows.flatMap(Object.keys))].sort(),
  searches: rows.filter(x => x.searchTotal != null && !x.make).slice(0, 50),
  sample: rows.find(x => x.make) ?? rows[0] ?? null,
};
fs.writeFileSync("data/nettiauto_meta.json", JSON.stringify(meta, null, 1));
console.log(`Tallennettu ${all.length} autoa, kustannus ${meta.costUsd} USD`);
