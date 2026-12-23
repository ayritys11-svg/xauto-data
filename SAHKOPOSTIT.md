# Sähköpostiseuranta ja kumppanivastaukset

Tarkistettu 23.12.2026. Julkinen repo: ei henkilöitä, osoitteita, tilinumeroita, avaimia eikä laskutietoja. `build-tilannekuva.mjs` liittää tämän tiedoston TILANNE.md:hen.

## a) Saadut hinnat ja ehdot
- **VINData (vastaus 17.12.):** ei aloitusmaksua eikä kuukausiminimiä, ennakkoon ostettavat krediitit eivät vanhene, 10 testikrediittiä. Vuosisopimus uusiutuu itsestään, 30 pv irtisanominen. **Raporttikohtaista hintaa ei ole annettu.**
  - Malli 2 (ilman NMVTIS:ää) sallii jälleenmyynnin kuluttajille; ei white labelia, W-8BEN tai vastaava vaaditaan.
  - Käyttöoikeus 90 pv. Sen jälkeen dataa ei saa näyttää asiakkaille. Uusintahaku 90 pv sisällä maksaa krediitin.
  - VINData mainittava, käännöksessä linkki englanninkieliseen alkuperäiseen, näytöt hyväksytettävä ennen sopimusta.
  - Vaihtoehto: affiliate-linkki, 20 % komissio, maksu 200 $ kertymästä.
- **Vehicle Databases (17.12.):** kokeilutili, enintään 100 ilmaista krediittiä, 14 pv kokeilu alkaa ensimmäisistä krediiteistä, 20 % alennustarjous. **Hintoja ei ole annettu.**
- **West Coast Shipping, huolintaliikkeet, valopajat, YTJ:** ei yhtään viestiä postilaatikossa.

- **Vehicle Databases (23.12.):** NMVTIS-tiedot (title-merkinnät, lunastukset) mukana. Ennakkokrediitit, ei kuukausimaksua, krediitit eivät vanhene, 1 raportti = 1 krediitti. Hinnat 20 % alennuksella: 100 kpl 4,00 $, 1 000 kpl 2,80 $, 10 000 kpl 1,60 $ / raportti. Jälleenmyynti kuluttajille ja tallennus omaan tietokantaan sallittu erillisellä kaupallisella sopimuksella. Tavalliset 100 ilmaista krediittiä eivät koske historiarajapintaa; erilliset testikrediitit luvattu.
- **VINData (23.12.):** muistutusviesti lähetetty, ei uutta vastausta.
- **West Coast Shipping ja valopajat (23.12.):** tarjouspyynnöt lähetetty, ei vastauksia.
- **Twilio (23.12.):** numeron viranomaisnippu hyväksytty; numero pitää liittää siihen.

## b) Meiltä odotetut toimet
- **Vehicle Databases:** vastattu 23.12. (pyydetty testikrediitit ja sopimusluonnos). Odottaa heitä.
- **Hinta huomioitava:** 100 kpl erässä raportti maksaa 4,00 $, mikä ylittää 2,00 € asiakashinnan.
- **VINData:** vastattu 17.12. (malli 2, pyydetty hinta, API-dokumentit, testikrediitit). Ei vastausta 22.12. mennessä: tarkista roskaposti ja muistuta.
- **VINData, korjattava:** viestissä annettiin sivuston osoitteeksi pelkkä wpcomstaging.com, joka ei ole oma sivu.
- **Vehicle Databases:** ei pakollista vastausta. Älä käynnistä kokeilua ennen kuin testaus on valmis alkamaan.
- **Puhelinnumerohakemus (Twilio, 17.12., ei varmaa liittyykö AutoVeloon):** hylätty liiteasiakirjan takia; uusi hakemus, jos numeroa tarvitaan.
- **API-avaimet:** vain GitHub Secretsiin, ei koskaan tiedostoihin.

## c) GitHub: npm_and_yarn-virhe
- **Syy:** `.github/dependabot.yml` käski tarkistaa npm-paketit juuresta, mutta repossa ei ole `package.json`-tiedostoa (`dependency_file_not_found`). Ei tietoturvaongelma.
- **Tila:** viimeisin kaatuminen 21.12. (Issue #44 kriittinen). Korjattu 22.12. lisäämällä juureen tyhjä `package.json` (ei riippuvuuksia). Issue #44 näyttää vanhaa ajoa, kunnes se poistuu ajolistalta.
- Muut 16.12. virheviestit (Raporttipalvelin, Veron verotusarvot, PR-testit): uudemmat ajot onnistuneet.
- Huomio: Dependabot-tietoturvahälytykset ovat repossa pois päältä.

## Hyödyt
- VINData: ei kiinteitä kuluja, oikeus myydä kuluttajille mallissa 2, poistuminen mahdollista 30 pv varoajalla.
- Vehicle Databases: ilmainen kokeilu; voi antaa huutokauppa- ja vauriohistorian, jota VINData-malli 2 ei lupaa.

## Riskit
- **VINData-mallista 2 puuttuu NMVTIS:** ei title-merkintöjä (salvage, rebuilt) eikä vakuutusyhtiön lunastustietoja. Ostajan tärkein tieto jää pois.
- **90 pv raja** on vastoin CLAUDE.md kohdan 4 oletusta (tallennus VIN:llä, uudelleenosto 0 €).
- **Oma erillinen raportti kielletty** VINData-datasta ilman heidän lupaansa: yhdistelmäraportin muoto on hyväksytettävä.
- **Hinta auki:** VINDatalle kerrottiin "nollakate", säännöissä hinta on 2,00 € ja koodissa 4,90 €.
- Onnettomuus- ja mittaritietojen saatavuutta mallissa 2 ei ole vahvistettu.
