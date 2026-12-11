#!/usr/bin/env bash
# Yöajon Tallenna-vaihe: scripts/tallenna.sh "commit-viesti" polku1 polku2 ...
# Tallentaa ajon tulokset (vain annetut polut) ja työntää mainiin. Käytössä: listings.yml, fbmp.yml, vin-refresh.yml.
#
# Miksi ei pelkkä "git pull --rebase -X theirs": data/x/<VIN>.json -tiedostoja syntyy ja poistuu joka ajossa, ja git tulkitsee
# poistetun + luodun tiedoston "uudelleennimeämiseksi". Jos main on ehtinyt muuttua ajon aikana (esim. jonossa ollut push-ajo
# checkoutaa vanhan commitin, ja edellinen ajo tallensi sillä välin), rebase antaa rename/delete- ja rename/rename-ristiriitoja,
# joita -X theirs EI ratkaise → kaikki 5 yritystä epäonnistuivat samalla tavalla (Autoilmoitukset 11.12.2026, 15 min 54 s).
# Siksi: 1) tavallinen rebase, 2) jos se ei onnistu, rakennetaan tämän ajon tulos uudelleen tuoreen mainin päälle:
# tuore main + tämän ajon tuottamat polut sellaisenaan (sama periaate kuin -X theirs: tuore ajo voittaa omissa poluissaan).
set -u
msg="$1"; shift
# Vain polut, jotka ovat työpuussa tai joita git seuraa (puuttuva polku kaataisi koko "git add" -komennon)
paths=()
for p in "$@"; do if [ -e "$p" ] || [ -n "$(git ls-files -- "$p" | head -1)" ]; then paths+=("$p"); fi; done
[ ${#paths[@]} -gt 0 ] || { echo "Ei tallennettavia polkuja."; exit 0; }
git config user.name "xauto-bot"
git config user.email "xauto-bot@users.noreply.github.com"
git add -A -- "${paths[@]}"
git diff --cached --quiet && { echo "Ei muutoksia tallennettavaksi."; exit 0; }
git commit -q -m "$msg"
mine=$(git rev-parse HEAD)
# push: työnnä mainiin; jos GitHubin sääntö (ruleset, esim. pakollinen engine-test-tarkistus) hylkää pushin, uudelleenyritys ei auta →
# lopetetaan heti selkeällä virheellä (11.12.2026: GH013 "Required status check engine-test is expected" kaatoi ajon 5 turhan yrityksen jälkeen)
push() {
  local out
  if out=$(git push -q origin HEAD:main 2>&1); then return 0; fi
  echo "$out" >&2
  if echo "$out" | grep -qE "GH013|repository rule violations|protected branch"; then
    echo "::error title=Tallennus estetty::GitHubin sääntö (Settings → Rules → main) estää yöajon pushin mainiin. Lisää GitHub Actions säännön ohituslistalle (bypass) tai poista pakollinen tarkistus. Uudelleenyritys ei auta."
    exit 1
  fi
  return 1
}
for i in 1 2 3 4 5; do
  git fetch -q origin main || { echo "fetch epäonnistui (yritys $i)"; sleep $((i * 10)); continue; }
  if git rebase -X theirs -q origin/main >/dev/null 2>&1; then
    push && { echo "Tallennettu (rebase, yritys $i)."; exit 0; }
  else
    git rebase --abort >/dev/null 2>&1 || true
    echo "Rebase ristiriitaan (yritys $i) → rakennetaan tulos tuoreen mainin päälle."
    git reset -q --hard origin/main
    git rm -rq --ignore-unmatch -- "${paths[@]}"
    git ls-tree -r -z --name-only "$mine" -- "${paths[@]}" | xargs -0 -r git checkout "$mine" --
    git add -A -- "${paths[@]}"
    if git diff --cached --quiet; then echo "Main on jo ajan tulosten mukainen."; exit 0; fi
    git commit -q -m "$msg"
    push && { echo "Tallennettu (tuoreen mainin päälle, yritys $i)."; exit 0; }
  fi
  git reset -q --hard "$mine"   # push hylättiin (main ehti muuttua): palataan omaan committiin ja yritetään uudelleen
  sleep $((i * 10))
done
echo "Tallennus epäonnistui 5 yrityksen jälkeen." >&2
exit 1
