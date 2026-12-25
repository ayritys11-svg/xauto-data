// Historiaraporttipalvelimen testi (report-worker/worker.js) MOCKEILLA: ei verkkoa, ei avaimia, ei kustannuksia.
// Varmistaa: (1) maksullista API:a ei kutsuta ennen maksua, (2) KV-tallennus expirationTtl 7776000, (3) kolmen lähteen yhdistely
// ja osittainen epäonnistuminen, (4) lähdemaininta + ei NMVTIS-logoa, (5) henkilötietojen poisto, (6) hyvitys kun kaikki lähteet kaatuvat.
// EI varmista ulkopuolisten API:en oikeita kenttänimiä (niitä ei voi testata ilman avaimia).
import fs from "node:fs";
import worker, { buildReport, REPORT_TTL } from "../report-worker/worker.js";
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error("VIRHE: " + m); } };
const VIN = "1HGCM82633A004352"; // kelvollinen tarkistenumero
const calls = []; const puts = [];
const kv = { m: new Map(), async get(k, t) { const v = this.m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; }, async put(k, v, o) { puts.push({ k, o }); this.m.set(k, v); } };
let mode = "all";
globalThis.fetch = async (url, init = {}) => {
  url = String(url); calls.push(url);
  const J = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json" } });
  if (url.includes("vpic.nhtsa")) return J({ Results: [{ ModelYear: "2003", Make: "HONDA", Model: "Accord", BodyClass: "Sedan" }] });
  if (url.includes("api.vehicledatabases.com/stolen-check")) {
    if (mode === "allfail") return J({}, 500);
    return J({ status: "success", data: [{ possible_stolen: true, location: "TX", date: "2024-03-03" }, { possible_stolen: false, location: "", date: "" }] });
  }
  if (url.includes("api.vehicledatabases.com/saleshistory")) {
    if (mode === "allfail") return J({}, 500);
    const row = (img) => ({ post_date: "", data: { seller_type: "Auction", dealer_name: "******", odometer_km: 88195, odometer_mi: 54802, sale_status: "On Approval", sale_date: "Oct. 7, 2022", city: "Brandywine", state: "MD", country: "United States", listing_price: { price: "", retail_value: "$8,398", repair_cost: "$15,275" }, images: img } });
    return J({ status: "success", data: { vin: VIN, sales_history: [row([]), row(["https://cdn.example/a.jpg"]), { post_date: "", data: { sale_date: "Nov. 1, 2022", odometer_mi: 60000, listing_price: {} } }] } });
  }
  if (url.includes("api.vehicledatabases.com")) {
    if (mode === "allfail") return J({}, 500);
    return J({ status: "success", data: [{ price: "$1,200", "sale status": "Sold", "lot-number": "LOT9", "car-features": { Has_Keys: "Yes", Runs_Drives: "No", Engine_Starts: "Yes" }, "title-and-condition": { "Title Type": "Salvage", "Title Description": "Salvage certificate", "Primary Damage": "Front End", "Secondary Damage": "Water" }, "technical-specs": { Odometer: "54,802 mi (Actual)", "Estimated Repair Cost": "$3,000", "Avg. Estimated Retail Value": "$8,398", "Damage Ratio": "36%" }, "sale-date-location": { "Seller Type": "Insurance", "Auction Date": "2024-01-02", Location: "MD - Brandywine" }, buyer_email: "x@y.z", owner_name: "Matti", images: ["https://img.example/1.jpg?Expires=4102444800&Sig=a", "https://img.example/old.jpg?Expires=1000000000&Sig=b", "javascript:alert(1)"] }] });
  }
  if (url.includes("vindata.example")) {
    if (mode === "allfail") return J({}, 500);
    return J({ active_thefts: [{ date: "2024-02-02", description: "Stolen" }], open_liens: [], police_damage: [], odometer_records: [{ date: "2023-01-01", odometer_mi: 40000 }], black_book: { adjustment: "-500" }, factory_equipment: ["Leather"] });
  }
  if (url.includes("recallsByVehicle")) return J({ results: [{ NHTSACampaignNumber: "1", Component: "AIR BAGS", Summary: "s" }] });
  if (url.includes("SafetyRatings/modelyear")) return J({ Results: [{ VehicleId: 7 }] });
  if (url.includes("SafetyRatings/VehicleId")) return J({ Results: [{ OverallRating: "5" }] });
  if (url.includes("api.stripe.com/v1/checkout/sessions/")) return J({ id: "cs_1", payment_status: mode === "unpaid" ? "unpaid" : "paid", client_reference_id: VIN, payment_intent: "pi_1" });
  if (url.includes("api.stripe.com/v1/refunds")) return J({ id: "re_1" });
  return J({}, 404);
};
const env = { REPORTS: kv, SITE_URL: "https://site.example", DATA_BASE: "https://raw.example/", AUCTION_API_KEY: "a", VINDATA_API_KEY: "v", VINDATA_URL: "https://vindata.example/{VIN}", STOLEN_CHECK: "true", STRIPE_SECRET_KEY: "sk", LINK_SECRET: "ls", PRICE_EUR: "4.90" };
const paid = () => calls.filter((u) => /vehicledatabases|vindata\.example/.test(u)).length;

ok(REPORT_TTL === 7776000, "TTL 7776000");
// (1) checkout ei kutsu maksullisia lähteitä
const stripeCheckout = globalThis.fetch;
globalThis.fetch = async (u, i) => (String(u).includes("checkout/sessions") && i && i.method === "POST" ? new Response(JSON.stringify({ url: "https://stripe.example/pay" }), { status: 200 }) : stripeCheckout(u, i));
await kv.put("listed-vins", "," + VIN + ",");
await worker.fetch(new Request("https://w.example/checkout?vin=" + VIN), env);
ok(paid() === 0, "maksullista API:a kutsuttu ennen maksua");
globalThis.fetch = stripeCheckout;
// Ei avaimia -> ei myyntiä
const r0 = await worker.fetch(new Request("https://w.example/checkout?vin=" + VIN), { ...env, AUCTION_API_KEY: "", VINDATA_API_KEY: "" });
ok(r0.status === 503, "ilman maksullisia lähteitä checkout 503, oli " + r0.status);
// maksamaton istunto ei hae mitään
mode = "unpaid"; calls.length = 0;
await worker.fetch(new Request("https://w.example/done?session_id=cs_1"), env);
ok(paid() === 0, "maksamattomalla istunnolla ei API-kutsuja");
// (2)+(3) maksettu: kaikki kolme lähdettä
mode = "all"; calls.length = 0; puts.length = 0; kv.m.delete("sess:cs_1");
const rd = await worker.fetch(new Request("https://w.example/done?session_id=cs_1"), env);
ok(rd.status === 303, "done ohjaa raporttiin: " + rd.status);
const rp = puts.find((p) => p.k === "rep:" + VIN);
ok(rp && rp.o && rp.o.expirationTtl === 7776000, "raportti KV:hen expirationTtl 7776000");
ok(puts.filter((p) => p.k.startsWith("sess:")).every((p) => p.o && p.o.expirationTtl === 7776000), "istunto TTL 90 pv");
const rep = JSON.parse(kv.m.get("rep:" + VIN));
ok(rep.src.auction === "ok" && rep.src.vindata === "ok" && rep.src.nhtsa === "ok", "kolme lähdettä ok");
const A0 = rep.auctions[0];
ok(rep.auctions.length === 1 && A0.images.length === 2, "vain https-kuvat");
ok(A0.price === 1200 && A0.status === "Sold" && A0.lot === "LOT9", "price/sale status/lot-number");
ok(A0.keys === "Yes" && A0.runs === "No" && A0.starts === "Yes", "car-features");
ok(A0.title === "Salvage" && A0.titleDesc === "Salvage certificate" && A0.damage === "Front End / Water", "title-and-condition");
ok(A0.miles === 54802 && A0.repair === 3000 && A0.retail === 8398 && A0.damageRatio === "36%", "technical-specs");
ok(A0.house === "Insurance" && A0.date === "2024-01-02" && A0.location === "MD - Brandywine", "sale-date-location");
ok(A0.images[0].exp === 4102444800 && A0.images[1].exp === 1000000000, "kuvan Expires talteen");
ok(rep.src.stolen === "ok" && rep.theft.length === 2 && /TX/.test(rep.theft[1].text), "stolen check (possible_stolen=true -> rivi, false -> ei)");
ok(rep.src.sales === "ok" && rep.sales.length === 2 && rep.sales[0].images.length === 1 && rep.sales[0].miles === 54802 && rep.sales[0].retail === 8398 && rep.sales[0].dealer === "", "sales history, kaksoiskappale yhdistetty");
ok(rep.theft.some((t) => t.text === "Stolen") && rep.equipment[0] === "Leather" && rep.blackBook === "-500", "VINData-kentät");
ok(rep.recalls.length === 1 && rep.ratings.overall === "5", "NHTSA");
ok(!/Matti|x@y\.z/.test(JSON.stringify(rep)), "henkilötiedot poistettu");
// uusintahaku ei kutsu API:a
const before = paid(); await worker.fetch(new Request(rd.headers.get("location")), env); ok(paid() === before, "välimuistihaku 0 API-kutsua");
// (4) sivu
const html = await (await worker.fetch(new Request(rd.headers.get("location")), env)).text();
ok(html.includes("Myyntihistoria") && html.includes("kuva vanhentunut 2001-09-09") && html.includes('src="https://img.example/1.jpg?Expires=4102444800'), "vanhentunut kuva huomautuksena, voimassa oleva kuvana");
ok(!html.includes('src="https://img.example/old.jpg'), "vanhentunutta kuvaa ei ladata");
ok(html.includes("Tiedot: VINData, Vehicle Databases &amp; NHTSA"), "lähdemaininta");
ok(!/nmvtis/i.test(html.replace(/ei sisällä NMVTIS-tietoja/i, "")) && !/<img[^>]*nmvtis/i.test(html), "ei NMVTIS-logoa/mainintaa");
ok(html.includes("englanninkielinen"), "linkki englanninkieliseen");
const tok = rd.headers.get("location").split("/r/")[1];
const ro = await worker.fetch(new Request("https://w.example/o/" + tok), env); ok(ro.status === 200, "/o/ toimii");
ok((await worker.fetch(new Request("https://w.example/o/" + VIN + ".bad"), env)).status === 404, "/o/ väärä token");
// stolenCheck-asetus: VINData käytössä -> auto = pois (ei tuplakrediittiä), true pakottaa, false sammuttaa
const sc = async (e) => { calls.length = 0; await buildReport(e, VIN); return calls.some((u) => u.includes("stolen-check")); };
ok(await sc({ ...env, STOLEN_CHECK: "auto" }) === false, "STOLEN_CHECK auto + VINData käytössä -> ei stolen-hakua");
ok(await sc({ ...env, STOLEN_CHECK: "auto", VINDATA_API_KEY: "" }) === true, "auto ilman VINDataa -> stolen-haku");
ok(await sc({ ...env, STOLEN_CHECK: "true" }) === true, "STOLEN_CHECK=true pakottaa");
ok(await sc({ ...env, VINDATA_API_KEY: "", STOLEN_CHECK: "false" }) === false, "STOLEN_CHECK=false sammuttaa");
calls.length = 0; await buildReport({ ...env, SALES_HISTORY: "false" }, VIN); ok(!calls.some((u) => u.includes("saleshistory")), "SALES_HISTORY=false");
// osittainen: VINData puuttuu
const part = await buildReport({ ...env, VINDATA_API_KEY: "" }, VIN); ok(part.src.vindata === "off" && part.src.auction === "ok", "osittainen raportti");
// (6) kaikki kaatuu -> hyvitys
mode = "allfail"; calls.length = 0; kv.m.clear();
const nh = globalThis.fetch; globalThis.fetch = async (u, i) => (String(u).includes("api.nhtsa.gov") ? new Response("{}", { status: 500 }) : nh(u, i));
const rf = await worker.fetch(new Request("https://w.example/done?session_id=cs_1"), env);
ok(rf.status === 502 && calls.some((u) => u.includes("refunds")), "kaikki kaatuu -> hyvitys + 502");
// /tilanne: vain kiinteä TILANNE.md, tekstinä; virheessä 502
const tu = []; globalThis.fetch = async (u) => { tu.push(String(u)); return new Response("# Xauto-data tilanne", { status: 200 }); };
const rt = await worker.fetch(new Request("https://w.example/tilanne?x=../salaisuus"), env);
ok(rt.status === 200 && (await rt.text()).startsWith("# Xauto") && rt.headers.get("content-type").startsWith("text/plain") && tu.join() === "https://raw.example/TILANNE.md", "/tilanne palauttaa TILANNE.md:n");
globalThis.fetch = async () => new Response("", { status: 404 });
ok((await worker.fetch(new Request("https://w.example/tilanne"), env)).status === 502, "/tilanne virhe -> 502");
// koodin staattiset tarkistukset: ei avaimia koodissa
const src = fs.readFileSync(new URL("../report-worker/worker.js", import.meta.url), "utf8");
ok(!/sk_live|whsec_|Bearer [A-Za-z0-9]{20,}/.test(src), "ei avaimia koodissa");
console.log(fails ? "EPÄONNISTUI " + fails : "OK");
process.exit(fails ? 1 : 0);
