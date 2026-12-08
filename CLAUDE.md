# XAUTO-DATA – PROJEKTIN PYSYVÄT SÄÄNNÖT (CLAUDE.md)

## 1. EHDOTTOMAT KIELLOT JA KIINTIÖN SÄÄSTÖ
- **ÄLÄ KOSKAAN** poista, yksinkertaista tai ylikirjoita olemassa olevia laskureita, kaavoja, suodattimia tai näkymiä ilman nimenomaista lupaa.
- **ÄLÄ LUE `data/`-kansion isoja JSON-tiedostoja** (säästää käyttörajaa). Jos tarvitset rakenteen, lue vain tiedoston ensimmäiset 20 riviä.
- **LASKENTAMOOTTORI (`calc.js` + `calc-data.js` + `calc-co2.js` + `calc-vero.js` ↔ `scripts/engine.mjs`):** Yöajo (`scripts/fetch-listings.mjs` → `scripts/engine.mjs`) ajaa selainkoodin ilman selainta rajapinnan `XAUTO_ENGINE()` kautta (`calc-data.js` julkaisee `XAUTO_DATA`:n, `calc-co2.js` `XAUTO_CO2`:n, `calc-vero.js` `XAUTO_VERO`:n). Verotusarvokaavat ovat `calc-vero.js`:ssä, eivät enää `calc.js`:ssä. Älä nimeä näitä uudelleen äläkä poista `set()`-avaimia. `calc-co2.js` ja `calc-vero.js` eivät saa lukea lomaketta eikä DOM:ia: arvot (esim. teho) tulevat parametreina. Uusi moduulitiedosto lisätään sekä `scripts/engine.mjs`:n tiedostolistaan, `calc.js`:n latauslistaan että `.github/workflows/listings.yml`-polkuihin. Aja jokaisen `calc.js`/`calc-data.js`/`calc-co2.js`/`calc-vero.js`-muutoksen jälkeen:
  1. `node scripts/engine-test.mjs` (pitää tulostaa `OK`; vertaa `tests/engine-golden.json`- ja `tests/price-golden.json`-tiedostoihin). Aja sama testi myös `scripts/price.mjs`-, `scripts/mods.mjs`-, `scripts/vehicle-class.mjs`- ja `config/settings.json`-muutosten jälkeen.
  2. `node scripts/fetch-listings.mjs --mock` (yöajon savutesti; aja repon kopiossa, koska kirjoittaa `data/`-kansioon)
  3. Laskurisivu (`calc.html`) selaimessa: Esimerkki-nappi + USA-auto (versionvalinta) ilman konsolivirheitä.
  `--update` golden-tiedostoon vain, kun kaavaa on muutettu käyttäjän luvalla. Huom: tulos riippuu myös `data/`-aineistosta. Jos aineisto on päivittynyt (esim. kuukausittainen Vero-ajo), luo golden ensin uudelleen muuttamattomalla koodilla ja tee vasta sitten koodimuutos.
- Lue aina `KARTTA.md` ennen isoja muutoksia nähdäksesi missä tiedostossa mikäkin toiminto sijaitsee.

## 2. VEROTUSARVO- JA KOKONAISHINTALASKURI
- **Verotusarvo:** Perustuu Suomen yleiseen vähittäismyyntiarvoon: 1) Verohallinnon viimeisen 12 kk päätökset (mallinimet normalisoitu, esim. F-150 / F150), 2) Nettiauto-verrokkien mediaani miinus Verohallinnon pyyntihintavähennys (~5–8 %), 3) suhdeluku harvinaisille USA-malleille. Näytä aina **hintahaarukka (min–max)**, älä yhtä lukua.
- **Merkkialiakset (RAM → DODGE):** Verohallinnon aineistossa RAM-autot ovat merkillä `DODGE` ja mallilla `RAM 1500`/`RAM 2500`. `calc-vero.js`:n `veroNames()` hakee RAM-autolle järjestyksessä RAM "1500" → DODGE "RAM 1500" → DODGE "1500" (`estimate`, `anP`, `sameCar`). Tulos kertoo käytetyn nimen (`vMake`, `vModel`). Uudet merkkialiakset lisätään samaan funktioon.
- **Lisävarusteet:** Huomioi ilmoituksesta poimitut kalliit varusteet (esim. neliveto, kattoluukku, nahat, vetopaketti) verotusarvon laskennassa.
- **Tulli (USA):** 10 % (henkilöautot ja 5-paikkaiset lyhytlavapickupit) tai 22 % (tavara-autot / pickupit, joiden lava > 50 % akselivälistä, ja **aina** N2-pickupit, GVWR-luokan alaraja > 3 500 kg, esim. RAM 2500/3500, F-250/F-350). ALV 25,5 % lasketaan (hinta + rahti + tulli) -summasta.
- **Tulli lasketaan aina ilman alkuperäetuutta (katteen suojaus, Patrik 7.12.2026).** Valmistusmaa: NHTSA vPIC `PlantCountry`, muuten VIN-koodi (1, 4, 5 ja 7F–79 = USA; 2 Kanada, 3 Meksiko, W Saksa …), `scripts/price.mjs` → `madeIn()`. Autolle tallennetaan `manufactured_in_us` ja hintaerittelyyn `rows.made`, `rows.madeSrc`, `rows.usSave`. USA:ssa valmistetun tullirivillä näytetään huomautus EU:n USA-alkuperäetuuskohtelusta (asetus EU 2026/1455: 0 % alkuperätodistuksella ja suoralla kuljetuksella) ja arvioitu säästö (tulli + sen ALV), mutta säästöä ei vähennetä hinnasta. Muille näytetään valmistusmaa ja normaali 10/22 %.
- **Autovero:** CO₂-taulukon mukaan (M1 ja 5-paikkainen N1). Yli 3 500 kg N2-kuorma-autoilla autovero on **0 €**.

## 3. EU-MUUTOSTYÖT JA HINTA-ERITTELY (TARKAT SÄÄNNÖT)
- **Pois laskuista:** ÄLÄ laske mukaan rekisteröinti-/yksittäishyväksyntäkatsastuksen hintaa äläkä sähköautojen (BEV) latausmuutoksia. Poikkeus: "Katsastus ja rekisteröinti" (450 €, `katsastusJaRekisterointi`) näkyy hintaerittelyssä omana rivinään ja kuuluu loppuhintaan (Patrik 7.12.2026).
- **Vaatimustenmukaisuus- ja vastaavuustodistus:** Oletus **180–300 €** (vanhemmat pre-2001: 100–200 €; N2 > 3 500 kg: 250–450 €; viritetyt/muutetut *tuned/lift kit/modified*: +400–1 200 €).
- **EU-valomuutokset (osat + työ):**
  - Edullinen luokka (**400–900 €**): RAM 1500/2500/3500, Ford F-sarja (perus/Lariat), Mustang (2015–2023), Charger/Challenger (2014 ja vanhemmat: 500–900 €), perus-Silverado/Sierra, kaikki pre-2008 USA-autot.
  - Keskiluokka (**900–1 500 €**): Dodge Charger & Challenger (2015–2023 LED-takavalot).
  - Kallis luokka (**1 200–2 500 €**): Full-LED/Matrix-huipputrimmit (*Platinum, King Ranch, Raptor, High Country, Denali*), Corvette, Bronco, Wrangler JL, Mustang 2024+ ja muut tuntemattomat uudet mallit.
- **Nopeudenrajoitin (89 km/h) + todistus:** **450–800 €** vain N2-kuorma-autoille (`GVWR > 3 500 kg`). Muille 0 € (piilota rivi).
- **UI-vaatimus:** Jokainen kuluerä (palvelumaksu, autovero, vastaavuustodistus, valomuutokset, nopeudenrajoitin) on näytettävä hintaerittelyssä **omalla erillisellä rivillään**.
- **Katteen suojaus (ryhmät):** Hintaerittely jaetaan kahteen ryhmään: **Sitovat kiinteät erät** (auton hinta, rahti satamaan, huolinta, palvelumaksu) ja **Viranomais- ja muutostyöarviot** (tulli 10/22 %, ALV 25,5 %, autovero-haarukka, EU-muutostyöt-haarukka, katsastus ja rekisteröinti 450 €, rekisteröintiluokan lisäkulu). Arvioryhmän alla aina huomautus: viranomais- ja korjaamokulut veloitetaan toteutuneen mukaan. Laskenta `scripts/price.mjs` (`grp`), näyttö `listings.js`.
- **Kultainen testipaketti:** `tests/price-golden.json` (15 USA-autoa). Uusia golden-arvoja saa tallentaa vain, kun luvut on tarkistettu käsin näitä sääntöjä vasten.

## 3b. JULKAISUSÄÄNTÖ (MITKÄ AUTOT NÄKYVÄT SIVULLA) – LUKITTU 7.12.2026
- Auto näytetään, jos **vähintään toinen** ehto täyttyy:
  1. **Hinta:** loppuhinta Suomeen tuotuna (`total.mid`, kaikki kulut) **<= Suomen vertailuhinta (`fiPrice`) × 1,15**.
  2. **Harvinaisuus:** mallia / sukupolvea on Suomessa **alle 2 000 kpl** (Traficom M1+N1+N2; sukupolvi `GEN`-taulukosta, muuten koko malli) **tai** Suomen vertailuhintaa ei ole (`noCompare`).
- Syy tallennetaan autolle kenttään `julkaisusyy` (`"halvempi"`, `"max +15 %"`, `"harvinainen < 2 000 kpl"`, `"ei Suomen vertailuhintaa"`) ja käytetty kappalemäärä kenttään `julkaisuKpl`.
- Koodi: `scripts/julkaisu.mjs` (`julkaisuSyy`), kappalemäärä `fetch-listings.mjs` `fleetGen()`, raja-arvot `config/settings.json` → `julkaisu` (`hintaKerroin` 1.15, `harvinainenRaja` 2000). `naytaKaikki` pidetään `false` (true ohittaa säännön, vain vianetsintään). `engine-test.mjs` tarkistaa rajatapaukset ja asetukset.
- Älä muuta raja-arvoja ilman Patrikin lupaa. Facebook-autojen lisärajaus (`fbMax`, `fbMaxSavingPct`, hinnan järkevyys) ja eBayn esisuodatus (huutokauppa, osavaltio, vuosi) pysyvät ennallaan tämän säännön lisäksi.

## 4. HISTORIARAPORTTI (2,00 € SUPER-RAPORTTI)
- **Asiakashinta:** **2,00 €** (kertamaksu, ei tilausansaa). Tukkukulu alle 0,60 € (One Auto API *US Vehicle History Report Lite* + ilmaiset NHTSA vPIC, Recalls, Safety Ratings ja EPA).
- **Ei etukäteishakuja:** Maksullinen API kutsutaan vasta onnistuneen maksun jälkeen (*on-demand*), ja tulos tallennetaan tietokantaan VIN-numerolla (uudelleenostot 0 € API-kululla).

## 4 b. EBAY MOTORS US -LÄHDE
- Haku `scripts/ebay-fetcher.mjs` (`fetchEbay()`), kytkentä `scripts/fetch-listings.mjs`, asetukset `config/settings.json` → `ebay`. Avaimet vain GitHub Secretsistä (`EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`): älä koskaan kirjoita niitä koodiin, lokeihin tai committeihin.
- eBay-autot kulkevat saman `calc()`- ja `price.mjs`-putken läpi; eBay-lähdettä varten ei saa tehdä omia hinta- tai verokaavoja.
- Browse API:n rajat: 10 000 tulosta / haku (siksi pilkonta), `limit` ≤ 200, yksi kategoria / haku, oletuskiintiö 5 000 hakua (+ `getItem`) + 5 000 `getItems`-kutsua / vrk. `getItems` palauttaa näillä avaimilla 403 (vaatii eBayltä erillisen oikeuden), joten tiedot haetaan `getItem`-kutsulla yksi ilmoitus kerrallaan. Älä nosta `ebay.*Max*`-rajoja yli eBayn kiintiön.
- **eBayn käyttöehdot:** eBay-auton ilmoitussivulla näkyy aina alkuperäinen kohdelinkki ("Näytä ilmoitus eBayssa", `ebayUrl`, muodostetaan vain numerosta) ja hinnan päivitysaika (`priceAt`), `listings.js` → `ebayBox()`.
- **Osavaltiorajaus pidetään ennallaan (Patrik 7.12.2026):** eBay-autot noudattavat samaa rajausta kuin muut (`osavaltiot` + `marketcheckOsavaltiot`); `ebay.osavaltiot` jätetään tyhjäksi.
- Testaa muutokset ilman avaimia: `node scripts/ebay-fetcher.mjs --mock` ja `node scripts/fetch-listings.mjs --mock --ebay-mock` (repon kopiossa). Pelkkä `--mock` ei saa muuttua eBayn takia.

## 4 c. NETTIAUTO- JA VERO-AJOT (AUTOMAATTISET, 7.12.2026)
- **Budjetti (Patrik 8.12.2026): enintään 4 € (4,30 $) / kalenterikuukausi Apifyyn yhteensä.** Laskuri `data/nettiauto_state.json` → `usd.<kk>` (`pika`, `taysi`), asetukset `config/nettiauto.json` → `budjetti`. Uusien mallien pikahaulle varattu 2 € (2,15 $) etusijalla; täysi ajo saa käyttää vain varauksen ulkopuolisen osan, enintään 2 € (2,15 $) / ajo. Jokainen Apify-ajo käynnistetään kulukatolla (`maxTotalChargeUsd`), joten katto ei ylity kesken ajon. Kun raha on käytetty, Apifya ei kutsuta ennen seuraavaa kuuta. Älä nosta rajoja ilman Patrikin lupaa.
- **Nettiauto täysi ajo:** `.github/workflows/nettiauto.yml`, cron `15 1 1 * *` = **kerran kuussa**, kuun 1. päivä klo 3.15 Suomen talviaikaa (kesällä 4.15). Hakee kaikki sivun mallit (`tools/fetch-nettiauto.mjs`, Apify `automation_craft/nettiauto-scraper`, `maxItems` 1400 ≈ 2,1 $). Käynnistyy myös, kun `config/nettiauto.json` muuttuu mainissa (sama budjetti).
- **Uusien mallien pikahaku:** joka yö `listings.yml`:ssä ennen ilmoitusten laskentaa (`fetch-nettiauto.mjs --uudet`, ei push-ajoissa, ei kuun 1. päivänä). Vain mallit, joilla ei ole Nettiauto-dataa. Rajat `config/nettiauto.json` → `uudetMallit`: 3 mallia ja 150 autoa / yö, sama malli uudelleen vasta 30 pv päästä.
- **Tuntematon mallinimi** (Nettiauto hylkää koko haun): skripti lyhentää nimen (Ford F-250 Super Duty → Ford F-250) tai poistaa sen ja käynnistää haun uudelleen (enintään `maxHylkays` 15, 0,01 $ / kerta). Hylätyt nimet, kokeillut mallit ja kulutus / kk: `data/nettiauto_state.json`.
- **Apify-tilin oma kuukausiraja (Free-taso 5 $ / laskutuskausi, 8.12.2026):** skripti lukee ennen jokaista ajoa `GET /users/me/limits` ja rajaa kulukaton tilin jäljellä olevaan rahaan. Jos tili on täynnä (403 `platform-feature-disabled` tai ajo ABORTED "maximum usage"), Apifya ei kutsuta eikä uudelleenyritetä; pikahaku ohitetaan (exit 0), täysi ajo päättyy virheeseen ilman datan korvaamista. 4xx-virheitä ei yritetä uudelleen (paitsi 408/429). `nettiauto.yml`:n Tallenna-vaihe ajetaan aina (`if: always()`), jotta kulutus ja hylätyt mallinimet jäävät talteen myös epäonnistuneesta ajosta.
- **Vanha data säilyy aina:** täysi ajo ei korvaa dataa, jos autoja < 50 tai < 50 % edellisestä; pikahaku vain lisää (merge); Apify-virhe → skripti päättyy ennen kirjoitusta; pikahaun virhe ei estä yöajoa (`continue-on-error`).
- **Vero:** `.github/workflows/vero.yml`, cron `40 3 20 * *` = kuun 20. päivä klo 5.40 (talviaika). `tools/fetch-vero.py` hakee kuluvan ja edellisen vuoden taulukot vero.fi:stä, korvaa tiedoston vain jos sha256 muuttui ja lataus + jäsennys onnistuivat. Virhe → mitään ei kirjoiteta, vanhat `data/vero/*.json.gz` säilyvät.

## 5. SKAALAUTUVUUS JA KANSAINVÄLISYYS (500 000+ AUTON VALMIUS)
- Pidä korttilista kevyenä (CDN + 48 auton sivutus) ja hae autot aina yhden selkeän hakufunktion kautta (valmius siirtää tausta myöhemmin Cloudflare D1 -tietokantaan).
- Tallenna jokaiselle autolle lähtömaa (`origin_country`, esim. `US`, `JP`, `DE`, `SE`) tulevia kansainvälisiä lähteitä ja maakohtaisia tulli-/verosääntöjä varten.
