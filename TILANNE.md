# Xauto-data tilanne

Päivitetty: 23.12.2026 klo 21.16 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **23.12.2026 klo 19.39** (7a7ec07).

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
- 23.12.2026 klo 19.39 7a7ec07 Kuvien rajaukset päivitetty 2026-12-23 [skip ci]
- 23.12.2026 klo 19.08 d3a9c75 Kuvien rajaukset päivitetty 2026-12-23 [skip ci]
- 23.12.2026 klo 18.57 9fde322 Merge pull request #110 from ayritys11-svg/claude/sahkopostit-2312
- 23.12.2026 klo 18.56 bd5f7f7 SAHKOPOSTIT: Apify-kiintiö uusiutui
- 23.12.2026 klo 18.51 836d1e7 Ilmoitukset päivitetty 2026-12-23
- 23.12.2026 klo 18.41 ee54aa0 Ilmoitukset päivitetty 2026-12-23
- 23.12.2026 klo 18.40 1c8bc59 Merge pull request #109 from ayritys11-svg/claude/ei-ikapoistoa-s14-s18
- 23.12.2026 klo 18.39 68f311a Kumoa ikäpiilotus, älä poista autoa iän perusteella; S-18 kortille; S-14 hälytys; UKK-lin…
- 23.12.2026 klo 18.33 278c7e4 Merge pull request #108 from ayritys11-svg/km-ristiintarkistus
- 23.12.2026 klo 18.32 90e2908 Yhdistä main
- 23.12.2026 klo 18.30 40934ab Matalan mittarilukeman ristiintarkistus (alle 2 000 km)
- 23.12.2026 klo 18.26 3a81991 Merge pull request #107 from ayritys11-svg/claude/issue44-korjaukset-ab
- 23.12.2026 klo 18.23 3fef5d3 Historiaraportin hinta 12,90 € (data/report-config.json)
- 23.12.2026 klo 18.22 06a5909 Issue #44 A ja B: kevyt julkaisuhaara, listauksen piilotukset, historiaraportti 12,90 €
- 23.12.2026 klo 5.47 6e23ca5 Kuvien rajaukset päivitetty 2026-12-23 [skip ci]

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
Raportti päivitetty: 23.12.2026 klo 21.13. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 0 kriittistä · 5 varoitusta · 4 084 autoa sivulla
- A. Sivusto, nopeus ja mobiili: 1 varoitusta
- B. Autokannan poikkeamavahti: 3 varoitusta
- C. Viranomais- ja lähdevahti: 1 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 23.12.2026 klo 21.15 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 23.12.2026 klo 21.15 Tilannekuva: käynnissä (8 s)
- 23.12.2026 klo 21.12 AutoVelo 24/7 -syväskanneri: onnistui (3 min 6 s)
- 23.12.2026 klo 20.08 pages build and deployment: onnistui (1 min 8 s)
- 23.12.2026 klo 20.07 Tilannekuva: onnistui (37 s)
- 23.12.2026 klo 20.07 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 23.12.2026 klo 20.06 AutoVelo 24/7 -syväskanneri: onnistui (1 min 2 s)
- 23.12.2026 klo 19.39 pages build and deployment: onnistui (1 min 7 s)
- 23.12.2026 klo 19.09 pages build and deployment: onnistui (1 min 3 s)
- 23.12.2026 klo 18.58 pages build and deployment: onnistui (1 min 23 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
