# Xauto-data tilanne

Päivitetty: 1.1.2027 klo 15.55 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **1.1.2027 klo 15.39** (6de2fca).

## Sähköpostiseuranta ja kumppanivastaukset
Tarkistettu 1.1.2027, kaikki lähettäjät (kaksi uutta vastausta 28.12.). Julkinen repo: ei henkilöitä, osoitteita, tilinumeroita, avaimia eikä laskutietoja. `build-tilannekuva.mjs` liittää tämän tiedoston TILANNE.md:hen.

### Valittu historiaraporttien toimittaja: Vehicle Databases (Patrik 23.12.2026)
- Vehicle History API: NMVTIS-tiedot (salvage, junk / total loss, title-merkinnät) saatavuuden mukaan sekä huutokauppatiedot ja -kuvat.
- Hinta 20 % alennuksella: 100 kpl **4,00 $/kpl** (400 $ ennakkoon), 1 000 kpl 2,80 $, 10 000 kpl 1,60 $. Ei kuukausimaksua eikä minimiä, krediitit eivät vanhene.
- Jälleenmyynti kuluttajille ja tallennus omaan tietokantaan: toimittaja on kirjallisesti vahvistanut voivansa myöntää nämä **kaupallisella sopimuksella**. Sopimusta ei ole vielä saatu eikä allekirjoitettu.
- Ilmaiset 100 kokeilukrediittiä eivät koske Vehicle History API:a; erilliset testikrediitit luvattu.
- Asiakashinta 5,90 € sis. ALV (Patrik 25.12.2026); malli Vehicle History API, 1 krediitti / raportti. Kate noin 0,71 € / raportti 100 kpl:n paketilla.

### Meiltä odotetut toimet
- **Vehicle Databases:** odotetaan testikrediittejä ja sopimusluonnosta (pyydetty 23.12.). Tarkista sopimuksen jälleenmyynti- ja tallennusehdot ennen 400 $ ostoa.
- **Koodi:** Worker hakee nyt Auction History -päätepistettä, ei Vehicle History Reportia. Vaihdettava ennen myynnin avaamista.
- **VINData (vastaus 28.12.):** antoi hinnaston ja kysyy, käännetäänkö raportti ja myydäänkö sitä muiden palvelujen osana. Täysi raportti NMVTIS-tiedoilla vain, jos se kuuluu muuhun palveluun (esim. tarkastus tai rekisteröinti). Hinnat ovat sähköpostissa (viesti merkitty luottamukselliseksi). Vastattava.
- **West Coast Shipping:** B2B-rahtihinnaston pyyntö lähetetty 23.12., ei vastausta.
- **Valopajat ja katsastuskumppanit:** yhteistyötarjous lähetetty 23.12., ei vastauksia.
- **Rahti- ja huolintaliikkeet (Suomi ja ulkomaat):** yhteistyökyselyt lähetetty 23.12. Yksi USA:n vientiliike vastasi 28.12. ja pyytää soittamaan WhatsAppissa; hintoja ei vielä ole.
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
- 1.1.2027 klo 15.39 6de2fca Facebook Marketplace -autot 2027-01-01 [skip ci]
- 1.1.2027 klo 13.06 d26064b Kuvien rajaukset päivitetty 2027-01-01 [skip ci]
- 1.1.2027 klo 12.38 175469b Kuvien rajaukset päivitetty 2027-01-01 [skip ci]
- 1.1.2027 klo 12.26 0054855 Ilmoitukset päivitetty 2027-01-01
- 1.1.2027 klo 12.17 64f30ea Merge pull request #129 from ayritys11-svg/kanada-ram
- 1.1.2027 klo 12.17 500c3f4 MarketCheck Kanada: Ram-haut oikealla mallinimellä (Ram 1500 / Ram 2500)
- 1.1.2027 klo 12.05 aa641f5 Ilmoitukset päivitetty 2027-01-01
- 1.1.2027 klo 10.46 c49732f Kuvien rajaukset päivitetty 2027-01-01 [skip ci]
- 1.1.2027 klo 10.19 4ecf776 Ilmoitukset päivitetty 2027-01-01
- 1.1.2027 klo 10.06 3502c10 Merge pull request #128 from ayritys11-svg/kanada-marketcheck
- 1.1.2027 klo 10.06 f8ae594 Kanadan autot myös MarketCheckistä (ilmaiskiintiö, 100 kutsua/kk)
- 1.1.2027 klo 4.36 336e317 Kuvien rajaukset päivitetty 2027-01-01 [skip ci]
- 1.1.2027 klo 4.13 c9e1d15 Nettiauto-hinnat 2027-01-01 [skip ci]
- 1.1.2027 klo 4.09 25f3a00 Kuvien rajaukset päivitetty 2027-01-01 [skip ci]
- 1.1.2027 klo 3.49 ad7083d Ilmoitukset päivitetty 2027-01-01

## Asetukset
- Palvelumaksu 1500 €, huolinta 150 €, katsastus ja rekisteröinti 450 €, ALV 25.5 %
- Julkaisusääntö: hinta <= vertailu × 1.15 tai alle 2000 kpl Suomessa; näytäKaikki POIS
- USA-tulli 0 % alkuperätodistuksella: PÄÄLLÄ; varakurssi USD→EUR 1.0979
- Tullin kuukausikurssi: 2027-01 = 1.0678
- Historiaraportti: hinta 5.9 €, palvelin POIS; hintavahti POIS
- CarSpecsAPI-haku POIS; sivusto julkaistu (audit-botti) POIS

## Taulukot
- Kokonaismassataulukko (config/kokonaismassa.json): 106 riviä; vahvistettu-luokka 85, vahvistettu-patrik 21
- RoRo-mitat (config/roro-mitat.json): 54 riviä, tarkistettu: kyllä

## 24/7 Tuomioistuin-raportti (Issue #44)
Raportti päivitetty: 1.1.2027 klo 15.52. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 1 kriittistä · 7 varoitusta · 6 161 autoa sivulla
- A. Sivusto, nopeus ja mobiili: kunnossa
- B. Autokannan poikkeamavahti: 6 varoitusta
- C. Viranomais- ja lähdevahti: 1 kriittistä
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: 1 varoitusta

## Viimeisimmät ajot
- 1.1.2027 klo 15.54 Tilannekuva: käynnissä (3 s)
- 1.1.2027 klo 15.54 Ajon epäonnistumisen hälytys: ohitettu (9 s)
- 1.1.2027 klo 15.51 AutoVelo 24/7 -syväskanneri: onnistui (3 min 34 s)
- 1.1.2027 klo 15.39 Ajon epäonnistumisen hälytys: ohitettu (8 s)
- 1.1.2027 klo 15.39 pages build and deployment: onnistui (58 s)
- 1.1.2027 klo 15.32 Facebook Marketplace -autot: onnistui (6 min 15 s)
- 1.1.2027 klo 15.07 pages build and deployment: onnistui (1 min 11 s)
- 1.1.2027 klo 15.07 Tilannekuva: onnistui (33 s)
- 1.1.2027 klo 15.07 Ajon epäonnistumisen hälytys: ohitettu (1 s)
- 1.1.2027 klo 15.05 AutoVelo 24/7 -syväskanneri: onnistui (1 min 12 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
