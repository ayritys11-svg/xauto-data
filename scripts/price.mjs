// Hintaerittely (tulli, ALV, rekisteröintiluokka ja autovero, EU-muutostyöt, kokonaishinta) puhtaana funktiona.
// Siirretty sanasta sanaan scripts/fetch-listings.mjs:n calc()-funktiosta, jotta yöajo ja regressiotesti
// (scripts/engine-test.mjs) laskevat täsmälleen saman kaavan. Ei verkkoa, ei tiedostoja: kaikki tulee parametreina.
//
// Ryhmät (Patrik 7.12.2026, katteen suojaus):
//   sitovat  = auton hinta, kuljetus satamaan, huolinta ja palvelumaksu (kiinteät, tiedossa ennen ostoa)
//   arviot   = tulli, ALV, autovero, EU-muutostyöt, rekisteröintiluokan lisäkulu: veloitetaan toteutuneen mukaan
// Katsastus ja rekisteröinti (450 €) ei ole mukana laskussa eikä erittelyssä (Patrik 7.12.2026).
import { modCosts } from "./mods.mjs";
import { getEligibleVehicleClasses, dutyFor, n1Deduction } from "./vehicle-class.mjs";

const r0 = (n) => Math.round(n);
const EU_COUNTRY = /^(AT|BE|BG|HR|CY|CZ|DK|EE|FI|FR|DE|GR|HU|IE|IT|LV|LT|LU|MT|NL|PL|PT|RO|SK|SI|ES|SE)$/;

// S = config/settings.json, VF = vehicleFacts(), p/pLo/pHi = veroprosentti ja vaihteluväli, V/VLo/VHi = verotusarvo,
// taxLo/taxHi/tax = M1-autovero (min, max, keskiarvo). text = ilmoitusteksti muutossanojen hakuun.
export function priceBreakdown({ S, VF, vin, state, car, ship, year, make, model, trim, text, p, pLo, pHi, V, VLo, VHi, taxLo, taxHi, tax }) {
  const warn = [];
  const st = String(state || "").toUpperCase();
  const usOrigin = /^[145]/.test(vin);
  // Rekisteröintiluokka (pickupit: M1 / N1 alennettu vero / N2) ja tullinimike auton rakenteen mukaan
  const EC = getEligibleVehicleClasses(VF);
  const DU = dutyFor(VF, S.tulli);
  if (VF.pickup && !usOrigin && !DU.sure && VF.cc > 2800) EC.uncertain.push("Tulli: lavan pituuden ja akselivälin suhdetta ei saatu selville. Jos lava on yli puolet akselivälistä, auto tullataan tavara-autona ja tulli on 22 % eikä 10 %.");
  if (VF.pickup) warn.push(...EC.uncertain);
  // Tulli: USA:ssa valmistettu (VIN 1/4/5) 0 % (EU 2026/1455), muut 10 % (tavara-auto 8704 yli 2,8 l: 22 %) auton hinnasta + kuljetuksesta
  const dutyLo = usOrigin ? 0 : (car + ship) * DU.rate, dutyHi = dutyLo;
  const vatLo = (car + ship + dutyLo + S.huolinta) * S.alv, vatHi = (car + ship * S.kuljetusYlarajaKerroin + dutyHi + S.huolinta) * S.alv;
  // Luokkakohtainen autovero ja muutoskulu. N1: veroprosentista vähennetään taulukon 2 A prosenttiyksiköt (lattia 0 %). N2: ei autoveroa.
  const XK = S.rekisterointiluokkaLisakulu || { N1_REDUCED: 400, N2: 650 };
  // USA-auton muutoskulut (EU:n ulkopuolelta tuotava auto), arvio per auto: vastaavuustodistus, EU-valomuutokset, N2-nopeudenrajoitin
  const cntry = /^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/.test(st) ? "CA" : "US";
  let eu = null;
  if (!EU_COUNTRY.test(cntry)) {
    const n2 = !!(VF.pickup && VF.gvwr_kg_lo != null && VF.gvwr_kg_lo > 3500);
    eu = modCosts({ year, make, model, trim, text, n2, M: S.muutoskulut });
    if (eu.mod) warn.push("Ilmoituksen tekstissä on muutokseen viittaava sana (" + eu.mod + "). Viritetty tai muutettu auto vaatii lisäselvityksiä, mikä on huomioitu vastaavuustodistuksen hinnassa.");
  }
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
  const fixed = S.huolinta + dc.extra + S.palvelumaksu;
  const totLo = car + ship + dutyLo + vatLo + fixed + tLo + (eu ? eu.lo : 0);
  const totHi = car + ship * S.kuljetusYlarajaKerroin + dutyHi + vatHi + fixed + tHi + (eu ? eu.hi : 0);
  const totMid = car + ship + (dutyLo + dutyHi) / 2 + (vatLo + vatHi) / 2 + fixed + tMid + (eu ? eu.mid : 0);
  // Ryhmien summat (min–max): sitovat kiinteät erät ja viranomais- ja muutostyöarviot. Yhteensä = totLo / totHi.
  const bind = [car + ship + S.huolinta + S.palvelumaksu, car + ship * S.kuljetusYlarajaKerroin + S.huolinta + S.palvelumaksu];
  const est = [totLo - bind[0], totHi - bind[1]];
  return { usOrigin, EC, DU, dutyLo, dutyHi, vatLo, vatHi, eu, vcl, dc, tLo, tHi, tMid, fixed, totLo, totHi, totMid, grp: { bind: bind.map(r0), est: est.map(r0) }, warn };
}
