// Velo-historiaraportti: Stripe Checkout -> maksun varmistus -> yhdistelmäraportti (Vehicle Databases + VINData + NHTSA) -> oma raporttisivu.
// Ei vaadi kirjautumista. Maksullinen API-kutsu tehdään vasta maksun jälkeen, ja kerran haettu raportti tallennetaan.
// Reitit: /checkout?vin= | /done?session_id= | /r/<VIN>.<allekirjoitus> | /o/<VIN>.<allekirjoitus> (alkuperäinen englanti) | /webhook | /demo | /vahti* (hintavahti, ks. hintavahti.js)
import { vahti } from "./hintavahti.js";
const H = (extra) => ({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...extra });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- apu ---------- */
function vinOk(v) {
  v = String(v || "").toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return false;
  const T = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 17; i++) { const ch = v[i]; sum += (/\d/.test(ch) ? +ch : T[ch]) * W[i]; }
  const r = sum % 11, cd = r === 10 ? "X" : String(r);
  return v[8] === cd;
}
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const tokenOf = async (env, vin) => vin + "." + (await hmac(env.LINK_SECRET, "r:" + vin)).slice(0, 24);
async function stripe(env, path, body, method = "POST") {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method, headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: method === "GET" ? undefined : new URLSearchParams(body).toString(),
  });
  const j = await r.json(); if (!r.ok) throw new Error("stripe: " + (j.error && j.error.message)); return j;
}
/* Sallitaan vain VIN:t, jotka ovat omissa ilmoituksissa (estää satunnaisten VIN:ien ostot ja väärinkäytön) */
async function vinListed(env, vin) {
  let set = await env.REPORTS.get("listed-vins");
  if (!set) {
    const r = await fetch(env.DATA_BASE + "data/listings.json"); if (!r.ok) return true; // jos lista ei aukea, ei estetä
    const j = await r.json(); set = "," + (j.cars || []).map((c) => c.vin).join(",") + ",";
    await env.REPORTS.put("listed-vins", set, { expirationTtl: 21600 });
  }
  return set.includes("," + vin + ",");
}

/* ---------- raportin haku: kolme lähdettä, haetaan vasta maksun jälkeen ---------- */
// Lähteet: (a) Vehicle Databases Auction History (AUCTION_API_KEY), (b) VINData Malli 2 (VINDATA_API_KEY, ei NMVTIS:ää),
// (c) NHTSA (ilmainen: recallsByVehicle + SafetyRatings). Jokainen lähde voi puuttua tai epäonnistua erikseen:
// raportti näyttää silloin selvästi, mitkä lähteet olivat mukana. Ulkopuolisten API-kenttien nimet ovat OSIN OLETUKSIA
// (ks. report-worker/README.md "Tarkistamattomat oletukset"); siksi kentät luetaan puolustavasti usealla nimellä.
export const REPORT_TTL = 7776000; // 90 pv (sopimusehto): sekä raportti että istunto -> KV
const TXT = (v) => (v == null ? "" : typeof v === "object" ? "" : String(v).slice(0, 300));
const ARR = (x) => (Array.isArray(x) ? x : x ? [x] : []);
function pick(o, ...keys) { // ensimmäinen löytyvä kenttä (pistepolku sallittu)
  for (const k of keys) { const v = k.split(".").reduce((a, x) => (a == null ? a : a[x]), o); if (v != null && v !== "") return v; }
  return null;
}
// Poistetaan henkilötiedot (omistaja, ostaja, puhelin, sähköposti) ennen tallennusta; GDPR-minimointi.
const PII = /(owner.*(name|addr)|buyer|phone|email|ssn|driver|first_?name|last_?name|street)/i;
function scrub(x, d = 0) {
  if (d > 8) return null;
  if (Array.isArray(x)) return x.slice(0, 60).map((v) => scrub(v, d + 1));
  if (x && typeof x === "object") { const o = {}; for (const [k, v] of Object.entries(x)) if (!PII.test(k)) o[k] = scrub(v, d + 1); return o; }
  return typeof x === "string" ? x.slice(0, 500) : x;
}
const safeUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; } };
const toMi = (r) => { const mi = pick(r, "odometer_mi", "odometer_miles", "mileage_mi", "odometer.miles"); if (mi != null && !isNaN(+mi)) return +mi; const km = pick(r, "odometer_km"); return km != null && !isNaN(+km) ? Math.round(+km / 1.609) : null; };

// Vehicle Databasen kentät: ryhmänimet ja avaimet vaihtelevat kirjoitusasulta ("sale status", "lot-number", "Avg. Estimated Retail Value"),
// joten haku normalisoi avaimen (pienet kirjaimet, vain a-z0-9) ja lukee ryhmän (car-features, title-and-condition, technical-specs, sale-date-location).
const nk = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
function fld(o, ...names) {
  if (!o || typeof o !== "object") return null;
  const want = names.map(nk);
  for (const k of Object.keys(o)) if (want.includes(nk(k)) && o[k] != null && o[k] !== "" && typeof o[k] !== "object") return o[k];
  return null;
}
function grp(o, name) {
  if (!o || typeof o !== "object") return {};
  const w = nk(name);
  for (const k of Object.keys(o)) if (nk(k) === w && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) return o[k];
  return {};
}
const gf = (a, g, ...n) => { const v = fld(grp(a, g), ...n); return v != null ? v : fld(a, ...n); };
const moneyNum = (v) => { if (v == null || v === "") return null; if (typeof v === "number") return v; const m = String(v).replace(/[^0-9.]/g, ""); return m ? +m : null; };
function odoMi(v) { // "54,802 mi (Actual)" / "88195 km" / 54802 -> mailit
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const n = String(v).match(/[\d][\d,. ]*/); if (!n) return null;
  const x = +n[0].replace(/[^0-9.]/g, ""); if (isNaN(x)) return null;
  return /km|kilomet/i.test(String(v)) ? Math.round(x / 1.609) : x;
}
// Kuva-URL:n Expires-aikaleima (unix-sekunnit) talteen; näytössä vanhentunut kuva korvataan huomautuksella eikä rikkinäisellä kuvalla.
function imgInfo(u) {
  const url = safeUrl(typeof u === "string" ? u : fld(u, "url", "src"));
  if (!url) return null;
  let exp = null;
  try { const e = new URL(url).searchParams.get("Expires") || new URL(url).searchParams.get("expires"); if (e && !isNaN(+e)) exp = +e; } catch (x) { /* ei aikaleimaa */ }
  return { u: url, exp };
}
async function getJson(url, headers, ms = 15000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { headers: { accept: "application/json", ...headers }, signal: ac.signal }); if (!r.ok) throw new Error("http " + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
async function decodeVin(vin) {
  try {
    const r = await fetch("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/" + vin + "?format=json");
    const x = (await r.json()).Results[0];
    return { Vuosi: x.ModelYear, Merkki: x.Make, Malli: x.Model, Korimalli: x.BodyClass, Moottori: [x.DisplacementL && x.DisplacementL + " l", x.EngineCylinders && x.EngineCylinders + " syl."].filter(Boolean).join(", "), Polttoaine: x.FuelTypePrimary, Vaihteisto: x.TransmissionStyle, Veto: x.DriveType, Valmistusmaa: x.PlantCountry };
  } catch (e) { return null; }
}

// (a) Vehicle Databases Auction History: GET https://api.vehicledatabases.com/auction/{vin}, otsake x-authkey.
// Rakenne dokumentaation mukaan: data[] -> price, "sale status", lot-number, images[] sekä ryhmät car-features (Has_Keys, Runs_Drives, Engine_Starts),
// title-and-condition (Title Type, Title Description, Primary Damage, Secondary Damage), technical-specs (Odometer, Estimated Repair Cost,
// Avg. Estimated Retail Value, Damage Ratio) ja sale-date-location (Seller Type, Auction Date, Location).
function auctionItem(a) {
  return {
    date: TXT(gf(a, "sale-date-location", "Auction Date", "sale_date")),
    house: TXT(gf(a, "sale-date-location", "Seller Type", "seller_type")),
    location: TXT(gf(a, "sale-date-location", "Location")),
    status: TXT(fld(a, "sale status", "sale_status", "status")),
    price: moneyNum(fld(a, "price", "sale_price", "final_bid")),
    lot: TXT(fld(a, "lot-number", "lot_number", "lot")),
    keys: TXT(gf(a, "car-features", "Has_Keys")), runs: TXT(gf(a, "car-features", "Runs_Drives")), starts: TXT(gf(a, "car-features", "Engine_Starts")),
    title: TXT(gf(a, "title-and-condition", "Title Type")), titleDesc: TXT(gf(a, "title-and-condition", "Title Description")),
    damage: [TXT(gf(a, "title-and-condition", "Primary Damage")), TXT(gf(a, "title-and-condition", "Secondary Damage"))].filter(Boolean).join(" / "),
    repair: moneyNum(gf(a, "technical-specs", "Estimated Repair Cost")), retail: moneyNum(gf(a, "technical-specs", "Avg. Estimated Retail Value")),
    damageRatio: TXT(gf(a, "technical-specs", "Damage Ratio")),
    miles: odoMi(gf(a, "technical-specs", "Odometer")),
    images: ARR(a && a.images).map(imgInfo).filter(Boolean).slice(0, 12),
  };
}
async function srcAuction(env, vin) {
  if (!env.AUCTION_API_KEY) return { st: "off" };
  try {
    const j = await getJson((env.AUCTION_URL || "https://api.vehicledatabases.com/auction/{VIN}").replace("{VIN}", vin), { "x-authkey": env.AUCTION_API_KEY });
    const items = ARR(pick(j, "data")).slice(0, 20).map(auctionItem);
    return { st: "ok", items, raw: scrub(j) };
  } catch (e) { return { st: "fail", err: String(e.message || e).slice(0, 80) }; }
}
// (a2) Stolen Check (Vehicle Databases, sama avain): data[].possible_stolen, location, date. Päällä, kun AUCTION_API_KEY on asetettu, paitsi
// kun VINData on käytössä (silloin varkaudet tulevat siitä eikä krediittejä kulu tuplana) tai STOLEN_CHECK = "false". STOLEN_CHECK = "true" pakottaa päälle.
// Osoite STOLEN_URL ({VIN}); oletus on arvaus tuotteen nimestä ja TARKISTETTAVA (viestissä annettu osoite oli puutteellinen).
function stolenOn(env) {
  const f = String(env.STOLEN_CHECK == null ? "auto" : env.STOLEN_CHECK).toLowerCase();
  if (f === "false" || f === "0" || f === "off") return false;
  if (!env.AUCTION_API_KEY) return false;
  if (f === "true" || f === "1" || f === "on") return true;
  return !(env.VINDATA_API_KEY && env.VINDATA_URL);
}
async function srcStolen(env, vin) {
  if (!stolenOn(env)) return { st: "off" };
  try {
    const j = await getJson((env.STOLEN_URL || "https://api.vehicledatabases.com/stolen-check/{VIN}").replace("{VIN}", vin), { "x-authkey": env.AUCTION_API_KEY });
    const flag = (v) => v === true || /^(true|yes|y|1)$/i.test(String(v));
    const theft = ARR(pick(j, "data")).filter((x) => flag(x && x.possible_stolen)).slice(0, 10)
      .map((x) => ({ date: TXT(x.date), text: "Mahdollinen varkaus" + (TXT(x.location) ? ", " + TXT(x.location) : "") }));
    return { st: "ok", theft, raw: scrub(j) };
  } catch (e) { return { st: "fail", err: String(e.message || e).slice(0, 80) }; }
}
// (a3) Sales History: GET https://api.vehicledatabases.com/saleshistory/{vin}, sama avain. data.sales_history[].data (myynti-ilmoitukset ja huutokaupat).
// Pois SALES_HISTORY = "false" (kuluttaa krediitin). Identtiset peräkkäiset rivit yhdistetään.
function saleItem(h) {
  const d = (h && h.data) || {}, lp = d.listing_price || {};
  const place = [TXT(d.city), TXT(d.state), TXT(d.country)].filter(Boolean).join(", ");
  return {
    date: TXT(d.sale_date || (h && h.post_date)), status: TXT(d.sale_status), seller: TXT(d.seller_type),
    dealer: /^\**$/.test(TXT(d.dealer_name)) ? "" : TXT(d.dealer_name), place,
    price: moneyNum(lp.price), retail: moneyNum(lp.retail_value), repair: moneyNum(lp.repair_cost),
    miles: odoMi(d.odometer_mi != null && d.odometer_mi !== "" ? d.odometer_mi : d.odometer_km != null && d.odometer_km !== "" ? d.odometer_km + " km" : null),
    damage: [TXT(d.primary_damage), TXT(d.secondary_damage)].filter(Boolean).join(" / "), condition: TXT(d.condition), keys: TXT(d.keys),
    color: TXT(d.exterior_color), lot: TXT(d.listing_id), vehicleType: TXT(d.vehicle_type),
    images: ARR(d.images).map(imgInfo).filter(Boolean).slice(0, 12),
  };
}
async function srcSales(env, vin) {
  const f = String(env.SALES_HISTORY == null ? "true" : env.SALES_HISTORY).toLowerCase();
  if (!env.AUCTION_API_KEY || f === "false" || f === "0" || f === "off") return { st: "off" };
  try {
    const j = await getJson((env.SALES_URL || "https://api.vehicledatabases.com/saleshistory/{VIN}").replace("{VIN}", vin), { "x-authkey": env.AUCTION_API_KEY });
    const byKey = new Map(), items = [];
    for (const h of ARR(pick(j, "data.sales_history", "sales_history")).slice(0, 40)) {
      const it = saleItem(h), key = [it.date, it.status, it.miles, it.retail, it.repair, it.lot, it.place].join("|"), prev = byKey.get(key);
      if (!prev) { byKey.set(key, it); items.push(it); } else if (it.images.length > prev.images.length) items[items.indexOf(prev)] = it, byKey.set(key, it);
    }
    return { st: "ok", items: items.slice(0, 20), raw: scrub(j) };
  } catch (e) { return { st: "fail", err: String(e.message || e).slice(0, 80) }; }
}
// (b) VINData Malli 2 (ilman NMVTIS:ää). Julkisesta dokumentaatiosta ei saatu endpointia eikä kenttänimiä (apiary-sivu ei auennut),
// joten osoite tulee ympäristömuuttujasta VINDATA_URL ({VIN} paikalle) ja kentät luetaan usealla oletusnimellä. TARKISTA ennen käyttöönottoa.
async function srcVindata(env, vin) {
  if (!env.VINDATA_API_KEY || !env.VINDATA_URL) return { st: "off" };
  try {
    const j = await getJson(env.VINDATA_URL.replace("{VIN}", vin), { authorization: "Bearer " + env.VINDATA_API_KEY, "x-api-key": env.VINDATA_API_KEY });
    const row = (x) => ({ date: TXT(pick(x, "date", "reported_date", "report_date", "event_date")), text: TXT(pick(x, "description", "type", "status", "agency", "source", "name")) });
    const bb = pick(j, "black_book", "blackbook", "black_book_adjustment", "valuation.black_book");
    return {
      st: "ok",
      theft: ARR(pick(j, "active_thefts", "thefts", "theft")).map(row),
      liens: ARR(pick(j, "open_liens", "liens")).map(row),
      police: ARR(pick(j, "police_damage", "police_reports", "police", "damage_records")).map(row),
      odometer: ARR(pick(j, "odometer_records", "odometer_readings", "odometer")).map((o) => ({ date: TXT(pick(o, "date", "reported_date")), miles: toMi(o), flag: TXT(pick(o, "flag", "brand", "status", "description")) })),
      blackBook: bb && typeof bb === "object" ? TXT(pick(bb, "adjustment", "value", "amount")) : TXT(bb),
      equipment: ARR(pick(j, "factory_equipment", "equipment", "build_sheet")).map((e) => TXT(typeof e === "string" ? e : pick(e, "name", "description"))).filter(Boolean).slice(0, 60),
      originalUrl: safeUrl(pick(j, "report_url", "pdf_url", "original_report_url")),
      raw: scrub(j),
    };
  } catch (e) { return { st: "fail", err: String(e.message || e).slice(0, 80) }; }
}
// (c) NHTSA, ilmainen: api.nhtsa.gov/recalls/recallsByVehicle?make&model&modelYear ja SafetyRatings (dokumentoitu NHTSA:n sivuilla).
async function srcNhtsa(dec) {
  if (!dec || !dec.Merkki || !dec.Malli || !dec.Vuosi) return { st: "fail", err: "ei merkki/malli/vuosi" };
  const q = (s) => encodeURIComponent(String(s));
  let recalls = null, ratings = null;
  try {
    const j = await getJson("https://api.nhtsa.gov/recalls/recallsByVehicle?make=" + q(dec.Merkki) + "&model=" + q(dec.Malli) + "&modelYear=" + q(dec.Vuosi));
    recalls = ARR(j.results).slice(0, 25).map((r) => ({ id: TXT(r.NHTSACampaignNumber), date: TXT(r.ReportReceivedDate), part: TXT(r.Component), text: TXT(r.Summary), fix: TXT(r.Remedy) }));
  } catch (e) { /* tyhjä = tuntematon */ }
  try {
    const l = await getJson("https://api.nhtsa.gov/SafetyRatings/modelyear/" + q(dec.Vuosi) + "/make/" + q(dec.Merkki) + "/model/" + q(dec.Malli));
    const id = ARR(l.Results)[0] && l.Results[0].VehicleId;
    if (id) { const r = ARR((await getJson("https://api.nhtsa.gov/SafetyRatings/VehicleId/" + id)).Results)[0] || {}; ratings = { overall: TXT(r.OverallRating), front: TXT(r.OverallFrontCrashRating), side: TXT(r.OverallSideCrashRating), rollover: TXT(r.RolloverRating), variant: TXT(r.VehicleDescription) }; }
  } catch (e) { /* ei tähtiä kaikille autoille */ }
  return { st: recalls || ratings ? "ok" : "fail", recalls, ratings };
}
export async function buildReport(env, vin) {
  const dec = await decodeVin(vin);
  const [a, v, n, sto, sa] = await Promise.all([srcAuction(env, vin), srcVindata(env, vin), srcNhtsa(dec), srcStolen(env, vin), srcSales(env, vin)]);
  if (![a, v, n, sto, sa].some((s) => s.st === "ok")) throw new Error("no source");
  return {
    vin, fetched: new Date().toISOString().slice(0, 10), decode: dec,
    src: { auction: a.st, vindata: v.st, nhtsa: n.st, stolen: sto.st, sales: sa.st },
    auctions: a.items || [], sales: sa.items || [], theft: [...(v.theft || []), ...(sto.theft || [])], liens: v.liens || [], police: v.police || [], odometer: v.odometer || [],
    blackBook: v.blackBook || "", equipment: v.equipment || [], recalls: n.recalls, ratings: n.ratings,
    originalUrl: v.originalUrl || "", orig: { auction: a.raw || null, vindata: v.raw || null, stolen: sto.raw || null, sales: sa.raw || null },
  };
}
async function getReport(env, vin) {
  const key = "rep:" + vin, hit = await env.REPORTS.get(key, "json");
  if (hit) return { rep: hit, cached: true };
  const rep = await buildReport(env, vin);
  await env.REPORTS.put(key, JSON.stringify(rep), { expirationTtl: REPORT_TTL }); // täsmälleen 90 pv; uusintaosto samasta VIN:stä 0 € API-kulua sen ajan
  return { rep, cached: false };
}
export function demoReport() {
  return {
    vin: "WP0AB2A71JL142398", fetched: "2026-01-01", decode: { Vuosi: "2018", Merkki: "PORSCHE", Malli: "Panamera" }, src: { auction: "ok", vindata: "ok", nhtsa: "ok", stolen: "off", sales: "off" },
    auctions: [{ date: "2024-03-12", house: "Esimerkkihuutokauppa", location: "MD - Brandywine", status: "Sold", price: 18900, damage: "Front end", title: "Salvage", repair: 7400, retail: 24100, lot: "DEMO-1", keys: "Yes", runs: "Yes", starts: "Yes", miles: 31200, images: [] }], sales: [],
    theft: [], liens: [], police: [], odometer: [{ date: "2023-05-01", miles: 31200, flag: "" }, { date: "2025-02-11", miles: 52800, flag: "" }], blackBook: "", equipment: ["Esimerkkivaruste"],
    recalls: [], ratings: { overall: "5", front: "5", side: "5", rollover: "4", variant: "Esimerkki" }, originalUrl: "", orig: { auction: null, vindata: null },
  };
}

/* ---------- sivut ---------- */
const CSS = `:root{--bg:#F2F3F5;--s:#fff;--t:#14171C;--m:#5B636D;--g:#1B7F4B;--r:#B3261E;--a:#14171C}@media(prefers-color-scheme:dark){:root{--bg:#0E1116;--s:#171B22;--t:#EDEFF2;--m:#9AA3AD;--g:#4CC38A;--r:#FF8A80;--a:#fff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:16px/1.5 Inter,system-ui,sans-serif}.w{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font:600 26px/1.2 Jost,Inter,sans-serif;margin:8px 0 4px}h2{font:600 18px Jost,Inter,sans-serif;margin:0 0 10px}.c{background:var(--s);border-radius:16px;padding:18px;margin:14px 0}
.v{font-size:19px;font-weight:600}.ok{color:var(--g)}.bad{color:var(--r)}.m{color:var(--m);font-size:13.5px}table{width:100%;border-collapse:collapse}td,th{padding:8px 6px;border-bottom:1px solid rgba(128,128,128,.2);text-align:left;font-size:15px}
a.b{display:inline-block;background:var(--a);color:var(--bg);padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600}`;
const page = (title, body, status = 200) => new Response(`<!doctype html><html lang="fi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@600&family=Inter:wght@400;600&display=swap"><style>${CSS}</style><div class="w">${body}</div>`, { status, headers: H() });
const SRC_NAMES = { auction: "Vehicle Databases (huutokaupat)", sales: "Vehicle Databases (myyntihistoria)", stolen: "Vehicle Databases (varkausrekisteri)", vindata: "VINData (varkaus, panttaus, poliisi, mittarilukemat, arvo, varusteet)", nhtsa: "NHTSA (takaisinkutsut, törmäystestit)" };
const ST_TXT = { ok: "mukana", off: "ei käytössä tässä raportissa", fail: "ei saatavilla (haku epäonnistui)" };
function reportPage(env, rep, link, cached, origLink) {
  const s = rep.src || {};
  const recallN = (rep.recalls || []).length;
  const bad = rep.theft.length || rep.liens.length || rep.police.length || (rep.auctions || []).length || (rep.sales || []).length || recallN;
  const verdict = bad ? `<div class="v bad">Raportissa on merkintöjä. Lue ne alta ennen ostopäätöstä.</div>` : `<div class="v ok">Mukana olevista lähteistä ei löytynyt varkaus-, panttaus-, vahinko-, huutokauppa- eikä takaisinkutsumerkintöjä.</div><div class="m">Tämä koskee vain alla lueteltuja lähteitä, jotka olivat mukana. Se ei ole takuu auton kunnosta.</div>`;
  const list = (a, f, none) => (a && a.length ? `<table>${a.map((x) => `<tr>${f(x)}</tr>`).join("")}</table>` : `<div class="m">${none || "Ei merkintöjä."}</div>`);
  const off = (k) => (s[k] && s[k] !== "ok" ? `<div class="m">Lähde ${esc(ST_TXT[s[k]] || s[k])}: tästä osiosta ei voi päätellä, ettei merkintöjä olisi.</div>` : "");
  const d = rep.decode;
  const money = (n) => (n == null || n === "" || isNaN(+n) ? "" : Math.round(+n).toLocaleString("fi-FI") + " $");
  const kmTxt = (mi) => mi + " mi (" + Math.round(mi * 1.609) + " km)";
  const imgs = (arr) => (arr || []).map((im) => {
    const x = typeof im === "string" ? { u: im, exp: null } : im; if (!x || !x.u) return "";
    if (x.exp && x.exp * 1000 < Date.now()) return `<span class="m" style="display:inline-block;margin:4px 6px 0 0">[kuva vanhentunut ${esc(new Date(x.exp * 1000).toISOString().slice(0, 10))}, linkki ei enää toimi]</span>`;
    return `<a href="${esc(x.u)}" rel="noopener nofollow" target="_blank"><img src="${esc(x.u)}" alt="Huutokauppakuva" loading="lazy" referrerpolicy="no-referrer" style="width:110px;height:80px;object-fit:cover;border-radius:8px;margin:4px 4px 0 0"></a>`;
  }).join("") + ((arr || []).some((im) => im && im.exp) ? `<div class="m">Kuvalinkit ovat voimassa vain rajoitetun ajan.</div>` : "");
  const yn = (l, v) => (v ? l + " " + esc(v) : "");
  const auc = (rep.auctions || []).map((a) => `<div class="c" style="margin:8px 0"><div><b>${esc(a.date || "")}</b> ${esc(a.house || "")} ${a.location ? "· " + esc(a.location) : ""} ${a.status ? "· " + esc(a.status) : ""} ${a.lot ? "· erä " + esc(a.lot) : ""}</div><div class="m">${[a.price != null && a.price !== "" ? "hinta " + money(a.price) : "", a.damage ? "vaurio: " + esc(a.damage) : "", a.title ? "title: " + esc(a.title) + (a.titleDesc ? " (" + esc(a.titleDesc) + ")" : "") : "", a.repair != null && a.repair !== "" ? "korjausarvio " + money(a.repair) : "", a.retail != null && a.retail !== "" ? "keskim. jälleenmyyntiarvo " + money(a.retail) : "", a.damageRatio ? "vauriosuhde " + esc(a.damageRatio) : "", a.miles != null ? "mittari ennen korjausta " + kmTxt(a.miles) : "", yn("avaimet:", a.keys), yn("ajokelpoinen:", a.runs), yn("moottori käynnistyy:", a.starts)].filter(Boolean).join(" · ")}</div>${imgs(a.images)}</div>`).join("");
  const sal = (rep.sales || []).map((a) => `<div class="c" style="margin:8px 0"><div><b>${esc(a.date || "")}</b> ${a.seller ? "· " + esc(a.seller) : ""} ${a.dealer ? "· " + esc(a.dealer) : ""} ${a.place ? "· " + esc(a.place) : ""} ${a.status ? "· " + esc(a.status) : ""}</div><div class="m">${[a.price != null ? "hinta " + money(a.price) : "", a.retail != null ? "jälleenmyyntiarvo " + money(a.retail) : "", a.repair != null ? "korjausarvio " + money(a.repair) : "", a.damage ? "vaurio: " + esc(a.damage) : "", a.condition ? "kunto: " + esc(a.condition) : "", a.miles != null ? "mittari " + kmTxt(a.miles) : "", a.color ? esc(a.color) : "", a.vehicleType ? esc(a.vehicleType) : "", yn("avaimet:", a.keys)].filter(Boolean).join(" · ")}</div>${imgs(a.images)}</div>`).join("");
  const rt = rep.ratings;
  return page("Historiaraportti " + rep.vin,
    `<div class="m"><a href="${esc(env.SITE_URL)}/autot/" style="color:inherit">← Velo</a></div><h1>Historiaraportti</h1><div class="m">VIN ${esc(rep.vin)} · haettu ${esc(rep.fetched)}</div>
<div class="c">${verdict}</div>
<div class="c"><h2>Mukana olleet lähteet</h2><table>${Object.keys(SRC_NAMES).map((k) => `<tr><th>${esc(SRC_NAMES[k])}</th><td class="${s[k] === "ok" ? "ok" : "m"}">${esc(ST_TXT[s[k]] || "ei tietoa")}</td></tr>`).join("")}</table></div>
${d ? `<div class="c"><h2>Auto</h2><table>${Object.entries(d).filter(([, v]) => v).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table></div>` : ""}
<div class="c"><h2>Huutokauppahistoria ja vauriokuvat</h2>${auc || '<div class="m">Ei huutokauppamerkintöjä.</div>'}${off("auction")}</div>
<div class="c"><h2>Myyntihistoria</h2>${sal || '<div class="m">Ei myyntihistoriamerkintöjä.</div>'}${off("sales")}</div>
<div class="c"><h2>Varkaudet</h2>${list(rep.theft, (x) => `<td>${esc(x.date)}</td><td>${esc(x.text)}</td>`)}${s.vindata === "ok" || s.stolen === "ok" ? "" : off("vindata")}</div>
<div class="c"><h2>Avoimet panttaukset</h2>${list(rep.liens, (x) => `<td>${esc(x.date)}</td><td>${esc(x.text)}</td>`)}</div>
<div class="c"><h2>Poliisin vahinkotiedot</h2>${list(rep.police, (x) => `<td>${esc(x.date)}</td><td>${esc(x.text)}</td>`)}</div>
<div class="c"><h2>Mittarilukemat</h2>${list(rep.odometer, (o) => `<td>${esc(o.date || "")}</td><td>${o.miles != null ? esc(o.miles) + " mi (" + Math.round(o.miles * 1.609) + " km)" : ""}</td><td>${esc(o.flag || "")}</td>`, "Ei mittarilukemia.")}</div>
${rep.blackBook ? `<div class="c"><h2>Black Book -arvokorjaus</h2><div>${esc(rep.blackBook)}</div></div>` : ""}
<div class="c"><h2>Tehdasvarusteet</h2>${rep.equipment && rep.equipment.length ? `<div>${rep.equipment.map(esc).join(" · ")}</div>` : '<div class="m">Ei tietoa.</div>'}</div>
<div class="c"><h2>Avoimet takaisinkutsut (NHTSA)</h2>${rep.recalls == null ? '<div class="m">Tietoa ei saatu.</div>' : list(rep.recalls, (r) => `<td>${esc(r.date)}</td><td><b>${esc(r.part)}</b><br>${esc(r.text)}</td>`, "Ei takaisinkutsuja NHTSA:n tietokannassa tälle merkki-, malli- ja vuosimallille. Huom: haku tehdään mallin eikä yksittäisen auton mukaan, joten tarkista VIN valmistajalta.")}</div>
<div class="c"><h2>Törmäystestitähdet (NHTSA)</h2>${rt ? `<table><tr><th>Kokonaisarvio</th><td>${esc(rt.overall)} / 5</td></tr><tr><th>Etutörmäys</th><td>${esc(rt.front)}</td></tr><tr><th>Sivutörmäys</th><td>${esc(rt.side)}</td></tr><tr><th>Kaatumisriski</th><td>${esc(rt.rollover)}</td></tr></table>` : '<div class="m">Ei tähtiä tälle mallille.</div>'}</div>
<div class="c m"><b>Tiedot: VINData, Vehicle Databases &amp; NHTSA.</b><br>${origLink ? `<a href="${esc(origLink)}">Katso alkuperäinen englanninkielinen raportti</a><br>` : ""}${rep.originalUrl ? `<a href="${esc(rep.originalUrl)}" rel="noopener nofollow">Tarjoajan oma englanninkielinen raportti</a><br>` : ""}<br>Pysyvä linkki raporttiin (tallenna, voimassa 90 päivää hausta): <br><a href="${esc(link)}">${esc(link)}</a><br><br>Raportti ei sisällä NMVTIS-tietoja eikä huoltohistoriaa. Tieto on haettu ${esc(rep.fetched)}${cached ? " ja tallennettu aiemmasta hausta" : ""}; myöhemmät tapahtumat eivät näy. Tiedot voivat olla puutteellisia tai virheellisiä, eikä raportti ole takuu auton kunnosta. Omistajien nimiä ja osoitteita ei näytetä eikä tallenneta. Kysy lisää: <a href="${esc(env.SITE_URL)}">Velo</a>.</div>`);
}
// Alkuperäinen englanninkielinen aineisto (tarjoajien vastaukset sellaisinaan, henkilötiedot poistettu).
function origPage(env, rep, link) {
  const blk = (t, o) => (o ? `<div class="c"><h2>${esc(t)}</h2><pre style="white-space:pre-wrap;word-break:break-word;font-size:12.5px">${esc(JSON.stringify(o, null, 2).slice(0, 60000))}</pre></div>` : "");
  return page("Original report " + rep.vin, `<div class="m"><a href="${esc(link)}" style="color:inherit">← Suomenkielinen raportti</a></div><h1>Original data (English)</h1><div class="m">VIN ${esc(rep.vin)} · fetched ${esc(rep.fetched)} · Source: VINData, Vehicle Databases &amp; NHTSA. Provider responses as received; personal data removed.</div>${blk("Vehicle Databases", rep.orig && rep.orig.auction)}${blk("Vehicle Databases sales history", rep.orig && rep.orig.sales)}${blk("Vehicle Databases stolen check", rep.orig && rep.orig.stolen)}${blk("VINData", rep.orig && rep.orig.vindata)}${blk("NHTSA recalls", rep.recalls)}${blk("NHTSA safety ratings", rep.ratings)}`);
}

/* ---------- toimitus maksun jälkeen ---------- */
async function fulfil(env, session) {
  const vin = session.client_reference_id || (session.metadata && session.metadata.vin);
  if (session.payment_status !== "paid") throw new Error("not paid");
  const done = await env.REPORTS.get("sess:" + session.id);
  if (done) return done;
  try {
    await getReport(env, vin);
  } catch (e) {
    if (session.payment_intent) await stripe(env, "refunds", { payment_intent: session.payment_intent }).catch(() => {}); // automaattinen hyvitys
    await env.REPORTS.put("sess:" + session.id, "FAILED", { expirationTtl: REPORT_TTL });
    return "FAILED";
  }
  const tok = await tokenOf(env, vin);
  await env.REPORTS.put("sess:" + session.id, tok, { expirationTtl: REPORT_TTL });
  return tok;
}

// Wayke.se-haku (EU-verrokit, scripts/eu-market.mjs). Suojattu jaetulla salaisuudella (WAYKE_SECRET, otsake x-wayke-secret).
// Vain julkinen hakusivu /sok/<merkki>/<malli>/<vuosi>, robots.txt luetaan ja noudatetaan, tunnistautuva User-Agent
// (ei selaimeksi tekeytymistä), tulos välimuistiin KV:hen 24 h. Ei estojen kiertoa: jos Wayke palauttaa 403/429, se välitetään sellaisenaan.
const WAYKE_UA = "Mozilla/5.0 (compatible; xauto-data/1.0; +https://github.com/ayritys11-svg/xauto-data)";
const WAYKE_H = { "user-agent": WAYKE_UA, accept: "text/html,application/xhtml+xml,application/json", "accept-language": "sv-SE,sv;q=0.9,en;q=0.8" };
const jsonRes = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", "cache-control": "no-store" } });
function waykeRobotsAllows(txt, pathname) { // yksinkertainen: User-agent * -ryhmän Allow/Disallow, pisin sääntö voittaa
  let ua = false, best = null;
  for (const raw of String(txt || "").split(/\r?\n/)) {
    const l = raw.replace(/#.*/, "").trim(); const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") ua = v === "*" || /xauto/i.test(v);
    else if (ua && (k === "allow" || k === "disallow") && v && pathname.startsWith(v) && (!best || v.length > best.len || (v.length === best.len && k === "allow"))) best = { len: v.length, allow: k === "allow" };
  }
  return !best || best.allow;
}
async function wayke(req, env, u) {
  if (!env.WAYKE_SECRET || req.headers.get("x-wayke-secret") !== env.WAYKE_SECRET) return new Response("forbidden", { status: 403 });
  const path = (u.searchParams.get("path") || "").toLowerCase();
  if (!/^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}\/(19|20)\d\d$/.test(path)) return jsonRes({ status: 400, text: "", via: "worker", err: "bad path" }, 400);
  const key = "wayke:" + path, hit = await env.REPORTS.get(key, "json");
  if (hit) return jsonRes({ ...hit, via: "worker (välimuisti)" });
  let robots = await env.REPORTS.get("wayke-robots");
  if (robots === null) { try { const r = await fetch("https://www.wayke.se/robots.txt", { headers: WAYKE_H }); robots = r.ok ? await r.text() : ""; await env.REPORTS.put("wayke-robots", robots, { expirationTtl: 86400 }); } catch (e) { robots = ""; } }
  const sp = "/sok/" + path;
  if (!waykeRobotsAllows(robots, sp)) return jsonRes({ status: 451, text: "", via: "worker", err: "robots.txt kieltää " + sp }, 200);
  const r = await fetch("https://www.wayke.se" + sp, { headers: WAYKE_H });
  const out = { status: r.status, text: r.ok ? (await r.text()).slice(0, 1500000) : "", server: r.headers.get("server") || "", via: "worker" };
  if (r.ok || r.status === 404) await env.REPORTS.put(key, JSON.stringify({ status: out.status, text: out.text }), { expirationTtl: 86400 });
  return jsonRes(out);
}

// Tilannekuvan varareitti (Patrik 25.12.2026): julkisen repon TILANNE.md tekstinä. Vain tämä yksi kiinteä tiedosto,
// ei parametreja eikä salaisuuksia. 5 min välimuisti Cloudflaren reunalla.
async function tilanne(env) {
  let r = null;
  try { r = await fetch((env.DATA_BASE || "") + "TILANNE.md", { cf: { cacheTtl: 300, cacheEverything: true } }); } catch (e) { r = null; }
  const ok = !!(r && r.ok);
  return new Response(ok ? await r.text() : "Tilannekuvaa ei saatu juuri nyt. Yritä hetken päästä.\n", {
    status: ok ? 200 : 502,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": ok ? "public, max-age=300" : "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "access-control-allow-origin": "*" },
  });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    try {
      if (p === "/wayke") return await wayke(req, env, u);
      if (p === "/tilanne") return await tilanne(env);
      if (p.startsWith("/vahti")) { const r = await vahti(req, env, u, { hmac, page }); if (r) return r; }
      if (p === "/demo") return reportPage(env, demoReport(), u.origin + "/demo", false, "");

      if (p === "/checkout") {
        const vin = (u.searchParams.get("vin") || "").toUpperCase();
        if (!vinOk(vin) || !(await vinListed(env, vin))) return page("Virhe", `<h1>VIN-numeroa ei löytynyt</h1><p><a href="${esc(env.SITE_URL)}/autot/">Takaisin autoihin</a></p>`, 400);
        // Ei myydä raporttia, jos kumpikaan maksullinen lähde ei ole käytössä (pelkkä NHTSA ei ole tuote).
        if (!env.AUCTION_API_KEY && !(env.VINDATA_API_KEY && env.VINDATA_URL)) return page("Ei saatavilla", `<h1>Historiaraportti ei ole vielä käytössä</h1><p><a href="${esc(env.SITE_URL)}/autot/">Takaisin autoihin</a></p>`, 503);
        const price = Math.round(parseFloat(env.PRICE_EUR || "5.9") * 100);
        const s = await stripe(env, "checkout/sessions", {
          mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "eur", "line_items[0][price_data][unit_amount]": String(price),
          "line_items[0][price_data][product_data][name]": "Historiaraportti " + vin, "line_items[0][price_data][product_data][description]": "USA-auton huutokauppahistoria, varkaus-, panttaus-, vahinko- ja mittarihistoria sekä takaisinkutsut (VINData, Vehicle Databases, NHTSA). Hinta sisältää ALV:n.",
          client_reference_id: vin, "metadata[vin]": vin,
          "custom_text[submit][message]": "Maksamalla pyydät raportin toimitusta heti ja menetät 14 päivän peruutusoikeuden. Jos raporttia ei saada tuotettua, maksu palautetaan automaattisesti.",
          success_url: u.origin + "/done?session_id={CHECKOUT_SESSION_ID}", cancel_url: env.SITE_URL + "/autot/",
          locale: "fi", "payment_intent_data[description]": "Velo historiaraportti " + vin,
        });
        return Response.redirect(s.url, 303);
      }

      if (p === "/done") {
        const sid = u.searchParams.get("session_id") || "";
        if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return page("Virhe", "<h1>Virheellinen linkki</h1>", 400);
        const s = await stripe(env, "checkout/sessions/" + sid, null, "GET");
        const tok = await fulfil(env, s);
        if (tok === "FAILED") return page("Raporttia ei saatu", `<h1>Raporttia ei saatu tuotettua</h1><p>Maksu on palautettu automaattisesti (näkyy tilillä muutamassa päivässä). Pahoittelut. Yritä myöhemmin uudelleen tai ota yhteyttä.</p><p><a class="b" href="${esc(env.SITE_URL)}/autot/">Takaisin autoihin</a></p>`, 502);
        return Response.redirect(u.origin + "/r/" + tok, 303);
      }

      if (p.startsWith("/r/")) {
        const tok = decodeURIComponent(p.slice(3)), vin = tok.split(".")[0];
        if (!vinOk(vin) || tok !== (await tokenOf(env, vin))) return page("Virhe", "<h1>Linkki ei kelpaa</h1>", 404);
        const rep = await env.REPORTS.get("rep:" + vin, "json");
        if (!rep) return page("Ei löytynyt", "<h1>Raporttia ei löytynyt</h1>", 404);
        return reportPage(env, rep, u.origin + p, true, u.origin + "/o/" + tok);
      }

      if (p.startsWith("/o/")) { // alkuperäinen englanninkielinen aineisto
        const tok = decodeURIComponent(p.slice(3)), vin = tok.split(".")[0];
        if (!vinOk(vin) || tok !== (await tokenOf(env, vin))) return page("Error", "<h1>Invalid link</h1>", 404);
        const rep = await env.REPORTS.get("rep:" + vin, "json");
        if (!rep) return page("Not found", "<h1>Report not found</h1>", 404);
        return origPage(env, rep, u.origin + "/r/" + tok);
      }

      if (p === "/webhook" && req.method === "POST") { // varmistaa toimituksen, vaikka asiakas sulkisi selaimen ennen paluuta
        const body = await req.text(), sig = req.headers.get("stripe-signature") || "";
        const t = (sig.match(/t=(\d+)/) || [])[1], v1 = (sig.match(/v1=([0-9a-f]+)/) || [])[1];
        if (!t || !v1 || v1 !== (await hmac(env.STRIPE_WEBHOOK_SECRET, t + "." + body)) || Math.abs(Date.now() / 1000 - +t) > 600) return new Response("bad sig", { status: 400 });
        const ev = JSON.parse(body);
        if (ev.type === "checkout.session.completed") await fulfil(env, ev.data.object);
        return new Response("ok");
      }
      return Response.redirect(env.SITE_URL + "/autot/", 302);
    } catch (e) {
      return page("Virhe", "<h1>Jokin meni pieleen</h1><p>Yritä hetken päästä uudelleen. Jos maksu veloitettiin, raportti avautuu viimeistään muutamassa minuutissa tai maksu palautetaan.</p>", 500);
    }
  },
};
