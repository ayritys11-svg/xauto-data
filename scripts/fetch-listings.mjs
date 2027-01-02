// X-auto: hakee autoilmoitukset auto.devistä, laskee jokaiselle hinnan Suomeen
// (kuljetus, tulli, ALV, autovero, rekisteröinti, palvelumaksu) ja kirjoittaa data/listings.json.
// Ajo: AUTODEV_KEY=... node scripts/fetch-listings.mjs   (tai --mock testidatalla)
// eBay Motors US (scripts/ebay-fetcher.mjs, avaimet EBAY_CLIENT_ID + EBAY_CLIENT_SECRET): --mock --ebay-mock lisää testiaineiston
// CarSpecsAPI-kokonaismassat (scripts/carspecs.mjs, avain CARSPECS_API_KEY): --mock --carspecs-mock käyttää testiaineistoa (tests/fixtures/carspecs-mock.json)
// eBay-autot, --ebay-sample 20 hakee pienen oikean erän ja kirjoittaa vain data/ebay-test.json (ei listings.json:ia eikä data/x:ää).
import { loadNettiauto, fiMarket, naHinta } from "./nettiauto-match.mjs";
import { piilotusSyy } from "./piilota.mjs";
import { julkaisuSyy } from "./julkaisu.mjs";
import { eiRekisteroitava } from "./rekisterointi.mjs";
import { onMopo } from "./mopo.mjs";
import { mittarilukema } from "./mittarilukema.mjs";
import { OLETUS as KM_OLETUS, onVin, alusta, matala, lisaaLukema, kmRatkaisu, tekstiLukema, haeLukemat } from "./km-tarkistus.mjs";
import { perusMalliKanta, kokoMalliKpl, osuuMalliin, kantaAvain, versioPaate, versioTunnus, samaMalliKpl } from "./traficom-malli.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEngine } from "./engine.mjs";
import zlib from "node:zlib";
import { makeNormalizer, buildMarket, tier2, choose, fuelClass, driveClass } from "../tools/valuation.mjs";
import { loadVero, tier1b } from "../tools/vero-data.mjs";
import { decodeVins, specFi, equipFi } from "./vin-decode.mjs";
import { priceBreakdown, kuljetusRahti } from "./price.mjs";
import { docFee, docFeeNo } from "./docfee.mjs";
import { loadEpaPhev, epaPhevCo2 } from "./epa-phev.mjs";
import { taxCo2, carbEstimate, optionsAllowed, kmKorjaus, euValue, rareValue, tuontiArvo, EU_EEA, etwLookup } from "./verotusarvo.mjs";
import { sovitaVanha, vanhaArvo } from "./vanha-arvo.mjs";
import { sarjaMallit } from "./vero-mallinimi.mjs";
import { loadCarSpecs, mockApi as carSpecsMockApi } from "./carspecs.mjs";
import { loadEuMarket } from "./eu-market.mjs";
import { loadEpaLive } from "./epa-live.mjs";
import { uusiMalli, epaKokoluokka, tietolahde } from "./uusi-malli.mjs";
import { extract as carFeatures } from "../tools/features.mjs";
import { customsRate, customsRateCad } from "./customs-rate.mjs";
import { fetchEbay } from "./ebay-fetcher.mjs";
import { rekkaCad, provinssiOk, mcKanadaan, mcKanadaHaut, mcKanadaTahti, mcHaettuRaja } from "./kanada.mjs";
import { poistaEmojit, poistaEmojitKaikki, siivoaKuvaus, lueMailit, milesFromValue, luokitteleVarusteet, varusteListat, yhtenaistaMerkit } from "./teksti.mjs";
import { vehicleFacts, getEligibleVehicleClasses, dutyFor, n1Deduction, LABELS } from "./vehicle-class.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const S = JSON.parse(fs.readFileSync(path.join(ROOT, "config/settings.json"), "utf8"));
let RORO_MITAT = null; // valmistajan ulkomitat RoRo-tilavuuteen (config/roro-mitat.json); puuttuessa luokan arvio
try { RORO_MITAT = JSON.parse(fs.readFileSync(path.join(ROOT, "config/roro-mitat.json"), "utf8")); } catch (e) {}
// Uuden mallin tiedonhakija (Patrik 15.12.2026, config/uusi-malli.json): fueleconomy.gov-täydennys (EPA-kokoluokka, välimuisti data/epa_live_cache.json) ja
// täysin uusien mallien lista (data/uudet_mallit.json) Nettiauton pikahakua ja EU-verrokkeja varten. Virhe ei koskaan kaada yöajoa.
let UM_CFG = {}; try { UM_CFG = JSON.parse(fs.readFileSync(path.join(ROOT, "config/uusi-malli.json"), "utf8")); } catch (e) {}
let EPL = { get: () => null, want: () => {}, refresh: async () => ({}), queue: new Map() };
try { EPL = loadEpaLive(ROOT); } catch (e) { console.error("EPA live ei käytössä:", e.message); }
const NEWM = new Map(); // täysin uudet mallit: MERKKI|MALLI|VUOSI -> { make, model, year, puuttuu, n }
let EIREK = null; try { EIREK = JSON.parse(fs.readFileSync(path.join(ROOT, "config/ei-rekisteroitavat.json"), "utf8")); } catch (e) { EIREK = null; } // vain varoitus, ei vaikuta hintaan
// Taso 2: verotusarvon tarkennus Nettiauton hinnoilla (tools/valuation.mjs), vain asetuksen taso2Mallit-malleille
const T2 = (() => { try {
  const N = makeNormalizer(JSON.parse(fs.readFileSync(path.join(ROOT, "data/model_alias.json"), "utf8")));
  return { N, VD: loadVero(ROOT, N, ["ha"]), models: S.taso2Mallit || [], mkt: buildMarket(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "data/nettiauto.json.gz")))), N) };
} catch (e) { console.error("Taso 2 ei käytössä:", e.message); return null; } })();
// Ennen 2008 autot: regressio Veron päätöksistä (scripts/vanha-arvo.mjs); settings verotusarvo.vanhatVeroTaso false = vanha tuontihintakaava
let VANHA = null;
try { if (T2 && S.verotusarvo && S.verotusarvo.vanhatVeroTaso !== false) VANHA = sovitaVanha([...loadVero(ROOT, T2.N, ["ha", "pa"]).by.values()].flat()); } catch (e) { console.error("Vanhojen autojen regressio ei käytössä:", e.message); }
const DISCOVER = process.argv.includes("--discover");
const DQ = DISCOVER ? JSON.parse(fs.readFileSync(path.join(ROOT, "config/discover.json"), "utf8")) : null;
const Q = DISCOVER ? DQ.searches : JSON.parse(fs.readFileSync(path.join(ROOT, "config/searches.json"), "utf8")).searches;
if (DISCOVER) S.osavaltiot = [DQ.state];
const KEY = process.env.AUTODEV_KEY || "";
const MOCK = process.argv.includes("--mock");
const DBG = process.argv.includes("--debug");
const EBAY_MOCK = MOCK && process.argv.includes("--ebay-mock");
const CARSPECS_MOCK = MOCK && process.argv.includes("--carspecs-mock");
const EPA_LIVE_MOCK = MOCK && process.argv.includes("--epa-live-mock");
const EBAY_SAMPLE = (() => { const i = process.argv.indexOf("--ebay-sample"); return i > 0 ? +process.argv[i + 1] || 20 : 0; })();
const today = new Date();
// Ilmoituskohtaiset lisätiedot (kuvalista ja myyjän ilmoittamat varusteet) omiin tiedostoihinsa data/x/VIN.json,
// jotta autolista pysyy kevyenä ja lisätiedot ladataan vasta ilmoitusta avattaessa.
// MarketCheckin tallennetut lisätiedot (varusteet ja myyjän kommentit): calc() lukee kuvauksen mittarilukeman poimintaan (Patrik 15.12.2026)
let EX0 = {}; try { EX0 = JSON.parse(fs.readFileSync(path.join(ROOT, "data/mc_extra.json"), "utf8")); } catch (e) {}
const lista = (a) => (Array.isArray(a) ? a.map((x) => String(x && typeof x === "object" ? (x.name || x.description || x.feature || x.title || Object.values(x).filter((q) => typeof q === "string").join(" – ")) : x || "").trim()).filter((t) => t && t !== "[object Object]") : []);
function readX(vin) { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/x", vin + ".json"), "utf8")); } catch (e) { return {}; } }

const X = loadEngine(ROOT);
const M = X.M();
// Verohallinnon ohje (Patrik 9.12.2026): kokonaismassa-taulukko (ei EU-CO2:ta → massan ja käyttövoiman veroprosentti) ja EU-verrokit (takaisinmaksumenetelmä)
const MASS = JSON.parse(fs.readFileSync(path.join(ROOT, "config/kokonaismassa.json"), "utf8"));
// EPA:n testipainot (Equivalent Test Weight) kokonaismassan arvioon (tools/fetch-epa-etw.py, .github/workflows/epa-etw.yml, 11.12.2026). Puuttuu → ohitetaan.
let ETW = null; try { ETW = JSON.parse(fs.readFileSync(path.join(ROOT, "data/epa_etw.json"), "utf8")); } catch (_) { ETW = null; }
const EU = loadEuMarket(ROOT);
// Wayke-kohdennus (Patrik 11.12.2026): Ruotsi haetaan vain malleille, joille ei löydy Suomen markkinahintaa Nettiautosta (fiMarket) eikä >= 10 Veron päätöstä
// Maiden ALV Nettiauton ulkomaisten ilmoitusten muuntoon (naHinta, takaisinmaksukaava), sama taulukko kuin EU-verrokeilla
const NA_ALV = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "config/eu-verrokit.json"), "utf8")).alv || {}; } catch (e) { return {}; } })();
const NAW = (() => { try { return loadNettiauto(ROOT); } catch (e) { console.error("Nettiauto (Wayke-kohdennus):", e.message); return null; } })();
// CarSpecsAPI (Patrik 10.12.2026): valmistajan versiokohtainen kokonaismassa tarkentaa vPIC:n GVWR-luokkaa. Pysyvä välimuisti data/carspecs_cache.json.
const CSP = (() => { try { return loadCarSpecs(ROOT); } catch (e) { console.error("CarSpecsAPI ei käytössä:", e.message); return { cfg: {}, get: () => null, want: () => {}, refresh: async () => ({}) }; } })();
const CORE = JSON.parse(fs.readFileSync(path.join(ROOT, "data/autovero_core.json"), "utf8"));
const FLEET = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fleet.json"), "utf8")).d;
// Montako samaa mallia Suomessa on liikenteessä (Traficom)
function fleetCount(mk, models) {
  const z = (x) => String(x).toUpperCase().replace(/[\s\-\.\/]/g, "");
  let best = 0;
  for (const md of models) {
    let n = 0;
    const add = (m, name) => {
      const t = FLEET[m] || {}, cls = String(name).toUpperCase().match(/^([A-Z]{1,3})[\s-]?CLASS$/);
      const k0 = z(name).slice(0, 14); // rekisterin nimet on lyhennetty 14 merkkiin
      for (const k of Object.keys(t)) {
        if (cls ? new RegExp("^" + cls[1] + "\\d").test(k) : (k0 && k.indexOf(k0) === 0)) n += t[k];
      }
    };
    add(mk, md);
    if (mk === "RAM") add("DODGE", "RAM " + md);
    best = Math.max(best, n);
  }
  return best;
}
// Mallin kokonaismäärä Suomessa kaikista ajoneuvoluokista (fleet_detail.json: M1, N1 ja N2), esim. pickupit ovat usein pakettiautoja.
// Käytetään vain hakujärjestykseen (ei vaikuta Arvo Suomessa -laskentaan).
function fleetAll(mk, models) {
  const z = (x) => String(x).toUpperCase().replace(/[\s\-\.\/]/g, "");
  let best = 0;
  for (const md of models) {
    const k0 = z(md).slice(0, 14); let n = 0;
    for (const m of new Set([mk, mk.replace(/ /g, "-"), ...(mk === "RAM" ? ["DODGE"] : [])])) for (const [k, rows] of Object.entries(FD[m] || {})) {
      if (k.indexOf(mk === "RAM" && m === "DODGE" ? "RAM" + k0 : k0) === 0) for (const r of rows) n += r[5];
    }
    best = Math.max(best, n);
  }
  return best;
}
// Julkaisusäännön kappalemäärä (Patrik 7.12.2026, scripts/julkaisu.mjs): Traficom, kaikki ajoneuvoluokat (M1, N1, N2).
// Sukupolvi tunnetaan (GEN): saman korimallin autot (käyttöönottovuosi korimallin vuosimallit ±1). Muuten koko malli.
function fleetGen(c) {
  const mk = up(c.make), models = veroModels(c.model), g = genOf(c);
  if (!g) return Math.max(fleetCount(mk, models), fleetAll(mk, models));
  const z = (x) => String(x).toUpperCase().replace(/[\s\-\.\/]/g, "");
  let best = 0;
  for (const md of models) {
    const k0 = z(md).slice(0, 14); let n = 0;
    for (const m of new Set([mk, mk.replace(/ /g, "-"), ...(mk === "RAM" ? ["DODGE"] : [])])) for (const [k, rows] of Object.entries(FD[m] || {})) {
      if (k.indexOf(mk === "RAM" && m === "DODGE" ? "RAM" + k0 : k0) === 0) for (const r of rows) if (r[0] && r[0] >= g[0] - 1 && r[0] <= g[1] + 1) n += r[5];
    }
    best = Math.max(best, n);
  }
  return best;
}
// Tarkempi liikennemäärä: sama malli, korimalli, käyttövoima ja moottoriversio (kW), lähivuosimallit
const FD = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fleet_detail.json"), "utf8")).d;
const BODY_CODES = { "Sedan": ["AA"], "Viistoperä": ["AB"], "Farmari": ["AC"], "Coupé": ["AD"], "Avoauto": ["AE"], "Maastoauto (SUV)": ["AC", "AF"], "Tila-auto": ["AF"], "Avolava": ["BA", "BB"], "Pakettiauto": ["BB", "BC"] };
// Korimallit (sukupolvet) USA:n vuosimalleina [alku, loppu]. Liikennemäärä lasketaan vain samasta korimallista.
const GEN = {
  "PORSCHE|CAYENNE": [[2011, 2018], [2019, 2099]], "LAND ROVER|RANGE ROVER SPORT": [[2014, 2022], [2023, 2099]],
  "CHEVROLET|CORVETTE": [[2005, 2013], [2014, 2019], [2020, 2099]], "POLESTAR|2": [[2020, 2099]], "AUDI|Q7": [[2007, 2015], [2017, 2099]],
  "CHEVROLET|CAMARO": [[2010, 2015], [2016, 2024]], "FORD|MUSTANG": [[2005, 2014], [2015, 2023], [2024, 2099]],
  "LAND ROVER|RANGE ROVER": [[2013, 2021], [2022, 2099]], "LAND ROVER|RANGE ROVER VELAR": [[2018, 2099]], "BMW|X7": [[2019, 2099]],
  "MERCEDES-BENZ|GLS": [[2017, 2019], [2020, 2099]], "AUDI|Q8": [[2019, 2099]], "VOLVO|XC90": [[2003, 2014], [2016, 2099]],
  "GENESIS|GV80": [[2021, 2099]], "LINCOLN|AVIATOR": [[2020, 2099]], "RAM|1500": [[2009, 2018], [2019, 2099]],
  "FORD|F-150": [[2009, 2014], [2015, 2020], [2021, 2099]], "CHEVROLET|SILVERADO 1500": [[2014, 2018], [2019, 2099]],
  "GMC|SIERRA 1500": [[2014, 2018], [2019, 2099]], "TOYOTA|TUNDRA": [[2007, 2021], [2022, 2099]], "TOYOTA|TACOMA": [[2005, 2015], [2016, 2023], [2024, 2099]],
  "JEEP|GLADIATOR": [[2020, 2099]], "FORD|MAVERICK": [[2022, 2099]], "CADILLAC|ESCALADE": [[2015, 2020], [2021, 2099]],
  "CHEVROLET|TAHOE": [[2015, 2020], [2021, 2099]], "CHEVROLET|SUBURBAN": [[2015, 2020], [2021, 2099]], "GMC|YUKON": [[2015, 2020], [2021, 2099]],
  "LINCOLN|NAVIGATOR": [[2007, 2017], [2018, 2099]], "FORD|EXPEDITION": [[2007, 2017], [2018, 2024], [2025, 2099]],
  "TOYOTA|SEQUOIA": [[2008, 2022], [2023, 2099]], "TOYOTA|4RUNNER": [[2010, 2024], [2025, 2099]], "LEXUS|GX 460": [[2010, 2023]],
  "DODGE|DURANGO": [[2011, 2099]], "FORD|BRONCO": [[2021, 2099]], "CADILLAC|CT5": [[2020, 2099]],
  "DODGE|CHARGER": [[2011, 2023], [2024, 2099]], "DODGE|CHALLENGER": [[2008, 2023]], "JEEP|WRANGLER": [[2007, 2017], [2018, 2099]],
  "TOYOTA|HIGHLANDER HYBRID": [[2014, 2019], [2020, 2099]], "TOYOTA|SIENNA": [[2011, 2020], [2021, 2099]]
};
function genOf(c) {
  const g = GEN[String(c.make).toUpperCase() + "|" + String(c.model).toUpperCase()], y = +c.year;
  return g ? g.find((r) => y >= r[0] && y <= r[1]) || null : null;
}
// Traficomin kappalemäärät kahdella tasolla (Patrik 14.12.2026, scripts/traficom-malli.mjs):
//   Koko malli Suomessa = perusmalli (vPIC Model tai puhdistettu teksti, esim. "Defender Base 3dr 4WD SUV" -> DEFENDER), kaikki versiot.
//   Sama malli Suomessa = saman perusmallin rivit rajattuna versioon (fleetDetail). Ehdoton sääntö: sama <= koko.
// [merkki Traficomissa, perusmalli siellä]: RAM-autot ovat rekisterissä merkillä DODGE ja mallilla "RAM 1500".
function tfMakes(mk, base) {
  const out = [...new Set([mk, mk.replace(/ /g, "-")])].map((m) => [m, base]);
  if (mk === "RAM" && base && !/^RAM\b/.test(base)) out.push(["DODGE", "RAM " + base]);
  if (mk === "MERCEDES-BENZ") out.push(["MERCEDES-AMG", base]); // osa AMG-malleista on rekisterissä omalla merkillään
  return out;
}
function perusOf(c) {
  const mk = up(c.make), keys = [];
  for (const [m] of tfMakes(mk, "")) keys.push(...Object.keys(FLEET[m] || {}), ...Object.keys(FD[m] || {}));
  return perusMalliKanta(mk, c.model, (VC[c.vin] || {}).Model, keys);
}
function fleetKoko(c, base) {
  if (!base) return null;
  let n = 0;
  for (const [m, b] of tfMakes(up(c.make), base)) n += kokoMalliKpl(b, m, FLEET[m], FD[m]) || 0;
  return n;
}
function fleetDetail(c, base) {
  const mk = String(c.make || "").toUpperCase(), year = +c.year || 0;
  base = base || perusOf(c);
  if (!base) { c.fleetWhy = []; return null; }
  let pairs = [];
  for (const [m, b] of tfMakes(mk, base)) for (const [md, r] of Object.entries(FD[m] || {})) if (osuuMalliin(md, b, m)) pairs.push([md, r, b, m]);
  // varustetaso / versio Traficomin nimessä (esim. Defender "110", Mustang "GT"): mukaan versiomerkityt + nimet ilman versiota
  const ver = pairs.length ? versioTunnus(String(c.model || "") + " " + String(c.trim || ""), pairs[0][2], pairs[0][3], pairs.filter((x) => x[3] === pairs[0][3]).map((x) => x[0])) : "";
  if (ver) pairs = pairs.filter(([md, , b, m]) => { const sf = versioPaate(md, b, m); return !sf || sf.indexOf(ver) === 0; });
  let rows = [];
  for (const x of pairs) rows = rows.concat(x[1]);
  // [vuosi, kW, korityyppi, käyttövoima, hybridi, kpl]
  // harvinaisuuden syyt: kirjataan, mikä rajaus pudottaa määrää selvästi (≥ 40 %)
  const sum = (a) => a.reduce((n, r) => n + r[5], 0);
  const why = [];
  const step = (label, before, after) => { const b = sum(before), a = sum(after); if (label && b > 0 && a < b * 0.6) why.push([label, a / b]); };
  const fu = { "Bensiini": "01", "Diesel": "02", "Sähkö": "04" }[c.fuel];
  const el = ((c.spec || []).find((x) => x[0] === "Sähköistys") || [])[1] || "";
  const hy = /hybrid/i.test(el);
  const r0f = rows;
  if (fu) rows = rows.filter((r) => r[3] === fu);
  // hybridi (myös mild ja ladattava) on eri versio kuin pelkkä polttomoottori
  if (fu !== "04") rows = rows.filter((r) => (r[4] > 0) === hy);
  step(hy ? "hybridi" : fu === "04" ? "sähkö" : String(c.fuel || "").toLowerCase(), r0f, rows);
  const bc = BODY_CODES[c.body];
  const r0b = rows;
  if (bc) rows = rows.filter((r) => !r[2] || bc.includes(r[2]));
  { const b = String(c.body || ""); const m = b.match(/\(([^)]+)\)/); step(m ? m[1] : b.split(" ")[0].toLowerCase(), r0b, rows); }
  // sama korimalli (sukupolvi): käyttöönottovuosi korimallin vuosimallien sisällä (±1 v. vuosimallin ja käyttöönoton eron vuoksi;
  // rajavuosien autot erotellaan moottoritehon perusteella). Tuntemattomalla mallilla ei vuosirajausta.
  const g = genOf(c);
  if (g) rows = rows.filter((r) => r[0] && r[0] >= g[0] - 1 && r[0] <= g[1] + 1);
  const kw = c.autovero && c.autovero.kw;
  const r0k = rows;
  if (kw && fu !== "04") {
    const ks = rows.filter((r) => r[1] > 0);
    if (ks.length) {
      // lähin moottoriversio rekisterissä (US- ja EU-tehoilmoitus eroavat hieman), sen ±3 %
      const near = ks.reduce((b, r) => (Math.abs(r[1] - kw) < Math.abs(b - kw) ? r[1] : b), ks[0][1]);
      rows = Math.abs(near - kw) > kw * 0.12 ? [] : ks.filter((r) => Math.abs(r[1] - near) <= Math.max(3, near * 0.03));
    }
    const cc = c.autovero.cc;
    step(cc ? (cc / 1000).toFixed(1).replace(".", ",") + " l / " + kw + " kW" : kw + " kW", r0k, rows);
  }
  // korimalli näytetään aina; muista enintään kaksi voimakkainta rajausta, alkuperäisessä järjestyksessä
  const keep = why.slice().sort((a, b) => a[1] - b[1]).slice(0, g ? 2 : 3).map((x) => x[0]);
  c.fleetWhy = (ver ? [ver] : []).concat(why.map((x) => x[0]).filter((x) => keep.includes(x)));
  return sum(rows);
}
const AN = JSON.parse(fs.readFileSync(path.join(ROOT, "data/analog.json"), "utf8"));
const C2 = JSON.parse(fs.readFileSync(path.join(ROOT, "data/co2_table.json"), "utf8"));

const up = (s) => String(s || "").trim().toUpperCase().replace(/\s+/g, " ");
const r0 = (n) => Math.round(n);
const r10 = (n) => Math.round(n / 10) * 10;
const r100 = (n) => Math.round(n / 100) * 100;

async function usdEur() {
  try {
    const t = await (await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { signal: AbortSignal.timeout(20000) })).text();
    const m = t.match(/currency='USD' rate='([\d.]+)'/);
    const d = t.match(/time='(\d{4}-\d{2}-\d{2})'/);
    const cad = t.match(/currency='CAD' rate='([\d.]+)'/);
    if (m) return { rate: +m[1], ...(cad ? { cad: +cad[1] } : {}), date: d ? d[1] : today.toISOString().slice(0, 10), src: "EKP" };
  } catch (e) {}
  return { rate: S.usdEurFallback, date: "oletus", src: "asetukset" };
}

let LIMIT = S.hakuKoko || 20;
// auto.dev: ilmaistaso 1 000 hakua/kk ja ajoja ~10/kk -> enintään ~95 hakua ajoa kohden, ettei kiintiö lopu kesken kuun
const AD_MAX = S.autodevMaxPerRun || 95;
let adCalls = 0;
const FAILED = new Set();
async function search(q, state) {
  const out = []; out.complete = false;
  for (let page = 1; page <= (q.pages || 1); page++) {
    const p = new URLSearchParams({ "vehicle.make": q.make, "vehicle.model": q.model, "vehicle.year": q.year, page: String(page), limit: String(LIMIT) });
    if (state) p.set("retailListing.state", state);
    if (q.price) p.set("retailListing.price", q.price);
    p.set("retailListing.miles", "0-" + S.maxMailit); // 0 sallittu (uudet / esittelyautot, Patrik 14.12.2026)
    if (adCalls >= AD_MAX) { FAILED.add(q.make + "|" + q.model); console.error("auto.dev: ajon hakuraja", AD_MAX, "täynnä"); break; }
    adCalls++;
    const url = "https://api.auto.dev/listings?" + p.toString();
    const res = await fetch(url, { headers: { Authorization: "Bearer " + KEY }, signal: AbortSignal.timeout(60000) });
    if (!res.ok) {
      FAILED.add(q.make + "|" + q.model);
      const body = (await res.text()).slice(0, 300);
      console.error("HTTP", res.status, url, body);
      if (LIMIT > 20 && res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) { LIMIT = 20; page--; continue; }
      break;
    }
    const j = await res.json();
    const d = Array.isArray(j.data) ? j.data : [];
    out.push(...d);
    if (d.length < LIMIT) { out.complete = true; break; }
  }
  return out;
}

// MarketCheck: toinen autolähde (ilmaistaso 500 hakua/kk, haku postinumeron ympäriltä enintään 100 mailia).
// Muunnetaan ilmoitukset samaan muotoon kuin auto.devin, jolloin laskenta on sama. Kuukausikäyttö kirjataan data/mc_usage.json.
const MCKEY = process.env.MARKETCHECK_KEY || "";
const MC_MONTH_MAX = S.marketcheckMaxPerMonth || 450;
const mcUsagePath = path.join(ROOT, "data/mc_usage.json");
let mcUsage = { month: today.toISOString().slice(0, 7), calls: 0 };
try { const u = JSON.parse(fs.readFileSync(mcUsagePath, "utf8")); if (u.month === mcUsage.month) mcUsage = u; else if (u.caHaku) mcUsage.caHaku = u.caHaku; } catch (e) {}
// Mittaritarkistus (Patrik 23.12.2026): osa MarketCheckin kuukausirajasta varataan VIN-historiahauille, joten hakujen katto on raja − käyttämätön varaus.
const KMT = { ...KM_OLETUS, ...(S.kmTarkistus || {}) };
if (process.env.KEVYT_AJO === "1") KMT.webKutsujaAjo = 0; // kevyt päiväajo: Braven kuukausiraja säästetään yöajolle
// Kanada (Patrik 27.12.2026): oma osuus samasta kuukausirajasta (settings.json → kanada.marketcheck.kutsujaKk), USA:n haut eivät syö sitä.
const MCCA = S.kanada && S.kanada.kaytossa !== false && S.kanada.marketcheck && S.kanada.marketcheck.kaytossa !== false ? S.kanada.marketcheck : null;
const mcHakuKatto = () => MC_MONTH_MAX - (KMT.kaytossa ? Math.max(0, KMT.mcKutsujaKk - (mcUsage.km || 0)) : 0) - (MCCA ? Math.max(0, MCCA.kutsujaKk - (mcUsage.ca || 0)) : 0);
const kmTilaPath = path.join(ROOT, "data/km_tarkistus.json");
let KM_TILA = { v: {} };
try { KM_TILA = { v: {}, ...JSON.parse(fs.readFileSync(kmTilaPath, "utf8")) }; } catch (e) {}
// MarketCheckin polttoaine auto.devin muotoon (hybridin "Electric / Premium Unleaded" ei saa näyttää täyssähköltä)
function mcFuel(b) {
  const pt = String(b.powertrain_type || "").toUpperCase(), f = String(b.fuel_type || "");
  if (pt === "BEV") return "Electric";
  if (pt === "PHEV") return "Plug-In Hybrid";
  if (/HEV/.test(pt)) return "Hybrid";
  if (/electric/i.test(f) && /unleaded|gas|petrol/i.test(f)) return "Hybrid";
  if (/^electric$/i.test(f.trim())) return "Electric";
  if (/diesel/i.test(f)) return "Diesel";
  return "Gasoline";
}
// MarketCheckin ilmoitus samaan muotoon kuin auto.devin rivi (USA ja Kanada)
function mcRivi(x, q, mz) {
  const b = x.build || {}, ph = (x.media && x.media.photo_links) || [];
  // Lisätiedot samasta hakuvastauksesta (ei kuluta kiintiötä): mitat, säiliö, voimalinja, uushinta, Carfax-merkinnät, myyntiaika
  const nb = (z) => (z === true || z === false ? z : undefined);
  const mx = { msrp: x.msrp > 0 ? x.msrp : null, dom: x.dom_active ?? x.dom ?? null, c1: nb(x.carfax_1_owner), ct: nb(x.carfax_clean_title),
    pt: b.powertrain_type || "", len: b.overall_length || "", wid: b.overall_width || "", hgt: b.overall_height || "", tank: b.tank_size || "",
    seats: b.std_seating || "", doors: b.doors || "", made: b.made_in || "", steer: b.steering_type || "", ver: b.version || "" };
  const mcL = [...lista(x.extra && x.extra.options), ...lista(x.extra && x.extra.features)], mcS = x.seller_comments || x.description || (x.extra && x.extra.seller_comments) || "";
  return { vin: x.vin, src: "mc", mcId: x.id, mz, mx, createdAt: x.first_seen_at_date || x.scraped_at_date || null,
    ...(x.heading ? { otsikko: x.heading } : {}), ...(mcS ? { kuvaus: siivoaKuvaus(mcS) } : {}), ...(mcL.length ? { varusteet: luokitteleVarusteet(mcL, "") } : {}),
    vehicle: { vin: x.vin, year: b.year, make: b.make || q.make, model: b.model || q.model, trim: b.trim || "", engine: b.engine || "", fuel: mcFuel(b),
      drivetrain: b.drivetrain || "", transmission: b.transmission || "", exteriorColor: x.exterior_color || "", interiorColor: x.interior_color || "" },
    retailListing: { price: x.price, miles: x.miles ?? x.mileage ?? x.odometer ?? null, city: x.dealer.city || "", state: x.dealer.state || "", primaryImage: ph[0] || "", photoCount: ph.length, photoList: ph } };
}
async function searchMCZip(q, ZIP) {
  if (!MCKEY) return { rows: [], ok: false };
  if (mcUsage.calls >= mcHakuKatto()) { console.error("MarketCheck: kuukauden raja", mcHakuKatto(), "täynnä"); return { rows: [], ok: false }; }
  const all = []; let ok = true, complete = false; // complete = lähde palautti kaikki osumat (viimeinen sivu vajaa)
  for (let pg = 0; pg < Math.min(q.pages || 1, S.marketcheckSivuja || 2); pg++) {
  const p = new URLSearchParams({ api_key: MCKEY, make: q.make, model: q.model, zip: ZIP, radius: String(S.marketcheckRadius || 100), car_type: "used", rows: "50", start: String(pg * 50) });
  if (q.year) { const [a, b] = String(q.year).split("-").map(Number); const ys = []; for (let y = a; y <= (b || a); y++) ys.push(y); p.set("year", ys.join(",")); }
  if (q.price) p.set("price_range", q.price);
  p.set("miles_range", "0-" + S.maxMailit); // 0 sallittu (uudet / esittelyautot, Patrik 14.12.2026)
  try {
    // ilmaistaso: enintään 5 hakua sekunnissa -> tauko jokaisen haun väliin ja yksi uusintayritys, jos raja tulee vastaan
    let res;
    for (let k = 0; k < 3; k++) {
      await new Promise((r) => setTimeout(r, k ? 2500 : 400));
      mcUsage.calls++;
      res = await fetch("https://api.marketcheck.com/v2/search/car/active?" + p.toString(), { signal: AbortSignal.timeout(60000) });
      if (res.status !== 429) break;
    }
    if (!res.ok) { console.error("MarketCheck HTTP", res.status, q.make, q.model, (await res.text()).slice(0, 200).replace(MCKEY, "***")); ok = false; break; }
    const j = await res.json();
    const sts = (S.osavaltiot && S.osavaltiot.length) ? [...new Set([...S.osavaltiot, ...(S.marketcheckOsavaltiot || [])])] : null;
    const got = (j.listings || []);
    all.push(...got.filter((x) => x.vin && x.price > 0 && x.dealer && (!sts || sts.includes(x.dealer.state))).map((x) => mcRivi(x, q, ZIP)));
    if (got.length < 50) { complete = true; break; }
  } catch (e) { console.error("MarketCheck", e.message); ok = false; break; }
  }
  return { rows: all, ok, complete };
}
// Kanada MarketCheckistä (Patrik 27.12.2026): yksi kutsu = yksi malli + alue, 50 halvinta ensin. Hinta on Kanadan dollareita ja lukema maileja
// (tarkistettu 1.1.2027 kolmesta myyjän omasta ilmoituksesta: 87 349 km = 54 276, 111 548 km = 69 312, 32 450 km = 20 163).
// Palauttaa raja = CAD-hinta, jota halvemmat ilmoitukset haku palautti varmasti kaikki (puuttuva = myyty tai poistettu).
async function searchMCKanada(h) {
  const q = h.haku, p = new URLSearchParams({ api_key: MCKEY, country: "ca", state: h.alue, make: q.make, model: q.model, car_type: "used", rows: "50", start: "0", sort_by: "price", sort_order: "asc",
    price_range: q.price, miles_range: "0-" + S.maxMailit });
  if (q.year) { const [a, b] = String(q.year).split("-").map(Number); p.set("year", Array.from({ length: b - a + 1 }, (_, i) => a + i).join(",")); }
  try {
    await new Promise((r) => setTimeout(r, 400));
    mcUsage.calls++; mcUsage.ca = (mcUsage.ca || 0) + 1;
    const res = await fetch("https://api.marketcheck.com/v2/search/car/active?" + p.toString(), { signal: AbortSignal.timeout(60000) });
    if (!res.ok) { console.error("MarketCheck Kanada HTTP", res.status, h.id, (await res.text()).slice(0, 200).replace(MCKEY, "***")); return { rows: [], ok: false }; }
    const j = await res.json(), got = j.listings || [];
    return { ok: true, n: got.length, kaikki: j.num_found, raja: mcHaettuRaja(got), rows: got.filter((x) => x.vin && x.price > 0 && x.dealer).map((x) => mcKanadaan(mcRivi(x, q, h.id), x, S.kanada, fx.rate / fxCad.rate)).filter(Boolean) };
  } catch (e) { console.error("MarketCheck Kanada", h.id, e.message); return { rows: [], ok: false }; }
}
// Polttoaine: auto.dev -> Veron käyttövoima ja Traficomin tyyppikoodi
function fuelOf(v) {
  const f = up(v.fuel) + " " + up(v.model) + " " + up(v.trim) + " " + up(v.engine);
  if (/ELECTRIC|\bEV\b|BEV/.test(f) && !/HYBRID|PLUG/.test(f)) return { fu: "Sähkö", t: "E", ev: true, fi: "Sähkö" };
  if (/PLUG|PHEV|PRIME|4XE|ENERGI|RECHARGE/.test(f)) return { fu: "Bensiini ja sähkö", t: "PB", phev: true, fi: "Lataushybridi" };
  if (/HYBRID|\d{3}H\b/.test(f)) return { fu: "Bensiini ja sähkö", t: "HB", fi: "Hybridi" };
  if (/DIESEL/.test(f)) return { fu: "Diesel", t: "D", fi: "Diesel" };
  return { fu: "Bensiini", t: "B", fi: "Bensiini" };
}
function ccOf(v) { const m = String(v.engine || "").match(/(\d\.\d)\s*L/i); return m ? Math.round(+m[1] * 1000) : 0; }
// Veron mallinimi: poistetaan USA:n lisämääreet
function veroModels(model) {
  const m = up(model), list = [m];
  const s = m.replace(/\s+(HYBRID|PLUG-IN HYBRID|PLUG-IN|PRIME|AWD|4XE)$/g, "").trim();
  if (s !== m) list.push(s);
  const g = s.replace(/^GR\s+/, ""); if (g !== s) list.push(g);
  return list;
}
// Teho (kW) Traficomin rekisteristä: sama merkki, malli, käyttövoima, iskutilavuus ja vuosimalli
const NZ = (x) => String(x).replace(/[\s-]/g, "");
function nameHit(name, models) { return models.some((m) => name === m || name.indexOf(m + " ") === 0 || NZ(name) === NZ(m)); }
function evKw(mk, models, v) {
  const c = {};
  for (const k of Object.keys(AN.d)) { const p = k.split("|"); if (p[0] !== mk || !nameHit(p[1], models)) continue;
    for (const w of Object.keys(AN.d[k].kw || {})) if (AN.d[k].kw[w][0] >= 3 && +w > 40) c[w] = (c[w] || 0) + AN.d[k].kw[w][0]; }
  const ks = Object.keys(c).map(Number).sort((a, b) => a - b); if (!ks.length) return 0;
  const t = (up(v.trim) + " " + up(v.drivetrain) + " " + up(v.model));
  if (/AWD|4WD|DUAL|PERFORMANCE|GT\b|PLAID/.test(t)) return ks[ks.length - 1];
  if (/STANDARD|\bSR\b|LIGHT\b(?!.*LONG)/.test(t)) return ks[0];
  return ks[Math.floor((ks.length - 1) / 2)];
}
// Teho versionimestä, kun VIN puuttuu (Facebook): esim. trim "M60i" -> Veron päätösten malli "X5 M60I XDRIVE" -> 390 kW
function trimKw(mk, models, trim) {
  const tw = String(trim || "").toUpperCase().split(/[\s\/-]+/).filter((w) => w.length >= 3 && /\d/.test(w) && /[A-Z]/.test(w) && !/^(4MATIC|4MOTION|4WD|2WD|4X4|4X2|AWD)$/.test(w));
  if (!tw.length) return 0;
  const cnt = {};
  for (const k of Object.keys(AN.d)) {
    const p = k.split("|"); if (p[0] !== mk || !models.some((m) => p[1].startsWith(up(m) + " "))) continue;
    if (!p[1].split(/[\s\/-]+/).some((w) => tw.includes(w))) continue;
    for (const [kw, r] of Object.entries(AN.d[k].kw || {})) cnt[kw] = (cnt[kw] || 0) + r[0];
  }
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return top ? +top[0] : 0;
}
// Veron päätösten ikäväli (v) annetulla teholla (±10 kW) mallin vertailuaineistossa, tai null jos ei tietoa
function anAges(mk, names, w) {
  let lo = Infinity, hi = -Infinity;
  for (const k of Object.keys(AN.d)) {
    const p = k.split("|"); if (p[0] !== mk || !nameHit(p[1], names)) continue;
    for (const [kw, r] of Object.entries(AN.d[k].kw || {})) if (Math.abs(+kw - w) <= 10) { lo = Math.min(lo, r[4]); hi = Math.max(hi, r[5]); }
  }
  return lo <= hi ? [lo, hi] : null;
}
function kwGuess(mk, models, t, cc, fu, year) {
  const cnt = {}, any = {};
  for (const b of ["w", "n"]) for (const k of Object.keys(C2[b])) {
    const p = k.split("|");
    if (p[0] !== mk || !nameHit(p[1], models)) continue;
    if (t && p[2] !== t && !(t === "B" && p[2] === "HB")) continue;
    if (cc && +p[4] && Math.abs(+p[4] - cc) > cc * 0.025) continue;
    if (!(+p[3] > 0)) continue;
    const v = C2[b][k], n = (v[3] || 1) * (b === "w" && year >= 2019 ? 2 : 1);
    any[p[3]] = (any[p[3]] || 0) + n;
    if (year >= v[4] && year <= v[5] + 1) cnt[p[3]] = (cnt[p[3]] || 0) + n;
  }
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0];
  // sp = suurin poikkeama (kW) valitusta tehosta muihin yleisiin versioihin (vähintään 5 % osuus); kertoo arvion tarkkuuden
  const spr = (o, k) => { const tot = Object.values(o).reduce((x, y) => x + y, 0); let m = 0; for (const [w, n] of Object.entries(o)) if (n / tot >= 0.05) m = Math.max(m, Math.abs(+w - k)); return m; };
  const pick = (o, src) => { const k = +top(o)[0]; return { kw: k, src, sp: spr(o, k) }; };
  if (Object.keys(cnt).length) return pick(cnt, "traficom");
  // Verohallinnon päätökset samalta vuosimallilta (±1 v), rajattuna iskutilavuuden mukaisiin tehoihin
  const cand = Object.keys(any).map(Number), yr = {};
  for (const k of Object.keys(AN.d)) {
    const p = k.split("|"); if (p[0] !== mk || !nameHit(p[1], models)) continue;
    for (const b of Object.keys(AN.d[k].x || {})) for (const x of AN.d[k].x[b]) {
      const ry = +x[1].slice(0, 4);
      if (ry < year - 1 || ry > year + 1 || !(x[0] > 20)) continue;
      if (cand.length && !cand.some((c) => Math.abs(c - x[0]) <= Math.max(8, c * 0.04))) continue;
      yr[x[0]] = (yr[x[0]] || 0) + 1;
    }
  }
  if (Object.keys(yr).length) return pick(yr, "vero-vuosimalli");
  if (cand.length) {
    const yr2 = {};
    for (const k of Object.keys(AN.d)) {
      const p = k.split("|"); if (p[0] !== mk || !nameHit(p[1], models)) continue;
      for (const b of Object.keys(AN.d[k].x || {})) for (const x of AN.d[k].x[b]) { const ry = +x[1].slice(0, 4); if (ry >= year - 1 && ry <= year + 1 && x[0] > 20) yr2[x[0]] = (yr2[x[0]] || 0) + 1; }
    }
    if (Object.keys(yr2).length) return pick(yr2, "vero-vuosimalli-kaikki");
  }
  if (Object.keys(any).length) return pick(any, "traficom-muu-vuosi");
  // Varalla: Veron päätösryhmät (merkki|malli|kW/10) ja harvinaisten mallien aineisto
  let bk = -1, bn = 0;
  for (const src of [CORE.wf, CORE.w, CORE.w3, CORE.g]) for (const k of Object.keys(src || {})) {
    const p = k.split("|");
    if (p[0] !== mk || p.length < 3 || !nameHit(p[1], models)) continue;
    if (src === CORE.wf && fu && p[3] !== fu) continue;
    if (src[k][0] > bn) { bn = src[k][0]; bk = +p[2]; }
  }
  if (bk >= 0) return { kw: bk * 10 + 5, src: "vero-ryhma", sp: 5 };
  for (const k of Object.keys(AN.d)) {
    const p = k.split("|"); if (p[0] !== mk || !nameHit(p[1], models)) continue;
    let bw = 0, bc = 0; for (const w of Object.keys(AN.d[k].kw || {})) if (AN.d[k].kw[w][0] > bc) { bc = AN.d[k].kw[w][0]; bw = +w; }
    if (bw) return { kw: bw, src: "vero-harvinainen" };
  }
  return { kw: 0, src: "" };
}

// EPA-haku: sama merkki, malli, vuosimalli, iskutilavuus, hybridi/ei, veto ja vaihteisto
let EPAPHEV = { rivit: [] }; // varataulukko lataushybrideille, joita EPA-aineistossa ei ole (vain CARB-huomautus); virhe ei saa kaataa yöajoa
try { EPAPHEV = loadEpaPhev(ROOT); } catch (e) { console.warn("config/epa-phev.json ei lataudu, CARB-varataulukko pois käytöstä:", e.message); }
const EPA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/epa_co2.json"), "utf8")).d;
function epaMatch(mk, v, F, cc, year) {
  const D = EPA[mk]; if (!D) return null;
  const md = up(v.model), words = new Set((md + " " + up(v.trim) + " " + up(v.drivetrain)).split(/[\s\/-]+/));
  const bases = Object.keys(D).filter((b) => md === b || md.indexOf(b + " ") === 0 || b.indexOf(md + " ") === 0 || md.replace(/[\s-]/g, "") === b.replace(/[\s-]/g, ""));
  if (!bases.length) return null;
  // Tarkin nimi voittaa: "RANGE ROVER VELAR" ei saa sekoittua "RANGE ROVER" -malliin
  const exact = bases.filter((b) => b === md || NZ(b) === NZ(md));
  if (exact.length) bases.splice(0, bases.length, ...exact);
  else { const pre = bases.filter((b) => md.indexOf(b + " ") === 0); if (pre.length) { const ml = Math.max(...pre.map((b) => b.length)); bases.splice(0, bases.length, ...pre.filter((b) => b.length === ml)); } }
  const awd = /AWD|4WD|4X4/i.test(v.drivetrain || "") || /AWD|4WD|4X4/.test(md + " " + up(v.trim));
  const man = /MANUAL/i.test(v.transmission || "");
  let R = [];
  for (const b of bases) for (const r of D[b]) {
    if (r[0] !== year) continue;
    if (cc && Math.abs(r[1] * 1000 - cc) > 150) continue;
    const nm = up(r[3]), hy = /HYBRID|\d{3}H\b|PLUG/.test(nm);
    if (!!(F.t === "HB" || F.t === "PB") !== hy && !(F.t === "B" && hy && /HYBRID/.test(md))) continue;
    if (/PLUG|PRIME/.test(nm) !== !!F.phev) continue;
    if ((v.drivetrain || awd) && (r[5] === "4WD") !== awd && (r[5] === "4WD" || r[5] === "FWD" || r[5] === "RWD")) continue; // vetotapa tuntematon (Facebook) -> ei rajata
    if (/^M/.test(r[4]) !== man) continue;
    const extra = nm.split(/[\s\/-]+/).filter((w) => w && !words.has(w) && !["AWD","FWD","RWD","4WD","2WD","XDRIVE"].includes(w) && !md.includes(w));
    const nmW = new Set(nm.split(/[\s\/-]+/)), miss = md.split(/\s+/).filter((w) => w.length > 1 && !nmW.has(w)).length;
    R.push({ v: r[2], ex: extra.length, miss, nm: r[3], mpg: [r[8] || 0, r[9] || 0, r[10] || 0] });
  }
  if (!R.length) return null;
  // Ensin versiot, joiden nimessä on mallin kaikki sanat (Velar ei saa saada tavallisen Range Roverin arvoa), sitten vähiten ylimääräisiä sanoja
  const minMiss = Math.min(...R.map((r) => r.miss));
  R = R.filter((r) => r.miss === minMiss);
  const minEx = Math.min(...R.map((r) => r.ex));
  R = R.filter((r) => r.ex === minEx);
  const vs = R.map((r) => r.v).sort((a, b) => a - b);
  const mean = Math.round(vs.reduce((a, b) => a + b, 0) / vs.length);
  // Kulutus l/100 km (EPA:n tarra-arvot: kaupunki, maantie, yhdistetty), vaihteluväli versioiden välillä
  const L100 = (mpg) => mpg > 0 ? +(235.215 / mpg).toFixed(1) : null;
  const cons = [0, 1, 2].map((i) => { const x = R.map((r) => L100(r.mpg[i])).filter((y) => y); return x.length ? [Math.min(...x), Math.max(...x)] : null; });
  return { cons, v: mean, lo: vs[0], hi: vs[vs.length - 1], n: vs.length, src: "EPA " + year + ": " + [...new Set(R.map((r) => r.nm))].join(", ") + (vs.length > 1 ? " (" + vs.length + " versiota, " + vs[0] + " – " + vs[vs.length - 1] + " g/km)" : "") };
}

// Sähköautojen virallinen kulutus ja toimintamatka (EPA)
const EPAEV = JSON.parse(fs.readFileSync(path.join(ROOT, "data/epa_ev.json"), "utf8")).d;
function evCons(mk, v, year) {
  const D = EPAEV[mk]; if (!D) return null;
  const NZ2 = (x) => String(x || "").toUpperCase().replace(/[\s\-\(\)]/g, "");
  const md = NZ2(v.model), words = (up(v.trim) + " " + up(v.drivetrain)).split(/[\s\/,]+/).filter((w) => w.length > 2);
  const awd = /AWD|4WD|DUAL|ALL/.test(up(v.drivetrain) + " " + up(v.trim));
  let R = [];
  for (const k of Object.keys(D)) {
    if (NZ2(k).indexOf(md) !== 0) continue;
    for (const r of D[k]) {
      if (r[0] !== year) continue;
      if (/All-Wheel|4-Wheel/.test(r[1]) !== awd) continue;
      R.push({ k, r, sc: words.filter((w) => k.indexOf(w) >= 0).length });
    }
  }
  if (!R.length) return null;
  const best = Math.max(...R.map((x) => x.sc)); R = R.filter((x) => x.sc === best);
  const span = (i) => { const x = R.map((o) => o.r[i]).filter((y) => y > 0); return x.length ? [Math.min(...x), Math.max(...x)] : null; };
  return { city: span(2), hwy: span(3), comb: span(4), range: span(5) };
}

// Ilmoituksen oma mittarilukema mailieina (null = puuttuu) ja siivottu kuvaus
function rawMiles(L, vin) {
  const v = L.vehicle || {}, rl = L.retailListing || {};
  let miles = null;
  for (const x of [rl.miles, rl.mileage, rl.odometer, rl.vehicleMileage, rl.VehicleMileage, v.mileage, v.odometer, v.miles, v.VehicleMileage, L.miles, L.mileage, L.odometer]) { const m = milesFromValue(x); if (m !== null) { miles = m; break; } }
  if (miles === 0 && ((L.src === "ebay" && !rl.milesOk))) miles = null;
  let kmTeksti = !!(L.kmTeksti || rl.milesText);
  // Myyjän kuvaus (siivottu, emojiton, enintään 1 500 merkkiä): oma kenttä, MarketCheckin tallennetut kommentit tai Facebookin teksti
  const kuvaus = siivoaKuvaus(L.kuvaus || (EX0[vin] && EX0[vin].s) || rl.description || rl.comments || L.description || (L.fbx && L.fbx.d) || "");
  if (miles === null && !rl.kmRaaka) { const m = lueMailit(L.otsikko) ?? lueMailit(kuvaus); if (m !== null) { miles = m; kmTeksti = true; } }
  return { miles, kmTeksti, kuvaus };
}
function calc(L, fx) {
  const v = poistaEmojitKaikki(L.vehicle || {}), rl = L.retailListing || {}; // emojit pois kaikista teksteistä (Patrik 15.12.2026)
  const vin = v.vin || L.vin;
  // Kanada: ostohinta on Kanadan dollareita. Eurot lasketaan suoraan CAD-kurssista (EKP + Tullin kuukausikurssi), ei eBayn USD-muunnoksesta.
  // priceUsd = sama summa USD:na (rajat, karanteeni ja lajittelu käyttävät sitä). Ilman CAD-kurssia käytetään eBayn muunnosta.
  const priceCad = +rl.priceCad > 0 && fxCad ? +rl.priceCad : 0;
  const priceUsd = priceCad ? Math.round(priceCad / fxCad.rate * fx.rate) : +rl.price || 0;
  // Mittarilukema: puuttuva (null/undefined/tyhjä) pysyy nullina, vahvistettu 0 pysyy nollana (Patrik 14.12.2026). eBayn vanhat välimuistirivit (0 = puuttuva, ei milesOk-lippua) tulkitaan tuntemattomiksi.
  // Kaikki kentät (miles, mileage, odometer, VehicleMileage) -> mailit; sen jälkeen otsikko ja myyjän kuvaus (takuutekstit suodatetaan pois, tekstistä ei koskaan 0).
  let { miles, kmTeksti, kuvaus } = rawMiles(L, vin);
  const year = +v.year;
  // Mittaritarkistus: suurempi ulkoinen lukema korvaa ilmoitetun; vahvistamaton lukema lasketaan kuten puuttuva (ei arvausta).
  const kmt = kmRatkaisu({ miles, src: L.src, year, priceUsd, lukemat: (KM_TILA.v[vin] || {}).h, tekstiM: tekstiLukema(kuvaus, L.otsikko || v.trim), today, cfg: KMT });
  if (kmt && kmt.t === "p") { miles = kmt.um; kmTeksti = false; }
  if (kmt && kmt.t === "v") { miles = null; kmTeksti = false; }
  if (L.origin_country === "CA" ? !provinssiOk(rl.state, S.kanada) : S.osavaltiot && S.osavaltiot.length && ![...S.osavaltiot, ...(S.marketcheckOsavaltiot || []), ...(L.src === "ebay" ? (S.ebay && S.ebay.osavaltiot) || [] : [])].includes(String(rl.state || "").toUpperCase())) return null;
  if (!vin || !priceUsd || !year || year < (L.src === "fb" ? S.fbMinVuosi || S.minVuosi : S.minVuosi)) { DBG && console.error("perustiedot puuttuu", vin); return null; }
  const vd = VC[vin] || {};
  const mk = up(v.make), F = fuelOf(v), cc = ccOf(v), sarja = sarjaMallit(v.model, vd.Model, v.trim), models = [...sarja, ...veroModels(v.model)], vmalli = sarja[0] || String(v.model); // vmalli: Veron ja Nettiauton nimi (3-Series -> 320)
  const reg = (year - 1) + "-10-01"; // USA:n mallivuosi alkaa tyypillisesti edellisenä syksynä
  // Puuttuva mittarilukema (Patrik 14.12.2026): 0 / tyhjä käytetyssä autossa (vuosimalli ennen kuluvaa vuotta) EI tarkoita 0 km ajettua.
  // Ikä-/km-laskentaan käytetään saman ikäisen auton tyypillistä ajoa (settings.json kilometrikorjaus.kmVuosi × ikä), sivulla näkyy "–".
  const ML = mittarilukema({ miles, year, reg, today, kmVuosi: (S.kilometrikorjaus && S.kilometrikorjaus.kmVuosi) || 18000 });
  const kmPuuttuu = ML.puuttuu, km = ML.kmLaskenta;
  const W = reg >= "2018-09-01"; // WLTP-taulukko vain 1.9.2018 alkaen rekisteröidyille
  const evk = F.ev ? evKw(mk, models, v) : 0;
  const vinKw = vd.EngineKW ? Math.round(+vd.EngineKW) : vd.EngineHP ? Math.round(+vd.EngineHP * 0.7457) : 0;
  const tk = vinKw > 20 || evk || /^[A-HJ-NPR-Z0-9]{17}$/i.test(vin) ? 0 : trimKw(mk, models, v.trim); // vain ilman oikeaa VIN:iä (Facebook)
  const KG = vinKw > 20 ? { kw: vinKw, src: "vin", sp: 0 } : evk ? { kw: evk, src: "ev-versio" } : tk ? { kw: tk, src: "versio", sp: 0 } : kwGuess(mk, models, F.t, F.ev ? 0 : cc, F.fu, year), kw = KG.kw;
  const warn = [];
  const VF = vehicleFacts(vd, { make: v.make, model: v.model, trim: v.trim, ver: L.mx && L.mx.ver, seats: L.mx && L.mx.seats, title: v.trim, body: L.mx && L.mx.body });

  // 1) CO2 ja veroprosentti
  let epaV = null, cons = null, co2 = null, co2lo = null, co2hi = null, co2src = "", p = 0, pSrc = "", pA = [0, 0], TC = null;
  if (F.ev) {
    // Täyssähköauto: ei autoveroa, jos otettu käyttöön 1.10.2021 tai myöhemmin. Sitä ennen 0 g/km -auton vero oli 2,7 %.
    const r0 = M.rate(reg, 0, W, false);
    p = r0 && r0.p != null ? r0.p : 0; pSrc = p === 0 ? "täyssähköauto, ei autoveroa (käyttöönotto 1.10.2021 jälkeen)" : r0.src; co2 = 0;
    if (p > 0) warn.push("Auto on todennäköisesti otettu käyttöön ennen 1.10.2021, jolloin täyssähköautonkin autovero on " + String(p).replace(".", ",") + " %. Jos käyttöönotto on 1.10.2021 tai myöhemmin, autoveroa ei makseta.");
  }
  else {
    // EPA:n arvo vain kulutustiedoksi (l/100 km), EI veroprosenttiin (Verohallinnon ohje, Patrik 9.12.2026)
    const e = epaMatch(mk, v, F, cc, year);
    if (e) { cons = e.cons; epaV = e.v; }
    else { try { const fb = epaPhevCo2(EPAPHEV, { make: v.make, model: v.model, trim: v.trim, year, ptype: F.t }); if (fb) epaV = fb; } catch (_) { /* varataulukko ei saa kaataa laskentaa */ }
      if (epaV == null) { const x = EPL.get(v.make, v.model, year); if (x && x.co2gkm > 0) epaV = x.co2gkm; } } // fueleconomy.gov live: vain CARB-huomautukseen, ei veroprosenttiin; ei allowDefault eikä kulutus
    // CO2 ja veroprosentti: EU-CO2 vain EY-tyyppihyväksytylle (EU/ETA-lähtömaa), muuten kokonaismassan ja käyttövoiman taulukko (scripts/verotusarvo.mjs)
    const cs = CSP.get(v.make, v.model, year, v.trim);
    TC = taxCo2({ X, M, make: mk, models, kw, reg, ptype: F.t, cc, VF, year, body: vd.BodyClass, origin: L.origin_country || (/^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(String(rl.state || "").toUpperCase()) ? "CA" : "US"), table: MASS, allowDefault: !!e, cs, csTol: CSP.cfg.vpicToleranssiKg ?? 100,
      sub: [vd.Series, vd.Trim].filter((x) => x && x.length > 1 && !/^(base|standard)$/i.test(x)), drive: vd.DriveType || v.drivetrain || "", etw: (() => { try { return etwLookup(ETW, mk, [String(v.model), ...models], year); } catch (_) { return null; } })(),
      epaKl: (() => { try { const x = EPL.get(v.make, v.model, year), kl = x && epaKokoluokka(x.vclass); return kl ? { ...kl, vclass: x.vclass } : null; } catch (_) { return null; } })() });
    if (!TC && reg < "2008-01-01" && !(VF && VF.gvwr_kg_lo > 3500 && !VF.pickup)) {
      // Ennen 2008 käyttöön otettu (vuosimalliraja poistettu 11.12.2026): CO2-taulukkoa ei ole, vero lasketaan moottorin vanhalla
      // vertailuverosäännöllä (calc-vero.js oldRate, sama kuin laskurissa ja regressiotestissä: p = M.estimate().p)
      const e0 = models.map((md) => M.estimate({ reg, co2: 0, wltp: false, ev: false, make: mk, model: md, kw, km, fu: F.fu, my: year, cc: cc || Math.round((+vd.DisplacementL || 0) * 1000) })).find((x) => x && x.p != null && x.p > 0);
      if (e0) { p = e0.p; pSrc = e0.pSource || "vertailuvero (ennen 2008)"; pA = [p, p]; co2src = "ennen 2008 käyttöön otettu: vertailuvero"; warn.push(...(e0.warnings || []).slice(0, 2)); }
      else { DBG && console.error("ei prosenttia (ennen 2008)", vin, mk, v.model); return null; }
    }
    else if (!TC) { DBG && console.error("ei prosenttia", vin, mk, v.model); return null; }
    else {
    co2 = TC.co2; co2lo = TC.co2lo; co2hi = TC.co2hi; co2src = TC.src; p = TC.p; pSrc = TC.pSrc; pA = TC.pA;
    warn.push(...TC.warn);
    }
    if (F.phev && TC && TC.method === "eu") warn.push("Lataushybridin CO₂ tarkistetaan erikseen auton EU-asiakirjoista.");
  }

  // 2) Verotusarvo (paras malli-nimi = pienin hajonta)
  let best = null;
  for (const md of models) {
    const qa = { reg, co2: co2 || 0, wltp: W, ev: !!F.ev, make: mk, model: md, kw, km, fu: F.fu, my: year }, e = M.estimate(qa);
    // Sarja-/luokkanimen ehdokas hylätään, jos päätöksiä on alle 5 tai osuma on vain koko mallista tai eri ikäisistä autoista (esim. 2023 760i ei saa arvoa vanhoista 760-päätöksistä)
    if (e && sarja.includes(md) && ((e.n || 0) < 5 || /vain malli/.test(e.level || "") || (e.warnings || []).some((w) => /vanhempi kuin|ulkopuolelle/.test(w)))) continue;
    if (e && !e.error && e.V && (!best || e.s < best.s)) best = Object.assign(e, { md, _a: qa });
  }
  if (F.ev) {
    for (const md of models) {
      const qa = { reg, co2: 100, wltp: W, ev: false, make: mk, model: md, kw, km, fu: F.fu, my: year }, e = M.estimate(qa);
      if (e && !e.error && e.V && (!best || e.s < (best.s || 9))) best = Object.assign(e, { md, _a: qa });
    }
  }
  // Tuontihintaan perustuva verotusarvo: (tuonti + rekisteröinti + 10 % kate) / (1 - veroprosentti)
  const stEarly = String(rl.state || "").toUpperCase();
  // Rahti: kontti tai RoRo (ylisuuret, scripts/roro.mjs + price.mjs kuljetusRahti, Patrik 15.12.2026)
  const ROTX = [v.make, v.model, v.trim, L.title, L.heading, rl.heading, L.mx && L.mx.otsikko, L.fbx && L.fbx.d, L.kuvaus, rl.description].filter(Boolean).join(" ");
  const rCad = L.origin_country === "CA" && fxCad ? rekkaCad(rl.alue, S.kanada) : 0, rEur = rCad ? rCad / fxCad.rate : 0; // Toronton seutu: rekka Montrealin satamaan (arvio)
  const SH = kuljetusRahti({ S, lisaEur: rEur, state: stEarly, usdPerEur: fx.rate, make: v.make, model: v.model, trim: v.trim, year, text: ROTX, mx: L.mx, VF, TBL: RORO_MITAT, bc: vd.BodyClass, vp: { len: vd.OverallLengthIN, wid: vd.OverallWidthIN, hgt: vd.OverallHeightIN } });
  const carE = priceCad ? priceCad / fxCad.rate : priceUsd / fx.rate, shipE = SH.ship;
  const { Vfb, VI, SI } = tuontiArvo({ S, carE, shipE, p }); // scripts/verotusarvo.mjs (kaava ennallaan)
  let noCompare = false, euKey = null;
  // Jos tehoryhmässä on vähän päätöksiä, käytetään lähintä saman mallin tehoryhmää (±12 %), jossa niitä on riittävästi
  // Myös kun arvio on jouduttu laskemaan koko mallin kaikista tehoversioista (iso heitto)
  if (best && ((best.n || 0) < 10 || /eri tehot/.test(best.level || "")) && kw) {
    // RAM: Verohallinnon aineistossa merkki on DODGE ja malli "RAM 1500" (calc-vero.js veroNames palauttaa nimen vMake/vModel)
    const vmk = best.vMake || mk, vnm = [best.vModel || best.md, best.md, ...models];
    const cand = new Set();
    for (const src of [CORE.wf, CORE.w, CORE.g]) for (const k of Object.keys(src || {})) {
      const p = k.split("|"); if (p[0] !== vmk || p.length < 3 || !nameHit(p[1], vnm)) continue;
      if (src[k][0] >= 10) cand.add(+p[2] * 10 + 5);
    }
    for (const k of Object.keys(AN.d)) { const p = k.split("|"); if (p[0] !== vmk || !nameHit(p[1], vnm)) continue; for (const w of Object.keys(AN.d[k].kw || {})) if (AN.d[k].kw[w][0] >= 10) cand.add(+w); }
    const near = [...cand].filter((w) => Math.abs(w - kw) / kw <= 0.12).sort((a, b) => Math.abs(a - kw) - Math.abs(b - kw));
    for (const w of near) {
      const qa = { reg, co2: F.ev ? 100 : (co2 || 0), wltp: W, ev: false, make: mk, model: best.md, kw: w, km, fu: F.fu, my: year }, e = M.estimate(qa);
      // Lähin tehoryhmä kelpaa vain, jos sen päätökset koskevat samanikäisiä autoja (esim. 2025 X5 M60i ei saa käyttää 2008 X5 4.8i:n 261 kW ryhmää)
      const ag = anAges(vmk, vnm, w);
      if (ag && e && e.age != null && (e.age < ag[0] - 2 || e.age > ag[1] + 2)) continue;
      if (e && !e.error && e.V && (e.n || 0) >= 10) { best = Object.assign(e, { md: best.md, _a: qa }); warn.push(F.ev && p === 0 ? "Vertailuhinta Suomessa on laskettu lähimmästä yleisestä versiosta (" + w + " kW), koska tästä tehoversiosta (" + kw + " kW) on vähän tietoa." : "Tästä tehoversiosta (" + kw + " kW) on vähän verotuspäätöksiä, joten auton arvo Suomessa on laskettu lähimmästä yleisestä versiosta (" + w + " kW)."); break; }
    }
  }
  // Tuontihinta-arvion kalibrointi (11/2026): luotettavilla arvioilla (s < 0,13, 428 autoa) ln(V / Vfb) keskimäärin -0,326, hajonta 0,284
  // Harvinaiset mallit: Verohallinnon takaisinmaksumenetelmä EU-verrokeista (Saksa → Ruotsi → muu EU, scripts/eu-market.mjs), varalla tuontihinta
  let euR = null, EV = null, method = null;
  // Wayke (Ruotsi) vain, jos Veron päätöksiä < 10 JA Nettiaudosta ei löydy Suomen markkinahintaa (scripts/nettiauto-match.mjs fiMarket, sama malli/käyttövoima/vuosi/km/teho)
  const fiNa = () => [...new Set([vmalli, ...models])].some((md) => fiMarket(NAW, { make: v.make, model: md, fuel: F.fi, year, km, p, autovero: { kw } }, NA_ALV));
  const yleinenMalli = () => fleetCount(mk, models) >= ((S.verotusarvo && S.verotusarvo.yleinenMalliRaja) || 2000);
  const euFor = () => { euR = EU.get(mk, String(v.model), year, { models, noSe: (!!best && (best.n || 0) >= 10) || fiNa(), prio: NEWM.has(mk + "|" + up(v.model) + "|" + year) }); EV = euValue(euR, p, S.alv); if (!euR) euKey = EU.key(mk, models[0], year); };
  const vanha = VANHA && !F.ev && reg < "2008-01-01" ? vanhaArvo(best && best.V, best && best.s, VANHA({ k: T2.N.key(v.make, vmalli), reg, kmK: km / 1000, kw, cc, dc: /4|awd/i.test(v.drivetrain || "") ? "4WD" : null, fc: F.t === "D" ? "D" : "B" })) : null;
  if (vanha) {
    // Patrik 25.12.2026: Veron toteutunut taso, ei tuontihintaa eikä takaisinmaksua. Vertailuhinnan näyttö (noCompare) samoilla ehdoilla kuin ennen.
    if (!best || (best.n || 0) < 10 || best.V > Vfb * 2.5) noCompare = !best || fleetCount(mk, models) < 300;
    const s = vanha.s, level = vanha.lahde === "moottori" ? best.level : "Arvio Veron vanhojen autojen päätöksistä (samankaltaiset autot)";
    best = Object.assign({ md: models[0], warnings: [] }, best, { V: vanha.V, VLow: vanha.V * Math.exp(-1.28 * s), VHigh: vanha.V * Math.exp(1.28 * s), s, n: (best && best.n) || 0, level, ...(vanha.lahde === "moottori" ? {} : { _a: null }) });
    method = { method: "vero-vanha", label: "Verohallinnon päätökset vanhoista autoista" };
    if (priceUsd >= 40000) warn.unshift("Kallis vanha auto: Verohallinto voi arvioida verotusarvon selvästi korkeammaksi kuin laskuri. Pyydä ennakkoratkaisu ennen ostoa.");
  } else if (!best) {
    euFor();
    const R = rareValue({ best: null, EV, eu: euR, VI, SI });
    best = { V: R.V, VLow: R.VLow, VHigh: R.VHigh, s: R.s, n: 0, md: models[0], level: EV ? R.label : "Ei Verohallinnon päätöksiä tästä mallista: arvio tuontihinnasta", warnings: [] };
    method = R; noCompare = true;
    warn.push(EV ? "Verohallinnolla ei ole päätöksiä tästä mallista, joten verotusarvo on laskettu Verohallinnon takaisinmaksumenetelmällä (" + R.label.replace(/^Takaisinmaksumenetelmä: /, "") + "). Suosittelemme pyytämään Verohallinnolta ennakkoratkaisun ennen ostoa."
      : "Verohallinnolla ei ole päätöksiä tästä mallista, joten auton arvo Suomessa on arvioitu tuontihinnasta. Suosittelemme pyytämään Verohallinnolta ennakkoratkaisun ennen ostoa.");
  } else if ((best.n || 0) < 10 || (best.s || 0) >= 0.2 || best.V > Vfb * 2.5 || (fleetCount(mk, models) < 300 && (best.warnings || []).some((w) => /vanhempi kuin|ulkopuolelle/.test(w)))) {
    // Vähän päätöksiä tai arvio ristiriidassa tuontihinnan kanssa (verotusarvo ei voi olla alle tuontikulujen)
    // Vähän päätöksiä: yhdistetään päätöksiin ja tuontihintaan perustuva arvio
    // Kaksi toisistaan riippumatonta arviota painotetaan tarkkuudellaan (käänteisvarianssi)
    // Takaisinmaksuarvio (EU-verrokit) korvaa tuontihinta-arvion, kun EU-verrokkeja on (scripts/verotusarvo.mjs rareValue: sama käänteisvarianssi)
    const few = (best.n || 0) < 10, s1 = Math.max(best.s || 0, few ? 0.3 : 0.15);
    euFor();
    const R = rareValue({ best, few, s1, EV, eu: euR, VI, SI }), Vm = R.V, sm = R.s;
    if (few || best.V > Vfb * 2.5) noCompare = fleetCount(mk, models) < 300;
    method = R;
    best = Object.assign({}, best, { V: Vm, VLow: Vm * Math.exp(-1.28 * sm), VHigh: Vm * Math.exp(1.28 * sm), s: sm, level: EV ? R.label : few ? "Vähän päätöksiä (" + (best.n || 0) + "): yhdistetty arvio päätöksistä ja tuontihinnasta" : best.V > Vfb * 2.5 ? "Päätökset koskevat eri ikäisiä tai erilaisia autoja: yhdistetty arvio päätöksistä ja tuontihinnasta" : best.level + ", yhdistetty tuontihintaan" });
  }
  // Harvinaiset mallit + Nettiauto (Patrik 15.12.2026): kun Veron päätöksiä on vähän tai ei lainkaan (takaisinmaksu- / tuontihinta-arvio),
  // Nettiauton saman mallin, käyttövoiman ja tehon ilmoitukset (myös ulkomailla myytävät ja verottamattomat, muunnettu Suomen verollisiksi
  // takaisinmaksukaavalla, scripts/nettiauto-match.mjs naHinta) yhdistetään arvioon käänteisvarianssilla. CLAUDE.md:n järjestys:
  // 1) Veron päätökset, 2) Nettiauto-mediaani miinus pyyntihintavähennys, 3) harvinaisten varamenetelmä. Aiemmin Nettiautoa ei käytetty
  // lainkaan, jos mallia on Suomessa < 2 000 kpl (Lamborghini Urus: 0 Nettiauto-verrokkia vaikka Nettiautossa 11 Urusta).
  const naAdj = (r) => naHinta(r, p, NA_ALV, S.alv);
  if (T2 && method && !yleinenMalli() && !T2.models.includes(T2.N.key(v.make, v.model))) {
    const t = tier2({ make: v.make, model: vmalli, year, km, fuel: F.fi, drive: v.drivetrain, kw, optionsOk: optionsAllowed(reg, today) }, T2.mkt, T2.N, { sameYear: true, adjust: naAdj });
    if (t && !t.none && t.n >= 3 && t.V / best.V > 0.5 && t.V / best.V < 2) {
      const s2 = Math.max(t.widened ? 0.2 : 0.12, Math.hypot(t.sd / Math.sqrt(t.n), 0.12)), s1 = Math.max(best.s || 0.3, 0.12);
      const w1 = 1 / s1 ** 2, w2 = 1 / s2 ** 2, Vn = Math.exp((w1 * Math.log(best.V) + w2 * Math.log(t.V)) / (w1 + w2)), sn = 1 / Math.sqrt(w1 + w2);
      const lbl = "Nettiauto-mediaani (" + t.n + " ilmoitusta" + (t.nUlk ? ", joista " + t.nUlk + " ulkomailla myytävää tai verottamatonta, muunnettu takaisinmaksukaavalla" : "") + (t.widened ? ", laajennettu vuosihaku" : "") + ")";
      best = Object.assign({}, best, { V: Vn, VLow: Vn * Math.exp(-1.28 * sn), VHigh: Vn * Math.exp(1.28 * sn), s: sn, level: (best.level || "") + ", tarkennettu " + t.n + " Nettiauto-ilmoituksella" });
      method = { ...method, method: (method.method || "harvinainen") + "+nettiauto", label: (method.label || "") + " + " + lbl, na: { n: t.n, nUlk: t.nUlk || 0, V: Math.round(t.V) } };
    }
  }
  // Varmistus: verrataan koko mallin päätöksiin. Iso ero = teho tai ryhmä luultavasti väärin.
  let clash = false;
  // Jos juuri tällä teholla on runsaasti päätöksiä (>= 15), arvio on luotettava, vaikka koko mallin keskiarvo olisi eri
  // (esim. Mustang: Suomessa enimmäkseen V8-malleja, EcoBoost 2.3 on halvempi). Silloin ei varoiteta.
  if (kw && !((best.n || 0) >= 15 && /teho/.test(best.level || ""))) {
    const alt = M.estimate({ reg, co2: F.ev ? 100 : (co2 || 0), wltp: W, ev: false, make: mk, model: best.md, kw: 0, km, fu: F.fu, my: year });
    if (alt && alt.V && (best.V / alt.V > 1.5 || best.V / alt.V < 0.67)) {
      clash = true;
      warn.push("Auton arvo Suomessa poikkeaa paljon saman mallin muista päätöksistä (" + Math.round(alt.V / 100) * 100 + " €). Moottoriversio ja teho varmistetaan VIN-numerosta tarjousvaiheessa.");

    }
  }

  // Taso 1b: tuoreet Veron päätökset (data/vero, haetaan kuukausittain). Vähintään 5 viimeisen 12 kk päätöstä -> yhdistetään arvioon.
  // Takaisintesti 8–10/2026 (482 päätöstä): verotusarvon mediaanivirhe 3,3 %.
  if (T2 && T2.VD.n) {
    const b = tier1b({ make: v.make, model: vmalli, reg, km, fuel: F.fi, drive: v.drivetrain, kw }, T2.VD, { N: T2.N, fuelClass, driveClass, now: today.toISOString().slice(0, 10) });
    if (b && b.n >= 5 && b.last12) {
      // Patrik 25.12.2026: tuoreet päätökset sellaisenaan (takaisintesti tools/backtest-tarkkuus.mjs). tuoreetEnsin=false palauttaa yhdistämisen.
      if (!(S.verotusarvo && S.verotusarvo.tuoreetEnsin) && !noCompare && (best.n || 0) >= 3) {
        const w1 = 1 / Math.max(best.s || 0.3, 0.04) ** 2, w2 = 1 / b.s ** 2, Vb = Math.exp((w1 * Math.log(best.V) + w2 * Math.log(b.V)) / (w1 + w2)), sb = 1 / Math.sqrt(w1 + w2);
        best = Object.assign({}, best, { V: Vb, VLow: Vb * Math.exp(-1.28 * sb), VHigh: Vb * Math.exp(1.28 * sb), s: sb, level: (best.level || "") + " + " + b.n + " tuoretta päätöstä (12 kk)" });
        method = { method: (method && method.method) || "vero", label: (method ? method.label : "Verohallinnon päätökset") + " + " + b.n + " toteutunutta päätöstä (12 kk)" };
      } else {
        best = Object.assign({}, best, { V: b.V, VLow: b.V * Math.exp(-1.28 * b.s), VHigh: b.V * Math.exp(1.28 * b.s), s: b.s, n: b.n, level: b.n + " tuoretta Veron päätöstä samasta mallista (12 kk)" });
        noCompare = false; method = { method: "vero-12kk", label: "Verohallinnon päätökset (" + b.n + " toteutunutta päätöstä, 12 kk)" };
      }
    }
  }
  // Taso 2: tarkennetaan Nettiauton hinnoilla (pyyntihinta miinus Veron 3–15 % vähennys), kun ne ovat sopusoinnussa päätösten kanssa.
  // Yleiset mallit (Patrik 9.12.2026): kaikki mallit, joita Suomessa on vähintään verotusarvo.yleinenMalliRaja (2 000) kpl, saman mallin ja
  // vuosimallin Nettiauto-mediaani (sameYear). Varustelu ja lisävarusteet vain enintään 24 kk vanhoille (optionsAllowed).
  const yleinen = yleinenMalli();
  if (T2 && !noCompare && (yleinen || T2.models.includes(T2.N.key(v.make, v.model)))) {
    const optionsOk = optionsAllowed(reg, today), FT = optionsOk ? carFeatures({ title: [v.make, v.model, v.trim].join(" "), trim: v.trim }, vd) : null;
    const t = tier2({ make: v.make, model: vmalli, year, km, fuel: F.fi, drive: v.drivetrain, kw, optionsOk, ...(FT ? { features: FT.features, trimTokens: FT.trimTokens } : {}) }, T2.mkt, T2.N, { sameYear: true, adjust: (r) => naHinta(r, p, NA_ALV, S.alv) });
    const c = choose({ V: best.V, s: best.s, n: best.n }, t, null);
    if (c && c.reliability !== "ESTIMATED" && /Nettiauto/.test(c.method)) {
      best = Object.assign({}, best, { V: c.V, VLow: c.V * Math.exp(-1.28 * c.s), VHigh: c.V * Math.exp(1.28 * c.s), s: c.s, level: (best.level || "") + ", tarkennettu " + t.n + " Nettiauto-ilmoituksella" });
      method = { method: ((method && method.method) || "vero") + "+nettiauto", label: (method ? method.label : "Verohallinnon päätökset") + " + Nettiauto-mediaani (" + t.n + " saman mallin ilmoitusta" + (t.eqAdj ? ", varustekorjaus " + String(t.eqAdj).replace(".", ",") + " %" : "") + ")" };
    }
  }
  // Kilometrikorjaus (Patrik 13.12.2026, scripts/verotusarvo.mjs kmKorjaus): erittely aina Verohallinnon päätöksiin perustuville arvioille, suojarajat vain ääripäille.
  let kmAdj = null;
  if (best._a && !noCompare && (!method || /^vero/.test(method.method || "")) && !F.ev) {
    try {
      const ka = kmKorjaus({ estAt: (k) => { const e = M.estimate({ ...best._a, km: k }); return e && !e.error && e.V ? e.V : null; }, km, age: best.age != null ? best.age : Math.max(0, (today - new Date(reg + "T00:00:00Z")) / (365.25 * 864e5)), cfg: S.kilometrikorjaus });
      if (ka) { kmAdj = kmPuuttuu ? { ...ka, puuttuu: true, ...(rl.kmRaaka ? { raaka: rl.kmRaaka } : {}), ...(kmt && kmt.t === "v" ? { vahvistamaton: true } : {}) } : ka; if (ka.cut) best = Object.assign({}, best, { V: best.V * ka.factor, VLow: best.VLow * ka.factor, VHigh: best.VHigh * ka.factor, level: (best.level || "") + ", kilometrikorjaus " + String(ka.effPct).replace(".", ",") + " %" }); }
    } catch (e) { kmAdj = null; }
  }
  const V = best.V, VLo = best.VLow, VHi = best.VHigh;

  // 3) Valmiit autoveropäätökset samasta autosta (vain veroprosentin varmistus)
  let same = null;
  if (!F.ev && kw) {
    const names = [...new Set([...models, X.anResolve(mk, best.md, kw)].filter(Boolean))];
    for (const nm of names) { const s = X.sameCar(mk, nm, kw, reg); if (s && s.p != null && s.n >= 3 && (!same || s.n > same.n)) same = { p: s.p, n: s.n, lo: s.lo, hi: s.hi }; }
  }

  // Valmiit päätökset hylätään, jos niiden veroprosentti on aivan eri luokkaa kuin CO2-laskennan (esim. bensiini-Cayenne 41 %
  // vs. samalla moottoriteholla rekisteröidyt E-Hybrid-lataushybridit ~6 %): silloin päätökset koskevat eri käyttövoimaa.
  if (same && p > 0 && Math.abs(same.p - p) > 8 && (same.p / p < 0.5 || same.p / p > 2)) same = null;
  // Massataulukko (ei EU-CO2:ta, Verohallinnon ohje 9.12.2026): veroprosentti tulee aina kokonaismassasta, joten muiden autojen
  // päätösten prosentteja (niiden omat CO2-arvot) ei keskiarvoteta mukaan (sama periaate kuin laskurissa calc.js "Rivi 2 ei koske tätä autoa").
  if (TC && TC.method === "massa") same = null;
  const taxA = V * p / 100, taxB = same ? V * same.p / 100 : null;
  const tax = taxB != null ? (taxA + taxB) / 2 : taxA;
  const pLo = Math.min(p, pA[0], same ? same.p : p), pHi = Math.max(p, pA[1], same ? same.p : p);
  const taxLo = VLo * pLo / 100, taxHi = VHi * pHi / 100;

  // 4) Hintaerittely
  const st = String(rl.state || "").toUpperCase();
  const ship = SH.ship; // kontti- tai RoRo-rahti (ylempänä)
  const car = (priceCad ? priceCad / fxCad.rate : priceUsd / fx.rate) * (1 + (+S.valuuttaMarginaali || 0)); // pankin päiväkurssi (+ vaihtomarginaali): auton hinta myyjälle
  const carC = priceCad ? priceCad / fxTCad.rate : priceUsd / fxT.rate; // Tullin kuukausikurssi: tullausarvo (tulli + ALV), scripts/customs-rate.mjs
  // Tulli, ALV, rekisteröintiluokka, EU-muutostyöt ja kokonaishinta: scripts/price.mjs (sama kaava kuin regressiotestissä)
  // Dealer Doc Fee (Patrik 15.12.2026): täsmällinen summa ilmoitustekstistä (FB-kuvaus, eBay/MarketCheck-kuvaus) jos löytyy; muuten ARVIO
  // (settings.json → vienti.docFee.oletusUsd), ellei teksti sano "no doc fee" / "waived". Molemmat lisätään tullausarvoon (scripts/price.mjs).
  const DFT = [L.fbx && L.fbx.d, L.kuvaus, EX0[vin] && EX0[vin].s, rl.description, rl.comments, L.description, kuvaus].filter(Boolean).join(" \n ");
  const DFC = (S.vienti && S.vienti.docFee) || {};
  const DF = docFee(DFT, DFC.minUsd, DFC.maxUsd);
  const PB = priceBreakdown({ S, VF, vin, state: st, car, carC, ship, year, make: v.make, model: v.model, trim: v.trim, text: [v.make, v.model, v.trim, L.fbx && L.fbx.d].filter(Boolean).join(" "), p, pLo, pHi, V, VLo, VHi, taxLo, taxHi, tax, plant: vd.PlantCountry, headlamp: vd.LowerBeamHeadlampLightSource, fxRate: fx.rate, docFeeUsd: DF ? DF.usd : 0, docFeeNo: docFeeNo(DFT) });
  warn.push(...PB.warn);
  // CARB-verosäästöhuomautus (vain näytetään, ei vaikuta hintaan): EPA-lukemasta laskettu varovainen CARB-veroprosentti vs. massakaava
  let carb = null; // vain huomautus: virhe ei saa kaataa laskentaa eikä muuttaa hintaa
  try { carb = !F.ev && TC && PB.dc.id === "M1" ? carbEstimate({ M, reg, year, ptype: F.t, epaCo2: epaV, TC, VLo, cfg: S.carb }) : null; } catch (e) { carb = null; }
  const { usOrigin, EC, DU, dutyLo, dutyHi, vatLo, vatHi, REG, eu, vcl, tLo, tHi, totLo, totHi, totMid } = PB;

  // 5) Suomen hintataso = verotusarvo (Veron arvio vastaavan auton yleisestä myyntihinnasta Suomessa)
  const saving = noCompare ? null : V - totMid;
  const sPct = best.s;
  const outside = (best.warnings || []).some((w) => /vanhempi kuin|suuremmat kuin|ulkopuolelle/.test(w));
  const conf = noCompare || F.phev || sPct > 0.15 || !kw || best.w3 || outside || clash || KG.src === "traficom-muu-vuosi" || KG.src === "vero-vuosimalli-kaikki" ? "matala" : sPct > 0.07 || F.ev ? "keskitaso" : "korkea";
  if (!kw && !F.ev) warn.push("Moottorin tehoa ei löytynyt Traficomin rekisteristä. Auton arvo Suomessa on arvioitu koko mallin päätöksistä, joten vaihteluväli on leveä.");
  if (best.warnings) warn.push(...best.warnings.filter((w) => !/tulkittiin/.test(w)));

  return {
    id: vin, vin, year, make: v.make, model: v.model, trim: v.trim || "",
    title: [year, v.make, v.model, v.trim].filter(Boolean).join(" "),
    ...(kuvaus ? { _kuv: kuvaus } : {}), ...(L.varusteet ? { _var: L.varusteet } : {}), ...(kmTeksti ? { kmTeksti: true } : {}), ...(kmt && kmt.t !== "u" ? { _kmt: kmt } : {}),
    miles, km: kmPuuttuu ? null : km, ...(miles === 0 ? { kmVahvistettu: true } : {}), ...(kmPuuttuu ? { kmPuuttuu: true, kmOletus: km } : {}), engine: v.engine || "", fuel: F.fi, drivetrain: v.drivetrain || "", transmission: v.transmission || "",
    img: rl.primaryImage || "", photos: rl.photoCount || 0, ...(rl.photoList && rl.photoList.length ? { photoList: rl.photoList.slice(0, 40) } : {}), ...(L.src ? { src: L.src } : {}), ...(L.mcId ? { mcId: L.mcId } : {}), ...(L.ebayId ? { ebayId: L.ebayId, es: L.es, ebayUrl: L.ebayUrl || "", priceAt: L.priceAt || "" } : {}),
    color: v.exteriorColor || v.color || "", interior: v.interiorColor || "", cpo: !!(rl.cpo || rl.certified), oneOwner: !!((L.history && L.history.oneOwner) || (L.mx && L.mx.c1)), ...(L.mx ? { mx: L.mx } : {}),
    country: /^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(st) ? "CA" : "US", city: rl.city || "", state: st, // myyjän nimeä ja linkkiä ei julkaista
    ...(L.titleStatus ? { titleStatus: String(L.titleStatus).slice(0, 40) } : {}), // eBay: USA:n title-tila (Clean / Rebuilt / Salvage), näkyy ilmoitussivulla
    manufactured_in_us: PB.made.us, // EU:n USA-alkuperäetuus (asetus EU 2026/1455) mahdollinen vain USA:ssa valmistetuille
    origin_country: L.origin_country || (/^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(st) ? "CA" : "US"), // lähtömaa (CLAUDE.md 5: maakohtaiset tulli-/verosäännöt)
    ...(+rl.priceCad > 0 ? { priceCad: +rl.priceCad } : {}), ...(priceCad ? { fxCad: fxCad.rate, fxTCad: { rate: fxTCad.rate, kk: fxTCad.kk, src: fxTCad.src } } : {}), ...(rl.kmRaaka ? { kmRaaka: rl.kmRaaka } : {}), ...(rl.alue ? { alue: rl.alue } : {}),
    priceUsd, fx: fx.rate, fxDate: fx.date, fxT: { rate: fxT.rate, kk: fxT.kk, src: fxT.src }, // fxT = Tullin kuukausikurssi (tulli + ALV)
    tietolahde: tietolahde({ massaSrc: TC && TC.mass && TC.mass.src, dimSrc: SH.roro && SH.roro.dimSrc, vd, valot: PB.eu && PB.eu.lightSrc, coc: PB.eu && PB.eu.cocSrc && (PB.eu.cocSrc === "oletus" ? "oletus" : PB.eu.cocSrc), uusi: NEWM.has(mk + "|" + up(v.model) + "|" + year) }), // lähteiden läpinäkyvyys (siirtyy data/x:ään, listaan vain od/um)
    ...(SH.roro ? { roroMitat: { pituusM: SH.roro.dims.l, leveysM: SH.roro.dims.w, korkeusM: SH.roro.dims.h, cbm: SH.roro.cbm, lahde: SH.roro.dimSrc, ...(SH.roro.rivi ? { rivi: SH.roro.rivi } : {}) } } : {}), // RoRo: käytetyt mitat ja kuutiot
    rows: {
      car: r0(car), ship: r0(ship), shipHi: r0(ship * S.kuljetusYlarajaKerroin), kuljetusMuoto: SH.muoto, ...(rCad ? { rekka: { cad: rCad, eur: r0(rEur) } } : {}),
      ...(SH.roro ? { roro: { syyt: SH.roro.syyt, luokitus: SH.roro.luokitus, dims: SH.roro.dims, dimSrc: SH.roro.dimSrc, cbm: SH.roro.cbm, usd: SH.roro.usd, perusUsd: SH.roro.perusUsd, baf: SH.roro.baf, kontti: r0(SH.roro.kontti), ...(SH.roro.rivi ? { rivi: SH.roro.rivi } : {}) } } : {}),
      duty: [r0(dutyLo), r0(dutyHi)], usOrigin, dutyPct: Math.round(DU.rate * 100), made: PB.made.fi, madeSrc: PB.made.src, usSave: PB.usSave, ...(PB.usZero ? { usZero: true, dutyStd: r0(PB.dutyStd), dutyStdPct: Math.round(DU.rate * 100) } : {}), huolinta: S.huolinta,
      ...(PB.aes ? { aes: PB.aes.map(r0), aesUsd: PB.aesUsd, aesEst: true } : {}), ...(PB.docFee ? { docFee: r0(PB.docFee), docFeeUsd: PB.docFeeUsd, ...(PB.docFeeEst ? { docFeeEst: true } : {}) } : {}),
      vat: [r0(vatLo), r0(vatHi)], reg: REG, fee: S.palvelumaksu, ...(eu ? { coc: eu.coc, cocWhy: eu.cocWhy, cocSrc: eu.cocSrc, ...(eu.lightSrc ? { lightSrc: eu.lightSrc } : {}), modAdd: eu.modAdd, lights: eu.lights, lightsWhy: eu.lightsWhy, ...(eu.lightClass ? { lightClass: eu.lightClass, lightsTitle: eu.lightsTitle } : {}), ...(eu.lightParts ? { lightParts: eu.lightParts } : {}), ...(eu.lim ? { lim: eu.lim } : {}), ...(eu.mod ? { mod: eu.mod } : {}) } : {}),
      tax: [r0(tLo), r0(tHi)], grp: PB.grp, ...(VF.pickup ? { dutyPct: Math.round(DU.rate * 100), cn: DU.cn } : {})
    },
    ...(VF.pickup ? { vc: { def: EC.def, opts: vcl, regBase: REG, facts: VF, duty: DU, uncertain: EC.uncertain } } : {}),
    ...(vcl.length > 1 ? { vcl: vcl.map((x) => x.id) } : {}), ...(VF.pickup && L.mx && L.mx.ver ? { ver: L.mx.ver } : {}),
    autovero: {
      V: r10(V), VLo: r10(VLo), VHi: r10(VHi), s: +sPct.toFixed(3), n: best.n, level: best.level,
      method: (method && method.label) || "Verohallinnon päätökset (" + (best.n || 0) + " päätöstä)", mKey: (method && method.method) || "vero",
      ...(TC ? { co2m: TC.method, ...(TC.mass ? { mass: TC.mass } : {}) } : {}), ...(euR ? { eu: { maa: euR.country, med: euR.med, n: euR.n, alv: euR.vat, src: euR.src } } : {}),
      cons, econs: F.ev ? evCons(mk, v, year) : null, kw, vfb: Math.round(Vfb), kwSrc: KG.src, kwSp: KG.sp == null ? 99 : KG.sp, cc, co2, co2lo, co2hi, co2src, p, pSrc, pRange: [pA[0], pA[1]],
      ...(carb ? { carb } : {}), ...(kmAdj ? { kmAdj } : {}), a: r0(taxA), same, b: taxB != null ? r0(taxB) : null, avg: r0(tax)
    },
    total: { lo: r100(totLo), hi: r100(totHi), mid: r100(totMid) },
    fleet: fleetCount(mk, models), fiPrice: noCompare ? null : r100(V), saving: saving == null ? null : r100(saving), sure: saving != null && saving > 0 && conf !== "matala", savingPct: saving == null ? null : +(saving / V * 100).toFixed(1), noCompare,
    confidence: conf, warnings: [...new Set(warn)].slice(0, 4),
    ...(L.fb ? { fb: L.fb } : {}),
    listedAt: L.createdAt || "", updatedAt: L.updatedAt || "", ...(euKey ? { _euKey: euKey } : {}),
    seen: L.seen || today.toISOString().slice(0, 10), mz: L.mz || ""
  };
}

const MOCK_DATA = [
  { vin: "5YFB4MDE0PP000001", createdAt: "2026-11-20", vehicle: { vin: "5YFB4MDE0PP000001", year: 2023, make: "Toyota", model: "Corolla Hybrid", trim: "LE AWD", engine: "1.8L I4 Hybrid", fuel: "Hybrid", drivetrain: "AWD", transmission: "CVT" },
    retailListing: { price: 16995, miles: 7903, dealer: "Esimerkkiliike", city: "Columbus", state: "OH", vdp: "", primaryImage: "", photoCount: 0 } },
  { vin: "1FA6P8CF0J5000002", createdAt: "2026-11-20", vehicle: { vin: "1FA6P8CF0J5000002", year: 2018, make: "Ford", model: "Mustang", trim: "GT", engine: "5.0L V8", fuel: "Gasoline", drivetrain: "RWD", transmission: "Automatic" },
    retailListing: { price: 24500, miles: 41000, dealer: "Esimerkkiliike", city: "Tampa", state: "FL", vdp: "", primaryImage: "", photoCount: 0 } },
  { vin: "7SAYGDEE0PF000003", createdAt: "2026-11-20", vehicle: { vin: "7SAYGDEE0PF000003", year: 2023, make: "Tesla", model: "Model Y", trim: "Long Range AWD", engine: "Electric", fuel: "Electric", drivetrain: "AWD", transmission: "Automatic" },
    retailListing: { price: 27900, miles: 22000, dealer: "Esimerkkiliike", city: "Austin", state: "TX", vdp: "", primaryImage: "", photoCount: 0 } },
  { vin: "2T3DWRFV0LW000004", createdAt: "2026-11-20", vehicle: { vin: "2T3DWRFV0LW000004", year: 2020, make: "Toyota", model: "RAV4 Hybrid", trim: "XLE", engine: "2.5L I4 Hybrid", fuel: "Hybrid", drivetrain: "AWD", transmission: "CVT" },
    retailListing: { price: 23900, miles: 48000, dealer: "Esimerkkiliike", city: "Phoenix", state: "AZ", vdp: "", primaryImage: "", photoCount: 0 } }
];

const fx = MOCK ? { rate: S.usdEurFallback, date: "testi", src: "asetukset" } : await usdEur();
// Tullin vahvistama kuukausikurssi tullausarvoon (Patrik 8.12.2026). Varajärjestys: Tulli.fi → EKP-sääntö → config/rates.json → pankin kurssi.
// Tullin kurssi: verkkovirhe tai sivun muutos ei saa kaataa yöajoa → varalla pankin kurssi / usdEurFallback
const fxT = await customsRate({ ROOT, today, bank: fx, fallback: S.usdEurFallback, mock: MOCK }).catch((e) => {
  console.error("Tullin kurssi:", e.message);
  return { rate: fx.rate || S.usdEurFallback, kk: today.toISOString().slice(0, 7), src: "pankin kurssi (Tullin kurssin haku epäonnistui)" };
});
console.log("Valuuttakurssit: pankki " + fx.rate + " (" + fx.src + " " + fx.date + "), Tulli " + fxT.rate + " (" + fxT.src + ", " + fxT.kk + ")");
// Kanadan dollari (27.12.2026): pankin päiväkurssi ja Tullin kuukausikurssi. Puuttuva kurssi → null → eBayn oma USD-muunnos.
const CAD_MOCK = 1.58; // vain testiajoihin (--mock), ei tuotantoon
let fxTCad = MOCK ? { rate: CAD_MOCK, kk: today.toISOString().slice(0, 7), src: "testi" } : await customsRateCad({ ROOT, today, bank: fx.cad ? { rate: fx.cad, date: fx.date } : null }).catch((e) => { console.error("Tullin CAD-kurssi:", e.message); return null; });
const fxCad = MOCK ? { rate: CAD_MOCK } : fx.cad && fxTCad ? { rate: fx.cad } : null;
console.log("CAD: pankki " + (fxCad ? fxCad.rate : "ei saatu") + ", Tulli " + (fxTCad ? fxTCad.rate + " (" + fxTCad.src + ")" : "ei saatu"));
const RECOMPUTE = process.argv.includes("--recompute");
// Koodimuutoksen käynnistämä ajo (push) ei kuluta auto.devin eikä MarketCheckin kuukausikiintiötä (Patrik 26.12.2026): edellisen ajon autot säilyvät.
const EI_LAHDEHAKUJA = process.env.EI_LAHDEHAKUJA === "1";
if (EI_LAHDEHAKUJA) console.log("Push- tai kevyt ajo: auto.dev- ja MarketCheck-kutsut ohitetaan, edellisen ajon autot säilyvät");
let raw = [];
const counts = {};
const MK = (q) => (q.make + "|" + q.model).toUpperCase(), ZIPS = S.marketcheckZips && S.marketcheckZips.length ? S.marketcheckZips : [S.marketcheckZip || "10001"];
const doneAD = new Set(), doneMC = new Set(), partAD = new Set(), partMC = new Set(), rajaCA = new Map(); // done = haku onnistui; part = tulos katkesi sivurajaan (puuttuminen ei todista myyntiä)
// Hakujen järjestys, kun kiintiö (auto.dev ajon raja, MarketCheckin kuukausiraja) ei riitä kaikkeen (Patrik 5.12.2026):
// 1) mallit, joista edellinen ajo löysi Suomea halvempia autoja (suurin osuus ensin), 2) Suomessa halutut
// (searches.json "haluttu": true, esim. pickupit, tai Suomessa yli yleinenRaja kpl), 3) muut. Ei karsi mitään sivulta:
// vuorottelu (mikä malli haetaan minäkin päivänä) pysyy ennallaan, vain saman ajon hakujen järjestys muuttuu.
const QORD = (() => {
  let prev = [];
  try { prev = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8")).cars || []; } catch (e) {}
  const st = {};
  for (const c of prev) { const k = (c.make + "|" + c.model).toUpperCase(); const o = st[k] || (st[k] = { n: 0, cheap: 0 }); o.n++; if (c.saving > 0) o.cheap++; }
  const prio = (q) => {
    const o = st[MK(q)], share = o && o.n >= 5 ? o.cheap / o.n : 0;
    if (share >= 0.05) return 2 + share;
    if (q.haluttu || Math.max(fleetCount(up(q.make), veroModels(q.model)), fleetAll(up(q.make), veroModels(q.model))) >= (S.yleinenRaja || 3000)) return 1;
    return share;
  };
  return Q.map((q, i) => ({ i, p: prio(q) })).sort((a, b) => b.p - a.p || a.i - b.i).map((x) => x.i);
})();
if (!MOCK) console.log("Hakujärjestys:", QORD.map((i) => Q[i].make + " " + Q[i].model).join(", "));
let EB = null; // eBay-haun tulos: rows, done (loppuun haetut kategoria|merkki-osat), pending (myynnissä, tiedot hakematta)
if (MOCK) {
  raw = MOCK_DATA.slice();
  if (EBAY_MOCK) { EB = await fetchEbay({ root: ROOT, S, mock: true }); raw.push(...EB.rows); }
} else if (EBAY_SAMPLE) {
  // --ebay-sample N --mc-kanada: N MarketCheck-hakua Kanadasta eBayn sijaan (oikea koe-erä, tulos vain data/ebay-test.json)
  if (process.argv.includes("--mc-kanada")) {
    for (const h of mcKanadaHaut(MCCA, {}).slice(0, EBAY_SAMPLE)) { const r = await searchMCKanada(h); console.log("MC Kanada", h.id, r.ok ? `${r.rows.length}/${r.n}, kaikkiaan ${r.kaikki}, raja ${r.raja} CAD` : "(epäonnistui)"); raw.push(...r.rows); }
  } else { EB = await fetchEbay({ root: ROOT, S, sample: EBAY_SAMPLE, sampleMaa: process.argv.includes("--kanada") ? "CA" : "US" }); raw = EB.rows; }
} else {
  if (!KEY && !MCKEY && !RECOMPUTE) { console.error("AUTODEV_KEY ja MARKETCHECK_KEY puuttuvat"); process.exit(1); }
  const STATES = (S.osavaltiot && S.osavaltiot.length) ? S.osavaltiot : [null];
  // Vuorottelu: joka päivä haetaan vain osa malleista, jotta ilmoitukset päivittyvät tasaisesti koko kuun ja ilmainen kiintiö riittää.
  // --all hakee kaiken kerralla. New Yorkin ja New Jerseyn alue päivittyy useammin kuin muut.
  const ALL = process.argv.includes("--all"), dayN = Math.floor(Date.now() / 864e5);
  const due = (i, G) => ALL || G <= 1 || dayN % G === i % G;
  if (!RECOMPUTE && !EI_LAHDEHAKUJA) {
    for (const i of QORD) {
      const q = Q[i];
      if (!due(i, DISCOVER ? 1 : (S.autodevRyhmat || 3))) continue;
      for (const st of STATES) {
        // verkkovirhe (esim. aikakatkaisu) yhdessä haussa ei kaada yöajoa: haku merkitään epäonnistuneeksi ja vanhat autot säilyvät
        let r = []; try { r = await search(q, st); } catch (e) { FAILED.add(q.make + "|" + q.model); console.error("auto.dev", q.make, q.model, e.message); }
        if (!r.complete) partAD.add(MK(q));
        console.log(q.make, q.model, st || "kaikki", r.length); counts[q.make + " " + q.model + " " + (st || "")] = r.length; raw.push(...r); }
      if (!FAILED.has(q.make + "|" + q.model)) doneAD.add(MK(q));
    }
  }
  if (!RECOMPUTE && !EI_LAHDEHAKUJA && MCKEY && !DISCOVER) {
    for (const i of QORD) {
      const q = Q[i];
      for (let zi = 0; zi < ZIPS.length; zi++) {
        if (q.mc === false) continue; // vain auto.dev (säästää MarketCheckin kuukausikiintiötä)
        if (!due(i + zi, zi === 0 ? (S.marketcheckRyhmatNY || 3) : (S.marketcheckRyhmatMuut || 10))) continue;
        let r; try { r = await searchMCZip(q, ZIPS[zi]); } catch (e) { console.error("MarketCheck", q.make, q.model, e.message); r = { rows: [], ok: false }; }
        console.log("MC", q.make, q.model, ZIPS[zi], r.rows.length, r.ok ? "" : "(epäonnistui)");
        counts["MC " + q.make + " " + q.model + " " + ZIPS[zi]] = r.rows.length; raw.push(...r.rows);
        if (r.ok) doneMC.add(MK(q) + "|" + ZIPS[zi]);
        if (r.ok && !r.complete) partMC.add(MK(q) + "|" + ZIPS[zi]);
      }
    }
    // Kanada: ensin haut, joita ei ole vielä tehty, sitten vanhimmat. Kuukauden osuus jaetaan tasan jäljellä oleville päiville.
    if (MCCA && fxCad) {
      mcUsage.caHaku = mcUsage.caHaku || {};
      const jono = mcKanadaHaut(MCCA, mcUsage.caHaku), n = mcKanadaTahti(MCCA, mcUsage, today);
      for (const h of jono.slice(0, n)) {
        if (mcUsage.calls >= MC_MONTH_MAX) break;
        const r = await searchMCKanada(h);
        console.log("MC Kanada", h.id, r.ok ? `${r.rows.length}/${r.n}, kaikkiaan ${r.kaikki}` : "(epäonnistui)");
        if (!r.ok) continue;
        counts["MC " + h.id] = r.rows.length; raw.push(...r.rows); rajaCA.set(h.id, r.raja); mcUsage.caHaku[h.id] = today.toISOString().slice(0, 10);
      }
      console.log("MarketCheck Kanada tässä kuussa:", mcUsage.ca || 0, "/", MCCA.kutsujaKk);
    }
    fs.writeFileSync(mcUsagePath, JSON.stringify(mcUsage));
    console.log("MarketCheck haut tässä kuussa:", mcUsage.calls, "/", MC_MONTH_MAX, "· auto.dev tässä ajossa:", adCalls, "/", AD_MAX);
  }
  // eBay Motors US: lisätään auto.devin ja MarketCheckin jälkeen, joten sama VIN eri lähteistä näytetään kerran (ensimmäinen lähde voittaa)
  if (!RECOMPUTE && !DISCOVER) {
    try { EB = await fetchEbay({ root: ROOT, S }); raw.push(...EB.rows); counts["eBay"] = EB.rows.length; }
    catch (e) { console.error("eBay", e.message); EB = null; }
  }
}
const seen = new Set(), cars = [];
// Käsin poistetut ilmoitukset (esim. vain myyjän mainoskuvia, ei kuvia itse autosta): VIN-lista data/blocked.json
let BLOCK = new Set();
try { BLOCK = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data/blocked.json"), "utf8")).map((v) => String(v).toUpperCase())); } catch (e) {}
// Epäonnistuneiden hakujen autot edellisestä ajosta, ettei sivu tyhjene kiintiön loppuessa
let kept = 0;
// --recompute: lasketaan edellisen ajon autot uudelleen ilman API-hakuja (testaus ja laskentamuutokset)
if (RECOMPUTE) { try { const prev = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8")).cars || []; for (const c of prev) FAILED.add(c.make + "|" + c.model); } catch (e) {} }
if (!MOCK && !DISCOVER && !EBAY_SAMPLE) {
  try {
    const prev = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8")).cars || [];
    // Piilotetut (data/piilotetut.json) käsitellään kuten edellisen ajon autot: ne palaavat, kun lähde vahvistaa ne tai piilotus kytketään pois
    try { prev.push(...(JSON.parse(fs.readFileSync(path.join(ROOT, "data/piilotetut.json"), "utf8")).cars || [])); } catch (e) {}
    const have = new Set(raw.map((L) => (L.vehicle && L.vehicle.vin) || L.vin));
    // Säilytys (Patrik 23.12.2026): ilmoituksen ikä tai vahvistamatta jääminen ei koskaan poista autoa. Auto poistetaan vain, kun lähde osoittaa sen
    // myydyksi tai poistetuksi: kattava haku (ei katkennut sivurajaan) ei enää palauta sitä, tai eBayn ilmoitus on päättynyt.
    let gone = 0;
    for (const c of prev) {
      if (c.src === "fb") continue; // Facebook-autot tulevat aina tuoreina data/fbmp.json:sta (alla)
      const key = (c.make + "|" + c.model).toUpperCase(), isMC = c.src === "mc", z = c.mz || ZIPS[0];
      // Haku tehtiin ja onnistui, mutta auto ei enää löytynyt: myyty tai poistettu, ei säilytetä
      // eBay: osa (kategoria|merkki) haettiin loppuun eikä ilmoitusta löytynyt, eikä se odota tietokutsua → myyty tai poistettu
      const refreshed = RECOMPUTE ? false : c.src === "ebay" ? !!(EB && EB.done.has(c.es) && !EB.pending.has(c.ebayId)) : isMC && c.origin_country === "CA" ? c.priceCad > 0 && c.priceCad < (rajaCA.get(z) ?? 0) : isMC ? doneMC.has(key + "|" + z) && !partMC.has(key + "|" + z) : doneAD.has(key) && !partAD.has(key);
      if (have.has(c.vin)) continue;
      if (refreshed) { gone++; continue; }
      have.add(c.vin); kept++;
      const X1 = readX(c.vin);
      raw.push({ ...(X1.d ? { kuvaus: X1.d } : {}), ...(X1.t || X1.v ? { varusteet: { t: X1.t || [], v: X1.v || [] } } : {}), ...(c.kmTeksti ? { kmTeksti: true } : {}), vin: c.vin, createdAt: c.listedAt, seen: c.seen, mz: c.mz, ...(c.src === "mc" && c.origin_country === "CA" ? { origin_country: "CA", ...(c.titleStatus ? { titleStatus: c.titleStatus } : {}) } : {}), vehicle: { vin: c.vin, year: c.year, make: c.make, model: c.model, trim: c.trim, engine: c.engine, fuel: c.fuel === "Sähkö" ? "Electric" : c.fuel === "Hybridi" ? "Hybrid" : c.fuel === "Lataushybridi" ? "Plug-In Hybrid" : c.fuel === "Diesel" ? "Diesel" : "Gasoline", drivetrain: c.drivetrain, transmission: c.transmission, exteriorColor: c.color, interiorColor: c.interior },
        retailListing: { price: c.priceUsd, ...(c.priceCad ? { priceCad: c.priceCad } : {}), ...(c.kmRaaka ? { kmRaaka: c.kmRaaka } : {}), ...(c.alue ? { alue: c.alue } : {}), miles: c.kmt ? c.kmt.m : c.kmPuuttuu ? null : c.miles, ...(c.kmVahvistettu || (c.kmt && c.kmt.m === 0) ? { milesOk: true } : {}), state: c.state, city: c.city, primaryImage: c.img, photoCount: c.photos, photoList: c.photoList || readX(c.vin).p } , src: c.src, mcId: c.mcId, ...(c.ebayId ? { ebayId: c.ebayId, es: c.es, origin_country: c.origin_country, ebayUrl: c.ebayUrl, priceAt: c.priceAt } : {}), ...(c.ver ? { mx: { ver: c.ver } } : {}) });
    }
    console.log(`Edellisestä ajosta säilytetty ${kept}, poistettu myytynä ${gone}`);
  } catch (e) { console.error("Edelliset autot", e.message); }
}
// Facebook Marketplace -autot (tools/fetch-fbmp.mjs): yksityisten myyjien autot NY/NJ-alueelta.
// Kuvalinkit vanhenevat muutamassa päivässä: auto jätetään pois, kun pääkuvan linkki vanhenee alle vuorokauden päästä.
const fbExp = (u) => { const m = String(u || "").match(/[?&]oe=([0-9A-F]{8})/i); return m ? parseInt(m[1], 16) * 1000 : Infinity; };
const FBH = {}; // hp myyjän ilmoituksesta, kun VIN puuttuu
if (!MOCK && !DISCOVER && !EBAY_SAMPLE && S.fbMax > 0) {
  try {
    const F = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fbmp.json"), "utf8")).cars || [];
    let n = 0, exp = 0, dup = 0;
    const same = new Set(); // sama auto usein ilmoitettu useaan kertaan eri paikkakunnilta
    for (const f of F) {
      if (fbExp(f.img) < Date.now() + 864e5) { exp++; continue; }
      const sk = [f.year, f.make, f.model, f.miles, f.priceUsd].join("|");
      if (same.has(sk)) { dup++; continue; } same.add(sk);
      f.trim = String(f.trim || "").replace(new RegExp("^" + String(f.model).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b\\s*", "i"), "").trim();
      const photos = (f.photoList || []).filter((u) => fbExp(u) > Date.now() + 864e5);
      if (!f.vin && f.hp) FBH[f.id] = f.hp;
      raw.push({ vin: f.id, src: "fb", createdAt: f.listedAt, seen: (f.seen || "").slice(0, 10),
        vehicle: { vin: f.id, year: f.year, make: f.make, model: f.model, trim: f.trim, engine: f.engine, fuel: f.fuel, transmission: f.transmission, exteriorColor: f.color, interiorColor: f.interior },
        retailListing: { price: f.priceUsd, miles: f.miles, state: f.state, city: f.city, primaryImage: f.img, photoCount: photos.length, photoList: photos },
        fb: { id: f.fbId, title: f.titleStatus || "", seller: f.sellerType === "PRIVATE_SELLER" ? "private" : f.sellerType ? "dealer" : "", owners: f.owners, cond: f.condition, mpg: f.mpg, hp: f.hp, realVin: !!f.vin },
        fbx: { d: f.description || "", f: [...(f.features || []), ...(f.attrs || [])] }, otsikko: f.titleRaw || "", kuvaus: siivoaKuvaus(f.description || ""), ...(f.milesText ? { kmTeksti: true } : {}) });
      n++;
    }
    console.log(`Facebook Marketplace: ${n} ehdokasta, ${exp} pois vanhentuneiden kuvien takia, ${dup} tuplailmoitusta`);
  } catch (e) { console.error("Facebook-autot", e.message); }
}
// Puuttuva merkki VIN-koodin valmistajatunnuksesta (WMI, 3 ensimmäistä merkkiä). eBay jättää joskus Make-kentän tyhjäksi
// (esim. McLaren 720S, Ferrari Roma/SF90/Purosangue): ilman merkkiä auto ohitti sivun merkkisuodattimen (Patrik 16.12.2026).
const WMI_MAKE = { SBM: "McLaren", ZFF: "Ferrari", ZSG: "Ferrari", ZHW: "Lamborghini", ZPB: "Lamborghini", ZAM: "Maserati", ZN6: "Maserati", ZAR: "Alfa Romeo", ZAS: "Alfa Romeo",
  SAJ: "Jaguar", SAD: "Jaguar", SAL: "Land Rover", SCF: "Aston Martin", SCB: "Bentley", SJA: "Bentley", SCA: "Rolls-Royce", SLA: "Rolls-Royce", SCC: "Lotus", VF9: "Bugatti",
  WP0: "Porsche", WP1: "Porsche", WBA: "BMW", WBS: "BMW", WBY: "BMW", "5UX": "BMW", "5YM": "BMW", WDD: "Mercedes-Benz", W1K: "Mercedes-Benz", W1N: "Mercedes-Benz", "4JG": "Mercedes-Benz",
  WAU: "Audi", WUA: "Audi", WA1: "Audi", "5YJ": "Tesla", "7SA": "Tesla", "7G2": "Tesla", "1G1": "Chevrolet", "1GC": "Chevrolet", "1FA": "Ford", "1FT": "Ford", "1FM": "Ford",
  "1GY": "Cadillac", "1GT": "GMC", JTD: "Toyota", "5TF": "Toyota", "5TD": "Toyota", "1N4": "Nissan", "1N6": "Nissan" };
{
  let n = 0;
  for (const L of raw) {
    const v = L.vehicle; if (!v || String(v.make || "").trim()) continue;
    const mk = WMI_MAKE[String(v.vin || L.vin || "").slice(0, 3).toUpperCase()];
    if (mk) { v.make = mk; n++; }
  }
  if (n) console.log("Puuttuva merkki täydennetty VIN-koodista:", n);
}
// Mittaritarkistus: kerää saman VIN:n lukemat kaikista lähteistä ennen tuplien karsintaa, sitten MarketCheckin historia ja verkkohaku.
if (KMT.kaytossa && !DISCOVER) try {
  const day = today.toISOString().slice(0, 10), ryhma = new Map();
  for (const L of raw) {
    const v = L.vehicle || {}, vin = v.vin || L.vin;
    if (!onVin(vin)) continue;
    const { miles } = rawMiles(L, vin);
    if (!ryhma.has(vin)) ryhma.set(vin, []);
    ryhma.get(vin).push({ vin, src: L.src, year: +v.year, priceUsd: +(L.retailListing || {}).price || 0, miles, sailytetty: !!L.seen && L.src !== "fb", maa: L.origin_country });
  }
  const ehd = [];
  for (const [vin, l] of ryhma) {
    const c = l.find((x) => matala(x.miles, KMT)); // näytettävä rivi = ensimmäinen; riittää että jonkin lähteen lukema on matala
    if (!c) continue;
    const e = KM_TILA.v[vin] || (KM_TILA.v[vin] = {});
    e.n = day;
    for (const x of l) if (!x.sailytetty && x.miles !== null) lisaaLukema(e, { m: x.miles, l: alusta(x.src), u: "", pv: day });
    ehd.push(c);
  }
  // Epäilyttävimmät ensin: vanhat ja halvat, joita ei ole vielä tarkistettu
  const epaily = (c) => (kmRatkaisu({ ...c, lukemat: (KM_TILA.v[c.vin] || {}).h, today, cfg: KMT }) || {}).t === "v" ? 0 : 1;
  ehd.sort((a, b) => epaily(a) - epaily(b) || a.year - b.year || a.priceUsd - b.priceUsd);
  if (!MOCK && !EBAY_SAMPLE && !RECOMPUTE) {
    const n = await haeLukemat({ ehdokkaat: ehd, tila: KM_TILA, today, cfg: KMT, mcKey: MCKEY, braveKey: process.env.BRAVE_API_KEY || "",
      mcSaa: () => { if (EI_LAHDEHAKUJA || mcUsage.calls >= MC_MONTH_MAX || (mcUsage.km || 0) >= KMT.mcKutsujaKk) return false; mcUsage.calls++; mcUsage.km = (mcUsage.km || 0) + 1; return true; } });
    fs.writeFileSync(mcUsagePath, JSON.stringify(mcUsage));
    console.log(`Mittaritarkistus: ${ehd.length} autoa alle ${KMT.rajaKm} km, MarketCheck-historia ${n.mc}, verkkohaku ${n.web}${process.env.BRAVE_API_KEY ? "" : " (BRAVE_API_KEY puuttuu)"}, virheet ${n.virhe}`);
  }
  for (const [vin, e] of Object.entries(KM_TILA.v)) if (e.n && Date.now() - Date.parse(e.n) > 400 * 864e5) delete KM_TILA.v[vin];
  if (!MOCK && !EBAY_SAMPLE) fs.writeFileSync(kmTilaPath, JSON.stringify(KM_TILA));
} catch (e) { console.error("Mittaritarkistus:", e.message); }
let skipped = 0, common = 0;
// VIN-dekoodaus ennen laskentaa: valmistajan ilmoittama teho on tarkempi kuin rekisteristä arvattu
const VC = (!MOCK && !DISCOVER) ? await decodeVins(ROOT, raw.map((L) => (L.vehicle && L.vehicle.vin) || L.vin).filter((v) => /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(v || "")))) : {};
for (const k of Object.keys(FBH)) if (!VC[k]) VC[k] = { EngineHP: FBH[k] };
// Mopot, skootterit, moottoripyörät ja mönkijät pois heti hakuvaiheen jälkeen (Patrik 15.12.2026, scripts/mopo.mjs): kaikki lähteet (MarketCheck, auto.dev, eBay, Facebook, edellisen ajon säilytetyt).
{
  let n = 0;
  for (let i = raw.length - 1; i >= 0; i--) {
    const L = raw[i], v = L.vehicle || {}, d = VC[v.vin || L.vin] || {};
    if (onMopo({ make: v.make, model: v.model, trim: v.trim, body: d.BodyClass, vehicleType: d.VehicleType })) { raw.splice(i, 1); n++; }
  }
  console.log("Mopot, skootterit, moottoripyörät ja mönkijät hylätty hakuvaiheessa:", n);
}
// --ebay-mock: testiaineiston vPIC-kentät (teho, vetotapa, GVWR) VIN-dekooderin sijaan, jotta N1/N2-luokittelu testautuu ilman verkkoa
if (EBAY_MOCK) for (const x of JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/ebay-mock.json"), "utf8")).items) { const vin = (x.localizedAspects.find((a) => /^VIN/.test(a.name)) || {}).value; if (vin && x.vpic) VC[vin] = x.vpic; }
// CarSpecsAPI-kokonaismassat ennen laskentaa: jonoon mallit, joille välimuistissa ei vielä ole massaa (ei sähköautoja eikä EU/ETA-autoja,
// joilla on EU-CO2). vPIC ilman GVWR:ää ensin, sitten yleisimmät. Kaikki virheet ohitetaan: silloin käytetään config/kokonaismassa.json-taulukkoa.
// --mock ei hae verkosta (--mock --carspecs-mock = testiaineisto), --discover ja --ebay-sample eivät hae.
try {
  for (const L of raw) {
    const v = L.vehicle || {}, vin = v.vin || L.vin, vd = VC[vin] || {};
    if (!v.make || !v.model || fuelOf(v).ev || EU_EEA.test(String(L.origin_country || "").toUpperCase())) continue;
    CSP.want(v.make, v.model, +v.year, { trim: v.trim, prio: vd.GVWR ? 1 : 0 });
  }
  if (CARSPECS_MOCK) await CSP.refresh({ api: await carSpecsMockApi(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/carspecs-mock.json"), "utf8"))) });
  else if (!MOCK && !DISCOVER && !EBAY_SAMPLE) await CSP.refresh();
} catch (e) { console.error("CarSpecsAPI:", e.message); }
// Uuden mallin tiedonhakija (Patrik 15.12.2026): merkitään täysin uudet mallit (ei kokonaismassa-, RoRo- eikä EPA-testipainotaulukossa) ja jonotetaan
// fueleconomy.gov-täydennys malleille, joilla ei ole EPA-testipainoa eikä vPIC-painoluokkaa. Kaikki virheet ohitetaan (taulukot + korityypin oletus).
try {
  for (const L of raw) {
    const v = L.vehicle || {}, vin = v.vin || L.vin, vd = VC[vin] || {}, yr = +v.year;
    if (!v.make || !v.model || !yr) continue;
    const mk0 = up(v.make), models0 = veroModels(v.model);
    let etw0 = null; try { etw0 = etwLookup(ETW, mk0, [String(v.model), ...models0], yr); } catch (_) { etw0 = null; }
    const um = uusiMalli({ table: MASS, roro: RORO_MITAT, etw: etw0, make: mk0, models: [String(v.model), ...models0], year: yr });
    const k0 = mk0 + "|" + up(v.model) + "|" + yr;
    if (um.uusi && !NEWM.has(k0)) NEWM.set(k0, { make: v.make, model: String(v.model), year: yr, puuttuu: um.puuttuu, n: 0 });
    if (NEWM.has(k0)) NEWM.get(k0).n++;
    if (!etw0 && !vd.GVWR && !fuelOf(v).ev && !EU_EEA.test(String(L.origin_country || "").toUpperCase())) EPL.want(v.make, v.model, yr);
  }
  const live = !MOCK || EPA_LIVE_MOCK || !!(UM_CFG.epaLive && UM_CFG.epaLive.kaytossaMockissa);
  if (live && !DISCOVER && !EBAY_SAMPLE) {
    if (EPA_LIVE_MOCK) { const F0 = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/epa-live-mock.json"), "utf8")); await EPL.refresh({ api: async (u) => F0[u.replace(/^https:\/\/www\.fueleconomy\.gov\/ws\/rest\/vehicle/, "")] || { status: 404, json: null } }); }
    else await EPL.refresh();
  }
  console.log(`Uudet mallit (ei taulukoissa): ${NEWM.size} mallia/vuosimallia`);
} catch (e) { console.error("Uuden mallin tiedonhakija:", e.message); }
const FBX = {}; // Facebook-ilmoituksen kuvaus ja varusteet ilmoitussivulle (data/x)
const EURAW = new Map(); // harvinaiset autot, joille EU-verrokkia ei vielä ollut (lasketaan uudelleen eBay.de-haun jälkeen)
for (const L of raw) {
  const vin = (L.vehicle && L.vehicle.vin) || L.vin;
  if (!vin || seen.has(vin)) continue;
  if (BLOCK.has(String(vin).toUpperCase())) continue;
  seen.add(vin);
  let c = null;
  try { c = calc(L, fx); } catch (e) { console.error(vin, e.message); }
  if (!c) { skipped++; continue; }
  if (L.fbx) FBX[c.vin] = L.fbx;
  if (S.naytaVainKannattavat && c.saving <= 0) continue;
  c.rare = c.fleet < (S.yleinenRaja || 3000);
  cars.push(c); if (c._euKey) EURAW.set(c.vin, L);
}
// EU-verrokit (takaisinmaksumenetelmä, scripts/eu-market.mjs): harvinaiset mallit, joilla ei vielä ollut eBay.de-hintoja, haetaan nyt
// (30 pv jäähy / malli, yhteinen eBayn kiintiö) ja niiden autot lasketaan uudelleen. --mock ja --ebay-sample eivät hae verkosta.
if (!MOCK && !EBAY_SAMPLE && EU.queue.size) {
  try {
    await EU.refresh({ S });
    for (let i = 0; i < cars.length; i++) {
      const L = EURAW.get(cars[i].vin); if (!L) continue;
      let c = null; try { c = calc(L, fx); } catch (e) { console.error(cars[i].vin, e.message); }
      if (c && !c._euKey) { if (L.fbx) FBX[c.vin] = L.fbx; c.rare = c.fleet < (S.yleinenRaja || 3000); cars[i] = c; }
    }
  } catch (e) { console.error("EU-verrokit:", e.message); }
}
for (const c of cars) delete c._euKey;
// Hinta selvästi alle saman mallin ja vuosimallin muiden ilmoitusten: auto on todennäköisesti vaurioitunut (huutokauppa-auto).
// Terveeseen autoon verrattu Suomen hinta antaisi väärän säästön, joten vertailu jätetään pois ja autoon lisätään varoitus.
{
  const grp = {}; for (const c of cars) (grp[[c.make, c.model, c.year].join("|")] = grp[[c.make, c.model, c.year].join("|")] || []).push(c.priceUsd);
  const med = (a) => { const x = a.slice().sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
  for (const c of cars) {
    const g = grp[[c.make, c.model, c.year].join("|")];
    if (g.length >= 4 && c.priceUsd < (S.vaurioRaja || 0.6) * med(g)) {
      c.noCompare = true; c.fiPrice = null; c.saving = null; c.savingPct = null; c.sure = false; c.lowPrice = true;
      c.warnings = [...new Set([...(c.warnings || []), "Hinta on selvästi alle saman mallin muiden ilmoitusten. Auto voi olla vaurioitunut, joten Suomen hintaan ei verrata."])].slice(0, 4);
    }
  }
  // eBay ilman Clean Title -rajausta (Patrik 11.12.2026): Rebuilt / Salvage / Flood -autoa ei verrata ehjän auton Suomen hintaan
  // Facebook (Patrik 16.12.2026): title-tila kentästä fb.title tai ilmoitustekstistä ("rebuilt title", "salvage title"); tallennetaan titleStatus-kenttään, jotta sivun vauriovaroitus näkyy samoin kuin eBayssä
  for (const c of cars) if (!c.titleStatus && c.src === "fb") {
    const ft = c.fb && c.fb.title, tx = String((FBX[c.vin] && FBX[c.vin].d) || "") + " " + String(c.title || "");
    if (ft && /salvage|rebuil|reconstruct/i.test(ft)) c.titleStatus = /salvage/i.test(ft) ? "Salvage" : "Rebuilt";
    else if (/\b(salvage|rebuilt|reconstructed)\s+title\b|\b(salvage|rebuilt)\b/i.test(tx)) c.titleStatus = /salvage/i.test(tx) ? "Salvage" : "Rebuilt";
  }
  for (const c of cars) if (c.titleStatus && /salvage|rebuil|flood|lemon|reconstruct/i.test(c.titleStatus)) {
    c.noCompare = true; c.fiPrice = null; c.saving = null; c.savingPct = null; c.sure = false;
    c.warnings = [...new Set([...(c.warnings || []), "Autolla on USA:ssa " + c.titleStatus + " -title (vaurioitunut tai korjattu). Suomen hintaan ei verrata, ja kunto ja korjaukset tarkistetaan ennen ostoa."])].slice(0, 4);
  }
}
// Ei-rekisteröitävät (Patrik 13.12.2026, scripts/rekisterointi.mjs): vain varoitus kentässä eiRek. Autoa ei poisteta eikä hintaa, veroa tai hakuehtoja muuteta.
{
  let n = 0;
  for (const c of cars) {
    let r = null;
    try { r = eiRekisteroitava({ make: c.make, model: c.model, trim: c.trim, titleStatus: c.titleStatus || (c.fb && c.fb.title), text: FBX[c.vin] && FBX[c.vin].d, widthIn: c.mx && c.mx.wid }, EIREK); } catch (e) { r = null; }
    if (r) { c.eiRek = r; n++; } else delete c.eiRek;
  }
  console.log("Ei-rekisteröitävät (varoitus):", n);
}
// Hintakaranteeni S-04 (Patrik 15.12.2026): verotusarvon alaraja yli kerroin × ostohinta -> kenttä hintaTarkistus (kerroin). Vain merkintä: hintoja, veroja ja julkaisusääntöä ei muuteta; listings.js näyttää huomautuksen eikä nosta autoa etusivulle.
// 23.12.2026: karanteeniautot piilotetaan kokonaan julkisesta listauksesta (scripts/piilota.mjs, ennen data/listings.json -kirjoitusta); merkintä jää arkistoon.
{
  const K = (S && S.karanteeni) || {}; let n = 0;
  for (const c of cars) {
    const buy = c.priceUsd > 0 && c.fx > 0 ? c.priceUsd / c.fx : 0, vlo = c.autovero && c.autovero.VLo;
    const k = buy > 0 && vlo > 0 ? vlo / buy : 0;
    if (K.kaytossa !== false && k > (K.kerroin || 2.5)) { c.hintaTarkistus = Math.round(k * 10) / 10; n++; } else delete c.hintaTarkistus;
  }
  console.log("Hintakaranteeni (verotusarvo > " + (K.kerroin || 2.5) + " × ostohinta):", n);
}
// Julkaisusääntö (Patrik 7.12.2026, scripts/julkaisu.mjs): näytetään, jos loppuhinta <= Suomen vertailuhinta × 1,15
// TAI malli/sukupolvi on Suomessa harvinainen (< 2 000 kpl) tai Suomen vertailuhintaa ei ole. Syy tallennetaan kenttään julkaisusyy.
// Ajetaan vaurioepäilyn jälkeen, koska se poistaa vertailuhinnan. naytaKaikki: true ohittaa säännön (vain vianetsintään).
{
  const J = S.julkaisu || {}, why = {};
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i];
    { const d = VC[c.vin] || {}; c.mopo = onMopo({ make: c.make, model: c.model, trim: c.trim, body: d.BodyClass, vehicleType: d.VehicleType }); if (!c.mopo) delete c.mopo; }
    c.julkaisuKpl = fleetGen(c);
    c.julkaisusyy = julkaisuSyy(c, J);
    why[c.julkaisusyy || "ei julkaista"] = (why[c.julkaisusyy || "ei julkaista"] || 0) + 1;
    if (!c.julkaisusyy && !DISCOVER && !EBAY_SAMPLE && !S.naytaKaikki) { cars.splice(i, 1); common++; }
  }
  console.log("Julkaisusyyt:", JSON.stringify(why));
}
cars.sort((a, b) => (b.saving ?? -1e9) - (a.saving ?? -1e9));
// Koostumus: halvempia vähintään tavoiteosuus, loput harvinaisimmista
let total = cars.length;
if (!DISCOVER && S.halvempienOsuus > 0) {
  const good = cars.filter((c) => c.saving > 0), rest = cars.filter((c) => !(c.saving > 0)).sort((a, b) => a.fleet - b.fleet || a.total.mid - b.total.mid);
  const maxRest = Math.floor(good.length * (1 - S.halvempienOsuus) / S.halvempienOsuus);
  // Muut autot tasaisesti eri malleista: harvinaisin malli ensin, yksi auto per malli kierroksittain
  const groups = {}; for (const c of rest) { const k = c.make + "|" + c.model; (groups[k] = groups[k] || []).push(c); }
  const order = Object.values(groups).sort((a, b) => a[0].fleet - b[0].fleet), pick = [];
  for (let i = 0; pick.length < maxRest && order.some((g) => g.length > i); i++) for (const g of order) if (g[i] && pick.length < maxRest) pick.push(g[i]);
  cars.length = 0; cars.push(...good, ...pick);
}
// Tekniset lisätiedot VIN-numerosta (ilmainen NHTSA-dekooderi, ei kuluta auto.devin kiintiötä)
if (!MOCK && !DISCOVER) {
  const vc = VC;
  for (const c of cars) {
    const d = vc[c.vin] || {};
    c.spec = specFi(d, { co2: c.autovero && c.autovero.co2, co2lo: c.autovero && c.autovero.co2lo, co2hi: c.autovero && c.autovero.co2hi, cons: c.autovero && c.autovero.cons, econs: c.autovero && c.autovero.econs, fuel: c.fuel, mx: c.mx });
    delete c.mx;
    c.equip = equipFi(d);
    if (d.EngineHP && !c.hp) c.hp = Math.round(+d.EngineHP);
    if (d.BodyClass) c.body = (c.spec.find((x) => x[0] === "Korimalli") || [])[1];
    { // Kaksiovinen sedan on coupé
      const bi = c.spec.findIndex((x) => x[0] === "Korimalli"), dr = (c.spec.find((x) => x[0] === "Ovet") || [])[1];
      if (bi >= 0 && c.spec[bi][1] === "Sedan" && +dr === 2) { c.spec[bi][1] = "Coupé"; c.body = "Coupé"; }
    }
  }}
// Liikennemäärä kahdella tasolla (Patrik 14.12.2026): Koko malli (perusmalli) ja Sama malli (versio, aina <= koko malli)
if (!MOCK && !DISCOVER) {
  for (const c of cars) {
    // Koko malli = perusmallin kaikki versiot; Sama malli = versio. Tunnistamaton teksti -> null ("Ei tiedossa"), ei löydy -> 0 kpl.
    const base = perusOf(c);
    c.perusMalli = base || null;
    c.fleetModel = fleetKoko(c, base);
    c.fleet = samaMalliKpl(fleetDetail(c, base), c.fleetModel);
    c.gen = genOf(c);
  }
}
// Suomen markkinahinnat Nettiautosta (sama malli, käyttövoima, teho, vuosi ja km lähellä): näytetään ilmoitussivulla
if (!DISCOVER) {
  const NA = loadNettiauto(ROOT);
  for (const c of cars) { const m = fiMarket(NA, c, NA_ALV); if (m) c.fiMkt = m; else delete c.fiMkt; } // ulkomaiset muunnetaan auton veroprosentilla (c.autovero.p)
}
// Facebook-autoista sivulle vain Suomeen tuotuna kannattavimmat: kokonaishinta alle Suomen hintatason (Arvo Suomessa)
// ja alle Nettiauton saman mallin mediaanin, jos se tiedetään. Enintään fbMax autoa, suurin säästö ensin.
if (!DISCOVER) {
  // Yli fbMaxSavingPct %:n säästö on lähes aina virhe (esim. väärä vuosimalli tai huijausilmoitus), joten ne jätetään pois.
  // Järjestys (Patrik 5.12.: määrä tärkein, clean title ensisijainen): 1) Suomea halvemmat clean title, 2) Suomea halvemmat title tuntematon,
  // 3) muut clean title lähimpänä Suomen hintaa, 4) muut. Varmat ennen epävarmoja. Enintään fbMax.
  const minPct = S.fbMinSavingPct ?? 0, maxPct = S.fbMaxSavingPct ?? 35;
  const good = (c) => c.saving != null && c.savingPct >= minPct && !(c.fiMkt && c.fiMkt.n >= 3 && c.total.mid > c.fiMkt.med);
  // Auton hinta alle fbMinArvoPct %:n Verohallinnon arvion alarajasta on lähes aina käsiraha, kuukausierä tai huijaus (esim. 2025 Cayenne 8 995 $).
  const minArvo = (S.fbMinArvoPct ?? 25) / 100;
  const priceOk = (c) => !(c.autovero && c.autovero.VLo > 0) || c.priceUsd / c.fx >= minArvo * c.autovero.VLo;
  const sane = (c) => priceOk(c) && (c.saving == null || c.savingPct <= maxPct);
  const rank = (c) => (good(c) ? 0 : 2) + (c.fb && c.fb.title === "CLEAN" ? 0 : 1);
  const fb = cars.filter((c) => c.src === "fb" && sane(c) && (S.fbFill !== false || good(c)));
  const keep = new Set(fb.sort((a, b) => rank(a) - rank(b) || (a.confidence === "matala") - (b.confidence === "matala") || (b.savingPct ?? -999) - (a.savingPct ?? -999)).slice(0, S.fbMax || 0));
  const all = cars.length; for (let i = cars.length - 1; i >= 0; i--) if (cars[i].src === "fb" && !keep.has(cars[i])) cars.splice(i, 1);
  const kk = [...keep]; if (fb.length) console.log(`Facebook-autoja sivulle ${keep.size}: Suomea halvempia ${kk.filter(good).length}, clean title ${kk.filter((c) => c.fb && c.fb.title === "CLEAN").length}; pois ${all - cars.length}`);
}
{ const n = yhtenaistaMerkit(cars); if (n) console.log("Merkin kirjoitusasu yhtenäistetty:", n, "autoa"); }
const ebayInfo = EB ? { rows: EB.rows.length, shown: cars.filter((c) => c.src === "ebay").length, calls: EB.calls, done: EB.done.size, slices: EB.stats.slices, pending: EB.pending.size, stop: EB.stop || "", filtered: EB.stats.filtered } : null;
// Piilotus (Patrik 23.12.2026, scripts/piilota.mjs): karanteeni ja pääkuvaton. Ikä ei piilota. Vasta data/x-kirjoituksen jälkeen, jotta lisätiedot säilyvät.
if (!DISCOVER && !EBAY_SAMPLE) {
  const hid = [], why = {};
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i], syy = piilotusSyy(c, S, today);
    if (!syy) continue;
    const { spec, fiMkt, ...rivi } = c; // lasketaan joka ajossa uudelleen, ei arkistoida
    why[syy] = (why[syy] || 0) + 1; hid.push({ ...rivi, piilotettu: syy }); cars.splice(i, 1);
  }
  if (!MOCK) fs.writeFileSync(path.join(ROOT, "data/piilotetut.json"), JSON.stringify({ updated: today.toISOString(), count: hid.length, syyt: why, cars: hid }));
  console.log("Piilotettu julkisesta listauksesta:", hid.length, JSON.stringify(why));
}
const out = { updated: today.toISOString(), fx, fxT, mock: MOCK, count: cars.length, keptFromPrevious: kept, failedSearches: [...FAILED], scanned: total, limit: LIMIT, skipped, common, searches: counts, ...(ebayInfo ? { ebay: ebayInfo } : {}), cars };
// --ebay-sample: pieni oikea eBay-erä lasketaan koko putken läpi, mutta tulos menee vain data/ebay-test.json-tiedostoon
if (EBAY_SAMPLE) {
  const brief = cars.map((c) => ({ ebayId: c.ebayId, title: c.title, vin: c.vin, state: c.state, miles: c.miles, priceUsd: c.priceUsd, origin_country: c.origin_country,
    kw: c.autovero && c.autovero.kw, co2: c.autovero && c.autovero.co2, vero: c.rows && c.rows.tax, luokka: c.vc ? c.vc.def : "M1",
    rivit: c.rows, total: c.total, fiPrice: c.fiPrice, saving: c.saving, julkaisusyy: c.julkaisusyy, julkaisuKpl: c.julkaisuKpl, confidence: c.confidence, warnings: c.warnings }));
  fs.writeFileSync(path.join(ROOT, "data/ebay-test.json"), JSON.stringify({ at: today.toISOString(), fx, ebay: ebayInfo, skipped, cars: brief }, null, 1));
  console.log("eBay-testierä:", cars.length, "autoa laskettu,", skipped, "ohitettu → data/ebay-test.json"); process.exit(0);
}
if (DISCOVER) {
  const by = {};
  for (const c of cars) { const k = c.make + " " + c.model; (by[k] = by[k] || []).push(c); }
  const med = (a) => { const x = a.slice().sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : null; };
  const rows = Q.map((q) => {
    const k = Object.keys(by).find((x) => x.toLowerCase() === (q.make + " " + q.model).toLowerCase()) || (q.make + " " + q.model);
    const cs = by[k] || [], cmp = cs.filter((c) => c.saving != null);
    return { malli: q.make + " " + q.model, haettu: counts[q.make + " " + q.model + " " + DQ.state] || 0, laskettu: cs.length,
      suomessa: cs.length ? cs[0].fleet : null, vertailtavia: cmp.length,
      halvempia: cmp.filter((c) => c.saving > 0).length, varmasti: cs.filter((c) => c.sure).length,
      osuusHalvempia: cmp.length ? Math.round(cmp.filter((c) => c.saving > 0).length / cmp.length * 100) : null,
      eroMediaani: med(cmp.map((c) => c.saving)), hintaUsdMediaani: med(cs.map((c) => c.priceUsd)), loppuhintaMediaani: med(cs.map((c) => c.total.mid)) };
  }).sort((a, b) => (b.osuusHalvempia ?? -1) - (a.osuusHalvempia ?? -1));
  fs.writeFileSync(path.join(ROOT, "data/discover.json"), JSON.stringify({ updated: today.toISOString(), state: DQ.state, rows }, null, 1));
  console.log("Kartoitus valmis"); process.exit(0);
}
// MarketCheckin ilmoituksen lisätiedot (varusteet, lisävarusteet, paketit, uushinta). Yksi haku per auto, joten haetaan
// ensin Suomea halvimmat autot ja muistetaan tulos (data/mc_extra.json), ettei samaa autoa haeta uudestaan.
const extraPath = path.join(ROOT, "data/mc_extra.json");
let EX = {}; try { EX = JSON.parse(fs.readFileSync(extraPath, "utf8")); } catch (e) {}
if (!MOCK && !DISCOVER && !RECOMPUTE && !EI_LAHDEHAKUJA && MCKEY) {
  const per = S.marketcheckExtraPerRun || 20;
  // Ensin autot ilman lisätietoja, sitten ne, joilta puuttuu vielä myyjän kommentti (s, lisätty 15.12.2026); sama kutsukatto / ajo (ei lisäkuluja)
  const bySave = (a, b) => (b.saving ?? -1e9) - (a.saving ?? -1e9);
  const todo = [...cars.filter((c) => c.mcId && c.origin_country !== "CA" && !EX[c.vin]).sort(bySave), ...cars.filter((c) => c.mcId && c.origin_country !== "CA" && EX[c.vin] && EX[c.vin].s === undefined).sort(bySave)].slice(0, per);
  let got = 0;
  for (const c of todo) {
    if (mcUsage.calls >= mcHakuKatto()) break;
    await new Promise((r) => setTimeout(r, 400));
    mcUsage.calls++;
    try {
      const res = await fetch("https://api.marketcheck.com/v2/listing/car/" + encodeURIComponent(c.mcId) + "?api_key=" + MCKEY, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) { console.error("MC extra HTTP", res.status, c.vin); continue; }
      const j = await res.json(), e = j.extra || {}, b = j.build || {};
      // arvot voivat olla tekstiä tai olioita ({name, description, category...}) -> otetaan luettava teksti
      const txt = (x) => (x && typeof x === "object" ? (x.name || x.description || x.feature || x.title || Object.values(x).filter((v) => typeof v === "string").join(" – ")) : x);
      const arr = (a) => (Array.isArray(a) ? a.map((x) => String(txt(x) || "").trim()).filter((t) => t && t !== "[object Object]") : []);
      EX[c.vin] = { o: arr(e.options), f: arr(e.features), p: arr(e.options_packages), h: arr(e.high_value_features), msrp: j.msrp || null,
        s: siivoaKuvaus(j.seller_comments || e.seller_comments || j.description || e.description || ""),
        mpg: b.city_mpg || b.highway_mpg ? [b.city_mpg || null, b.highway_mpg || null] : null, t: today.toISOString().slice(0, 10) };
      got++;
    } catch (err) { console.error("MC extra", c.vin, err.message); }
  }
  fs.writeFileSync(mcUsagePath, JSON.stringify(mcUsage));
  console.log("MarketCheck lisätiedot haettu", got, "autolle; muistissa", Object.keys(EX).length, "· haut kuussa", mcUsage.calls);
}
fs.writeFileSync(extraPath, JSON.stringify(EX));
// Kuvalista ja lisätiedot omiin tiedostoihin; listaan vain merkintä niiden olemassaolosta
const RIK = { n: 0, km: 0, kmTeksti: 0, kuvaus: 0, turva: 0, varuste: 0, jokin: 0 }; // rikastuksen kattavuus (autoja, joilla mittarilukema / kuvaus / varusteet)
if (!DISCOVER) {
  const xd = path.join(ROOT, "data/x");
  fs.rmSync(xd, { recursive: true, force: true }); fs.mkdirSync(xd, { recursive: true });
  for (const c of cars) {
    // ilmoitussivun raskaat tiedot omaan tiedostoon; listaan jää vain kortteihin ja suodattimiin tarvittava
    const x = { a: c.autovero, r: c.rows, w: c.warnings || [], q: c.equip || [] };
    // Mittaritarkistus: lähde-URL ilmoituksen metatietoihin (data/x), listaan vain tila, ilmoitettu lukema ja lähde
    if (c._kmt) { x.kmt = c._kmt; c.kmt = { t: c._kmt.t, m: c._kmt.m, ...(c._kmt.l ? { l: c._kmt.l } : {}), ...(c._kmt.tm ? { tm: c._kmt.tm } : {}) }; delete c._kmt; }
    if (c.tietolahde) { x.tl = c.tietolahde; if (c.tietolahde.oletuksella) c.od = c.tietolahde.oletuksella; if (c.tietolahde.uusiMalli) c.um = 1; delete c.tietolahde; } // listaan vain od (oletuksella) ja um (uusi malli)
    // Myyjän kuvaus sekä turvallisuus- ja lisävarustelista suomeksi (Patrik 15.12.2026). Lähteet: vPIC (vakiovarusteet), eBay Item Specifics, MarketCheck extra,
    // Facebookin varustelista, ilmoitusteksti ja otsikko. Kaikki emojittomia.
    const ex0 = EX[c.vin] || {}, kuv = c._kuv || ex0.s || "";
    const itemsV = [...(ex0.o || []), ...(ex0.f || []), ...(ex0.p || []), ...(ex0.h || []), ...((FBX[c.vin] && FBX[c.vin].f) || []), c.drivetrain || ""];
    const VL = varusteListat({ vpic: c.equip, valmis: c._var, items: itemsV, text: kuv + "\n" + c.title });
    if (kuv) x.d = kuv; if (VL.t.length) x.t = VL.t; if (VL.v.length) x.v = VL.v;
    RIK.n++; if (!c.kmPuuttuu) RIK.km++; if (c.kmTeksti) RIK.kmTeksti++; if (kuv) RIK.kuvaus++; if (VL.t.length) RIK.turva++; if (VL.v.length) RIK.varuste++; if (kuv || VL.t.length || VL.v.length) RIK.jokin++;
    delete c._kuv; delete c._var;
    if (c.vc) { if (c.vc.def === "N2" || (c.vc.duty && c.vc.duty.n2)) c.n2 = 1; x.vc = c.vc; delete c.vc; } // n2 = rekisteröintiluokka N2 (autovero 0 €): audit-botti ei varoita 0 % verosta (16.12.2026)
    if (c.photoList && c.photoList.length) x.p = c.photoList;
    if (EX[c.vin]) x.e = EX[c.vin];
    if (FBX[c.vin]) { if (FBX[c.vin].f.length) x.e = { f: FBX[c.vin].f }; }
    delete c.photoList; delete c.warnings; delete c.equip;
    const A = c.autovero || {};
    c.autovero = { avg: A.avg, VLo: A.VLo, VHi: A.VHi };
    c.rows = { tax: c.rows && c.rows.tax };
    fs.writeFileSync(path.join(xd, c.vin + ".json"), JSON.stringify(x)); c.px = 1; if (x.e) c.hx = 1;
  }
}
out.rikastus = { ...RIK, paiva: today.toISOString().slice(0, 10) };
console.log(`Rikastus: ${RIK.n} autoa, mittarilukema ${RIK.km} (tekstistä poimittu ${RIK.kmTeksti}), myyjän kuvaus ${RIK.kuvaus}, turvallisuusvarusteet ${RIK.turva}, lisävarusteet ${RIK.varuste}, jokin näistä ${RIK.jokin}`);
// Täysin uudet mallit (Patrik 15.12.2026): lista Nettiauton pikahakua (tools/fetch-nettiauto.mjs --uudet, ensimmäisenä) ja audit-bottia varten. Pieni tiedosto, ei kirjoiteta mock-ajoissa.
if (!MOCK && !DISCOVER && !EBAY_SAMPLE && (UM_CFG.uudetMallit || {}).paalla !== false) try {
  const up0 = path.join(ROOT, "data/uudet_mallit.json"); let prev = {}; try { prev = JSON.parse(fs.readFileSync(up0, "utf8")); } catch (e) {}
  const ed = new Map((prev.mallit || []).map((m) => [up(m.make) + "|" + up(m.model) + "|" + m.year, m.first]));
  const day = today.toISOString().slice(0, 10);
  const shown = new Set(cars.map((c) => up(c.make) + "|" + up(c.model) + "|" + c.year));
  const lst = [...NEWM.entries()].filter(([k]) => shown.has(k)).map(([k, m]) => ({ make: m.make, model: m.model, year: m.year, n: m.n, puuttuu: m.puuttuu, first: ed.get(k) || day }))
    .sort((a, b) => b.n - a.n).slice(0, (UM_CFG.uudetMallit || {}).maxListaMallia || 200);
  fs.writeFileSync(up0, JSON.stringify({ updated: day, mallit: lst }));
  console.log("Uudet mallit tallennettu (data/uudet_mallit.json):", lst.length);
} catch (e) { console.error("data/uudet_mallit.json:", e.message); }
fs.writeFileSync(path.join(ROOT, "data/listings.json"), JSON.stringify(out));
console.log("Valmis:", cars.length, "autoa,", skipped, "ohitettu,", common, "pois julkaisusäännön takia (yli +15 % eikä harvinainen)");
