// Julkisen listauksen piilotus (Patrik 23.12.2026, Issue #44 osa B + S-04). Puhdas funktio: yöajo (fetch-listings.mjs) ja testi käyttävät samaa koodia.
// Ostohinta euroina = priceUsd / fx (fx = dollaria per euro, sama kuin fetch-listings.mjs calc(): car = priceUsd / fx.rate).
// Palauttaa syyn tekstinä tai null. Hintoihin, veroihin eikä julkaisusääntöön kosketa.
const paivat = (nyt, d) => Math.floor(Date.parse(new Date(nyt).toISOString().slice(0, 10)) / 864e5) - Math.floor(Date.parse(String(d).slice(0, 10)) / 864e5);

export function piilotusSyy(c, S, nyt) {
  const P = (S && S.piilotus) || {}, K = (S && S.karanteeni) || {};
  if (P.kaytossa !== false) {
    if (P.ilmanPaakuvaa !== false && !c.img) return "ei pääkuvaa";
  }
  const buy = c.priceUsd > 0 && c.fx > 0 ? c.priceUsd / c.fx : 0;
  if (K.kaytossa !== false && K.piilota !== false && buy > 0) {
    if (c.autovero && c.autovero.VLo / buy > (K.kerroin || 2.5)) return "karanteeni: verotusarvo";
    if (c.total && c.total.mid / buy > (K.loppuhintaKerroin || 4)) return "karanteeni: loppuhinta";
  }
  if (P.kaytossa !== false && P.vanhaIkaPv > 0 && c.listedAt && c.seen
    && paivat(nyt, c.listedAt) > P.vanhaIkaPv && paivat(nyt, c.seen) > (P.vahvistettuPv ?? 2)) return "vanhentunut";
  return null;
}
