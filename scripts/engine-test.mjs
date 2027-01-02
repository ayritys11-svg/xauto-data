// Laskentamoottorin regressiotesti: ajaa calc.js:n moottorin (engine.mjs) kiinteillä syötteillä ja vertaa
// tuloksia tallennettuun tulokseen tests/engine-golden.json. Aja aina calc.js/calc-data.js/calc-co2.js/calc-vero.js-muutosten jälkeen.
//   node scripts/engine-test.mjs           -> vertaa (exit 1 jos ero)
//   node scripts/engine-test.mjs --update  -> tallentaa uuden vertailutuloksen (vain kun kaavaa on tarkoituksella muutettu)
//   node scripts/engine-test.mjs --update-price -> tallentaa vain hintaerittelyn (tests/price-golden.json)
//   node scripts/engine-test.mjs --price-table  -> tulostaa USA-autojen hintaerittelyn taulukkona tarkistusta varten
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const RD = Date, T0 = RD.parse("2026-12-07T12:00:00Z"); // päivä kiinnitetty: arvio riippuu tämän päivän päivämäärästä
globalThis.Date = class extends RD { constructor(...a) { super(...(a.length ? a : [T0])); } static now() { return T0; } };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { loadEngine } = await import("./engine.mjs");
const X = loadEngine(ROOT), M = X.M();
const CARS = [
  ["TOYOTA", "RAV4 HYBRID", 131, "2021-04-13", "HB"], ["FORD", "MUSTANG", 336, "2019-05-01", "B"], ["FORD", "F150", 298, "2018-10-10", "B"],
  ["RAM", "1500", 295, "2020-03-01", "B"], ["TESLA", "MODEL Y", 378, "2023-09-01", "E"], ["VOLKSWAGEN", "GOLF", 85, "2016-02-01", "B"],
  ["DODGE", "CHALLENGER", 280, "2015-06-01", "B"], ["CHEVROLET", "CORVETTE", 370, "2021-08-01", "B"], ["BMW", "X5", 195, "2012-05-01", "D"],
  ["VOLVO", "V70", 120, "2005-03-15", "D"], ["MERCEDES-BENZ", "E 300", 180, "2001-06-01", "B"], ["JEEP", "WRANGLER", 209, "2019-07-01", "B"],
];
const out = [];
for (const [mk, md, kw, reg, fu] of CARS) {
  const W = reg >= "2018-09-01";
  for (const co2 of [0, 150, 250]) { out.push(M.rate(reg, co2, W, false)); out.push(M.estimate({ reg, co2, wltp: W, ev: false, make: mk, model: md, kw, km: 60000, fu })); }
  out.push(M.estimate({ reg, co2: 100, wltp: W, ev: fu === "E", make: mk, model: md, kw, km: 30000, price: 30000 }));
  out.push(X.anP(mk, md, kw, reg), X.sameCar(mk, md, kw, reg), X.empP(mk, md, kw, reg), X.epaLookup(mk, md, reg, 0), X.lookupCo2(mk, md, kw, reg, fu, 0), X.anResolve(mk, md, kw));
}
// 2) Kultainen testipaketti: USA-autojen koko hintaerittely (scripts/price.mjs + mods.mjs + vehicle-class.mjs) kiinteillä syötteillä.
//    Luvut tarkistettu käsin CLAUDE.md:n sääntöjä vasten 7.12.2026. Vertailu: tests/price-golden.json.
//    Tulli 7.12.2026 (Patrik): aina ilman alkuperäetuutta, N2 22 %. USA-valmisteisille (VIN 1/4/5, ei vPIC-tietoa testissä) usSave = mahdollinen
//    säästö alkuperätodistuksella (tulli + ALV tullista), ei vähennetä hinnasta.
const { priceBreakdown } = await import("./price.mjs");
const { vehicleFacts } = await import("./vehicle-class.mjs");
const S = JSON.parse(fs.readFileSync(path.join(ROOT, "config/settings.json"), "utf8")), FX = 1.10;
// [nimi, vin, osavaltio, vuosi, merkki, malli, varustelu, USD, kW, CO2 g/km, käyttövoima, ilmoitusteksti, vPIC {GVWR, BodyClass, DisplacementL, CabType, BedLengthIN, WheelBaseShort}]
const PU = (gvwr, l, cab, bed, wb) => ({ GVWR: gvwr, BodyClass: "Pickup", DisplacementL: l, CabType: cab, BedLengthIN: bed, WheelBaseShort: wb });
const C2 = "Class 2E: 6,001 - 7,000 lb (2,722 - 3,175 kg)", C3 = "Class 3: 10,001 - 14,000 lb (4,536 - 6,350 kg)";
const USA = [
  ["F-150 5.0 V8 Lariat", "1FTEW1E53KFA00001", "NJ", 2019, "FORD", "F150", "Lariat SuperCrew 5.0L V8", 38000, 295, 330, "B", "", PU(C2, 5.0, "Crew Cab", 66.5, 145)],
  ["F-150 King Ranch (huippuvarustelu)", "1FTFW1E8XMFA00002", "NY", 2021, "FORD", "F150", "King Ranch", 52000, 298, 300, "B", "", PU(C2, 3.5, "Crew Cab", 66.5, 145)],
  ["RAM 2500 Cummins N2 > 3 500 kg", "3C6UR5DL5LG000003", "TX", 2020, "RAM", "2500", "Laramie Crew Cab 6.7L Cummins", 48000, 276, 380, "D", "", PU(C3, 6.7, "Crew Cab", 76.3, 149)],
  ["Dodge Challenger 2018 R/T V8", "2C3CDZBT8JH000004", "NJ", 2018, "DODGE", "CHALLENGER", "R/T 5.7L V8", 26000, 278, 320, "B", "", {}],
  ["Ford Mustang GT 2019", "1FA6P8CF4K5000005", "FL", 2019, "FORD", "MUSTANG", "GT 5.0L V8", 30000, 336, 290, "B", "", {}],
  ["Ford Mustang GT 2024", "1FA6P8CF2R5000006", "GA", 2024, "FORD", "MUSTANG", "GT", 45000, 358, 300, "B", "", {}],
  ["Jeep Grand Cherokee 4xe", "1C4RJYB60N8000007", "NJ", 2022, "JEEP", "GRAND CHEROKEE", "4xe Trailhawk", 42000, 280, 60, "HB", "", {}],
  ["RAM 1500 viritetty + lift kit", "1C6SRFFT5LN000008", "TX", 2020, "RAM", "1500", "Rebel Crew Cab 5.7L Hemi", 36000, 295, 300, "B", "6 inch lift kit, tuned, 35s", PU(C2, 5.7, "Crew Cab", 67.4, 144.5)],
  ["Chevrolet Corvette C8", "1G1YB2D48M5000009", "FL", 2021, "CHEVROLET", "CORVETTE", "Stingray 1LT", 62000, 370, 290, "B", "", {}],
  ["Ford Bronco 2.7", "1FMEE5DP4NL000010", "NY", 2022, "FORD", "BRONCO", "Badlands", 44000, 246, 290, "B", "", {}],
  ["Jeep Wrangler JL Rubicon", "1C4HJXFG1LW000011", "NJ", 2020, "JEEP", "WRANGLER", "Unlimited Rubicon", 35000, 209, 290, "B", "", {}],
  ["Dodge Charger 2012 (2014 ja vanhempi)", "2C3CDXCT6CH000012", "NJ", 2012, "DODGE", "CHARGER", "R/T 5.7L V8", 12000, 276, 280, "B", "", {}],
  ["Chevrolet Tahoe 2006 (pre-2008)", "1GNEK13Z36R000013", "PA", 2006, "CHEVROLET", "TAHOE", "LT 5.3L V8", 9000, 239, 330, "B", "", {}],
  ["Ford Mustang GT 1999 (pre-2001)", "1FAFP42X3XF000014", "NJ", 1999, "FORD", "MUSTANG", "GT 4.6L V8", 9000, 194, 300, "B", "", {}],
  ["Tesla Model 3 (BEV)", "5YJ3E1EA6PF000015", "CA", 2023, "TESLA", "MODEL 3", "Long Range AWD", 30000, 324, 0, "E", "", {}],
  // Vanhat autot (14.12.2026): Verohallinnon ikäluokkataulukko (vähintään 4 l / koko tuntematon: <= 1992 25 %, 1993–1997 26 %), ikäpolynomin rajaus, yläraja 50 %
  ["Land Rover Defender 1979 (ikäluokka <= 1992)", "SALLDVAD7XA000016", "NJ", 1979, "LAND ROVER", "DEFENDER", "", 35000, 57, 0, "B", "", {}],
  ["Land Rover Defender 90 1994 (ikäluokka 1993–1997)", "SALLDVAD9RA000017", "NJ", 1994, "LAND ROVER", "DEFENDER 90", "", 55000, 83, 0, "D", "", {}],
  ["Land Rover Defender 1997 (ikäluokka 1993–1997)", "SALLDVAD1VA000018", "NJ", 1997, "LAND ROVER", "DEFENDER", "", 45000, 83, 0, "D", "", {}],
  ["Ford Mustang LX 1993 (ikäluokka 1993–1997)", "1FACP41E5PF000019", "FL", 1993, "FORD", "MUSTANG", "LX 5.0", 12000, 168, 0, "B", "", {}],
];
// RAM-autot haetaan ilmoituksen nimellä (RAM 1500): calc-vero.js etsii itse myös Verohallinnon nimen DODGE "RAM 1500" (veroNames).
// Verohallinnon ohje (Patrik 9.12.2026, scripts/verotusarvo.mjs): USA-autolla ei ole EU-CO2:ta → CO2 ja veroprosentti kokonaismassasta ja
// käyttövoimasta (taxCo2: vPIC GVWR, muuten config/kokonaismassa.json). Taulukon CO2-sarake (EPA-tyyppinen arvo) jää vain vertailuksi.
// Harvinaiset (ei päätöksiä tai < 10 päätöstä / hajonta ≥ 0,2): takaisinmaksumenetelmä EU-verrokeista (tests/fixtures/eu-market-mock.json:
// Bronco 2022 eBay.de) tai tuontikustannuspohjainen arvio (rareValue, sama koodi kuin yöajossa). Yöajon lisäehdot (fleet, tier1b, Nettiauto) eivät ole mukana.
const { taxCo2, carbEstimate, optionsAllowed, takaisinmaksu, euValue, rareValue, tuontiArvo } = await import("./verotusarvo.mjs");
const { loadEuMarket } = await import("./eu-market.mjs");
const MASS = JSON.parse(fs.readFileSync(path.join(ROOT, "config/kokonaismassa.json"), "utf8"));
const EUF = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/eu-market-mock.json"), "utf8"));
const EUT = await (async () => { const os = await import("node:os"), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "eut-"));
  fs.mkdirSync(path.join(tmp, "config")); fs.mkdirSync(path.join(tmp, "data")); fs.writeFileSync(path.join(tmp, "config/eu-verrokit.json"), JSON.stringify(EUF.config));
  const E = loadEuMarket(tmp, { now: new RD("2026-12-09T12:00:00Z") }); E.get("FORD", "BRONCO", 2022);
  await E.refresh({ api: async (u) => ({ status: 200, json: EUF.ebayDe[new URL(u).searchParams.get("q")] || { itemSummaries: [] } }), log: () => {} });
  fs.rmSync(tmp, { recursive: true, force: true }); return E; })();
const price = [];
for (const [name, vin, st, year, mk, md, trim, usd, kw, co2, fu, txt, vp] of USA) {
  const reg = (year - 1) + "-10-01", W = reg >= "2018-09-01", ev = fu === "E";
  const VF = vehicleFacts(vp, { make: mk, model: md, trim, title: trim });
  // CO2 ja veroprosentti: sähköauto 0 g/km; muut kokonaismassasta (USA-auto, ei EY-tyyppihyväksyntää). Ennen 2008: vertailuvero (oldRate, TC = null).
  const TC = ev ? null : taxCo2({ X, M, make: mk, models: [md], kw, reg, ptype: fu, cc: 0, VF, year, body: vp.BodyClass, origin: "US", table: MASS });
  const co2u = ev ? 0 : TC ? TC.co2 : co2, Wu = TC ? false : W;
  const r = M.rate(reg, co2u, Wu, ev), e = M.estimate({ reg, co2: co2u, wltp: Wu, ev, make: mk, model: md, kw, km: 60000, fu, my: year });
  const p = r ? r.p : e.p, pA = TC ? TC.pA : [p, p];
  const car = usd / FX, ship = S.lansiosavaltiot.includes(st) ? S.kuljetus.lansi : S.kuljetus.ita;
  // Verotusarvo: päätökset, harvinaisille takaisinmaksu (EU) tai tuontihinta (rareValue)
  let V = e.V, VLo = e.VLow, VHi = e.VHigh, method = p === 0 ? "Ei autoveroa (0 %)" : e.error ? "" : "Verohallinnon päätökset (" + (e.n || 0) + ")", eu = null;
  if (p > 0 && (e.error || !(e.V > 0) || (e.n || 0) < 10 || (e.s || 0) >= 0.2)) {
    const T = tuontiArvo({ S, carE: car, shipE: ship, p }), ok = !e.error && e.V > 0, few = (e.n || 0) < 10;
    eu = EUT.get(mk, md, year); const EV = euValue(eu, p, S.alv);
    const R = rareValue({ best: ok ? { V: e.V, n: e.n } : null, few, s1: Math.max(e.s || 0, few ? 0.3 : 0.15), EV, eu, VI: T.VI, SI: T.SI });
    V = R.V; VLo = R.VLow; VHi = R.VHigh; method = R.label;
  }
  const pLo = Math.min(p, pA[0]), pHi = Math.max(p, pA[1]), tax = ev && p === 0 ? 0 : V * p / 100, taxLo = p === 0 ? 0 : VLo * pLo / 100, taxHi = p === 0 ? 0 : VHi * pHi / 100;
  const B = priceBreakdown({ S, VF, vin, state: st, car, ship, year, make: mk, model: md, trim, text: [mk, md, trim, txt].filter(Boolean).join(" "),
    p, pLo, pHi, V, VLo, VHi, taxLo, taxHi, tax });
  // CARB-verosäästöhuomautus (11.12.2026): vain huomautus, B.tLo/tHi/total eivät muutu. Testissä EPA-lukemana on taulukon co2-sarake
  // (kiinteä syöte; yöajossa epaMatch). Huom: EPA-aineistossa ei ole Grand Cherokee 4xe -riviä, joten 4xe:llä huomautus näkyy vasta, kun lukema löytyy.
  const epaCo2 = ev ? 0 : co2;
  const carb = !ev && TC && B.dc.id === "M1" ? carbEstimate({ M, reg, year, ptype: fu, epaCo2, TC, VLo, cfg: S.carb }) : null;
  const R = (a) => a.map(Math.round);
  price.push({ name, ...(e.vMake ? { vero: e.vMake + " " + e.vModel } : {}), luokka: B.dc.id, tulli: Math.round(B.DU.rate * 100), duty: Math.round(B.dutyLo), valmistus: B.made.fi, usSave: B.usSave, vat: R([B.vatLo, B.vatHi]),
    co2: TC ? { v: TC.co2, m: TC.method, kg: [TC.mass.lo, TC.mass.hi] } : null, p, pA, V: R([VLo, V, VHi]), menetelma: method, ...(eu ? { eu: eu.country + " " + eu.med } : {}), autovero: R([B.tLo, B.tHi]),
    coc: B.eu.coc, lights: B.eu.lights, ...(B.eu.lightParts ? { valot: B.eu.lightParts.map((x) => x.k + " " + x.r.join("–")) } : {}), ...(B.usZero ? { usZero: true, dutyStd: Math.round(B.dutyStd) } : {}), lim: B.eu.lim, ...(B.aes ? { aes: B.aes.map(Math.round) } : {}), mod: B.eu.mod, grp: B.grp, total: R([B.totLo, B.totHi, B.totMid]), warn: B.warn.length, ...(carb ? { carb } : {}) });
}
// Verohallinnon ohjeen säännöt (Patrik 9.12.2026): massataulukko, EPA ei kelpaa, 24 kk varusteraja, takaisinmaksukaava, yleisten mallien Nettiauto-haku
{ const fail = (m, x) => { console.error("VIRHE (verotusarvo):", m, JSON.stringify(x)); process.exit(1); };
  // vero.fi-esimerkki: 257 kW / 1 570 kg bensiini → 169 g/km × 1,5 = 254 g/km → 42,9 %
  const mc = X.massCo2(1570, 257, false); if (mc.base !== 169 || mc.v !== 254 || M.rate("2020-05-01", mc.v, false, false).p !== 42.9) fail("massCo2 vero.fi-esimerkki", mc);
  if (X.massCo2(3000, 276, true).v !== Math.round(3000 * 0.1109 - 49.8028)) fail("massCo2 diesel", X.massCo2(3000, 276, true));
  // USA-auto: Traficomin rekisterissä on Challengerin CO2 (CARB-/massalaskelmia), mutta sitä EI käytetä → massa. EU-lähtömaa: rekisterin EU-CO2 kelpaa.
  const ch = { X, M, make: "DODGE", models: ["CHALLENGER"], kw: 278, reg: "2017-10-01", ptype: "B", cc: 0, VF: vehicleFacts({}, { make: "DODGE", model: "CHALLENGER" }), year: 2018, table: MASS };
  const us = taxCo2({ ...ch, origin: "US" }), de = taxCo2({ ...ch, origin: "DE" });
  if (us.method !== "massa" || us.mass.lo !== 2250 || de.method !== "eu") fail("EU-CO2 vain EU-lähtömaalle", [us.method, us.mass, de && de.method]);
  if (taxCo2({ ...ch, origin: "US", VF: vehicleFacts({ BodyClass: "Incomplete - Commercial Chassis", GVWR: "Class 3: 10,001 - 14,000 lb (4,536 - 6,350 kg)" }, { make: "X", model: "Y" }), body: "Incomplete - Commercial Chassis" }) !== null) fail("keskeneräinen alusta > 3 500 kg ei M1", 0);
  // CarSpecsAPI-kokonaismassa (Patrik 10.12.2026, scripts/carspecs.mjs): tarkentaa vPIC-luokkaa, ristiriitainen arvo ohitetaan, ilman vPIC:iä käytetään sellaisenaan
  { const { gvwrFor } = await import("./verotusarvo.mjs");
    const VF1 = vehicleFacts({ GVWR: "Class 1D: 5,001 - 6,000 lb (2,268 - 2,722 kg)" }, { make: "DODGE", model: "CHALLENGER" }), cs = { lo: 2380, hi: 2430, src: "CarSpecsAPI (testi)" };
    const a = gvwrFor({ VF: VF1, make: "DODGE", models: ["CHALLENGER"], year: 2018, table: MASS, cs }), b = gvwrFor({ VF: VF1, make: "DODGE", models: ["CHALLENGER"], year: 2018, table: MASS, cs: { lo: 1900, hi: 1950, src: "x" } });
    const c = gvwrFor({ VF: vehicleFacts({}, { make: "DODGE", model: "CHALLENGER" }), make: "DODGE", models: ["CHALLENGER"], year: 2018, table: MASS, cs }), d = gvwrFor({ VF: VF1, make: "DODGE", models: ["CHALLENGER"], year: 2018, table: MASS });
    if (a.lo !== 2380 || a.hi !== 2430 || !a.cs || b.lo !== 2268 || b.cs || c.lo !== 2380 || !c.cs || d.lo !== 2268 || d.hi !== 2722) fail("gvwrFor + CarSpecsAPI", [a, b, c, d]);
    const t1 = taxCo2({ ...ch, origin: "US", VF: VF1, cs }); if (t1.mass.lo !== 2380 || t1.mass.hi !== 2430) fail("taxCo2 cs", t1.mass);
    const t0 = taxCo2({ ...ch, origin: "US", VF: VF1 }); if (!(t1.pA[1] - t1.pA[0] <= t0.pA[1] - t0.pA[0])) fail("CarSpecsAPI kaventaa veroprosentin haarukkaa", [t1.pA, t0.pA]); }
  // Laskuri (calc.html): 24 kk sääntö sama kuin yöajossa (calc-vero.js optionsOk), kokonaismassan ehdotus (calc-co2.js massHint: CarSpecsAPI-välimuisti → taulukko)
  { const now2 = new RD("2026-12-09T12:00:00Z");
    for (const reg of ["2024-12-09", "2024-12-10", "2024-12-08", "2024-11-08", "2026-01-01", "2019-10-01"]) if (X.optionsOk(reg, now2) !== optionsAllowed(reg, now2)) fail("calc optionsOk ≠ optionsAllowed " + reg, X.optionsOk(reg, now2));
    X.setMass({ km: MASS, cs: { malli: { "FORD|MUSTANG|2019": { kg: [2010, 2195], name: "Ford Mustang S550" } } } });
    const h1 = X.massHint("ford", "mustang", 2019), h2 = X.massHint("FORD", "MUSTANG", 2024), h3 = X.massHint("JEEP", "WRANGLER UNLIMITED", 2021), h4 = X.massHint("FOO", "BAR", 2020);
    if (!h1 || h1.lo !== 2010 || !/CarSpecs/.test(h1.src) || h2.lo !== MASS.mallit["FORD|MUSTANG|2024-"][0] || h3.lo !== MASS.mallit["JEEP|WRANGLER"][0] || h4 !== null) fail("calc massHint", [h1, h2, h3, h4]);
    X.setMass({}); }
  // 24 kk varusteraja
  const now = new RD("2026-12-09T12:00:00Z");
  for (const [reg, ok] of [["2024-12-09", true], ["2024-12-10", true], ["2024-12-08", true], ["2024-11-08", false], ["2026-01-01", true], ["2019-10-01", false]]) if (optionsAllowed(reg, now) !== ok) fail("optionsAllowed " + reg, optionsAllowed(reg, now));
  { const { makeNormalizer, buildMarket, tier2 } = await import("../tools/valuation.mjs"), N = makeNormalizer();
    const rows = []; for (let i = 0; i < 40; i++) rows.push({ id: "n" + i, make: "FORD", model: "BRONCO", year: 2021 + (i % 4), km: 10000 + i * 900, price: 60000 + (i % 3) * 4000 + (i % 2 ? 6000 : 0), fuel: "Bensiini", drive: "Neliveto", kw: 246, variant: i % 2 ? "Badlands panorama leather" : "Base" });
    const mkt = buildMarket(rows, N, now), t = { make: "FORD", model: "BRONCO", km: 20000, fuel: "Bensiini", drive: "Neliveto", kw: 246, features: ["pano", "leather"], trimTokens: [] };
    const young = tier2({ ...t, year: 2024, optionsOk: true }, mkt, N, { sameYear: true }), old = tier2({ ...t, year: 2022, optionsOk: false }, mkt, N, { sameYear: true });
    if (young.eqAdj == null || old.eqAdj !== null) fail("varustekorjaus vain ≤ 24 kk", [young.eqAdj, old.eqAdj]);
    if (!young.comps.every((c) => c.year === 2024) || !old.comps.every((c) => c.year === 2022)) fail("sameYear: saman vuosimallin Nettiauto-mediaani", [young.comps.map((c) => c.year), old.comps.map((c) => c.year)]); }
  // Nettiauton ulkomaiset ja verottamattomat ilmoitukset (15.12.2026, Lamborghini Urus): muunnetaan Suomen verollisiksi takaisinmaksukaavalla,
  // ilman veroprosenttia jätetään pois; Suomen verollinen hinta sellaisenaan; tunnistus alueesta, maasta ja tekstistä
  { const { naHinta, ulkomainen, fiMarket } = await import("./nettiauto-match.mjs"), { makeNormalizer, buildMarket, tier2 } = await import("../tools/valuation.mjs"), N = makeNormalizer();
    if (!ulkomainen({ region: "Suomen ulkopuolella" }).abroad || !ulkomainen({ country: "EE" }).abroad || !ulkomainen({ variant: "Urus S verottamaton" }).taxFree || Object.keys(ulkomainen({ region: "Uusimaa", country: "FI", variant: "Urus S" })).length) fail("Nettiauto: ulkomainen/verottamaton tunnistus", 0);
    const ee = naHinta({ price: 300000, country: "EE", abroad: true }, 50, { EE: 0.24 }), vf = naHinta({ price: 200000, taxFree: true }, 50, {});
    if (Math.round(ee) !== Math.round(takaisinmaksu(300000, 0.24, 50)) || Math.round(vf) !== 400000 || naHinta({ price: 250000, region: "Uusimaa" }, 50) !== 250000 || naHinta({ price: 300000, abroad: true }, null) !== null) fail("Nettiauto: naHinta takaisinmaksukaava", [ee, vf]);
    const rows = []; for (let i = 0; i < 6; i++) rows.push({ id: "u" + i, make: "LAMBORGHINI", model: "URUS", year: 2022, km: 20000 + i * 1000, price: 300000 + i * 5000, fuel: "Bensiini", drive: "Neliveto", kw: 478, region: "Uusimaa" });
    rows.push({ id: "u7", make: "LAMBORGHINI", model: "URUS", year: 2022, km: 20000, price: 150000, fuel: "Bensiini", drive: "Neliveto", kw: 478, region: "Suomen ulkopuolella", country: "EE", abroad: true });
    const mkt = buildMarket(rows, N, now), t = { make: "LAMBORGHINI", model: "URUS", year: 2022, km: 20000, fuel: "Bensiini", drive: "Neliveto", kw: 478 };
    const a = tier2(t, mkt, N, { sameYear: true }), b = tier2(t, mkt, N, { sameYear: true, adjust: (r) => naHinta(r, 50, { EE: 0.24 }) });
    if (a.nRaw !== 6 || a.nUlk !== 0 || b.nRaw !== 7 || b.nUlk !== 1 || !b.comps.length) fail("Nettiauto: tier2 ulkomaiset vain muunnettuina", [a.n, a.nUlk, b.nRaw, b.nUlk]);
    const by = { "lamborghini|urus|pe": rows.map((r) => ({ ...r })) };
    const f1 = fiMarket(by, { ...t, p: 50 }, { EE: 0.24 }), f2 = fiMarket(by, t);
    if (!f1 || f1.n !== 7 || f1.nUlk !== 1 || !f2 || f2.n !== 6 || f2.nUlk) fail("Nettiauto: fiMarket ulkomaiset", [f1, f2]);
    const src = fs.readFileSync(new URL("../tools/fetch-nettiauto.mjs", import.meta.url), "utf8");
    if (!/have\.has\(norm\(m\)\)/.test(src) || !/siteWeight\(\)/.test(src) || !/country: x\.country/.test(src) || !/newKeys/.test(src)) fail("fetch-nettiauto: monisanaiset merkit, hintapainotettu pikahaku, maa, säilytys", 0); }
  // Takaisinmaksumenetelmä: Saksa (19 %) ja Ruotsi (25 %)
  if (Math.round(takaisinmaksu(50000, 0.19, 40)) !== Math.round(50000 / 1.19 * 1.255 / 0.6) || Math.round(takaisinmaksu(50000, 0.25, 40)) !== Math.round(50000 / 1.25 * 1.255 / 0.6)) fail("takaisinmaksukaava", 0);
  const deB = EUT.get("FORD", "BRONCO", 2022), seT = EUT.get("CHEVROLET", "TAHOE", 2021);
  if (!deB || deB.country !== "DE" || deB.med !== EUF.expect.deMed || !seT || seT.country !== "SE" || seT.med !== EUF.expect.seMed) fail("EU-verrokit (Saksa → Ruotsi)", [deB, seT]);
  const rv = rareValue({ best: null, EV: euValue(deB, 45, S.alv), eu: deB, VI: 50000, SI: 0.284 });
  if (Math.round(rv.V) !== Math.round(takaisinmaksu(deB.med, 0.19, 45)) || !/Takaisinmaksumenetelmä: Saksa/.test(rv.label)) fail("rareValue Saksa", rv);
  const rf = rareValue({ best: null, EV: null, eu: null, VI: 50000, SI: 0.284 });
  if (rf.V !== 50000 || rf.method !== "tuontihinta") fail("varamenetelmä tuontihinta", rf); }
// CARB-verosäästöhuomautus (scripts/verotusarvo.mjs carbEstimate, Patrik 11.12.2026): vain huomautus, ei muuta hintaa; säästö >= 500 €, vain B/HB/PB, vm. >= 2010, massapolku
{ const fail = (m, x) => { console.error("VIRHE (CARB):", m, JSON.stringify(x)); process.exit(1); };
  const T0 = { method: "massa", p: 48.4 }, base = { M, reg: "2021-10-01", year: 2022, ptype: "HB", epaCo2: 60, TC: T0, VLo: 40000, cfg: S.carb };
  const c1 = carbEstimate(base); if (!c1 || c1.co2 !== 66 || c1.p !== M.rate("2021-10-01", 66, false, false).p || c1.save !== Math.round(40000 * (48.4 - c1.p) / 100 / 10) * 10) fail("perustapaus", c1);
  if (carbEstimate({ ...base, ptype: "D" }) || carbEstimate({ ...base, ptype: "E" })) fail("diesel/sähkö ei saa saada huomautusta", 0);
  if (carbEstimate({ ...base, year: 2009, reg: "2008-10-01" })) fail("vm. < 2010", 0);
  if (carbEstimate({ ...base, TC: { method: "eu", p: 48.4 } }) || carbEstimate({ ...base, TC: null })) fail("vain massapolku", 0);
  if (carbEstimate({ ...base, epaCo2: 0 }) || carbEstimate({ ...base, epaCo2: 400 })) fail("ei EPA-lukemaa / ei pienempää prosenttia", 0);
  const dp = 48.4 - c1.p; // prosenttiyksikköero → raja-arvot VLo:lla (säästö 490 € ei tallennu, 510 € tallentuu)
  if (carbEstimate({ ...base, VLo: 49000 / dp })) fail("säästö < 500 € ei tallennu", 0);
  if (!carbEstimate({ ...base, VLo: 51000 / dp })) fail("säästö > 500 € tallentuu", 0);
  const gc = price.find((x) => /Grand Cherokee 4xe/.test(x.name));
  if (!gc || !gc.carb || gc.carb.save < 500 || gc.autovero[0] !== Math.round(price.find((x) => x === gc).autovero[0])) fail("Grand Cherokee 4xe", gc);
  // Varataulukko config/epa-phev.json (Patrikin antamat EPA-arvot 11.12.2026): vain PB, vuosirajat, ei muuta hintaa
  const { loadEpaPhev, epaPhevCo2 } = await import("./epa-phev.mjs"), EP = loadEpaPhev(ROOT);
  const fb = (make, model, trim, year, ptype = "PB") => epaPhevCo2(EP, { make, model, trim, year, ptype });
  const want = [["Jeep", "Grand Cherokee", "4xe Trailhawk", 2022, 61], ["Jeep", "Grand Cherokee 4xe", "", 2026, 61], ["Jeep", "Wrangler", "Unlimited Sahara 4xe", 2021, 73], ["Jeep", "Wrangler 4xe", "", 2026, 73],
    ["Chrysler", "Pacifica", "Hybrid Limited", 2017, 55], ["Toyota", "RAV4 Prime", "SE", 2021, 38], ["Toyota", "RAV4", "Plug-in Hybrid XSE", 2026, 38], ["Ford", "Escape", "Plug-In Hybrid", 2020, 38], ["Lincoln", "Aviator", "Grand Touring", 2025, 75]];
  for (const [mk, md, tr, y, v] of want) if (fb(mk, md, tr, y) !== v) fail("varataulukko " + mk + " " + md, fb(mk, md, tr, y));
  if (fb("Jeep", "Grand Cherokee", "4xe", 2021) || fb("Jeep", "Wrangler", "4xe", 2020) || fb("Lincoln", "Aviator", "Grand Touring", 2026) || fb("Lincoln", "Aviator", "Reserve", 2022) || fb("Jeep", "Wrangler", "Rubicon", 2022, "B") || fb("Ford", "Escape", "SE", 2022, "B")) fail("varataulukon rajat (vuosi / ei-PHEV)", 0);
  { const cb = carbEstimate({ ...base, epaCo2: fb("Jeep", "Grand Cherokee", "4xe", 2022) }); if (!cb || cb.co2 !== 67 || cb.pMass !== 48.4) fail("GC 4xe 61 g/km CARB", cb); }
  if (!/CARB-päästötodistuksella \(tarkista konepellin tarra\)/.test(fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"))) fail("listings.js huomautusteksti puuttuu", 0); }
// Valmistusmaa: vPIC PlantCountry voittaa VIN-koodin (esim. USA-merkkinen auto Meksikon tehtaalta ja päinvastoin)
{ const { madeIn } = await import("./price.mjs");
  const T = [[["1GCUYDED5MZ000001", "MEXICO"], false, "Meksiko"], [["3C6UR5DL5LG000003", "UNITED STATES (USA)"], true, "Yhdysvallat"],
    [["1FTEW1E53KFA00001", ""], true, "Yhdysvallat"], [["2C3CDZBT8JH000004", ""], false, "Kanada"], [["WP0AB2A9XPS000001", "GERMANY"], false, "Saksa"], [["7SAYGDEE0PF000003", ""], true, "Yhdysvallat"]];
  for (const [a, us, fi] of T) { const m = madeIn(...a); if (m.us !== us || m.fi !== fi) { console.error("VIRHE (valmistusmaa):", a, JSON.stringify(m)); process.exit(1); } } }
// Ei-rekisteröitävät ajoneuvot (scripts/rekisterointi.mjs, Patrik 13.12.2026): vain varoitus, ei muuta hintaa
{ const { eiRekisteroitava: ER } = await import("./rekisterointi.mjs"), RC = JSON.parse(fs.readFileSync(path.join(ROOT, "config/ei-rekisteroitavat.json"), "utf8"));
  const fail = (m, x) => { console.error("VIRHE (ei-rekisteröitävät):", m, JSON.stringify(x)); process.exit(1); };
  const T = [
    [{ make: "Tesla", model: "Cybertruck", trim: "AWD Foundation Series" }, true], [{ make: "Tesla", model: "CYBERTRUCK" }, true], [{ make: "TESLA", model: "Cyber Truck" }, true],
    [{ make: "Tesla", model: "Model Y" }, false], [{ make: "Tesla", model: "Model 3" }, false],
    [{ make: "Ford", model: "Mustang Cobra Jet" }, true], [{ make: "Ford", model: "Mustang", trim: "GT" }, false], [{ make: "Ford", model: "Mustang", trim: "Cobra Jet" }, true],
    [{ make: "Chevrolet", model: "Camaro", trim: "COPO" }, true], [{ make: "Chevrolet", model: "Camaro", trim: "SS" }, false],
    [{ make: "Ford", model: "F-450 Super Duty" }, true], [{ make: "Ford", model: "F-550" }, true], [{ make: "Ford", model: "F650" }, true], [{ make: "Ford", model: "F-150" }, false], [{ make: "Ford", model: "F-250 Super Duty" }, false], [{ make: "Ford", model: "F-350" }, false],
    [{ make: "RAM", model: "5500" }, true], [{ make: "Ram", model: "4500 Chassis Cab" }, true], [{ make: "Dodge", model: "Ram 5500" }, true], [{ make: "RAM", model: "1500" }, false], [{ make: "RAM", model: "2500" }, false], [{ make: "RAM", model: "3500" }, false],
    [{ make: "Ford", model: "Mustang", text: "Drag car, Off-Road Use Only" }, true], [{ make: "Dodge", model: "Challenger", text: "track only build" }, true], [{ make: "Dodge", model: "Charger", text: "Not Street Legal" }, true], [{ make: "Ford", model: "Mustang", text: "street legal, clean" }, false],
    [{ make: "Honda", model: "Civic", titleStatus: "Junk" }, true], [{ make: "Honda", model: "Civic", titleStatus: "Certificate of Destruction" }, true], [{ make: "Honda", model: "Civic", titleStatus: "Parts Only" }, true], [{ make: "Honda", model: "Civic", titleStatus: "Non-Repairable" }, true],
    [{ make: "Honda", model: "Civic", titleStatus: "Clean" }, false], [{ make: "Honda", model: "Civic", titleStatus: "Rebuilt" }, false], [{ make: "Honda", model: "Civic", titleStatus: "Salvage" }, false],
    [{ make: "Ford", model: "Transit", widthIn: 101 }, true], [{ make: "Ford", model: "Transit", widthIn: 100 }, false], [{ make: "Ford", model: "F-150", widthIn: 80 }, false], [{ make: "Ford", model: "F-150" }, false]];
  for (const [c, want] of T) { const got = !!ER(c, RC); if (got !== want) fail("tunnistus", [c, got, want]); }
  if (ER({ make: "Tesla", model: "Cybertruck" }, { ...RC, kaytossa: false }) !== null || ER({ make: "Tesla", model: "Cybertruck" }, null) !== null) fail("kaytossa false / ei asetuksia", 0);
  if (!/Cybertruck/.test(ER({ make: "Tesla", model: "Cybertruck" }, RC))) fail("syy", ER({ make: "Tesla", model: "Cybertruck" }, RC));
  const LJ = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), CSS = fs.readFileSync(path.join(ROOT, "listings.css"), "utf8");
  if (!LJ.includes(RC.teksti) || !/c\.eiRek/.test(LJ) || !/eiRekHtml\(c\)/.test(LJ) || !/eiRekHtml\(c, 1\)/.test(LJ) || !/\.eirek\{/.test(CSS)) fail("listings.js / css: varoitus kortilla ja ilmoituksessa", 0);
  // Varoitus ei saa muuttaa hintaa: priceBreakdown ei lue ei-rekisteröitävyyttä
  if (/eirek|eiRek/i.test(fs.readFileSync(path.join(ROOT, "scripts/price.mjs"), "utf8"))) fail("price.mjs ei saa käyttää eiRek-tunnistusta", 0); }
// Julkaisusääntö (scripts/julkaisu.mjs, Patrik 7.12.2026): rajatapaukset +15 % ja 2 000 kpl
{ const { julkaisuSyy } = await import("./julkaisu.mjs"), J = S.julkaisu;
  if (!J || J.hintaKerroin !== 1.15 || J.harvinainenRaja !== 2000 || S.naytaKaikki) { console.error("VIRHE (julkaisu): settings.json julkaisu pitää olla 1,15 / 2000 ja naytaKaikki false", JSON.stringify(J), S.naytaKaikki); process.exit(1); }
  const car = (mid, fi, kpl, nc) => ({ total: { mid }, fiPrice: nc ? null : fi, noCompare: !!nc, julkaisuKpl: kpl });
  const T = [[car(30000, 40000, 9000), "halvempi"], [car(40000, 40000, 9000), "max +15 %"], [car(46000, 40000, 9000), "max +15 %"],
    [car(46100, 40000, 9000), null], [car(46100, 40000, 1999), "harvinainen < 2 000 kpl"], [car(46100, 40000, 2000), null],
    [car(30000, 40000, 500), "halvempi"], [car(46100, 0, 9000, true), "ei Suomen vertailuhintaa"], [car(46100, 0, 0, true), "harvinainen < 2 000 kpl"]];
  for (const [c, want] of T) { const got = julkaisuSyy(c, J); if (got !== want) { console.error("VIRHE (julkaisu):", JSON.stringify(c), "→", got, "odotettu", want); process.exit(1); } } }
// Tullin kuukausikurssi (scripts/customs-rate.mjs, Patrik 8.12.2026): sääntöpäivä, jäsennys ja varajärjestys ilman verkkoa
{ const CR = await import("./customs-rate.mjs"), fail = (m, x) => { console.error("VIRHE (Tullin kurssi):", m, JSON.stringify(x)); process.exit(1); };
  for (const [kk, d] of [["2026-12", "2026-11-18"], ["2022-02", "2022-01-19"], ["2021-05", "2021-04-21"], ["2026-01", "2025-12-24"]]) if (CR.ruleDate(kk) !== d) fail("sääntöpäivä " + kk, CR.ruleDate(kk));
  const hist = CR.parseEcbHist("<Cube time='2026-11-19'><Cube currency='USD' rate='1.0533'/></Cube><Cube time='2026-11-17'><Cube currency='JPY' rate='160'/><Cube currency='USD' rate='1.0498'/></Cube>");
  const rule = CR.ecbRule(hist, "2026-12"); // 18.11. puuttuu → viimeisin ennen sitä (17.11.)
  if (!rule || rule.rate !== 1.0498 || rule.date !== "2026-11-17") fail("EKP-sääntö", rule);
  if (CR.ecbRule({ "2026-10-01": 1.1 }, "2026-12") !== null) fail("liian vanha EKP-kurssi kelpasi", 0);
  const html = "<p>Applies 01.12.2026 - 31.12.2026</p><table><tr><td>US dollar</td><td>USD</td><td>1.0512</td></tr></table>";
  if (CR.parseTulli(html, "2026-12") !== 1.0512) fail("Tullin sivu", CR.parseTulli(html, "2026-12"));
  if (CR.parseTulli(html, "2027-01") !== null) fail("väärän kuun sivu kelpasi", 0);
  const bank = { rate: 1.06, date: "2026-12-07" }, P = (o) => CR.pickCustomsRate({ kk: "2026-12", bank, fallback: 1.0979, ...o });
  const T = [[P({ file: { kasin: { "2026-12": 1.05 } }, tulli: 1.0512, rule }), 1.05, "Tulli (vahvistettu käsin)"],
    [P({ file: { kuukaudet: { "2026-12": { usd: 1.0511, src: "Tulli" } } }, tulli: null, rule }), 1.0511, "Tulli"],
    [P({ file: {}, tulli: 1.0512, rule }), 1.0512, "Tulli"],
    [P({ file: {}, tulli: 1.2, rule }), 1.0498, "EKP"],            // Tullin luku > 3 % EKP-säännöstä → hylätään
    [P({ file: {}, tulli: null, rule }), 1.0498, "EKP"],
    [P({ file: { kuukaudet: { "2026-10": { usd: 1.08, src: "Tulli" }, "2026-11": { usd: 1.07, src: "Tulli" } } }, tulli: null, rule: null }), 1.07, "Tulli (viimeisin"],
    [P({ file: {}, tulli: null, rule: null }), 1.06, "pankin"],
    [CR.pickCustomsRate({ kk: "2026-12", file: {}, fallback: 1.0979 }), 1.0979, "asetukset"]];
  for (const [r, rate, src] of T) if (r.rate !== rate || !r.src.startsWith(src)) fail("varajärjestys", r);
  // Tullausarvo Tullin kurssilla: tulli ja ALV carC:stä, auton hinta (sitovat erät) pankin kurssilla
  const VF0 = vehicleFacts({}, { make: "FORD", model: "MUSTANG" }), base = { S, VF: VF0, vin: "1FA6P8CF4K5000005", state: "NJ", ship: 2000, year: 2019, make: "FORD", model: "MUSTANG", trim: "GT", text: "", p: 30, pLo: 30, pHi: 30, V: 40000, VLo: 38000, VHi: 42000, taxLo: 11400, taxHi: 12600, tax: 12000 };
  // Tullausarvon kaava testataan normaalilla tullilla (usAlkuperaEtuus false); USA-alkuperätulli 0 % testataan alla erikseen
  const SND = { ...S, vienti: { ...S.vienti, docFee: { ...S.vienti.docFee, oletusUsd: 0 } } }; // vanhat testit ilman arvioitua Doc Feetä (arvio testataan erikseen)
  const S0 = { ...SND, usAlkuperaEtuus: false };
  const A = priceBreakdown({ ...base, S: S0, car: 30000 }), B = priceBreakdown({ ...base, S: S0, car: 30000, carC: 29000 });
  if (Math.round(B.dutyLo) !== Math.round((29000 + 2000) * 0.1) || Math.round(B.vatLo) !== Math.round((29000 + 2000 + 3100 + S.huolinta) * S.alv)) fail("tullausarvo", [B.dutyLo, B.vatLo]);
  if (B.grp.bind[0] !== A.grp.bind[0] || Math.round(A.dutyLo) !== 3200 || A.usSave !== Math.round(3200 * (1 + S.alv)) || !A.made.us) fail("sitovat erät / oletus carC = car", [A.grp.bind, B.grp.bind, A.dutyLo]);
  // USA-alkuperätulli 0 % (Patrik 11.12.2026): USA-valmisteinen → tulli 0 € ja vähennetty loppuhinnasta, säästö = normaali tulli + sen ALV
  const U = priceBreakdown({ ...base, S: { ...SND, usAlkuperaEtuus: true }, car: 30000 });
  if (U.dutyLo !== 0 || !U.usZero || Math.round(U.dutyStd) !== 3200 || U.usSave !== A.usSave || Math.round(A.totLo - U.totLo) !== Math.round(3200 * (1 + S.alv)) || Math.round(U.vatLo) !== Math.round((30000 + 2000 + S.huolinta) * S.alv)) fail("USA-alkuperätulli 0 %", [U.dutyLo, U.dutyStd, U.usSave, A.totLo - U.totLo]);
  const MX = priceBreakdown({ ...base, S: { ...SND, usAlkuperaEtuus: true }, vin: "3FA6P8CF4K5000005", car: 30000 });
  if (MX.usZero || Math.round(MX.dutyLo) !== 3200) fail("Meksikossa valmistettu: normaali tulli", [MX.usZero, MX.dutyLo]); }
// EU-muutostyöt (Patrik 11.12.2026, scripts/mods.mjs): todistus ennen 2001 omana hintanaan, ajoneuvokohtainen valomuutoslaskuri (osat summautuvat)
{ const { modCosts } = await import("./mods.mjs"), VO = { ...S.valomuutokset, luokat: undefined }, fail = (m, x) => { console.error("VIRHE (muutostyöt):", m, JSON.stringify(x)); process.exit(1); };
  const o = modCosts({ year: 1999, make: "FORD", model: "MUSTANG", trim: "GT", text: "", n2: false, M: S.muutoskulut, VL: VO });
  if (o.cocWhy !== "usa" || o.coc.join() !== S.muutoskulut.cocUSA.join()) fail("USA-merkki vm 1999 → cocUSA (ei enää ennen 2001 -erikoishintaa)", o);
  if (!o.lightParts || o.lightParts.length !== 4 || o.lights[0] !== o.lightParts.reduce((a, x) => a + x.r[0], 0) || o.lights[1] !== o.lightParts.reduce((a, x) => a + x.r[1], 0)) fail("valomuutoksen osat", o);
  if (o.lightParts[0].r.join() !== VO.takavilkut.polttimo.join() || o.lightParts[3].r.join() !== VO.ajovalot.halogeeni.join()) fail("ennen 2001: polttimo + halogeeni", o.lightParts);
  const ram = modCosts({ year: 2020, make: "RAM", model: "1500", trim: "Big Horn", text: "", n2: false, M: S.muutoskulut, VL: VO });
  const kr = modCosts({ year: 2021, make: "FORD", model: "F150", trim: "King Ranch", text: "", n2: false, M: S.muutoskulut, VL: VO });
  const mx = modCosts({ year: 2022, make: "AUDI", model: "Q7", trim: "Prestige", text: "Matrix LED headlights", n2: false, M: S.muutoskulut, VL: VO });
  if (ram.lightParts[0].r.join() !== VO.takavilkut.ohjelmointi.join() || kr.lightParts[0].r.join() !== VO.takavilkut.led.join() || mx.lightParts[3].r.join() !== VO.ajovalot.matrix.join() || mx.lightParts[0].r[1] !== 0) fail("valotekniikka (RAM ohjelmointi / King Ranch LED / Matrix)", [ram.lightParts, kr.lightParts, mx.lightParts]);
  const old = modCosts({ year: 2020, make: "RAM", model: "1500", trim: "", text: "", n2: false, M: S.muutoskulut, VL: { ...VO, kaytossa: false } });
  if (old.lightParts || old.lights.join() !== S.muutoskulut.valotHalpa.join()) fail("valomuutokset kaytossa false → vanha luokkahinta", old); }
// Todistus-, doc fee-, AES- ja N2-rajoitintarkennukset (Patrik 14.12.2026, scripts/mods.mjs, docfee.mjs, price.mjs)
{ const { modCosts } = await import("./mods.mjs"), { docFee } = await import("./docfee.mjs"), fail = (m, x) => { console.error("VIRHE (todistus/docfee/AES):", m, JSON.stringify(x)); process.exit(1); };
  const M = S.muutoskulut, mc = (year, make, n2) => modCosts({ year, make, model: "X", trim: "", text: "", n2: !!n2, M, VL: S.valomuutokset });
  const a = mc(1997, "FORD"), b = mc(1998, "FORD"), c = mc(1998, "BMW"), d = mc(2021, "MERCEDES-BENZ"), e = mc(1990, "BMW"), f = mc(2020, "RAM", true), g = mc(1997, "CHEVROLET", true), h = mc(2020, "TOYOTA");
  if (a.cocWhy !== "ennen1998" || a.coc.join() !== "0,0") fail("vm 1997 → 0 €", a);
  if (b.cocWhy !== "usa" || b.coc.join() !== "550,850") fail("USA-merkki vm 1998 → 550–850", b);
  if (c.cocWhy !== "eu" || c.coc.join() !== "250,350" || d.coc.join() !== "250,350") fail("eurooppalainen merkki vm 1998+ → 250–350", [c, d]);
  if (e.cocWhy !== "ennen1998" || e.coc.join() !== "0,0") fail("eurooppalainen vm 1990 → 0 €", e);
  if (f.cocWhy !== "N2" || f.coc.join() !== "250,450" || g.coc.join() !== "0,0") fail("N2 vm 1998+ ennallaan, N2 vm 1997 → 0", [f, g]);
  if (h.cocWhy !== "usa" || h.coc.join() !== "550,850") fail("japanilainen merkki ilman EU-hyväksyntää = 550–850", h);
  const tuned = modCosts({ year: 2020, make: "FORD", model: "F150", trim: "", text: "lifted with lift kit", n2: false, M, VL: S.valomuutokset });
  if (tuned.coc.join() !== [550 + M.muutosLisa[0], 850 + M.muutosLisa[1]].join()) fail("viritetty: lisävaraus kuten ennen", tuned.coc);
  if (f.lim.join() !== "550,750" || mc(2020, "FORD").lim !== null) fail("N2-rajoitin 550–750, muille ei riviä", [f.lim, mc(2020, "FORD").lim]);
  // Doc Fee vain tekstistä, ei arvauksia, 50–1 500 $
  for (const [t, w] of [["Plus $599 doc fee", 599], ["Doc fee: $1,299", 1299], ["documentation fee of $85 applies", 85], ["dealer fee $495", 495], ["Processing Fee - $250", 250], ["$699 dealer processing fee", 699],
    ["No doc fee!", null], ["doc fee waived $599", null], ["Doc fee $0", null], ["doc fee $2500", null], ["doc fee $49", null], ["Price excludes doc fee", null], ["", null], [undefined, null], ["Clean car, one owner $12,999", null]]) {
    const r = docFee(t); if ((r ? r.usd : null) !== w) fail("docFee: " + t, r);
  }
  // Hintaerittely: AES omana arviorivinä (kuuluu hintaan), Doc Fee vain kun tekstistä löytyy
  const VFd = vehicleFacts({}, { make: "FORD", model: "MUSTANG" });
  const SND2 = { ...S, vienti: { ...S.vienti, docFee: { ...S.vienti.docFee, oletusUsd: 0 } } };
  const bd = (x) => priceBreakdown({ S: SND2, VF: VFd, vin: "1FA6P8CF0J5000002", state: "TX", car: 20000, ship: 1500, year: 2018, make: "FORD", model: "MUSTANG", trim: "GT", text: "", p: 20, pLo: 20, pHi: 20, V: 40000, VLo: 38000, VHi: 42000, taxLo: 8000, taxHi: 8000, tax: 8000, fxRate: 1.1, ...x });
  const b0 = bd({}), b1 = bd({ docFeeUsd: 599 }), b2 = bd({ docFeeUsd: 5000 }), b3 = bd({ state: "ON" });
  if (!b0.aes || Math.abs(b0.aes[0] - 150 / 1.1) > 1e-6 || Math.abs(b0.aes[1] - 250 / 1.1) > 1e-6 || b0.docFee !== 0) fail("AES 150–250 $ / kurssi, ei doc feetä", [b0.aes, b0.docFee]);
  if (Math.abs(b1.docFee - 599 / 1.1) > 1e-6 || Math.abs((b1.totMid - b0.totMid) - 599 / 1.1 * (1 + S.alv)) > 1e-6 || Math.abs(b1.grp.bind[0] - b0.grp.bind[0] - Math.round(599 / 1.1)) > 1) fail("Doc Fee lisää hintaan ja sitoviin eriin", [b1.docFee, b1.totMid - b0.totMid]);
  if (b2.docFee !== 0 || b2.totMid !== b0.totMid) fail("yli 1 500 $ ei Doc Feetä", b2.docFee);
  if (b3.aes !== null || b3.docFee !== 0) fail("Kanada: ei AES eikä Doc Fee", [b3.aes, b3.docFee]);
  // Doc Fee ARVIO (Patrik 15.12.2026): ilman mainintaa 500 $ arvio omana rivinään, tullausarvoon ja ALV:hen; "no doc fee" / Kanada / täsmällinen summa ennallaan
  { const bdE = (x) => priceBreakdown({ S, VF: VFd, vin: "1FA6P8CF0J5000002", state: "TX", car: 20000, carC: 19000, ship: 1500, year: 2018, make: "FORD", model: "MUSTANG", trim: "GT", text: "", p: 20, pLo: 20, pHi: 20, V: 40000, VLo: 38000, VHi: 42000, taxLo: 8000, taxHi: 8000, tax: 8000, fxRate: 1.1, ...x });
    const S1 = { ...S, usAlkuperaEtuus: false }, e0 = bdE({ S: S1 }), e1 = bdE({ S: S1, docFeeUsd: 599 }), e2 = bdE({ S: S1, docFeeNo: true }), e3 = bdE({ S: S1, state: "ON" });
    if (S.vienti.docFee.oletusUsd !== 500) fail("settings vienti.docFee.oletusUsd pitää olla 500", S.vienti.docFee);
    if (!e0.docFeeEst || Math.abs(e0.docFee - 500 / 1.1) > 1e-6 || e0.docFeeUsd !== 500) fail("arvioitu Doc Fee 500 $ puuttuessa", [e0.docFee, e0.docFeeUsd, e0.docFeeEst]);
    if (e1.docFeeEst || e1.docFeeUsd !== 599) fail("ilmoitettu summa voittaa arvion", [e1.docFeeEst, e1.docFeeUsd]);
    if (e2.docFee !== 0 || e2.docFeeEst) fail("no doc fee / waived → ei arviota", e2.docFee);
    if (e3.docFee !== 0) fail("Kanada: ei Doc Feetä", e3.docFee);
    // Tullausarvo = hinta + rahti + Doc Fee (Tullin kurssilla): tulli ja ALV kasvavat
    const dfC = (500 / 1.1) * 19000 / 20000;
    if (Math.abs(e0.dutyLo - (19000 + dfC + 1500) * 0.1) > 1e-6 || Math.abs(e0.vatLo - (19000 + dfC + 1500 + e0.dutyLo + S.huolinta) * S.alv) > 1e-6) fail("Doc Fee tullausarvoon ja ALV:hen", [e0.dutyLo, e0.vatLo, dfC]);
    // arvio kuuluu arvioryhmään, täsmällinen summa sitoviin eriin
    if (e0.grp.bind[0] !== e2.grp.bind[0] || e1.grp.bind[0] <= e2.grp.bind[0]) fail("arvioitu Doc Fee arvioryhmään, ilmoitettu sitoviin", [e0.grp.bind, e1.grp.bind, e2.grp.bind]);
    const { docFeeNo } = await import("./docfee.mjs");
    for (const [t, w] of [["No doc fee!", true], ["doc fee waived", true], ["we waive the documentation fee", true], ["No dealer fees, no hidden fees", true], ["Plus $599 doc fee", false], ["Clean one owner car", false], ["", false]]) if (docFeeNo(t) !== w) fail("docFeeNo: " + t, docFeeNo(t));
    // Tullirivi aina näkyvissä + USA-alkuperän varoitus (listings.js, calc.js)
    const LJ2 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), CJ2 = fs.readFileSync(path.join(ROOT, "calc.js"), "utf8"), W2 = "Tulli 0 % edellyttää valmistajan EU 2026/1455 -alkuperätodistusta ja suoraa kuljetusta USA:sta Suomeen. Ilman todistusta tulli on 10 / 22 % (+ ALV).";
    if (!LJ2.includes(W2) || !CJ2.includes(W2) || !/dutyRow\(c\)/.test(LJ2) || !/Doc Fee" \+ \(est \? ", arvio"/.test(LJ2)) fail("listings.js / calc.js: tullirivi, varoitus ja Doc Fee -arvio", 0);
    for (const t of ["USA-vientiselvitys ja omistuskirjan (Title) käsittely, arvio", "Vaatimustenmukaisuus- ja vastaavuustodistus (katsastusta varten)", "Verotusarvo Suomessa (tullin ja verottajan arvio auton arvosta)", "Näin kauppa ja vastuunjako toimivat"]) if (!LJ2.includes(t)) fail("listings.js selkokielinen teksti puuttuu: " + t, 0);
    for (const t of ["USA-vientiselvitys ja omistuskirjan (Title) käsittely, arvio", "Vaatimustenmukaisuus- ja vastaavuustodistus (katsastusta varten)"]) if (!CJ2.includes(t)) fail("calc.js selkokielinen teksti puuttuu: " + t, 0);
    // UKK-linkit, FAQPage-skeema ja ?merkki=&malli= (16.12.2026): vain teksti ja johdotus, laskenta ei muutu
    {
      const blk = (t) => { const a = t.indexOf("/*FAQ-START*/"), b = t.indexOf("/*FAQ-END*/"); return a >= 0 && b > a ? t.slice(a, b) : ""; };
      const B1 = blk(LJ2), B2 = blk(CJ2);
      if (!B1 || B1 !== B2) fail("FAQPage-lohko puuttuu tai listings.js ja calc.js eroavat", 0);
      const UK = "Jäikö jokin mietityttämään kaupasta, tullista tai rekisteröinnistä?", UL = "Lue Usein kysytyt kysymykset (UKK) \\u2192";
      for (const [n, t] of [["listings.js", LJ2], ["calc.js", CJ2]]) if (!t.includes(UK) || !t.includes(UL) || !t.includes('href="/ukk/"')) fail(n + ": UKK-linkki puuttuu", 0);
      if (!/UKK_HTML \+ "<\/section>"/.test(LJ2) || !/reportHtml\(RP\)\+UKK_HTML/.test(CJ2)) fail("UKK-linkin paikka (vastuunjako-laatikko / laskurin tulos)", 0);
      if (!/u\.get\("merkki"\)/.test(LJ2) || !/u\.get\("malli"\)/.test(LJ2) || !/canonQ\(\); route\(\)/.test(LJ2)) fail("listings.js: ?merkki= / ?malli= -esisuodatus", 0);
      // Aja lohko selaimen kaltaisessa ympäristössä: validi JSON-LD, 4 kysymystä, ei emojeja, ei kaksoislisäystä
      const vm = await import("node:vm"); const added = [];
      const doc = { readyState: "complete", head: { appendChild: (e) => added.push(e) }, documentElement: {}, getElementById: (id) => added.find((e) => e.id === id) || null, createElement: () => ({}) };
      vm.runInNewContext(B1, { document: doc, window: { addEventListener() {} } }); vm.runInNewContext(B1, { document: doc, window: { addEventListener() {} } });
      if (added.length !== 1 || added[0].type !== "application/ld+json") fail("FAQPage-skeema: lisäys", added.length);
      const J = JSON.parse(added[0].text), EMO = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
      if (J["@type"] !== "FAQPage" || J.mainEntity.length !== 4 || J.mainEntity.some((q) => q["@type"] !== "Question" || !q.name || q.acceptedAnswer?.["@type"] !== "Answer" || !q.acceptedAnswer.text || EMO.test(q.name + q.acceptedAnswer.text))) fail("FAQPage-skeeman rakenne", J);
      // Näkyvä UKK-haitari (16.12.2026): samat Q-tekstit kuin skeemassa, details/summary, sisarelementtinä listan / laskurin jälkeen, ei innerHTML:ää, ei emojeja
      { const mk = (tag) => ({ tag, children: [], attrs: {}, appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = v; } });
        const root = { parentNode: { ins: null, insertBefore(n, ref) { this.ins = [n, ref]; } }, nextSibling: "NEXT", getBoundingClientRect: () => ({ height: 800 }) }; const sandbox = (doc) => ({ document: doc, window: { addEventListener() {} }, setTimeout: (f) => f(), Math });
        const hd = []; const d2 = { readyState: "complete", head: { appendChild: (e) => hd.push(e) }, documentElement: {}, getElementById: (id) => hd.find((e) => e.id === id) || null, createElement: mk, querySelector: (q) => (q === ".xl:not(.xl-hb)" ? root : null) };
        vm.runInNewContext(B1, sandbox(d2));
        const sec = root.parentNode.ins && root.parentNode.ins[0];
        if (!sec || sec.id !== "velo-faq" || root.parentNode.ins[1] !== "NEXT") fail("näkyvä UKK: paikka (listan jälkeen sisarena)", 0);
        const dets = sec.children.filter((c) => c.tag === "details");
        if (dets.length !== J.mainEntity.length) fail("näkyvä UKK: kysymysmäärä eroaa skeemasta", dets.length);
        dets.forEach((d, i) => { if (d.children[0].tag !== "summary" || d.children[0].textContent !== J.mainEntity[i].name || d.children[1].textContent !== J.mainEntity[i].acceptedAnswer.text) fail("näkyvä UKK: teksti eroaa skeemasta " + i, 0); });
        if (!/still < 2 && \+\+tries < 40/.test(B1)) fail("näkyvä UKK: lisäys vasta kun listan korkeus on vakiintunut (CLS)", 0);
        if (/innerHTML|insertAdjacentHTML|document\.write/.test(B1)) fail("näkyvä UKK: ei saa käyttää innerHTML:ää", 0);
        for (const [n, c] of [["listings.css", "listings.css"], ["calc.css", "calc.css"]]) { const t = fs.readFileSync(path.join(ROOT, c), "utf8"); if (!/\.velo-faq details/.test(t) || !/\.velo-faq summary/.test(t)) fail(n + ": .velo-faq-tyyli puuttuu", 0); }
        const d3 = { readyState: "complete", head: { appendChild() {} }, documentElement: {}, getElementById: () => null, createElement: mk, querySelector: () => null };
        vm.runInNewContext(B1, sandbox(d3)); // ei juurta: ei virhettä
      }
      // Vastaukset eivät lupaa mitään, mitä koodi ei tue: avainluvut tulevat asetuksista
      const T = J.mainEntity.map((q) => q.acceptedAnswer.text).join(" ");
      if (!T.includes("25,5 %") || !T.includes("EU 2026/1455") || !/0 %/.test(T)) fail("FAQPage-vastausten avainluvut", 0);
    }
    // S-10/S-11/S-12 (15.12.2026): jaettava osoite + schema.org Car, aikajana, tarinat
    for (const k of ["seoOn(c)", "seoOff()", '"@type": "Car"', "?auto=", "application/ld+json", "bindShare(root, c)", "aikajanaHtml", "tarinatHtml", "Näin tuonti etenee", "xl-info-slot"]) if (!LJ2.includes(k)) fail("listings.js S-10/11/12 puuttuu: " + k, 0);
    { const SJ = JSON.parse(fs.readFileSync(path.join(ROOT, "config/settings.json"), "utf8")), ta = SJ.tuontiAikajana;
      if (!ta || ta.vaiheet?.length !== 4 || !ta.yhteensaViikkoa || ta.vaiheet.some((v) => !v.otsikko || !v.viikot || !v.teksti)) fail("settings.json tuontiAikajana: 4 vaihetta viikkoineen", 0);
      if (!SJ.tarinat || !Array.isArray(SJ.tarinat.lista)) fail("settings.json tarinat.lista puuttuu", 0); }
    // S-13 / S-19 (16.12.2026): UTM-mittaus (Jetpack Stats) ja kuvien alt-tekstit
    for (const k of ["function utmQ(", "utm_medium=", 'utmQ("tarjouspyynto", c)', 'utmQ("jako", c, "jako")', "function altTxt(", "altTxt(c, k)", "altTxt(c, i)", "altTxt(c)"]) if (!LJ2.includes(k)) fail("listings.js S-13/S-19 puuttuu: " + k, 0);
    if (/<img[^>]*alt=""/.test(LJ2.replace(/home-search/g, ""))) fail("listings.js: kuva ilman alt-tekstiä (S-19)", 0);
    // Avatun ilmoituksen ja listan tilan säilyminen päivityksessä (16.12.2026)
    for (const k of ["velo_open_vin", "velo_open_page", "velo_list_state", "function openVin(", "function saveList(", "function loadList(", 'history.scrollRestoration = "manual"', "#auto=", "var DEEP =", 'MODE === "featured" && !DEEP', "LRST", "requestAnimationFrame(function () { window.scrollTo(0, ly)", "visibilitychange"]) if (!LJ2.includes(k)) fail("listings.js tilan säilyminen puuttuu: " + k, 0);
    // Nopeus (16.12.2026): kevyt etusivu (koko data vasta käyttäjän toiminnosta), s-l500-kortit, 1. kuva eager, CLS-varaus
    { const HS2 = fs.readFileSync(path.join(ROOT, "home-search.js"), "utf8"), LC2 = fs.readFileSync(path.join(ROOT, "listings.css"), "utf8");
      for (const k of ["window.veloWhenFull", "window.veloFullGo", "veloWhenFull(startFull)", '/s-l500.$1', "i < 1", "fetchpriority", '"decoding", "async"']) if (!LJ2.includes(k)) fail("listings.js nopeus puuttuu: " + k, 0);
      if (LJ2.includes("/s-l800.$1")) fail("listings.js: kortti käyttää vielä s-l800", 0);
      if (!/veloWhenFull\(startFull\)/.test(HS2) || !HS2.includes("window.veloFullGo")) fail("home-search.js: koko data ei ole käyttäjän toiminnon takana", 0);
      const sn = (t) => t.slice(t.indexOf("if (!window.veloWhenFull)"), t.indexOf("})(); }", t.indexOf("if (!window.veloWhenFull)")));
      if (sn(LJ2).replace(/\s+/g, "") !== sn(HS2).replace(/\s+/g, "")) fail("veloWhenFull-lohko ei ole sama listings.js:ssä ja home-search.js:ssä", 0);
      // Hätäkorjaus 16.12.2026: hakupalkki ja valikot heti kevyestä luettelosta (etusivu.json lite), ei vasta koko datan jälkeen
      for (const k of ["window.veloLite", "window.veloStubs", "var LITE = !!DATA.partial", "j.fcars = window.veloStubs(j.lite)", "homeBar(); list();", '"Hae autoja"']) if (!LJ2.includes(k)) fail("listings.js kevyt hakupalkki puuttuu: " + k, 0);
      if (!HS2.includes("veloLite(BASE)") || !HS2.includes("veloStubs(j.lite)") || !HS2.includes("LITE=false")) fail("home-search.js: kevyt merkki/malli-luettelo puuttuu", 0);
      // Taustalämmitys ja hyppimättömyys (Patrik 16.12.2026 iltapäivä): koko data lämmitetään ensimmäisen piirron jälkeen, nappi ja luvut valmiina kevyestä datasta
      for (const k of ["window.veloWarm", '"pointerover"', "requestIdleCallback", "400)", "saveData"]) if (!LJ2.includes(k)) fail("listings.js taustalämmitys puuttuu: " + k, 0);
      for (const k of ["if (window.veloWarm) window.veloWarm();", 'DATA = j; pane("l"); featured();', "function liteNoF()", "DATA.lite.ng", "DATA.lite.nr", '"velo-data-v2"', 'localStorage.removeItem("velo-data-v1")', "if (DATA && DATA.partial) { window.__veloP = null; return; }", "if (window.veloStage) window.veloStage();"]) if (!LJ2.includes(k)) fail("listings.js hyppimättömyys puuttuu: " + k, 0);
      if (!HS2.includes("window.veloStage=stage") || !HS2.includes("window.veloWarm()") || !HS2.includes("LITEN")) fail("home-search.js: veloStage / veloWarm / kevyt määrä puuttuu", 0);
      { const HC = fs.readFileSync(path.join(ROOT, "home-search.css"), "utf8"); if (!HC.includes(".xh .hero:not(.stage) .in::after") || !HC.includes(".xh .search:not(:has(.xl-hb)){display:block!important;visibility:hidden")) fail("home-search.css: hakukortin paikkavaraus (CLS) puuttuu", 0); }
      { const E3 = await import("./etusivu.mjs"); const rl = (LJ2.match(/var RARE = (\d+);/) || [])[1]; if (String(E3.RARE) !== rl) fail("etusivu.mjs RARE ei ole sama kuin listings.js RARE", [E3.RARE, rl]);
        const lu = E3.luvut([{ saving: 5 }, { saving: -1, fleet: 10 }, { saving: null, fleet: 99999 }, { fleet: 0 }]); if (lu.ng !== 1 || lu.nr !== 2) fail("etusivu.mjs luvut väärin", lu);
        const rk = E3.rakenna({ cars: [{ make: "Audi", model: "A4", img: "x", saving: 1, fleet: 5 }] }); if (rk.lite.ng !== 1 || rk.lite.nr !== 1 || rk.count !== 1) fail("etusivu.mjs rakenna: ng/nr/count puuttuu", rk.lite); }
      /* OK-napin vaste (16.12.2026): picker ei suorita raskasta suodatusta ennen piirtoa; audit-render mittaa vasteen */
      { const LJ3 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), AR3 = fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8");
        if (!/function afterPaint\(fn\) \{ requestAnimationFrame\(function \(\) \{ setTimeout\(fn, 0\)/.test(LJ3) || !LJ3.includes("function listSoon(") || !LJ3.includes("function pkModels(sel, direct) { afterPaint(")) fail("listings.js: OK-napin viivästetty suodatus (afterPaint / listSoon) puuttuu", 0);
        if (/function pkApply\([^)]*\) \{[^}]*\blist\(\)/.test(LJ3)) fail("listings.js: pkApply ajaa list():in synkronisesti OK-napin painalluksessa", 0);
        if (!AR3.includes("okVasteMs")) fail("audit-render.mjs: OK-napin vastemittaus (okVasteMs) puuttuu", 0); }
      { const AR = fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8"); if (!AR.includes("kokoDataEnnenPiirtoa") || !AR.includes("Math.max(ajat.fcp, 300)")) fail("audit-render.mjs: FCP/300 ms -tarkistus puuttuu", 0); }
      { const E2 = await import("./etusivu.mjs"); const lt = E2.luettelo([{ make: "Audi", model: "A4", fuel: "Bensiini", year: 2010, body: "Sedan" }, { make: "BMW", model: "3 Series", year: 2015 }, { make: "Tesla", model: "", year: 2020 }]);
        if (lt.mm.BMW[0] !== "BMW 3 Series" || !lt.mm.Tesla || lt.mm.Audi[0] !== "A4" || lt.yr[0] !== 2010 || lt.yr[1] !== 2020 || lt.fu[0] !== "Bensiini") fail("etusivu.mjs luettelo väärin", lt);
        if (!E2.rakenna({ cars: [{ make: "Audi", model: "A4", img: "x" }] }).lite) fail("etusivu.mjs: lite puuttuu", 0); }
      if (!/aspect-ratio:16\/10/.test(LC2.slice(LC2.lastIndexOf("CLS-korjaus"))) || !LC2.includes("object-fit:cover")) fail("listings.css: korttikuvan kuvasuhde 16/10 puuttuu", 0); }
    if (/"[^"\n]*(AES-ilmoitus|[Dd]etailing)[^"\n]*"/.test(LJ2)) fail("listings.js: ammattislangia (AES-ilmoitus / detailing) näkyvissä", 0);
  }
  const off = priceBreakdown({ S: { ...S, vienti: { aes: { kaytossa: false } } }, VF: VFd, vin: "1FA6P8CF0J5000002", state: "TX", car: 20000, ship: 1500, year: 2018, make: "FORD", model: "MUSTANG", trim: "GT", text: "", p: 20, pLo: 20, pHi: 20, V: 40000, VLo: 38000, VHi: 42000, taxLo: 8000, taxHi: 8000, tax: 8000, fxRate: 1.1 });
  if (off.aes !== null || Math.abs((b0.totMid - off.totMid) - 200 / 1.1) > 1e-6) fail("AES kaytossa false → ei riviä eikä hintaa", [off.aes, b0.totMid - off.totMid]); }
// Traficomin ikärajat ja valotekniikka (Patrik 13.12.2026, settings.json → valomuutokset.luokat): kaikki kuusi luokkaa, erittelyn työvaiheet ja summat
{ const { modCosts } = await import("./mods.mjs"), fail = (m, x) => { console.error("VIRHE (valoluokat):", m, JSON.stringify(x)); process.exit(1); };
  const VL = S.valomuutokset, M = S.muutoskulut, mid = (o) => (o.lights[0] + o.lights[1]) / 2;
  const T = [
    ["vm1994", { year: 1992, make: "FORD", model: "MUSTANG", trim: "LX" }, 250],
    ["vm1995", { year: 1996, make: "CHEVROLET", model: "CAMARO", trim: "Z28" }, 490],
    ["halogeeni", { year: 2008, make: "FORD", model: "F150", trim: "XLT" }, 690],
    ["xenon", { year: 2012, make: "CADILLAC", model: "ESCALADE", trim: "Platinum", text: "HID xenon headlights" }, 1140],
    ["led", { year: 2021, make: "FORD", model: "F150", trim: "XLT" }, 1390],
    ["led", { year: 2012, make: "JEEP", model: "GRAND CHEROKEE", trim: "", text: "LED headlights" }, 1390],
    ["urheilu", { year: 2019, make: "CHEVROLET", model: "CORVETTE", trim: "Stingray" }, 1650],
    ["urheilu", { year: 2020, make: "FORD", model: "MUSTANG", trim: "GT" }, 1650],
    ["led", { year: 2020, make: "FORD", model: "MUSTANG", trim: "EcoBoost" }, 1390],
  ];
  for (const [k, c, want] of T) {
    const o = modCosts({ ...c, text: c.text || "", n2: false, M, VL });
    if (o.lightClass !== k || mid(o) !== want) fail("luokka " + k + " " + c.year + " " + c.make + " " + c.model, [o.lightClass, o.lights]);
    if (!o.lightsTitle || !o.lightsTitle.includes(String(c.year)) || o.lights[0] !== o.lightParts.reduce((a, x) => a + x.r[0], 0) || o.lights[1] !== o.lightParts.reduce((a, x) => a + x.r[1], 0)) fail("erittely/otsikko " + k, o.lightsTitle);
  }
  const pesurit = (c) => modCosts({ ...c, text: c.text || "", n2: false, M, VL }).lightParts.some((x) => x.k === "pesurit");
  if (!pesurit(T[3][1]) || pesurit(T[2][1])) fail("Xenon-luokassa pesurit, halogeenissa ei", 0);
  if (modCosts({ year: 1992, make: "FORD", model: "MUSTANG", trim: "", text: "", n2: false, M, VL }).lightParts.some((x) => x.k === "takasumuvalo")) fail("ei takasumuvaloa ennen 1998", 0);
  if (modCosts({ year: 1997, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL }).lightParts.some((x) => x.k === "takasumuvalo")) fail("ei takasumuvaloa 1995–1997", 0);
  const hl = modCosts({ year: 2012, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL, headlamp: "HID" });
  if (hl.lightClass !== "xenon") fail("vPIC HID → Xenon", hl.lightClass);
  const eu = modCosts({ year: 2019, make: "BMW", model: "X5", trim: "", text: "", n2: false, M, VL });
  if (eu.lightClass || !eu.lightParts) fail("eurooppalainen merkki käyttää osahinnoittelua", eu.lightClass);
  const off = modCosts({ year: 2021, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL: { ...VL, luokat: undefined } });
  if (off.lightClass) fail("luokat pois → vanha osahinnoittelu", off.lightClass); }

// Traficomin ikärajat ja valotekniikka (Patrik 13.12.2026, settings.json → valomuutokset.luokat): kaikki kuusi luokkaa, erittelyn työvaiheet ja summat
{ const { modCosts } = await import("./mods.mjs"), fail = (m, x) => { console.error("VIRHE (valoluokat):", m, JSON.stringify(x)); process.exit(1); };
  const VL = S.valomuutokset, M = S.muutoskulut, mid = (o) => (o.lights[0] + o.lights[1]) / 2;
  const T = [
    ["vm1994", { year: 1992, make: "FORD", model: "MUSTANG", trim: "LX" }, 250],
    ["vm1995", { year: 1996, make: "CHEVROLET", model: "CAMARO", trim: "Z28" }, 490],
    ["halogeeni", { year: 2008, make: "FORD", model: "F150", trim: "XLT" }, 690],
    ["xenon", { year: 2012, make: "CADILLAC", model: "ESCALADE", trim: "Platinum", text: "HID xenon headlights" }, 1140],
    ["led", { year: 2021, make: "FORD", model: "F150", trim: "XLT" }, 1390],
    ["led", { year: 2012, make: "JEEP", model: "GRAND CHEROKEE", trim: "", text: "LED headlights" }, 1390],
    ["urheilu", { year: 2019, make: "CHEVROLET", model: "CORVETTE", trim: "Stingray" }, 1650],
    ["urheilu", { year: 2020, make: "FORD", model: "MUSTANG", trim: "GT" }, 1650],
    ["led", { year: 2020, make: "FORD", model: "MUSTANG", trim: "EcoBoost" }, 1390],
  ];
  for (const [k, c, want] of T) {
    const o = modCosts({ ...c, text: c.text || "", n2: false, M, VL });
    if (o.lightClass !== k || mid(o) !== want) fail("luokka " + k + " " + c.year + " " + c.make + " " + c.model, [o.lightClass, o.lights]);
    if (!o.lightsTitle || !o.lightsTitle.includes(String(c.year)) || o.lights[0] !== o.lightParts.reduce((a, x) => a + x.r[0], 0) || o.lights[1] !== o.lightParts.reduce((a, x) => a + x.r[1], 0)) fail("erittely/otsikko " + k, o.lightsTitle);
  }
  const pesurit = (c) => modCosts({ ...c, text: c.text || "", n2: false, M, VL }).lightParts.some((x) => x.k === "pesurit");
  if (!pesurit(T[3][1]) || pesurit(T[2][1])) fail("Xenon-luokassa pesurit, halogeenissa ei", 0);
  if (modCosts({ year: 1992, make: "FORD", model: "MUSTANG", trim: "", text: "", n2: false, M, VL }).lightParts.some((x) => x.k === "takasumuvalo")) fail("ei takasumuvaloa ennen 1998", 0);
  if (modCosts({ year: 1997, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL }).lightParts.some((x) => x.k === "takasumuvalo")) fail("ei takasumuvaloa 1995–1997", 0);
  const hl = modCosts({ year: 2012, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL, headlamp: "HID" });
  if (hl.lightClass !== "xenon") fail("vPIC HID → Xenon", hl.lightClass);
  const eu = modCosts({ year: 2019, make: "BMW", model: "X5", trim: "", text: "", n2: false, M, VL });
  if (eu.lightClass || !eu.lightParts) fail("eurooppalainen merkki käyttää osahinnoittelua", eu.lightClass);
  const off = modCosts({ year: 2021, make: "FORD", model: "F150", trim: "", text: "", n2: false, M, VL: { ...VL, luokat: undefined } });
  if (off.lightClass) fail("luokat pois → vanha osahinnoittelu", off.lightClass); }

// Kokonaismassan tarkennus (Patrik 11.12.2026, scripts/verotusarvo.mjs gvwrFor): vPIC-alimalli, vetotapa, EPA-testipaino / vPIC-omamassa + kantavuuslisä
{ const { gvwrFor, etwLookup } = await import("./verotusarvo.mjs"), fail = (m, x) => { console.error("VIRHE (kokonaismassa):", m, JSON.stringify(x)); process.exit(1); };
  const VF0 = vehicleFacts({}, { make: "FORD", model: "F150" }), base = { VF: VF0, make: "FORD", models: ["F150"], year: 2019, table: MASS };
  const all = gvwrFor(base), h4 = gvwrFor({ ...base, drive: "4WD/4-Wheel Drive/4x4" }), h2 = gvwrFor({ ...base, drive: "RWD/ Rear-Wheel Drive" });
  if (h4.lo !== Math.round((all.lo + all.hi) / 2) || h4.hi !== all.hi || h2.lo !== all.lo || h2.hi !== h4.lo) fail("vetotapa puolittaa taulukon välin", [all, h4, h2]);
  const ET = { d: { FORD: { "F150 PICKUP 4WD": [[2019, 5500, 5500, 1]], "F150 PICKUP 2WD": [[2019, 5000, 5000, 1]] }, CHEVROLET: { "TAHOE 4WD": [[2005, 5750, 5750, 1]] } } };
  const et = etwLookup(ET, "FORD", ["F-150"], 2019), et1 = etwLookup(ET, "FORD", ["F150"], 2020);
  if (!et || et.lo !== 5000 || et.hi !== 5500 || !et1 || etwLookup(ET, "FORD", ["MUSTANG"], 2019)) fail("etwLookup (normalisointi, ±1 v)", [et, et1]);
  // Ilman taulukkoriviä: EPA-testipaino − 300 lb + kantavuuslisä korvaa korityypin oletuksen (pickup [600, 900])
  const VFp = vehicleFacts({ BodyClass: "Pickup" }, { make: "X", model: "Y" }), e2 = gvwrFor({ VF: VFp, make: "X", models: ["Y"], year: 2019, body: "Pickup", table: MASS, etw: { lo: 5000, hi: 5500 } });
  const L = MASS.kantavuusLisa.pickup; if (e2.lo !== Math.round(5000 * 0.4536) - 136 + L[0] || e2.hi !== Math.round(5500 * 0.4536) - 136 + L[1] || !/EPA/.test(e2.src)) fail("EPA-testipaino + kantavuuslisä", e2);
  // vPIC-omamassa (NHTSA) + kantavuuslisä kaventaa taulukon väliä, kun osuu siihen
  const VFc = vehicleFacts({ CurbWeightLB: 4100 }, { make: "DODGE", model: "CHALLENGER" }), c1 = gvwrFor({ VF: VFc, make: "DODGE", models: ["CHALLENGER"], year: 2018, table: MASS });
  if (!(c1.lo >= 2250 && c1.hi <= 2450 && c1.hi - c1.lo < 200 && /omamassa/.test(c1.src))) fail("vPIC-omamassa kaventaa", c1);
  // vPIC-alimalli haetaan ennen yleistä mallia
  const sb = gvwrFor({ VF: VF0, make: "JEEP", models: ["WRANGLER UNLIMITED"], year: 2020, table: MASS, sub: ["Grand Cherokee"] });
  if (sb.lo !== MASS.mallit["JEEP|GRAND CHEROKEE"][0] || !/alimalli/.test(sb.src)) fail("vPIC-alimalli ensin", sb);
  // Vanha malli: vuosiraja (Wrangler TJ -2006)
  if (gvwrFor({ ...base, make: "JEEP", models: ["WRANGLER"], year: 2004 }).hi !== MASS.mallit["JEEP|WRANGLER|-2006"][1]) fail("vanhempi malli vuosirajalla", 0); }
// Kilometrikorjaus (Patrik 13.12.2026, scripts/verotusarvo.mjs kmKorjaus): suojarajat vain ääripäille, erittely aina
{ const { kmKorjaus } = await import("./verotusarvo.mjs"), fail = (m, x) => { console.error("VIRHE (kilometrikorjaus):", m, JSON.stringify(x)); process.exit(1); };
  const CF = S.kilometrikorjaus, est = (k) => 20000 * Math.exp(-0.05 * k / 10000); // −5 % / 10 000 km, V(typ) kiinteä
  if (!CF || CF.kmVuosi !== 18000 || CF.korkeaKm !== 200000) fail("settings.kilometrikorjaus puuttuu", CF);
  const age = 5, typ = 90000;
  const k0 = kmKorjaus({ estAt: est, km: typ, age, cfg: CF });
  if (!k0 || k0.typ !== typ || k0.cut || k0.factor !== 1 || k0.effPct !== 0) fail("tyypillinen km: ei korjausta", k0);
  const k1 = kmKorjaus({ estAt: est, km: 70000, age, cfg: CF });
  if (k1.cut || k1.factor !== 1 || !(k1.effPct > 0 && k1.effPct < 15)) fail("lievä poikkeama: ei leikkausta, vaikutus näkyy", k1);
  const kLow = kmKorjaus({ estAt: est, km: 5000, age, cfg: CF });
  if (!kLow.cut || !(kLow.factor < 1) || kLow.kmEff !== typ * CF.matalaOsuus || kLow.effPct > 15 || !/vähän/.test(kLow.why)) fail("erittäin vähän ajettu: hyvitys rajataan", kLow);
  const kHi = kmKorjaus({ estAt: est, km: 400000, age, cfg: CF });
  if (!kHi.cut || !(kHi.factor > 1) || kHi.kmEff !== CF.korkeaKm || kHi.effPct < -30 || !/paljon/.test(kHi.why)) fail("erittäin paljon ajettu: vähennys rajataan", kHi);
  const off = kmKorjaus({ estAt: est, km: 5000, age, cfg: { ...CF, kaytossa: false } });
  if (off.cut || off.factor !== 1) fail("kaytossa false: ei muutosta", off);
  if (kmKorjaus({ estAt: () => null, km: 1, age: 1, cfg: CF }) !== null) fail("estimaatti puuttuu → null", 0); }
// Pickupin lava ja tulli (vehicle-class.mjs dutyFor + price.mjs N2, Patrik 8.12.2026): lava > 50 % akselivälistä tai GVWR > 3 500 kg → 22 %
{ const C2b = "Class 2E: 6,001 - 7,000 lb (2,722 - 3,175 kg)", DUx = (vp, v) => { const VF = vehicleFacts({ BodyClass: "Pickup", GVWR: C2b, DisplacementL: 5.0, ...vp }, { make: "FORD", model: "F150", ...v }); return { VF, D: dutyFor(VF, 0.1) }; };
  const { dutyFor } = await import("./vehicle-class.mjs");
  const T = [
    ["Regular Cab ilman mittoja", DUx({ CabType: "Regular" }), 0.22, true],
    ["Crew Cab 8 ft, NHTSA-mitat (96/168 = 0,57)", DUx({ CabType: "Crew Cab", BedLengthIN: 96, WheelBaseShort: 168 }), 0.22, true],
    ["Crew Cab 5,5 ft, NHTSA-mitat (66,5/145 = 0,46)", DUx({ CabType: "Crew Cab", BedLengthIN: 66.5, WheelBaseShort: 145 }), 0.1, true],
    ["Silverado Crew 6'7\", NHTSA (79,4/157 = 0,506 rajalla)", DUx({ CabType: "Crew Cab", BedLengthIN: 79.4, WheelBaseShort: 157 }), 0.22, false],
    ["Extended Cab ilman lavaa (tyypillisesti 6,5–8 ft)", DUx({ CabType: "Extended Cab" }), 0.22, false],
    ["Extended Cab 6,5 ft lava, akseliväli arvioitu (78/144)", DUx({ CabType: "Extended Cab", BedLengthIN: 78 }), 0.22, false],
    ["Crew Cab 8 ft lava ilmoituksesta, akseliväli arvioitu", DUx({ CabType: "Crew Cab" }, { trim: "XLT SuperCrew 8 ft bed" }), 0.22, false],
    ["Crew Cab ilman lavatietoa (lyhyt oletus)", DUx({ CabType: "Crew Cab" }), 0.1, false],
    ["Tacoma Double Cab 6 ft (keskikoko, arvio)", DUx({ CabType: "Crew Cab", BedLengthIN: 73.5, DisplacementL: 3.5 }, { make: "TOYOTA", model: "TACOMA" }), 0.22, false],
    ["Pitkä lava mutta 2,7 l moottori (8704 ≤ 2 800 cm³)", DUx({ CabType: "Regular", DisplacementL: 2.7 }), 0.1, true]];
  for (const [n, { D }, rate, sure] of T) if (D.rate !== rate || D.sure !== sure) { console.error("VIRHE (lavan tulli):", n, JSON.stringify(D)); process.exit(1); }
  // N2: GVWR-luokan alaraja > 3 500 kg → aina 22 %, myös lyhytlavainen Crew Cab
  const n2 = vehicleFacts({ BodyClass: "Pickup", GVWR: "Class 3: 10,001 - 14,000 lb (4,536 - 6,350 kg)", DisplacementL: 6.7, CabType: "Crew Cab", BedLengthIN: 67, WheelBaseShort: 149 }, { make: "RAM", model: "2500" });
  const B = priceBreakdown({ S, VF: n2, vin: "3C6UR5DL5LG000003", state: "TX", car: 40000, ship: 2000, year: 2020, make: "RAM", model: "2500", trim: "", text: "", p: 30, pLo: 30, pHi: 30, V: 60000, VLo: 55000, VHi: 65000, taxLo: 0, taxHi: 0, tax: 0 });
  if (B.DU.rate !== 0.22 || !B.DU.n2 || B.usSave !== 0) { console.error("VIRHE (N2-tulli):", JSON.stringify(B.DU), B.usSave); process.exit(1); } }
// Vanhat autot (Patrik 14.12.2026): ikäluokkataulukko, 50 % yläraja ja verotusarvon räjähdyssuoja (ikäpolynomi ei ekstrapoloi aineiston yli)
{ const fail = (m, x) => { console.error("VIRHE (vanhat autot):", m, JSON.stringify(x)); process.exit(1); };
  const pOf = (reg, my) => M.estimate({ reg, co2: 0, wltp: false, ev: false, make: "FORD", model: "MUSTANG", kw: 150, km: 100000, fu: "B", my }).p;
  for (const [reg, my, ex] of [["1978-10-01", 1979, 25], ["1991-06-01", 0, 25], ["1992-12-31", 0, 25], ["1993-01-01", 0, 26], ["1997-12-31", 0, 26], ["1998-01-01", 0, 29], ["2002-12-31", 0, 29], ["2003-01-01", 0, 27], ["2007-12-31", 0, 27], ["1992-10-01", 1993, 26], ["1997-10-01", 1998, 29], ["2002-10-01", 2003, 27]])
    if (pOf(reg, my) !== ex) fail("ikäluokka " + reg + " my " + my, [pOf(reg, my), ex]);
  // Alle 4 l: omat prosentit (Patrik 25.12.2026); 4000 cm³ on jo iso moottori
  for (const [reg, cc, ex] of [["1990-06-01", 2000, 24], ["1995-06-01", 3999, 24], ["2000-06-01", 3000, 24], ["2005-06-01", 3500, 25], ["1990-06-01", 4000, 25], ["2000-06-01", 5700, 29]]) {
    const p = M.estimate({ reg, co2: 0, wltp: false, ev: false, make: "FORD", model: "MUSTANG", kw: 150, km: 100000, fu: "B", cc }).p;
    if (p !== ex) fail("ikäluokka + moottori " + reg + " " + cc, [p, ex]); }
  // 2008 ja myöhemmin: CO2-taulukko, ei ikäluokkataulukkoa
  if (M.rate("2008-01-01", 150, false, false).p === 27) fail("2008 käyttää CO2-taulukkoa", M.rate("2008-01-01", 150, false, false));
  // Yläraja 50 %: mikään CO2-arvo eikä pOv-ohitus ylitä
  for (const reg of ["2008-01-01", "2009-06-01", "2013-01-01", "2017-01-01", "2019-06-01"]) for (const W of [false, true]) for (let c = 0; c <= 400; c += 5) { const r = M.rate(reg, c, W, false); if (r && r.p != null && r.p > 50) fail("p > 50 %", [reg, W, c, r.p]); }
  if (M.estimate({ reg: "1990-01-01", co2: 0, wltp: false, ev: false, make: "FORD", model: "MUSTANG", kw: 150, km: 1000, fu: "B", price: 10000, pOv: 80, pSrc: "testi" }).p !== 50) fail("pOv > 50 ei rajattu", 0);
  // Räjähdyssuoja: nelitahoinen haku (1979–1997) ei tuota järjetöntä verotusarvoa millään teholla / km:llä (aiemmin 10^7 – 10^31 €)
  for (const [mk, md, y] of [["LAND ROVER", "DEFENDER", 1979], ["LAND ROVER", "DEFENDER 90", 1994], ["LAND ROVER", "DEFENDER", 1997], ["FORD", "MUSTANG", 1993], ["FORD", "MUSTANG LX", 1993]])
    for (let kw = 20; kw <= 450; kw += 10) for (const km of [0, 100000, 400000]) for (const fu of ["B", "D"]) {
      const e = M.estimate({ reg: (y - 1) + "-10-01", co2: 0, wltp: false, ev: false, make: mk, model: md, kw, km, fu, my: y });
      if (e && !e.error && e.V && !(e.V < 1e6 && e.taxHigh < 5e5)) fail("verotusarvo räjähti", [mk, md, y, kw, km, fu, e.V, e.taxHigh]); }
  // Hintaerittely: autovero = verotusarvo x p <= 50 % verotusarvosta, loppuhinta järkevä (< 1 M€) neljälle autolle
  const OLD = price.slice(-4);
  for (const x of OLD) { if (x.p > 50 || !(x.total[2] < 1e6) || !(x.autovero[1] <= x.V[2] * 0.5 + 1)) fail("vanhan auton hinta", x); }
  if (OLD.map((x) => x.p).join() !== "25,26,26,26") fail("vanhojen autojen veroprosentit", OLD.map((x) => x.p)); }
// Ennen 1.1.2008 autojen korkean autoveroprosentin selite (Patrik 16.12.2026): vain teksti, vero ja golden eivät muutu
{ const fail = (m, x) => { console.error("VIRHE (vanhan auton veroselite):", m, JSON.stringify(x)); process.exit(1); };
  const LJ3 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), CJ3 = fs.readFileSync(path.join(ROOT, "calc.js"), "utf8");
  const i0 = LJ3.indexOf("function oldTaxNote"), i1 = LJ3.indexOf("/* USA-alkuperätulli 0 %");
  if (i0 < 0 || i1 < i0) fail("listings.js: oldTaxNote puuttuu", 0);
  const note = new Function(LJ3.slice(i0, i1) + "; return oldTaxNote;")();
  const est = (reg, my) => M.estimate({ reg, co2: 0, wltp: false, ev: false, make: "FORD", model: "MUSTANG", kw: 150, km: 100000, fu: "B", my });
  for (const [reg, my, show] of [["1994-06-01", 0, true], ["1990-06-01", 0, true], ["2000-06-01", 0, true], ["2005-06-01", 0, true]]) {
    const e = est(reg, my), h = note({ p: e.p, pSrc: e.pSource });
    if (!!h !== show) fail("selite " + reg + " my " + my + " p " + e.p, h); }
  if (note({ p: 44, pSrc: "verotaulukko 1, laki 1316/2011" })) fail("2008+ CO2-taulukon auto ei saa selitettä", 0);
  if (!note({ p: 38, pSrc: "vertailuvero (ennen 2008)", co2src: "ennen 2008 käyttöön otettu: vertailuvero" })) fail("vanha tallennettu data (co2src) ei näytä selitettä", 0);
  if (!/carbNote\(A\) \+ oldTaxNote\(A\)/.test(LJ3)) fail("listings.js: selite autoverorivillä", 0);
  if (!/\/ikäluokkataulukko\/i\.test\(String\(r\.pSource/.test(CJ3)) fail("calc.js: selite laskurissa", 0);
  if (/massan/.test(LJ3.slice(i0, i1))) fail("selite ei saa väittää massaperustetta (ikäluokkataulukko ei käytä massaa)", 0);
  console.log("OK: ennen 2008 autojen veroselite (ikäluokkataulukko, listings.js + calc.js)");
}
// Traficom-kappalemäärät kahdella tasolla + puuttuva mittarilukema (Patrik 14.12.2026, scripts/traficom-malli.mjs, mittarilukema.mjs, listings.js).
// Lukee Traficomin kannan (data/fleet.json, fleet_detail.json); tarkistaa vain säännöt (ei kappalemääriä), joten puolivuosittainen päivitys ei riko testiä.
{ const TM = await import("./traficom-malli.mjs"), { mittarilukema } = await import("./mittarilukema.mjs");
  const fail = (m, x) => { console.error("VIRHE (Traficom-mallit / mittarilukema):", m, JSON.stringify(x)); process.exit(1); };
  const FL = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fleet.json"), "utf8")).d, FDD = JSON.parse(fs.readFileSync(path.join(ROOT, "data/fleet_detail.json"), "utf8")).d;
  const keysOf = (mk) => [...Object.keys(FL[mk] || {}), ...Object.keys(FDD[mk] || {})];
  const koko = (mk, base) => TM.kokoMalliKpl(base, mk, FL[mk], FDD[mk]);
  // Sama malli = perusmallin detail-rivit rajattuna versioon (kuten fetch-listings.mjs fleetDetail) → ei voi ylittää kokoa
  const sama = (mk, base, txt) => { const ks = Object.keys(FDD[mk] || {}).filter((k) => TM.osuuMalliin(k, base, mk)), v = TM.versioTunnus(txt, base, mk, ks);
    let n = 0; for (const k of ks) { const sf = TM.versioPaate(k, base, mk); if (!v || !sf || sf.indexOf(v) === 0) for (const r of FDD[mk][k]) n += r[5]; } return TM.samaMalliKpl(n, koko(mk, base)); };
  // 1) Land Rover Defender Base 3dr 4WD SUV -> koko malli = Defender-kanta, sama <= koko
  const lr = TM.perusMalliKanta("LAND ROVER", "Defender Base 3dr 4WD SUV", null, keysOf("LAND ROVER"));
  if (lr !== "DEFENDER") fail("Defender-perusmalli", lr);
  const kD = koko("LAND ROVER", lr);
  if (!(kD > 0) || kD < (FL["LAND ROVER"].DEFENDER || 0)) fail("Defenderin kanta puuttuu", kD);
  for (const t of ["Defender Base 3dr 4WD SUV", "110 HSE", "90", "130 S", ""]) { const s = sama("LAND ROVER", lr, t); if (!(s >= 0 && s <= kD)) fail("Defender: sama > koko", [t, s, kD]); }
  if (TM.perusMalli("LAND ROVER", "LAND ROVER DEFENDER 110 S CARFAX CERT") !== "DEFENDER" || TM.perusMalli("Land Rover", "x", "Defender") !== "DEFENDER") fail("Defender: merkki tekstissä / vPIC Model", 0);
  // 2) Ford GT - Carbon Wheels... -> vain Ford GT, ei Mustang GT:tä
  const gt = TM.perusMalliKanta("FORD", "GT - Carbon Wheels, Lightweight Pkg", null, keysOf("FORD"));
  if (gt !== "GT") fail("Ford GT -perusmalli", gt);
  const gtKeys = keysOf("FORD").filter((k) => TM.osuuMalliin(k, gt, "FORD"));
  if (gtKeys.some((k) => /MUSTANG/.test(k))) fail("Ford GT summautuu Mustang GT:hen", gtKeys);
  if (!(koko("FORD", "GT") < koko("FORD", "MUSTANG"))) fail("Ford GT >= Mustang", [koko("FORD", "GT"), koko("FORD", "MUSTANG")]);
  if (TM.perusMalliKanta("FORD", "Mustang GT", null, keysOf("FORD")) !== "MUSTANG") fail("Mustang GT -> MUSTANG", 0);
  if (keysOf("FORD").some((k) => TM.osuuMalliin(k, "MUSTANG", "FORD") && /MACHE/.test(k))) fail("Mustang ei saa sisältää Mach-E:tä", 0);
  // 1b) Luokkamalli: "E-Class ... E 63 S" -> versio 63 (ei koko E-sarja, Patrik 25.12.2026); sama malli <= koko, selvästi alle koko E-sarjan
  { const mb = "MERCEDES-BENZ", eb = TM.perusMalliKanta(mb, "E-Class", null, keysOf(mb)), eks = Object.keys(FDD[mb] || {}).filter((k) => TM.osuuMalliin(k, eb, mb));
    if (TM.versioTunnus("E-Class AMG E 63 S 4MATIC+ Sedan", eb, mb, eks) !== "63") fail("E63-versiotunnus", eb);
    if (TM.versioTunnus("E-Class E 450 RWD Cabriolet W/AMG Line", eb, mb, eks) !== "450") fail("E450-versiotunnus", eb);
    if (TM.versioTunnus("E350 CABRIOLET HEATED SEATS", eb, mb, eks) !== "350") fail("E350-versiotunnus", eb);
    // "EQE5004MATIC" = EQE 500 4MATIC; "335is" -> 35 (BMW-sarja); "A 35" ilman rekisteririviä -> 35 eikä koko A-sarja
    const vt = (mk, md, txt) => { const b = TM.perusMalliKanta(mk, md, null, keysOf(mk)); return TM.versioTunnus(txt, b, mk, Object.keys(FDD[mk]).filter((k) => TM.osuuMalliin(k, b, mk))); };
    for (const [mk, md, txt, want] of [[mb, "EQE-Class", "EQE EQE 500 4MATIC Sedan", "500"], [mb, "A-Class", "A-Class AMG A 35 AWD 4MATIC", "35"], [mb, "S-Class", "S-Class 4MATIC 33 SERVICE", ""],
      ["BMW", "3-Series", "3-Series 335i xDrive Coupe 2D", "35I"], ["BMW", "5-Series", "5-Series 528i xDrive Sedan", "28I"], ["BMW", "4-Series", "4-Series Gran Coupe", ""]]) if (vt(mk, md, txt) !== want) fail("versiotunnus", [md, txt, vt(mk, md, txt), want]);
    if (TM.kantaAvain("AMGC63S", "MERCEDES-AMG") !== "C63S" || TM.kantaAvain("AMGGTC", "MERCEDES-AMG") !== "AMGGTC") fail("MERCEDES-AMG-avain", 0);
    const e63 = sama(mb, eb, "AMG E 63 S 4MATIC+ Sedan"), eAll = sama(mb, eb, "");
    if (!(e63 < 2000 && e63 < eAll / 5)) fail("E63 sama malli liian suuri", [e63, eAll]); }
  // Muut puhdistukset: F-150 / F150, sama <= koko aina, tunnistamaton -> "", ei löydy -> 0 kpl
  const PM = [["FORD", "F-150 Lariat SuperCrew", "F-150"], ["FORD", "F150 XLT 4X4", "F150"], ["LAND ROVER", "Range Rover Sport HSE", "RANGE ROVER SPORT"], ["MAZDA", "MX-5 Miata", "MX-5"],
    ["JEEP", "Grand Cherokee L Limited", "GRAND CHEROKEE"], ["TESLA", "Model 3 Long Range", "MODEL 3"], ["BMW", "3-Series", "3-SERIES"], ["KIA", "Other", ""], ["FORD", "", ""]];
  for (const [mk, md, want] of PM) { const b = TM.perusMalliKanta(mk, md, null, keysOf(mk)); if (b !== want) fail("perusmalli", [mk, md, b, want]); }
  if (TM.Z(TM.perusMalliKanta("FORD", "F-150 Lariat", null, keysOf("FORD"))) !== "F150" || koko("FORD", "F-150") !== koko("FORD", "F150")) fail("F-150 = F150", 0);
  if (TM.osuuMalliin("F1500", "F-150", "FORD") || !TM.osuuMalliin("2DMUSTANGGT", "MUSTANG", "FORD") || TM.osuuMalliin("RANGEROVERSPORT", "RANGE ROVER", "LAND ROVER")) fail("avainvertailu", 0);
  if (TM.samaMalliKpl(900, 500) !== 500 || TM.samaMalliKpl(null, 500) !== 0 || TM.samaMalliKpl(null, null) !== null || TM.samaMalliKpl(3, 500) !== 3) fail("sama <= koko", 0);
  // 3) Mittarilukema: tuntematon (null/undefined/tyhjä) -> laskentaan tyypillinen ajo ja "–"; vahvistettu 0 -> 0 km laskentaan ja "0 km" (Patrik 14.12.2026)
  const now = new Date("2026-12-14T12:00:00Z");
  for (const raw of [null, undefined, "", "  ", NaN, -1]) { const m = mittarilukema({ miles: raw, year: 2015, reg: "2014-10-01", today: now });
    if (m.km !== null || !m.puuttuu || !(m.kmLaskenta > 100000)) fail("tuntematon km ei anna tyypillistä ajoa", [raw, m]); }
  const mN = mittarilukema({ miles: undefined, year: 2011, reg: "2010-10-01", today: now });
  if (mN.km !== null || !(mN.kmLaskenta > 0)) fail("puuttuva km laskennassa", mN);
  for (const raw of [0, "0"]) for (const [y, reg] of [[2015, "2014-10-01"], [2026, "2025-10-01"]]) { const m = mittarilukema({ miles: raw, year: y, reg, today: now });
    if (m.km !== 0 || m.kmLaskenta !== 0 || m.puuttuu) fail("vahvistettu 0 km pitää säilyä nollana", [raw, y, m]); }
  const mOk = mittarilukema({ miles: 10000, year: 2020, reg: "2019-10-01", today: now });
  if (mOk.km !== 16093 || mOk.puuttuu) fail("oikea km", mOk);
  const LJ = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), src = (LJ.match(/function kmTxt\(c\) \{[^\n]*\}/) || [])[0];
  if (!src) fail("listings.js kmTxt puuttuu", 0);
  const kmTxt = new Function("fmt", src + "; return kmTxt;")((n) => String(n));
  for (const c of [{ km: null, year: 2015 }, { km: undefined, year: 2015 }, { km: 0, year: 2015 }, { km: "", year: 2015 }, { km: null, kmPuuttuu: true, year: 2015 }, { km: 0, kmPuuttuu: true, kmVahvistettu: true, year: 2015 }]) if (kmTxt(c) !== "–") fail("tuntematon km ei näy viivana", c);
  for (const c of [{ km: 0, kmVahvistettu: true, year: 2015 }, { km: 0, kmVahvistettu: true, year: 2026 }]) if (kmTxt(c) !== "0 km") fail("vahvistettu 0 km ei näy muodossa 0 km", c);
  // Hakurajaukset sallivat 0 mailia (Patrik 14.12.2026): MarketCheck / auto.dev 0..max, FB ei hylkää puuttuvaa tai 0:aa
  const FLs = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8"), FBs = fs.readFileSync(path.join(ROOT, "tools/fetch-fbmp.mjs"), "utf8");
  if (!/"miles_range", "0-"/.test(FLs) || !/"retailListing\.miles", "0-"/.test(FLs) || /"(miles_range|retailListing\.miles)", "1-"/.test(FLs)) fail("MarketCheck / auto.dev mailirajaus pitää olla 0..max", 0);
  const fbRule = (FBs.match(/if \(([^\n]*)\) return "mailit";/) || [])[1];
  if (!fbRule || /!c\.miles/.test(fbRule)) fail("FB hylkää puuttuvan tai 0 mailin auton", fbRule);
  { const f = new Function("c", "C", "return " + fbRule), C0 = { maxMiles: 150000 };
    if (f({ miles: null }, C0) || f({ miles: 0 }, C0) || !f({ miles: 200000 }, C0)) fail("FB mailisääntö: null ja 0 sallittu, yli max hylätään", fbRule); }
  // Lähde ilmoittaa 0 -> kmVahvistettu; tyhjä -> ei (calc-putki ei muuta puuttuvaa nollaksi)
  if (!/miles === 0 \? \{ kmVahvistettu: true \}/.test(FLs)) fail("kmVahvistettu puuttuu fetch-listings.mjs:stä", 0);
  if (kmTxt({ km: 12000, year: 2015 }) !== "12000 km") fail("km-teksti", kmTxt({ km: 12000, year: 2015 }));
  if (/\(c\.km\)\s*\+\s*" km"/.test(LJ.replace(src, "")) || (LJ.match(/kmTxt\(c\)/g) || []).length < 3) fail("listings.js: kortti ja ilmoitus käyttävät kmTxt()", 0);
  if (!/Ei tiedossa/.test(LJ) || !/Math\.min\(c\.fleet, c\.fleetModel\)/.test(LJ)) fail("listings.js: Ei tiedossa / sama <= koko", 0); }
// 0 mailin uudet / esittelyautot sallitaan, mopot / skootterit / moottoripyörät / mönkijät estetään (Patrik 15.12.2026, scripts/mopo.mjs).
{ const { onMopo } = await import("./mopo.mjs"), { julkaisuSyy: jS } = await import("./julkaisu.mjs"), { mittarilukema: mL } = await import("./mittarilukema.mjs");
  const fail = (m, x) => { console.error("VIRHE (0 mailia / mopot):", m, JSON.stringify(x)); process.exit(1); };
  const ml = mL({ miles: 0, year: 2026, reg: "2026-01-01", today: new Date("2026-12-15") });
  if (ml.km !== 0 || ml.puuttuu) fail("0 mailin uusi auto pitää säilyä 0 km:nä", ml);
  const ml2 = mL({ miles: null, year: 2026, reg: "2026-01-01", today: new Date("2026-12-15") });
  if (ml2.km !== null || !ml2.puuttuu) fail("tuntematon km pitää säilyä tuntemattomana", ml2);
  const FLs2 = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8"), FBs2 = fs.readFileSync(path.join(ROOT, "tools/fetch-fbmp.mjs"), "utf8"), EBs2 = fs.readFileSync(path.join(ROOT, "scripts/ebay-fetcher.mjs"), "utf8");
  if (!/"miles_range", "0-"/.test(FLs2) || !/"retailListing\.miles", "0-"/.test(FLs2)) fail("MarketCheck / auto.dev 0..max", 0);
  for (const [n, t] of [["fetch-listings", FLs2], ["fetch-fbmp", FBs2], ["ebay-fetcher", EBs2]]) if (!/onMopo\(/.test(t)) fail("mopoesto puuttuu hakuvaiheesta: " + n, 0);
  if (!/c\.mopo = onMopo\(/.test(FLs2)) fail("mopoesto puuttuu julkaisusäännöstä", 0);
  const hylka = [{ make: "Harley-Davidson", model: "Sportster" }, { make: "Vespa", model: "GTS 300" }, { make: "Honda", model: "Elite", body: "Motorcycle - Scooter" }, { make: "Yamaha", model: "Raptor 700" },
    { make: "Polaris", model: "RZR" }, { make: "Club Car", model: "Precedent" }, { make: "Honda", model: "CRF450", title: "Honda CRF450 dirt bike" }, { make: "X", model: "Y", vehicleType: "MOTORCYCLE" },
    { make: "Z", model: "Y", title: "2021 Z moped 50cc" }, { make: "Other Makes", model: "", body: "Low Speed Vehicle [LSV]/Neighborhood Electric Vehicle [NEV]" }, { make: "Z", model: "Y", title: "Utility ATV" }];
  for (const c of hylka) if (!onMopo(c)) fail("mopo / skootteri / moottoripyörä / mönkijä pitää hylätä", c);
  const ok = [{ make: "Ford", model: "F-150", trim: "Harley-Davidson", body: "Pickup" }, { make: "Ram", model: "1500", trim: "Quad Cab" }, { make: "Suzuki", model: "Grand Vitara" }, { make: "Honda", model: "Civic", body: "Sedan/Saloon" },
    { make: "Triumph", model: "TR6" }, { make: "KTM", model: "X-Bow" }, { make: "Tesla", model: "Model Y", body: "Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)" }, { make: "Jeep", model: "Wrangler" }];
  for (const c of ok) if (onMopo(c)) fail("tavallinta autoa ei saa hylätä", [c, onMopo(c)]);
  const J = { total: { mid: 10000 }, fiPrice: 20000 };
  if (!jS(J)) fail("perusauto pitää julkaista", jS(J));
  if (jS({ ...J, mopo: "Moottoripyörä" }) !== null) fail("mopo ei saa läpäistä julkaisusääntöä", 0); }
// Ilmoitusten rikastus ja emojisuodatin (Patrik 15.12.2026, scripts/teksti.mjs): emojit pois 100 %, myyjän kuvaus, mittarilukema tekstistä, turvallisuus- ja lisävarustelistat.
{ const TX = await import("./teksti.mjs"), EBm = await import("./ebay-fetcher.mjs");
  const fail = (m, x) => { console.error("VIRHE (rikastus / emojit):", m, JSON.stringify(x)); process.exit(1); };
  // 1) Emojit ja koristesymbolit poistuvat kaikista teksteistä, tavallinen typografia säilyy
  const EM = ["🔥", "🚗", "✅", "⭐", "💯", "📞", "❤️", "1️⃣", "🇫🇮", "👍🏽", "➡️", "✔", "★", "☆", "●", "■", "✨", "‼️", "☎", "⚡", "🏎️", "🅿", "⛔", "⚠", "◆", "►", "❌", "✓", "🔑", "💰", "👨‍👩‍👧"];
  for (const e of EM) { const t = TX.poistaEmojit("Hieno auto " + e + " myydään " + e + e); if (TX.onEmoji(t)) fail("emoji ei poistunut", [e, t]); if (t !== "Hieno auto myydään") fail("emojin poiston jälki", [e, t]); }
  const KEEP = "Ford F-150 · 5,0 l – Lariat … 10 000 € 20° 2×4 ™ © → ≤ CO₂ ä ö é";
  if (TX.poistaEmojit(KEEP) !== KEEP) fail("tavallinen typografia hävisi", TX.poistaEmojit(KEEP));
  const NEST = TX.poistaEmojitKaikki({ a: "🔥x", b: ["🚗y", { c: "✅z" }], n: 5 });
  if (NEST.a !== "x" || NEST.b[0] !== "y" || NEST.b[1].c !== "z" || NEST.n !== 5) fail("syvä emojisuodatus", NEST);
  // 2) Selain: listings.js käyttää samaa suodatinta ja puhdistaa datan, HTML-tulosteen ja käännöksen
  const LJ2 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8");
  { const M = [["Ram", "2020 Ram 1500"], ["Ram", "x"], ["RAM", "2018 RAM 1500 SLT"], ["GMC", "2020 GMC Sierra"], ["Ford", "2020 Ford F-150"]].map(([make, title]) => ({ make, title }));
    if (TX.yhtenaistaMerkit(M) !== 1 || M[2].make !== "Ram" || M[2].title !== "2018 Ram 1500 SLT" || M[3].make !== "GMC" || TX.yhtenaistaMerkit(M) !== 0) fail("merkin kirjoitusasu", M); }
  if (!LJ2.includes(JSON.stringify(TX.EMOJI_SRC))) fail("listings.js: emojisuodattimen lähde poikkeaa scripts/teksti.mjs:stä", 0);
  { const blk = (LJ2.match(/if \(!window\.veloNoEmoji\) \{[\s\S]*?\n\}\n/) || [])[0]; if (!blk) fail("listings.js: veloNoEmoji puuttuu", 0);
    const w = {}; new Function("window", blk)(w);
    for (const e of EM) if (w.veloNoEmoji("A " + e + " B") !== "A B") fail("selaimen suodatin ei poista emojia", e);
    const j = w.veloCleanData({ cars: [{ title: "🔥 2019 Ford 🚗", city: "Miami ✅", year: 2019 }] });
    if (j.cars[0].title !== "2019 Ford" || j.cars[0].city !== "Miami" || j.cars[0].year !== 2019) fail("veloCleanData", j); }
  if (!/function esc\(s\) \{ return window\.veloNoEmoji\(/.test(LJ2) || !/veloCleanData\(old\)/.test(LJ2) || !/veloNoEmoji\(t\); b\._fi/.test(LJ2)) fail("listings.js: esc / datalataus / käännös eivät suodata emojeja", 0);
  // 3) Käyttöliittymän tiedostoissa ei ole emojeja eikä koristesymboleja
  for (const f of ["listings.js", "listings.css", "home-search.js", "home-search.css", "calc.js", "calc.html", "jarjestelmakartta.html", "scripts/vin-decode.mjs", "scripts/mods.mjs", "scripts/price.mjs"]) {
    const t = fs.readFileSync(path.join(ROOT, f), "utf8"); if (TX.onEmoji(t)) { const m = t.match(new RegExp(TX.EMOJI_SRC, "u")); fail("emoji tai koristesymboli tiedostossa " + f, m && m[0]); } }
  // 4) Myyjän kuvaus: HTML, mainosroska, linkit ja puhelinnumerot pois, emojit pois, enintään 1 500 merkkiä
  const D = TX.siivoaKuvaus("<div><style>.x{color:red}</style><p>🔥 Clean one owner <b>F-150</b> 🚗✅ with leather seats &amp; sunroof.</p><p>Call us today! 555-123-4567</p><p>Visit www.dealer.example.com or email sales@dealer.com</p><ul><li>Tow package</li><li>New tires</li></ul></div>");
  if (/<|>|&amp;|style|555|www|@|Call us|Visit/.test(D) || TX.onEmoji(D) || !/Clean one owner F-150 with leather seats & sunroof\./.test(D) || !/Tow package/.test(D)) fail("kuvauksen siivous", D);
  const LONG = TX.siivoaKuvaus(Array.from({ length: 400 }, (_, i) => "Rivi " + i + " kertoo auton kunnosta ja huollosta.").join(" "));
  if (LONG.length > 1500 || LONG.length < 1000) fail("kuvaus pitää rajata 1 500 merkkiin", LONG.length);
  if (TX.siivoaKuvaus("🔥🔥🔥") !== "" || TX.siivoaKuvaus("") !== "" || TX.siivoaKuvaus(null) !== "") fail("tyhjä kuvaus", 0);
  // 5) Mittarilukema: kentät, otsikko ja kuvaus; takuutekstit ja matkat pois; tekstistä ei koskaan 0
  const LM = [["45,000 miles", 45000], ["45k miles", 45000], ["45K mi", 45000], ["82,500 mi", 82500], ["Mileage: 45,000", 45000], ["Odometer reads 33,210", 33210], ["only 12K original miles", 12000], ["72,000 km", 44739],
    ["100,000 mile warranty", null], ["5 year/60,000 mile powertrain warranty", null], ["within 50 miles of NYC", null], ["300 miles of range", null], ["oil change every 5,000 miles", null],
    ["up to 100,000 miles", null], ["2019 Ford 15,000 miles and 100,000 mile warranty", 15000], ["45,000 miles and 46,000 miles", null], ["0 miles", null], ["new car", null], ["", null]];
  for (const [t, want] of LM) if (TX.lueMailit(t) !== want) fail("lueMailit", [t, TX.lueMailit(t), want]);
  const MV = [[45000, 45000], ["45,000", 45000], ["45K", 45000], ["72000 km", 44739], [{ value: 100000, unitCode: "KMT" }, 62137], [0, 0], ["0", 0], ["n/a", null], ["", null], [null, null], [undefined, null]];
  for (const [v, want] of MV) if (TX.milesFromValue(v) !== want) fail("milesFromValue", [v, TX.milesFromValue(v), want]);
  // eBay: Item Specifics, conditionDescriptors, otsikko ja kuvaus; 0 vain rakenteisesta kentästä; kuvaus ja varusteet emojittomina
  const EA = (extra = {}, aspects = []) => ({ itemId: "v1|1|0", title: "2019 Ford F-150 Lariat 🔥", localizedAspects: [{ name: "VIN (Vehicle Identification Number)", value: "1FTEW1E4XKFA00001" }, { name: "Year", value: "2019" }, { name: "Make", value: "Ford" }, { name: "Model", value: "F-150" }, ...aspects], itemLocation: { stateOrProvince: "NJ" }, ...extra });
  const SS = { minVuosi: 0, maxMailit: 150000 }, CF = { vainPuhdasTitle: false };
  const md = (it) => EBm.mapDetail(it, CF, SS);
  if (md(EA({}, [{ name: "Mileage", value: "45,120" }])).miles !== 45120) fail("eBay Mileage-kenttä", 0);
  if (md(EA({}, [{ name: "Odometer", value: "72000 km" }])).miles !== 44739) fail("eBay Odometer km -> mailit", 0);
  if (md(EA({ conditionDescriptors: [{ name: "Mileage", values: [{ content: "30,500" }] }] })).miles !== 30500) fail("eBay conditionDescriptors", 0);
  { const d = md(EA({ description: "<p>Nice truck. Odometer reads 61,000 miles. 5 year/100,000 mile warranty.</p>" })); if (d.miles !== 61000 || d.mOk !== true || d.ms !== 1) fail("eBay mailit kuvauksesta", d); }
  { const d = md(EA({ title: "2019 Ford F-150 45k miles" })); if (d.miles !== 45000) fail("eBay mailit otsikosta", d.miles); }
  { const d = md(EA({ description: "Free 100,000 mile warranty included" })); if (d.miles !== null || d.mOk) fail("takuuteksti ei saa olla mittarilukema", d); }
  { const d = md(EA({}, [{ name: "Mileage", value: "0" }])); if (d.miles !== 0 || d.mOk !== true || d.ms) fail("vahvistettu 0 mailia rakenteisesta kentästä", d); }
  { const d = md(EA({ description: "<p>🔥🔥 Brand new 0 miles!</p>" })); if (d.miles !== null) fail("tekstistä ei saa päätellä 0 mailia", d); }
  { const d = md(EA({ description: "<div>🔥 Clean title ✅ <b>one owner</b>. Call 555-123-4567 now!</div>" }, [{ name: "Options", value: "Leather Seats, Navigation System, Sunroof" }, { name: "Safety Features", value: "Backup Camera, Blind Spot Monitor, ABS" }, { name: "Trim", value: "Lariat 🔥" }]));
    if (TX.onEmoji(JSON.stringify(d)) || /555/.test(d.desc) || !/one owner/.test(d.desc) || d.ot !== "2019 Ford F-150 Lariat" || d.trim !== "Lariat") fail("eBay kuvaus / otsikko / trim emojittomina", d);
    if (!d.fv.includes("Nahkaverhoilu") || !d.fv.includes("Navigointijärjestelmä") || !d.fv.includes("Kattoluukku / panoraamakatto") || !d.ft.includes("Peruutuskamera") || !d.ft.includes("Kuolleen kulman varoitin") || !d.ft.includes("ABS-jarrut") || d.k !== EBm.MUISTI_VERSIO) fail("eBay varusteet suomeksi", d);
    const row = EBm.toRow("v1|1|0", d, { itemLocation: { stateOrProvince: "NJ" }, price: { value: "20000" } }, "x");
    if (!row.kuvaus || !row.varusteet || !row.otsikko || row.retailListing.miles !== null) fail("eBay toRow kuvaus / varusteet", row); }
  // 6) Turvallisuus- ja lisävarustelistat suomeksi
  { const V = TX.luokitteleVarusteet(["Leather Seats, Navigation System", "No sunroof"], "Adaptive cruise control, blind spot monitor, Apple CarPlay, Android Auto, 4WD, backup camera, heated and ventilated seats, LED headlights, tow package, lane departure warning, tire pressure monitoring, ABS brakes, stability control");
    for (const w of ["Nahkaverhoilu", "Navigointijärjestelmä", "Neliveto", "Istuinlämmitys", "Tuuletetut istuimet", "LED-ajovalot", "Apple CarPlay", "Android Auto", "Vetokoukku / hinauspaketti"]) if (!V.v.includes(w)) fail("varuste puuttuu", [w, V.v]);
    for (const w of ["Mukautuva vakionopeudensäädin", "Kuolleen kulman varoitin", "Peruutuskamera", "Kaistavahti", "Rengaspaineiden valvonta", "ABS-jarrut", "Ajonvakautusjärjestelmä (ESC)"]) if (!V.t.includes(w)) fail("turvavaruste puuttuu", [w, V.t]);
    if (V.v.includes("Kattoluukku / panoraamakatto")) fail("kielletty varuste (No sunroof) ei saa näkyä", V.v);
    const all = V.t.concat(V.v); if (all.some((x) => /[a-z]{4,} (seats|camera|monitor)/i.test(x))) fail("varusteet pitää olla suomeksi", all); }
  { const VP = [["Turvallisuus", ["ABS-jarrut", "Turvatyynyt: edessä, sivuilla"]], ["Ajoavustimet", ["Peruutuskamera"]], ["Valot ja mukavuus", ["LED-ajovalot", "Avaimeton käynnistys"]]];
    const L = TX.varusteListat({ vpic: VP, valmis: { t: ["ABS-jarrut"], v: [] }, items: ["Air bags, ABS, Leather seats"], text: "backup camera" });
    if (L.t.filter((x) => /^ABS/.test(x)).length !== 1 || L.t.filter((x) => /^Turvatyynyt/.test(x)).length !== 1 || L.t.filter((x) => /^Peruutuskamera/.test(x)).length !== 1) fail("turvalistan kaksoiskappaleet", L.t);
    if (!L.v.includes("LED-ajovalot") || !L.v.includes("Nahkaverhoilu") || L.v.filter((x) => x === "LED-ajovalot").length !== 1) fail("varustelistan yhdistäminen", L.v); }
  // 7) Johdotus: lähteet käyttävät moduulia, näkymä näyttää kuvauksen ja kaksi listaa
  const FL3 = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8"), FB3 = fs.readFileSync(path.join(ROOT, "tools/fetch-fbmp.mjs"), "utf8"), EB3 = fs.readFileSync(path.join(ROOT, "scripts/ebay-fetcher.mjs"), "utf8");
  for (const [n, t] of [["fetch-listings", FL3], ["fetch-fbmp", FB3], ["ebay-fetcher", EB3]]) if (!/from "(\.\.\/scripts|\.)\/teksti\.mjs"/.test(t)) fail("teksti.mjs ei ole käytössä: " + n, 0);
  if (!/poistaEmojitKaikki\(L\.vehicle/.test(FL3) || !/lueMailit\(L\.otsikko\) \?\? lueMailit\(kuvaus\)/.test(FL3) || !/varusteListat\(/.test(FL3) || !/x\.d = kuv/.test(FL3)) fail("fetch-listings: rikastus puuttuu", 0);
  if (!/Myyjän kuvaus/.test(LJ2) || !/"Turvallisuusvarusteet"/.test(LJ2) || !/"Varusteet"/.test(LJ2) || !/c\.safety = x\.t/.test(LJ2) || !/c\.equipV = x\.v/.test(LJ2)) fail("listings.js: kuvaus tai varustelistat puuttuvat", 0);
  // FB: puuttuva mittarilukema poimitaan tekstistä, 0 ei koskaan tekstistä
  if (!/lueMailit\(sub\) \?\? lueMailit\(t\)/.test(FB3) || !/m2 > 0/.test(FB3)) fail("fetch-fbmp: mailit tekstistä", 0); }
const gotP = JSON.stringify(price).replace(/},/g, "},\n"), fileP = path.join(ROOT, "tests/price-golden.json");
if (process.argv.includes("--price-table")) console.table(price.map((x) => ({ auto: x.name, luokka: x.luokka, tulli: x.tulli + " %", tulliEur: x.duty, valmistus: x.valmistus, usSave: x.usSave, autovero: x.autovero.join("–"), todistus: x.coc.join("–"), valot: x.lights.join("–"), rajoitin: x.lim ? x.lim.join("–") : "-", muutos: x.mod || "", sitovat: x.grp.bind.join("–"), arviot: x.grp.est.join("–"), yhteensa: x.total.slice(0, 2).join("–"), carb: x.carb ? x.carb.co2 + " g/km, " + x.carb.p + " % (massa " + x.carb.pMass + " %), säästö " + x.carb.save + " €" : "" })));

const got = JSON.stringify(out, null, 0).replace(/},/g, "},\n"), file = path.join(ROOT, "tests/engine-golden.json");
if (process.argv.includes("--update") || !fs.existsSync(file)) { fs.writeFileSync(file, got); console.log("Tallennettu", file, out.length, "tulosta"); }
if (process.argv.includes("--update") || process.argv.includes("--update-price") || !fs.existsSync(fileP)) { fs.writeFileSync(fileP, gotP); console.log("Tallennettu", fileP, price.length, "autoa"); }
// Matalan mittarilukeman ristiintarkistus (Patrik 23.12.2026, scripts/km-tarkistus.mjs)
{ const K = await import("./km-tarkistus.mjs");
  const fail = (m, x) => { console.error("VIRHE (mittaritarkistus):", m, JSON.stringify(x)); process.exit(1); };
  const today = new Date("2026-12-23T00:00:00Z"), vin = "1FTFW1ET5DFC10312", old = { src: "ebay", year: 2011, priceUsd: 4000, miles: 0, today };
  const R = (x, l) => (K.kmRatkaisu({ ...old, ...x, lukemat: l }) || {}).t;
  if (R({}, []) !== "v") fail("vanha halpa auto ilman lähdettä = vahvistamaton", R({}, []));
  if (R({ year: 2026 }, []) !== "u" || R({ priceUsd: 60000, miles: 500 }, []) !== "u") fail("uusi tai kallis auto päästetään läpi", 0);
  // 0–1 mailia vanhassa autossa ei ole uskottava kalliissakaan; ristiriita myyjän tekstin kanssa (Patrik 25.12.2026)
  if (R({ year: 1983, priceUsd: 49000 }, []) !== "v" || R({ year: 1988, priceUsd: 275000, miles: 1 }, []) !== "v") fail("0 mailia vanhassa kalliissa autossa", 0);
  if (R({ year: 2005, priceUsd: 850000, miles: 997 }, []) !== "u" || R({ year: 2025, priceUsd: 60000 }, []) !== "u") fail("vähän ajettu keräilyauto / uusi auto ei muutu", 0);
  if (R({ year: 1983, priceUsd: 49000 }, [{ m: 61000, l: "MarketCheck", pv: "2020-01-01" }]) !== "p") fail("ulkoinen lukema voittaa nollan", 0);
  const risti = K.kmRatkaisu({ ...old, year: 2016, miles: 38445, tekstiM: 80000 });
  if (!risti || risti.t !== "v" || risti.tm !== 80000 || risti.m !== 38445) fail("ristiriita tekstin kanssa", risti);
  if (R({ miles: 38445, tekstiM: 40000 }, []) !== undefined || R({ miles: 60000, tekstiM: 30000 }, []) !== undefined) fail("pieni ero tai pienempi teksti ei ole ristiriita", 0);
  if (K.tekstiLukema("CONVERTIBLE !!! 113K MILES Vehicle is in NICE condition", "") !== 113000) fail("tekstilukema", 0);
  if (K.tekstiLukema("LS V8 with approximately 75,000 miles on the engine.", "") !== null) fail("moottorin mailit eivät ole auton lukema", 0);
  if (R({ miles: 2000 }, []) !== undefined || R({ miles: null }, []) !== undefined) fail("yli rajan tai puuttuva ei kuulu tarkistukseen", 0);
  const p = K.kmRatkaisu({ ...old, lukemat: [{ m: 98000, l: "MarketCheck", u: "https://d.example/1", pv: "2025-01-01" }] });
  if (p.t !== "p" || p.um !== 98000 || p.m !== 0 || p.l !== "MarketCheck" || p.url !== "https://d.example/1") fail("suurempi ulkoinen lukema voittaa", p);
  if (R({ miles: 500 }, [{ m: 500, l: "MarketCheck", pv: "2026-12-01" }]) !== "ok") fail("toinen tuore lähde vahvistaa", 0);
  if (R({ miles: 500 }, [{ m: 500, l: "eBay", pv: "2026-12-01" }]) !== "v") fail("oma alusta ei vahvista", 0);
  if (R({ miles: 12 }, [{ m: 12, l: "MarketCheck", pv: "2012-01-01" }]) !== "v") fail("vanha 'uutena'-lukema ei vahvista", 0);
  if (R({}, [{ m: 0, l: "MarketCheck", pv: "2026-12-01" }]) !== "v") fail("ulkoinen 0 ei todista", 0);
  const web = (results) => K.webLukemat({ web: { results } }, vin, "ebay");
  const hit = web([{ url: "https://www.arkisto.example/x", title: "2011 Ford F-150 " + vin, description: "Sold. <strong>Odometer</strong>: 123,456 miles" }]);
  if (hit.length !== 1 || hit[0].m !== 123456 || hit[0].l !== "arkisto.example") fail("verkkotulos", hit);
  if (web([{ url: "https://www.ebay.com/itm/1", title: vin, description: "90,000 miles" }]).length) fail("oma ilmoitus ei ole lähde", 0);
  if (web([{ url: "https://a.example", title: "2011 Ford", description: "90,000 miles" }]).length) fail("ilman VIN:iä ei hyväksytä", 0);
  if (web([{ url: "https://a.example", title: vin, description: "90,000 miles. Also 1FTFW1ET5DFC99999" }]).length) fail("listaussivu hylätään", 0);
  const tila = { v: {} }, urls = []; let saa = 0;
  const fetchFn = async (u) => { urls.push(u); return { ok: true, status: 200, json: async () => u.includes("marketcheck") ? [] : { web: { results: [{ url: "https://a.example/1", title: vin, description: "Mileage: 88,000" }] } } }; };
  const n = await K.haeLukemat({ ehdokkaat: [{ ...old, vin }, { ...old, vin: "123456" }], tila, today, mcKey: "K", braveKey: "B", mcSaa: () => ++saa < 9, fetchFn, odota: async () => {} });
  if (n.mc !== 1 || n.web !== 1 || tila.v[vin].h[0].m !== 88000 || urls.length !== 2) fail("haku", { n, tila });
  await K.haeLukemat({ ehdokkaat: [{ ...old, vin }], tila, today, mcKey: "K", braveKey: "B", mcSaa: () => true, fetchFn, odota: async () => {} });
  if (urls.length !== 2) fail("sama VIN ei haeta uudelleen", urls);
  const none = await K.haeLukemat({ ehdokkaat: [{ ...old, vin }], tila: { v: {} }, today, fetchFn, odota: async () => {} });
  if (none.mc || none.web || urls.length !== 2) fail("ilman avaimia ei kutsuja", none);
  if (urls.some((u) => /duckduckgo/.test(u))) fail("DuckDuckGo kielletty (robots.txt)", urls);
  const F = fs.readFileSync(new URL("./fetch-listings.mjs", import.meta.url), "utf8");
  if (!/kmRatkaisu\(\{ miles, src: L\.src/.test(F) || !/x\.kmt = c\._kmt/.test(F) || !/tekstiM: tekstiLukema\(/.test(F) || !/km_tarkistus\.json/.test(fs.readFileSync(new URL("../.github/workflows/listings.yml", import.meta.url), "utf8"))) fail("johdotus", 0);
  console.log("OK: matalan mittarilukeman ristiintarkistus (lähteet, verkkohaku, vahvistamaton, kiintiöt)");
}
if (process.argv.some((a) => /^--update/.test(a))) process.exit(0);
let bad = 0;
for (const [g0, w0, what] of [[got, fs.readFileSync(file, "utf8"), "moottori"], [gotP, fs.readFileSync(fileP, "utf8"), "hintaerittely"]]) {
  if (g0 === w0) continue;
  const g = g0.split("\n"), w = w0.split("\n"), i = g.findIndex((l, k) => l !== w[k]);
  console.error("VIRHE (" + what + "): tulos muuttui (rivi " + (i + 1) + ")\n  ennen: " + (w[i] || "").slice(0, 300) + "\n  nyt:   " + (g[i] || "").slice(0, 300)); bad++;
}
/* Kevyt etusivudata: valinta rajattu, kuvalliset autot, työnkulut tuottavat tiedoston */
{
  const E = await import("./etusivu.mjs");
  const cars = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((i) => ({ id: "t" + i, make: "M" + (i % 4), model: "X" + i, img: i === 3 ? "" : "i" + i + ".jpg", saving: i % 2 ? 100 * i : 0, fleet: i }));
  const pick = E.valitse(cars, E.LIMIT);
  if (pick.length !== 12 || pick.some((c) => !c.img)) { console.error("VIRHE (etusivu): valinta väärin", pick.length); bad++; }
  const wf = ["listings", "fbmp", "vin-refresh"].filter((n) => { const t = fs.readFileSync(path.join(ROOT, ".github/workflows/" + n + ".yml"), "utf8"); return !t.includes("scripts/etusivu.mjs") || !t.includes("data/etusivu.json"); });
  if (wf.length) { console.error("VIRHE (etusivu): työnkulusta puuttuu etusivu.json: " + wf.join(", ")); bad++; }
}
/* Hintakaranteeni S-04: merkintä yöajossa, huomautus listings.js:ssä, ei etusivulle, price.mjs ei käytä */
{
  const FL = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8"), LJ2 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), ES = fs.readFileSync(path.join(ROOT, "scripts/etusivu.mjs"), "utf8");
  const SET = JSON.parse(fs.readFileSync(path.join(ROOT, "config/settings.json"), "utf8"));
  if (!/hintaTarkistus/.test(FL) || !SET.karanteeni || !(SET.karanteeni.kerroin > 1)) { console.error("VIRHE (karanteeni): yöajo tai asetus puuttuu"); bad++; }
  if (!/hintaTarkHtml\(c\)/.test(LJ2) || !/hintaTarkHtml\(c, 1\)/.test(LJ2) || !/img && !c\.hintaTarkistus/.test(LJ2) || !/!c\.hintaTarkistus/.test(ES)) { console.error("VIRHE (karanteeni): listings.js / etusivu.mjs"); bad++; }
  if (/hintaTarkistus/.test(fs.readFileSync(path.join(ROOT, "scripts/price.mjs"), "utf8"))) { console.error("VIRHE (karanteeni): price.mjs ei saa käyttää merkintää"); bad++; }
}
{ // Piilotus julkisesta listauksesta (Patrik 23.12.2026, Issue #44 A/B)
  const { piilotusSyy } = await import("./piilota.mjs");
  const now = "2026-12-23T03:00:00Z", ok = { img: "x", priceUsd: 10000, fx: 1.25, autovero: { VLo: 15000 }, total: { mid: 20000 }, listedAt: "2026-12-01", seen: "2026-12-21" };
  const T = [[ok, null], [{ ...ok, img: "" }, "ei pääkuvaa"], [{ ...ok, autovero: { VLo: 20001 } }, "karanteeni: verotusarvo"], [{ ...ok, autovero: { VLo: 20000 } }, null],
    [{ ...ok, total: { mid: 32100 } }, "karanteeni: loppuhinta"], [{ ...ok, seen: "2026-01-01", listedAt: "2025-01-01" }, null]];
  for (const [c, want] of T) { const got = piilotusSyy(c, S, now); if (got !== want) { console.error("VIRHE (piilotus):", JSON.stringify(c), "→", got, "odotettu", want); process.exit(1); } }
  { const F = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8"); if (/maxIkaPaivaa/.test(F) || !/!partMC\.has/.test(F) || !/!partAD\.has/.test(F)) { console.error("VIRHE (säilytys): ikä ei saa poistaa autoa, katkennut haku ei todista myyntiä"); process.exit(1); } }
  if (piilotusSyy({ ...ok, img: "", seen: "2026-12-01" }, { ...S, piilotus: { kaytossa: false } }, now) !== null) { console.error("VIRHE (piilotus): kytkin"); process.exit(1); }
}
{ // Hintavahti (S-08, 15.12.2026): osumasääntö, kerran / auto, karanteeni, lomake ja Worker
  const HV = await import("./hintavahti.mjs"), M = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/hintavahti-mock.json"), "utf8"));
  const ids = (v) => HV.osumat(v, M.cars).map((c) => c.id).join(",");
  if (ids(M.vahdit[0]) !== "V1") { console.error("VIRHE (hintavahti): F-150 osumat", ids(M.vahdit[0])); bad++; }
  if (ids(M.vahdit[1]) !== "V6") { console.error("VIRHE (hintavahti): Dodge osumat", ids(M.vahdit[1])); bad++; }
  const HC = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hintavahti-config.json"), "utf8")), WK = fs.readFileSync(path.join(ROOT, "report-worker/hintavahti.js"), "utf8"), LJh = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8");
  if (typeof HC.paalla !== "boolean" || !/vahvistuslinkki|\/vahti\/ok/.test(WK) || !/\/vahti\/peru/.test(WK) || !/consent !== true/.test(WK) || !/vahtiHtml\(c\)/.test(LJh) || !/List-Unsubscribe/.test(fs.readFileSync(path.join(ROOT, "scripts/hintavahti.mjs"), "utf8"))) { console.error("VIRHE (hintavahti): tuplavarmistus / peruutus / suostumus / lomake puuttuu"); bad++; }
}
// RoRo-kuljetus ylisuurille autoille (Patrik 15.12.2026, scripts/roro.mjs + price.mjs kuljetusRahti + listings.js shipRow)
{ const { roroTarkista: rT } = await import("./roro.mjs"), { kuljetusRahti: kR } = await import("./price.mjs");
  const fail = (m, x) => { console.error("VIRHE (RoRo):", m, JSON.stringify(x)); process.exit(1); };
  const S0 = JSON.parse(fs.readFileSync(path.join(ROOT, "config/settings.json"), "utf8")), K = S0.kuljetus;
  if (!K.roro || K.roro.usdPerCbm !== 95 || K.roro.bafKerroin !== 1.15 || !K.roro.lahde || K.roro.minUsd !== 2600 || K.roro.satamaLisamaksuUsd !== 350 || K.konttiMax.pituusM !== 6.1 || K.konttiMax.leveysM !== 2.25 || K.konttiMax.korkeusM !== 2.2) fail("settings.json kuljetus.konttiMax / roro", K);
  const T = (o) => rT({ K: K.konttiMax, VF: {}, ...o });
  if (!T({ make: "FORD", model: "F-350 Super Duty", text: "dually" })) fail("dually -> RoRo", 0);
  if (!T({ make: "RAM", model: "3500", trim: "Laramie" })) fail("RAM 3500 -> RoRo", 0);
  if (T({ make: "FORD", model: "F-350 Super Duty", trim: "SRW" })) fail("SRW ei paripyöriä", 0);
  if (!T({ make: "FORD", model: "F-450" })) fail("F-450 -> RoRo", 0);
  if (!T({ make: "RAM", model: "5500" })) fail("RAM 5500 -> RoRo", 0);
  if (!T({ make: "FORD", model: "BRONCO", text: "CUSTOM LIFTED LEATHER" }) || !T({ make: "FORD", model: "F-150", text: "6 inch lift kit" })) fail("korotussarja -> RoRo", 0);
  for (const x of ["WHEELCHAIR LIFT", "KNEELING LIFT ONLY", "Front Lift", "power liftgate", "Carbon Options - Front Lift"]) if (T({ make: "FORD", model: "TRANSIT CONNECT", text: x })) fail("ei korotussarja: " + x, x);
  if (T({ make: "FORD", model: "MUSTANG", trim: "GT" }) || T({ make: "CADILLAC", model: "ESCALADE" }) || T({ make: "TOYOTA", model: "TUNDRA" }) || T({ make: "FORD", model: "F-150", VF: { pickup: true, wheelbase_mm: 3820 } })) fail("tavalliset autot kontilla", 0);
  const L1 = T({ make: "FORD", model: "F-250 SUPER DUTY", VF: { pickup: true, wheelbase_mm: 4170, gvwr_kg_lo: 3856 } });
  if (!L1 || !/pituus/.test(L1.syyt.join())) fail("pitkä F-250 (akseliväli 4,17 m) -> pituus yli 6,10 m", L1);
  const M1 = T({ make: "FORD", model: "X", mx: { len: "250", wid: "96", hgt: "80" } });
  if (!M1 || M1.luokitus !== "mitattu" || M1.dimSrc !== "mitattu" || M1.syyt.length !== 2) fail("mitatut mitat: pituus + leveys", M1);
  if (T({ make: "FORD", model: "X", mx: { len: "200", wid: "80", hgt: "70" } })) fail("mitat mahtuvat -> kontti", 0);
  // Kaava: max(minUsd, cbm * usdPerCbm) + satamaLisamaksuUsd, euroiksi kurssilla (tässä 1,25)
  const sh = (o) => kR({ S: S0, state: "NJ", usdPerEur: 1.25, make: "FORD", model: "BRONCO", text: "lifted", VF: {}, ...o });
  const A = sh({}), cbm = A.roro.cbm, usd = Math.max(2600, cbm * 95 * 1.15) + 350;
  if (A.muoto !== "roro" || Math.abs(A.ship - usd / 1.25) > 0.6 || A.roroUsd !== Math.round(usd)) fail("RoRo-kaava", [A, usd]);
  const big = kR({ S: S0, state: "NJ", usdPerEur: 1.25, make: "RAM", model: "5500", text: "", VF: {} });
  if (Math.abs(big.roroUsd - Math.round(Math.max(2600, big.roro.cbm * 95 * 1.15) + 350)) > 1 || big.roroUsd <= 2950) fail("iso auto: tilavuus x 95 ylittää minimin", big);
  const mn = kR({ S: S0, state: "NJ", usdPerEur: 1.25, make: "X", model: "Y", text: "", VF: {}, mx: { len: "200", wid: "80", hgt: "70" } });
  if (mn.muoto !== "kontti") fail("mahtuu -> kontti", mn);
  const norm = kR({ S: S0, state: "NJ", usdPerEur: 1.25, make: "FORD", model: "MUSTANG", text: "", VF: {} }), west = kR({ S: S0, state: "CA", usdPerEur: 1.25, make: "FORD", model: "MUSTANG", text: "", VF: {} });
  if (norm.muoto !== "kontti" || norm.ship !== K.ita || west.ship !== K.lansi) fail("kontti-rahti ennallaan", [norm, west]);
  if (kR({ S: { ...S0, kuljetus: { ita: 2000, lansi: 2700 } }, state: "NJ", usdPerEur: 1.25, make: "FORD", model: "F-450", text: "", VF: {} }).muoto !== "kontti") fail("ilman roro-asetusta kaikki kontilla", 0);
  // Valmistajan mitat (config/roro-mitat.json, Patrik 15.12.2026): tilavuus = pituus x leveys x korkeus taulukosta, vPIC-mitat voittavat taulukon
  const TB = JSON.parse(fs.readFileSync(path.join(ROOT, "config/roro-mitat.json"), "utf8"));
  if (!TB.lahde || !TB.rivit.length || TB.rivit.some((x) => Math.abs(x.cbm - Math.round(x.pituusM * x.leveysM * x.korkeusM * 10) / 10) > 0.051 || !(x.pituusM > 0 && x.leveysM > 0 && x.korkeusM > 0))) fail("roro-mitat.json: cbm = L x W x H", TB.rivit.find((x) => Math.abs(x.cbm - x.pituusM * x.leveysM * x.korkeusM) > 0.051));
  for (const fam of ["F-250", "F-350", "F-450", "2500", "3500", "4500", "TRANSIT", "SPRINTER", "PROMASTER"]) if (!TB.rivit.some((x) => x.mallit.includes(fam))) fail("roro-mitat.json: malli puuttuu " + fam, fam);
  const TT = (o) => rT({ K: K.konttiMax, VF: {}, TBL: TB, ...o });
  const dr = TT({ make: "FORD", model: "F-350 Super Duty", trim: "Lariat Crew Cab 8 ft dually", VF: { pickup: true, cab: "crew", bed_length_mm: 2440 } });
  if (!dr || dr.dimSrc !== "valmistaja" || dr.cbm !== TB.rivit.find((x) => x.id === "f350-crew-long-drw").cbm) fail("F-350 DRW Crew 8 ft: taulukon rivi", dr);
  // RAM 4500 Chassis Cab (Patrikin antamat mitat 16.12.2026): ei arvioita, CA 60/84/108" valitsee rivin, tuntematon = suurin
  const r45 = TB.rivit.filter((x) => x.mallit.includes("4500"));
  if (r45.length !== 5 || r45.some((x) => /arvio/i.test(x.huom || "") || x.leveysM !== 2.45 || x.korkeusM !== 2.06 || !x.drw) || /edelleen arvio/i.test(TB.lahde) || TB.tarkistettu !== true) fail("roro-mitat.json: RAM 4500 Patrikin mitat", r45);
  for (const [t, id] of [["Tradesman Regular Cab 60\" CA", "ram4500-reg-short-drw"], ["SLT Regular Cab 84 CA", "ram4500-reg-long-drw"], ["Regular Cab 108\" CA", "ram4500-reg-xl-drw"], ["Crew Cab 60\" CA", "ram4500-crew-short-drw"], ["Laramie Crew Cab 84 inch cab to axle", "ram4500-crew-long-drw"], ["Chassis Cab", "ram4500-reg-xl-drw"]]) {
    const q = TT({ make: "RAM", model: "4500", trim: t, U: ("RAM 4500 " + t).toUpperCase() });
    if (!q || q.dimSrc !== "valmistaja" || q.cbm !== TB.rivit.find((x) => x.id === id).cbm) fail("RAM 4500 " + t + " -> " + id, q);
  }
  const unk = TT({ make: "FORD", model: "F-350 Super Duty", text: "dually" });
  if (!unk || unk.cbm < dr.cbm - 0.01) fail("tuntematon ohjaamo/lava: suurin vaihtoehto", [unk, dr]);
  const hs = TT({ make: "FORD", model: "Transit", text: "high roof" });
  if (!hs || hs.dimSrc !== "valmistaja" || hs.dims.h < 2.5) fail("Transit high roof: taulukon korkeus", hs);
  const vq = TT({ make: "FORD", model: "F-350 Super Duty", text: "dually", vp: { len: "250", wid: "96", hgt: "80" } });
  if (!vq || vq.dimSrc !== "vPIC" || Math.abs(vq.dims.l - 6.4) > 0.06 || vq.cbm !== Math.round(250 * 96 * 80 * 0.0254 ** 3 * 10) / 10) fail("vPIC-mitat voittavat taulukon", vq);
  const lf = TT({ make: "FORD", model: "BRONCO", text: "lifted" });
  if (!lf || lf.dimSrc !== "korityypin oletus") fail("taulukon ulkopuolinen malli: korityypin oletus", lf);
  // 3. porras: uusi tuntematon malli, vPIC-painoluokka > 3 500 kg tai alustakori -> RoRo korityypin oletusmitoilla
  const G1 = TT({ make: "NEWCO", model: "ZX-9 HEAVY", VF: { pickup: true, gvwr_kg_lo: 3856, gvwr_kg_hi: 4536 }, bc: "Pickup" });
  if (!G1 || G1.dimSrc !== "korityypin oletus" || !/varasääntö/.test(G1.syyt.join()) || G1.cbm < 25) fail("tuntematon HD-pickup -> RoRo (varasääntö)", G1);
  const G2 = TT({ make: "NEWCO", model: "CHASSIS", VF: {}, bc: "Incomplete - Chassis Cab" });
  if (!G2 || G2.dims.h < 2.3 || G2.dimSrc !== "korityypin oletus") fail("alustakori -> RoRo", G2);
  if (TT({ make: "NEWCO", model: "ZX-1", VF: { pickup: true, gvwr_kg_lo: 2722, gvwr_kg_hi: 3175 }, bc: "Pickup" }) || TT({ make: "NEWCO", model: "SUV", VF: {}, bc: "Sport Utility Vehicle (SUV)" })) fail("kevyt tuntematon auto kontilla", 0);
  const vdSrc = fs.readFileSync(path.join(ROOT, "scripts/vin-decode.mjs"), "utf8");
  if (!/OverallLengthIN/.test(vdSrc) || !/OverallWidthIN/.test(vdSrc) || !/OverallHeightIN/.test(vdSrc)) fail("vin-decode.mjs: ulkomitat puuttuvat", 0);
  const LJr = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), FLr = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8");
  if (!/Merirahti Suomeen \(RoRo-kuljetus – ei mahdu standardikonttiin, arvio\)/.test(LJr) || !/RoRo-kuljetus edellyttää ajokuntoista autoa ilman irtotavaraa\./.test(LJr) || !/shipRow\(c, R\)/.test(LJr) || !/Mitat: " \+ f1\(M\.pituusM\)/.test(LJr) || !/c\.roroMitat/.test(LJr)) fail("listings.js: RoRo-rivi, mitat ja huomautus puuttuvat", 0);
  if (!/kuljetusRahti\(/.test(FLr) || !/kuljetusMuoto: SH\.muoto/.test(FLr) || !/roroMitat: \{ pituusM/.test(FLr) || !/roro-mitat\.json/.test(FLr) || !/const ship = SH\.ship/.test(FLr)) fail("fetch-listings.mjs: RoRo-johdotus puuttuu", 0); }
// Uuden mallin tiedonhakija (Patrik 15.12.2026): uusi malli, tietolähteet, EPA live (mock), valot vPIC:stä, CoC valmistusmaasta, EPA-CO2 ei veroprosenttiin
{ const U = await import("./uusi-malli.mjs"), { modCosts } = await import("./mods.mjs"), { loadEpaLive } = await import("./epa-live.mjs"), { gvwrFor } = await import("./verotusarvo.mjs"),
    os = await import("node:os"), fail = (m, x) => { console.error("VIRHE (uusi malli):", m, JSON.stringify(x)); process.exit(1); };
  const MASS2 = JSON.parse(fs.readFileSync(path.join(ROOT, "config/kokonaismassa.json"), "utf8")), RORO2 = JSON.parse(fs.readFileSync(path.join(ROOT, "config/roro-mitat.json"), "utf8"));
  // uusi malli = ei missään kolmesta taulukosta
  const um1 = U.uusiMalli({ table: MASS2, roro: RORO2, etw: null, make: "RIVIAN", models: ["R2T"], year: 2027 }), um2 = U.uusiMalli({ table: MASS2, roro: RORO2, etw: null, make: "FORD", models: ["F-250"], year: 2022 }), um3 = U.uusiMalli({ table: MASS2, roro: RORO2, etw: { lo: 5000, hi: 5200 }, make: "RIVIAN", models: ["R2T"], year: 2027 });
  if (!um1.uusi || um1.puuttuu.length !== 3 || um2.uusi || um3.uusi) fail("uusiMalli", [um1, um2, um3]);
  // lähde: vPIC / EPA / valmistajan taulukko / korityypin oletus
  const ML = [["NHTSA vPIC (GVWR-luokka)", "vPIC"], ["EPA testipaino 5000 lb (ajopaino 2100 kg) + kantavuuslisä (pickup, arvio)", "EPA"], ["tyypillinen kokonaismassa (config/kokonaismassa.json)", "valmistajan taulukko"], ["korityypin oletusmassa (pickup)", "korityypin oletus"]];
  for (const [src, want] of ML) if (U.massaLahde(src) !== want) fail("massaLahde " + src, U.massaLahde(src));
  const tl = U.tietolahde({ massaSrc: "korityypin oletusmassa (pickup)", dimSrc: "korityypin oletus", vd: {}, valot: "vuosimalli", coc: "oletus", uusi: true });
  if (tl.massa !== "korityypin oletus" || tl.oletuksella.join() !== "massa,mitat" || tl.valot !== "vuosimalli" || !tl.uusiMalli) fail("tietolahde oletuksella", tl);
  if (U.tietolahde({ massaSrc: "NHTSA vPIC (GVWR-luokka)", vd: { OverallLengthIN: "230", OverallWidthIN: "80", OverallHeightIN: "75" }, valot: "vPIC", coc: "merkki" }).oletuksella) fail("vPIC-lähteellä ei oletusta", 0);
  // EPA-kokoluokka kaventaa vain korityypin oletuksen (pieni pickup ja SUV) eikä koske taulukko- / vPIC-polkua
  const kl = U.epaKokoluokka("Small Pickup Trucks 2WD");
  if (!kl || kl.hi !== 2722 || U.epaKokoluokka("Midsize Cars") !== null) fail("epaKokoluokka", kl);
  const g0 = gvwrFor({ VF: { pickup: true }, make: "NEWCO", models: ["X"], year: 2026, body: "Pickup", table: MASS2 }), g1 = gvwrFor({ VF: { pickup: true }, make: "NEWCO", models: ["X"], year: 2026, body: "Pickup", table: MASS2, epaKl: { ...kl, vclass: "Small Pickup Trucks 2WD" } });
  const g2 = gvwrFor({ VF: { pickup: true }, make: "NEWCO", models: ["X"], year: 2026, body: "Pickup", table: MASS2, epaKl: { ...U.epaKokoluokka("Standard Pickup Trucks 4WD"), vclass: "Standard Pickup Trucks 4WD" } });
  if (!/^korityypin oletusmassa/.test(g0.src) || !/^EPA-kokoluokka/.test(g1.src) || g1.hi !== 2722 || g1.lo !== 1800 || g2.lo < g0.lo || g2.hi > g0.hi || U.massaLahde(g1.src) !== "EPA-kokoluokka") fail("gvwrFor epaKl", [g0, g1, g2]);
  const gt = gvwrFor({ VF: { gvwr_kg_lo: 3000, gvwr_kg_hi: 3400, pickup: true }, make: "NEWCO", models: ["X"], year: 2026, body: "Pickup", table: MASS2, epaKl: { ...kl, vclass: "x" } });
  if (!/^NHTSA vPIC/.test(gt.src)) fail("vPIC-luokka voittaa EPA-kokoluokan", gt);
  // EPA live (mock-rajapinta): osuma, välimuisti 90 pv (ei uusia kutsuja), ei-osuma, virhe ei kaada eikä tallennu; CO2 g/mailia -> g/km
  const tmpL = fs.mkdtempSync(path.join(os.tmpdir(), "epl-")); fs.mkdirSync(path.join(tmpL, "data")); fs.mkdirSync(path.join(tmpL, "config"));
  const FX = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/epa-live-mock.json"), "utf8")), calls = [];
  const api = async (u) => { const k = u.replace(/^https:\/\/www\.fueleconomy\.gov\/ws\/rest\/vehicle/, ""); calls.push(k); if (/FAIL/.test(k)) throw new Error("verkkovirhe"); return FX[k] || { status: 404, json: null }; };
  const now0 = new Date("2026-12-15T12:00:00Z"), E1 = loadEpaLive(tmpL, { now: now0, cfg: { epaLive: { maxKutsujaAjo: 20 } } });
  E1.want("Rivian", "R2T", 2027); E1.want("NEWCO", "NOPE", 2027);
  const r1 = await E1.refresh({ api, log: () => {} }), lv = E1.get("RIVIAN", "R2T", 2027);
  if (!lv || lv.vclass !== "Standard Pickup Trucks 4WD" || r1.osumia !== 1 || E1.get("NEWCO", "NOPE", 2027)) fail("EPA live osuma / ei-osuma", [r1, lv]);
  if (U.epaKokoluokka(lv.vclass).lo !== 2722) fail("EPA live -> kokoluokka", lv);
  const n1 = calls.length, E2 = loadEpaLive(tmpL, { now: new Date(now0.getTime() + 60 * 864e5), cfg: { epaLive: {} } });
  E2.want("RIVIAN", "R2T", 2027); E2.want("NEWCO", "NOPE", 2027); await E2.refresh({ api, log: () => {} });
  if (calls.length !== n1 + 1) fail("välimuisti 60 pv: osuma ei haeta uudelleen, ei-osuma (30 pv) haetaan", [n1, calls.length, calls.slice(n1)]);
  const E3 = loadEpaLive(tmpL, { now: new Date(now0.getTime() + 100 * 864e5), cfg: { epaLive: {} } }); E3.want("RIVIAN", "R2T", 2027);
  if (E3.queue.size !== 1) fail("välimuisti vanhenee 90 pv", E3.queue.size);
  const E4 = loadEpaLive(tmpL, { now: now0, cfg: { epaLive: {} } }); E4.want("FAIL", "FAIL", 2027);
  const r4 = await E4.refresh({ api, log: () => {} }); if (E4.get("FAIL", "FAIL", 2027) || r4.osumia) fail("verkkovirhe ei tallennu", r4);
  const E5 = loadEpaLive(tmpL, { now: now0, cfg: { epaLive: { kaytossa: false } } }); E5.want("X", "Y", 2027); if (E5.queue.size) fail("kaytossa false", 0);
  // CO2 muunnos (g/mailia -> g/km) tallennetaan vain CARB-huomautusta varten; verotusarvo.mjs ei lue epa-live-tietoa veroprosenttiin
  const vsrc = fs.readFileSync(path.join(ROOT, "scripts/verotusarvo.mjs"), "utf8"), flsrc = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8");
  if (/epa-live|co2gkm|EPL\./.test(vsrc)) fail("EPA live ei veroprosenttiin (verotusarvo.mjs)", 0);
  if (/EPL\.get\([^)]*\)[^;]{0,80}\bp\s*=/.test(flsrc) || !/fueleconomy\.gov live: vain CARB-huomautukseen, ei veroprosenttiin/.test(flsrc)) fail("EPA live vain CARB-huomautukseen", 0);
  // Valot: vPIC LowerBeamHeadlampLightSource ensin, sitten ilmoitusteksti, vasta sitten vuosimalli
  const VL2 = S.valomuutokset, M2 = S.muutoskulut, mc = (o) => modCosts({ make: "NEWCO", model: "ZZ", trim: "", text: "", n2: false, M: M2, VL: VL2, ...o });
  const L1 = mc({ year: 2022, headlamp: "Halogen" }), L2 = mc({ year: 2012, headlamp: "LED" }), L3 = mc({ year: 2020, headlamp: "HID" }), L4 = mc({ year: 2022 }), L5 = mc({ year: 2010 }), L6 = mc({ year: 2020, text: "halogen headlights" }), L7 = mc({ year: 2020, headlamp: "Halogen", text: "LED headlights" });
  if (L1.lightClass !== "halogeeni" || L1.lightSrc !== "vPIC" || L2.lightClass !== "led" || L2.lightSrc !== "vPIC" || L3.lightClass !== "xenon") fail("valot vPIC:stä", [L1, L2, L3].map((x) => [x.lightClass, x.lightSrc]));
  if (L4.lightClass !== "led" || L4.lightSrc !== "vuosimalli" || L5.lightClass !== "halogeeni" || L5.lightSrc !== "vuosimalli" || L6.lightClass !== "halogeeni" || L6.lightSrc !== "ilmoitusteksti") fail("valot tekstistä / vuosimallista", [L4, L5, L6].map((x) => [x.lightClass, x.lightSrc]));
  if (L7.lightClass !== "halogeeni") fail("vPIC voittaa ilmoitustekstin", L7.lightClass);
  // CoC: merkki + vPIC PlantCountry; epävarmassa tapauksessa turvallinen USA-hinta
  const cc = (o) => modCosts({ year: 2021, model: "ZZ", trim: "", text: "", n2: false, M: M2, VL: VL2, ...o });
  const C1 = cc({ make: "BMW", plant: "GERMANY" }), C2 = cc({ make: "BMW", plant: "UNITED STATES (USA)" }), C3 = cc({ make: "BMW" }), C4 = cc({ make: "FORD", plant: "GERMANY" }), C5 = cc({ make: "NEWEURO", plant: "SWEDEN" }), C6 = cc({ make: "NEWCO" }), C7 = cc({ make: "TESLA", plant: "GERMANY" }), C8 = cc({ make: "MERCEDES-BENZ", plant: "UNITED STATES (USA)" });
  const w = (o) => o.cocWhy;
  if (w(C1) !== "eu" || w(C2) !== "usa" || w(C3) !== "eu" || w(C4) !== "usa" || w(C5) !== "eu" || w(C6) !== "usa" || w(C7) !== "eu" || w(C8) !== "usa") fail("CoC merkki + valmistusmaa", [C1, C2, C3, C4, C5, C6, C7, C8].map(w));
  if (C6.cocSrc !== "oletus" || C1.cocSrc !== "merkki+valmistusmaa" || C5.cocSrc !== "valmistusmaa" || C6.coc[0] !== M2.cocUSA[0]) fail("CoC lähde ja turvallinen oletus", [C6.cocSrc, C1.cocSrc, C5.cocSrc]);
  if (U.plantEuropa("GERMANY") !== true || U.plantEuropa("MEXICO") !== false || U.plantEuropa("") !== null) fail("plantEuropa", 0);
  // vPIC: kaikki vaaditut kentät haetaan (config/uusi-malli.json vpicKentat) ja mitta-/tarkennuskenttien uudelleenhaku vanhoille riveille on rajattu
  const UMC = JSON.parse(fs.readFileSync(path.join(ROOT, "config/uusi-malli.json"), "utf8")), vsr = fs.readFileSync(path.join(ROOT, "scripts/vin-decode.mjs"), "utf8");
  for (const f of UMC.vpicKentat) if (!new RegExp('"' + f + '"').test(vsr)) fail("vin-decode.mjs: vPIC-kenttä puuttuu " + f, f);
  if (!/DIM_REFRESH/.test(vsr) || !/_d: 1/.test(vsr)) fail("vin-decode.mjs: _d-merkintä / DIM_REFRESH", 0);
  // johdotus: pre-pass, EU-prio, Nettiauton prio, tallennus, audit
  const ntx = fs.readFileSync(path.join(ROOT, "tools/fetch-nettiauto.mjs"), "utf8"), wf = fs.readFileSync(path.join(ROOT, ".github/workflows/listings.yml"), "utf8");
  if (!/uusiMalli\(/.test(flsrc) || !/prio: NEWM\.has/.test(flsrc) || !/EPL\.refresh/.test(flsrc) || !/data\/uudet_mallit\.json/.test(flsrc) || !/tietolahde: tietolahde\(/.test(flsrc) || !/epaKl:/.test(flsrc)) fail("fetch-listings.mjs: johdotus puuttuu", 0);
  if (!/uudet_mallit\.json/.test(ntx) || !/isNew\(b\)/.test(ntx)) fail("fetch-nettiauto.mjs: uudet mallit ensin", 0);
  if (!/data\/epa_live_cache\.json/.test(wf) || !/data\/uudet_mallit\.json/.test(wf)) fail("listings.yml: tallennuspolut", 0);
  console.log("OK: uuden mallin tiedonhakija (uusi malli, tietolähteet, EPA live mock, valot vPIC:stä, CoC valmistusmaasta)");
}
// Vaurio- / projekti- / Rebuilt-varoitus (Patrik 16.12.2026): korostettu laatikko kortissa ja avatussa ilmoituksessa, vain näyttöä
{
  const LJ2 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), CSS2 = fs.readFileSync(path.join(ROOT, "listings.css"), "utf8");
  const TXT = "Huomio: Vaurio- / projekti- / Rebuilt-ajoneuvo \u2013 auton kunto ja rekisteröintikelpoisuus tarkistetaan aina ennen ostoa. Verotusarvo lasketaan ehjän vastaavan auton mukaan.";
  if (!LJ2.includes(TXT.replace("\u2013", "\\u2013")) && !LJ2.includes(TXT)) fail("listings.js: vaurio-varoituksen teksti puuttuu tai on muuttunut", 0);
  if (!/vaurioHtml\(c\) \+ eiRekHtml/.test(LJ2) || !/vaurioHtml\(c, 1\)/.test(LJ2) || !/\.xl \.vaurio\{/.test(CSS2) || !/\.xl \.vaurio-d\{/.test(CSS2)) fail("listings.js / css: vaurio-varoitus kortilla ja avatussa ilmoituksessa", 0);
  if (/vaurio/i.test(fs.readFileSync(path.join(ROOT, "scripts/price.mjs"), "utf8"))) fail("price.mjs ei saa käyttää vaurio-tunnistusta (vain näyttö)", 0);
  console.log("OK: vaurio- / projekti- / Rebuilt-varoitus (kortti + avattu ilmoitus)");
}
// Facebook: Rebuilt / Salvage sallittu, romut pois; eBay: uudet ilmoitukset ennen täydennystä (Patrik 16.12.2026)
{
  const FBJ = fs.readFileSync(path.join(ROOT, "tools/fetch-fbmp.mjs"), "utf8"), EBJ = fs.readFileSync(path.join(ROOT, "scripts/ebay-fetcher.mjs"), "utf8"), FLJ = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8");
  const rs = FBJ.slice(FBJ.indexOf("function reason(c)"), FBJ.indexOf("// Haut"));
  if (/salvage\|rebuilt|salvage title|rebuilt title/.test(rs.replace(/rebuil\|salvage\|reconstruct/, ""))) fail("fetch-fbmp.mjs: Rebuilt / Salvage ei saa hylätä", 0);
  if (!/SCRAP_FB\s*=\s*\/.*junk.*parts only.*certificate of destruction.*non-\?repairable/.test(FBJ) || !/SCRAP_FB\.test\(c\.titleStatus\)/.test(rs)) fail("fetch-fbmp.mjs: romut (junk, parts only, certificate of destruction, non-repairable) pitää hylätä", 0);
  if (!/c\.src === "fb"[\s\S]{0,400}c\.titleStatus = /.test(FLJ)) fail("fetch-listings.mjs: FB-auton titleStatus puuttuu (vauriovaroitus + noCompare)", 0);
  const tiIx = EBJ.indexOf("for (let i = 0; i < todo.length; i += 20)"), tdIx = EBJ.indexOf("for (const { iid, idx } of taydenna)");
  if (tiIx < 0 || tdIx < 0 || tdIx < tiIx) fail("ebay-fetcher.mjs: uusien ilmoitusten haku pitää ajaa ennen täydennystä", [tiIx, tdIx]);
  console.log("OK: FB Rebuilt / Salvage sallittu, romut pois; eBay uudet ennen täydennystä");
}
{ // Wayke Workerin kautta (16.12.2026): suojattu reitti, robots, tunnistautuva UA, ei kiertoa
  const w = fs.readFileSync(path.join(ROOT, "report-worker/worker.js"), "utf8"), e = fs.readFileSync(path.join(ROOT, "scripts/eu-market.mjs"), "utf8"), y = fs.readFileSync(path.join(ROOT, ".github/workflows/report-worker.yml"), "utf8");
  if (!/p === "\/wayke"/.test(w) || !/x-wayke-secret/.test(w) || !/WAYKE_SECRET/.test(w) || !/waykeRobotsAllows/.test(w) || !/compatible; xauto-data/.test(w) || /Chrome\/|Safari\//.test(w)) { console.error("VIRHE (Wayke Worker): reitti / salaisuus / robots / UA"); bad++; }
  if (!/WAYKE_WORKER_URL/.test(e) || !/WAYKE_SECRET/.test(y)) { console.error("VIRHE (Wayke Worker): kytkentä"); bad++; }
}
{ // S-15 CLS-paikkavaraukset, S-02 edustava korkoesimerkki, S-18 hinta tarkistettu (17.12.2026)
  const L3 = fs.readFileSync(path.join(ROOT, "listings.js"), "utf8"), LC3 = fs.readFileSync(path.join(ROOT, "listings.css"), "utf8"), CC3 = fs.readFileSync(path.join(ROOT, "calc.css"), "utf8"), CJ3 = fs.readFileSync(path.join(ROOT, "calc.js"), "utf8");
  if (!/\.xl:not\(\[data-mode="featured"\]\):not\(\.xl-hb\)\{min-height:max\(1100px,120vh\)\}/.test(LC3)) { console.error("VIRHE (CLS): Autot-sivun säiliön min-height puuttuu listings.css:stä"); bad++; }
  if (!/\.xac\{min-height:1100px\}/.test(CC3) || !/max-width:820px\)\{\.xac\{min-height:1700px\}/.test(CC3)) { console.error("VIRHE (CLS): laskurin säiliön min-height puuttuu calc.css:stä"); bad++; }
  if (/\$\("load"\)\.hidden\s*=\s*true/.test(CJ3)) { console.error("VIRHE (CLS): calc.js ei saa piilottaa #load-riviä (aiheutti 57 px hypyn)"); bad++; }
  if (!/var RAHO_ESIM = ([1-9]\d*(\.5)?)/.test(L3) || /rahoPmt\(mid, 0, 84\)/.test(L3) || !/Edustava esimerkki/.test(L3) || !/raho-tot/.test(L3) || !/todellinen vuosikorko/.test(L3) || !/eikä sitova luottotarjous/.test(L3)) { console.error("VIRHE (S-02): rahoituksen esimerkkikorko ei ole nollasta poikkeava tai edustava esimerkki puuttuu"); bad++; }
  if (!/sp \+ "<\/dl>" \+ ikaRivi\(c\)/.test(L3)) { console.error("VIRHE (S-18): kortilta puuttuu ilmoituksen ikärivi"); bad++; }
  if (!/Ilmoitus nähty lähteessä viimeksi/.test(L3) || /c\.priceAt \? new Date\(c\.priceAt\) : \(DATA/.test(L3)) { console.error("VIRHE (S-18): 'Hinta tarkistettu' ei saa käyttää yöajon aikaa muilla kuin eBay-lähteellä"); bad++; }
  const im3 = L3.match(/i < 1\) \{ im\.setAttribute\("loading", "eager"\)/g) || [];
  if (im3.length < 2 || !/s-l1600\\\.\(jpg\|jpeg\|png\|webp\)\/i, "\/s-l500/.test(L3)) { console.error("VIRHE (S-15): korttikuvat: 1. eager, muut lazy ja s-l500 puuttuu (Autot-sivu ja etusivu)"); bad++; }
}
if (bad) process.exit(1);
console.log("OK: moottori laskee", out.length, "tulosta ja hintaerittely", price.length, "USA-autoa täsmälleen kuten ennen.");

// Ennen 2008 autojen verotusarvo Veron tasolla (Patrik 25.12.2026, scripts/vanha-arvo.mjs): ei tuontihintakaavaa
{ const fail = (m, x) => { console.error("VIRHE (vanhan auton verotusarvo):", m, JSON.stringify(x)); process.exit(1); };
  const { sovitaVanha, vanhaArvo } = await import("./vanha-arvo.mjs");
  if (vanhaArvo(5000, 0.3, 4000).lahde !== "moottori") fail("moottori lähellä regressiota", 0);
  if (vanhaArvo(80000, 0.3, 4000).V !== 4000 || vanhaArvo(2, 0.3, 1000).V !== 1000 || vanhaArvo(null, null, 900).V !== 900) fail("vahti", 0);
  const rows = [];
  for (let i = 0; i < 400; i++) { const y = 1980 + (i % 28); rows.push({ k: i % 2 ? "FORD|MUSTANG" : "BMW|M3", reg: y + "-05-01", V: 800 * Math.exp((y - 1980) / 12) * (1 + (i % 5) / 20), kmK: 150, kw: 150, cc: 3000, fc: "B" }); }
  const g = sovitaVanha(rows), a = g({ k: "FORD|MUSTANG", reg: "1985-01-01", kmK: 150, kw: 150, cc: 3000, fc: "B" }), b = g({ k: "FORD|MUSTANG", reg: "2006-01-01", kmK: 150, kw: 150, cc: 3000, fc: "B" });
  if (!(a > 500 && a < 3000 && b > a * 2)) fail("regressio", [a, b]);
  if (sovitaVanha(rows.slice(0, 50)) !== null) fail("liian vähän aineistoa", 0);
  const F = fs.readFileSync(path.join(ROOT, "scripts/fetch-listings.mjs"), "utf8");
  if (!/vanhaArvo\(/.test(F) || !/"vero-vanha"/.test(F) || S.verotusarvo.vanhatVeroTaso !== true) fail("johdotus", 0);
  console.log("OK: ennen 2008 autojen verotusarvo Veron tasolla (moottori + regressiovahti, ei tuontihintaa)");
}

// Sarja- ja luokkanimet -> Veron mallinimi (Patrik 25.12.2026, 2016 BMW 320i)
{
  const { sarjaMallit } = await import("./vero-mallinimi.mjs");
  const t = (a, x) => { const r = JSON.stringify(sarjaMallit(...a)); if (r !== JSON.stringify(x)) { console.error("sarjaMallit", a, r); process.exit(1); } };
  t(["3-Series", "320i", ""], ["320", "320I"]);
  t(["7-Series", "760i", ""], ["760", "760I"]);
  t(["3-Series", "430i", ""], []);
  t(["C-Class", "C-Class", "C300-4M"], ["C300"]);
  t(["M-Class", "M-Class", "350"], ["ML350"]);
  t(["G-Class", "G-Class", "AMG G63"], ["G63"]);
  t(["300 Series", "300C", ""], ["300"]);
  t(["Mustang", "Mustang", "GT"], []);
}


// Kanadan ilmoitukset (Patrik 27.12.2026): satama-alue, mittarin yksikkö, vauriotekstit, rahti, tulli, CAD-kurssi, eBay-haku mockilla, näyttö
{ const KN = await import("./kanada.mjs"), CR = await import("./customs-rate.mjs"), EF = await import("./ebay-fetcher.mjs"), PR = await import("./price.mjs");
  const fail = (m, x) => { console.error("VIRHE (Kanada):", m, JSON.stringify(x)); process.exit(1); };
  const K = S.kanada;
  for (const [pc, st, ok] of [["H7M***", "QC", true], ["B0E***", "NS", true], ["E1J***", "NB", true], ["C1A***", "PE", true], ["K2C***", "ON", true], ["M5V***", "ON", true], ["L4N***", "ON", true], ["N9A***", "ON", true], ["P3A***", "ON", false], ["V3V***", "BC", false], ["T2P***", "AB", false], ["A1L***", "NL", false], ["G4R***", "QC", false], ["J9X***", "QC", false], ["**", "", false], ["98***", "", false], ["", "", false]]) {
    if (KN.provinssi(pc) !== st || KN.satamaAlue(pc, K) !== ok) fail("satama-alue " + pc, [KN.provinssi(pc), KN.satamaAlue(pc, K)]);
  }
  if (!KN.provinssiOk("QC", K) || KN.provinssiOk("BC", K) || KN.provinssiOk("QC", { ...K, kaytossa: false })) fail("provinssiOk", 0);
  // Yksikkö: teksti vahvistaa (km, mailit, muunnettu pari); muuten tyhjä + raaka luku
  for (const [m, t, miles, yks] of [["134000", "only 134,000 km", 83264, "km"], ["55700", "With a mileage of 55700 Miles", 55700, "mi"], ["18827", "just 30,394 kilometers", 18827, "mi"], ["142 000", "manual 142 000km", 88235, "km"], ["97000", "97,000 KM (60,000 miles)", 60273, "km"],
    ["36000", "these past 36,000 kms", 22369, "km"], ["141000", "", null, undefined], ["50995", "Odometer: 52,412 km", null, undefined], ["85831", "Range 614 km Total", null, undefined], ["0", "0 km", null, undefined]]) {
    const r = KN.kanadaMittari(m, t); if (r.miles !== miles || r.yks !== yks) fail("mittari " + m + " / " + t, r);
  }
  for (const [t, w] of [["never salvage, clean", null], ["Salvage title", "Salvage (myyjän teksti)"], ["Rebuilt status", "Rebuilt (myyjän teksti)"], ["engine rebuilt at 290000km", null], ["véhicule VGA reconstruit", "Rebuilt (myyjän teksti)"], ["irrécupérable", "x"], ["", null]]) if (KN.vaurioTeksti(t) !== w) fail("vauriot " + t, KN.vaurioTeksti(t));
  // CAD-kurssin jäsennys (EKP, Tulli)
  if (CR.parseEcbHist("<Cube time='2026-11-18'><Cube currency='USD' rate='1.0968'/><Cube currency='CAD' rate='1.5512'/></Cube>", "CAD")["2026-11-18"] !== 1.5512) fail("EKP CAD", 0);
  if (CR.parseTulli("<td>CAD</td><td>1.5512</td><td>USD</td><td>1.0968</td>", "2026-12", "CAD") !== 1.5512) fail("Tulli CAD", 0);
  // Rahti ja tulli: Kanadan oma rahti, USA:n rahti ennallaan; USA-valmisteinen Kanadasta = normaali tulli ilman säästölupausta
  const ship = (st) => PR.kuljetusRahti({ S, state: st, usdPerEur: 1.1, make: "Ford", model: "Mustang", trim: "", year: 2018, text: "", VF: {} }).ship;
  if (ship("QC") !== S.kuljetus.kanada || ship("NS") !== S.kuljetus.kanada || ship("NY") !== S.kuljetus.ita || ship("CA") !== S.kuljetus.lansi) fail("rahti", [ship("QC"), ship("NY"), ship("CA")]);
  // Toronton seudun rekka lisätään rahtiin (kontti ja RoRo), lähialueelle ei
  if (KN.rekkaCad("M", K) !== 600 || KN.rekkaCad("L", K) !== 875 || KN.rekkaCad("N", K) !== 1000 || KN.rekkaCad("H", K) !== 0 || KN.rekkaCad("", K) !== 0) fail("rekkaCad", K.rekkaCad);
  for (const text of ["", "6 inch lift kit"]) { const kr = (lisaEur) => PR.kuljetusRahti({ S, state: "ON", usdPerEur: 1.1, make: "Ford", model: "F-150", trim: "", year: 2018, text, VF: {}, lisaEur }); if (Math.abs(kr(400).ship - kr(0).ship - 400) > 1e-9 || (text && kr(0).muoto !== "roro")) fail("rekkalisä rahtiin", text); }
  const VFk = vehicleFacts({}, { make: "FORD", model: "MUSTANG" });
  const pb = (state) => PR.priceBreakdown({ S, VF: VFk, vin: "1FA6P8CF0J5000002", state, car: 20000, ship: 2300, year: 2018, make: "FORD", model: "MUSTANG", trim: "GT", text: "", p: 20, pLo: 20, pHi: 20, V: 40000, VLo: 38000, VHi: 42000, taxLo: 8000, taxHi: 8000, tax: 8000, fxRate: 1.1 });
  const q = pb("QC"), u = pb("NY");
  if (q.usZero || q.usSave !== 0 || Math.abs(q.dutyLo - 2230) > 1e-6 || q.aes !== null || q.docFee !== 0) fail("Kanadasta tuotu USA-auto: tulli 10 %", [q.usZero, q.usSave, q.dutyLo]);
  if (!u.usZero || u.dutyLo !== 0 || !(u.usSave > 0)) fail("USA:sta tuotu ennallaan", [u.usZero, u.dutyLo]);
  // eBay-haku mockilla: Montrealin, Halifaxin ja Toronton autot mukaan, osat pois, USA:n rivit eivät muutu
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), hae = (S1) => EF.fetchEbay({ root, S: S1, mock: true, log: () => {} });
  const A = await hae(S), B = await hae({ ...S, kanada: { ...K, kaytossa: false } }), ca = A.rows.filter((r) => r.origin_country === "CA"), us = (R) => JSON.stringify(R.rows.filter((r) => r.origin_country === "US").map((r) => [r.vin, r.retailListing.price, r.retailListing.miles, r.retailListing.state, r.es]));
  if (us(A) !== us(B) || B.rows.some((r) => r.origin_country === "CA")) fail("USA:n rivit muuttuivat tai kytkin ei toimi", 0);
  const by = Object.fromEntries(ca.map((r) => [r.vin, r])), ch = by["2C3CDYAG3EH253347"], mu = by["1FA6P8CF0J5000002"], to = by["1FTEW1E53KFA00009"];
  if (ca.length !== 3 || !ch || !mu || !to || to.retailListing.alue !== "M" || to.retailListing.state !== "ON") fail("Kanadan rivit", Object.keys(by));
  if (ch.retailListing.priceCad !== 18000 || ch.retailListing.state !== "QC" || ch.retailListing.miles !== 55861 || ch.es !== "CA|6001" || !A.done.has("CA|6001")) fail("Challenger QC", ch.retailListing);
  if (mu.retailListing.miles !== null || mu.retailListing.kmRaaka !== 50000 || mu.retailListing.state !== "NS") fail("Mustang NS: yksikkö epäselvä", mu.retailListing);
  const LJ = fs.readFileSync(path.join(root, "listings.js"), "utf8");
  for (const w of ["CETA-sopimuksen 0 % tulli edellyttää", "Hinta Kanadassa ", "kilometrejä vai maileja", "kanadalaisen myyjän", "eikä sitä ole laskettu mukaan", "rekkakuljetus Ontariosta Montrealin satamaan"]) if (!LJ.includes(w)) fail("listings.js", w);
  // MarketCheck Kanada (27.12.2026): CAD-hinta, sijainti postinumerosta, msrp/Carfax pois, hakujono, tahti, myydyn auton raja
  { const M = K.marketcheck, x = (zip, o) => ({ price: 40000, heading: "2021 Ford F-150", dealer: { zip, country: "CA" }, ...o }), riv = { src: "mc", mz: "q", mx: { msrp: 42000, c1: false, ct: false, ver: "XLT" }, retailListing: { price: 40000, miles: 69312, state: "QC" } };
    const a = KN.mcKanadaan(riv, x("M5V 3C1"), K, 0.75);
    if (!a || a.origin_country !== "CA" || a.retailListing.priceCad !== 40000 || a.retailListing.price !== 30000 || a.retailListing.state !== "ON" || a.retailListing.alue !== "M" || a.retailListing.miles !== 69312 || a.mx.msrp !== null || a.mx.ct !== undefined || a.mx.ver !== "XLT") fail("MC-rivi", a);
    if (KN.mcKanadaan(riv, x("P3A 1A1"), K, 0.75) || KN.mcKanadaan(riv, x("V5K 0A1"), K, 0.75) || KN.mcKanadaan(riv, x(""), K, 0.75) || KN.mcKanadaan(riv, x("H3C 0L5"), K, 0) || KN.mcKanadaan(riv, x("H3C 0L5", { heading: "F-150 irrécupérable" }), K, 0.75)) fail("MC-rivi: väärä alue / kurssi / romu", 1);
    const ram = (model) => KN.mcKanadaan({ ...riv, vehicle: { make: "Ram", model, trim: "Big Horn" } }, x("M5V 3C1"), K, 0.75).vehicle;
    if (ram("Ram 1500").model !== "1500" || ram("Ram 1500").trim !== "Big Horn" || ram("Ram 1500 Classic").model !== "1500 Classic" || ram("ProMaster").model !== "ProMaster" || M.haut.some((h) => h.make === "Ram" && !/^Ram /.test(h.model))) fail("MC-rivi: Ram-mallinimi", ram("Ram 1500"));
    if (!/Rebuilt/.test(KN.mcKanadaan(riv, x("H3C 0L5", { heading: "F-150 rebuilt title" }), K, 0.75).titleStatus)) fail("MC-rivi: rebuilt", 1);
    const J = KN.mcKanadaHaut(M, {}), teh = Object.fromEntries(J.map((h, i) => [h.id, i === 5 ? "2026-12-01" : "2027-01-01"])), D = (d) => new Date(d + "T02:00:00Z");
    if (J.length !== M.haut.length * M.alueet.length || new Set(J.map((h) => h.id)).size !== J.length || KN.mcKanadaHaut(M, teh)[0].id !== J[5].id) fail("MC-jono", J.length);
    if (KN.mcKanadaTahti(M, {}, D("2027-01-01")) !== J.length || KN.mcKanadaTahti(M, { ca: 50, caHaku: teh }, D("2027-01-22")) !== 5 || KN.mcKanadaTahti(M, { ca: M.kutsujaKk, caHaku: {} }, D("2027-01-22")) !== 0) fail("MC-tahti", 1);
    const P50 = Array.from({ length: 50 }, (_, i) => ({ price: 20000 + i * 100 }));
    if (KN.mcHaettuRaja(P50) !== 24900 || KN.mcHaettuRaja(P50.slice(0, 9)) !== Infinity || KN.mcHaettuRaja([...P50.slice(1), P50[0]]) !== 0) fail("MC-raja", 1);
    const FL = fs.readFileSync(new URL("./fetch-listings.mjs", import.meta.url), "utf8");
    if (!FL.includes("c.priceCad < (rajaCA.get(z) ?? 0)") || !FL.includes("MCCA.kutsujaKk - (mcUsage.ca || 0)")) fail("MC-johdotus", 1); }
  console.log("OK: Kanadan ilmoitukset (satama-alue, km/mailit, rahti, tulli, CAD, eBay-mock)");
}
