# Velo historiaraportti (palvelinpuoli)

Toimii näin: asiakas painaa autosivulla "Osta historiaraportti" -> Stripe-maksu -> Worker hakee raportin (vasta maksun jälkeen) -> tallentaa VIN:n mukaan -> oma raporttisivu pysyvällä linkillä. Seuraava ostaja samasta autosta ei maksa API-kutsusta.

## Mitä tarvitaan (Patrik tekee tilit, avaimet vain GitHub Secretsiin)
1. Cloudflare-tili (ilmainen) + KV-tietokanta `REPORTS` (id wrangler.toml:iin) + API-token (Workers edit).
2. Stripe-tili: salainen avain (`sk_live_...`) ja webhook (osoite `<worker>/webhook`, tapahtuma `checkout.session.completed`) -> `whsec_...`.
3. Historia-API-tarjoaja: osoite (`PROVIDER_URL`, {VIN} paikalle) ja avain.
4. GitHub Secrets: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PROVIDER_URL, PROVIDER_KEY, LINK_SECRET (mikä tahansa pitkä satunnaisteksti).
5. Aja GitHubissa workflow "Raporttipalvelin". Kopioi Workerin osoite tiedostoon data/report-config.json (`api`) ja aseta `paalla: true`.

Testi ilman maksua: `<worker>/demo` näyttää esimerkkiraportin.

## Tilannekuva (`/tilanne`, 25.12.2026)
`GET <worker>/tilanne` palauttaa julkisen repon `TILANNE.md`:n tekstinä (5 min välimuisti, ei parametreja, ei salaisuuksia). Reitti tulee voimaan vasta, kun Raporttipalvelin-työnkulku ajetaan.

## Wayke-haku (`/wayke`, 16.12.2026)
EU-verrokkien Ruotsin hinnat haetaan Waykesta Workerin kautta (Cloudflaren IP, ei GitHub Actionsin datakeskus-IP). Reitti `GET /wayke?path=<merkki>/<malli>/<vuosi>` vaatii otsakkeen `x-wayke-secret`; hakee vain julkisen `/sok/...`-sivun, noudattaa robots.txt:ää, käyttää tunnistautuvaa User-Agentia (ei selaimeksi tekeytymistä) ja välimuistittaa tuloksen 24 h. 403/429 välitetään sellaisenaan, estoa ei kierretä.
Patrik tekee: (1) GitHub Secrets `WAYKE_SECRET` (pitkä satunnaisteksti) ja `WAYKE_WORKER_URL` (Workerin osoite, esim. `https://velo-raportti.<tili>.workers.dev`), (2) aja Actions -> Raporttipalvelin uudelleen, jotta Worker saa reitin ja salaisuuden. Ilman näitä yöajo hakee suoraan kuten ennen.

## Yhdistelmäraportti (17.12.2026): Vehicle Databases + VINData Malli 2 + NHTSA
Maksullisia lähteitä kutsutaan vasta onnistuneen Stripe-maksun jälkeen (`fulfil` -> `getReport`). Tulos tallennetaan KV:hen avaimella `rep:<VIN>` täsmälleen 90 päivän elinajalla (`expirationTtl: 7776000`, myös `sess:`-avaimet). Uusintaosto samasta VIN:stä 90 pv sisällä = 0 € API-kulu.

| Lähde | Salaisuus | Sisältö |
|---|---|---|
| Vehicle Databases `GET https://api.vehicledatabases.com/auction/{vin}` | `AUCTION_API_KEY` | huutokauppahistoria, vauriokuvat, mittari huutokaupassa |
| VINData Malli 2 (ei NMVTIS:ää) | `VINDATA_API_KEY` + var `VINDATA_URL` | varkaudet, panttaukset, poliisin vahinkotiedot, mittarilukemat, Black Book, tehdasvarusteet |
| Vehicle Databases `GET .../saleshistory/{vin}` (Sales History) | sama `AUCTION_API_KEY` | myyntihistoria: päivä, tila, myyjätyyppi, paikka, mittari, jälleenmyynti- ja korjausarvio, vauriot, kuvat (`SALES_HISTORY=false` sammuttaa) |
| Vehicle Databases Stolen Check (`STOLEN_URL`) | sama `AUCTION_API_KEY` | `data[].possible_stolen`, `location`, `date` -> Varkaudet-osio; päällä vain kun VINData ei ole käytössä (`STOLEN_CHECK` = `auto`/`true`/`false`) |
| NHTSA (ilmainen) | ei | `recalls/recallsByVehicle`, `SafetyRatings` |

Toimii jo pelkällä `AUCTION_API_KEY`:llä (VINData-osio näkyy raportissa "ei käytössä"). Ilman kumpaakaan maksullista lähdettä `/checkout` palauttaa 503, eli pelkkää NHTSA-raporttia ei myydä. Jos kaikki lähteet kaatuvat maksun jälkeen, maksu hyvitetään automaattisesti.

Raportissa: "Tiedot: VINData, Vehicle Databases & NHTSA" (ei NMVTIS-logoa eikä -mainintaa tietolähteenä), linkki alkuperäiseen englanninkieliseen aineistoon (`/o/<token>`, tarjoajien vastaukset sellaisinaan, henkilötiedot poistettu) ja tarjoajan oma raporttilinkki, jos vastauksessa on `report_url` / `pdf_url`. Omistajien nimiä ja osoitteita ei tallenneta (`scrub`).

### Vehicle Databasen kentät (17.12.2026, dokumentaation mukaan)
`/auction/{vin}` -vastauksen `data[]`: `price`, `sale status`, `lot-number`, `images[]`; ryhmät `car-features` (`Has_Keys`, `Runs_Drives`, `Engine_Starts`), `title-and-condition` (`Title Type`, `Title Description`, `Primary Damage`, `Secondary Damage`), `technical-specs` (`Odometer`, `Estimated Repair Cost`, `Avg. Estimated Retail Value`, `Damage Ratio`), `sale-date-location` (`Seller Type`, `Auction Date`, `Location`). Avaimet luetaan normalisoiden (`fld`/`grp`/`gf`), joten kirjoitusasun vaihtelu (välilyönti, viiva, alaviiva, kirjainkoko) ei haittaa. Kuvien URL:n `Expires`-aikaleima (unix-sekunnit) tallennetaan (`images[].exp`); raporttia katsottaessa vanhentunut kuva korvataan tekstillä "kuva vanhentunut", ja voimassa olevien viereen tulee huomautus rajallisesta voimassaolosta. Kuvia ei kopioida omaan tallennustilaan (kuvalinkit voivat siis vanhentua, vaikka raportti säilyy 90 pv). Sales History: `data.sales_history[].data` (`sale_date`, `sale_status`, `seller_type`, `odometer_mi/km`, `listing_price.{price,retail_value,repair_cost}`, `images`, `city/state/country` ...); samat rivit yhdistetään.

### Tarkistamattomat oletukset (ei voitu varmistaa ilman avaimia / dokumentaatiota)
- Vehicle Databases: endpoint `/auction/{vin}` on tuotesivun mukainen; otsake `x-authkey` on saman valmistajan Sales History -dokumentaation mukainen, Auction-dokumentaatiosivu ei auennut. Vastauksen kenttänimet (`sale_date`, `primary_damage`, `images`, `odometer_mi`, `repair_cost` ...) ovat osin arvauksia ja luetaan usealla vaihtoehtonimellä. Sivu ei nimeä Copartia eikä IAAI:ta, vaan "salvage, insurance and dealer auctions across North America".
- Stolen Check -osoite: viestissä annettu osoite (`https://vehicledatabases.com{vin}`) oli puutteellinen, joten oletus `https://api.vehicledatabases.com/stolen-check/{VIN}` on arvaus; korjaa `STOLEN_URL` (wrangler.toml) tarvittaessa. Sama `x-authkey`-otsake on oletus. Kenttänimet `possible_stolen`, `location`, `date` ovat Patrikin antamat. Jokainen lisähaku (stolen, saleshistory) voi kuluttaa Vehicle Databasen krediitin per raportti: tarkista hinnoittelu ennen päällekytkentää.
- VINData: julkista endpointia, autentikointia tai kenttänimiä (`active_thefts`, `open_liens` ...) ei löytynyt (apiary-dokumentaatio ei auennut). Kentät on nimetty Patrikin antamien nimien mukaan ja luetaan vaihtoehtonimillä; osoite on tyhjä var `VINDATA_URL`, ja `Authorization: Bearer` + `x-api-key` ovat oletuksia. Tarkista VINDatan kehittäjädokumentaatiosta ennen kuin asetat `VINDATA_URL`:n.
- VINDatan käyttöehdot: jälleenmyynti ja uudelleenjako kielletty ilman kirjallista lupaa, joten raporttien myynti asiakkaille vaatii VINDatan API-/jälleenmyyntisopimuksen. Tämän tarkistaa Patrik.
- Testi: `node scripts/report-test.mjs` (mockit; ei kutsu oikeita rajapintoja).
