// RoRo-tunnistus (Patrik 15.12.2026): ylisuuret autot, jotka eivät mahdu standardikonttiin, kuljetetaan RoRo-laivalla.
// Puhdas funktio: ei verkkoa, ei tiedostoja, ei import-lauseita. Rajat ja hinnat tulevat parametreina (config/settings.json → kuljetus).
//
// Tunnistus (kaikki sääntöpohjaisia, EI arvausta muille autoille; ei osumaa = tavallinen kontti):
//   Vaihtoehtoiset mittalähteet (järjestys): 1) mx / vPIC, 2) valmistajan taulukko, 3) korityypin oletus (myös tuntemattomille malleille GVWR > 3 500 kg / alustakori).
//   1) mitat: MarketCheckin mitat (mx.len/wid/hgt) tai NHTSA vPIC (OverallLengthIN ym.) / valmistajan taulukko config/roro-mitat.json (tilavuus = pituus x leveys x korkeus); mitattu: MarketCheckin mitat (mx.len / mx.wid / mx.hgt, tuumaa) ylittävät konttiMax-rajan (nykyisessä datassa mittoja ei juuri ole).
//   2) paripyörät: ilmoituksessa dually / DRW; 3500-sarjan avolava (F-350, RAM 3500, Silverado/Sierra 3500) ilman SRW-mainintaa (paripyörät oletettu).
//   3) raskas alusta: F-450/550/600/650, RAM 4500/5500, Silverado/Sierra 4500/5500.
//   4) korotussarja: lift kit / lifted / "6 inch lift" / leveling kit ilmoituksessa (wheelchair/liftgate/front lift -tyyppiset eivät).
//   5) pituus: avolava, jonka akseliväli (NHTSA/ilmoitus) + keulan ja perän ylitys (2,1 m kevyt, 2,2 m raskas) ylittää konttiMax.pituusM.
//   6) high roof -pakettiauto (Sprinter, Transit, ProMaster, Express, Savana) kun ilmoitus mainitsee high roof.
const IN = 0.0254;
const r1 = (n) => Math.round(n * 10) / 10;
const LIFT_RE = /\b(?:lift(?:ed)?\s+kit|lifted|\d(?:\.\d)?\s?(?:"|in(?:ch(?:es)?)?\b)\s*(?:suspension\s+)?lift|suspension\s+lift|body\s+lift|leveling\s+kit|level(?:ing)?\s+kit)\b/i;
const LIFT_NOT = /\b(?:wheelchair|handicap|kneeling|front\s+lift|nose\s+lift|lift\s*-?gate|lift\s+only|power\s+lift|hoist|dump|lift\s+assist|liftback)\b/gi;

export function roroTarkista({ make, model, trim, year, text, mx, VF, K, TBL, vp, bc }) {
  const k = K || { pituusM: 6.1, leveysM: 2.25, korkeusM: 2.2 };
  const mk = String(make || "").toUpperCase(), md = String(model || "").toUpperCase();
  const all = [mk, md, String(trim || ""), String(text || "")].join(" ");
  const U = all.toUpperCase();
  const mm = mx || {}, vf = VF || {};
  const syyt = [];
  let src = null, drw = false, heavy = false, lift = false, van = false;
  // 1) mitatut mitat
  const L0 = +mm.len * IN, W0 = +mm.wid * IN, H0 = +mm.hgt * IN;
  const vq = vp || {}, VL = +vq.len * IN, VW = +vq.wid * IN, VH = +vq.hgt * IN;
  let measSrc = "mitattu";
  let meas = L0 > 0 && W0 > 0 && H0 > 0 ? { l: L0, w: W0, h: H0 } : null;
  if (!meas && VL > 0 && VW > 0 && VH > 0) { meas = { l: VL, w: VW, h: VH }; measSrc = "vPIC"; }
  if (meas) {
    if (meas.l > k.pituusM) syyt.push("pituus " + r1(meas.l) + " m yli " + k.pituusM + " m");
    if (meas.w > k.leveysM) syyt.push("leveys " + r1(meas.w) + " m yli " + k.leveysM + " m");
    if (meas.h > k.korkeusM) syyt.push("korkeus " + r1(meas.h) + " m yli " + k.korkeusM + " m");
    if (syyt.length) src = measSrc;
  }
  // 2) paripyörät
  const isPickup = !!vf.pickup || /\b(?:F-?[2-6]50|F-?[3-6]50|SILVERADO|SIERRA|RAM|SUPER DUTY|PICKUP)\b/.test(U);
  const m3500 = /\b(?:F-?350|3500)\b/.test(md + " " + String(trim || "").toUpperCase()) && /(FORD|RAM|DODGE|CHEVROLET|GMC)/.test(mk);
  const dText = /\b(?:DUALLY|DRW|DUAL REAR WHEELS?|DUALLIE|DUAL WHEEL)\b/.test(U);
  const srw = /\b(?:SRW|SINGLE REAR WHEELS?)\b/.test(U);
  if (dText) { drw = true; syyt.push("paripyörät (dually)"); }
  else if (m3500 && isPickup && !srw && !/\bVAN\b|CUTAWAY/.test(U)) { drw = true; syyt.push("3500-sarja, paripyörät oletettu (SRW ei mainittu)"); }
  // 3) raskas alusta
  if (/\b(?:F-?(?:450|550|600|650|750)|(?:RAM|DODGE|CHEVROLET|GMC|SILVERADO|SIERRA)\s*(?:4500|5500|6500))\b/.test(U) || /\b(?:RAM\s+)?(?:4500|5500)\b/.test(md)) { heavy = true; syyt.push("raskas alusta (yli 4,5 t), leveä paripyöräakseli"); }
  // 4) korotussarja
  const clean = all.replace(LIFT_NOT, " ");
  if (LIFT_RE.test(clean)) { lift = true; syyt.push("korotussarja"); }
  // 5) pituus avolavalla
  const hd = !!(vf.gvwr_kg_lo > 3500) || /\b(?:F-?[2-6]50|2500|3500|4500|5500|SUPER DUTY)\b/.test(U);
  const wb = vf.wheelbase_mm > 0 ? vf.wheelbase_mm / 1000 : null;
  let lenEst = null;
  if (isPickup && wb) {
    lenEst = wb + (hd ? 2.2 : 2.1);
    if (lenEst > k.pituusM) syyt.push("pituus noin " + r1(lenEst) + " m yli " + k.pituusM + " m (akseliväli " + r1(wb) + " m + ylitykset)");
  } else if (isPickup && hd && vf.bed_length_mm >= 2300 && vf.cab && vf.cab !== "reg") {
    // ei akseliväliä: raskas jatko-/täysohjaamo + 8 jalan lava (>= 2,3 m) on tyypillisesti 6,3-6,4 m pitkä
    lenEst = 6.35;
    syyt.push("pituus noin 6,3 m yli " + k.pituusM + " m (täysi ohjaamo + pitkä lava)");
  }
  // 6) korkea pakettiauto
  if (/\b(?:SPRINTER|TRANSIT|PROMASTER|EXPRESS|SAVANA|NV\d{3,4})\b/.test(U) && /\bHIGH[\s-]?ROOF\b/.test(U)) { van = true; syyt.push("korkea katto (high roof) yli " + k.korkeusM + " m"); }
  // 3. porras: yleispätevä varasääntö tuntemattomille / uusille malleille (Patrik 15.12.2026): jos malli ei ole valmistajan taulukossa, RoRo-tarve
  // tunnistetaan vPIC:n painoluokasta (GVWR > 3 500 kg eli Class 2B ja ylöspäin) tai korityypistä (Incomplete / Chassis Cab / Cutaway / Bus / Truck),
  // ja mitat otetaan korityypin turvallisista oletuksista (katteen suojaus: pikemmin liian iso kuin liian pieni).
  const inTbl = TBL ? !!roroMitat(TBL, { make: mk, model: md, trim, U, VF: vf, drw, van }) : false;
  const bodyC = String(bc || "").toUpperCase();
  const incompl = /INCOMPLETE|CHASSIS|CUTAWAY|BUS\b|TRUCK-TRACTOR|STRAIGHT TRUCK|MOTORHOME|STEP VAN|WALK-IN/.test(bodyC);
  const wvan = /\bVAN\b|MINIVAN/.test(bodyC) && !/MINIVAN/.test(bodyC);
  let gen = null;
  if (!inTbl && !syyt.length && !meas) {
    if (incompl) { gen = "chassis"; syyt.push("tuntematon malli, korityyppi " + (bc || "alusta") + " (varasääntö)"); }
    else if (vf.gvwr_kg_lo > 3500 && (isPickup || wvan || /\bTRUCK\b|\bBUS\b/.test(bodyC))) { gen = isPickup ? "hdpickup" : wvan ? "van" : "hdmuu"; // henkilöauto- ja SUV-korit eivät laukaise (mahtuvat konttiin, paitsi pituus/korotus)
      syyt.push("tuntematon malli, kokonaismassa yli 3 500 kg (vPIC-painoluokka " + vf.gvwr_kg_lo + "-" + (vf.gvwr_kg_hi || "?") + " kg, varasääntö)"); }
  }
  if (!syyt.length) return null;
  // Mitat tilavuuteen (Patrik 15.12.2026): 1) mitattu (MarketCheck) 2) NHTSA vPIC 3) valmistajan mitat (config/roro-mitat.json) 4) luokan arvio (merkitään arvioksi)
  let l, w, h, dimSrc = "korityypin oletus", rivi = null;
  if (meas) { l = meas.l; w = meas.w; h = meas.h; dimSrc = measSrc; }
  else {
    const T = TBL ? roroMitat(TBL, { make: mk, model: md, trim, U, VF: vf, drw, van }) : null;
    if (T) { l = T.pituusM; w = T.leveysM; h = T.korkeusM; dimSrc = "valmistaja"; rivi = T.id; }
    else if (gen === "chassis") { l = lenEst || 7; w = 2.45; h = 2.3; dimSrc = "korityypin oletus"; }
    else if (gen === "hdpickup") { l = lenEst || 6.5; w = 2.45; h = 2.1; dimSrc = "korityypin oletus"; }
    else if (gen === "van") { l = lenEst || 6.5; w = 2.1; h = 2.8; dimSrc = "korityypin oletus"; }
    else if (gen === "hdmuu") { l = lenEst || 6; w = 2.2; h = 2.2; dimSrc = "korityypin oletus"; }
    else if (van) { l = 6; w = 2; h = 2.8; dimSrc = "korityypin oletus"; }
    else if (heavy) { l = lenEst || 7; w = 2.45; h = 2.1; dimSrc = "korityypin oletus"; }
    else if (isPickup) { l = lenEst || (hd ? 6.4 : 5.9); w = drw ? 2.45 : 2.05; h = hd ? 2 : 1.95; dimSrc = "korityypin oletus"; }
    else { l = 5; w = 2.05; h = 1.95; dimSrc = "korityypin oletus"; }
    // osittaiset vPIC-mitat korvaavat taulukon / arvion vastaavat
    if (VL > 0) l = VL; if (VW > 0) w = VW; if (VH > 0) h = VH;
    if (lift) h += 0.15;
    if (T && (VL > 0 || VW > 0 || VH > 0)) dimSrc = "valmistaja+vPIC";
  }
  const cbm = r1(l * w * h);
  src = src || "mallikohtainen";
  return { syyt, luokitus: src, dims: { l: r1(l), w: r1(w), h: r1(h) }, dimSrc, cbm, ...(rivi ? { rivi } : {}) };
}

// Valmistajan mitat (config/roro-mitat.json). Perhe (malli) + ohjaamo + lava + paripyörät; jos ohjaamo tai lava ei selviä, valitaan suurin
// tilavuus (varovainen suunta, katteen suojaus). Palauttaa taulukon rivin tai null (malli ei taulukossa).
export function roroMitat(TBL, { make, model, trim, U, VF, drw, van }) {
  const rows = (TBL && TBL.rivit) || [];
  const mk = String(make || "").toUpperCase(), md = String(model || "").toUpperCase(), tr = String(trim || "").toUpperCase();
  const txt = U || (mk + " " + md + " " + tr);
  const cand = rows.filter((x) => x.merkit.some((m) => mk.indexOf(m) === 0 || m === mk) && x.mallit.some((m) => {
    const q = String(m).toUpperCase().replace(/[-\s]/g, "");
    return (md + " " + tr).toUpperCase().replace(/[-\s]/g, "").indexOf(q) >= 0;
  }));
  if (!cand.length) return null;
  const vf = VF || {};
  const wantVan = cand.every((x) => x.ohjaamo === "van");
  let c = cand;
  if (!wantVan) {
    // F-450 on aina paripyörillä; muuten drw-lippu (dually / 3500-oletus) valitsee SRW/DRW-rivit
    const dr = c.some((x) => x.drw) && !c.some((x) => !x.drw) ? true : !!drw;
    c = c.filter((x) => x.drw === dr);
    if (!c.length) c = cand;
    let cab = /\bMEGA\b/.test(txt) ? "mega" : vf.cab || (/\b(CREW|SUPERCREW|QUAD|CREWMAX)\b/.test(txt) ? "crew" : /\b(SUPERCAB|SUPER CAB|EXTENDED|KING CAB|CLUB CAB|ACCESS|DOUBLE CAB)\b/.test(txt) ? "ext" : /\b(REGULAR|SINGLE CAB|WORK TRUCK)\b/.test(txt) ? "reg" : null);
    if (cab === "mega" && !c.some((x) => x.ohjaamo === "mega")) cab = "crew"; // Mega Cab vain RAM-taulukossa
    if (cab && c.some((x) => x.ohjaamo === cab)) c = c.filter((x) => x.ohjaamo === cab);
    const bedMm = vf.bed_length_mm || 0;
    const bed = bedMm >= 2300 || /\b(8\s?(?:FT|'|FOOT)|LONG BED|LONGBED|LONG BOX)\b/.test(txt) ? "long" : bedMm > 0 || /\b(SHORT BED|SHORT BOX|6\.?\d*\s?(?:FT|'|FOOT))\b/.test(txt) ? "short" : null;
    if (bed && c.some((x) => x.lava === bed)) c = c.filter((x) => x.lava === bed);
    // Alustamallit (RAM 4500 Chassis Cab, 16.12.2026): ohjaamo-akseliväli (CA) 60" = short, 84" = long, 108"-120" = xl
    const ca = txt.match(/\b(60|84|108|120)\s*(?:"|''|IN(?:CH)?\.?)?\s*(?:CA|CAB[\s-]*TO[\s-]*AXLE)\b/);
    const caLava = ca ? (ca[1] === "60" ? "short" : ca[1] === "84" ? "long" : "xl") : null;
    if (!bed && caLava && c.some((x) => x.lava === caLava)) c = c.filter((x) => x.lava === caLava);
  } else {
    const long = /\b(170|159|EXT(?:ENDED)?|LONG)\b/.test(txt);
    if (/\bEXT(?:ENDED)?\b/.test(txt) && c.some((x) => x.lava === "xl")) c = c.filter((x) => x.lava === "xl"); // 170" EXT / 159" EXT
    else if (long && c.some((x) => x.lava === "long")) c = c.filter((x) => x.lava === "long");
  }
  return c.reduce((a, b) => (b.cbm > a.cbm ? b : a));
}

// RoRo-rahti (Patrik 15.12.2026): perusrahti = tilavuus (m3) x usdPerCbm x bafKerroin (polttoainelisä, oletus 1); rahti = max(minUsd, perusrahti) + satamaLisamaksuUsd.
// USD -> EUR (usdPerEur = USD / EUR, esim. 1,16). Palauttaa myös erittelyn.
export function roroRahti(R, cbm, usdPerEur) {
  const baf = +R.bafKerroin > 0 ? +R.bafKerroin : 1, perus = (+cbm || 0) * (+R.usdPerCbm || 0) * baf;
  const usd = Math.max(+R.minUsd || 0, perus) + (+R.satamaLisamaksuUsd || 0);
  return { usd: Math.round(usd), eur: usd / (usdPerEur > 0 ? usdPerEur : 1), perusUsd: Math.round(perus), baf };
}
