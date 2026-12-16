# Xauto-data tilanne

Päivitetty: 16.12.2026 klo 9.52 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **16.12.2026 klo 9.50** (d51458e).

## 15 tuoreinta committia
- 16.12.2026 klo 9.50 d51458e Merge pull request #73 from ayritys11-svg/claude/s13-s19
- 16.12.2026 klo 9.49 79c357f Yhdistä main PR 73:een
- 16.12.2026 klo 9.48 5995ef7 Merge pull request #74 from ayritys11-svg/kokonaismassa-patrik-era2
- 16.12.2026 klo 9.48 2d0ab64 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 9.47 f76a547 Kokonaismassa: Patrikin GVWR-haarukat (Tacoma ≤2004, Viper, Fusion, RAV4, Tahoe, Titan, T…
- 16.12.2026 klo 9.47 babc191 Yhdistä main PR 73:een
- 16.12.2026 klo 9.46 1229262 S-13 UTM-mittaus ja S-19 kuvien alt-tekstit
- 16.12.2026 klo 9.43 3976ff7 Merge pull request #72 from ayritys11-svg/kokonaismassa-4-rivia
- 16.12.2026 klo 9.43 0b61b10 Kokonaismassataulukko: 4 riviä Patrikin antamilla GVWR-haarukoilla
- 16.12.2026 klo 9.38 8e1b450 Merge pull request #71 from ayritys11-svg/data/merkit-vin
- 16.12.2026 klo 9.37 9619d05 Data: merkki ja otsikko 8 merkittömälle eBay-autolle (McLaren, Ferrari, Jaguar)
- 16.12.2026 klo 9.36 5e32061 Merge pull request #70 from ayritys11-svg/fix/merkkisuodatin-merkittomat
- 16.12.2026 klo 9.33 abcbab6 KARTTA.md: merkkisuodatin ja WMI-merkki
- 16.12.2026 klo 9.32 8918a7e Merkkisuodatin: merkittömät autot eivät enää tule Maserati-hakuun; merkki VIN-koodista
- 16.12.2026 klo 8.12 c075b65 Kuvien rajaukset päivitetty 2026-12-16 [skip ci]

## Asetukset
- Palvelumaksu 1500 €, huolinta 150 €, katsastus ja rekisteröinti 450 €, ALV 25.5 %
- Julkaisusääntö: hinta <= vertailu × 1.15 tai alle 2000 kpl Suomessa; näytäKaikki POIS
- USA-tulli 0 % alkuperätodistuksella: PÄÄLLÄ; varakurssi USD→EUR 1.0979
- Tullin kuukausikurssi: 2026-12 = 1.0968
- Historiaraportti: hinta 4.9 €, palvelin POIS; hintavahti POIS
- CarSpecsAPI-haku POIS; sivusto julkaistu (audit-botti) POIS

## Taulukot
- Kokonaismassataulukko (config/kokonaismassa.json): 106 riviä; vahvistettu-luokka 85, vahvistettu-patrik 12, ei-vahvistettu 9
- RoRo-mitat (config/roro-mitat.json): 54 riviä, tarkistettu: kyllä

## Avoimet asiat
- Kokonaismassa: 9 riviä on Clauden arvio ilman vahvistusta: FORD|FUSION, TOYOTA|RAV4, CHEVROLET|TAHOE|-2006, JEEP|GRAND CHEROKEE|-1998, JEEP|GRAND CHEROKEE|1999-2010, FORD|RANGER|-2012, NISSAN|TITAN, RAM|1500|-2008, TOYOTA|TUNDRA|-2006
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
