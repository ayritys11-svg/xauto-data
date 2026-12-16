// Facebook Marketplace -autot New Yorkin ja New Jerseyn alueelta Apifyn kautta (memo23/facebook-marketplace-scraper-ppe).
// Asetukset: config/fbmp.json. Avain: env APIFY_TOKEN. Tulos: data/fbmp.json (kaikki suodatetut ehdokkaat).
// Hinnat, autovero ja Suomen hintavertailu lasketaan scripts/fetch-listings.mjs:ssä, joka myös valitsee sivulle näytettävät autot.
import fs from "node:fs";
import zlib from "node:zlib";
import { onMopo } from "../scripts/mopo.mjs";
import { poistaEmojit, htmlTeksti, lueMailit, milesFromValue } from "../scripts/teksti.mjs";

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error("APIFY_TOKEN puuttuu"); process.exit(1); }
const C0 = JSON.parse(fs.readFileSync("config/fbmp.json", "utf8"));
// curious_coder on noin 2,5 kertaa halvempi (0,001 $ / auto tietoineen) kuin memo23 (0,0025 $ + 0,005 $ / ajo)
const ACTOR = (process.env.FBMP_ACTOR || C0.actor || "memo23/facebook-marketplace-scraper-ppe").replace("/", "~");
const CC = ACTOR.startsWith("curious_coder");
const API = "https://api.apify.com/v2";
const C = JSON.parse(fs.readFileSync("config/fbmp.json", "utf8"));
const OUT = "data/fbmp.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Eräajo ja aikaraja (Patrik 11.12.2026): enintään maxMinuutit (25) min hakuja, jotta tallennus ehtii aina. Uusia hakuja ei aloiteta
// viimeisten 3 minuutin aikana; kesken oleva Apify-ajo pysäytetään aikarajalla ja sen siihen mennessä keräämät ilmoitukset otetaan talteen.
// Hakujen aloitusten väliin satunnainen 2–4 s tauko (viiveMs). Ei esto- tai tunnistuksen kiertoa: jos Facebook / actor epäonnistuu, haku ohitetaan.
const T0 = Date.now(), DEADLINE = T0 + (C0.maxMinuutit || 25) * 60e3;
const pause = () => { const [a, b] = C0.viiveMs || [2000, 4000]; return sleep(a + Math.random() * (b - a)); };

async function api(path, opts = {}) {
  const url = `${API}${path}${path.includes("?") ? "&" : "?"}token=${TOKEN}`;
  for (let i = 0; ; i++) {
    let r, err;
    try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(120000) }); if (r.ok) return await r.json(); err = `${r.status} ${(await r.text()).slice(0, 300)}`; }
    catch (e) { err = String(e); }
    console.log(`Apify-kutsu epäonnistui (${i + 1}): ${err}`);
    if (i >= 4) throw new Error(`${path.split("?")[0]}: ${err}`);
    await sleep(5000 * (i + 1));
  }
}

// Apifyn kuukausikäyttö: ei aloiteta uusia hakuja, jos raja on lähes täynnä
async function usagePct() {
  try {
    const l = (await api("/users/me/limits")).data;
    const used = l.current.monthlyUsageUsd, max = l.limits.maxMonthlyUsageUsd;
    return { used, max, pct: max ? (used / max) * 100 : 0 };
  } catch (e) { console.log("Käyttörajaa ei saatu:", e.message); return null; }
}

async function runQuery(q, maxItems) {
  const input = CC ? {
    searchKeyword: q, latitude: C.center[0], longitude: C.center[1], radiusKm: Math.round(C.radiusMiles * 1.609), sortBy: "creation_time_descend",
    ...(C.daysSinceListed && C.daysSinceListed !== "0" ? { daysSinceListed: C.daysSinceListed } : {}), minPrice: C.minPrice || 0,
    getListingDetails: true, getAllListingPhotos: true, strictFiltering: true, maxPagesPerUrl: C.maxPages || 2, proxy: { useApifyProxy: true, apifyProxyCountry: "US" },
  } : {
    searchQuery: q, marketplaceLocation: C.location, categories: ["vehicles"], sortBy: "creation_time_descend",
    daysSinceListed: C.daysSinceListed || "0", minPrice: C.minPrice || 0, includeSeller: true, getAllListingPhotos: true, maxItems: C.maxItems || 40,
  };
  // Kulukatto: maxItems (pay-per-result) ja maxTotalChargeUsd (pay-per-event) rajaavat yhden haun kulut, ks. config/fbmp.json maxUsdAjo
  const cap = maxItems ? `&maxItems=${maxItems}&maxTotalChargeUsd=${Math.max(0.05, maxItems * (C.usdPerAuto || 0.0015)).toFixed(2)}` : "";
  const r = await api(`/acts/${ACTOR}/runs?memory=1024${cap}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  const id = r.data.id;
  let run;
  do { run = (await api(`/actor-runs/${id}?waitForFinish=${Math.max(1, Math.min(60, Math.floor((DEADLINE - Date.now()) / 1000)))}`)).data; }
  while (["READY", "RUNNING"].includes(run.status) && Date.now() < DEADLINE);
  if (["READY", "RUNNING"].includes(run.status)) { // aikaraja: pysäytetään ja otetaan jo kerätyt ilmoitukset talteen
    console.log(`${q}: aikaraja ${C.maxMinuutit || 25} min, Apify-ajo pysäytetään`);
    try { run = (await api(`/actor-runs/${id}/abort`, { method: "POST" })).data; } catch (e) { console.log("Pysäytys epäonnistui:", e.message); }
  }
  const items = await api(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json`);
  console.log(`${q}: ${items.length} ilmoitusta, ${run.status}, ${(run.usageTotalUsd || 0).toFixed(3)} $`);
  return { q, status: run.status, usd: run.usageTotalUsd || 0, items };
}

// Mallinimet: tunnetut mallit (sivun autot + Verohallinnon päätösten mallit), pisin osuma alusta voittaa
const ALIAS = { "CHEVY": "CHEVROLET", "MERCEDES": "MERCEDES-BENZ", "MERCEDES BENZ": "MERCEDES-BENZ", "VW": "VOLKSWAGEN", "LANDROVER": "LAND ROVER" };
const KNOWN = {}; // MAKE -> Set(MODEL)
const addK = (mk, md) => { if (!mk || !md) return; mk = String(mk).toUpperCase(); (KNOWN[mk] = KNOWN[mk] || new Map()).set(String(md).toUpperCase(), String(md)); };
try { for (const c of JSON.parse(fs.readFileSync("data/listings.json", "utf8")).cars) addK(c.make, c.model); } catch (e) {}
try { for (const s of JSON.parse(fs.readFileSync("config/searches.json", "utf8")).searches) addK(s.make, s.model); } catch (e) {}
try { for (const c of JSON.parse(zlib.gunzipSync(fs.readFileSync("data/nettiauto.json.gz")))) addK(c.make, c.model); } catch (e) {}
try {
  const core = JSON.parse(fs.readFileSync("data/autovero_core.json", "utf8"));
  for (const t of ["g", "w", "w3"]) for (const k of Object.keys(core[t] || {})) { const [mk, md] = k.split("|"); if (!KNOWN[mk] || !KNOWN[mk].has(md)) addK(mk, md.charAt(0) + md.slice(1).toLowerCase()); }
} catch (e) {}
const z = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const tc = (s) => String(s || "").toLowerCase().replace(/(^|[\s\-\/])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Awd|Fwd|Rwd|4wd|Suv|Gt|Ss|Rs|Lt|Ltz|Se|Le|Xle|Sel|Srt|Rt|Zl1|Z06|Z51|Ev|Amg|Hse|Lx|Ex)\b/g, (m) => m.toUpperCase());
function cleanMake(mk) { const u = String(mk || "").trim().toUpperCase(); return ALIAS[u] || u; }
function cleanModel(MK, raw, title) {
  let s = String(raw || "").trim();
  if (!s && title) s = String(title).replace(/^\s*(19|20)\d{2}\s+/, "").trim();
  s = s.replace(new RegExp("^" + MK.replace(/[-\s]/g, "[-\\s]?") + "\\s+", "i"), "").replace(/^(chevy|mercedes)\s+/i, "");
  const S = z(s), M = KNOWN[MK];
  let best = null;
  if (M) for (const [U, orig] of M) { const k = z(U); if (k && S.indexOf(k) === 0 && (!best || k.length > best.k.length)) best = { k, orig }; }
  if (best) {
    // loppuosa varusteluksi: poistetaan alusta yhtä monta kirjainta/numeroa kuin mallissa
    let n = 0, i = 0; while (i < s.length && n < best.k.length) { if (/[A-Za-z0-9]/.test(s[i])) n++; i++; }
    return { model: best.orig, trim: tc(s.slice(i).replace(/^[\s\-,]+/, "")), known: true };
  }
  const w = s.split(/\s+/);
  return { model: tc(w[0] || ""), trim: tc(w.slice(1).join(" ")), known: false };
}

const num = (v) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : null; };
const FUEL = { GASOLINE: "Gasoline", GAS: "Gasoline", DIESEL: "Diesel", ELECTRIC: "Electric", HYBRID: "Hybrid", PLUG_IN_HYBRID: "Plug-In Hybrid", FLEX: "Gasoline" };
const miDist = (a, b, c, d) => { const R = 3958.8, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const txt = (x) => (x == null ? "" : typeof x === "string" ? x : x.text || "");

// curious_coder palauttaa Facebookin kentät suoraan (vehicle_*): muunnetaan samaan muotoon kuin memo23
function std(x) {
  if (x.vehicle || !("vehicle_make_display_name" in x || "vehicle_title_status" in x)) return x;
  const lt = String((x.location_text && x.location_text.text) || x.location_text || ""), m = lt.match(/^(.*),\s*([A-Z]{2})$/);
  return { ...x,
    vehicle: { make: x.vehicle_make_display_name, model: x.vehicle_model_display_name, trim: x.vehicle_trim_display_name, odometer: x.vehicle_odometer_data,
      titleStatus: x.vehicle_title_status, sellerType: x.vehicle_seller_type, vin: x.vehicle_identification_number, fuelType: x.vehicle_fuel_type,
      transmission: x.vehicle_transmission_type, exteriorColor: x.vehicle_exterior_color, interiorColor: x.vehicle_interior_color,
      numberOfOwners: x.vehicle_number_of_owners, condition: x.vehicle_condition, features: x.vehicle_features, specifications: x.vehicle_specifications || {}, isPaidOff: x.vehicle_is_paid_off },
    location: { ...(x.location || {}), reverse_geocode: { city: m ? m[1] : null, state: m ? m[2] : null } },
    moreDetails: { location: x.location, redacted_description: x.redacted_description, listing_photos: x.listing_photos, attribute_data: x.attribute_data, is_sold: x.is_sold },
  };
}
function norm(x) {
  x = std(x);
  const v = x.vehicle || {}, t = poistaEmojit(String(x.marketplace_listing_title || x.listingTitle || x.title || ""));
  const md = x.moreDetails || {};
  const year = num(v.year) || num((t.match(/\b(19|20)\d{2}\b/) || [])[0]);
  let miles = v.odometer ? num(v.odometer.value) : null;
  if (miles && v.odometer.unit === "KILOMETERS") miles = Math.round(miles / 1.609344);
  const L = x.location || {}, g = L.reverse_geocode || {}, ML = md.location || {};
  const lat = ML.latitude ?? L.latitude ?? x.latitude ?? null, lon = ML.longitude ?? L.longitude ?? x.longitude ?? null;
  const photos = (x.listingPhotos || md.listing_photos || []).map((p) => (typeof p === "string" ? p : p && p.image && p.image.uri)).filter(Boolean);
  const img = (x.primary_listing_photo && x.primary_listing_photo.photo_image_url) || photos[0] || "";
  if (img && !photos.includes(img)) photos.unshift(img);
  const MK = cleanMake(v.make || (t.replace(/^\s*(19|20)\d{2}\s+/, "").split(/\s+/)[0]));
  const M = cleanModel(MK, v.model, t);
  if (!M.trim && !v.trim) { const T = cleanModel(MK, "", t); if (T.model === M.model) M.trim = T.trim; }
  const sp = v.specifications || {};
  const feats = Array.isArray(v.features) ? v.features.map((f) => poistaEmojit(String(typeof f === "string" ? f : f && (f.name || f.label || f.text) || ""))).filter(Boolean) : [];
  const attrs = (x.listingAttributes || md.attribute_data || []).map((a) => a && a.label && a.attribute_name ? poistaEmojit(a.attribute_name + ": " + a.label) : null).filter(Boolean);
  // Kuvaus: HTML ja emojit pois (siivous ja 1 500 merkin raja tehdään yöajossa; docFee lukee tämän tekstin, joten mainosrivejä ei poisteta tässä)
  const desc = htmlTeksti(txt(md.description) || txt(md.redacted_description) || txt(x.description), 4000).slice(0, 4000);
  // Puuttuva mittarilukema: muut kentät (Facebookin alaotsikko "Driven 45K miles", odometer-kentät), otsikko ja kuvaus. Tekstistä ei koskaan 0.
  let milesText = false;
  if (miles === null) {
    const sub = JSON.stringify(x.custom_sub_titles_with_rendering || x.custom_sub_titles || x.subtitle || x.customSubTitles || "");
    const m2 = milesFromValue(x.mileage ?? x.odometer ?? v.mileage ?? null) ?? lueMailit(sub) ?? lueMailit(t) ?? lueMailit(attrs.join("\n")) ?? lueMailit(desc);
    if (m2 !== null && m2 > 0) { miles = m2; milesText = true; }
  }
  const vin = v.vin && /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(v.vin).trim()) ? String(v.vin).trim().toUpperCase() : null;
  return {
    fbId: String(x.id), id: vin || "FB" + x.id, vin, src: "fb",
    year, make: MK ? tc(MK).replace(/^Bmw$/, "BMW").replace(/^Gmc$/, "GMC").replace(/^Mini$/, "MINI") : null, model: M.model || null, trim: poistaEmojit(M.trim || v.trim || ""), modelKnown: M.known,
    titleRaw: t, miles, ...(milesText ? { milesText: true } : {}), priceUsd: num(x.listing_price && x.listing_price.amount) ?? num(x.price),
    titleStatus: v.titleStatus || null, sellerType: v.sellerType || null, owners: num(v.numberOfOwners), paidOff: v.isPaidOff ?? null,
    fuel: FUEL[String(v.fuelType || "").toUpperCase()] || (v.fuelType ? tc(v.fuelType) : ""), transmission: v.transmission ? tc(v.transmission) : "",
    engine: txt(sp.engine_size), hp: num(txt(sp.horse_power)) || null, mpg: txt(sp.gas_mileage_combined) || null,
    color: v.exteriorColor ? poistaEmojit(tc(v.exteriorColor)) : "", interior: v.interiorColor ? poistaEmojit(tc(v.interiorColor)) : "", condition: v.condition || x.condition || null,
    features: feats, attrs, description: desc,
    city: g.city || null, state: g.state || null, lat, lon, dist: lat != null && lon != null ? Math.round(miDist(C.center[0], C.center[1], +lat, +lon)) : null, sold: !!(x.is_sold || x.isSold || x.is_pending || x.isPending || md.is_sold),
    listedAt: x.timestamp || null, img, photoList: photos.slice(0, 40),
  };
}

// Romutettavat / korjauskelvottomat (ei rekisteröitävissä): hylätään aina, vrt. ebay-fetcher.mjs SCRAP_TITLE
const SCRAP_FB = /\b(junk|parts only|certificate of destruction|non-?repairable|not repairable|dismantl\w*)\b/i;
function reason(c) {
  if (c.sold) return "myyty";
  // Clean title ensisijainen, mutta myös autot, joiden title-tietoa myyjä ei kertonut, otetaan mukaan (merkitään sivulla).
  // Rebuilt- ja Salvage-autot sallitaan kuten eBayssä (Patrik 16.12.2026: moni asiakas etsii kunnostettavaa autoa); sivulla korostettu vauriovaroitus + noCompare (fetch-listings.mjs).
  // Täysin romutetut ja ajokelvottomat (Junk, Parts Only, Certificate of Destruction, Non-Repairable) pysyvät poissa; muut ei-CLEAN-tilat (esim. flood, lemon) hylätään kuten ennen.
  if (c.titleStatus && !/^clean$/i.test(c.titleStatus) && (SCRAP_FB.test(c.titleStatus) || !/rebuil|salvage|reconstruct/i.test(c.titleStatus))) return "title";
  if (!C.states.includes(c.state)) return "osavaltio";
  if (c.dist == null || c.dist > C.radiusMiles) return "etäisyys";
  if (!c.year || c.year < C.minYear) return "vuosi";
  if (!c.priceUsd || c.priceUsd < (C.minPrice || 0)) return "hinta";
  if (c.miles != null && c.miles > C.maxMiles) return "mailit"; // puuttuva (null) ja vahvistettu 0 sallittu (Patrik 14.12.2026)
  if (!c.make || !c.model) return "malli";
  if (onMopo({ make: c.make, model: c.model, trim: c.trim, title: c.titleRaw })) return "mopo"; // mopot, skootterit, moottoripyörät, mönkijät pois (Patrik 15.12.2026)
  if (/\b(lease|takeover|down ?payment|parts|part out)\b/i.test(c.titleRaw) || SCRAP_FB.test(c.titleRaw)) return "teksti";
  if (/\b(part out|for parts|flood|not running|doesn'?t run|does not run|mechanic special|lease (takeover|transfer))\b/i.test(c.description) || SCRAP_FB.test(c.description)) return "teksti";
  return null;
}

// Haut
// FBMP_PROBE=hakusana: yksi pieni koehaku, raakadata tiedostoon data/fbmp_probe.json (uuden actorin kenttien selvitys)
if (process.env.FBMP_PROBE) {
  C.maxPages = 1; C.maxItems = 20;
  const r = await runQuery(process.env.FBMP_PROBE);
  fs.writeFileSync("data/fbmp_probe.json", JSON.stringify({ actor: ACTOR, status: r.status, usd: r.usd, n: r.items.length, items: r.items.slice(0, 8) }, null, 1));
  process.exit(0);
}
// FBMP_LOCAL=tiedosto.json: testaus valmiilla Apify-datalla ilman hakuja
const LOCAL = process.env.FBMP_LOCAL ? JSON.parse(fs.readFileSync(process.env.FBMP_LOCAL, "utf8")) : null;
const before = LOCAL ? null : await usagePct();
if (before) console.log(`Apify kuukausikäyttö ${before.used.toFixed(2)} / ${before.max} $ (${before.pct.toFixed(0)} %)`);
// Kierto: joka ajossa vain queriesPerRun hakua (budjetti), seuraavalla kerralla seuraavat
const per = Math.min(C.queriesPerRun || C.queries.length, C.queries.length), start = (Math.floor(Date.now() / 864e5) * per) % C.queries.length;
const pick = Array.from({ length: per }, (_, i) => C.queries[(start + i) % C.queries.length]);
const res = LOCAL ? [{ q: "local", status: "LOCAL", usd: 0, items: LOCAL }] : [], queue = LOCAL ? [] : pick;
if (!LOCAL) console.log("Haut tässä ajossa:", pick.join(", "));
let stop = false, usdRun = 0, got = 0;
// Budjetin tasaus (Patrik 15.12.2026): Nettiauto ajetaan vain joka toinen kuukausi, joten FB saa tilin ilmaisesta 5 $:sta sen, mitä Nettiauto ei käytä.
// Ajon kulukatto = (tilin käyttöraja stopAtUsagePct − tämän kuun jo käytetty) / kuukauden jäljellä olevat ajot (joka 3. päivä), enintään maxUsdAjo.
// Näin FB-kulut jakautuvat tasaisesti koko kuukaudelle (kuvat vanhenevat, joten tuoreus on tärkeää) eikä tili ylitä 5 $/kk; Nettiaudon pikahaulle jää 10 %.
let capUsdRun = C.maxUsdAjo || Infinity, capCarsRun = C.maxAutotAjo || 400;
if (before && before.max && C.tasaus !== false) {
  const d = new Date(), dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(), step = C.ajoVaeliPv || 3;
  const runsLeft = Math.max(1, Math.floor((dim - d.getUTCDate()) / step) + 1);
  const room = Math.max(0, before.max * ((C.stopAtUsagePct || 90) / 100) - before.used);
  const perRun = room / runsLeft;
  capUsdRun = Math.min(capUsdRun, perRun); capCarsRun = Math.min(capCarsRun, Math.floor(perRun / (C.usdPerAuto || 0.0015)));
  console.log(`Budjetin tasaus: tilillä käyttövaraa ${room.toFixed(2)} $, ajoja jäljellä ${runsLeft} → tämän ajon katto ${capUsdRun.toFixed(2)} $ / ${capCarsRun} autoa`);
  if (capUsdRun < 0.05) { console.log("Tämän ajon osuus alle 0,05 $: hakuja ei tehdä, vanhat ilmoitukset säilyvät"); queue.length = 0; }
}
const perQ = Math.max(10, Math.ceil(capCarsRun / Math.max(1, per)));
async function worker() {
  while (queue.length && !stop) {
    if (Date.now() > DEADLINE - 3 * 60e3) { console.log("Aikaraja lähellä: uusia hakuja ei aloiteta, tallennetaan"); stop = true; break; }
    if (capUsdRun < Infinity && usdRun >= capUsdRun) { console.log(`Ajon kulukatto ${capUsdRun.toFixed(2)} $ täynnä, haut lopetetaan`); stop = true; break; }
    if (got >= capCarsRun) { console.log(`${got} ilmoitusta haettu (raja ${capCarsRun}), haut lopetetaan`); stop = true; break; }
    const q = queue.shift();
    const u = await usagePct();
    if (u && u.pct >= (C.stopAtUsagePct || 90)) { console.log("Apifyn kuukausiraja lähes käytetty, haut lopetetaan"); stop = true; break; }
    await pause(); // satunnainen 2–4 s tauko hakujen välillä (eräajo)
    try { const r = await runQuery(q, perQ); usdRun += r.usd; got += r.items.length; res.push(r); } catch (e) { console.error(q, "epäonnistui (ohitetaan):", e.message); res.push({ q, status: "FAILED", usd: 0, items: [] }); }
  }
}
await Promise.all(Array.from({ length: C.concurrency || 3 }, worker));

// Yhdistäminen edelliseen: autot, joita ei nähty tässä ajossa, säilyvät keepDays päivää (kuvat vanhenevat, ks. fetch-listings)
const now = new Date().toISOString();
let prev = [];
try { prev = JSON.parse(fs.readFileSync(OUT, "utf8")).cars || []; } catch (e) {}
const by = new Map(), why = {};
for (const r of res) for (const x of r.items) {
  if (!x || !x.id || by.has(String(x.id))) continue;
  const c = norm(x), w = reason(c);
  if (w) { why[w] = (why[w] || 0) + 1; continue; }
  c.seen = now; c.q = r.q; by.set(c.fbId, c);
}
const fresh = by.size;
for (const c of prev) if (!by.has(c.fbId) && Date.now() - Date.parse(c.seen) < (C.keepDays || 10) * 864e5) by.set(c.fbId, c);
const cars = [...by.values()];
const after = LOCAL ? null : await usagePct();
const out = {
  updated: now, source: "facebook-marketplace", radiusMiles: C.radiusMiles,
  runs: res.map((r) => ({ q: r.q, status: r.status, n: r.items.length, usd: +r.usd.toFixed(3) })),
  usd: +res.reduce((s, r) => s + r.usd, 0).toFixed(2), apifyMonth: after ? { used: +after.used.toFixed(2), max: after.max } : null,
  scanned: res.reduce((s, r) => s + r.items.length, 0), rejected: why, fresh, count: cars.length, cars,
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Valmis: ${fresh} uutta/päivitettyä, yhteensä ${cars.length}. Hylätyt:`, JSON.stringify(why), `Kulut ${out.usd} $`);
