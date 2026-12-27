// eBay Motors US -autolähde (Buy Browse API). Yöajo (scripts/fetch-listings.mjs) kutsuu fetchEbay():tä ja ajaa palautetut
// rivit saman calc()- ja scripts/price.mjs-laskennan läpi kuin auto.dev- ja MarketCheck-autot (src "ebay", origin_country "US").
//
// Kulku:
//  1) Sovellustoken (client credentials) avaimilla EBAY_CLIENT_ID + EBAY_CLIENT_SECRET (GitHub Secrets). Avaimia ei kirjoiteta minnekään.
//  2) Kategoriat (oletus 6001 Cars & Trucks, 6737 RVs & Campers, 6727 Commercial Trucks) pilkotaan merkeittäin
//     (Make-aspektin jakauma, 1 kutsu / kategoria). Jos merkin tuloksia on yli ~10 000 (Browse API:n raja yhdelle haulle),
//     merkki pilkotaan hintaluokkiin ja tarvittaessa luokat puolitetaan. Haku: filter itemLocationCountry:US, fieldgroups EXTENDED.
//  3) Hakutuloksesta (item_summary) ei saa VIN:iä eikä mittarilukemaa, joten uusille ilmoituksille haetaan tiedot getItems-kutsulla
//     (20 ilmoitusta / kutsu, localizedAspects). Tulos muistetaan data/ebay_items.json-tiedostoon ilmoitustunnuksella, joten sama
//     ilmoitus haetaan vain kerran. Hinta ja sijainti päivittyvät joka ajossa hakutuloksesta.
//  4) Duplikaatit poistetaan ebay_item_id:llä (sama ilmoitus voi tulla kahdesta hintaluokasta).
//  5) Puuttuvat tekniset tiedot (teho kW, vetotapa, kokonaismassa GVWR) tulevat NHTSA vPIC:stä VIN:llä: fetch-listings.mjs ajaa
//     kaikille riveille saman decodeVins()-haun (scripts/vin-decode.mjs, välimuisti data/vin_cache.json).
//
// Kiintiö: Browse API:n oletusraja on 5 000 kutsua / vrk (search ja getItem) + 5 000 / vrk (getItems). Ajon ja vuorokauden kutsut
// rajataan asetuksilla (config/settings.json → ebay) ja kirjataan data/ebay_usage.json-tiedostoon, jotta käsin ajetut uusinnat
// eivät ylitä vuorokauden rajaa. 429-vastaus lopettaa haun heti (keskeneräiset merkit säilyttävät autonsa, ks. done).
//
// Poistuneet ilmoitukset: palautettu done sisältää ne kategoria|merkki-osat ("es"), jotka haettiin tässä ajossa loppuun asti
// virheettä ja ilman 10 000 tuloksen katkaisua. fetch-listings.mjs poistaa edellisen ajon eBay-auton heti, jos sen osa on donessa
// eikä ilmoitusta enää löytynyt (eikä se ole pending-joukossa: myynnissä, mutta tietokutsujen kiintiö loppui). Muut säilyvät (ikä ei poista, Patrik 23.12.2026).
//
// Testaus ilman avaimia: fetchEbay({ mock: true }) käyttää tests/fixtures/ebay-mock.json-aineistoa samalla koodilla.
// Komentorivi: node scripts/ebay-fetcher.mjs --mock   (tai --sample 20 oikeaa API:a vasten, ei kirjoita data/-kansioon)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onMopo } from "./mopo.mjs";
import { provinssi, satamaAlue, alueKirjain, kanadaMittari, vaurioTeksti } from "./kanada.mjs";
import { poistaEmojit, poistaEmojitKaikki, onEmoji, siivoaKuvaus, htmlTeksti, lueMailit, milesFromValue, luokitteleVarusteet } from "./teksti.mjs";

const DEF = {
  kaytossa: true,
  marketplace: "EBAY_MOTORS_US",
  kategoriat: [6001, 6737, 6727],
  hakuKutsujaMaxAjo: 600,
  tiedotKutsujaMaxAjo: 100,
  hakuKutsujaMaxVrk: 4500,
  tiedotKutsujaMaxVrk: 4500,
  ostotavat: ["FIXED_PRICE", "BEST_OFFER", "CLASSIFIED_AD"],
  vainPuhdasTitle: false,
  osavaltiot: [],
  hintaRajat: [0, 5000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000],
  muistiPaivaa: 30,
  yksittaisetMaxAjo: 1500,
  taydennysMaxAjo: 800, // (käyttää vain uusien ilmoitusten haun jälkeen jäävää kiintiötä) 15.12.2026: muistissa olevien ilmoitusten kuvaus / varusteet / mittarilukema täydennetään getItem-kutsulla (kiintiö yhteinen yksittaisetMaxAjo)
};
export const MUISTI_VERSIO = 2; // d.k: 2 = sisältää kuvauksen (desc), varusteet (ft/fv) ja otsikon (ot)
const CAP = 9800; // Browse API palauttaa enintään 10 000 tulosta yhdelle haulle (offset 0–9 999)
const PAGE = 200;

// USA:n postinumeron 3 ensimmäistä numeroa → osavaltio (eBay näyttää hakutuloksessa vain alun, esim. "100**")
const ZIP3 = [[5, 5, "NY"], [10, 27, "MA"], [28, 29, "RI"], [30, 38, "NH"], [39, 49, "ME"], [50, 59, "VT"], [60, 69, "CT"], [70, 89, "NJ"],
  [100, 149, "NY"], [150, 196, "PA"], [197, 199, "DE"], [200, 205, "DC"], [206, 219, "MD"], [220, 246, "VA"], [247, 268, "WV"], [270, 289, "NC"],
  [290, 299, "SC"], [300, 319, "GA"], [320, 349, "FL"], [350, 369, "AL"], [370, 385, "TN"], [386, 397, "MS"], [398, 399, "GA"], [400, 427, "KY"],
  [430, 459, "OH"], [460, 479, "IN"], [480, 499, "MI"], [500, 528, "IA"], [530, 549, "WI"], [550, 567, "MN"], [570, 577, "SD"], [580, 588, "ND"],
  [590, 599, "MT"], [600, 629, "IL"], [630, 658, "MO"], [660, 679, "KS"], [680, 693, "NE"], [700, 714, "LA"], [716, 729, "AR"], [730, 749, "OK"],
  [750, 799, "TX"], [800, 816, "CO"], [820, 831, "WY"], [832, 838, "ID"], [840, 847, "UT"], [850, 865, "AZ"], [870, 884, "NM"], [885, 885, "TX"],
  [889, 898, "NV"], [900, 961, "CA"], [967, 968, "HI"], [970, 979, "OR"], [980, 994, "WA"], [995, 999, "AK"]];
export function zipState(z) {
  const m = String(z || "").match(/^(\d{3})/); if (!m) return "";
  const n = +m[1]; const r = ZIP3.find((x) => n >= x[0] && n <= x[1]); return r ? r[2] : "";
}

const asp = (it, ...names) => {
  const L = it.localizedAspects || [];
  for (const n of names) { const a = L.find((x) => x && String(x.name || "").toLowerCase() === n.toLowerCase()); if (a && String(a.value || "").trim()) return poistaEmojit(String(a.value).trim()); }
  return "";
};
// Varustelistat: eBay Item Specifics -kentät (Options, Safety Features, Power Options, Features …), arvot pilkuilla / puolipisteillä eroteltuina
const FEAT_NAMES = /^(options|safety features|power options|features|convenience|comfort|interior options|exterior options|entertainment|technology|driver assistance|packages?|vehicle options|extras?)$/i;
export function ebayVarusteet(it) {
  const out = [];
  for (const a of (it.localizedAspects || [])) {
    if (!a || !FEAT_NAMES.test(String(a.name || "").trim())) continue;
    for (const p of String(a.value || "").split(/[,;|\n]/)) { const t = poistaEmojit(p.trim()); if (t.length > 1 && t.length <= 80) out.push(t); }
  }
  return out.slice(0, 60);
}
// Mittarilukema kaikista kentistä: Item Specifics (Mileage, Odometer …), conditionDescriptors, sitten otsikko ja myyjän kuvaus. Palauttaa { miles, text } (text = poimittu tekstistä)
export function ebayMailit(it, kuvausTeksti) {
  let m = milesFromValue(asp(it, "Mileage", "Odometer", "Odometer Reading", "Miles", "Vehicle Mileage", "Mileage (miles)"));
  if (m !== null) return { miles: m, text: false };
  for (const c of [].concat(it.conditionDescriptors || [], it.itemSpecifics || [])) {
    if (!c || !/mileage|odometer|^miles$/i.test(String(c.name || ""))) continue;
    const vals = [].concat(c.values || c.value || []).map((v) => (v && typeof v === "object" ? v.content ?? v.value : v));
    for (const v of vals) { m = milesFromValue(v); if (m !== null) return { miles: m, text: false }; }
  }
  m = lueMailit(it.title) ?? lueMailit(kuvausTeksti);
  return m !== null ? { miles: m, text: true } : { miles: null, text: false };
}
const num = (s) => { const m = String(s || "").replace(/[, ]/g, "").match(/\d+(\.\d+)?/); return m ? +m[0] : 0; };
// eBayn polttoaine auto.devin muotoon (fuelOf() fetch-listings.mjs:ssä tulkitsee tämän)
function fuelEb(f, title) {
  const s = (f + " " + title).toLowerCase();
  if (/plug-?in/.test(s)) return "Plug-In Hybrid";
  if (/hybrid/.test(s)) return "Hybrid";
  if (/^\s*electric\s*$/.test(String(f).toLowerCase())) return "Electric";
  if (/diesel/.test(s)) return "Diesel";
  return "Gasoline";
}
const BAD_TITLE = /salvage|rebuil|flood|junk|lemon|parts only|dismantl|not repairable/i;
// Romutettavat: ei voi rekisteröidä Suomessa, jätetään aina pois (myös kun vainPuhdasTitle = false, Patrik 11.12.2026)
const SCRAP_TITLE = /junk|parts only|dismantl|not repairable|certificate of destruction|non-?repairable/i;

// getItems-vastauksen ilmoitus → muistiin tallennettava kiinteä osa (ei hintaa: se päivittyy hakutuloksesta)
export function mapDetail(it, cfg, S) {
  const vin = asp(it, "VIN (Vehicle Identification Number)", "VIN").toUpperCase().replace(/\s/g, "");
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return { x: "ei VIN" };
  const year = num(asp(it, "Year")) || num((String(it.title || "").match(/\b(19|20)\d{2}\b/) || [])[0]);
  if (!year || year < (S.minVuosi || 0)) return { x: "vuosi" };
  // Myyjän kuvaus (HTML siivottuna, emojit pois, enintään 1 500 merkkiä) ja mittarilukema kaikista kentistä (Patrik 15.12.2026)
  const descRaw = htmlTeksti(it.description || it.shortDescription || ""), desc = siivoaKuvaus(it.description || it.shortDescription || "");
  // Kanada (27.12.2026): "Mileage"-kentän yksikkö (km / mailia) vahvistetaan tekstistä, muuten lukema jää tyhjäksi (raaka luku talteen, ei arvausta)
  const CA = (it.itemLocation || {}).country === "CA", caKentta = CA ? asp(it, "Mileage", "Odometer", "Odometer Reading", "Kilometers", "Kilometres") : "";
  const CM = caKentta && !/km|mi/i.test(caKentta) ? kanadaMittari(caKentta, (it.title || "") + " \n " + descRaw) : null;
  if (CM && CM.raaka && S.maxMailit && CM.raaka / 1.609344 > S.maxMailit) return { x: "mailit" }; // liikaa kummallakin yksiköllä
  const ML = CM && (CM.miles != null || CM.raaka) ? { miles: CM.miles, text: false } : ebayMailit(it, descRaw);
  if (CA && ML.miles === 0) ML.miles = null; // tyhjäksi jätetty kenttä
  const miles = ML.miles; // puuttuva = null (ei 0), vahvistettu 0 = 0 (Patrik 14.12.2026); tekstistä ei koskaan 0
  if (S.maxMailit && miles > S.maxMailit) return { x: "mailit" };
  const titleSt = asp(it, "Vehicle Title", "Title Status") || (CA && vaurioTeksti((it.title || "") + " \n " + descRaw)) || "";
  if (titleSt === "x") return { x: "romu-title" };
  if (cfg.vainPuhdasTitle && BAD_TITLE.test(titleSt)) return { x: "title" };
  if (SCRAP_TITLE.test(titleSt)) return { x: "romu-title" };
  if (onMopo({ make: asp(it, "Make"), model: asp(it, "Model"), trim: asp(it, "Trim", "Sub Model"), title: it.title, body: asp(it, "Body Type") })) return { x: "mopo" }; // Patrik 15.12.2026
  const loc = it.itemLocation || {};
  const photos = [it.image && it.image.imageUrl, ...((it.additionalImages || []).map((x) => x && x.imageUrl))].filter(Boolean);
  const cyl = asp(it, "Number of Cylinders");
  let engine = asp(it, "Engine", "Engine Size");
  if (cyl && engine && !/V\d|I\d|cyl/i.test(engine)) engine += " " + cyl + " cyl";
  return {
    k: MUISTI_VERSIO, vin, year, miles, mOk: miles !== null, ...(CA ? { maa: "CA", ...(CM && CM.raaka ? { mr: CM.raaka } : {}) } : {}), ...(ML.text ? { ms: 1 } : {}), ot: poistaEmojit(String(it.title || "")).slice(0, 120),
    ...(desc ? { desc } : {}), ft: luokitteleVarusteet(ebayVarusteet(it), "").t, fv: luokitteleVarusteet(ebayVarusteet(it), "").v,
    make: asp(it, "Make"), model: asp(it, "Model"), trim: asp(it, "Trim", "Sub Model"),
    engine, fuel: fuelEb(asp(it, "Fuel Type"), it.title || ""), drivetrain: asp(it, "Drive Type"), transmission: asp(it, "Transmission"),
    body: asp(it, "Body Type"), color: asp(it, "Exterior Color"), interior: asp(it, "Interior Color"), title: titleSt,
    city: loc.city || "", state: CA ? provinssi(loc.postalCode) : String(loc.stateOrProvince || "").toUpperCase().slice(0, 2) || zipState(loc.postalCode),
    photos: photos.slice(0, 40), created: it.itemCreationDate || "", end: it.itemEndDate || "",
  };
}

// Kohdelinkki ilmoitustunnuksesta (v1|<numero>|0 → https://www.ebay.com/itm/<numero>), vain numerot → turvallinen sivulle
export function ebayUrl(id) { const m = String(id || "").match(/^v1\|(\d+)\|/); return m ? "https://www.ebay.com/itm/" + m[1] : ""; }
// Muistin rivi + tuore hakutulos → yöajon raakarivi (sama muoto kuin auto.dev / MarketCheck)
export function toRow(id, d, sum, es) {
  const loc = sum.itemLocation || {}, CA = d.maa === "CA", P = sum.price || {};
  const st = CA ? provinssi(loc.postalCode) || d.state : String(loc.stateOrProvince || "").toUpperCase().slice(0, 2) || zipState(loc.postalCode) || d.state;
  return {
    vin: d.vin, src: "ebay", ebayId: id, es, origin_country: CA ? "CA" : "US", createdAt: d.created || null, ...(d.title ? { titleStatus: d.title } : {}), // title-tila näkyviin (Clean / Rebuilt / Salvage)
    ...(d.ot ? { otsikko: d.ot } : {}), ...(d.desc ? { kuvaus: d.desc } : {}), ...((d.ft && d.ft.length) || (d.fv && d.fv.length) ? { varusteet: { t: d.ft || [], v: d.fv || [] } } : {}), ...(d.ms ? { kmTeksti: true } : {}),
    ebayUrl: ebayUrl(id), priceAt: new Date().toISOString(), // eBayn käyttöehdot: alkuperäinen kohdelinkki ja hinnan päivitysaika näkyviin
    vehicle: { vin: d.vin, year: d.year, make: d.make, model: d.model, trim: d.trim, engine: d.engine, fuel: d.fuel,
      drivetrain: d.drivetrain, transmission: d.transmission, exteriorColor: d.color, interiorColor: d.interior },
    retailListing: { price: num(sum.price && sum.price.value), ...(CA && P.convertedFromCurrency === "CAD" && num(P.convertedFromValue) > 0 ? { priceCad: num(P.convertedFromValue) } : {}), ...(CA && alueKirjain(loc.postalCode) ? { alue: alueKirjain(loc.postalCode) } : {}), ...(d.mr ? { kmRaaka: d.mr } : {}), miles: d.miles ?? null, ...(d.mOk ? { milesOk: true } : {}), city: loc.city || d.city, state: st,
      primaryImage: d.photos[0] || "", photoCount: d.photos.length, photoList: d.photos },
    ...(d.body ? { mx: { body: d.body } } : {}),
  };
}

// Mock: sama rajapinta kuin eBayllä, vastaukset tests/fixtures/ebay-mock.json-tiedostosta
function mockApi(root) {
  const F = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/ebay-mock.json"), "utf8"));
  return async (url) => {
    const u = new URL(url);
    if (/\/item\/v1/.test(decodeURIComponent(u.pathname))) {
      const iid = decodeURIComponent(u.pathname.split("/item/")[1]), it = F.items.find((x) => x.itemId === iid && !F.gone.includes(iid));
      return it ? { status: 200, json: it } : { status: 404, json: { errors: [{ errorId: 11001 }] } };
    }
    if (u.pathname.endsWith("/item/")) {
      if (F.getItems403) return { status: 403, json: { errors: [{ errorId: 1100 }] } };
      const ids = (u.searchParams.get("item_ids") || "").split(",");
      return { status: 200, json: { items: F.items.filter((x) => ids.includes(x.itemId) && !F.gone.includes(x.itemId)) } };
    }
    const cat = +u.searchParams.get("category_ids"), f = u.searchParams.get("filter") || "", af = u.searchParams.get("aspect_filter") || "";
    const mk = (af.match(/Make:\{([^}]*)\}/) || [])[1];
    const pr = f.match(/price:\[([\d.]*)\.\.([\d.]*)\]/);
    const maa = (f.match(/itemLocationCountry:([A-Z]{2})/) || [])[1] || "US";
    let L = F.items.filter((x) => x.cat === cat && ((x.itemLocation || {}).country || "US") === maa && (!mk || x.make === mk) && (!pr || (+x.price.value >= +(pr[1] || 0) && (pr[2] === "" || +x.price.value <= +pr[2]))));
    if (/ASPECT_REFINEMENTS/.test(u.searchParams.get("fieldgroups") || "")) {
      const c = {}; for (const x of L) c[x.make] = (c[x.make] || 0) + 1;
      for (const [k, v] of Object.entries(F.fakeCounts[cat] || {})) c[k] = v;
      return { status: 200, json: { total: L.length, refinement: { aspectDistributions: [{ localizedAspectName: "Make", aspectValueDistributions: Object.entries(c).map(([k, v]) => ({ localizedAspectValue: k, matchCount: v })) }] } } };
    }
    const fake = (F.fakeTotals || []).find((t) => t.cat === cat && t.make === mk && !!pr === !!t.price);
    const off = +u.searchParams.get("offset") || 0, lim = +u.searchParams.get("limit") || 50;
    const page = L.slice(off, off + lim).map(({ localizedAspects, additionalImages, cat, make, ...s }) => s);
    return { status: 200, json: { total: fake ? fake.total : L.length, itemSummaries: page, ...(off + lim < L.length ? { next: "x" } : {}) } };
  };
}

export async function token(id, sec) {
  const r = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + Buffer.from(id + ":" + sec).toString("base64") },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
    signal: AbortSignal.timeout(30000), // jumiutunut yhteys ei saa pysäyttää yöajoa
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("eBay-token epäonnistui (HTTP " + r.status + "): " + (j.error || "") + " " + (j.error_description || ""));
  return j.access_token;
}

export async function fetchEbay({ root, S, mock = false, sample = 0, sampleMaa = "US", log = console.log } = {}) {
  const cfg = Object.assign({}, DEF, S.ebay || {});
  if (process.env.KEVYT_AJO === "1") cfg.taydennysMaxAjo = 0; // kevyt päiväajo: vain haku + uudet ilmoitukset, täydennys yöajossa
  const res = { rows: [], done: new Set(), pending: new Set(), ok: false, calls: { search: 0, items: 0, item: 0 }, stats: { found: 0, dup: 0, filtered: {}, cached: 0, gone: 0, slices: 0, truncated: 0, notDone: 0 } };
  if (!cfg.kaytossa && !mock && !sample) { log("eBay: pois käytöstä (settings.json ebay.kaytossa)"); return res; }
  const id = (process.env.EBAY_CLIENT_ID || "").trim(), sec = (process.env.EBAY_CLIENT_SECRET || "").trim();
  if (!mock && (!id || !sec)) { log("eBay: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET puuttuu, ohitetaan"); return res; }

  // Vuorokauden käyttö (UTC-päivä, eBayn raja nollautuu vuorokausittain)
  const usageP = path.join(root, "data/ebay_usage.json"), day = new Date().toISOString().slice(0, 10);
  let usage = { day, search: 0, items: 0, item: 0 };
  if (!mock && !sample) try { const u = JSON.parse(fs.readFileSync(usageP, "utf8")); if (u.day === day) usage = Object.assign(usage, u); } catch (e) {}
  const maxS = Math.min(cfg.hakuKutsujaMaxAjo, Math.max(0, cfg.hakuKutsujaMaxVrk - usage.search));
  const maxI = Math.min(cfg.tiedotKutsujaMaxAjo, Math.max(0, cfg.tiedotKutsujaMaxVrk - usage.items));

  const api = mock ? mockApi(root) : null;
  let tok = null, mkt = cfg.marketplace, stop = "", status = 0;
  // getItem (yksi ilmoitus / kutsu) jakaa eBayn 5 000 kutsun vuorokausikiintiön haun kanssa → raja yhteinen usage.search + usage.item
  const full = (kind) => kind === "search" ? res.calls.search >= maxS || usage.search + usage.item >= cfg.hakuKutsujaMaxVrk
    : kind === "items" ? res.calls.items >= maxI : res.calls.item >= cfg.yksittaisetMaxAjo || usage.search + usage.item >= cfg.hakuKutsujaMaxVrk;
  async function call(kind, url) {
    status = 0;
    if (full(kind)) { stop = stop || (kind === "search" ? "hakukutsujen raja" : "tietokutsujen raja"); return null; }
    res.calls[kind]++; usage[kind]++;
    if (api) { const a = await api(url); status = a.status; return a.status === 200 ? a.json : null; }
    tok = tok || await token(id, sec);
    for (let k = 0; k < 2; k++) {
      await new Promise((r) => setTimeout(r, 120));
      const r = await fetch(url, { headers: { Authorization: "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": mkt, "Accept-Language": "en-US" }, signal: AbortSignal.timeout(30000) });
      const j = await r.json().catch(() => ({}));
      status = r.status;
      if (r.ok) return j;
      const codes = (j.errors || []).map((e) => e.errorId);
      // Markkinapaikkaa ei tueta tälle kutsulle → kerran uudestaan EBAY_US:lla (sama kategoria 6001 on eBay Motors)
      if (k === 0 && mkt !== "EBAY_US" && codes.some((c) => c === 11011 || c === 12001)) { log("eBay: markkinapaikka", mkt, "ei kelpaa, käytetään EBAY_US"); mkt = "EBAY_US"; continue; }
      if (r.status === 429) { stop = "eBay 429 (kutsuraja täynnä)"; return null; }
      if (r.status === 401 && k === 0) { tok = await token(id, sec); continue; }
      if (r.status !== 404) log("eBay HTTP", r.status, JSON.stringify(j.errors || j).slice(0, 300));
      return null;
    }
    return null;
  }
  const BASE = "https://api.ebay.com/buy/browse/v1/";
  const esc = (v) => String(v).replace(/([|{},\\])/g, "\\$1");
  const q = (o) => BASE + "item_summary/search?" + new URLSearchParams(o).toString();
  const filt = (lo, hi, maa = "US") => ["itemLocationCountry:" + maa, ...(lo != null ? ["price:[" + lo + ".." + (hi ?? "") + "]", "priceCurrency:USD"] : [])].join(",");

  // Ilmoitusten tietomuisti
  const memP = path.join(root, "data/ebay_items.json");
  let MEM = {};
  if (!mock && !sample) try { MEM = JSON.parse(fs.readFileSync(memP, "utf8")); } catch (e) {}
  // Vanhat muistirivit: emojit pois myös tallennetusta tekstistä (Patrik 15.12.2026)
  for (const k of Object.keys(MEM)) if (MEM[k] && MEM[k].d && onEmoji(JSON.stringify(MEM[k].d))) MEM[k].d = poistaEmojitKaikki(MEM[k].d);

  const allowSt = (S.osavaltiot && S.osavaltiot.length) ? new Set([...S.osavaltiot, ...(S.marketcheckOsavaltiot || []), ...(cfg.osavaltiot || [])]) : null;
  const KA = S.kanada && S.kanada.kaytossa !== false ? S.kanada : null;
  const buyOk = new Set(cfg.ostotavat);
  const seen = new Map(); // itemId → { sum, es }
  const drop = (why) => { res.stats.filtered[why] = (res.stats.filtered[why] || 0) + 1; };
  const now = Date.now();
  function take(sum, es) {
    res.stats.found++;
    if (seen.has(sum.itemId)) { res.stats.dup++; return; }
    seen.set(sum.itemId, { sum, es });
  }

  // Yksi haku (kategoria + merkki + hintaväli) sivuittain. Palauttaa "full" jos tuloksia yli rajan (pitää pilkkoa), muuten true/false = valmis/kesken.
  async function runSlice(cat, make, lo, hi, es, maa) {
    for (let off = 0; off < 10000; off += PAGE) {
      const p = { category_ids: String(cat), filter: filt(lo, hi, maa), fieldgroups: "MATCHING_ITEMS,EXTENDED", limit: String(PAGE), offset: String(off) };
      if (make) p.aspect_filter = "categoryId:" + cat + ",Make:{" + esc(make) + "}";
      const j = await call("search", q(p));
      if (!j) return false;
      if (off === 0 && (j.total || 0) > CAP) return "full";
      for (const s of j.itemSummaries || []) take(s, es);
      if (!j.next || !(j.itemSummaries || []).length) return true;
    }
    return false;
  }
  async function runBand(cat, make, lo, hi, es) {
    const r = await runSlice(cat, make, lo, hi, es);
    if (r !== "full") return r;
    // Yli 10 000 ilman hintarajausta: hintaluokat asetuksista (hintaRajat), jokainen tarvittaessa puolitetaan
    if (lo == null) {
      const R = cfg.hintaRajat; let ok = true;
      for (let i = 0; i < R.length; i++) ok = (await runBand(cat, make, R[i], R[i + 1] ?? null, es)) && ok;
      return ok;
    }
    // Yli 10 000: puolitetaan hintaväli (avoin yläpää → 2×alaraja). Alle 200 $ levyistä ei enää pilkota.
    const top = hi ?? Math.max(lo * 2, lo + 50000);
    if (top - lo < 200) { res.stats.truncated++; await runSlice(cat, make, lo, hi, es); return false; }
    const mid = Math.round((lo + top) / 2);
    const a = await runBand(cat, make, lo, mid, es);
    const b = await runBand(cat, make, mid, hi, es);
    return a && b;
  }

  try {
    if (sample) {
      // Pieni testierä: yksi kategoria (6001), ei pilkontaa eikä poistoja
      for (let off = 0; off < 2000 && seen.size < sample * 20; off += PAGE) {
        const j = await call("search", q({ category_ids: "6001", filter: filt(null, null, sampleMaa), fieldgroups: "MATCHING_ITEMS,EXTENDED", limit: String(PAGE), offset: String(off) }));
        if (!j) break;
        for (const s of j.itemSummaries || []) take(s, "sample");
        if (!j.next) break;
      }
    } else {
      // Osat: kategoria × merkki (Make-aspektin jakaumasta). Vuorottelu: aloituskohta vaihtuu päivittäin, jos kiintiö ei riitä kaikkeen.
      const slices = [];
      for (const cat of cfg.kategoriat) {
        const j = await call("search", q({ category_ids: String(cat), filter: filt(), fieldgroups: "ASPECT_REFINEMENTS", limit: "1" }));
        if (!j) break;
        const d = ((j.refinement && j.refinement.aspectDistributions) || []).find((a) => /^make$/i.test(a.localizedAspectName || ""));
        const mks = d ? (d.aspectValueDistributions || []).filter((v) => v.matchCount > 0) : [];
        if (!mks.length) slices.push({ cat, make: null, n: j.total || 0 });
        for (const v of mks) slices.push({ cat, make: v.localizedAspectValue, n: v.matchCount });
      }
      const dayN = Math.floor(now / 864e5), s0 = slices.length ? dayN % slices.length : 0;
      const ord = slices.slice(s0).concat(slices.slice(0, s0));
      res.stats.slices = ord.length;
      for (const sl of ord) {
        if (stop) { res.stats.notDone++; continue; }
        const es = sl.cat + "|" + String(sl.make || "").toUpperCase();
        const ok = (await runBand(sl.cat, sl.make, null, null, es)) === true;
        if (ok && !stop) res.done.add(es); else res.stats.notDone++;
      }
      // Kanada (27.12.2026, settings.json → kanada): koko maa mahtuu yhteen hakuun / kategoria (572 autoa 27.12.), USA:n jälkeen samasta kiintiöstä
      if (KA) for (const cat of KA.kategoriat || [6001, 6737]) {
        const es = "CA|" + cat; res.stats.slices++;
        if (stop) { res.stats.notDone++; continue; }
        if ((await runSlice(cat, null, null, null, es, "CA")) === true && !stop) res.done.add(es); else res.stats.notDone++;
      }
    }

    // Esisuodatus hakutuloksesta (ei kuluta tietokutsuja): ostotapa, hinta, osavaltio, vuosi otsikosta, päättyneet
    const todo = [], taydenna = [];
    for (const [iid, { sum, es }] of seen) {
      const m = MEM[iid];
      if (!(sum.buyingOptions || []).some((b) => buyOk.has(b))) { drop("vain huutokauppa"); continue; }
      if (!(num(sum.price && sum.price.value) > 0) || (sum.price.currency && sum.price.currency !== "USD")) { drop("hinta"); continue; }
      if (sum.itemEndDate && Date.parse(sum.itemEndDate) < now) { drop("päättynyt"); continue; }
      const onCA = (sum.itemLocation || {}).country === "CA";
      if (onCA) {
        if (!satamaAlue((sum.itemLocation || {}).postalCode, KA)) { drop("Kanada: kaukana satamista"); continue; }
        const cad = sum.price.convertedFromCurrency === "CAD" ? num(sum.price.convertedFromValue) : num(sum.price.value);
        if (cad < (KA.minCad || 0)) { drop("Kanada: osa tai käsiraha"); continue; }
      }
      const st = onCA ? "" : String((sum.itemLocation || {}).stateOrProvince || "").toUpperCase().slice(0, 2) || zipState((sum.itemLocation || {}).postalCode);
      if (allowSt && st && !allowSt.has(st)) { drop("osavaltio"); continue; }
      const ty = +((String(sum.title || "").match(/\b(19[5-9]\d|20[0-4]\d)\b/) || [])[0] || 0);
      if (ty && ty < (S.minVuosi || 0)) { drop("vuosi"); continue; }
      // Muistissa hylätyt "vuosi" / "title" haetaan uudelleen, jos raja on poistettu asetuksista (Patrik 11.12.2026: minVuosi 0, vainPuhdasTitle false)
      if (m && ((m.x === "vuosi" && !(S.minVuosi > 0)) || (m.x === "title" && !cfg.vainPuhdasTitle))) { delete MEM[iid]; todo.push(iid); continue; }
      if (m) {
        m.t = day; if (m.x) { drop(m.x); continue; } res.stats.cached++; res.rows.push(toRow(iid, m.d, sum, es));
        // Vanha muistirivi ilman kuvausta / varusteita: täydennetään getItem-kutsulla (enintään taydennysMaxAjo / ajo), rivi pysyy mukana jo nyt
        if (!(m.d && m.d.k >= MUISTI_VERSIO) && taydenna.length < (cfg.taydennysMaxAjo || 0)) taydenna.push({ iid, idx: res.rows.length - 1 });
        continue;
      }
      todo.push(iid);
    }
    // Uusien ilmoitusten tiedot: getItems (20 / kutsu). eBay rajaa getItemsin erikseen haettavaksi oikeudeksi (403 Access denied,
    // todettu 7.12.2026 tuotantoavaimilla) → silloin getItem yksi kerrallaan (sama 5 000 / vrk -kiintiö kuin haulla).
    const use = (iid, it) => {
      if (!it) { res.stats.gone++; return; } // poistunut haun ja tietokutsun välillä
      const d = mapDetail(it, cfg, S);
      if (d.x) { MEM[iid] = { t: day, x: d.x }; drop(d.x); return; }
      if (allowSt && d.maa !== "CA" && d.state && !allowSt.has(d.state)) { MEM[iid] = { t: day, x: "osavaltio" }; drop("osavaltio"); return; }
      MEM[iid] = { t: day, d };
      res.rows.push(toRow(iid, d, seen.get(iid).sum, seen.get(iid).es));
    };
    let single = false;
    for (let i = 0; i < todo.length; i += 20) {
      const ids = todo.slice(i, i + 20);
      if (!single) {
        const j = await call("items", BASE + "item/?" + new URLSearchParams({ item_ids: ids.join(",") }).toString());
        if (j) { const got = new Map((j.items || []).map((x) => [x.itemId, x])); for (const iid of ids) use(iid, got.get(iid)); }
        else if (status === 403) { single = true; res.calls.items--; usage.items--; log("eBay: getItems ei sallittu (403), haetaan ilmoitukset yksitellen getItem-kutsulla"); }
        // Kiintiö loppui: ilmoitus on yhä myynnissä, mutta tietoja ei haettu → haetaan seuraavassa ajossa, edellisen ajon auto säilyy
        else { for (const x of ids) res.pending.add(x); continue; }
      }
      if (single) for (const iid of ids) {
        if (sample && res.rows.length >= sample) break;
        const it = await call("item", BASE + "item/" + encodeURIComponent(iid));
        if (it) use(iid, it);
        else if (status === 404) use(iid, null);
        else res.pending.add(iid);
      }
      if (sample && res.rows.length >= sample) break;
    }
    // Muistirivien täydennys (kuvaus, varusteet, mittarilukema tekstistä): getItem yksi kerrallaan. ETUSIJA (Patrik 16.12.2026): uusien ilmoitusten tietojen haku
    // (yllä) ajetaan aina ensin, joten täydennys käyttää vain sen jälkeen jäljelle jäävää ajon (yksittaisetMaxAjo) ja vuorokauden (hakuKutsujaMaxVrk) kiintiötä
    // (`call` tarkistaa molemmat). Uusi auto ei jää hakematta täydennyksen takia.
    if (!sample) {
      for (const { iid, idx } of taydenna) {
        const it = await call("item", BASE + "item/" + encodeURIComponent(iid));
        if (!it) { if (stop) break; continue; }
        const d = mapDetail(it, cfg, S);
        if (d.x) { MEM[iid] = { t: day, x: d.x }; drop(d.x); res.rows[idx] = null; res.stats.taydennetty = (res.stats.taydennetty || 0) + 1; continue; }
        if (allowSt && d.maa !== "CA" && d.state && !allowSt.has(d.state)) { MEM[iid] = { t: day, x: "osavaltio" }; drop("osavaltio"); res.rows[idx] = null; continue; }
        MEM[iid] = { t: day, d }; res.rows[idx] = toRow(iid, d, seen.get(iid).sum, seen.get(iid).es); res.stats.taydennetty = (res.stats.taydennetty || 0) + 1;
      }
      res.rows = res.rows.filter(Boolean);
    }
    if (sample) res.rows = res.rows.slice(0, sample);
    res.ok = !stop;
  } catch (e) { log("eBay:", e.message); stop = stop || e.message; }

  // Sama VIN kahdessa ilmoituksessa (myyjä ilmoittanut kahdesti): pidetään halvempi
  const byVin = new Map();
  for (const r of res.rows) { const o = byVin.get(r.vin); if (!o || r.retailListing.price < o.retailListing.price) byVin.set(r.vin, r); }
  res.stats.dup += res.rows.length - byVin.size; res.rows = [...byVin.values()];

  if (!mock && !sample) {
    const keep = (cfg.muistiPaivaa || 30) * 864e5;
    for (const k of Object.keys(MEM)) if (!(Date.parse(MEM[k].t) > now - keep)) delete MEM[k];
    fs.writeFileSync(memP, JSON.stringify(MEM));
    fs.writeFileSync(usageP, JSON.stringify(usage));
  }
  res.stop = stop;
  log(`eBay: ${res.rows.length} autoa (${res.stats.cached} muistista), hakutuloksia ${res.stats.found}, duplikaatteja ${res.stats.dup}, ` +
    `odottaa tietoja ${res.pending.size}, taydennetty kuvauksella ${res.stats.taydennetty || 0}, valmiita osia ${res.done.size}/${res.stats.slices}, kutsut haku ${res.calls.search}/${maxS} + tiedot ${res.calls.items}/${maxI} + yksittäiset ${res.calls.item}/${cfg.yksittaisetMaxAjo}` +
    (stop ? ` · KESKEN: ${stop}` : "") + ` · pois: ${JSON.stringify(res.stats.filtered)}`);
  return res;
}

// Komentorivi: --mock (fixture-aineisto) tai --sample N (oikea API, pieni erä). Ei kirjoita data/-kansioon.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const S = JSON.parse(fs.readFileSync(path.join(root, "config/settings.json"), "utf8"));
  const i = process.argv.indexOf("--sample"), sample = i > 0 ? +process.argv[i + 1] || 20 : 0;
  const r = await fetchEbay({ root, S, mock: process.argv.includes("--mock"), sample });
  console.log(JSON.stringify({ ok: r.ok, calls: r.calls, done: [...r.done], stats: r.stats,
    cars: r.rows.map((x) => ({ id: x.ebayId, vin: x.vin, year: x.vehicle.year, make: x.vehicle.make, model: x.vehicle.model, trim: x.vehicle.trim, usd: x.retailListing.price, miles: x.retailListing.miles, state: x.retailListing.state, photos: x.retailListing.photoCount })) }, null, 1));
}
