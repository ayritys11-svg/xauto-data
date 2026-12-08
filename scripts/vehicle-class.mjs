// Pickupien rekisteröintiluokat Suomessa (M1 henkilöauto, N1 pakettiauto alennetulla verolla, N2 kuorma-auto)
// sekä tullinimike (CN 8703 / 8704). Puhdas moduuli: käytössä fetch-listings.mjs:ssä ja engine.mjs:n kautta.
//
// Lähteet (tarkistettu 4.–5.12.2026):
// - Autovero, pakettiauton vähennys: verotaulukko 2 A (laki 777/2020), vero.fi. Vähennys prosenttiyksikköinä kokonaismassan mukaan.
// - Pakettiauton alennetun veron ehdot (autoverolaki): istuimet vain kuljettajan rivissä (kuljettaja + enintään 2), tavaran kuljetukseen.
//   Avolavan 1 850 mm:n vähimmäispituus EI ole vahvistettu lähteistä -> merkitään epävarmaksi.
// - N2 / kuorma-auto (kokonaismassa yli 3 500 kg): ei autoveroa.
// - NHTSA:n GVWR on painoluokka (väli), ei tarkka massa. N2 vain jos luokan alaraja on yli 3 500 kg.
// - Tulli: 8703 henkilöauto 10 %; 8704 käytetty tavara-auto > 2 800 cm3 22 %, muuten 10 %. USA-valmisteinen voi saada 0 % (EU 2026/1455)
//   alkuperätodistuksella, mutta hinta lasketaan ilman sitä (scripts/price.mjs, N2 aina 22 %).
//   Usean penkkirivin auto siirtyy nimikkeeseen 8704, jos tavaratilan pituus on yli 50 % akselivälistä (HS-selitys 8703, UK tariff notice 21).
//   Soveltuvuus avolava-autoihin on tulkinta -> merkitään epävarmaksi, jos lavan tai akselivälin pituus puuttuu.

export const LABELS = {
  M1: "Henkilöauto (M1)",
  N1_REDUCED: "Pakettiauto (N1, 2–3 hlö)",
  N2: "Kuorma-auto (N2)"
};
// Suodattimen nimet ilman pilkkuja (suodatin erottelee valinnat pilkulla)
export const FILTER_LABELS = {
  M1: "Henkilöauto (M1)",
  N1_REDUCED: "Pakettiauto (N1 alennettu vero)",
  N2: "Kuorma-auto (N2 autovero 0 €)"
};

// Verotaulukko 2 A: [kokonaismassan yläraja kg, vähennys prosenttiyksikköä]
export const T2A = [[2550, 14.3], [2600, 16.0], [2650, 17.3], [2700, 18.3], [2750, 19.2], [2800, 19.9], [2850, 20.6], [2900, 21.2], [2950, 21.7], [3000, 22.3],
  [3050, 22.8], [3100, 23.2], [3150, 23.6], [3200, 24.1], [3250, 24.4], [3300, 24.8], [3350, 25.2], [3400, 25.5], [3450, 25.9], [3500, 26.2]];
export function n1Deduction(kg) {
  if (!(kg > 2500)) return 0;
  for (const [hi, pp] of T2A) if (kg <= hi) return pp;
  return 26.2;
}

const LB = 0.45359237, IN = 25.4;
// Omamassan varaluku, jos NHTSA ei kerro (kg, tyypillinen neliovinen versio). Epävarma.
const CURB_EST = [[/F-?150/i, 2150], [/F-?250|F-?350|SUPER DUTY/i, 2900], [/RAM.*1500|^1500$/i, 2350], [/RAM.*[23]500|^[23]500$/i, 3150],
  [/SILVERADO.*1500|SIERRA.*1500/i, 2250], [/SILVERADO.*[23]500|SIERRA.*[23]500/i, 2950], [/TUNDRA/i, 2550], [/TACOMA/i, 2000], [/RANGER/i, 2000],
  [/COLORADO|CANYON/i, 2000], [/GLADIATOR/i, 2150], [/MAVERICK/i, 1700], [/R1T/i, 3200], [/HUMMER/i, 4100], [/CYBERTRUCK/i, 3100], [/LIGHTNING/i, 2900]];

function gvwrRange(s) {
  const m = String(s || "").match(/\(([\d,]+)\s*-\s*([\d,]+)\s*kg\)/i);
  if (m) return [+m[1].replace(/,/g, ""), +m[2].replace(/,/g, "")];
  const o = String(s || "").match(/([\d,]+)\s*lb\s*or less/i);
  if (o) return [0, Math.round(+o[1].replace(/,/g, "") * LB)];
  const g = String(s || "").match(/(?:Class 8|more than|over)\s*([\d,]+)/i);
  if (g) return [Math.round(+g[1].replace(/,/g, "") * LB), 99999];
  return null;
}

// Lavan sisäpituus ilmoituksen tekstistä ("5.5' Box", "6'4\" bed", "8 ft", "Short Bed")
export function bedFromText(t) {
  t = String(t || "");
  let m = t.match(/(\d)\s*'\s*(\d{1,2})\s*(?:"|''|in)?\s*(?:box|bed)/i);
  if (m) return Math.round((+m[1] * 12 + +m[2]) * IN);
  m = t.match(/(\d{1,2})[.,](\d{1,2})\s*(?:'|ft\.?|foot|feet)?\s*(?:box|bed)/i) || t.match(/(\d{1,2})[.,](\d{1,2})\s*(?:'|ft\.?|foot|feet)/i);
  if (m && +m[1] >= 4 && +m[1] <= 9) return Math.round(parseFloat(m[1] + "." + m[2]) * 12 * IN);
  m = t.match(/\b([4-9])\s*(?:'|ft\.?|foot|feet)\s*(?:box|bed)?/i);
  if (m) return Math.round(+m[1] * 12 * IN);
  m = t.match(/(\d{2,3}(?:\.\d)?)\s*(?:"|in\.?|inch)\s*(?:box|bed)/i);
  if (m && +m[1] > 48 && +m[1] < 110) return Math.round(+m[1] * IN);
  if (/long\s*(?:bed|box)/i.test(t)) return 2440;
  if (/(?:standard|std)\s*(?:bed|box)/i.test(t)) return 1980;
  if (/short\s*(?:bed|box)/i.test(t)) return 1680;
  return null;
}
function wheelbaseFromText(t) {
  const m = String(t || "").match(/(\d{3}(?:\.\d)?)\s*(?:"|in\.?)?\s*(?:WB|wheelbase)/i);
  return m && +m[1] > 90 && +m[1] < 200 ? Math.round(+m[1] * IN) : null;
}
function cabOf(d, t) {
  const s = (d.CabType || "") + " " + t;
  if (/crew|supercrew|quad|double|crewmax/i.test(s)) return "crew";
  if (/super\s*cab|extended|ext\.?\s*cab|access|king|club/i.test(s)) return "ext";
  if (/regular|standard\s*cab|single\s*cab|reg\.?\s*cab/i.test(s)) return "reg";
  return null;
}

// Tekniset tiedot rekisteröintiluokan päättelyyn. d = NHTSA vPIC -rivi, v = ilmoitus {make, model, trim, title, ver, seats, body}
export function vehicleFacts(d, v) {
  d = d || {}; v = v || {};
  const text = [v.trim, v.ver, v.title].filter(Boolean).join(" ");
  const pickup = /pickup/i.test(d.BodyClass || "") || /pickup|avolava/i.test(v.body || "");
  const g = gvwrRange(d.GVWR);
  const unc = [];
  let curb = +d.CurbWeightLB > 0 ? Math.round(+d.CurbWeightLB * LB) : null, curbSrc = curb ? "NHTSA" : null;
  if (!curb && pickup) {
    const k = (v.make || "") + " " + (v.model || "");
    for (const [re, kg] of CURB_EST) if (re.test(k) || re.test(String(v.model || ""))) { curb = kg; curbSrc = "arvio"; break; }
  }
  if (curbSrc === "arvio") unc.push("Omamassa on mallikohtainen arvio.");
  let bed = +d.BedLengthIN > 20 ? Math.round(+d.BedLengthIN * IN) : null, bedSrc = bed ? "NHTSA" : null;
  if (!bed && pickup) { bed = bedFromText(text); if (bed) bedSrc = "ilmoitus"; }
  const wbIn = +d.WheelBaseShort || +d.WheelBaseLong || 0;
  let wb = wbIn > 50 ? Math.round(wbIn * IN) : null, wbSrc = wb ? "NHTSA" : null;
  if (!wb && pickup) { wb = wheelbaseFromText(text); if (wb) wbSrc = "ilmoitus"; }
  const cab = pickup ? cabOf(d, text) : null;
  let seats = +d.Seats || +v.seats || null;
  if (!seats && pickup) seats = cab === "reg" ? 3 : cab === "ext" ? 5 : 5;
  return {
    pickup, cab, seats,
    gvwr_kg_lo: g ? g[0] : null, gvwr_kg_hi: g ? g[1] : null,
    curb_weight_kg: curb, curb_src: curbSrc,
    bed_length_mm: bed, bed_src: bedSrc,
    wheelbase_mm: wb, wb_src: wbSrc,
    size: pickup ? (MIDSIZE.test(String(v.model || "")) ? "mid" : "full") : null,
    cc: +d.DisplacementL > 0 ? Math.round(+d.DisplacementL * 1000) : (v.cc || null),
    uncertain: unc
  };
}

// Sallitut rekisteröintiluokat. M1 aina. N2 vain tavaraosaiselle (pickup), jonka GVWR-luokan alaraja > 3 500 kg.
// N1_REDUCED: GVWR 2 501–3 500 kg, lava >= 1 850 mm (epävarma sääntö), kantavuus >= 680 kg ja riittää kuljettaja + 1.
export function getEligibleVehicleClasses(f) {
  const out = [{ id: "M1", label: LABELS.M1 }];
  const unc = [...(f.uncertain || [])];
  if (f.pickup && f.gvwr_kg_lo != null) {
    const lo = f.gvwr_kg_lo, hi = f.gvwr_kg_hi;
    if (lo > 3500) out.push({ id: "N2", label: LABELS.N2 });
    else if (hi > 3500 && lo > 3000) unc.push("Kokonaismassa voi olla yli 3 500 kg (NHTSA:n painoluokka " + lo + "–" + hi + " kg). N2-luokka tarkistetaan valmistajan kilvestä.");
    // N1: koko painoluokan on oltava 2 501–3 500 kg:n alueella, tai ainakin alarajan
    const inN1 = lo > 2500 && lo <= 3500;
    const bedOk = f.bed_length_mm != null && f.bed_length_mm >= 1850;
    const pay = f.curb_weight_kg ? lo - (f.curb_weight_kg + 75) : null; // M = omamassa + kuljettaja 75 kg
    const payOk = pay != null && lo - f.curb_weight_kg >= 680 && pay > 68;
    if (inN1 && bedOk && payOk) {
      out.push({ id: "N1_REDUCED", label: LABELS.N1_REDUCED });
      unc.push("Pakettiauton alennettu vero: lavan 1 850 mm:n vähimmäispituutta ei ole vahvistettu Verohallinnon lähteestä.");
      if (f.cab !== "reg") unc.push("Pakettiautoksi muutto vaatii takapenkkien poiston. Verohallinto ratkaisee alennuksen tapauskohtaisesti.");
      if (hi > 3500) unc.push("Painoluokka ulottuu yli 3 500 kg:n: tarkka kokonaismassa ratkaisee, onko auto N1 vai N2.");
    }
  }
  const def = out.some((c) => c.id === "N2") ? "N2" : "M1";
  return { classes: out, def, uncertain: [...new Set(unc)] };
}

// Tullinimike ja -prosentti (ilman USA-alkuperän 0 %:a, joka huomioidaan kutsujassa). N2 (GVWR > 3 500 kg) = aina 22 %, price.mjs.
// Pickupin lava (Patrik 8.12.2026): lavan sisäpituus > 50 % akselivälistä → tavara-auto 8704 (> 2,8 l 22 %), muuten henkilöauto 8703 (10 %).
// Lähteet järjestyksessä: 1) NHTSA vPIC BedLengthIN + WheelBaseShort/Long (mitattu), 2) lavan pituus vPIC:stä tai ilmoituksesta ja akseliväli
// arvioituna ohjaamotyypistä (akseliväli ≈ lava + ohjaamon osuus, CAB_OFF), 3) pelkkä ohjaamo: Regular Cab = aina pitkä lava,
// Extended Cab (SuperCab, Quad, Double, Access) tyypillisesti 6,5–8 ft → pitkä, Crew Cab ilman lavatietoa → lyhyt (10 %, epävarma).
// sure = true vain, kun ohjaamo ratkaisee yksiselitteisesti tai molemmat mitat ovat NHTSA:lta ja suhde on vähintään 0,02 päässä rajasta 0,5.
// Ohjaamon osuus akselivälistä tuumina (valmistajien mitat: F-150 SuperCrew 145"/5,5 ft ja 157"/6,5 ft, SuperCab 145"/6,5 ft, Regular 122"/6,5 ft,
// RAM 1500 Crew 144,5"/5'7" ja 153,5"/6'4", Quad 140,5"/6'4", Silverado Crew 147,4"/5'10" ja 157"/6'7", Double 147,4"/6'7", Tacoma Double 127,4"/5 ft ja 140,6"/6 ft).
export const CAB_OFF = { full: { reg: 44, ext: 66, crew: 78 }, mid: { reg: 44, ext: 62, crew: 67 } };
export const MIDSIZE = /TACOMA|COLORADO|CANYON|RANGER|GLADIATOR|RIDGELINE|FRONTIER|MAVERICK|SANTA CRUZ|S-?10|DAKOTA/i;
export function dutyFor(f, base) {
  if (!f.pickup) return { cn: "8703", rate: base, sure: true };
  const r8704 = f.cc > 2800 ? 0.22 : 0.10;
  const g = (goods, sure, why, ratio) => ({ cn: goods ? "8704" : "8703", rate: goods ? r8704 : base, sure, why, ...(ratio != null ? { ratio: +ratio.toFixed(2) } : {}) });
  if (f.cab === "reg") return g(true, true, "ohjaamo");
  if (f.bed_length_mm > 0 && f.wheelbase_mm > 0) {
    const ratio = f.bed_length_mm / f.wheelbase_mm, measured = f.bed_src === "NHTSA" && f.wb_src === "NHTSA";
    return g(ratio > 0.5, measured && Math.abs(ratio - 0.5) >= 0.02, measured ? "mitattu" : "mitat", ratio);
  }
  if (f.bed_length_mm > 0) {
    const off = CAB_OFF[f.size === "mid" ? "mid" : "full"][f.cab || "crew"], bedIn = f.bed_length_mm / 25.4, ratio = bedIn / (bedIn + off);
    return g(ratio > 0.5, false, "arvio", ratio);
  }
  if (f.cab === "ext") return g(true, false, "ohjaamo-arvio");
  return { cn: "8703", rate: base, sure: false };
}
