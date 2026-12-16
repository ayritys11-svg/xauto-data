# Xauto-data tilanne

Päivitetty: 16.12.2026 klo 9.57 (Suomen aika). Generoitu: `node scripts/build-tilannekuva.mjs`, älä muokkaa käsin.
Viimeisin commit: tuntematon.

## 15 tuoreinta committia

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
