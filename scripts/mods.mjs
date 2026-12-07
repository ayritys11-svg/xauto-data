// USA-auton muutoskulut Suomeen tuotaessa (Patrik 5.12.2026), arvio per auto min–max euroina:
// 1) vaatimustenmukaisuus- ja vastaavuustodistus, 2) EU-valomuutokset (osat ja työ), 3) nopeudenrajoitin 89 km/h (vain N2).
// Lähtötiedot: NHTSA vPIC (GVWR), vuosimalli, merkki, malli, varustetaso ja ilmoitusteksti.

// "delete" vain päästölaitteiden poistona (dpf delete), "modified" ei hintalausekkeissa ("prices can be modified").
// "supercharged" ei tehtaan moottorina (Range Rover Supercharged, Audi 3.0 Supercharged V6, Hellcat, ZL1 ...).
const MOD_RE = /\b(tuned|supercharged|lift kit|lifted|straight pipe|(?:dpf|egr|def|cat|emissions?|muffler|resonator) delete|modified)\b/ig;
const FACTORY_SC = /\b(land rover|range rover|jaguar|audi|volvo|hellcat|demon|redeye|zl1|z06|zr1|ctsv|cts-v|ct5-v|blackwing|shelby|gt500|trackhawk|trx|raptor r|lightning)\b/i;
function modHit(text) {
  const t = String(text || "");
  for (const m of t.matchAll(MOD_RE)) {
    const w = m[1].toLowerCase(), before = t.slice(Math.max(0, m.index - 20), m.index).toLowerCase(), after = t.slice(m.index + m[0].length, m.index + m[0].length + 25).toLowerCase();
    if (w === "modified" && /\b(be|been|are|is)\s+$/.test(before) && /^\s*(and|or|without|at any|daily|weekly)/.test(after)) continue;
    if (w === "modified" && /prices?\b/.test(before + after)) continue;
    if (w === "supercharged" && (FACTORY_SC.test(t) || /^\s*(\d(\.\d)?\s*l\b|v6|v8|engine|motor)/.test(after) || /(\d\.\d\s*l|v6|v8)\s*$/.test(before))) continue;
    return w;
  }
  return null;
}
const PREMIUM_TRIM = /\b(platinum|king ranch|limited|raptor|high country|denali|zr2)\b/i;

export function modCosts({ year, make, model, trim, text, n2, M }) {
  M = M || {};
  const mk = String(make || "").toUpperCase(), md = String(model || "").toUpperCase(), tr = String(trim || "");
  const y = +year || 0;

  // 1) Vaatimustenmukaisuus- ja vastaavuustodistus
  let coc = n2 ? (M.cocN2 || [250, 450]) : y && y < 2001 ? (M.cocVanha || [100, 200]) : (M.coc || [180, 300]);
  coc = coc.slice();
  // Muutoksiin viittaavat sanat ilmoitustekstissä. Tehtaan varustetaso (esim. Range Rover "Supercharged") ei ole muutos.
  const hit = modHit(tr ? String(text || "").split(tr).join(" ") : text);
  if (hit) { const a = M.muutosLisa || [400, 1200]; coc = [coc[0] + a[0], coc[1] + a[1]]; }

  // 2) EU-valomuutokset
  const CHEAP = M.valotHalpa || [400, 900], DEAR = M.valotKallis || [1200, 2500], MID = M.valotKeski || [900, 1800];
  const isRam = mk === "RAM" || /^RAM\b/.test(md) || (mk === "DODGE" && /^RAM/.test(md));
  const ramN = /\b(1500|2500|3500)\b/.test(md);
  const isF = mk === "FORD" && /^F-?(150|250|350)\b/.test(md);
  const gmFamily = (mk === "CHEVROLET" && /^(SILVERADO( (1500|2500)(HD)?)?|TAHOE|SUBURBAN|CAMARO)\b/.test(md)) || (mk === "GMC" && /^(SIERRA( (1500|2500)(HD)?)?)\b/.test(md));
  const premium = (mk === "FORD" || mk === "CHEVROLET" || mk === "GMC") && PREMIUM_TRIM.test(tr);
  const special =
    (mk === "CHEVROLET" && /^CORVETTE/.test(md)) ||
    (mk === "FORD" && /^MUSTANG/.test(md) && y >= 2024) ||
    (mk === "FORD" && /^BRONCO$/.test(md) && y >= 2021) ||
    (mk === "JEEP" && /^WRANGLER/.test(md) && y >= 2018) || (mk === "JEEP" && /^GLADIATOR/.test(md)) ||
    (mk === "TOYOTA" && /^(TACOMA|TUNDRA)/.test(md)) || (mk === "NISSAN" && /^(TITAN|FRONTIER)/.test(md)) ||
    (mk === "CADILLAC" && /^(ESCALADE|CT5)/.test(md)) || (mk === "LINCOLN" && /^(NAVIGATOR|AVIATOR)/.test(md));
  let lights, why;
  const EURO = /^(POLESTAR|LAND ROVER|VOLVO|BMW|MERCEDES-BENZ|AUDI|PORSCHE|VOLKSWAGEN|JAGUAR|MINI|FIAT|ALFA ROMEO|MASERATI)$/.test(mk);
  const CC = /^(DODGE|CHRYSLER)$/.test(mk) && /^(CHARGER|CHALLENGER)/.test(md);
  if (EURO) { lights = M.valotEU || [200, 500]; why = "eurooppalainen merkki: takavilkut usein valmiiksi keltaiset"; }
  else if (CC) { lights = y <= 2014 ? (M.valotCC1 || [500, 900]) : (M.valotCC2 || [900, 1500]); why = y <= 2014 ? "Charger/Challenger 2014 ja vanhempi: polttimo- ja johtosarjamuutos" : "Charger/Challenger 2015 ja uudempi: LED-takavalot, ohjelmointi ja muutosmoduuli"; }
  else if (y && y <= 2007) { lights = CHEAP; why = "vanhempi USA-auto: erilliset polttimokannat ja yksinkertainen johdotus"; }
  else if (isRam && (ramN || mk === "RAM")) { lights = CHEAP; why = "RAM: takavilkut ja etuparkit koodataan ohjainlaitteesta tai muutetaan polttimoilla"; }
  else if (isF && !premium) { lights = CHEAP; why = "F-sarja: valot koodataan FORScanilla tai muutetaan polttimoilla"; }
  else if (premium) { lights = DEAR; why = "huippuvarustelu: sinetöidyt täys-LED-takavalot tai USA-projektoriumpiot"; }
  else if (special) { lights = DEAR; why = "urheilu- tai erikoismalli: umpioiden vaihto tai johtosarjamuutos"; }
  else if (y >= 2024) { lights = DEAR; why = "uusi vuosimalli: CAN-väyläohjatut LED-valot, ohjelmointi ei yksin riitä"; }
  else if (mk === "FORD" && /^MUSTANG/.test(md) && y >= 2015) { lights = CHEAP; why = "Mustang 2015–2023: takavalot muutetaan ohjelmoinnilla tai moduulilla"; }
  else if ((mk === "DODGE" && /^DURANGO/.test(md) || mk === "JEEP" && /^GRAND CHEROKEE/.test(md)) && y >= 2011 && y <= 2021) { lights = CHEAP; why = "valot ohjelmoidaan AlfaOBD:llä"; }
  else if (gmFamily) { lights = CHEAP; why = "perus- tai keskitason valot: ohjelmointi tai polttimomuutos"; }
  else if (mk === "DODGE" && /^DURANGO/.test(md) || mk === "JEEP" && /^GRAND CHEROKEE/.test(md)) { lights = y >= 2008 && y <= 2017 ? MID : DEAR; why = "vuosimalli ei kuulu valmiin koodausratkaisun vuosiin 2011–2021, varovainen arvio"; }
  // Tuntematon malli: kallis luokka vuosimallista riippumatta (Patrik 7.12.2026, katteen suojaus; aiemmin 2008–2017 valotKeski)
  else { lights = DEAR; why = "malli ei ole valmiiden ratkaisujen listalla: arvioitu umpioiden vaihdon mukaan"; }

  // 3) Nopeudenrajoitin 89 km/h ja asennustodistus: vain N2 (GVWR > 3 500 kg)
  const lim = n2 ? (M.rajoitin || [450, 800]).slice() : null;

  const parts = [coc, lights.slice()].concat(lim ? [lim] : []);
  const lo = parts.reduce((s, p) => s + p[0], 0), hi = parts.reduce((s, p) => s + p[1], 0);
  return { coc, mod: hit ? hit.toLowerCase() : null, lights: lights.slice(), lightsWhy: why, lim, lo, hi, mid: (lo + hi) / 2 };
}
