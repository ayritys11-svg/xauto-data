#!/usr/bin/env python3
"""EPA:n testipainot (Equivalent Test Weight, ETW) kokonaismassan arvioon (Patrik 11.12.2026).

Lähde: EPA "Data on Cars used for Testing Fuel Economy" (Test Car List), ilmainen julkinen aineisto:
https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy
Tiedostot: xlsx (vuosimallit 2017-), csv (2000-2016). ETW = ajopaino + 300 lb pyöristettynä testipainoluokkaan.

Tulos: data/epa_etw.json = { src, at, files, d: { MERKKI: { MALLI: [[vuosi, minLb, maxLb, n], ...] } } }
Käyttö: scripts/verotusarvo.mjs etwLookup → gvwrFor (ajopaino + config/kokonaismassa.json kantavuusLisa).
EPA:n arvoa EI käytetä CO2:een eikä veroprosenttiin (Verohallinnon ohje), vain kokonaismassan arvioon.

Turvallisuus: jos sivua, yhtään tiedostoa tai sarakkeita ei saada, mitään ei kirjoiteta (vanha tiedosto säilyy), exit 1.
Ajo: .github/workflows/epa-etw.yml (kerran kuussa + käsin). Testi ilman verkkoa: --local <tiedosto.csv|xlsx> ...
"""
import csv, io, json, re, sys, urllib.request, datetime, os

PAGE = "https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy"
OUT = "data/epa_etw.json"
MIN_YEAR = int(os.environ.get("ETW_MIN_YEAR", "2000"))
UA = {"User-Agent": "xauto-data/1.0 (EPA test car list fetch)"}


def get(url, timeout=120, tries=4):
    """Lataus uudelleenyrityksin (verkkovirhe, 429/5xx): 4 yritystä, odotus 5/10/15 s."""
    import time
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
            code = getattr(e, "code", None)
            if code is not None and code < 500 and code != 429:
                break  # 403/404: uusinta ei auta
            time.sleep(5 * (i + 1))
    raise RuntimeError("lataus epäonnistui: %s" % url) from last


def links(html):
    """Vuosimallikohtaiset tiedostot sivulta: <vv>-testcar....xlsx / .csv (uusin tiedosto / vuosi)."""
    out = {}
    for href in re.findall(r'href="([^"]+\.(?:xlsx|csv))"', html, re.I):
        m = re.search(r"/(\d{2})-?(?:tst|test)car[^/]*\.(xlsx|csv)$", href, re.I)
        if not m:
            continue
        yy = int(m.group(1))
        year = 2000 + yy if yy < 70 else 1900 + yy
        if year < MIN_YEAR:
            continue
        url = href if href.startswith("http") else "https://www.epa.gov" + href
        out.setdefault(year, url)  # sivulla uusin ensin
    return out


def rows_of(name, data):
    if name.lower().endswith(".csv"):
        txt = data.decode("utf-8-sig", errors="replace")
        return list(csv.reader(io.StringIO(txt)))
    import openpyxl  # pip install openpyxl (workflow asentaa)
    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    ws = wb.worksheets[0]
    return [["" if c is None else str(c) for c in r] for r in ws.iter_rows(values_only=True)]


def col(header, *pats):
    for p in pats:  # järjestys: ensimmäinen kuvio voittaa (esim. "Represented Test Veh Make" ennen "Manufacturer")
        for i, h in enumerate(header):
            if re.search(p, str(h), re.I):
                return i
    return None


def parse(rows):
    # Otsikkorivi: ensimmäinen rivi, jossa on ETW-sarake
    for hi, h in enumerate(rows[:10]):
        e = col(h, r"equivalent test weight", r"^etw", r"test weight")
        if e is not None:
            break
    else:
        raise ValueError("ETW-saraketta ei löytynyt")
    h = rows[hi]
    cy = col(h, r"model year", r"^year$", r"^my$")
    cm = col(h, r"represented test veh make", r"^make$", r"division", r"manufacturer")
    cd = col(h, r"represented test veh model", r"^model$", r"carline")
    if None in (cy, cm, cd):
        raise ValueError("sarakkeita puuttuu: " + json.dumps([cy, cm, cd]))
    out = []
    for r in rows[hi + 1:]:
        try:
            y = int(float(r[cy])); w = float(str(r[e]).replace(",", ""))
        except (ValueError, IndexError, TypeError):
            continue
        mk, md = str(r[cm]).strip().upper(), re.sub(r"\s+", " ", str(r[cd]).strip().upper())
        if mk and md and not mk.isdigit() and 1500 <= w <= 12000:  # vuosiluku "merkkinä" = sarakkeet väärin päin (EPA:n uudet xlsx-tiedostot)
            out.append((mk, md, y, int(w)))
    return out


def _lue(polku):
    with open(polku, "rb") as fh:
        return fh.read()


def main():
    local = sys.argv[sys.argv.index("--local") + 1:] if "--local" in sys.argv else None
    if local:
        files = [(p, _lue(p)) for p in local]
    else:
        L = links(get(PAGE).decode("utf-8", errors="replace"))
        if not L:
            print("EPA-sivulta ei löytynyt tiedostolinkkejä, mitään ei kirjoiteta"); sys.exit(1)
        files = []
        for y in sorted(L):
            try:
                files.append((L[y], get(L[y]))); print("haettu", y, L[y])
            except Exception as ex:  # yksittäinen vuosi saa epäonnistua
                print("ohitettu", y, ex)
    agg, used = {}, []
    for name, data in files:
        try:
            recs = parse(rows_of(name, data))
        except Exception as ex:
            print("jäsennys epäonnistui", name, ex); continue
        used.append(os.path.basename(name))
        for mk, md, y, w in recs:
            a = agg.setdefault(mk, {}).setdefault(md, {}).setdefault(y, [w, w, 0])
            a[0] = min(a[0], w); a[1] = max(a[1], w); a[2] += 1
    n = sum(len(v) for m in agg.values() for v in m.values())
    if not used or n < int(os.environ.get("ETW_MIN_ROWS", "100")):
        print("Liian vähän rivejä (", n, "), mitään ei kirjoiteta"); sys.exit(1)
    d = {mk: {md: [[y] + v for y, v in sorted(ys.items())] for md, ys in sorted(mods.items())} for mk, mods in sorted(agg.items())}
    out = {"src": "EPA Test Car List (Equivalent Test Weight, lb) " + PAGE, "at": datetime.date.today().isoformat(), "files": used, "d": d}
    if local and "--out" not in sys.argv:
        print(json.dumps(out)[:2000]); return
    with open(sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("Tallennettu", OUT, len(d), "merkkiä,", n, "malli-vuosiriviä, tiedostot", len(used))


if __name__ == "__main__":
    main()
