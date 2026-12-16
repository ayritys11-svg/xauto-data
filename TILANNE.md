# Xauto-data tilanne

Päivitetty: 16.12.2026 klo 10.09 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: **16.12.2026 klo 10.09** (b485c68).

## 15 tuoreinta committia
- 16.12.2026 klo 10.09 b485c68 Merge pull request #78 from ayritys11-svg/claude/audit-laajennus-codeql
- 16.12.2026 klo 10.08 5e8364b Yhdistä main ja luo tilannekuva uudelleen
- 16.12.2026 klo 10.07 6af4526 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.05 5ec19e4 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.04 108d1db Laajenna audit-botti (datan laatu, järjestelmä, kaikki ideat) ja kytke CodeQL + Dependabot
- 16.12.2026 klo 10.02 28206b7 Merge pull request #76 from ayritys11-svg/claude/sailyta-vierityskohta
- 16.12.2026 klo 10.02 442b812 Yhdistä main
- 16.12.2026 klo 10.00 3562e31 Yhdistä main tilan säilymisen haaraan
- 16.12.2026 klo 10.00 2794c93 Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 10.00 2647438 Merge pull request #77 from ayritys11-svg/kokonaismassa-viimeiset-9
- 16.12.2026 klo 9.59 7ae88c4 Merge remote-tracking branch 'origin/main' into kokonaismassa-viimeiset-9
- 16.12.2026 klo 9.58 b05708a Kokonaismassa: viimeiset 9 Clauden arviota Patrikin antamilla GVWR-haarukoilla
- 16.12.2026 klo 9.57 980498e Säilytä avattu ilmoitus, listan sivu, suodattimet ja vierityskohta päivityksessä
- 16.12.2026 klo 9.56 c0aedbd Ilmoitukset päivitetty 2026-12-16
- 16.12.2026 klo 9.54 f715b94 Merge pull request #75 from ayritys11-svg/tilannekuva-tilanne-md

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

## Avoimet asiat
- Kokonaismassa: kaikki rivit vahvistettu.
- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).
- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).
- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.
- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.
