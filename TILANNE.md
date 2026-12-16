# Xauto-data tilanne

Päivitetty: 16.12.2026 klo 10.42 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **16.12.2026 klo 10.42** (667936e).

## 15 tuoreinta committia
- 16.12.2026 klo 10.42 667936e Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.39 64ccd35 Merge pull request #86 from ayritys11-svg/fb-rebuilt-ebay-kiintio
- 16.12.2026 klo 10.39 35fd532 FB: Rebuilt/Salvage sallittu, eBay: uudet ilmoitukset ennen täydennystä
- 16.12.2026 klo 10.35 7d7e771 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.33 bf7d177 Merge pull request #85 from ayritys11-svg/viisi-parannusta-autot-botti
- 16.12.2026 klo 10.32 7c0e377 Autot-sivun purge, eBay-täydennys 800, vauriovaroitus ja audit-botin N2/Dependabot-tarken…
- 16.12.2026 klo 10.18 19c7304 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.18 74495e3 Kuvien rajaukset päivitetty 2026-12-16 [skip ci]
- 16.12.2026 klo 10.13 7443625 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.10 60b7984 Merge pull request #79 from ayritys11-svg/tuomioistuin-tilannekuvaan
- 16.12.2026 klo 10.09 95b5150 Yhdistä main (generoidut tiedostot mainin versiolla, tilannekuva.yml rakentaa ne)
- 16.12.2026 klo 10.09 b485c68 Merge pull request #78 from ayritys11-svg/claude/audit-laajennus-codeql
- 16.12.2026 klo 10.08 6e25b80 Yhdistä main
- 16.12.2026 klo 10.08 5e8364b Yhdistä main ja luo tilannekuva uudelleen
- 16.12.2026 klo 10.07 6af4526 Ilmoitukset päivitetty 2026-12-16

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
Raportti päivitetty: 16.12.2026 klo 10.11. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja https://github.com/ayritys11-svg/xauto-data/issues/44
- 1 kriittistä · 16 varoitusta · 5 671 autoa sivulla
- A. Sivusto, nopeus ja mobiili: 4 varoitusta
- B. Autokannan poikkeamavahti: 10 varoitusta
- C. Viranomais- ja lähdevahti: 1 kriittistä, 2 varoitusta
- D. Hakukoneet, luottamus ja laki: kunnossa
- F. Järjestelmä, kiintiöt ja välimuistit: kunnossa

## Viimeisimmät ajot
- 16.12.2026 klo 10.42 Hintavahti: käynnissä (2 s)
- 16.12.2026 klo 10.42 Kuvien rajaus: pending (1 s)
- 16.12.2026 klo 10.42 Tilannekuva: käynnissä (3 s)
- 16.12.2026 klo 10.42 pages build and deployment: käynnissä (5 s)
- 16.12.2026 klo 10.39 pages build and deployment: onnistui (54 s)
- 16.12.2026 klo 10.39 Facebook Marketplace -autot: käynnissä (3 s)
- 16.12.2026 klo 10.39 Autoilmoitukset: onnistui (2 min 47 s)
- 16.12.2026 klo 10.39 CodeQL: onnistui (1 min 32 s)
- 16.12.2026 klo 10.39 Tilannekuva: onnistui (23 s)
- 16.12.2026 klo 10.39 pages build and deployment: peruttu (29 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
