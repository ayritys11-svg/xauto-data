# Xauto-data tilanne

Päivitetty: 28.12.2026 klo 0.51 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **27.12.2026 klo 21.26** (80a44fe).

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
- 27.12.2026 klo 21.26 80a44fe Kuvien rajaukset päivitetty 2026-12-27 [skip ci]
- 27.12.2026 klo 20.59 08c24b5 Kuvien rajaukset päivitetty 2026-12-27 [skip ci]
- 27.12.2026 klo 20.40 798cbc6 Ilmoitukset päivitetty 2026-12-27
- 27.12.2026 klo 20.30 5a43bcb Merge pull request #126 from ayritys11-svg/kanada-lisaa
- 27.12.2026 klo 20.30 f3ba0af Kanadan ilmoitukset: Toronton seutu ja Lounais-Ontario mukaan
- 27.12.2026 klo 20.27 4439cb1 Kuvien rajaukset päivitetty 2026-12-27 [skip ci]
- 27.12.2026 klo 20.09 3cdaea8 Ilmoitukset päivitetty 2026-12-27
- 27.12.2026 klo 20.00 ec71cad Kuvien rajaukset päivitetty 2026-12-27 [skip ci]
- 27.12.2026 klo 20.00 9df96d3 Ilmoitukset päivitetty 2026-12-27
- 27.12.2026 klo 19.51 d67bb25 Merge pull request #125 from ayritys11-svg/kanada-ilmoitukset
- 27.12.2026 klo 19.50 49a494b Kanadan ilmoitukset Halifaxin ja Montrealin lähialueilta (eBay)
- 27.12.2026 klo 19.33 ace2d14 Ilmoitukset päivitetty 2026-12-27
- 27.12.2026 klo 19.23 200224f Merge pull request #124 from ayritys11-svg/claude/ebay-4x-vrk
- 27.12.2026 klo 19.21 cc96a1f KARTTA: eBay 4 x vrk
- 27.12.2026 klo 19.20 11288b2 eBay-haku 4 kertaa vuorokaudessa (kevyet päiväajot ilman muita kiintiöitä)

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
Raportti päivitetty: 27.12.2026 klo 20.10. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 4 varoitusta · 4 198 autoa sivulla
- A. Sivusto, nopeus ja mobiili: kunnossa
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 28.12.2026 klo 0.50 Tilannekuva: käynnissä (8 s)
- 28.12.2026 klo 0.37 pages build and deployment: onnistui (1 min 6 s)
- 28.12.2026 klo 0.36 Tilannekuva: onnistui (50 s)
- 28.12.2026 klo 0.36 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 28.12.2026 klo 0.35 AutoVelo 24/7 -syväskanneri: onnistui (1 min 12 s)
- 27.12.2026 klo 21.26 pages build and deployment: onnistui (1 min 12 s)
- 27.12.2026 klo 20.59 pages build and deployment: onnistui (1 min 9 s)
- 27.12.2026 klo 20.41 pages build and deployment: onnistui (1 min 2 s)
- 27.12.2026 klo 20.40 Ajon epäonnistumisen hälytys: ohitettu (6 s)
- 27.12.2026 klo 20.40 Ajon epäonnistumisen hälytys: ohitettu (2 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
