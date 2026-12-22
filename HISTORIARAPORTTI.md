# Historiaraportti (yhdistelmä, 17.12.2026)

Tila: koodattu, EI päällä (`data/report-config.json` `paalla: false`). Ei testattu oikeilla rajapinnoilla (ei avaimia); mock-testi `node scripts/report-test.mjs`.

## Mitä raportti sisältää
- Vehicle Databases: huutokauppahistoria, vauriokuvat, mittarilukema ennen korjausta (`AUCTION_API_KEY`).
- Vehicle Databases Auction History kentät dokumentaation mukaan (hinta, tila, erä, avaimet / ajokelpoisuus / moottori käynnistyy, title ja vauriot, korjausarvio, jälleenmyyntiarvo, vauriosuhde, myyjätyyppi, päivä, paikka, kuvat). Kuvalinkeillä on `Expires`; vanhentunut kuva näytetään huomautuksena.
- Vehicle Databases Sales History (`/saleshistory/{vin}`, sama avain, `SALES_HISTORY`) ja Stolen Check (`possible_stolen`, `location`, `date`, `STOLEN_CHECK`; päällä vain kun VINData ei ole käytössä, ettei krediitti kulu tuplana).
- VINData Malli 2 (ei NMVTIS:ää): varkaudet, panttaukset, poliisin vahinkotiedot, mittarilukemat, Black Book -arvokorjaus, tehdasvarusteet (`VINDATA_API_KEY` + `VINDATA_URL`).
- NHTSA (ilmainen): avoimet takaisinkutsut, törmäystestitähdet.

## Säännöt
- Maksullisia lähteitä kutsutaan vasta onnistuneen Stripe-maksun jälkeen.
- KV-tallennus 90 päivää (`expirationTtl: 7776000`). Uusintaosto sen aikana ei maksa API-kulua.
- Raportissa "Tiedot: VINData, Vehicle Databases & NHTSA", ei NMVTIS-logoa, linkki englanninkieliseen alkuperäisaineistoon.
- Omistajien nimiä ja osoitteita ei tallenneta.

## Hyödyt
- Yksi raportti kolmesta lähteestä; huutokauppakuvat ja mittari ennen korjausta paljastavat piilovauriot ja mittarimanipuloinnin.
- Toimii jo pelkällä Vehicle Databases -avaimella; osittainen epäonnistuminen näkyy raportissa eikä kaada koko raporttia.
- Uusintaostot 90 pv sisällä 0 € API-kululla; maksu hyvitetään automaattisesti, jos mikään lähde ei vastaa.

- Tarkempi huutokauppa-, kunto- ja myyntihistoria: ostaja näkee korjausarvion, avaimet, ajokelpoisuuden ja vauriosuhteen; varkausmerkintä jo ennen VINDataa.

## Haitat ja riskit
- **Lisäkulut ja lisäkutsut (17.12.):** Stolen Check ja Sales History ovat omia kutsujaan, ja kukin voi kuluttaa krediitin raporttia kohti; kate heikkenee, kunnes hinnat on tarkistettu (`STOLEN_CHECK` / `SALES_HISTORY` sammuttavat). Stolen Checkin osoite on arvaus (annettu osoite oli puutteellinen).
- **Kuvat vanhenevat:** linkit eivät ole pysyviä, joten 90 pv tallennetussa raportissa kuvat voivat olla jo poissa; kuvia ei kopioida omaan tallennustilaan (kulu, tekijänoikeus, tilan kasvu).
- **Ehdot:** kuvien ja datan uudelleenjakoa Vehicle Databasen ehdoissa ei ole tarkistettu.
- **Kulut:** Vehicle Databasen ja VINDatan kutsukohtaisia hintoja ei ole julkaistu, joten "nollakate" ei ole varmistettu. Hinta on ristiriidassa: CLAUDE.md 2,00 € vs koodi 4,90 €.
- **Riippuvuus ulkopuolisista:** kolme palvelua; kenttänimet ja VINDatan osoite/autentikointi ovat tarkistamatta, ja muutos tarjoajan päässä rikkoo osion. Vehicle Databasen sivu ei nimeä Copartia eikä IAAI:ta lähteenä.
- **Lisenssi:** VINDatan käyttöehdot kieltävät jälleenmyynnin ja uudelleenjaon ilman kirjallista lupaa; raportin myynti vaatii API-/jälleenmyyntisopimuksen. Vehicle Databasen ehdot tarkistamatta.
- **Tietosuoja/GDPR:** VIN, huutokauppakuvat ja maksutunniste tallentuvat 90 pv (EU:n ulkopuolinen käsittely, Stripe/Cloudflare/tarjoajat); henkilötietokentät poistetaan, mutta tietosuojaseloste ja 14 pv peruutusoikeuden luopumisteksti täytyy tarkistaa. Alkuperäisaineisto tallennetaan siivottuna.
- **Täydellisyys:** ilman NMVTIS:ää title-/lunastusmerkinnät voivat puuttua; "ei merkintöjä" koskee vain mukana olleita lähteitä. NHTSA-takaisinkutsut haetaan mallin, ei yksittäisen VIN:n mukaan.
- **Ylläpito:** kolme avainta/ehtoa seurattavana; raporttipohja suomeksi, tarjoajan teksti englanniksi.

## Toimittajavastaukset 17.12.2026
VINDatan ehdot (ilman NMVTIS:ää ei title- eikä lunastustietoja, 90 pv käyttöoikeus, ei white labelia eikä erillistä omaa raporttia): katso `SAHKOPOSTIT.md`. Ne on sovitettava tähän suunnitelmaan ennen raportin päälle kytkemistä.
