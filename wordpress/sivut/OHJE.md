# WordPress-sivupohjat: kopiointiohje (16.12.2026)

Tämän kansion HTML-tiedostot liitetään WordPressin **Mukautettu HTML** -lohkoon. Ne eivät sisällä JavaScriptiä eivätkä emojeita, ja tyyli on rajattu `.velo-wp`-luokkaan (ei muuta teeman muita osia). **Automaattinen julkaisu (25.12.2026):** kun pohja muuttuu `main`-haarassa, työnkulku "Julkaise WordPress-sivut" päivittää sivun WordPressiin, jos GitHub Secrets `WP_URL`, `WP_USERNAME` ja `WP_APP_PASSWORD` on asetettu. Puuttuva sivu luodaan luonnoksena (julkaise se itse). Käsin WordPressissä tehdyt muutokset näille sivuille ylikirjoittuvat. SEO-tiedot ja jakokuva asetetaan edelleen käsin. Alla oleva ohje toimii myös käsin.

| Tiedosto | Osoite (slug) |
|---|---|
| `usein-kysyttya.html` | `/ukk/` (UKK-linkit ja haitari osoittavat tänne) |
| `ford-f-150-tuonti-usa.html` | `/ford-f-150-tuonti-usa/` |
| `ford-mustang-tuonti-usa.html` | `/ford-mustang-tuonti-usa/` |
| `ram-1500-tuonti-usa.html` | `/ram-1500-tuonti-usa/` |
| `chevrolet-corvette-tuonti-usa.html` | `/chevrolet-corvette-tuonti-usa/` |

## 3 vaihetta

1. **Avaa tiedosto GitHubissa** (Raw-näkymä) ja kopioi koko sisältö (Ctrl+A, Ctrl+C).
2. **Luo WordPressissä uusi sivu** (Sivut → Lisää uusi). Kirjoita sivun otsikoksi sama teksti kuin tiedoston `<h1>`-otsikossa (jos teema näyttää otsikon kahdesti, piilota sivun oma otsikko), lisää lohko **Mukautettu HTML** ja liitä sisältö siihen. Aseta sivun osoitteeksi (slug) taulukon osoite.
3. **Lisää SEO-tiedot ja julkaise:** kopioi tiedoston alun kommentista SEO-otsikko ja meta-kuvaus sivun SEO-asetuksiin (Jetpack SEO) ja valitse jakokuva (esim. media 757). Julkaise ja avaa sivu puhelimella: tarkista, että painikkeet vievät Autot-sivulle oikeaan suodatukseen.

## Huomioitavaa

- **Päällekkäisyys:** sivu 858 (`/f-150-maahantuonti/`) käsittelee samaa aihetta kuin `ford-f-150-tuonti-usa.html`. Valitse yksi pääsivu tai linkitä sivut toisiinsa, ettei Google kilpailuta niitä keskenään.
- **Luvut ovat kopioita asetuksista** (`config/settings.json` 16.12.2026: valomuutokset, todistukset, nopeudenrajoitin, `tuontiAikajana` 8–12 viikkoa) ja vanhojen autojen ikäluokkaprosenteista (CLAUDE.md kohta 2). Kun nämä muuttuvat, päivitä myös nämä tiedostot ja liitä uudelleen WordPressiin.
- **UKK:n neljä ensimmäistä vastausta** ovat sanasta sanaan samat kuin `listings.js`:n ja `calc.js`:n FAQ-lohkon `Q`-taulukossa. Jos muutat niitä, muuta kaikki kolme paikkaa.
- UKK-sivulla on näkyvään tekstiin sidottu schema.org FAQPage -merkintä (microdata-attribuutit, ei skriptiä). Mallisivuilla ei ole skeemaa.
- `<style>`-lohko toimii Mukautettu HTML -lohkossa ylläpitäjän tunnuksella WordPress.com-maksupaketissa. Jos tyyli ei näy, tarkista että lohko on Mukautettu HTML eikä Kappale.
- Tämä tiedosto ei ole repon juuressa, joten se lisätään `tilannekuva.html`:n lukulistalle `scripts/build-tilannekuva.mjs`:n listassa käsin (tehty).
