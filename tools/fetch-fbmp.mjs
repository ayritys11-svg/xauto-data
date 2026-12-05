// Testihaku: Facebook Marketplace -autot New Yorkista ja New Jerseystä Apifyn kautta
// (memo23/facebook-marketplace-scraper-ppe). Tallentaa erilliseen tiedostoon data/fbmp.json,
// ei koske data/listings.jsoniin. Avain: env APIFY_TOKEN.
import fs from "node:fs";

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error("APIFY_TOKEN puuttuu"); process.exit(1); }
const ACTOR = "memo23~facebook-marketplace-scraper-ppe";
const API = "https://api.apify.com/v2";
const LOCATIONS = (process.env.FB_LOCATIONS || "nyc,newark").split(",");
const MAX = +(process.env.FB_MAX || 60);
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

async function runLocation(loc) {
  const input = {
    marketplaceLocation: loc, categories: ["vehicles"], sortBy: "creation_time_descend",
    minPrice: 3000, includeSeller: true, getAllListingPhotos: true, maxItems: MAX,
  };
  const r = await api(`/acts/${ACTOR}/runs?memory=1024`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
  const id = r.data.id; console.log(loc, "ajo:", id);
  let run; const t0 = Date.now();
  do { run = (await api(`/actor-runs/${id}?waitForFinish=60`)).data; console.log(loc, run.status, Math.round((Date.now() - t0) / 1000) + " s"); }
  while (["READY", "RUNNING"].includes(run.status) && Date.now() - t0 < 40 * 60e3);
  const items = await api(`/datasets/${run.defaultDatasetId}/items?clean=true&format=json`);
  console.log(loc, "ilmoituksia:", items.length, "kulut $", run.usageTotalUsd);
  return { loc, status: run.status, usd: run.usageTotalUsd, items };
}

const num = v => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) ? n : null; };
function norm(x, loc) {
  const v = x.vehicle || {}, t = x.marketplace_listing_title || x.listingTitle || x.title || "";
  const year = num(v.year) || num((t.match(/\b(19|20)\d{2}\b/) || [])[0]);
  let miles = v.odometer ? num(v.odometer.value) : null;
  if (miles && v.odometer.unit === "KILOMETERS") miles = Math.round(miles / 1.609);
  const g = (x.location && x.location.reverse_geocode) || {};
  const photos = (x.listingPhotos || (x.moreDetails && x.moreDetails.listing_photos) || []).map(p => p && p.image && p.image.uri).filter(Boolean);
  const img = (x.primary_listing_photo && x.primary_listing_photo.photo_image_url) || photos[0] || "";
  const model = v.model && v.make ? v.model.replace(new RegExp("^" + v.make + "\\s+", "i"), "") : v.model || null;
  return {
    id: "fb" + x.id, src: "fb", url: x.listingUrl || `https://www.facebook.com/marketplace/item/${x.id}`,
    title: t, year, make: v.make || null, model, trim: v.trim || null,
    miles, km: miles ? Math.round(miles * 1.609) : null, priceUsd: num(x.listing_price && x.listing_price.amount) ?? num(x.price),
    vin: v.vin || null, titleStatus: v.titleStatus || null, sellerType: v.sellerType || null,
    fuel: v.fuelType || null, transmission: v.transmission || null, owners: v.numberOfOwners ?? null,
    city: g.city || null, state: g.state || null, searchLoc: loc, listedAt: x.timestamp || null,
    img, photoList: photos.slice(0, 40), photos: photos.length,
    description: ((x.moreDetails && (x.moreDetails.redacted_description?.text || x.moreDetails.redacted_description)) || x.description || "").toString().slice(0, 1500),
  };
}

const res = [];
for (const loc of LOCATIONS) { try { res.push(await runLocation(loc)); } catch (e) { console.error(loc, "epäonnistui:", e.message); res.push({ loc, status: "FAILED", items: [] }); } }
const seen = new Set(), cars = [];
for (const r of res) for (const x of r.items) { if (!x.id || seen.has(x.id)) continue; seen.add(x.id); cars.push(norm(x, r.loc)); }
const pct = f => cars.length ? Math.round(100 * cars.filter(f).length / cars.length) : 0;
const stats = {
  total: cars.length, withVin: pct(c => c.vin), withMakeModel: pct(c => c.make && c.model), withMiles: pct(c => c.miles),
  cleanTitle: pct(c => c.titleStatus === "CLEAN"), salvageOrRebuilt: pct(c => /SALVAGE|REBUILT/.test(c.titleStatus || "")),
  dealer: pct(c => c.sellerType && c.sellerType !== "PRIVATE_SELLER"), inNyNj: pct(c => ["NY", "NJ"].includes(c.state)),
};
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/fbmp.json", JSON.stringify({ updated: new Date().toISOString(), source: "facebook-marketplace", runs: res.map(r => ({ loc: r.loc, status: r.status, usd: r.usd, n: r.items.length })), stats, cars }, null, 1));
fs.writeFileSync("data/fbmp_raw_sample.json", JSON.stringify(res.flatMap(r => r.items).slice(0, 5), null, 1));
console.log("Tilastot:", JSON.stringify(stats));
