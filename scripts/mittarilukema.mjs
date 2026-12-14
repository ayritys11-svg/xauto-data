// Puuttuva mittarilukema (Patrik 14.12.2026). Puhdas moduuli: ei importteja.
// null / tyhjä / 0 mailia käytetyssä autossa (vuosimalli ennen kuluvaa vuotta) = lukema PUUTTUU, ei "0 km ajettu".
// Ikä-/km-laskentaan (Verohallinnon päätösten km-malli, kilometrikorjaus, Nettiauto-vertailu) käytetään saman ikäisen auton
// tyypillistä ajoa (settings.json kilometrikorjaus.kmVuosi × ikä, vähintään 0,25 v). Autolle tallennetaan km: null, kmPuuttuu, kmOletus.
export function mittarilukema({ miles, year, reg, today, kmVuosi = 18000 }) {
  const kmRaw = Math.round((+miles || 0) * 1.609344);
  const now = today instanceof Date ? today : new Date(today);
  const puuttuu = !(kmRaw > 0) && +year < now.getUTCFullYear();
  if (!puuttuu) return { km: kmRaw, kmLaskenta: kmRaw, puuttuu: false };
  const age = Math.max(0.25, (now - new Date(reg + "T00:00:00Z")) / (365.25 * 864e5));
  return { km: null, kmLaskenta: Math.round(kmVuosi * age), puuttuu: true };
}
