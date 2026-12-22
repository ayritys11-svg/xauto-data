# Xauto-data tilanne

Päivitetty: 22.12.2026 klo 22.13 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **22.12.2026 klo 18.34** (eb5eb2a).

## Sähköpostiseuranta ja kumppanivastaukset
Tarkistettu 22.12.2026. Julkinen repo: ei henkilöitä, osoitteita, tilinumeroita, avaimia eikä laskutietoja. `build-tilannekuva.mjs` liittää tämän tiedoston TILANNE.md:hen.

### a) Saadut hinnat ja ehdot
- **VINData (vastaus 17.12.):** ei aloitusmaksua eikä kuukausiminimiä, ennakkoon ostettavat krediitit eivät vanhene, 10 testikrediittiä. Vuosisopimus uusiutuu itsestään, 30 pv irtisanominen. **Raporttikohtaista hintaa ei ole annettu.**
  - Malli 2 (ilman NMVTIS:ää) sallii jälleenmyynnin kuluttajille; ei white labelia, W-8BEN tai vastaava vaaditaan.
  - Käyttöoikeus 90 pv. Sen jälkeen dataa ei saa näyttää asiakkaille. Uusintahaku 90 pv sisällä maksaa krediitin.
  - VINData mainittava, käännöksessä linkki englanninkieliseen alkuperäiseen, näytöt hyväksytettävä ennen sopimusta.
  - Vaihtoehto: affiliate-linkki, 20 % komissio, maksu 200 $ kertymästä.
- **Vehicle Databases (17.12.):** kokeilutili, enintään 100 ilmaista krediittiä, 14 pv kokeilu alkaa ensimmäisistä krediiteistä, 20 % alennustarjous. **Hintoja ei ole annettu.**
- **West Coast Shipping, huolintaliikkeet, valopajat, YTJ:** ei yhtään viestiä postilaatikossa.

### b) Meiltä odotetut toimet
- **VINData:** vastattu 17.12. (malli 2, pyydetty hinta, API-dokumentit, testikrediitit). Ei vastausta 22.12. mennessä: tarkista roskaposti ja muistuta.
- **VINData, korjattava:** viestissä annettiin sivuston osoitteeksi pelkkä wpcomstaging.com, joka ei ole oma sivu.
- **Vehicle Databases:** ei pakollista vastausta. Älä käynnistä kokeilua ennen kuin testaus on valmis alkamaan.
- **Puhelinnumerohakemus (Twilio, 17.12., ei varmaa liittyykö AutoVeloon):** hylätty liiteasiakirjan takia; uusi hakemus, jos numeroa tarvitaan.
- **API-avaimet:** vain GitHub Secretsiin, ei koskaan tiedostoihin.

### c) GitHub: npm_and_yarn-virhe
- **Syy:** `.github/dependabot.yml` käski tarkistaa npm-paketit juuresta, mutta repossa ei ole `package.json`-tiedostoa (`dependency_file_not_found`). Ei tietoturvaongelma.
- **Tila:** viimeisin kaatuminen 21.12. (Issue #44 kriittinen). Korjattu 22.12. lisäämällä juureen tyhjä `package.json` (ei riippuvuuksia). Issue #44 näyttää vanhaa ajoa, kunnes se poistuu ajolistalta.
- Muut 16.12. virheviestit (Raporttipalvelin, Veron verotusarvot, PR-testit): uudemmat ajot onnistuneet.
- Huomio: Dependabot-tietoturvahälytykset ovat repossa pois päältä.

### Hyödyt
- VINData: ei kiinteitä kuluja, oikeus myydä kuluttajille mallissa 2, poistuminen mahdollista 30 pv varoajalla.
- Vehicle Databases: ilmainen kokeilu; voi antaa huutokauppa- ja vauriohistorian, jota VINData-malli 2 ei lupaa.

### Riskit
- **VINData-mallista 2 puuttuu NMVTIS:** ei title-merkintöjä (salvage, rebuilt) eikä vakuutusyhtiön lunastustietoja. Ostajan tärkein tieto jää pois.
- **90 pv raja** on vastoin CLAUDE.md kohdan 4 oletusta (tallennus VIN:llä, uudelleenosto 0 €).
- **Oma erillinen raportti kielletty** VINData-datasta ilman heidän lupaansa: yhdistelmäraportin muoto on hyväksytettävä.
- **Hinta auki:** VINDatalle kerrottiin "nollakate", säännöissä hinta on 2,00 € ja koodissa 4,90 €.
- Onnettomuus- ja mittaritietojen saatavuutta mallissa 2 ei ole vahvistettu.

## 15 tuoreinta committia
- 22.12.2026 klo 18.34 eb5eb2a Kuvien rajaukset päivitetty 2026-12-22 [skip ci]
- 22.12.2026 klo 18.02 bd95408 Ilmoitukset päivitetty 2026-12-22
- 22.12.2026 klo 17.50 ca3fbec Merge pull request #106 from ayritys11-svg/sahkopostiseuranta
- 22.12.2026 klo 17.49 f97b8e7 Sähköpostiseuranta: SAHKOPOSTIT.md, TILANNE.md-osio, pysyvät säännöt; korjaa Dependabotin…
- 22.12.2026 klo 17.44 fe69e60 Merge pull request #105 from ayritys11-svg/dependabot/github_actions/github/codeql-action…
- 22.12.2026 klo 7.54 84bd25c Facebook Marketplace -autot 2026-12-22 [skip ci]
- 22.12.2026 klo 5.51 7935d38 Kuvien rajaukset päivitetty 2026-12-22 [skip ci]
- 22.12.2026 klo 5.25 df249f1 Ilmoitukset päivitetty 2026-12-22
- 21.12.2026 klo 11.49 170e937 deps(actions): bump github/codeql-action from 3 to 4
- 21.12.2026 klo 5.52 e34b751 Kuvien rajaukset päivitetty 2026-12-21 [skip ci]
- 21.12.2026 klo 5.26 30f6296 Ilmoitukset päivitetty 2026-12-21
- 20.12.2026 klo 6.18 c07d025 Veron verotusarvot 2026-12-20 [skip ci]
- 20.12.2026 klo 5.44 27d3617 Kuvien rajaukset päivitetty 2026-12-20 [skip ci]
- 20.12.2026 klo 5.16 2059163 Ilmoitukset päivitetty 2026-12-20
- 19.12.2026 klo 7.40 c6f0d46 Facebook Marketplace -autot 2026-12-19 [skip ci]

## Asetukset
- Palvelumaksu 1500 €, huolinta 150 €, katsastus ja rekisteröinti 450 €, ALV 25.5 %
- Julkaisusääntö: hinta <= vertailu × 1.15 tai alle 2000 kpl Suomessa; näytäKaikki POIS
- USA-tulli 0 % alkuperätodistuksella: PÄÄLLÄ; varakurssi USD→EUR 1.0979
- Tullin kuukausikurssi: 2026-12 = 1.0968
- Historiaraportti: hinta 4.9 €, palvelin POIS; hintavahti POIS
- CarSpecsAPI-haku POIS; sivusto julkaistu (audit-botti) POIS

## Taulukot
- Kokonaismassataulukko (config/kokonaismassa.json): 106 riviä; vahvistettu-luokka 85, vahvistettu-patrik 21
- RoRo-mitat (config/roro-mitat.json): 54 riviä, tarkistettu: kyllä

## 24/7 Tuomioistuin-raportti (Issue #44)
Raportti päivitetty: 22.12.2026 klo 22.11. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 1 kriittistä · 10 varoitusta · 4 955 autoa sivulla
- A. Sivusto, nopeus ja mobiili: 1 varoitusta
- B. Autokannan poikkeamavahti: 7 varoitusta
- C. Viranomais- ja lähdevahti: 1 kriittistä, 2 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 22.12.2026 klo 22.13 Tilannekuva: käynnissä (15 s)
- 22.12.2026 klo 22.09 AutoVelo 24/7 -syväskanneri: onnistui (3 min 21 s)
- 22.12.2026 klo 21.55 pages build and deployment: onnistui (1 min 24 s)
- 22.12.2026 klo 21.54 Tilannekuva: onnistui (37 s)
- 22.12.2026 klo 21.28 pages build and deployment: onnistui (1 min 37 s)
- 22.12.2026 klo 21.28 Tilannekuva: onnistui (35 s)
- 22.12.2026 klo 21.27 AutoVelo 24/7 -syväskanneri: onnistui (1 min 5 s)
- 22.12.2026 klo 18.34 pages build and deployment: onnistui (1 min 14 s)
- 22.12.2026 klo 18.04 pages build and deployment: onnistui (1 min 4 s)
- 22.12.2026 klo 18.03 Kuvien rajaus: onnistui (31 min 7 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
