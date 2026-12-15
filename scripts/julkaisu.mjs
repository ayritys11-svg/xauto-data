// Julkaisusääntö (Patrik 7.12.2026): auto näytetään sivustolla, jos VÄHINTÄÄN TOINEN ehto täyttyy:
//   1) Hinta: loppuhinta Suomeen tuotuna (total.mid, kaikki kulut) <= Suomen vertailuhinta (fiPrice) × hintaKerroin (1,15)
//   2) Harvinaisuus: mallia / sukupolvea on Suomessa alle harvinainenRaja (2 000) kpl,
//      TAI autolle ei ole suoraa Suomen vertailuhintaa (noCompare / fiPrice puuttuu)
// Palauttaa julkaisusyyn tekstinä tai null, jos auto ei täytä kumpaakaan ehtoa (ei näytetä).
// Puhdas funktio: yöajo (fetch-listings.mjs) ja testi (engine-test.mjs) käyttävät samaa koodia.
export const JULKAISU_OLETUS = { hintaKerroin: 1.15, harvinainenRaja: 2000 };

export function julkaisuSyy(c, J = JULKAISU_OLETUS) {
  if (c.mopo) return null; // mopot, skootterit, moottoripyörät ja mönkijät eivät koskaan näy (Patrik 15.12.2026, mopo.mjs)
  const k = J.hintaKerroin ?? 1.15, raja = J.harvinainenRaja ?? 2000;
  const tot = c.total && c.total.mid, fi = c.noCompare ? null : c.fiPrice;
  if (fi > 0 && tot > 0) {
    if (tot < fi) return "halvempi";
    if (tot <= fi * k) return "max +" + Math.round((k - 1) * 100) + " %";
  }
  const raja1 = String(raja).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  if (c.julkaisuKpl != null && c.julkaisuKpl < raja) return "harvinainen < " + raja1 + " kpl";
  if (!(fi > 0)) return "ei Suomen vertailuhintaa";
  return null;
}
