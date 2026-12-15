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
// Eurooppalaiset merkit, joilla on EU-tyyppihyväksyntä (edullisempi CoC-todistus USA:sta tuotaessa)
const COC_EURO = /^(BMW|MERCEDES-BENZ|MERCEDES|AUDI|PORSCHE|VOLVO|VOLKSWAGEN|VW|MINI|POLESTAR|LAND ROVER|JAGUAR|FIAT|ALFA ROMEO|MASERATI|SAAB|OPEL|SMART|BENTLEY|ROLLS-ROYCE|LAMBORGHINI|FERRARI|MCLAREN|ASTON MARTIN|LOTUS|SKODA|SEAT|CUPRA|RENAULT|PEUGEOT|CITROEN|DS)$/;
// Europan valmistusmaat (vPIC PlantCountry) ja Detroitin merkit (CoC-päättely, Patrik 15.12.2026): eurooppalaisella tehtaalla valmistettu muu kuin
// amerikkalainen merkki voi olla EU-tyyppihyväksytty; amerikkalainen merkki tai Pohjois-Amerikassa valmistettu auto ei ole varmasti.
const PLANT_EU = /(GERMANY|SWEDEN|UNITED KINGDOM|ITALY|AUSTRIA|SLOVAKIA|BELGIUM|FRANCE|SPAIN|HUNGARY|NETHERLANDS|POLAND|CZECH|FINLAND|ROMANIA|PORTUGAL|SLOVENIA|SERBIA|DENMARK|NORWAY)/;
const US_BRANDS = /^(FORD|CHEVROLET|GMC|DODGE|JEEP|CHRYSLER|RAM|CADILLAC|LINCOLN|BUICK|HUMMER|PONTIAC|SATURN|MERCURY|OLDSMOBILE|PLYMOUTH)$/;
const PREMIUM_TRIM = /\b(platinum|king ranch|limited|raptor|high country|denali|zr2)\b/i;

export function modCosts({ year, make, model, trim, text, n2, M, VL, headlamp, plant }) {
  M = M || {};
  const mk = String(make || "").toUpperCase(), md = String(model || "").toUpperCase(), tr = String(trim || "");
  const y = +year || 0;

  // 1) Vaatimustenmukaisuus- ja vastaavuustodistus (Patrik 14.12.2026, hinnat ovat arvioita): käyttöönotto <= 1997 → 0 € (Traficomin siirtymäsäännöt),
  //    eurooppalaiset merkit vm 1998+ → cocEU, muut (USA-merkit, ei EU-tyyppihyväksyntää) vm 1998+ → cocUSA, N2 > 3 500 kg vm 1998+ → cocN2.
  // Päättely ensisijaisesti merkin ja vPIC:n valmistusmaan mukaan (ei mallinimilistoja): 1) eurooppalainen merkki + Euroopassa valmistettu = EU-hyväksyntä todennäköinen,
  // 2) eurooppalainen merkki + valmistusmaa tuntematon = merkin mukaan (kuten ennen), 3) eurooppalainen merkki mutta valmistettu Pohjois-Amerikassa / muualla
  // (esim. BMW X5 Spartanburg, Mercedes GLE Tuscaloosa) = USA-malli, ei EU-tyyppihyväksyntää, 4) muu kuin amerikkalainen merkki Euroopassa valmistettuna (esim. uusi tuntematon
  // eurooppalainen merkki) = EU, 5) kaikki muu = turvallinen USA-yksittäishyväksyntähinta (cocSrc "oletus").
  const plantU = String(plant || "").trim().toUpperCase(), plantEu = plantU ? PLANT_EU.test(plantU) : null;
  const brandEu = COC_EURO.test(mk);
  const euCoc = brandEu ? plantEu !== false : (plantEu === true && !US_BRANDS.test(mk));
  const cocSrc = brandEu ? (plantEu === null ? "merkki" : plantEu ? "merkki+valmistusmaa" : "valmistusmaa (Euroopan ulkopuolella, ei EU-hyväksyntää)")
    : euCoc ? "valmistusmaa" : (plantEu === null ? "oletus" : "merkki+valmistusmaa");
  const cocWhy = y && y <= (M.cocEnnenVuosi || 1997) ? "ennen1998" : n2 ? "N2" : euCoc ? "eu" : "usa";
  let coc = (cocWhy === "ennen1998" ? (M.cocEnnen || [0, 0]) : cocWhy === "N2" ? (M.cocN2 || [250, 450]) : cocWhy === "eu" ? (M.cocEU || [250, 350]) : (M.cocUSA || [550, 850])).slice();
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

  // 2b) Ajoneuvokohtainen valomuutoslaskuri (Patrik 11.12.2026): korvaa yllä olevan kiinteän luokkahinnan, kun settings.json → valomuutokset
  //     on käytössä. Hinta = takavilkut (punaiset → keltaiset) + takasumuvalo + sivuvilkut (lokasuoja/peili) + ajovalot (halogeeni / Xenon /
  //     LED / Matrix -umpioiden koodaus tai muutos). Tekniikka päätellään vuosimallista, merkistä, mallista ja varustelusta (samat ryhmät kuin yllä).
  //     Osahinnat ovat arvioita, jotka on johdettu CLAUDE.md:n luokkahaarukoista (400–900 / 900–1 500 / 1 200–2 500 €).
  let lightParts = null;
  if (VL && VL.kaytossa !== false && VL.takavilkut && !(VL.luokat && !EURO && y)) {
    const T = String(tr + " " + (text || ""));
    const vanha = y && y < (VL.vanhaVuosi || 2001);
    const coded = !premium && ((isRam && (ramN || mk === "RAM")) || isF || (mk === "FORD" && /^MUSTANG/.test(md) && y >= 2015 && y <= 2023) ||
      ((mk === "DODGE" && /^DURANGO/.test(md) || mk === "JEEP" && /^GRAND CHEROKEE/.test(md)) && y >= 2011 && y <= 2021) || gmFamily);
    const xenon = /\b(xenon|hid)\b/i.test(T), matrix = /\b(matrix|pixel|digital light|adaptive (driving|led) beam)\b/i.test(T);
    let rear, rearW, head, headW, prog;
    if (EURO) { rear = "euro"; rearW = "takavilkut usein valmiiksi keltaiset"; prog = true; }
    else if (vanha || (y && y <= 2007)) { rear = "polttimo"; rearW = (vanha ? "ennen " + (VL.vanhaVuosi || 2001) + " valmistettu auto" : "vanhempi USA-auto") + ": erilliset polttimokannat, keltaiset vilkut johtosarjamuutoksella"; prog = false; }
    else if (CC) { rear = y <= 2014 ? "polttimo" : "ledModuuli"; rearW = y <= 2014 ? "Charger/Challenger 2014 ja vanhempi: polttimo- ja johtosarjamuutos" : "Charger/Challenger 2015 ja uudempi: LED-takavalot, muutosmoduuli ja ohjelmointi"; prog = y >= 2015; }
    else if (coded) { rear = "ohjelmointi"; rearW = "takavilkut koodataan ohjainlaitteesta (FORScan / AlfaOBD / GM) tai polttimomuutoksella"; prog = true; }
    else { rear = "led"; rearW = premium ? "huippuvarustelu: sinetöidyt täys-LED-takavalot" : special ? "urheilu- tai erikoismalli: LED-umpioiden vaihto tai johtosarjamuutos" : y >= 2024 ? "uusi vuosimalli: CAN-väyläohjatut LED-valot" : "malli ei ole valmiiden ratkaisujen listalla: arvioitu umpioiden vaihdon mukaan"; prog = false; }
    if (matrix) { head = "matrix"; headW = "Matrix / adaptiiviset LED-ajovalot: koodaus tai umpioiden muutos"; }
    else if (xenon && !EURO) { head = "xenon"; headW = "Xenon-ajovalot: korkeudensäätö ja koodaus"; }
    else if (vanha || (y && y <= 2007) || (CC && y <= 2014)) { head = "halogeeni"; headW = "halogeeniajovalot: suuntaus ja polttimot"; }
    else if (EURO || coded || CC) { head = "koodaus"; headW = "ajovalot ja huomiovalot koodataan EU-tilaan"; }
    else { head = "led"; headW = "LED-ajovalot: EU-umpiot tai koodaus"; }
    const g = (grp, k) => ((VL[grp] || {})[k] || [0, 0]).slice();
    lightParts = [
      { k: "takavilkut", t: "Takavilkut punaisista keltaisiksi", r: g("takavilkut", rear), w: rearW },
      { k: "takasumuvalo", t: "Takasumuvalo", r: g("takasumuvalo", EURO ? "ohjelmointi" : "asennus"), w: EURO ? "valmiin valon aktivointi" : "asennus ja johdotus" },
      { k: "sivuvilkut", t: "Sivuvilkut (lokasuoja / peili)", r: g("sivuvilkut", prog ? "ohjelmointi" : "asennus"), w: prog ? "sivumerkkivalot koodataan vilkkumaan" : "lisävilkkujen asennus" },
      { k: "ajovalot", t: "Ajovalot", r: g("ajovalot", head), w: headW },
    ];
    lights = [lightParts.reduce((a, x) => a + x.r[0], 0), lightParts.reduce((a, x) => a + x.r[1], 0)];
    why = rearW;
  }

  // 2c) Traficomin ikärajat ja valotekniikka (Patrik 13.12.2026, settings.json → valomuutokset.luokat): korvaa osahinnoittelun muille kuin
  //     eurooppalaisille merkeille. vm ≤ 1994 kevyt perusmuutos, 1995–1997 keltaiset takavilkut + etuparkit + sivuvilkut (ei takasumuvaloa),
  //     1998+ kaikki EU-muutokset: halogeeni / Xenon-HID / moderni LED (vm 2016+ tai LED-valot) / urheiluautot (Corvette, Camaro, Mustang GT vm 2018+).
  //     Luokkahinnat ovat Patrikin antamia arvioita (ei korjaamojen hinnastoista tarkistettuja).
  let lightClass = null, lightsTitle = null, lightSrc = null;
  if (VL && VL.kaytossa !== false && VL.luokat && !EURO && y) {
    const T = String(tr + " " + (text || "")), hl = String(headlamp || "");
    const ledTxt = /\bled\b.{0,20}(headl|head ?lamp|taill|tail ?lamp|lights?)|\b(headl|taill)\w*\s+led\b/i.test(T) || /LED/i.test(hl) || /\b(matrix|pixel|digital light|adaptive (driving|led) beam)\b/i.test(T);
    const hid = !ledTxt && (/\b(xenon|hid)\b/i.test(T) || /Xenon|HID/i.test(hl));
    const sport = y >= 2018 && ((mk === "CHEVROLET" && /^(CORVETTE|CAMARO)/.test(md)) || (mk === "FORD" && /^MUSTANG/.test(md) && /\b(gt|gt350|gt500|shelby|mach ?1|bullitt)\b/i.test(T)));
    // Valotekniikka (Patrik 15.12.2026): 1) auton oma vPIC-kenttä LowerBeamHeadlampLightSource (LED / HID-Xenon / Halogen), 2) ilmoitusteksti, 3) vasta niiden puuttuessa vuosimalli.
    // Uusi automalli saa oikean hinnan ilman mallinimeä koodissa.
    const hlK = /LED/i.test(hl) ? "led" : /Xenon|HID/i.test(hl) ? "xenon" : /Halogen/i.test(hl) ? "halogeeni" : null;
    const txK = ledTxt ? "led" : hid ? "xenon" : /\bhalogen\b/i.test(T) && !/\b(no|not)\s+halogen/i.test(T) ? "halogeeni" : null;
    lightSrc = y <= 1997 ? "vuosimalli" : hlK ? "vPIC" : txK ? "ilmoitusteksti" : "vuosimalli";
    const tech = hlK || txK || (y >= 2016 ? "led" : "halogeeni");
    const k = y <= 1994 ? "vm1994" : y <= 1997 ? "vm1995" : sport ? "urheilu" : tech;
    const C = VL.luokat[k];
    if (C) {
      lightClass = k; lightsTitle = C.otsikko.replace("{vm}", y);
      lightParts = C.osat.map((o) => ({ k: o.k, t: o.t, r: o.r.slice(), w: o.w || "" }));
      lights = [lightParts.reduce((a, x) => a + x.r[0], 0), lightParts.reduce((a, x) => a + x.r[1], 0)];
      why = C.syy;
    }
  }

  // 3) Nopeudenrajoitin 89 km/h ja asennustodistus: vain N2 (GVWR > 3 500 kg)
  const lim = n2 ? (M.rajoitin || [450, 800]).slice() : null;

  const parts = [coc, lights.slice()].concat(lim ? [lim] : []);
  const lo = parts.reduce((s, p) => s + p[0], 0), hi = parts.reduce((s, p) => s + p[1], 0);
  return { coc, cocWhy, cocSrc, ...(lightSrc ? { lightSrc } : {}), modAdd: (M.muutosLisa || [400, 1200]).slice(), mod: hit ? hit.toLowerCase() : null, lights: lights.slice(), lightsWhy: why, ...(lightParts ? { lightParts } : {}), ...(lightClass ? { lightClass, lightsTitle } : {}), lim, lo, hi, mid: (lo + hi) / 2 };
}
