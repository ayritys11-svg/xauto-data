// Uuden mallin tiedonhakija (Patrik 15.12.2026): puhtaat apufunktiot, ei import-lauseita eikä verkkoa (testattavissa ilman avaimia).
// 1) uusiMalli(): onko malli / vuosimalli täysin tuntematon taulukoille (config/kokonaismassa.json, config/roro-mitat.json, data/epa_etw.json)?
// 2) massaLahde() / mitatLahde(): mistä virallisesta lähteestä auton massa ja mitat tulivat (vPIC, EPA, valmistajan taulukko, korityypin oletus).
// 3) epaKokoluokka(): EPA:n kokoluokka (fueleconomy.gov VClass) -> kokonaismassan haarukka (40 CFR 600.315-08: pickup / SUV GVWR-rajat);
//    haarukalla kavennetaan vain korityypin oletusta (verotusarvo.mjs gvwrFor, parametri epaKl).
// 4) plantEuropa(): vPIC PlantCountry Euroopassa (CoC-päättely). EPA-CO2 EI koskaan Suomen veroprosenttiin: tämä tiedosto ei käsittele CO2:ta.
const up = (x) => String(x || "").trim().toUpperCase().replace(/\s+/g, " ");
const zz = (x) => up(x).replace(/[^A-Z0-9]/g, "");

// Löytyykö merkki + malli (+ vuosi) valmistajan massataulukosta (sama täsmäys kuin verotusarvo.mjs gvwrFor)?
export function massaTaulukossa(table, make, models, year) {
  const T = (table && table.mallit) || {}, mk = up(make), y = +year || 0;
  for (const md of (models || []).filter(Boolean).map(up)) for (const k of Object.keys(T)) {
    const [m1, m2, yr] = k.split("|");
    if (m1 !== mk || !(md === m2 || md.indexOf(m2 + " ") === 0 || md.replace(/[\s-]/g, "") === m2.replace(/[\s-]/g, ""))) continue;
    if (yr) { const [a, b] = yr.split("-").map((x) => (x ? +x : null)); if ((a && y < a) || (b && y > b)) continue; }
    return true;
  }
  return false;
}
// Löytyykö malli RoRo-mittataulukosta (config/roro-mitat.json rivit: merkit + mallit)
export function roroTaulukossa(R, make, models) {
  const mk = up(make); const md = (models || []).filter(Boolean).map(zz);
  return ((R && R.rivit) || []).some((x) => x.merkit.some((m) => mk.indexOf(m) === 0) && x.mallit.some((m) => md.some((d) => d.indexOf(zz(m)) >= 0)));
}
// Uusi malli = ei valmistajan massataulukossa, ei RoRo-taulukossa eikä EPA:n testipainoissa (etw = etwLookup-tulos tai null).
// Palauttaa { uusi, puuttuu: [taulukot, joista malli puuttuu] }.
export function uusiMalli({ table, roro, etw, make, models, year }) {
  const puuttuu = [];
  if (!massaTaulukossa(table, make, models, year)) puuttuu.push("kokonaismassa");
  if (!roroTaulukossa(roro, make, models)) puuttuu.push("roro-mitat");
  if (!etw) puuttuu.push("epa_etw");
  return { uusi: puuttuu.length === 3, puuttuu };
}

// Massan lähde gvwrFor()-palautteen src-tekstistä. Arvot: "vPIC" | "EPA" | "valmistajan taulukko" | "korityypin oletus" | "CarSpecsAPI" | "EPA-kokoluokka".
export function massaLahde(src) {
  const s = String(src || "");
  if (!s) return null;
  if (/^korityypin oletusmassa/.test(s)) return "korityypin oletus";
  if (/^EPA-kokoluokka/.test(s)) return "EPA-kokoluokka";
  if (/^EPA testipaino/.test(s)) return "EPA";
  if (/^tyypillinen kokonaismassa/.test(s)) return /kavennettu: EPA/.test(s) ? "valmistajan taulukko + EPA" : "valmistajan taulukko";
  if (/^NHTSA vPIC/.test(s)) return "vPIC";
  if (/CarSpecs/i.test(s)) return "CarSpecsAPI";
  return null;
}
// Mittojen lähde: RoRo-laskennan dimSrc (mitattu / vPIC / valmistaja / valmistaja+vPIC / korityypin oletus) tai vPIC:n Overall*-kentät.
export function mitatLahde({ dimSrc, vd }) {
  if (dimSrc) return { mitattu: "ilmoituksen mitat", vPIC: "vPIC", valmistaja: "valmistajan taulukko", "valmistaja+vPIC": "valmistajan taulukko + vPIC", "korityypin oletus": "korityypin oletus" }[dimSrc] || dimSrc;
  const d = vd || {};
  return +d.OverallLengthIN > 0 && +d.OverallWidthIN > 0 && +d.OverallHeightIN > 0 ? "vPIC" : null;
}
// Auton tietolähteet (tallennetaan autolle kenttään tietolahde). oletuksella = massa / mitat, jotka jäivät korityypin oletuksen varaan (valot ja todistus näkyvät vain lähdekentissä, koska vPIC antaa valotekniikan harvoin).
export function tietolahde({ massaSrc, dimSrc, vd, valot, coc, uusi }) {
  const t = { massa: massaLahde(massaSrc), mitat: mitatLahde({ dimSrc, vd }), valot: valot || null, coc: coc || null };
  const ol = [];
  if (t.massa === "korityypin oletus") ol.push("massa");
  if (t.mitat === "korityypin oletus") ol.push("mitat");
  const o = {}; for (const k of Object.keys(t)) if (t[k]) o[k] = t[k];
  if (uusi) o.uusiMalli = true;
  if (ol.length) o.oletuksella = ol;
  return o;
}

// EPA:n kokoluokka -> kokonaismassan haarukka kg (40 CFR 600.315-08: pickup < 6 000 lb pieni, 6 000-8 500 lb tavallinen; SUV < 6 000 lb pieni,
// 6 000-10 000 lb tavallinen). Muut luokat (henkilöautot: sisätilavuus, ei painoa; pakettiautot) eivät anna painotietoa -> null.
const LB = 0.4536;
export function epaKokoluokka(vclass) {
  const c = String(vclass || "").toLowerCase();
  if (/small pickup/.test(c)) return { lo: 1800, hi: Math.round(6000 * LB), luokka: "pieni avolava (GVWR < 6 000 lb)" };
  if (/standard pickup/.test(c)) return { lo: Math.round(6000 * LB), hi: Math.round(8500 * LB), luokka: "tavallinen avolava (GVWR 6 000-8 500 lb)" };
  if (/small sport utility/.test(c)) return { lo: 1700, hi: Math.round(6000 * LB), luokka: "pieni maasturi (GVWR < 6 000 lb)" };
  if (/standard sport utility/.test(c)) return { lo: Math.round(6000 * LB), hi: Math.round(10000 * LB), luokka: "tavallinen maasturi (GVWR 6 000-10 000 lb)" };
  return null;
}
// vPIC PlantCountry Euroopassa? (esim. GERMANY, SWEDEN, UNITED KINGDOM (UK), SLOVAKIA, ITALY, AUSTRIA)
const EUROOPPA = /(GERMANY|SWEDEN|UNITED KINGDOM|ITALY|AUSTRIA|SLOVAKIA|BELGIUM|FRANCE|SPAIN|HUNGARY|NETHERLANDS|POLAND|CZECH|FINLAND|ROMANIA|PORTUGAL|SLOVENIA|SERBIA|DENMARK|NORWAY)/;
export function plantEuropa(plant) { const p = up(plant); return p ? EUROOPPA.test(p) : null; } // null = tieto puuttuu
