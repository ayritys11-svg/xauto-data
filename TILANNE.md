# Xauto-data tilanne

Päivitetty: 30.12.2026 klo 15.03 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **30.12.2026 klo 12.08** (abc2260).

## Sähköpostiseuranta ja kumppanivastaukset
Tarkistettu 25.12.2026 iltapäivä, kaikki lähettäjät (ei uusia vastauksia 23.12. jälkeen). Julkinen repo: ei henkilöitä, osoitteita, tilinumeroita, avaimia eikä laskutietoja. `build-tilannekuva.mjs` liittää tämän tiedoston TILANNE.md:hen.

### Valittu historiaraporttien toimittaja: Vehicle Databases (Patrik 23.12.2026)
- Vehicle History API: NMVTIS-tiedot (salvage, junk / total loss, title-merkinnät) saatavuuden mukaan sekä huutokauppatiedot ja -kuvat.
- Hinta 20 % alennuksella: 100 kpl **4,00 $/kpl** (400 $ ennakkoon), 1 000 kpl 2,80 $, 10 000 kpl 1,60 $. Ei kuukausimaksua eikä minimiä, krediitit eivät vanhene.
- Jälleenmyynti kuluttajille ja tallennus omaan tietokantaan: toimittaja on kirjallisesti vahvistanut voivansa myöntää nämä **kaupallisella sopimuksella**. Sopimusta ei ole vielä saatu eikä allekirjoitettu.
- Ilmaiset 100 kokeilukrediittiä eivät koske Vehicle History API:a; erilliset testikrediitit luvattu.
- Asiakashinta 5,90 € sis. ALV (Patrik 25.12.2026); malli Vehicle History API, 1 krediitti / raportti. Kate noin 0,71 € / raportti 100 kpl:n paketilla.

### Meiltä odotetut toimet
- **Vehicle Databases:** odotetaan testikrediittejä ja sopimusluonnosta (pyydetty 23.12.). Tarkista sopimuksen jälleenmyynti- ja tallennusehdot ennen 400 $ ostoa.
- **Koodi:** Worker hakee nyt Auction History -päätepistettä, ei Vehicle History Reportia. Vaihdettava ennen myynnin avaamista.
- **VINData:** muistutus lähetetty 23.12.; ei uutta vastausta. Ei enää ensisijainen.
- **West Coast Shipping:** B2B-rahtihinnaston pyyntö lähetetty 23.12., ei vastausta.
- **Valopajat ja katsastuskumppanit:** yhteistyötarjous lähetetty 23.12., ei vastauksia.
- **Rahti- ja huolintaliikkeet (Suomi ja ulkomaat):** yhteistyökyselyt lähetetty 23.12., ei vastauksia.
- **Apify:** ilmainen 5 $ -kuukausikiintiö uusiutui 23.12., joten Facebook- ja Nettiauto-haut voivat taas hakea autoja.
- **Puhelinnumero (Twilio):** viranomaisasiakirjat hyväksytty 23.12.; liitä hyväksytty nippu numeroon.
- **API-avaimet ja tunnukset:** vain GitHub Secretsiin, ei sähköpostiin eikä tiedostoihin.

### GitHub
- npm_and_yarn-virhe korjattu 22.12. (juureen lisätty `package.json`). Issue #44 näyttää vanhaa ajoa, kunnes se poistuu ajolistalta.

### Hyödyt
- Ei kiinteitä kuluja, NMVTIS ja huutokauppakuvat samalta toimittajalta, tallennus sallittavissa (uusintaosto ilman uutta API-kulua).

### Riskit
- 400 $ sitoutuu ennakkoon ennen ensimmäistäkään myyntiä.
- Sopimus puuttuu: oikeuksia ei ole vielä myönnetty.
- Koodin lisähaut (Sales History, Stolen Check) voivat kuluttaa lisäkrediittejä ja syödä katteen.

## 15 tuoreinta committia
- 30.12.2026 klo 12.08 abc2260 Kuvien rajaukset päivitetty 2026-12-30 [skip ci]
- 30.12.2026 klo 11.39 c7da7e0 Ilmoitukset päivitetty 2026-12-30
- 30.12.2026 klo 4.03 d0e3d13 Kuvien rajaukset päivitetty 2026-12-30 [skip ci]
- 30.12.2026 klo 3.35 823466d Ilmoitukset päivitetty 2026-12-30
- 29.12.2026 klo 19.15 3d74879 Kuvien rajaukset päivitetty 2026-12-29 [skip ci]
- 29.12.2026 klo 18.47 03fe69e Ilmoitukset päivitetty 2026-12-29
- 29.12.2026 klo 12.22 c41a716 Kuvien rajaukset päivitetty 2026-12-29 [skip ci]
- 29.12.2026 klo 11.54 013b25b Ilmoitukset päivitetty 2026-12-29
- 29.12.2026 klo 5.48 1fe665e Kuvien rajaukset päivitetty 2026-12-29 [skip ci]
- 29.12.2026 klo 5.19 398adaf Ilmoitukset päivitetty 2026-12-29
- 28.12.2026 klo 21.53 3325595 Kuvien rajaukset päivitetty 2026-12-28 [skip ci]
- 28.12.2026 klo 21.24 8851865 Ilmoitukset päivitetty 2026-12-28
- 28.12.2026 klo 16.09 d5ac29b Facebook Marketplace -autot 2026-12-28 [skip ci]
- 28.12.2026 klo 12.35 8df752e Kuvien rajaukset päivitetty 2026-12-28 [skip ci]
- 28.12.2026 klo 12.05 bd2c5aa Ilmoitukset päivitetty 2026-12-28

## Asetukset
- Palvelumaksu 1500 €, huolinta 150 €, katsastus ja rekisteröinti 450 €, ALV 25.5 %
- Julkaisusääntö: hinta <= vertailu × 1.15 tai alle 2000 kpl Suomessa; näytäKaikki POIS
- USA-tulli 0 % alkuperätodistuksella: PÄÄLLÄ; varakurssi USD→EUR 1.0979
- Tullin kuukausikurssi: 2026-12 = 1.0968
- Historiaraportti: hinta 5.9 €, palvelin POIS; hintavahti POIS
- CarSpecsAPI-haku POIS; sivusto julkaistu (audit-botti) POIS

## Taulukot
- Kokonaismassataulukko (config/kokonaismassa.json): 106 riviä; vahvistettu-luokka 85, vahvistettu-patrik 21
- RoRo-mitat (config/roro-mitat.json): 54 riviä, tarkistettu: kyllä

## 24/7 Tuomioistuin-raportti (Issue #44)
Raportti päivitetty: 30.12.2026 klo 15.00. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 5 varoitusta · 4 218 autoa sivulla
- A. Sivusto, nopeus ja mobiili: kunnossa
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: 1 varoitusta

## Viimeisimmät ajot
- 30.12.2026 klo 15.02 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 30.12.2026 klo 15.02 Tilannekuva: käynnissä (16 s)
- 30.12.2026 klo 14.59 AutoVelo 24/7 -syväskanneri: onnistui (3 min 6 s)
- 30.12.2026 klo 14.12 pages build and deployment: onnistui (1 min 25 s)
- 30.12.2026 klo 14.11 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 30.12.2026 klo 14.11 Tilannekuva: onnistui (55 s)
- 30.12.2026 klo 14.09 AutoVelo 24/7 -syväskanneri: onnistui (1 min 34 s)
- 30.12.2026 klo 12.08 pages build and deployment: onnistui (1 min 11 s)
- 30.12.2026 klo 11.39 pages build and deployment: onnistui (1 min 17 s)
- 30.12.2026 klo 11.39 Ajon epäonnistumisen hälytys: ohitettu (1 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
