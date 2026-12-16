#!/usr/bin/env bash
# jsDelivr-välimuistin tyhjennys ja tarkistus haaralle ($1 = main tai julkaisu). Käyttävät cdn-purge.yml (main, esikatselu)
# ja julkaise.yml (julkaisu, sivusto). Vertaa CDN:n tiedostoa työhakemiston tiedostoon (checkout = sama commit).
# Ei koskaan kaada ajoa: purge on jsDelivrin paras-yritys-palvelu, audit-botti raportoi jäljessä olevat.
set +e
REF="${1:-main}"; REPO="${GITHUB_REPOSITORY:-ayritys11-svg/xauto-data}"
FILES="listings.js listings.css home-search.js home-search.css calc.js calc.css calc-data.js calc-co2.js calc-vero.js calc.html scripts/verotusarvo.mjs scripts/mods.mjs config/settings.json config/kokonaismassa.json config/epa-phev.json"
# Kolme kierrosta (16.12.2026): purge -> odotus -> tarkistus; vain vanhaksi jääneet tiedostot tyhjennetään uudelleen.
# listings.js ja listings.css ovat aina listalla (Autot-sivun koodi), joten ne varmistetaan jokaisessa julkaisussa.
check() {
  STALE=""
  for f in $1; do
    want=$(sha256sum "$f" | cut -d' ' -f1)
    hdr=$(mktemp)
    curl -s -m 20 -D "$hdr" -o body.tmp "https://cdn.jsdelivr.net/gh/$REPO@$REF/$f"
    got=$(sha256sum body.tmp | cut -d' ' -f1)
    st=$(head -1 "$hdr" | tr -d '\r'); cc=$(grep -i '^cache-control:' "$hdr" | tr -d '\r'); age=$(grep -i '^age:' "$hdr" | tr -d '\r')
    if [ "$want" = "$got" ]; then echo "OK    $f  $cc $age"; else echo "VANHA $f  [$st] $cc $age :: $(head -c 200 body.tmp | tr '\n' ' ')"; STALE="$STALE $f"; fi
    rm -f "$hdr"
  done
  rm -f body.tmp
}
TODO="$FILES"
for round in 1 2 3; do
  for f in $TODO; do curl -s -m 20 "https://purge.jsdelivr.net/gh/$REPO@$REF/$f" > /dev/null; done
  sleep $((round * 15))
  echo "-- Kierros $round"
  check "$TODO"
  TODO="$STALE"
  [ -z "$TODO" ] && break
done
bad=$(echo $TODO | wc -w)
echo "@$REF vanhoja: $bad"
if [ "$bad" -gt 0 ]; then echo "::warning::jsDelivr @$REF jäljessä $bad tiedostossa:$TODO (audit-botti A-cdn raportoi)"; fi
exit 0
