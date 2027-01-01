// Kanadan autoilmoitukset (Patrik 27.12.2026): puhtaat apufunktiot, ei importteja. Asetukset config/settings.json → kanada.
// Lähde on eBayn virallinen Browse API (scripts/ebay-fetcher.mjs, itemLocationCountry:CA). Vain halvimpien satamien (Halifax, Montreal) lähialueet.

// Kanadan postinumeron ensimmäinen kirjain → provinssi (Canada Post). eBay näyttää kolme ensimmäistä merkkiä, esim. "H7M***".
const FSA = { A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC", K: "ON", L: "ON", M: "ON", N: "ON", P: "ON", R: "MB", S: "SK", T: "AB", V: "BC" };
export const PROVINSSIT = /^(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/;
const fsaOf = (pc) => (String(pc || "").toUpperCase().match(/^[A-Z]\d[A-Z*]/) || [""])[0];
export function provinssi(postinumero) { const f = fsaOf(postinumero); return f ? FSA[f[0]] || "" : ""; }
// Satama-alue: postinumeron alku on listassa eikä poissuljettu. Tuntematon postinumero = ei (ei arvata sijaintia).
export function satamaAlue(postinumero, K) {
  const f = fsaOf(postinumero); if (!f || !K) return false;
  return (K.postinumerot || []).some((p) => f.startsWith(p)) && !(K.postinumerotPois || []).some((p) => f.startsWith(p));
}
// Rekkakuljetus kaukaisemmalta alueelta Montrealin satamaan (settings.json → kanada.rekkaCad, CAD, ARVIO): postinumeron ensimmäinen kirjain (Toronto M, ympäristö L, Lounais-Ontario N)
export const alueKirjain = (postinumero) => fsaOf(postinumero).charAt(0);
export const rekkaCad = (alue, K) => +((K && K.rekkaCad) || {})[String(alue || "").toUpperCase()] || 0;
// Näytetäänkö Kanadan auto (yöajon toinen tarkistus, provinssi tallennetulta riviltä)
export const provinssiOk = (st, K) => !!(K && K.kaytossa !== false && (K.provinssit || []).includes(String(st || "").toUpperCase()));

// Mittarilukeman yksikkö. eBayn "Mileage"-kentässä EI ole yksikköä, ja Kanadan myyjät kirjoittavat siihen kumpaakin (mitattu 27.12.2026: enimmäkseen km,
// mutta osalla mailit). Yksikkö hyväksytään vain, kun otsikko tai kuvaus vahvistaa sen: sama luku yksikön kanssa tai muunnettu vastinpari (±2 %).
// Palauttaa { miles, yks: "km" | "mi" } tai { miles: null, raaka } (yksikkö epäselvä: lukemaa ei näytetä eikä arvata).
const MI = 1.609344;
export function kanadaMittari(kentta, teksti) {
  const M = +String(kentta ?? "").replace(/[^\d.]/g, "") || 0;
  if (!(M > 0)) return { miles: null };
  const lah = (a) => Math.abs(a / M - 1) <= 0.02;
  let km = 0, mi = 0;
  if (M >= 1000) for (const m of String(teksti || "").matchAll(/(?<![\d,.])(\d{1,3}(?:[ ,.\u00a0]\d{3})+|\d+)\s?(k\b)?\s?(km|kms|kilom[eè]t\w*|miles?|mi)\b(?!\s*\/\s*h)/gi)) {
    const v = +m[1].replace(/[^\d]/g, "") * (m[2] ? 1000 : 1);
    if (/^k/i.test(m[3])) { if (lah(v)) km++; else if (lah(v / MI)) mi++; } else { if (lah(v)) mi++; else if (lah(v * MI)) km++; }
  }
  if (km && !mi) return { miles: Math.round(M / MI), yks: "km" };
  if (mi && !km) return { miles: Math.round(M), yks: "mi" };
  return { miles: null, raaka: Math.round(M) };
}

// Kanadan vauriomerkinnät ilmoitustekstistä (Québec: VGA = véhicule gravement accidenté). null = ei mainintaa.
// "x" = ei koskaan rekisteröitävissä (irrécupérable / non-repairable) → jätetään pois.
export function vaurioTeksti(t) {
  const s = String(t || "").replace(/\b(?:no|not|never|non|jamais|pas|without|sans)\s+(?:\w+\s+){0,2}(?:salvage|rebuilt|branded|reconstruit|VGA|accident\w*)/gi, " ");
  if (/\b(irr[ée]cup[ée]rable|non-?repairable|parts only|pour pi[èe]ces)\b/i.test(s)) return "x";
  if (/\bsalvage\b/i.test(s)) return "Salvage (myyjän teksti)";
  if (/\brebuilt[ -]+(?:title|status|brand)|\bbranded\b|\bVGA\b|gravement accident|v[ée]hicule reconstruit|titre reconstruit/i.test(s)) return "Rebuilt (myyjän teksti)";
  return null;
}

// MarketCheck-rivi (fetch-listings.mjs mcRivi) Kanadan autoksi: ostohinta CAD, sijainti postinumerosta, vauriot tekstistä. null = ei satama-alueella tai ei rekisteröitävissä.
// Pois jätetään MarketCheckin Kanadan rivien msrp (myyjän edellinen pyyntihinta, ei uushinta) ja Carfax-merkinnät (aina false, vaikka autolla on puhdas raportti).
export function mcKanadaan(rivi, x, K, usdPerCad) {
  const zip = x.dealer && x.dealer.zip, st = provinssi(zip), cad = +x.price || 0;
  if (!(cad >= (K.minCad || 0)) || !(usdPerCad > 0) || !satamaAlue(zip, K) || !provinssiOk(st, K) || (x.dealer.country && x.dealer.country !== "CA")) return null;
  const v = vaurioTeksti([x.heading, rivi.kuvaus].filter(Boolean).join(" \n "));
  if (v === "x") return null;
  // MarketCheckin "Ram 1500" on sivustolla merkki Ram, malli 1500 (sama muoto kuin muissa lähteissä)
  const a = rivi.vehicle, et = a && a.make ? a.make.toLowerCase() + " " : null, ve = et && String(a.model).toLowerCase().startsWith(et) ? { vehicle: { ...a, model: String(a.model).slice(et.length) } } : {};
  return { ...rivi, ...ve, origin_country: "CA", ...(v ? { titleStatus: v } : {}), mx: { ...rivi.mx, msrp: null, c1: undefined, ct: undefined },
    retailListing: { ...rivi.retailListing, price: Math.round(cad * usdPerCad), priceCad: cad, state: st, alue: alueKirjain(zip) } };
}
// Hakujono: malli × alue, tekemättömät ensin, sitten vanhin haku ensin. id tallennetaan autolle (mz), jotta myyty auto tunnistetaan seuraavasta hausta.
export const mcKanadaHaut = (M, haettu) => !M ? [] : (M.haut || []).flatMap((haku) => (M.alueet || []).map((alue) => ({ haku, alue, id: "CA " + alue + " " + haku.make + " " + haku.model })))
  .sort((a, b) => String(haettu[a.id] || "").localeCompare(String(haettu[b.id] || "")));
// Montako hakua tänään: tekemättömät kaikki, muuten kuukauden jäljellä oleva osuus tasan jäljellä oleville päiville
export function mcKanadaTahti(M, kaytto, today) {
  const jaljella = Math.max(0, M.kutsujaKk - (kaytto.ca || 0)), uudet = mcKanadaHaut(M, {}).filter((h) => !(kaytto.caHaku || {})[h.id]).length;
  const paivia = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate() - today.getUTCDate() + 1;
  return Math.min(jaljella, Math.max(uudet, Math.ceil(jaljella / paivia)));
}
// Hinnan mukaan nousevasta hausta: kaikki tätä halvemmat ilmoitukset olivat vastauksessa (vajaa sivu = kaikki). 0 = järjestys ei pidä, mitään ei päätellä.
export function mcHaettuRaja(rivit, sivu = 50) {
  if (rivit.length < sivu) return Infinity;
  for (let i = 1; i < rivit.length; i++) if (!(rivit[i].price >= rivit[i - 1].price)) return 0;
  return +rivit[rivit.length - 1].price || 0;
}
