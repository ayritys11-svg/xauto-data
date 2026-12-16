# Velo historiaraportti (palvelinpuoli)

Toimii näin: asiakas painaa autosivulla "Osta historiaraportti" -> Stripe-maksu -> Worker hakee raportin (vasta maksun jälkeen) -> tallentaa VIN:n mukaan -> oma raporttisivu pysyvällä linkillä. Seuraava ostaja samasta autosta ei maksa API-kutsusta.

## Mitä tarvitaan (Patrik tekee tilit, avaimet vain GitHub Secretsiin)
1. Cloudflare-tili (ilmainen) + KV-tietokanta `REPORTS` (id wrangler.toml:iin) + API-token (Workers edit).
2. Stripe-tili: salainen avain (`sk_live_...`) ja webhook (osoite `<worker>/webhook`, tapahtuma `checkout.session.completed`) -> `whsec_...`.
3. Historia-API-tarjoaja: osoite (`PROVIDER_URL`, {VIN} paikalle) ja avain.
4. GitHub Secrets: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PROVIDER_URL, PROVIDER_KEY, LINK_SECRET (mikä tahansa pitkä satunnaisteksti).
5. Aja GitHubissa workflow "Raporttipalvelin". Kopioi Workerin osoite tiedostoon data/report-config.json (`api`) ja aseta `paalla: true`.

Testi ilman maksua: `<worker>/demo` näyttää esimerkkiraportin.

## Wayke-haku (`/wayke`, 16.12.2026)
EU-verrokkien Ruotsin hinnat haetaan Waykesta Workerin kautta (Cloudflaren IP, ei GitHub Actionsin datakeskus-IP). Reitti `GET /wayke?path=<merkki>/<malli>/<vuosi>` vaatii otsakkeen `x-wayke-secret`; hakee vain julkisen `/sok/...`-sivun, noudattaa robots.txt:ää, käyttää tunnistautuvaa User-Agentia (ei selaimeksi tekeytymistä) ja välimuistittaa tuloksen 24 h. 403/429 välitetään sellaisenaan, estoa ei kierretä.
Patrik tekee: (1) GitHub Secrets `WAYKE_SECRET` (pitkä satunnaisteksti) ja `WAYKE_WORKER_URL` (Workerin osoite, esim. `https://velo-raportti.<tili>.workers.dev`), (2) aja Actions -> Raporttipalvelin uudelleen, jotta Worker saa reitin ja salaisuuden. Ilman näitä yöajo hakee suoraan kuten ennen.
