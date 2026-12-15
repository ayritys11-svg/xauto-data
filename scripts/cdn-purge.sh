#!/usr/bin/env bash
# jsDelivr-välimuistin tyhjennys ja tarkistus haaralle ($1 = main tai julkaisu). Käyttävät cdn-purge.yml (main, esikatselu)
# ja julkaise.yml (julkaisu, sivusto). Vertaa CDN:n tiedostoa työhakemiston tiedostoon (checkout = sama commit).
# Ei koskaan kaada ajoa: purge on jsDelivrin paras-yritys-palvelu, audit-botti raportoi jäljessä olevat.
set +e
REF="${1:-main}"; REPO="${GITHUB_REPOSITORY:-ayritys11-svg/xauto-data}"
FILES="listings.js listings.css home-search.js home-search.css calc.js calc.css calc-data.js calc-co2.js calc-vero.js calc.html scripts/verotusarvo.mjs scripts/mods.mjs config/settings.json config/kokonaismassa.json config/epa-phev.json"
for f in $FILES; do curl -s -m 20 "https://purge.jsdelivr.net/gh/$REPO@$REF/$f" > /dev/null; done
sleep 20
bad=0
for f in $FILES; do
  want=$(sha256sum "$f" | cut -d' ' -f1)
  hdr=$(mktemp)
  curl -s -m 20 -D "$hdr" -o body.tmp "https://cdn.jsdelivr.net/gh/$REPO@$REF/$f"
  got=$(sha256sum body.tmp | cut -d' ' -f1)
  st=$(head -1 "$hdr" | tr -d '\r'); cc=$(grep -i '^cache-control:' "$hdr" | tr -d '\r'); age=$(grep -i '^age:' "$hdr" | tr -d '\r')
  if [ "$want" = "$got" ]; then echo "OK    $f  $cc $age"; else echo "VANHA $f  [$st] $cc $age :: $(head -c 200 body.tmp | tr '\n' ' ')"; bad=$((bad+1)); fi
done
rm -f body.tmp
echo "@$REF vanhoja: $bad"
exit 0
