// Velo: auton tekniikka ja varusteet ilmaisista lähteistä.
//   1) NHTSA vPIC (data/vin_cache.json, haetaan yöajossa scripts/vin-decode.mjs): veto, kori, ohjaamo, istuinrivit, lava, kokonaismassa, sähköistys
//   2) Ilmoituksen otsikko, varustelu (trim) ja kuvaus / varustelista: avainsanat
// Maksullisia trim-rajapintoja ei käytetä.

const LB = 0.45359237;

// "Class 2E: 6,001 - 7,000 lb (2,722 - 3,175 kg)" -> [alaraja, yläraja] kg. Verossa ratkaisee rekisteröity kokonaismassa, joten tämä on vain luokka.
export function gvwrRange(s) {
  const t = String(s || "");
  const kg = t.match(/\(([\d,]+)\s*(?:-\s*([\d,]+))?\s*kg/i), n = (x) => +String(x).replace(/,/g, "");
  if (kg) return kg[2] ? [n(kg[1]), n(kg[2])] : /or less/i.test(t) ? [0, n(kg[1])] : [n(kg[1]), 99999];
  const lb = t.match(/([\d,]+)\s*lb/i);
  return lb ? [Math.round(n(lb[1]) * LB), Math.round(n(lb[1]) * LB)] : null;
}

// Varusteet, jotka nostavat hintaa Suomessa eniten. fi = suomenkielinen nimi, re = avainsanat (US-ilmoitus ja Nettiauton teksti)
export const FEATURES = [
  { k: "awd", fi: "Neliveto", re: /\b(awd|4wd|4x4|all[- ]wheel|four[- ]wheel|xdrive|quattro|4matic|neliveto)\b/i },
  { k: "phev", fi: "Lataushybridi", re: /\b(4xe|phev|plug[- ]?in|recharge|p400e|p440e|p510e|p550e|lataushybridi)\b/i },
  { k: "pano", fi: "Panoraamakatto", re: /\b(panoram\w*|panorama\w*|sunroof|moonroof|kattoluuk\w*|lasikatto)\b/i },
  { k: "leather", fi: "Nahkaverhoilu", re: /\b(leather|nahka\w*|nappa|semi-aniline)\b/i },
  { k: "tow", fi: "Vetokoukku", re: /\b(tow(ing)?\s*(package|pkg|hitch)|trailer\s*tow|vetokouk\w*|koukku)\b/i },
  { k: "air", fi: "Ilmajousitus", re: /\b(air\s*suspension|quadra-?lift|ilmajous\w*)\b/i },
  { k: "audio", fi: "Premium-äänentoisto", re: /\b(meridian|harman|bang\s*&?\s*olufsen|b&o|burmester|mcintosh|bose|bowers)\b/i },
  { k: "hud", fi: "Tuulilasinäyttö", re: /\b(head-?up|hud|tuulilasinäyttö)\b/i },
  { k: "adapt", fi: "Mukautuva vakionopeudensäädin", re: /\b(adaptive\s*cruise|acc|mukautuva)\b/i },
  { k: "perf", fi: "Suorituskykypaketti", re: /\b(performance|z51|track\s*pack|srt|hellcat|scat\s*pack|shelby|raptor|trx|svr|sv\b|svautobiography|zl1|z06|1le|mach\s*1|trackhawk)\b/i }
];

// Varustelutasot, joilla on mallin sisällä selvä hintaero (sama sana US-ilmoituksessa ja Nettiaudossa)
export const TRIM_WORDS = /\b(autobiography|svautobiography|sv|hse|se|dynamic|westminster|summit|overland|limited|trailhawk|laredo|altitude|srt|trackhawk|rubicon|sahara|sport|platinum|lariat|king\s*ranch|raptor|xlt|xl|tremor|premium|ecoboost|gt|mach\s*1|shelby|ss|zl1|1lt|2lt|3lt|z06|z51|r\/t|scat\s*pack|hellcat|sxt|pursuit|performance|long\s*range|dual\s*motor|single\s*motor|pilot|plus|base)\b/gi;

export function trimTokens(s) {
  return [...new Set((String(s || "").toLowerCase().match(TRIM_WORDS) || []).map((x) => x.replace(/\s+/g, " ")))];
}

// car: { title, trim, description?, options?: [] }, nh: vin_cache-rivi
export function extract(car, nh = {}) {
  const text = [car.title, car.trim, car.description, ...(car.options || [])].filter(Boolean).join(" ");
  const f = {};
  for (const F of FEATURES) if (F.re.test(text)) f[F.k] = true;
  const dt = String(nh.DriveType || "");
  if (/4WD|AWD|4x4|All-Wheel|Four/i.test(dt)) f.awd = true;
  const el = String(nh.ElectrificationLevel || "");
  if (/PHEV|Plug-in/i.test(el)) f.phev = true;
  const body = String(nh.BodyClass || "");
  const out = {
    features: Object.keys(f),
    featuresFi: FEATURES.filter((F) => f[F.k]).map((F) => F.fi),
    trimTokens: trimTokens([car.trim, car.title].join(" ")),
    drive: f.awd ? "4WD" : dt ? "2WD" : null,
    electrification: /BEV/i.test(el) ? "BEV" : f.phev ? "PHEV" : /HEV|Hybrid/i.test(el) ? "HEV" : null,
    body: /pickup/i.test(body) ? "Pickup" : /van|cargo/i.test(body) ? "Van" : body || null,
    cabType: nh.CabType || null,
    seatRows: nh.SeatRows ? +nh.SeatRows : /crew|double|quad|supercrew|supercab/i.test([nh.CabType, car.title, car.trim].join(" ")) ? 2 : /regular|single/i.test(nh.CabType || "") ? 1 : null,
    bedLengthM: nh.BedLengthIN ? +(+nh.BedLengthIN * 0.0254).toFixed(2) : null,
    gvwrRange: gvwrRange(nh.GVWR),
    kw: nh.EngineKW ? Math.round(+nh.EngineKW) : nh.EngineHP ? Math.round(+nh.EngineHP * 0.7457) : null,
    cc: nh.DisplacementL ? Math.round(+nh.DisplacementL * 1000) : null,
    usBuilt: /UNITED STATES/i.test(nh.PlantCountry || "")
  };
  return out;
}
