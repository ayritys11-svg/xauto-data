# Xauto-data tilanne

Päivitetty: 25.12.2026 klo 13.15 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **25.12.2026 klo 13.14** (5d3a345).

## Sähköpostiseuranta ja kumppanivastaukset
Tarkistettu 23.12.2026. Julkinen repo: ei henkilöitä, osoitteita, tilinumeroita, avaimia eikä laskutietoja. `build-tilannekuva.mjs` liittää tämän tiedoston TILANNE.md:hen.

### Valittu historiaraporttien toimittaja: Vehicle Databases (Patrik 23.12.2026)
- Vehicle History API: NMVTIS-tiedot (salvage, junk / total loss, title-merkinnät) saatavuuden mukaan sekä huutokauppatiedot ja -kuvat.
- Hinta 20 % alennuksella: 100 kpl **4,00 $/kpl** (400 $ ennakkoon), 1 000 kpl 2,80 $, 10 000 kpl 1,60 $. Ei kuukausimaksua eikä minimiä, krediitit eivät vanhene.
- Jälleenmyynti kuluttajille ja tallennus omaan tietokantaan: toimittaja on kirjallisesti vahvistanut voivansa myöntää nämä **kaupallisella sopimuksella**. Sopimusta ei ole vielä saatu eikä allekirjoitettu.
- Ilmaiset 100 kokeilukrediittiä eivät koske Vehicle History API:a; erilliset testikrediitit luvattu.
- Asiakashinta 12,90 €.

### Meiltä odotetut toimet
- **Vehicle Databases:** odotetaan testikrediittejä ja sopimusluonnosta (pyydetty 23.12.). Tarkista sopimuksen jälleenmyynti- ja tallennusehdot ennen 400 $ ostoa.
- **Koodi:** Worker hakee nyt Auction History -päätepistettä, ei Vehicle History Reportia. Vaihdettava ennen myynnin avaamista.
- **VINData:** muistutus lähetetty 23.12.; ei uutta vastausta. Ei enää ensisijainen.
- **West Coast Shipping:** B2B-rahtihinnaston pyyntö lähetetty 23.12., ei vastausta.
- **Valopajat ja katsastuskumppanit:** yhteistyötarjous lähetetty 23.12., ei vastauksia.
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
- 25.12.2026 klo 13.14 5d3a345 Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 13.05 37ddc2b Merge pull request #114 from ayritys11-svg/claude/km-vahvistamaton
- 25.12.2026 klo 13.05 95d7086 Epäuskottavat mittarilukemat Vahvistamaton-tilaan
- 25.12.2026 klo 11.46 eb5e6f3 Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 11.16 75c59c9 Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 10.33 919b49c Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 10.04 767c15b Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 9.48 7c5b829 Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 9.39 a39fe2f Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 9.36 fb10fa9 Merge pull request #113 from ayritys11-svg/claude/sama-malli-kaikki
- 25.12.2026 klo 9.36 8aa01be Sama malli: BMW-sarjat, 4MATIC, MERCEDES-AMG ja puuttuva versio
- 25.12.2026 klo 9.28 6f09a98 Merge pull request #112 from ayritys11-svg/fix-luokkamallit-versio
- 25.12.2026 klo 9.28 33815c6 Luokkamallien versiotunnistus: E350-muoto ja BMW-sarjat
- 25.12.2026 klo 9.20 e89a9f1 Merge pull request #111 from ayritys11-svg/fix-e63-sama-malli
- 25.12.2026 klo 9.19 5b171b6 Korjaa luokkamallien (E-Class) versiotunnistus: E63 ei enää laske koko E-sarjaa

## Asetukset
- Palvelumaksu 1500 €, huolinta 150 €, katsastus ja rekisteröinti 450 €, ALV 25.5 %
- Julkaisusääntö: hinta <= vertailu × 1.15 tai alle 2000 kpl Suomessa; näytäKaikki POIS
- USA-tulli 0 % alkuperätodistuksella: PÄÄLLÄ; varakurssi USD→EUR 1.0979
- Tullin kuukausikurssi: 2026-12 = 1.0968
- Historiaraportti: hinta 12.9 €, palvelin POIS; hintavahti POIS
- CarSpecsAPI-haku POIS; sivusto julkaistu (audit-botti) POIS

## Taulukot
- Kokonaismassataulukko (config/kokonaismassa.json): 106 riviä; vahvistettu-luokka 85, vahvistettu-patrik 21
- RoRo-mitat (config/roro-mitat.json): 54 riviä, tarkistettu: kyllä

## 24/7 Tuomioistuin-raportti (Issue #44)
Raportti päivitetty: 25.12.2026 klo 01.40. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 4 varoitusta · 4 069 autoa sivulla
- A. Sivusto, nopeus ja mobiili: kunnossa
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 25.12.2026 klo 13.14 Ajon epäonnistumisen hälytys: ohitettu (2 s)
- 25.12.2026 klo 13.14 Kuvien rajaus: käynnissä (6 s)
- 25.12.2026 klo 13.14 Hintavahti: onnistui (22 s)
- 25.12.2026 klo 13.14 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 25.12.2026 klo 13.14 Tilannekuva: käynnissä (8 s)
- 25.12.2026 klo 13.14 pages build and deployment: käynnissä (8 s)
- 25.12.2026 klo 13.07 Ajon epäonnistumisen hälytys: ohitettu (7 s)
- 25.12.2026 klo 13.06 pages build and deployment: onnistui (1 min 25 s)
- 25.12.2026 klo 13.05 Julkaise sivustolle: onnistui (1 min 6 s)
- 25.12.2026 klo 13.05 Autoilmoitukset: onnistui (8 min 37 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
