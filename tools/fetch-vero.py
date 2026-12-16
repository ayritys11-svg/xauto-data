# Hakee Verohallinnon sovelletut verotusarvot (käytetyt tuontiautot) vero.fi:stä ja tallentaa ne tiiviinä:
#   data/vero/<vuosi>_<ha|pa>.json.gz  = { file, sheets: [{ name, header, rows }] }
#   data/vero/meta.json                = tiedostojen koko, sha256, rivimäärät, viimeisin kuukausi
# Lähde: https://vero.fi/henkiloasiakkaat/omaisuus/autovero/autoveron-maara/ajoneuvojen-sovellettuja-verotusarvoja/
# Ajo: GitHub Actions (.github/workflows/vero.yml), kerran kuussa. Vero päivittää sivua noin kuun puolivälissä.
# Käyttää vain xlrd-kirjastoa (.xls). Rivit tallennetaan sellaisenaan, jotta muodon muutos ei hävitä tietoa.
import gzip, hashlib, json, os, sys, urllib.request, datetime

import xlrd

BASE = "https://vero.fi/contentassets/f3326d05d3954bed9c1686a17917754d/"
PAGE = "https://vero.fi/henkiloasiakkaat/omaisuus/autovero/autoveron-maara/ajoneuvojen-sovellettuja-verotusarvoja/"
OUT = "data/vero"
os.makedirs(OUT, exist_ok=True)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Velo data)"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def links():
    # Tiedostonimet luetaan sivulta, koska Vero on vaihtanut nimeämistä vuosittain
    html = fetch(PAGE).decode("utf-8", "replace")
    import re
    found = {}
    for href in set(re.findall(r'href="([^"]+\.xls[x]?)"', html, re.I)):
        name = href.split("/")[-1].lower()
        kind = "ha" if ("henkilo" in name or "_ha" in name or "autot" in name) else "pa" if ("paketti" in name or "_pa" in name) else None
        year = re.search(r"(20\d\d)", name)
        if kind and year:
            url = href if href.startswith("http") else "https://vero.fi" + href
            found[(int(year.group(1)), kind)] = url
    return found


def cell(v):
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def parse(data):
    wb = xlrd.open_workbook(file_contents=data)
    sheets = []
    for sh in wb.sheets():
        rows = [[cell(sh.cell_value(r, c)) for c in range(sh.ncols)] for r in range(sh.nrows)]
        # Otsikkorivi: ensimmäinen rivi, jossa vähintään 5 tekstisolua
        h = next((i for i, r in enumerate(rows[:40]) if sum(1 for x in r if isinstance(x, str) and x.strip()) >= 5), 0)
        body = [r for r in rows[h + 1:] if any(x not in ("", None) for x in r)]
        sheets.append({"name": sh.name, "header": [str(x).strip() for x in rows[h]] if rows else [], "pre": rows[:h], "rows": body})
    return sheets


def main():
    years = [datetime.date.today().year, datetime.date.today().year - 1]
    if "--all" in sys.argv:
        years = list(range(2016, datetime.date.today().year + 1))
    meta_p = os.path.join(OUT, "meta.json")
    meta = {"files": {}}
    if os.path.exists(meta_p):
        with open(meta_p) as fh:
            meta = json.load(fh)
    L = links()
    print("Löydetyt tiedostot:", len(L))
    changed = 0
    for (y, kind), url in sorted(L.items()):
        if y not in years:
            continue
        key = f"{y}_{kind}"
        data = fetch(url)
        sha = hashlib.sha256(data).hexdigest()
        if meta["files"].get(key, {}).get("sha256") == sha and os.path.exists(os.path.join(OUT, key + ".json.gz")):
            print(key, "ei muutoksia")
            continue
        sheets = parse(data)
        with gzip.open(os.path.join(OUT, key + ".json.gz"), "wt", encoding="utf-8") as f:
            json.dump({"file": url, "sheets": sheets}, f, ensure_ascii=False, separators=(",", ":"))
        meta["files"][key] = {"url": url, "bytes": len(data), "sha256": sha, "sheets": [s["name"] for s in sheets],
                              "rows": sum(len(s["rows"]) for s in sheets), "header": sheets[0]["header"] if sheets else [],
                              "fetched": datetime.datetime.utcnow().isoformat(timespec="seconds") + "Z"}
        changed += 1
        print(key, "päivitetty:", meta["files"][key]["rows"], "riviä,", len(sheets), "välilehteä")
    meta["checked"] = datetime.datetime.utcnow().isoformat(timespec="seconds") + "Z"
    with open(meta_p, "w") as fh:
        json.dump(meta, fh, ensure_ascii=False, indent=1)
    print("Muuttuneita tiedostoja:", changed)


if __name__ == "__main__":
    main()
