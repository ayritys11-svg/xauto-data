// Traficom-kappalemäärien mallintunnistus (Patrik 14.12.2026). Puhdas moduuli: ei importteja eikä Node-kirjastoja.
// Kaksi tasoa:
//   1) "Koko malli Suomessa"  = koko mallisarja (perusmalli ilman varustetasoa, korimallia ja myyntitekstiä):
//      perusMalli("Land Rover", "Defender Base 3dr 4WD SUV") -> "DEFENDER", "F-150 Lariat SuperCrew" -> "F-150".
//      NHTSA vPIC:n Model voittaa ilmoituksen tekstin (vPIC antaa valmiiksi puhtaan perusmallin).
//   2) "Sama malli Suomessa"  = perusmallin rivit rajattuna versioon (varustetaso / moottoriversio, fetch-listings.mjs fleetDetail).
// Ehdoton sääntö: sama malli <= koko malli (samaMalliKpl).
// Avaimet (Traficomin mallinimet) ovat normalisoituja: isot kirjaimet ilman välilyöntejä, viivoja, pisteitä ja kauttaviivoja, 14 merkkiä.

export const Z = (x) => String(x || "").toUpperCase().replace(/[\s\-\.\/]/g, "");

// Sanat, joihin mallinimi päättyy (varustetaso, korimalli, ovet, veto, moottori). Ensimmäinen sana säilyy aina (esim. Ford "GT").
const STOP = new Set(("BASE STANDARD STD S SE SEL SES HSE X XS XL XLT XLE LE LX EX EXL LS LT LTZ LTD LIMITED LARIAT PLATINUM KING RANCH " +
  "TREMOR RAPTOR DENALI AT4 SLT SLE ELEVATION HIGH COUNTRY RST TRAIL BOSS ZR2 Z71 WT CUSTOM PREMIUM PREMIER LUXURY TOURING SPORT SPORTS " +
  "SAHARA RUBICON WILLYS OVERLAND TRAILHAWK SUMMIT LAREDO ALTITUDE SRT SXT GT GTS RT R/T SCAT PACK HELLCAT REDEYE DEMON DAYTONA " +
  "ECOBOOST BULLITT MACH SHELBY COBRA BOSS SVT TRD SR SR5 PRO OFFROAD NIGHTSHADE CAPSTONE LIMITED TECHNOLOGY TECH ESSENTIAL " +
  "SIGNATURE RESERVE BLACK EDITION LAUNCH FIRST AUTOBIOGRAPHY DYNAMIC HSE FIRST LONGHORN LARAMIE BIGHORN REBEL TRADESMAN WARLOCK " +
  "DOOR DR SUV SEDAN COUPE CONVERTIBLE CABRIOLET HATCHBACK WAGON PICKUP TRUCK VAN UTILITY CAB CREW CREWCAB SUPERCREW SUPERCAB " +
  "QUAD DOUBLE REGULAR EXTENDED ACCESS MEGA CAB LWB SWB 4WD AWD 2WD RWD FWD 4X4 4X2 TURBO DIESEL GAS GASOLINE V6 V8 V10 V12 HYBRID " +
  "SUPER DUTY HD ELECTRIC EV PHEV PLUG-IN AUTOMATIC AUTO MANUAL CARFAX CLEAN TITLE CERTIFIED CPO LOADED LOW MILES ONE OWNER NEW USED").split(" "));
// Sana, joka ei yksin ole malli ("MODEL" -> pidä seuraava: Model Y, Model 3)
const GENERIC = new Set(["MODEL", "SERIES", "CLASS", "RANGE", "GRAND", "SANTA", "LAND", "TOWN", "MONTE", "EL", "LE", "DE", "THE"]);
// Monisanaiset mallit, joissa toinen sana on muuten pysäytyssana
const MULTI = ["RANGE ROVER SPORT", "DISCOVERY SPORT", "RANGE ROVER EVOQUE", "RANGE ROVER VELAR",
  "TRANSIT CONNECT", "BRONCO SPORT", "MUSTANG MACH-E", "MACH-E", "RAM 1500", "RAM 2500", "RAM 3500",
  "GRAND CARAVAN", "GRAND WAGONEER", "LAND CRUISER", "SANTA FE", "SANTA CRUZ", "TOWN AND COUNTRY", "MONTE CARLO"];
const isStop = (w) => STOP.has(w) || /^[A-Z]$/.test(w) || /^\d(D|DR|DOOR)$/.test(w) || /^\d\.\dL?$/.test(w) || /^\d{2,3}(HP|KW)$/.test(w) || /^[2-6]WD$/.test(w) || /^\d+(IN|")$/.test(w);

// Perusmalli (koko mallisarja). Palauttaa "" jos teksti on täysin tunnistamaton.
export function perusMalli(make, model, vpicModel) {
  const mk = String(make || "").toUpperCase().replace(/\s+/g, " ").trim();
  if (vpicModel && String(vpicModel).trim()) return String(vpicModel).toUpperCase().replace(/\s+/g, " ").trim();
  let s = String(model || "").toUpperCase();
  s = s.split(/\s[-–—|]\s|[–—|,(\[]|\s\/\s|!|\*/)[0].replace(/\s+/g, " ").trim(); // myyntiteksti erotin-merkin jälkeen pois
  if (mk && s.indexOf(mk + " ") === 0) s = s.slice(mk.length + 1);                // "LAND ROVER DEFENDER ..." -> "DEFENDER ..."
  const multi = MULTI.find((m) => s === m || s.indexOf(m + " ") === 0);
  if (multi) return multi;
  const w = s.split(" ").filter(Boolean);
  if (!w.length || !/[A-Z0-9]/.test(w[0]) || /^(OTHER|OTHERS|UNKNOWN|N\/A|NA|MISC)$/.test(w[0])) return ""; // "Other" = täysin tunnistamaton
  const out = [w[0]];
  for (let i = 1; i < w.length; i++) {
    const prevGeneric = GENERIC.has(out[out.length - 1]);
    if (!prevGeneric && (isStop(w[i]) || /^\d{2,3}$/.test(w[i]))) break; // "DEFENDER 110" -> "DEFENDER" (koko sarja); "MODEL 3" säilyy
    out.push(w[i]);
    if (out.length >= 3) break;
  }
  return out.join(" ").replace(/[^A-Z0-9 \-]/g, "").trim();
}

// Perusmalli Traficomin nimiin sovitettuna: LYHIN sanaetuliite, jolla rekisterissä on avaimia (koko mallisarja):
// "MX-5 MIATA" -> "MX-5", "F-250 SUPER DUTY" -> "F-250". Yksittäistä geneeristä sanaa ("GRAND", "MODEL", "RANGE") ei käytetä yksin.
// Monisanaiset mallit (MULTI, esim. RANGE ROVER SPORT, MUSTANG MACH-E) pidetään sellaisinaan.
export function perusMalliKanta(make, model, vpicModel, keys) {
  const p = perusMalli(make, model, vpicModel);
  if (!p || MULTI.includes(p)) return p;
  const w = p.split(" ");
  for (let n = 1; n <= w.length; n++) {
    const c = w.slice(0, n).join(" ");
    if (n < w.length && GENERIC.has(w[n - 1])) continue;
    if ((keys || []).some((k) => osuuMalliin(k, c, make))) return c;
  }
  // varmuuden vuoksi: "CT5-V" -> "CT5" (suorituskykyversion kirjainliite), vain jos koko nimellä ei löydy mitään
  const h = w[0].match(/^(.+\d)-[A-Z]{1,2}$/);
  if (h && (keys || []).some((k) => osuuMalliin(k, h[1], make))) return h[1];
  return p;
}

// Traficomin avain ilman ovi-/merkkietuliitettä: "2DMUSTANGGT" -> "MUSTANGGT", "3DDEFENDER90ST" -> "DEFENDER90ST", "FORDMUSTANGGT" -> "MUSTANGGT"
export function kantaAvain(key, make) {
  let k = String(key || "");
  k = k.replace(/^\dD(?=[A-Z])/, "").replace(/^LD(?=[A-Z])/, "");
  const m = Z(make);
  if (m && k.indexOf(m) === 0 && k.length > m.length) k = k.slice(m.length);
  if (m === "MERCEDESAMG") k = k.replace(/^AMG(?!GT)(?=[A-Z])/, ""); // merkki MERCEDES-AMG: "AMGC63S" -> "C63S" ("AMG GT" on oma mallinsa)
  return k;
}

// Kuuluuko Traficomin avain perusmalliin? Etuliitevertailu (rekisterin nimet katkaistu 14 merkkiin).
// "GT" osuu "GT", "GTHARDTOP", "GT40MK3", ei "MUSTANGGT" (eri päämalli). "MUSTANG" osuu "MUSTANGGT".
// Luokkamalli ("C-CLASS"): avaimet C + numero (C200, C63 …).
export function osuuMalliin(key, base, make) {
  const b = Z(base).slice(0, 14);
  if (!b) return false;
  const k = kantaAvain(key, make);
  const cls = String(base).toUpperCase().match(/^([A-Z]{1,3})[\s-]?CLASS$/);
  if (cls) return new RegExp("^" + cls[1] + "\\d").test(k);
  const ser = String(base).toUpperCase().match(/^(\d)[\s-]?SERIES$/); // BMW "3-SERIES": avaimet 316I, 320D, 330E …
  if (ser) return new RegExp("^" + ser[1] + "\\d\\d").test(k);
  if (k.indexOf(b) !== 0) return false;
  // eri päämalli samalla alulla: "RANGE ROVER" ei sisällä Range Rover Sportia, "MUSTANG" ei Mustang Mach-E:tä
  const B = String(base).toUpperCase().trim();
  if (MULTI.some((m) => m !== B && m.indexOf(B + " ") === 0 && k.indexOf(Z(m).slice(0, 14)) === 0)) return false;
  // numeromalli ei saa jatkua numerolla: "F150" ei osu "F1500":aan, "X5" ei "X50":een
  return !(/\d$/.test(b) && /^\d/.test(k.slice(b.length)));
}

// Avaimen versiopääte perusmallin jälkeen. Luokkamallilla ("E-CLASS") perusmalli on vain luokkakirjain: "E63AMG" -> "63AMG" (Patrik 25.12.2026).
export function versioPaate(key, base, make) {
  const k = kantaAvain(key, make), B = String(base).toUpperCase(), cls = B.match(/^([A-Z]{1,3})[\s-]?CLASS$/), ser = B.match(/^(\d)[\s-]?SERIES$/);
  return k.slice(cls ? cls[1].length : ser ? 1 : Z(base).slice(0, 14).length);
}

// Koko malli: kaikki perusmallin rivit merkin alta (fleet = {avain: kpl}, detail = {avain: [[vuosi, kW, kori, käyttövoima, hybridi, kpl], …]}).
export function kokoMalliKpl(base, make, fleetByMake, detailByMake) {
  if (!base) return null;
  let a = 0, b = 0;
  for (const [k, n] of Object.entries(fleetByMake || {})) if (osuuMalliin(k, base, make)) a += +n || 0;
  for (const [k, rows] of Object.entries(detailByMake || {})) if (osuuMalliin(k, base, make)) for (const r of rows) b += +r[5] || 0;
  return Math.max(a, b);
}

// Varustetason / version tunnus Traficomin nimessä: ensimmäinen trimmin sana, jolla perusmallin avaimia alkaa ("110", "GT", "RAPTOR").
// Luokka- ja sarjamalleilla (Mercedes "E-CLASS", BMW "3-SERIES") luokan tunnus poistetaan sanan alusta: "E350" -> "350", "335IS" -> "35IS" / "35".
export function versioTunnus(trim, base, make, keys) {
  const suf = (keys || []).filter((k) => osuuMalliin(k, base, make)).map((k) => versioPaate(k, base, make)).filter(Boolean);
  const B = String(base).toUpperCase(), cls = B.match(/^([A-Z]{1,3})[\s-]?CLASS$/), ser = B.match(/^(\d)[\s-]?SERIES$/);
  // numero ei saa jatkua numerolla ("50" ei osu "500":aan), paitsi vetotavalla: "EQE5004MATIC" = EQE 500 4MATIC
  const osuu = (t) => suf.some((s) => s.indexOf(t) === 0 && !(/\d$/.test(t) && /^\d/.test(s.slice(t.length)) && !/^4(MATIC|X4)/.test(s.slice(t.length))));
  const sanat = String(trim || "").toUpperCase().split(/[\s\/,]+/);
  for (const w of sanat) {
    let t = Z(w);
    if (cls && t.indexOf(cls[1]) === 0 && /^\d/.test(t.slice(cls[1].length))) t = t.slice(cls[1].length); // "E350" -> "350"
    if (ser && t.indexOf(ser[1]) === 0 && /^\d\d\d(?!\d)/.test(t)) { t = t.slice(1); if (!osuu(t)) t = t.slice(0, 2); }   // "335IS" -> "35IS", muuten "35"
    if (t.length < 2 || STOP.has(t) && !/^(GT|GTS|SRT|RAPTOR|SHELBY|COBRA|BOSS|SVT|HELLCAT|DENALI|LIGHTNING)$/.test(t) || /^\d(D|DR)$/.test(t) || /^[24]WD$/.test(t)) continue;
    if (osuu(t)) return t;
  }
  // Versio on selvästi nimessä ("A 35", "GLC63"), mutta rekisterissä ei ole sitä: palautetaan numero, jotta koko luokkaa ei lasketa samaksi malliksi
  if (cls) { const m = sanat.join(" ").match(new RegExp("(?:^|\\s)" + cls[1] + "\\s?(\\d{2,3})(?!\\d)")); if (m) return m[1]; }
  return "";
}

// Ehdoton sääntö: sama malli ei voi ylittää koko mallia.
export function samaMalliKpl(same, koko) {
  if (same == null) return koko == null ? null : 0;
  return koko == null ? same : Math.min(same, koko);
}
