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
// 11.12.2026 (Patrik): ketjua tarkennettu ennen korityypin yleistä oletusta:
//   a) vPIC-alimalli (sub = Series / Trim, esim. "F-150 SuperCrew", "1500 Classic") haetaan taulukosta ennen yleistä mallinimeä,
//   b) vetotapa (drive: 4WD/AWD → vaihteluvälin yläpuolisko, 2WD/FWD/RWD → alapuolisko) ja pickupin akseliväli (≥ 3 700 mm yläpuolisko,
//      ≤ 3 400 mm alapuolisko) kaventavat taulukon väliä, jos ne eivät ole ristiriidassa (arvio, ei valmistajan tieto),
//   c) EPA:n testipaino (etw = { lo, hi } paunaa, data/epa_etw.json, Equivalent Test Weight = ajopaino + 300 lb) tai vPIC:n omamassa
//      (CurbWeightLB) + korimallikohtainen kantavuuslisä (table.kantavuusLisa) → kaventaa taulukon väliä, jos osuu siihen; ilman
//      taulukkoriviä käytetään sellaisenaan ennen korityypin oletusta.
export function gvwrFor({ VF, make, model, models, year, body, table, allowDefault = true, cs = null, tol = 100, sub = null, drive = null, etw = null, epaKl = null }) {
  const csOk = cs && cs.lo > 0 && cs.hi >= cs.lo;
  if (VF && VF.gvwr_kg_lo > 0 && VF.gvwr_kg_hi > 0) {
    const hi = Math.min(VF.gvwr_kg_hi, VF.gvwr_kg_lo + 1500);
    const cl = (x) => Math.min(hi, Math.max(VF.gvwr_kg_lo, x));
    if (csOk && cs.lo >= VF.gvwr_kg_lo - tol && cs.hi <= hi + tol) return { lo: cl(cs.lo), hi: cl(cs.hi), src: cs.src + ", NHTSA-luokan " + VF.gvwr_kg_lo + "–" + hi + " kg sisällä", cs: true };
    return { lo: VF.gvwr_kg_lo, hi, src: "NHTSA vPIC (GVWR-luokka)" + (csOk ? "; CarSpecsAPI:n " + cs.lo + "–" + cs.hi + " kg ei osu luokkaan, ei käytetty" : "") };
  }
  if (csOk) return { lo: cs.lo, hi: cs.hi, src: cs.src, cs: true };
  const T = (table && table.mallit) || {}, mk = up(make), y = +year || 0;
  const bk = (VF && VF.pickup) || /pickup/i.test(String(body || "")) ? "pickup" : /van|cargo/i.test(String(body || "")) ? "pakettiauto" : /sport utility|suv|multipurpose|mpv/i.test(String(body || "")) ? "maasturi" : "henkiloauto";
  const LS = ((table && table.kantavuusLisa) || {})[bk];
  // Ajopainosta arvioitu kokonaismassa: vPIC omamassa (vain NHTSA:n mittaama) tai EPA:n testipaino − 136 kg (300 lb), + kantavuuslisä
  let est = null;
  if (LS && VF && VF.curb_src === "NHTSA" && VF.curb_weight_kg > 600) est = { lo: VF.curb_weight_kg + LS[0], hi: VF.curb_weight_kg + LS[1], src: "NHTSA vPIC omamassa " + VF.curb_weight_kg + " kg + kantavuuslisä (" + bk + ", arvio)" };
  else if (LS && etw && etw.lo > 1000) { const c0 = Math.round(etw.lo * 0.4536) - 136, c1 = Math.round((etw.hi || etw.lo) * 0.4536) - 136; est = { lo: c0 + LS[0], hi: c1 + LS[1], src: "EPA testipaino " + etw.lo + (etw.hi > etw.lo ? "–" + etw.hi : "") + " lb (ajopaino " + c0 + (c1 > c0 ? "–" + c1 : "") + " kg) + kantavuuslisä (" + bk + ", arvio)" }; }
  const dr = String(drive || "").toUpperCase(), wb = VF && VF.wheelbase_mm;
  const half = (lo, hi) => {
    const up4 = /4WD|4X4|AWD|ALL.WHEEL|FOUR/.test(dr), dn2 = /2WD|4X2|FWD|RWD|FRONT|REAR/.test(dr) && !up4;
    const wUp = bk === "pickup" && wb >= 3700, wDn = bk === "pickup" && wb > 0 && wb <= 3400;
    const u = up4 || wUp, d = dn2 || wDn;
    if (hi - lo < 100 || (u && d) || (!u && !d)) return null;
    const m = Math.round((lo + hi) / 2);
    return u ? { lo: m, hi, why: up4 ? "neliveto" : "pitkä akseliväli" } : { lo, hi: m, why: dn2 ? "kaksivetoinen" : "lyhyt akseliväli" };
  };
  for (const md of [...(sub || []), ...(models || []), model].filter(Boolean).map(up)) {
    let hit = null;
    for (const [k, v] of Object.entries(T)) {
      const [m1, m2, yr] = k.split("|");
      if (m1 !== mk || !(md === m2 || md.indexOf(m2 + " ") === 0 || md.replace(/[\s-]/g, "") === m2.replace(/[\s-]/g, ""))) continue;
      if (yr) { const [a, b] = yr.split("-").map((x) => (x ? +x : null)); if ((a && y < a) || (b && y > b)) continue; hit = v; break; }
      if (!hit) hit = v;
    }
    if (hit) {
      let lo = hit[0], hi = hit[1], src = "tyypillinen kokonaismassa (config/kokonaismassa.json" + ((sub || []).map(up).includes(md) ? ", vPIC-alimalli " + md : "") + ")";
      const h = half(lo, hi); if (h) { lo = h.lo; hi = h.hi; src += ", " + h.why + " → välin " + (h.lo === hit[0] ? "alapuolisko" : "yläpuolisko") + " (arvio)"; }
      if (est && est.hi >= lo && est.lo <= hi) { const a = Math.max(lo, est.lo), b = Math.min(hi, est.hi); if (b > a) { lo = a; hi = b; src += "; kavennettu: " + est.src; } }
      return { lo, hi, src };
    }
  }
  if (est) return { lo: est.lo, hi: est.hi, src: est.src };
  const D = (table && table.oletus) || {}, b = String(body || "");
  if (!allowDefault && !(VF && VF.pickup) && !/sedan|coupe|convertible|hatchback|wagon|sport utility|crossover|minivan|pickup/i.test(b)) return null;
  const k = (VF && VF.pickup) || /pickup/i.test(b) ? "pickup" : /van|cargo/i.test(b) ? "pakettiauto" : /sport utility|suv|multipurpose|mpv/i.test(b) ? "maasturi" : "henkiloauto";
  const d = D[k] || [1900, 2300];
  // Uuden mallin tiedonhakija (Patrik 15.12.2026): EPA:n kokoluokka (fueleconomy.gov, haettu yöajossa) kaventaa vain korityypin oletusta
  // (pickup / maasturi). Leikkaus oletuksen kanssa, jos leikkausta ei ole, luokan haarukka. Lähde näkyy src-tekstissä (EPA-kokoluokka).
  if (epaKl && epaKl.hi > epaKl.lo && (k === "pickup" || k === "maasturi")) {
    const lo = Math.max(d[0], epaKl.lo), hi = Math.min(d[1], epaKl.hi), cut = hi > lo;
    return { lo: cut ? lo : epaKl.lo, hi: cut ? hi : epaKl.hi, src: "EPA-kokoluokka " + epaKl.vclass + " (" + epaKl.luokka + ", fueleconomy.gov), " + (cut ? "leikattu korityypin oletuksesta" : "korityypin oletus ei osunut luokkaan") + " (arvio)" };
  }
  return { lo: d[0], hi: d[1], src: "korityypin oletusmassa (" + k + ")" };
}

// CO2 ja veroprosentti. X = loadEngine(), M = X.M(). ptype: B, D, HB, HD, PB, PD. origin = lähtömaa (US, CA, DE, SE ...).
// Palauttaa { co2, co2lo, co2hi, wltp, p, pA: [min, max], method: "eu" | "massa", src, mass?, warn: [] } tai null (ei prosenttia).
export function taxCo2({ X, M, make, models, kw, reg, ptype, cc, VF, year, body, origin, table, allowDefault = true, cs = null, csTol = 100, sub = null, drive = null, etw = null, epaKl = null }) {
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
  const g = gvwrFor({ VF, make, models, year, body, table, allowDefault, cs, tol: csTol, sub, drive, etw, epaKl });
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

// EPA:n testipaino (Equivalent Test Weight, paunaa) mallille ja vuosimallille: data/epa_etw.json (tools/fetch-epa-etw.py, EPA Test Car List).
// Rakenne { d: { MERKKI: { MALLI: [[vuosi, minLb, maxLb, n], ...] } } }. Malli osuu, jos EPA:n mallinimi alkaa ilmoituksen mallilla
// (välilyönnit ja väliviivat pois, esim. F-150 → F150 PICKUP 4WD). Sama vuosi, muuten ±1 v. Palauttaa { lo, hi, n } tai null.
export function etwLookup(E, make, models, year) {
  const D = E && E.d && E.d[up(make)]; if (!D) return null;
  const z = (x) => up(x).replace(/[^A-Z0-9]/g, ""), y = +year || 0;
  for (const dy of [0, -1, 1]) {
    let lo = Infinity, hi = 0, n = 0;
    for (const md of (models || []).filter(Boolean)) {
      const k = z(md); if (k.length < 2) continue;
      for (const [em, rows] of Object.entries(D)) {
        if (z(em).indexOf(k) !== 0) continue;
        for (const r of rows) if (r[0] === y + dy) { lo = Math.min(lo, r[1]); hi = Math.max(hi, r[2]); n += r[3] || 1; }
      }
      if (n) return { lo, hi, n };
    }
  }
  return null;
}

// Kilometrikorjaus (Patrik 13.12.2026): auton mittarilukema vs. saman ikäisen auton tyypillinen ajo (cfg.kmVuosi, oletus 18 000 km/v).
// Verohallinnon päätösten regressio (calc-vero.js estimate: log V = ... + g4 x km / 10 000) sisältää jo km-vaikutuksen, mutta se ekstrapoloi
// lineaarisesti ääripäihin (esim. 20 000 km 8 v vanhalla tai 300 000 km). Suojarajat leikkaavat vain ääripäät:
//   1) km arvioidaan vähintään matalaOsuus x tyypillinen (0,4) ja enintään korkeaKm (200 000) → ääriarvojen ekstrapolointi pois,
//   2) kokonaisvaikutus tyypilliseen km-määrään verrattuna rajataan välille -maxMinus ... +maxPlus (0,30 / 0,15).
// estAt(km) = verotusarvon estimaatti (€) annetulla kilometrimäärällä, muuten samoilla tiedoilla (tai null). Palauttaa erittelyn tai null:
// { km, typ, kmEff, effPct (lopullinen vaikutus tyypilliseen, %), factor (kerroin V:lle, 1 = ei leikkausta), cut, why }.
// Normaalitapauksessa factor = 1 eikä verotusarvo muutu; erittely näytetään silti läpinäkyvästi.
export function kmKorjaus({ estAt, km, age, cfg = {} }) {
  const C = { kaytossa: true, kmVuosi: 18000, matalaOsuus: 0.4, korkeaKm: 200000, maxPlus: 0.15, maxMinus: 0.3, ...cfg };
  if (typeof estAt !== "function" || !(+km >= 0) || !(+age >= 0)) return null;
  const typ = Math.round(C.kmVuosi * Math.max(+age, 0.25));
  const low = typ * C.matalaOsuus;
  const kmEff = !C.kaytossa ? +km : +km < low ? Math.round(low) : +km > C.korkeaKm ? C.korkeaKm : +km;
  const V0 = estAt(+km), Ve = kmEff === +km ? V0 : estAt(kmEff), Vt = estAt(typ);
  if (!(V0 > 0) || !(Ve > 0) || !(Vt > 0)) return null;
  let f = Ve / V0, why = [];
  if (kmEff !== +km) why.push(+km < kmEff ? "erittäin vähän ajettu: km-hyvitys rajattu tasoon " + Math.round(kmEff).toLocaleString("fi-FI") + " km" : "erittäin paljon ajettu: km-vähennys ei jatku yli " + Math.round(kmEff).toLocaleString("fi-FI") + " km");
  let r = Ve / Vt;
  if (C.kaytossa) {
    const cl = Math.min(1 + C.maxPlus, Math.max(1 - C.maxMinus, r));
    if (cl !== r) { f *= cl / r; r = cl; why.push(cl > Ve / Vt ? "km-vähennys rajattu " + Math.round(C.maxMinus * 100) + " %:iin" : "km-hyvitys rajattu " + Math.round(C.maxPlus * 100) + " %:iin"); }
  } else f = 1;
  const effPct = +((V0 * f / Vt - 1) * 100).toFixed(1);
  return { km: Math.round(+km), typ, kmEff: Math.round(kmEff), effPct, factor: +f.toFixed(4), cut: Math.abs(f - 1) > 0.002, why: why.join("; ") };
}
