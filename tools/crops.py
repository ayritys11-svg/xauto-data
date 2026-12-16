#!/usr/bin/env python3
"""Korttikuvien rajaus: etsii jokaisen auton ensimmäisestä kuvasta reunoille lisätyn tekstin
(autoliikkeen nimi, osoite, puhelinnumero, logo) ja laskee kuvalle oman rajauksen.

Tulos: data/crops.json = { kuvan URL: [cx, cy, cw, ch] (pikseleinä alkuperäisestä kuvasta) tai 0 (ei rajausta) }.
Jo käsiteltyjä kuvia ei ladata uudelleen. Kuvia ei tallenneta, vain rajauslaatikko."""
import io, json, os, re, sys, time
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from PIL import Image, ImageOps
import pytesseract

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "crops.json")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

# Reunavyöhykkeet, joista tekstiä etsitään (osuus kuvan korkeudesta / leveydestä)
BOT, TOP, SIDE = 0.30, 0.22, 0.16
# Enimmäisrajaus kustakin reunasta
MAXB, MAXT, MAXS = 0.36, 0.26, 0.20


def fetch(u):
    req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "image/avif,image/webp,image/*,*/*"})
    with urllib.request.urlopen(req, timeout=25) as r:
        buf, t0 = [], time.time()
        while True:  # kokonaisaikaraja: hitaasti valuva vastaus ei saa jumittaa ajoa (timeout koskee vain yksittäistä lukua)
            ch = r.read(65536)
            if not ch:
                return b"".join(buf)
            buf.append(ch)
            if time.time() - t0 > 60:
                raise TimeoutError("kuvan lataus yli 60 s")


def words(img):
    """Tesseractin löytämät sanat, joissa on oikeasti kirjaimia tai numeroita (ei kohinaa)."""
    g = ImageOps.grayscale(img)
    out = []
    for variant in (g, ImageOps.invert(g)):  # vaalea teksti tummalla pohjalla ja päinvastoin
        d = pytesseract.image_to_data(variant, config="--psm 11", output_type=pytesseract.Output.DICT, timeout=30)
        for i, t in enumerate(d["text"]):
            t = (t or "").strip()
            try:
                c = float(d["conf"][i])
            except Exception:
                c = -1
            if c < 55:
                continue
            al = re.sub(r"[^0-9A-Za-zÅÄÖåäö]", "", t)
            if len(al) < 3:
                continue
            out.append((d["left"][i], d["top"][i], d["width"][i], d["height"][i], t))
    return out


def analyse(raw):
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    W, H = im.size
    s = 1000.0 / W if W > 1000 else 1.0
    sm = im.resize((int(W * s), int(H * s))) if s != 1.0 else im
    w, h = sm.size
    # Tekstiä etsitään vain reunoilta (nopea): ala-, ylä- ja sivukaistale erikseen, koordinaatit takaisin koko kuvaan
    ws = []
    for (x0, y0, x1, y1) in ((0, int(h * (1 - BOT)), w, h), (0, 0, w, int(h * TOP)), (0, 0, int(w * SIDE), h), (int(w * (1 - SIDE)), 0, w, h)):
        for (wx, wy, ww, wh, tx) in words(sm.crop((x0, y0, x1, y1))):
            ws.append((wx + x0, wy + y0, ww, wh, tx))
    # Kohina pois: liian pienet "sanat" (lehdet, ritilät, rekisterikilpien kirjaimet kaukana) eivät ole lisättyä tekstiä
    ws = [x for x in ws if x[3] >= max(9, 0.02 * h)]
    t = b = l = r = 0.0
    bot = [x for x in ws if x[1] > h * (1 - BOT)]
    top = [x for x in ws if x[1] + x[3] < h * TOP]
    lef = [x for x in ws if x[0] + x[2] < w * SIDE and h * TOP <= x[1] <= h * (1 - BOT)]
    rig = [x for x in ws if x[0] > w * (1 - SIDE) and h * TOP <= x[1] <= h * (1 - BOT)]

    def wide(group):
        # Liikkeen teksti on yleensä leveä palkki tai useampi sana; yksittäinen pieni sana (esim. rekisterikilpi) ohitetaan
        if len(group) >= 2:
            return True
        return bool(group) and group[0][2] > w * 0.22

    if wide(bot):
        b = 1 - (min(x[1] for x in bot) / h) + 0.025
    if wide(top):
        t = max(x[1] + x[3] for x in top) / h + 0.02
    if len(lef) >= 2:
        l = max(x[0] + x[2] for x in lef) / w + 0.015
    if len(rig) >= 2:
        r = 1 - min(x[0] for x in rig) / w + 0.015
    # Palkin tausta: jatketaan rajausta niin kauan kuin rivit ovat palkin väriä (tasainen raita tekstin ympärillä)
    px = sm.load()

    def row(y):
        xs = range(0, w, max(1, w // 120))
        c = [px[x, y] for x in xs]
        m = [sum(v[i] for v in c) / len(c) for i in range(3)]
        sd = (sum(sum((v[i] - m[i]) ** 2 for i in range(3)) for v in c) / len(c)) ** 0.5
        return m, sd

    def grow(y, step, stop):
        ref, _ = row(max(0, min(h - 1, y - step)))
        n = 0
        while 0 <= y < h and n < stop:
            m, sd = row(y)
            if sd > 38 or sum(abs(m[i] - ref[i]) for i in range(3)) > 45:
                break
            y += step; n += 1
        return y

    if t:
        t = grow(int(t * h), 1, int(0.06 * h)) / h + 0.005
    if b:
        b = 1 - grow(int((1 - b) * h), -1, int(0.06 * h)) / h + 0.005
    t, b, l, r = min(t, MAXT), min(b, MAXB), min(l, MAXS), min(r, MAXS)
    if t + b + l + r < 0.02:
        return 0
    cx, cy = int(W * l), int(H * t)
    return [cx, cy, int(W * (1 - l - r)), int(H * (1 - t - b))]


def watchdog(seconds, save):
    """Kova aikaraja: jos ajo jumittuu (esim. hidas kuvapalvelin tai tesseract), tallennetaan tehty työ ja poistutaan
    siististi (exit 0), jottei GitHubin 150 min aikaraja katkaise ajoa ennen Tallenna-vaihetta."""
    import threading
    def run():
        time.sleep(seconds)
        try:
            save()
        finally:
            print(f"Kova aikaraja ({seconds:.0f} s) täynnä, tilanne tallennettu, loput seuraavalla ajolla", flush=True)
            os._exit(0)
    threading.Thread(target=run, daemon=True).start()


def main():
    with open(os.path.join(ROOT, "data", "listings.json"), encoding="utf-8") as fh:
        cars = json.load(fh).get("cars", [])
    try:
        with open(OUT, encoding="utf-8") as fh:
            crops = json.load(fh)
    except Exception:
        crops = {}
    # Rajataan kortin kansikuva: tools/covers.py on voinut vaihtaa sen (1. kuva moottoritila, sisätila tms.)
    try:
        with open(os.path.join(ROOT, "data", "covers.json"), encoding="utf-8") as fh:
            cov = json.load(fh)
    except Exception:
        cov = {}
    for c in cars:
        if c.get("img") and cov.get(c["img"]):
            c["img"] = cov[c["img"]]
    urls = []
    for c in cars:
        u = c.get("img")
        if u and u not in crops and u not in urls:
            urls.append(u)
    limit = int(os.environ.get("CROP_LIMIT", "250"))
    urls = urls[:limit]
    print(f"Käsitellään {len(urls)} uutta kuvaa ({len(crops)} valmiina)", flush=True)
    done = [0]

    def one(u):
        try:
            v = analyse(fetch(u))
        except Exception as e:
            v = None
        done[0] += 1
        if done[0] % 100 == 0:
            print(f"  {done[0]}/{len(urls)}", flush=True)
        return u, v

    t0 = time.time()
    budget = float(os.environ.get("CROP_MAX_SECONDS", "1500"))
    live = set(c.get("img") for c in cars)

    def save():
        out = {u: v for u, v in list(crops.items()) if u in live}  # poistuneet autot pois
        tmp = OUT + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(out, fh, separators=(",", ":"))
        os.replace(tmp, OUT)

    watchdog(budget + 300, save)
    # Erissä: tallennus 25 kuvan välein ja aikaraja, jotta keskeytynytkään ajo ei hukkaa tehtyä työtä (seuraava ajo jatkaa)
    with ThreadPoolExecutor(max_workers=int(os.environ.get("CROP_WORKERS", "4"))) as ex:
        for i in range(0, len(urls), 25):
            if time.time() - t0 > budget:
                print("Aikaraja täynnä, loput seuraavalla ajolla", flush=True)
                break
            for u, v in ex.map(one, urls[i:i + 25]):
                if v is not None:
                    crops[u] = v
            save()
    save()
    n = sum(1 for v in crops.values() if v)
    print(f"Valmis {time.time() - t0:.0f} s: {len(crops)} kuvaa, rajattu {n}", flush=True)


if __name__ == "__main__":
    main()
