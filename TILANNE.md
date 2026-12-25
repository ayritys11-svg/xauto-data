# Xauto-data tilanne

Päivitetty: 25.12.2026 klo 17.04 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **25.12.2026 klo 17.04** (eb24d2d).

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
- 25.12.2026 klo 17.04 eb24d2d Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 17.01 d8dc4d5 Merge pull request #119 from ayritys11-svg/vanhat-autot-toteutuneet-prosentit
- 25.12.2026 klo 17.00 85065a5 Ennen 2008 autot: Veron toteutuneet veroprosentit + sokkotesti
- 25.12.2026 klo 16.47 6b4b1c4 Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 16.47 c08aaa1 Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 16.44 ec9ce69 Merge pull request #118 from ayritys11-svg/tarkkuus-tuoreet-paatokset
- 25.12.2026 klo 16.43 5a5fbc2 Tarkkuus: tuoreet Veron päätökset ensin + takaisintesti
- 25.12.2026 klo 16.15 4e9afb6 Kuvien rajaukset päivitetty 2026-12-25 [skip ci]
- 25.12.2026 klo 15.57 51b2c2e Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 15.52 097bfeb Ilmoitukset päivitetty 2026-12-25
- 25.12.2026 klo 15.49 cc76851 Merge pull request #117 from ayritys11-svg/automaatiot-wp-julkaisu
- 25.12.2026 klo 15.49 2cf2d15 Automaatiot: sähköpostirutiini, WordPress-julkaisu, Worker /tilanne
- 25.12.2026 klo 15.44 6d29fee Merge pull request #116 from ayritys11-svg/claude/s11-s02-aikajana-korko
- 25.12.2026 klo 15.44 eced2ec S-11: 4-vaiheinen tuontiaikajana; S-02: esimerkkikorko 6,9 %, todellinen vuosikorko ja la…
- 25.12.2026 klo 15.43 aebc29b Ilmoitukset päivitetty 2026-12-25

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
Raportti päivitetty: 25.12.2026 klo 14.28. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 5 varoitusta · 4 183 autoa sivulla
- A. Sivusto, nopeus ja mobiili: 1 varoitusta
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 25.12.2026 klo 17.04 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 25.12.2026 klo 17.04 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 25.12.2026 klo 17.04 Hintavahti: onnistui (23 s)
- 25.12.2026 klo 17.04 Kuvien rajaus: pending (1 s)
- 25.12.2026 klo 17.04 Tilannekuva: käynnissä (20 s)
- 25.12.2026 klo 17.04 pages build and deployment: waiting (44 s)
- 25.12.2026 klo 17.03 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 25.12.2026 klo 17.01 pages build and deployment: onnistui (1 min 14 s)
- 25.12.2026 klo 17.01 Julkaise WordPress-sivut: EPÄONNISTUI (18 s) ← julkaise: Päivitä sivut
- 25.12.2026 klo 17.01 Autoilmoitukset: onnistui (2 min 52 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
