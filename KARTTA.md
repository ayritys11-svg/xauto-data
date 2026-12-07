# KARTTA.md – Xauto-data-projektin arkkitehtuuri ja tiedostokartta

## 1. Yleiskuva ja laskentamoottori
- **`calc.js` (~260 riviä) + `calc.html` + `calc.css`:** Autoverolaskurin lomakenäkymä: lomakkeen luku (`KW`, `KM`, `CC`, yksiköt), CO₂-lähteen valinta ja versionvalinta (`forced`-muisti), tarkkuusraportti (`buildReport`, `reportHtml`) ja tulosten näyttö. Ei enää omia verotusarvokaavoja. Lataa apumoduulit `calc-data.js`, `calc-co2.js` ja `calc-vero.js` itse samasta osoitteesta (`data-base`), joten WordPress-sivuun ei tarvita muutoksia.
- **`calc-data.js` (vaihe 1, 2026-12):** Puhtaat apufunktiot ilman kaavoja: muotoilu (`fmt`, `fmtp`), HTML-suojaus (`esc`), aineistotiedostojen nimet (`FILES`) ja aineiston haku (`load`). Julkaisee globaalin `XAUTO_DATA`. `calc.js` lataa sen itse samasta osoitteesta kuin `calc.html` (`data-base`), joten WordPress-sivuun ei tarvita muutoksia.
- **`calc-co2.js` (vaihe 2, 2026-12):** CO₂-haut puhtaina funktioina ilman lomaketta: `lookupCo2` (Verohallinnon CO₂-taulukko), `epaLookup` (USA:n EPA-arvot, teho kW:na 5. parametrina), `empP` (aiempien päätösten verotusarvoprosentti) ja `estCo2` (CO₂-arvio moottorin tiedoista). Julkaisee globaalin `XAUTO_CO2()`, joka palauttaa nämä + `set({epa,pt,c2,cm})` aineistolle. `calc.js` antaa lomakkeen arvot (teho `KW()`, `CC()` jne.) parametreina.
- **`calc-vero.js` (vaihe 3, 2026-12):** Verotusarvolaskenta siirrettynä sanasta sanaan: `makeAutovero` (`rate` = veroprosentti CO₂-taulukoista, `estimate` = verotusarvo ja vaihteluväli, `oldRate` = ennen 2008 vertailuvero), `anResolve` (mallinimen tulkinta), `anP` (lähimmän päätöksen prosentti), `sameCar` (saman auton aiemmat päätökset), `anEst` + `anReg` (harvinaisten mallien arvio ja ridge-regressio). Julkaisee globaalin `XAUTO_VERO()`, joka palauttaa nämä + `set({an,same})` aineistolle. Ei lomaketta eikä DOM:ia.
- **Moottorirajapinta (ei enää riviriippuvuuksia):** `calc.js` julkaisee `XAUTO_ENGINE()`-funktion, joka palauttaa laskentamoottorin (`set`, `M().rate/estimate`, `epaLookup`, `anP`, `lookupCo2`, `sameCar`, `empP`, `anResolve`) ilman lomaketta. `scripts/engine.mjs` ajaa Nodessa `calc-data.js` + `calc-co2.js` + `calc-vero.js` + `calc.js` ja kutsuu tätä. Ainoat sopimukset: nimet `XAUTO_ENGINE`, `XAUTO_DATA`, `XAUTO_CO2`, `XAUTO_VERO` ja `XAUTO_HEADLESS` (Node-tila) sekä `set()`-avaimet. Yöajo (`scripts/fetch-listings.mjs`) ja `tools/valuate.mjs` käyttävät `loadEngine()`-funktiota.
- **Regressiotesti:** `node scripts/engine-test.mjs` ajaa moottorin 12 autolla (156 tulosta, päivä kiinnitetty) ja vertaa `tests/engine-golden.json`-tiedostoon. Pienikin kaavamuutos näkyy virheenä. `--update` vain kun kaavaa muutetaan tarkoituksella, tai kun `data/`-aineisto on päivittynyt (aja silloin ensin muuttamattomalla koodilla).
  - **Sisäiset solmukohdat (jäljellä):** jaettu `forced`-muisti käynnistää versionvalinnan laskennan uudelleen (lomakelogiikkaa, vaihe 4). `epaLookup`-funktion `KW()`-riippuvuus purettu vaiheessa 2.

## 2. Muut ominaisuudet (jo omissa tiedostoissaan)
- **`scripts/mods.mjs` + `config/settings.json`:** EU-muutostyöt ja hinnat (ilmoitussivu vain näyttää valmiiksi lasketut rivit).
- **`listings.js`:** Rahoituslaskuri (hinta, 12–84 kk, esimerkkikorko 0–15 %; kortilla näkyvä €/kk on sama kaava 84 kk / 0 % korolla) sekä hakusuodattimet (`pass`-funktio, jota myös etusivu käyttää VeloAPI:n kautta).
- **`data/report-config.json` + `report-worker/wrangler.toml`:** Historiaraporttipalvelin (koodissa nyt 4,90 € ja `paalla: false` → päivitettävä 2,00 € Super-raporttimalliin).
- **`scripts/ebay-test.mjs`:** eBay Motors US -testiskripti (ei vielä kytketty varsinaiseen listaukseen tai hakuun).
- **`home-search.js` + `img/body/`:** Etusivun korimallikuvat (sukupolvien vuodet rajaavat Suomen kappalemäärää `scripts/fetch-listings.mjs`-tiedostossa).

## 3. Turvallinen purkujärjestys (`calc.js`)
1. ✅ Muotoiluapufunktiot ja aineiston haku → `calc-data.js`, ja engine.mjs:n tekstikorvaukset → `XAUTO_ENGINE()`-rajapinta (tehty 2026-12-07).
2. ✅ CO₂-haut (`lookupCo2`, `epaLookup`, `estCo2`, `empP`) → `calc-co2.js`, teho parametrina (tehty 2026-12-07).
3. ✅ Verotusarvolaskenta yhtenä ehjänä kappaleena: `makeAutovero` (`rate`, `estimate`, `oldRate`), `anResolve`, `anP`, `anReg`, `anEst`, `sameCar` → `calc-vero.js` sanasta sanaan (tehty 2026-12-07).
4. Lomakkeen näyttölogiikka: lomakkeen luku, CO₂-lähteen valinta, `forced`-muistin versionvalinta, `buildReport`/`reportHtml` ja tulosten näyttö (jäljellä `calc.js`:ssä).

Jokaisen vaiheen jälkeen: `node scripts/engine-test.mjs` + `node scripts/fetch-listings.mjs --mock` + laskurisivun kokeilu selaimessa.
