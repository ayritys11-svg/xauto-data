# KARTTA.md – Xauto-data-projektin arkkitehtuuri ja tiedostokartta

## 1. Yleiskuva ja laskentamoottori
- **`calc.js` (~450 riviä) + `calc.html` + `calc.css`:** Autoverolaskuri ja selaimen lomakenäkymä. Sisältää kaikki laskentakaavat (verotusarvo, veroprosentti, CO₂-haut) ja lomakelogiikan.
- **`calc-data.js` (vaihe 1, 2026-12):** Puhtaat apufunktiot ilman kaavoja: muotoilu (`fmt`, `fmtp`), HTML-suojaus (`esc`), aineistotiedostojen nimet (`FILES`) ja aineiston haku (`load`). Julkaisee globaalin `XAUTO_DATA`. `calc.js` lataa sen itse samasta osoitteesta kuin `calc.html` (`data-base`), joten WordPress-sivuun ei tarvita muutoksia.
- **Moottorirajapinta (ei enää riviriippuvuuksia):** `calc.js` julkaisee `XAUTO_ENGINE()`-funktion, joka palauttaa laskentamoottorin (`set`, `M().rate/estimate`, `epaLookup`, `anP`, `lookupCo2`, `sameCar`, `empP`, `anResolve`) ilman lomaketta. `scripts/engine.mjs` ajaa Nodessa `calc-data.js` + `calc.js` ja kutsuu tätä. Ainoat sopimukset: nimet `XAUTO_ENGINE`, `XAUTO_DATA` ja `XAUTO_HEADLESS` (Node-tila) sekä `set()`-avaimet. Yöajo (`scripts/fetch-listings.mjs`) ja `tools/valuate.mjs` käyttävät `loadEngine()`-funktiota.
- **Regressiotesti:** `node scripts/engine-test.mjs` ajaa moottorin 12 autolla (156 tulosta, päivä kiinnitetty) ja vertaa `tests/engine-golden.json`-tiedostoon. Pienikin kaavamuutos näkyy virheenä. `--update` vain kun kaavaa muutetaan tarkoituksella, tai kun `data/`-aineisto on päivittynyt (aja silloin ensin muuttamattomalla koodilla).
  - **Sisäiset solmukohdat (jäljellä):** `epaLookup` lukee tehon suoraan lomakekentästä (`KW()`), ja jaettu `forced`-muisti käynnistää versionvalinnan laskennan uudelleen.

## 2. Muut ominaisuudet (jo omissa tiedostoissaan)
- **`scripts/mods.mjs` + `config/settings.json`:** EU-muutostyöt ja hinnat (ilmoitussivu vain näyttää valmiiksi lasketut rivit).
- **`listings.js`:** Rahoituslaskuri (hinta, 12–84 kk, esimerkkikorko 0–15 %; kortilla näkyvä €/kk on sama kaava 84 kk / 0 % korolla) sekä hakusuodattimet (`pass`-funktio, jota myös etusivu käyttää VeloAPI:n kautta).
- **`data/report-config.json` + `report-worker/wrangler.toml`:** Historiaraporttipalvelin (koodissa nyt 4,90 € ja `paalla: false` → päivitettävä 2,00 € Super-raporttimalliin).
- **`scripts/ebay-test.mjs`:** eBay Motors US -testiskripti (ei vielä kytketty varsinaiseen listaukseen tai hakuun).
- **`home-search.js` + `img/body/`:** Etusivun korimallikuvat (sukupolvien vuodet rajaavat Suomen kappalemäärää `scripts/fetch-listings.mjs`-tiedostossa).

## 3. Turvallinen purkujärjestys (`calc.js`)
1. ✅ Muotoiluapufunktiot ja aineiston haku → `calc-data.js`, ja engine.mjs:n tekstikorvaukset → `XAUTO_ENGINE()`-rajapinta (tehty 2026-12-07).
2. CO₂-haut omaan moduuliinsa.
3. Verotusarvolaskenta yhtenä ehjänä kappaleena (viimeisenä).
4. Lomakkeen näyttölogiikka vasta laskentamoottorin erottamisen jälkeen.

Jokaisen vaiheen jälkeen: `node scripts/engine-test.mjs` + `node scripts/fetch-listings.mjs --mock` + laskurisivun kokeilu selaimessa.
