// Mittarilukema (Patrik 14.12.2026, tarkennus: vahvistettu 0 km vs. tuntematon). Puhdas moduuli: ei importteja.
// TUNTEMATON = null / undefined / tyhjä merkkijono / ei-numero / negatiivinen: sivulla "–", laskentaan saman ikäisen auton tyypillinen ajo
// (settings.json kilometrikorjaus.kmVuosi × ikä, vähintään 0,25 v), EI 0 km. Autolle km: null, kmPuuttuu, kmOletus.
// VAHVISTETTU 0 = lähde ilmoitti numeron 0 (esim. uusi auto, "0 mi"): sivulla "0 km", laskennassa 0 km normaalisti.
// Lähteen pitää välittää puuttuva lukema nullina eikä nollana (ebay-fetcher, fetch-fbmp tekevät niin; ks. CLAUDE.md 3a).
export function mittarilukema({ miles, year, reg, today, kmVuosi = 18000 }) {
  const tunnettu = miles !== null && miles !== undefined && String(miles).trim() !== "" && isFinite(+miles) && +miles >= 0;
  if (tunnettu) { const km = Math.round(+miles * 1.609344); return { km, kmLaskenta: km, puuttuu: false }; }
  const now = today instanceof Date ? today : new Date(today);
  const age = Math.max(0.25, (now - new Date(reg + "T00:00:00Z")) / (365.25 * 864e5));
  return { km: null, kmLaskenta: Math.round(kmVuosi * age), puuttuu: true };
}
