# Xauto-data tilanne

Päivitetty: 27.12.2026 klo 14.00 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **27.12.2026 klo 11.39** (80478da).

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
- 27.12.2026 klo 11.39 80478da Kuvien rajaukset päivitetty 2026-12-27 [skip ci]
- 27.12.2026 klo 11.11 3bef23e Ilmoitukset päivitetty 2026-12-27
- 26.12.2026 klo 20.29 24e792c Kuvien rajaukset päivitetty 2026-12-26 [skip ci]
- 26.12.2026 klo 20.01 7ca360d Ilmoitukset päivitetty 2026-12-26
- 26.12.2026 klo 19.51 aea5f23 Merge pull request #123 from ayritys11-svg/claude/kiintiokorjaukset
- 26.12.2026 klo 19.49 06dc45d Säästä lähdekiintiöt push-ajoissa, MarketCheck 490, Powered by Auto.dev -merkki
- 26.12.2026 klo 11.28 8d8a242 Kuvien rajaukset päivitetty 2026-12-26 [skip ci]
- 26.12.2026 klo 11.00 0d4efa4 Ilmoitukset päivitetty 2026-12-26
- 25.12.2026 klo 21.17 5642d42 Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 20.47 f6ed7ac Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 20.44 11a9fe2 Merge pull request #122 from ayritys11-svg/claude/sarjamallit-vero
- 25.12.2026 klo 20.43 3f07d6d Dokumentoi sarja- ja luokkanimien muunnos
- 25.12.2026 klo 20.43 670862b Merge remote-tracking branch 'origin/main' into claude/sarjamallit-vero
- 25.12.2026 klo 20.25 5e0e6be Sarjanimen ehdokas vaatii vähintään 5 päätöstä
- 25.12.2026 klo 20.21 eab634a Sarja- ja luokkanimet Veron mallinimiksi (3-Series -> 320)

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
Raportti päivitetty: 27.12.2026 klo 13.57. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 4 varoitusta · 4 173 autoa sivulla
- A. Sivusto, nopeus ja mobiili: kunnossa
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 27.12.2026 klo 13.59 Ajon epäonnistumisen hälytys: ohitettu (9 s)
- 27.12.2026 klo 13.59 Tilannekuva: käynnissä (8 s)
- 27.12.2026 klo 13.56 AutoVelo 24/7 -syväskanneri: onnistui (3 min 17 s)
- 27.12.2026 klo 13.24 pages build and deployment: onnistui (56 s)
- 27.12.2026 klo 13.24 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 27.12.2026 klo 13.24 Tilannekuva: onnistui (28 s)
- 27.12.2026 klo 13.23 AutoVelo 24/7 -syväskanneri: onnistui (1 min 20 s)
- 27.12.2026 klo 11.39 pages build and deployment: onnistui (59 s)
- 27.12.2026 klo 11.11 pages build and deployment: onnistui (57 s)
- 27.12.2026 klo 11.11 Ajon epäonnistumisen hälytys: ohitettu (1 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
