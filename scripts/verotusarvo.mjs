// Viranomaistarkka autoveroprosentti ja verotusarvon menetelmä (Patrik 9.12.2026, Verohallinnon ohje). Puhtaat funktiot: ei verkkoa, ei tiedostoja.
// Yöajo (scripts/fetch-listings.mjs) ja regressiotesti (scripts/engine-test.mjs) käyttävät samaa koodia.
//
// 1) CO2 ja veroprosentti (taxCo2): USA:n EPA-arvoa EI käytetä. Virallinen EU-CO2 (WLTP/NEDC) vain autolle, jolla on EY-tyyppihyväksyntä
//    eli EU/ETA-maasta tuotu auto (origin_country). Muuten (USA, Kanada, Japani ...) CO2 lasketaan kokonaismassasta ja käyttövoimasta
//    (calc-co2.js massCo2, vero.fi: "kokonaismassan ja käyttövoiman mukaan"), ja veroprosentti haetaan ensirekisteröintipäivän taulukosta 1.
// 2) Lisävarusteet (optionsAllowed): varustelutaso ja lisävarusteet vaikuttavat verotusarvoon vain enintään 24 kk vanhoilla autoilla.
// 3) Takaisinmaksumenetelmä (takaisinmaksu, rareValue): harvinaisille malleille ulkomaan mediaani ilman maan ALV:ta x 1,255 / (1 - veroprosentti).

const up = (x) => String(x || "").trim().toUpperCase().replace(/\s+/g, " ");
export const EU_EEA = /^(AT|BE|BG|HR|CY|CZ|DK|EE|FI|FR|DE|GR|HU|IE|IT|LV|LT|LU|MT|NL|PL|PT|RO|SK|SI|ES|SE|NO|IS|LI)$/;

// Kokonaismassa (kg): CarSpecsAPI (valmistajan versiokohtainen massa, scripts/carspecs.mjs, 10.12.2026) → NHTSA vPIC GVWR-luokka
// → config/kokonaismassa.json (malli, vuosiraja) → korityypin oletus.
// cs = CarSpecsAPI-tulos { lo, hi, src } tai null. vPIC-luokan kanssa CarSpecsin massa hyväksytään vain, jos se osuu luokkaan (± tol kg):
// silloin haarukka kapenee luokan sisällä. Ristiriidassa (esim. EU-version massa) käytetään vPIC-luokkaa.
// allowDefault = false: ei korityypin oletusta (esim. matkailuauto tai tuntematon ajoneuvo, jota ei ole EPA:n henkilöautoluettelossa) → null.
export function gvwrFor({ VF, make, model, models, year, body, table, allowDefault = true, cs = null, tol = 100 }) {
  const csOk = cs && cs.lo > 0 && cs.hi >= cs.lo;
  if (VF && VF.gvwr_kg_lo > 0 && VF.gvwr_kg_hi > 0) {
    const hi = Math.min(VF.gvwr_kg_hi, VF.gvwr_kg_lo + 1500);
    const cl = (x) => Math.min(hi, Math.max(VF.gvwr_kg_lo, x));
    if (csOk && cs.lo >= VF.gvwr_kg_lo - tol && cs.hi <= hi + tol) return { lo: cl(cs.lo), hi: cl(cs.hi), src: cs.src + ", NHTSA-luokan " + VF.gvwr_kg_lo + "–" + hi + " kg sisällä", cs: true };
    return { lo: VF.gvwr_kg_lo, hi, src: "NHTSA vPIC (GVWR-luokka)" + (csOk ? "; CarSpecsAPI:n " + cs.lo + "–" + cs.hi + " kg ei osu luokkaan, ei käytetty" : "") };
  }
  if (csOk) return { lo: cs.lo, hi: cs.hi, src: cs.src, cs: true };
  const T = (table && table.mallit) || {}, mk = up(make), y = +year || 0;
  for (const md of [...(models || []), model].filter(Boolean).map(up)) {
    let hit = null;
    for (const [k, v] of Object.entries(T)) {
      const [m1, m2, yr] = k.split("|");
      if (m1 !== mk || !(md === m2 || md.indexOf(m2 + " ") === 0 || md.replace(/[\s-]/g, "") === m2.replace(/[\s-]/g, ""))) continue;
      if (yr) { const [a, b] = yr.split("-").map((x) => (x ? +x : null)); if ((a && y < a) || (b && y > b)) continue; hit = v; break; }
      if (!hit) hit = v;
    }
    if (hit) return { lo: hit[0], hi: hit[1], src: "tyypillinen kokonaismassa (config/kokonaismassa.json)" };
  }
  const D = (table && table.oletus) || {}, b = String(body || "");
  if (!allowDefault && !(VF && VF.pickup) && !/sedan|coupe|convertible|hatchback|wagon|sport utility|crossover|minivan|pickup/i.test(b)) return null;
  const k = (VF && VF.pickup) || /pickup/i.test(b) ? "pickup" : /van|cargo/i.test(b) ? "pakettiauto" : /sport utility|suv|multipurpose|mpv/i.test(b) ? "maasturi" : "henkiloauto";
  const d = D[k] || [1900, 2300];
  return { lo: d[0], hi: d[1], src: "korityypin oletusmassa (" + k + ")" };
}

// CO2 ja veroprosentti. X = loadEngine(), M = X.M(). ptype: B, D, HB, HD, PB, PD. origin = lähtömaa (US, CA, DE, SE ...).
// Palauttaa { co2, co2lo, co2hi, wltp, p, pA: [min, max], method: "eu" | "massa", src, mass?, warn: [] } tai null (ei prosenttia).
export function taxCo2({ X, M, make, models, kw, reg, ptype, cc, VF, year, body, origin, table, allowDefault = true, cs = null, csTol = 100 }) {
  const warn = [], mk = up(make), diesel = ptype === "D" || ptype === "HD";
  if (EU_EEA.test(String(origin || "").toUpperCase())) {
    for (const md of models) {
      const c = kw ? X.lookupCo2(mk, md, kw, reg, ptype, cc) : null;
      if (!c || c.none) continue;
      const L = c.choose ? c.choose.map((x) => x.v).sort((a, b) => a - b) : [c.lo || c.v, c.hi || c.v];
      const v = c.choose ? L[Math.floor(L.length / 2)] : c.v, W = c.choose ? !!c.choose[0].wltp : !!c.wltp;
      const r = M.rate(reg, v, W, false); if (!r || r.p == null) continue;
      return { co2: v, co2lo: L[0], co2hi: L[L.length - 1], wltp: W, p: r.p, pSrc: r.src, pA: [M.rate(reg, L[0], W, false).p, M.rate(reg, L[L.length - 1], W, false).p], method: "eu",
        src: "EU-CO₂ " + (W ? "WLTP" : "NEDC") + " (EY-tyyppihyväksytty " + md + ")", warn };
    }
  }
  // Ei henkilöauto (keskeneräinen alusta, matkailuauto, linja-auto tai muu kuin pickup yli 3 500 kg): ei M1-autoveroa tällä taulukolla → null (kuten ennen)
  if (!(VF && VF.pickup) && ((VF && VF.gvwr_kg_lo > 3500) || /incomplete|motorhome|bus\b|trailer/i.test(String(body || "")))) return null;
  const g = gvwrFor({ VF, make, models, year, body, table, allowDefault, cs, tol: csTol });
  if (!g) return null;
  const mLo = X.massCo2(g.lo, kw, diesel), mHi = X.massCo2(g.hi, kw, diesel), mMid = X.massCo2((g.lo + g.hi) / 2, kw, diesel);
  const r = M.rate(reg, mMid.v, false, false);
  if (!r || r.p == null) return null;
  const pA = [M.rate(reg, Math.min(mLo.v, mHi.v), false, false).p, M.rate(reg, Math.max(mLo.v, mHi.v), false, false).p];
  const kg = g.lo === g.hi ? g.lo + " kg" : g.lo + "–" + g.hi + " kg";
  warn.push("Autolla ei ole virallista EU-CO₂-arvoa (EY-tyyppihyväksyntää), joten Verohallinto laskee veroprosentin kokonaismassasta (" + kg + ") ja käyttövoimasta. USA:n EPA-arvoa ei hyväksytä ilman erillistä päästömittausta. Tarkka kokonaismassa näkyy auton tyyppikilvestä.");
  return { co2: mMid.v, co2lo: Math.min(mLo.v, mHi.v), co2hi: Math.max(mLo.v, mHi.v), wltp: false, p: r.p, pSrc: "kokonaismassan ja käyttövoiman taulukko (" + r.src + ")", pA, method: "massa",
    mass: { lo: g.lo, hi: g.hi, src: g.src, mult: mMid.mult, diesel }, src: "kokonaismassasta " + kg + ", " + (diesel ? "diesel" : "bensiini") + (mMid.mult ? ", teho/massa ≥ 0,15 → × 1,5" : "") + " (" + g.src + ")", warn };
}

// Lisävarusteet ja varustelutaso verotusarvossa vain, kun auto on enintään 24 kk vanha (Verohallinnon ohje, Patrik 9.12.2026).
export function optionsAllowed(reg, today = new Date()) {
  if (!reg) return false;
  const d = new Date(reg + "T00:00:00Z"), m = (today.getUTCFullYear() - d.getUTCFullYear()) * 12 + (today.getUTCMonth() - d.getUTCMonth()) - (today.getUTCDate() < d.getUTCDate() ? 1 : 0);
  return m <= 24;
}

// Takaisinmaksumenetelmä: ulkomaan hinta ilman maan ALV:ta x Suomen ALV / (1 - Suomen autoveroprosentti).
// Saksa: (med / 1,19) x 1,255 / (1 - p), Ruotsi: (med / 1,25) x 1,255 / (1 - p).
export function takaisinmaksu(med, vatC, p, vatFi = 0.255) {
  if (!(med > 0) || !(vatC >= 0) || !(p >= 0 && p < 100)) return null;
  return (med / (1 + vatC)) * (1 + vatFi) / (1 - p / 100);
}

// Ulkomaan vertailuhinnasta verotusarvo ja haarukka. eu = { med, lo, hi, n, vat, country, src }.
export function euValue(eu, p, vatFi) {
  if (!eu || !(eu.med > 0)) return null;
  const V = takaisinmaksu(eu.med, eu.vat, p, vatFi), Vlo = takaisinmaksu(eu.lo || eu.med, eu.vat, p, vatFi), Vhi = takaisinmaksu(eu.hi || eu.med, eu.vat, p, vatFi);
  // Hajonta: kvartiiliväli tai vähintään 0,12 (pieni otos, eri varustelut ja ajomäärät), enintään 0,3
  const s = Math.min(0.3, Math.max(0.12, Math.log(Vhi / Vlo) / 2.56, 0.25 / Math.sqrt(Math.max(1, eu.n || 1))));
  return { V, VLow: V * Math.exp(-1.28 * s), VHigh: V * Math.exp(1.28 * s), s };
}

export const COUNTRY_FI = { DE: "Saksa", SE: "Ruotsi", NL: "Alankomaat", BE: "Belgia", AT: "Itävalta", FR: "Ranska", DK: "Tanska", EE: "Viro", PL: "Puola", IT: "Italia", ES: "Espanja" };

// Harvinaisen mallin verotusarvo. best = päätöksiin perustuva arvio (tai null), EV = euValue() (tai null), VI/SI = tuontikustannuspohjainen arvio.
// - Ei päätöksiä: takaisinmaksumenetelmä (Saksa/Ruotsi/EU), muuten tuontikustannuspohjainen arvio (ennallaan).
// - Vähän päätöksiä: päätökset yhdistetään käänteisvarianssilla takaisinmaksuarvioon (tai tuontihinta-arvioon kuten ennen).
export function rareValue({ best, few, s1, EV, eu, VI, SI }) {
  const label = eu ? "Takaisinmaksumenetelmä: " + (COUNTRY_FI[eu.country] || eu.country) + " (" + eu.src + ", " + eu.n + " ilmoitusta, ALV " + Math.round(eu.vat * 100) + " %)" : null;
  const V2 = EV ? EV.V : VI, S2 = EV ? EV.s : SI;
  if (!best) return { V: V2, VLow: EV ? EV.VLow : VI * Math.exp(-1.28 * SI), VHigh: EV ? EV.VHigh : VI * Math.exp(1.28 * SI), s: S2, n: 0, method: EV ? "takaisinmaksu-" + eu.country : "tuontihinta", label: label || "Tuontikustannuspohjainen takaisinmaksumenetelmä (ei Verohallinnon päätöksiä eikä EU-verrokkeja)" };
  const w1 = 1 / (s1 * s1), w2 = 1 / (S2 * S2);
  const Vm = Math.exp((w1 * Math.log(best.V) + w2 * Math.log(V2)) / (w1 + w2)), sm = 1 / Math.sqrt(w1 + w2);
  return { V: Vm, VLow: Vm * Math.exp(-1.28 * sm), VHigh: Vm * Math.exp(1.28 * sm), s: sm, method: EV ? "paatokset+takaisinmaksu-" + eu.country : "paatokset+tuontihinta",
    label: (few ? "Vähän Verohallinnon päätöksiä (" + (best.n || 0) + ")" : "Verohallinnon päätökset") + " + " + (EV ? label : "tuontikustannuspohjainen arvio") };
}

// Tuontikustannuspohjainen arvio (vanha varamenetelmä, siirretty sanasta sanaan fetch-listings.mjs:stä):
// Vfb = (tuonti + rekisteröinti) x 1,10 / (1 - veroprosentti), VI = Vfb x e^-0,326 (kalibrointi 11/2026), SI = 0,284.
export function tuontiArvo({ S, carE, shipE, p }) {
  const dutyE = (carE + shipE) * S.tulli; // tulli aina ilman alkuperäetuutta (Patrik 7.12.2026), ks. scripts/price.mjs
  const landedE = (carE + shipE + dutyE + S.huolinta) * (1 + S.alv) + S.katsastusJaRekisterointi;
  const Vfb = landedE * 1.10 / (1 - Math.min(p, 50) / 100);
  return { Vfb, VI: Vfb * Math.exp(-0.326), SI: 0.284 };
}

// CARB-verosäästöhuomautus (Patrik 11.12.2026): vero.fi:n ohjeen mukaan EU-tyyppihyväksymättömän USA-auton veroprosentti määräytyy oletuksena
// kokonaismassasta ja käyttövoimasta, mutta jos autolla on Kalifornian CARB-päästöhyväksyntä (50-state, yleinen), katsastaja voi määrittää sille
// EU-asetuksen mukaisen laskennallisen CO2-arvon ja merkitä sen rekisteriin. Tämä on PELKKÄ HUOMAUTUS ostajalle: oletusautovero ja loppuhinta
// pysyvät massakaavan mukaisina (katteen suojaus), eikä säästöä vähennetä mistään summasta.
// Varovainen arvio: EPA:n CO2-lukema (g/km) x carb.co2Marginaali (oletus 1,10), veroprosentti taulukosta 1 (NEDC, kuten massapolulla),
// säästö = verotusarvon ALARAJA (VLo) x (massaprosentti - CARB-prosentti). Palautetaan vain, jos säästö >= carb.minSaasto (oletus 500 €).
// Vain bensiini ja lataushybridi (B, HB, PB), vm. >= carb.minVuosi (2010), massapolku (EU-CO2 puuttuu), EPA-lukema löytyi.
export function carbEstimate({ M, reg, year, ptype, epaCo2, TC, VLo, cfg = {} }) {
  const C = { co2Marginaali: 1.1, minSaasto: 500, minVuosi: 2010, ...cfg };
  if (!TC || TC.method !== "massa" || !(TC.p > 0)) return null;
  if (!["B", "HB", "PB"].includes(ptype) || !(+year >= C.minVuosi) || !(epaCo2 > 0) || !(VLo > 0)) return null;
  const co2 = Math.round(epaCo2 * C.co2Marginaali), r = M.rate(reg, co2, false, false);
  if (!r || r.p == null || !(r.p < TC.p)) return null;
  const save = Math.round((VLo * (TC.p - r.p) / 100) / 10) * 10;
  if (save < C.minSaasto) return null;
  return { co2, co2epa: Math.round(epaCo2), p: r.p, pMass: TC.p, save };
}
