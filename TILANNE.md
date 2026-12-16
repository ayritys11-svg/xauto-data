# Xauto-data tilanne

Päivitetty: 16.12.2026 klo 10.13 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **16.12.2026 klo 10.10** (60b7984).

## 15 tuoreinta committia
- 16.12.2026 klo 10.10 60b7984 Merge pull request #79 from ayritys11-svg/tuomioistuin-tilannekuvaan
- 16.12.2026 klo 10.09 95b5150 Yhdistä main (generoidut tiedostot mainin versiolla, tilannekuva.yml rakentaa ne)
- 16.12.2026 klo 10.09 b485c68 Merge pull request #78 from ayritys11-svg/claude/audit-laajennus-codeql
- 16.12.2026 klo 10.08 6e25b80 Yhdistä main
- 16.12.2026 klo 10.08 5e8364b Yhdistä main ja luo tilannekuva uudelleen
- 16.12.2026 klo 10.07 6af4526 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.07 5a02aa0 Yhdistä main
- 16.12.2026 klo 10.05 5ec19e4 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.05 e3644bd Tilannekuvaan Tuomioistuin-raportti (Issue #44) ja viimeisimmät ajot
- 16.12.2026 klo 10.04 108d1db Laajenna audit-botti (datan laatu, järjestelmä, kaikki ideat) ja kytke CodeQL + Dependabot
- 16.12.2026 klo 10.02 28206b7 Merge pull request #76 from ayritys11-svg/claude/sailyta-vierityskohta
- 16.12.2026 klo 10.02 442b812 Yhdistä main
- 16.12.2026 klo 10.00 3562e31 Yhdistä main tilan säilymisen haaraan
- 16.12.2026 klo 10.00 2794c93 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.00 2647438 Merge pull request #77 from ayritys11-svg/kokonaismassa-viimeiset-9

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
- 16.12.2026 klo 10.13 Hintavahti: käynnissä (3 s)
- 16.12.2026 klo 10.13 Kuvien rajaus: pending (1 s)
- 16.12.2026 klo 10.13 Tilannekuva: pending (1 s)
- 16.12.2026 klo 10.13 pages build and deployment: käynnissä (4 s)
- 16.12.2026 klo 10.13 Tilannekuva: käynnissä (4 s)
- 16.12.2026 klo 10.12 PR-testit: EPÄONNISTUI (18 s) ← kartta-tarkistus: Onko järjestelmäkartta ajan tasalla
- 16.12.2026 klo 10.12 CodeQL: onnistui (1 min 12 s)
- 16.12.2026 klo 10.11 github_actions in / for actions/setup-node - Update #1794453714: onnistui (40 s)
- 16.12.2026 klo 10.11 pages build and deployment: onnistui (46 s)
- 16.12.2026 klo 10.10 AutoVelo 24/7 -syväskanneri: onnistui (2 min 24 s)

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
