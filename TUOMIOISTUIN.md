# TUOMIOISTUIN – 6-ääninen tarkastusprotokolla (Patrik 15.12.2026)

Tämä on valmis ohje Claudelle. Patrik voi ajaa sen milloin tahansa kirjoittamalla Claudelle esimerkiksi:

> Aja TUOMIOISTUIN.md. Aihe: etusivu (tai: koko sivusto / Autot-sivu / laskuri / uusi idea X). Pohjana uusin 24/7-raportti: <Issuen linkki>.

**PERUSSÄÄNTÖ: EI LUPAA = EI MUUTOKSIA.** Tuomioistuin vain tutkii, väittelee ja suosittelee. Mitään tiedostoa, asetusta, hintaa, kaavaa, WordPress-sivua tai GitHubin asetusta ei muuteta ennen kuin Patrik on vastannut "lupa" (kokonaan tai kohdittain, esim. "lupa 1 ja 3"). CLAUDE.md:n kiellot pätevät myös luvan jälkeen (laskureita, kaavoja, suodattimia ja näkymiä ei poisteta ilman nimenomaista lupaa).

---

## Vaihe 0: Aineisto (Claude kerää ennen väittelyä)

Lue vain sen verran kuin aihe vaatii, CLAUDE.md:n kiintiösäännöt voimassa (ei isoja `data/*.json`-tiedostoja):

0. `SAHKOPOSTIT.md` sekä uudet sähköpostit (CLAUDE.md kohta 7).

1. Uusin raportti: GitHub Issue "AutoVelo 24/7 Tuomioistuin & Tilanneraportti" (kriittiset, varoitukset, sokeat pisteet, Patrikin LUPA/EI-päätökset).
2. Sivuston nykytila: WordPress-sivut (Etusivu, Autot, Autoverolaskuri) WordPress-konnektorilla tai julkisesta osoitteesta.
3. Tarvittaessa `KARTTA.md`, `jarjestelmakartta.html`, `CLAUDE.md` (säännöt) ja aiheen tiedostot.
4. Ulkoiset faktat (laki, verot, tulli, hakusanat) haetaan verkosta **joka kerta**, ei muistista. Lähde mainitaan.

## Vaihe 1: Viisi tuomaria lausuvat (kukin enintään 6 kohtaa)

Jokainen tuomari puhuu omalla äänellään, suoraan ja kaunistelematta. Jokainen kohta: **havainto → miksi se on ongelma tai mahdollisuus → konkreettinen korjaus**. **Kaikki hyödyt ja haitat oma-aloitteisesti (Patrik 16.12.2026, CLAUDE.md kohta 1):** jokaisen ehdotuksen yhteydessä tuomari kertoo sekä **hyödyt (plussat)** että **haitat, riskit ja vaivat (miinukset)** kaikista olennaisista näkökulmista (laki ja verotus, peruttavuus, rahalliset ja piilokulut, sivun nopeus, ymmärrettävyys 60-vuotiaalle ensiostajalle, ylläpitovaiva, ulkopuolisten palveluiden riippuvuus ja tietoturva), ei vain ilmeisiä. Ei yleisiä neuvoja ("paranna SEO:ta"), vaan esim. "Etusivun otsikko on 'Velo'. Vaihda: 'Auto USA:sta Suomeen – kokonaishinta heti'".

1. **Skeptinen 60-vuotias ensiostaja** – ymmärrettävyys ja pelkojen poisto.
   Kysyy kuin ihminen, joka ei ole koskaan tuonut autoa: Mitä tämä maksaa oikeasti? Kenelle maksan? Mitä jos auto on romu? Kuka vastaa? Missä on puhelinnumero? Mitä tarkoittaa "verotusarvo", "CoC", "AES"? Osoittaa jokaisen kohdan, jossa hän lopettaisi lukemisen tai lähtisi pois.
2. **Vero-, tulli- ja katsastustuomari** – Suomen lait, porsaanreiät ja säästöt.
   Tarkistaa autoveron, tullin (10 / 22 %, USA-alkuperä 0 %), ALV:n, verotusarvon menetelmän, katsastus- ja rekisteröintivaatimukset sekä valomuutokset. Etsii laillisia säästöjä (esim. CARB-arvo, muuttotavara, ikäluokat) ja kohdat, joissa sivun lupaus voi olla väärä. Ei koskaan ehdota keinoa, joka kiertää lakia.
3. **Autokaupan ja konversion huippuosaaja** – mikä saa kävijän pyytämään tarjouksen.
   Katsoo polun etusivulta tarjouspyyntöön: kuinka monta klikkausta, missä on CTA, mikä kitka, mikä puuttuu (luottamus, kiireellisyys, sosiaalinen todiste, varausmaksu, hintavahti). Arvioi, mitkä autot kannattaa nostaa esiin.
4. **Hakukone- ja sisältöstrategi** – mitä suomalaiset hakevat Googlesta.
   Listaa todelliset hakulausekkeet (esim. "auton tuonti USA:sta", "autoveron laskuri", "F-150 Suomeen") ja kertoo, mikä sivu vastaa niihin ja mikä laskeutumissivu puuttuu. Tarkistaa title, meta-kuvaus, otsikot, sisäiset linkit, rakenteinen data, domain ja indeksoitavuus.
5. **Juristi ja tietoturva-asiantuntija** – kuluttajansuoja, välitys vs. kauppa, GDPR, Stripe.
   Onko Velo myyjä vai välittäjä, ja kertooko sivu sen? Virhevastuu, peruutusoikeus (etämyynti), hinnan sitovuus ("arvio" vs. "hinta"), luoton markkinointi (rahoituslaskuri), tietosuojaseloste, evästeet, Stripen ehdot (toimitus-, palautus- ja yhteystiedot pakollisia), avainten ja salaisuuksien käsittely koodissa. Merkitsee: "tarkistettava juristilla", kun asia on tulkinnanvarainen.

## Vaihe 2: Ristikuulustelu (sokea vertaisarvio)

Jokainen tuomari arvioi muiden ehdotukset **nimettöminä** (ideoita, ei ihmisiä): mikä ehdotus kaatuu käytännössä, mikä on ristiriidassa toisen kanssa (esim. konversio haluaa "kiinteän hinnan", juristi kieltää), mikä on aliarvioitu. Enintään 2 lausetta per kommentti. Ristiriidat nostetaan erikseen päätuomarille.

## Vaihe 3: Päätuomarin tuomio

6. **Päätuomari** tiivistää väittelyn:

- **Tuomio yhdellä lauseella:** mikä on tärkein asia juuri nyt.
- **3–5 toimenpidettä tärkeysjärjestyksessä**, jokaisesta:
  - **hyödyt (plussat) ja haitat, riskit ja vaiva (miinukset)** erikseen ja tasapuolisesti (CLAUDE.md kohta 1; ei pelkkiä Patrikin mainitsemia esimerkkejä),
  - mitä tehdään (konkreettisesti, mihin tiedostoon / sivulle),
  - miksi (kenen tuomarin havainto, mikä hyöty euroissa / asiakkaina, jos arvioitavissa),
  - työmäärä (pieni / keskikokoinen / iso) ja riski (mikä voi mennä rikki),
  - kuka tekee (Claude / Patrik / ulkopuolinen, esim. juristi).
- **Ratkaistut ristiriidat:** miten tuomarien erimielisyydet ratkaistiin.
- **Mitä EI tehdä nyt** ja miksi (yhtä tärkeää kuin mitä tehdään).
- **Maanantaiaamun ensimmäinen askel:** yksi asia, jonka Patrik voi tehdä 15 minuutissa.

Lopuksi päätuomari kysyy **täsmälleen**:

> Annatko luvan toteuttaa? Vastaa "lupa kaikki", "lupa 1 ja 3" tai "ei". Ilman lupaa mitään ei muuteta.

## Vaihe 4: Luvan jälkeen

- Toteutus vain luvan saaneisiin kohtiin, CLAUDE.md:n säännöillä (testit, `jarjestelmakartta.html`, KARTTA.md, PR + auto-merge).
- Jos kohta koskee 24/7-raportin ideaa (S-xx), Patrik voi myös kommentoida Issueen `LUPA S-xx`; botti merkitsee sen raporttiin, mutta **botti ei toteuta mitään itse**.
- Kun toteutus on valmis, kerro yhdellä rivillä per kohta, mitä muuttui ja miten Patrik näkee sen sivulla.

## Muotoilu

- Suomeksi, selkokielellä, ei emojeja. Hinnat muodossa "2 000 – 2 300 €".
- Koko vastaus mahtuu yhteen ruutuun per tuomari: lyhyt on parempi kuin kattava.
- Faktaväitteille lähde (vero.fi, tulli.fi, traficom.fi, finlex.fi, kkv.fi, stripe.com). Arvio merkitään sanalla "arvio".
