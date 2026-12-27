// Hintaerittely (tulli, ALV, rekisteröintiluokka ja autovero, EU-muutostyöt, kokonaishinta) puhtaana funktiona.
// Siirretty sanasta sanaan scripts/fetch-listings.mjs:n calc()-funktiosta, jotta yöajo ja regressiotesti
// (scripts/engine-test.mjs) laskevat täsmälleen saman kaavan. Ei verkkoa, ei tiedostoja: kaikki tulee parametreina.
//
// Ryhmät (Patrik 7.12.2026, katteen suojaus):
//   sitovat  = auton hinta, kuljetus satamaan, huolinta ja palvelumaksu (kiinteät, tiedossa ennen ostoa)
//   arviot   = tulli, ALV, autovero, EU-muutostyöt, rekisteröinti(luokka): veloitetaan toteutuneen mukaan
import { modCosts } from "./mods.mjs";
import { getEligibleVehicleClasses, dutyFor, n1Deduction } from "./vehicle-class.mjs";
import { roroTarkista, roroRahti } from "./roro.mjs";

const r0 = (n) => Math.round(n);
const EU_COUNTRY = /^(AT|BE|BG|HR|CY|CZ|DK|EE|FI|FR|DE|GR|HU|IE|IT|LV|LT|LU|MT|NL|PL|PT|RO|SK|SI|ES|SE)$/;

// Valmistusmaa: NHTSA vPIC PlantCountry (tarkin), muuten VIN-koodin ensimmäinen merkki (WMI-alue).
// Palauttaa { us: true/false, fi: maan nimi suomeksi (esim. "Meksiko"), src: "vPIC" | "VIN" }.
const PLANT_FI = [[/UNITED STATES|USA/i, "Yhdysvallat"], [/MEXICO/i, "Meksiko"], [/CANADA/i, "Kanada"], [/GERMANY/i, "Saksa"], [/JAPAN/i, "Japani"],
  [/KOREA/i, "Etelä-Korea"], [/CHINA/i, "Kiina"], [/UNITED KINGDOM|ENGLAND/i, "Iso-Britannia"], [/SWEDEN/i, "Ruotsi"], [/ITALY/i, "Italia"],
  [/FRANCE/i, "Ranska"], [/SPAIN/i, "Espanja"], [/AUSTRIA/i, "Itävalta"], [/HUNGARY/i, "Unkari"], [/SLOVAKIA/i, "Slovakia"], [/FINLAND/i, "Suomi"],
  [/BELGIUM/i, "Belgia"], [/NETHERLANDS/i, "Alankomaat"], [/SOUTH AFRICA/i, "Etelä-Afrikka"], [/BRAZIL/i, "Brasilia"], [/INDIA/i, "Intia"], [/THAILAND/i, "Thaimaa"]];
const VIN_FI = { "1": "Yhdysvallat", "4": "Yhdysvallat", "5": "Yhdysvallat", "2": "Kanada", "3": "Meksiko", J: "Japani", K: "Etelä-Korea", L: "Kiina",
  S: "Iso-Britannia", W: "Saksa", Y: "Ruotsi tai Suomi", Z: "Italia", V: "Ranska tai Espanja", T: "Sveitsi tai Unkari" };
export function madeIn(vin, plant) {
  const p = String(plant || "").trim();
  if (p) { const h = PLANT_FI.find(([re]) => re.test(p)); return { us: /UNITED STATES|USA/i.test(p), fi: h ? h[1] : p, src: "vPIC" }; }
  const v = String(vin || "").toUpperCase(), c = v.charAt(0);
  // WMI-alue: 1, 4, 5 ja 7F–79 = Yhdysvallat (esim. Tesla 7SA, Honda 7FA); 7A–7E = Uusi-Seelanti
  const us = /^[145]/.test(v) || /^7[F-Z0-9]/.test(v);
  return { us, fi: us ? "Yhdysvallat" : c === "7" ? "Uusi-Seelanti" : VIN_FI[c] || "", src: "VIN" };
}

// Rahti satamaan (Patrik 15.12.2026): tavallinen konttirahti alueittain (settings.json kuljetus.ita / lansi), tai RoRo, kun auto ei mahdu
// standardikonttiin (scripts/roro.mjs: mitat / paripyörät / korotussarja / pituus). RoRo = max(minUsd, tilavuus m3 x usdPerCbm x bafKerroin) + satamaLisamaksuUsd
// (settings.json kuljetus.roro, ARVIO kunnes huolintaliikkeen sopimushinta vahvistuu), muunnettuna euroiksi ajon pankin kurssilla (usdPerEur).
// Palauttaa { ship (EUR), muoto: "kontti" | "roro", roro: tunnistus | null, roroUsd }. Ilman asetuksia (kuljetus.roro) aina kontti.
export function kuljetusRahti({ S, state, usdPerEur, make, model, trim, year, text, mx, VF, TBL, vp, bc, lisaEur = 0 }) { // lisaEur = rekkakuljetus satamaan (Kanada: Toronton seutu)
  const K = S.kuljetus || {}, st = String(state || "").toUpperCase();
  const base = (/^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(st) && K.kanada > 0 ? K.kanada : (S.lansiosavaltiot || []).includes(st) ? K.lansi : K.ita) + lisaEur; // Kanada 27.12.2026: oma rahti
  if (!K.roro || !K.konttiMax) return { ship: base, muoto: "kontti", roro: null, roroUsd: 0 };
  const T = roroTarkista({ make, model, trim, year, text, mx, VF, K: K.konttiMax, TBL, vp, bc });
  if (!T) return { ship: base, muoto: "kontti", roro: null, roroUsd: 0 };
  const R = roroRahti(K.roro, T.cbm, usdPerEur);
  return { ship: R.eur + lisaEur, muoto: "roro", roro: { ...T, usd: R.usd, perusUsd: R.perusUsd, baf: R.baf, kontti: base }, roroUsd: R.usd };
}

// S = config/settings.json, VF = vehicleFacts(), p/pLo/pHi = veroprosentti ja vaihteluväli, V/VLo/VHi = verotusarvo,
// taxLo/taxHi/tax = M1-autovero (min, max, keskiarvo). text = ilmoitusteksti muutossanojen hakuun. plant = vPIC PlantCountry.
//
// Tulli (Patrik 7.12.2026, katteen suojaus; MUUTETTU 11.12.2026: USA-valmisteisille 0 %, ks. alla dutyStd/usZero): aiemmin aina ilman alkuperäetuutta. N2 (pickup, GVWR-luokan alaraja > 3 500 kg) 22 %,
// muut dutyFor():n mukaan (henkilöauto 10 %, pitkälavainen tavara-auto > 2,8 l 22 %). Jos auto on valmistettu USA:ssa
// (vPIC PlantCountry, muuten VIN 1/4/5), hintaerittelyssä näytetään mahdollinen EU:n USA-alkuperäetuuskohtelu (asetus EU 2026/1455:
// 0 % alkuperätodistuksella ja suoralla kuljetuksella) ja arvioitu säästö usSave (tulli + sen osuus ALV:sta), mutta se ei vähennä hintaa.
//
// Valuuttakurssit (Patrik 8.12.2026): car = auton hinta euroina pankin päiväkurssilla (maksetaan myyjälle), carC = sama hinta
// Tullin vahvistamalla kuukausikurssilla (scripts/customs-rate.mjs). Tullausarvo (tulli + ALV) lasketaan carC:stä. Jos carC puuttuu, käytetään car:ia.
export function priceBreakdown({ S, VF, vin, state, car, carC, ship, year, make, model, trim, text, p, pLo, pHi, V, VLo, VHi, taxLo, taxHi, tax, plant, headlamp, docFeeUsd, docFeeNo, fxRate }) {
  const cv = carC > 0 ? carC : car; // tullausarvon auton osuus (Tullin kuukausikurssi)
  const warn = [];
  const st = String(state || "").toUpperCase();
  const cntry = /^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(st) ? "CA" : "US";
  const VI = S.vienti || {}, usd = fxRate > 0 ? fxRate : S.usdEurFallback || 1;
  const dfCfg = VI.docFee || {};
  // Doc Fee (Patrik 15.12.2026): ilmoituksen täsmällinen summa (50–1 500 $) käytetään sellaisenaan. Jos ilmoitus ei mainitse Doc Feetä eikä sano
  // "no doc fee" / "waived", lisätään keskimääräinen ARVIO (settings.json → vienti.docFee.oletusUsd, esim. 500 $) omana rivinään. Molemmat
  // (ilmoitettu ja arvioitu) lisätään tullausarvoon (hinta + rahti + Doc Fee, EU:n tullikoodeksi), joten ne huomioidaan tullissa ja ALV:ssä.
  const dfStated = cntry === "US" && dfCfg.kaytossa !== false && docFeeUsd >= (dfCfg.minUsd || 50) && docFeeUsd <= (dfCfg.maxUsd || 1500);
  const dfEstUsd = +dfCfg.oletusUsd > 0 && cntry === "US" && dfCfg.kaytossa !== false && !dfStated && !docFeeNo ? +dfCfg.oletusUsd : 0;
  const dfOk = dfStated || dfEstUsd > 0, dfEst = !dfStated && dfEstUsd > 0;
  const dfUsd = dfStated ? docFeeUsd : dfEstUsd;
  const docFee = dfOk ? dfUsd / usd : 0;
  // Tullausarvo (EU:n tullikoodeksi): auton hinta + rahti + Doc Fee, Tullin kuukausikurssilla (sama kurssisuhde kuin auton hinnassa)
  const docFeeC = car > 0 && cv > 0 ? docFee * cv / car : docFee;
  const MI = madeIn(vin, plant), usOrigin = MI.us;
  // Rekisteröintiluokka (pickupit: M1 / N1 alennettu vero / N2) ja tullinimike auton rakenteen mukaan
  const EC = getEligibleVehicleClasses(VF);
  const n2 = !!(VF.pickup && VF.gvwr_kg_lo != null && VF.gvwr_kg_lo > 3500);
  const DU0 = dutyFor(VF, S.tulli);
  const DU = n2 ? { cn: "8704", rate: 0.22, sure: true, n2: true, why: "N2" } : DU0;
  if (VF.pickup && !n2 && !DU.sure && VF.cc > 2800) EC.uncertain.push(
    DU.why === "arvio" ? "Tulli: akseliväliä ei saatu NHTSA:lta, joten lavan ja akselivälin suhde (" + DU.ratio + ") on arvioitu lavan pituudesta ja ohjaamotyypistä. Yli 0,5 = tavara-auto 22 %, muuten 10 %."
    : DU.why === "ohjaamo-arvio" ? "Tulli: lavan pituutta ei saatu selville. Jatko-ohjaamollisessa pickupissa lava on tyypillisesti 6,5–8 jalkaa eli yli puolet akselivälistä, joten tulli on laskettu tavara-autona 22 %."
    : DU.ratio != null ? "Tulli: lavan ja akselivälin suhde " + DU.ratio + " on lähellä rajaa 0,5 tai mitat ovat ilmoituksesta. Yli 0,5 = tavara-auto 22 %, muuten 10 %. Tulli ratkaisee tullauksessa."
    : "Tulli: lavan pituuden ja akselivälin suhdetta ei saatu selville. Jos lava on yli puolet akselivälistä, auto tullataan tavara-autona ja tulli on 22 % eikä 10 %.");
  if (VF.pickup) warn.push(...EC.uncertain);
  // Tulli auton hinnasta + kuljetuksesta ilman alkuperäetuutta (ks. yllä). Säästö alkuperätodistuksella: tulli + ALV tullista.
  // USA-alkuperätulli 0 % (Patrik 11.12.2026, kumoaa 7.12.2026 linjauksen): USA:ssa valmistetun auton tulli on 0 % ja se vähennetään suoraan
  // hinnasta. Oletus: auto saa alkuperätodistuksen ja kuljetetaan suoraan USA:sta (EU 2026/1455). dutyStd = normaali tulli ilman todistusta,
  // usSave = säästö (normaali tulli + sen ALV). Pois päältä: settings.json → usAlkuperaEtuus false (palauttaa vanhan huomautusmallin).
  const dutyStd = (cv + docFeeC + ship) * DU.rate;
  // Kanadasta lähtevä auto (27.12.2026): ei USA-etua (tullikoodeksin täytäntöönpanoasetuksen 59 a art. vaatii näytön suorasta kuljetuksesta USA:sta) eikä CETA-0 %:a
  // (vaatii viejän alkuperäselvityksen, jota käytetylle autolle ei yleensä saa) → aina normaali tulli, usSave 0.
  const usZero = usOrigin && cntry === "US" && S.usAlkuperaEtuus !== false;
  const dutyLo = usZero ? 0 : dutyStd, dutyHi = dutyLo;
  const usSave = usOrigin && cntry === "US" ? Math.round(dutyStd * (1 + S.alv)) : 0;
  const vatLo = (cv + docFeeC + ship + dutyLo + S.huolinta) * S.alv, vatHi = (cv + docFeeC + ship * S.kuljetusYlarajaKerroin + dutyHi + S.huolinta) * S.alv;
  // Luokkakohtainen autovero ja muutoskulu. N1: veroprosentista vähennetään taulukon 2 A prosenttiyksiköt (lattia 0 %). N2: ei autoveroa.
  const XK = S.rekisterointiluokkaLisakulu || { N1_REDUCED: 400, N2: 650 };
  const REG = S.katsastusJaRekisterointi;
  // USA-auton muutoskulut (EU:n ulkopuolelta tuotava auto), arvio per auto: vastaavuustodistus, EU-valomuutokset, N2-nopeudenrajoitin
  let eu = null;
  if (!EU_COUNTRY.test(cntry)) {
    eu = modCosts({ year, make, model, trim, text, n2, M: S.muutoskulut, VL: S.valomuutokset, headlamp, plant });
    if (eu.mod) warn.push("Ilmoituksen tekstissä on muutokseen viittaava sana (" + eu.mod + "). Viritetty tai muutettu auto vaatii lisäselvityksiä, mikä on huomioitu vastaavuustodistuksen hinnassa.");
  }
  // Patrik 14.12.2026: USA-vientitullaus (AES + Title) omana ARVIO-rivinään ja myyjän ilmoituksessa mainitsema Doc Fee (vain tekstistä, ei arvausta).
  // Dollarit euroiksi ajon pankin päiväkurssilla (fxRate = USD / EUR); ilman sitä asetusten varakurssi. Vain USA (Kanada ei).
  const aesOn = cntry === "US" && VI.aes && VI.aes.kaytossa !== false && Array.isArray(VI.aes.usd);
  const aes = aesOn ? VI.aes.usd.map((x) => x / usd) : null;
  const vcl = EC.classes.map((k) => {
    if (k.id === "N2") return { id: k.id, label: k.label, tax: [0, 0], avg: 0, p: 0, extra: XK.N2 || 0 };
    if (k.id === "N1_REDUCED") {
      const dHi = n1Deduction(Math.min(VF.gvwr_kg_hi, 3500)), dLo = n1Deduction(VF.gvwr_kg_lo);
      const pl = Math.max(0, pLo - dHi), ph = Math.max(0, pHi - dLo), pm = Math.max(0, p - (dLo + dHi) / 2);
      return { id: k.id, label: k.label, tax: [r0(VLo * pl / 100), r0(VHi * ph / 100)], avg: r0(V * pm / 100), p: +pm.toFixed(1), ded: [dLo, dHi], extra: XK.N1_REDUCED || 0 };
    }
    return { id: k.id, label: k.label, tax: [r0(taxLo), r0(taxHi)], avg: r0(tax), p, extra: 0 };
  });
  const dc = vcl.find((x) => x.id === EC.def) || vcl[0];
  const tLo = dc.id === "M1" ? taxLo : dc.tax[0], tHi = dc.id === "M1" ? taxHi : dc.tax[1], tMid = dc.id === "M1" ? tax : dc.avg;
  const fixed = S.huolinta + REG + dc.extra + S.palvelumaksu;
  const aesLo = aes ? aes[0] : 0, aesHi = aes ? aes[1] : 0;
  const totLo = car + ship + dutyLo + vatLo + fixed + tLo + (eu ? eu.lo : 0) + aesLo + docFee;
  const totHi = car + ship * S.kuljetusYlarajaKerroin + dutyHi + vatHi + fixed + tHi + (eu ? eu.hi : 0) + aesHi + docFee;
  const totMid = car + ship + (dutyLo + dutyHi) / 2 + (vatLo + vatHi) / 2 + fixed + tMid + (eu ? eu.mid : 0) + (aesLo + aesHi) / 2 + docFee;
  // Ryhmien summat (min–max): sitovat kiinteät erät ja viranomais- ja muutostyöarviot. Yhteensä = totLo / totHi.
  const dfB = dfEst ? 0 : docFee; // arvioitu Doc Fee kuuluu arvioryhmään, vain ilmoituksen täsmällinen summa on sitova
  const bind = [car + ship + S.huolinta + S.palvelumaksu + dfB, car + ship * S.kuljetusYlarajaKerroin + S.huolinta + S.palvelumaksu + dfB];
  const est = [totLo - bind[0], totHi - bind[1]];
  return { aes, aesUsd: aesOn ? VI.aes.usd.slice() : null, aesRate: usd, docFee, docFeeUsd: dfOk ? dfUsd : 0, docFeeEst: dfEst, docFeeC, usOrigin, usZero, dutyStd, made: MI, usSave, EC, DU, dutyLo, dutyHi, vatLo, vatHi, REG, eu, vcl, dc, tLo, tHi, tMid, fixed, totLo, totHi, totMid, grp: { bind: bind.map(r0), est: est.map(r0) }, warn };
}
