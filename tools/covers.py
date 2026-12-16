#!/usr/bin/env python3
"""Kansikuvan valinta: jos ilmoituksen ensimmäinen kuva ei näytä autoa ulkoapäin (moottoritila, sisätila,
kojelauta, vanne, paperi, liikkeen logo ...), valitaan kortille ensimmäinen kuva, jossa auto näkyy ulkoa.

Tunnistus: CLIP-kuvamalli (openai/clip-vit-base-patch32), joka vertaa kuvaa tekstikuvauksiin.
Tulos: data/covers.json = { ilmoituksen ensimmäinen kuva: korvaava kuva (URL) tai 0 (ensimmäinen kuva käy) }.
Jo käsiteltyjä ilmoituksia ei ladata uudelleen. Kuvia ei tallenneta."""
import io, json, os, re, time
from concurrent.futures import ThreadPoolExecutor
import urllib.request
from PIL import Image
import torch
from transformers import CLIPModel, CLIPProcessor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "covers.json")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
MAXN = 10  # montako kuvaa enintään käydään läpi korvaavaa etsittäessä

EXT = [
    "a photo of a whole car seen from the outside",
    "a photo of the front of a car parked outside",
    "a photo of the side of a car",
    "a photo of the rear of a car",
    "a car parked at a car dealership lot",
    "a car in a showroom",
]
OTHER = [
    "a photo of a car engine bay under the open hood",
    "a photo of a car interior with seats",
    "a photo of a car dashboard and steering wheel",
    "a photo of a car instrument cluster or odometer",
    "a close-up photo of a car wheel and tire",
    "a photo of an open car trunk",
    "a photo of a document or window sticker",
    "a car dealership logo or advertisement banner",
    "a close-up photo of a car badge or emblem",
    "a photo of a car key",
    "a photo of the underside of a car",
    "a close-up photo of a headlight or taillight",
]

dev = "cpu"
model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32").eval()
proc = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
T = proc(text=EXT + OTHER, return_tensors="pt", padding=True)
NE = len(EXT)


def fetch(u):
    req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept": "image/avif,image/webp,image/*,*/*"})
    with urllib.request.urlopen(req, timeout=25) as r:
        buf, t0 = [], time.time()
        while True:  # kokonaisaikaraja (ks. crops.py)
            ch = r.read(65536)
            if not ch:
                break
            buf.append(ch)
            if time.time() - t0 > 60:
                raise TimeoutError("kuvan lataus yli 60 s")
        im = Image.open(io.BytesIO(b"".join(buf))).convert("RGB")
    im.thumbnail((448, 448))
    return im


def ext_scores(ims):
    """Todennäköisyys (0 – 1), että kuva näyttää auton ulkoapäin."""
    with torch.no_grad():
        x = proc(images=ims, return_tensors="pt")
        out = model(input_ids=T["input_ids"], attention_mask=T["attention_mask"], pixel_values=x["pixel_values"])
        p = out.logits_per_image.softmax(dim=-1)
    return [float(v) for v in p[:, :NE].sum(dim=-1)]


def series(c):
    """Ilmoituksen kuvat järjestyksessä (sama logiikka kuin sivuston galleriassa)."""
    u = c.get("img") or ""
    m = re.match(r"^(.*-)(\d+)(\.\w+)$", u)
    try:
        n = min(int(c.get("photos") or 1), 40)
    except Exception:
        n = 1
    if not m or n < 2:
        return [u]
    return [m.group(1) + str(i) + m.group(3) for i in range(1, n + 1)]


def safe(u):
    try:
        return fetch(u)
    except Exception:
        return None


def decide(c, pool):
    U = series(c)[:MAXN]
    first = safe(U[0])
    if first is None:
        return None  # yritetään seuraavalla ajolla uudelleen
    e1 = ext_scores([first])[0]
    if e1 >= 0.5 or len(U) < 2:
        return 0
    ims = list(pool.map(safe, U[1:]))
    ok = [(u, im) for u, im in zip(U[1:], ims) if im is not None]
    if not ok:
        return 0
    sc = ext_scores([im for _, im in ok])
    for (u, _), s in zip(ok, sc):
        if s >= 0.6:
            return u
    best = max(range(len(sc)), key=lambda i: sc[i])
    return ok[best][0] if sc[best] > e1 + 0.25 else 0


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
            cov = json.load(fh)
    except Exception:
        cov = {}
    todo, seen = [], set()
    limit = int(os.environ.get("COVER_LIMIT", "250"))
    for c in cars:
        u = c.get("img")
        if u and u not in cov and u not in seen:
            seen.add(u)
            if len(series(c)) < 2:
                cov[u] = 0  # ei muita kuvia, ei valittavaa
            else:
                todo.append(c)
    todo = todo[:limit]  # erä per ajo, loput seuraavilla ajoilla
    live = set(c.get("img") for c in cars)
    print(f"Tarkistetaan {len(todo)} ilmoituksen ensimmäinen kuva ({len(cov)} valmiina)", flush=True)

    def save():
        out = {u: v for u, v in list(cov.items()) if u in live}
        tmp = OUT + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(out, fh, separators=(",", ":"))
        os.replace(tmp, OUT)

    t0 = time.time()
    budget = float(os.environ.get("COVER_MAX_SECONDS", "1200"))
    torch.set_num_threads(max(1, os.cpu_count() or 2))
    watchdog(budget + 300, save)
    with ThreadPoolExecutor(max_workers=8) as pool:
        # Ensimmäiset kuvat ladataan rinnakkain erissä, pisteytetään yhdellä kertaa
        for i in range(0, len(todo), 64):
            if time.time() - t0 > budget:
                print("Aikaraja täynnä, loput seuraavalla ajolla", flush=True)
                break
            batch = todo[i:i + 64]
            firsts = list(pool.map(lambda c: safe(series(c)[0]), batch))
            idx = [k for k, im in enumerate(firsts) if im is not None]
            sc = ext_scores([firsts[k] for k in idx]) if idx else []
            for k, s in zip(idx, sc):
                c = batch[k]
                if s >= 0.5:
                    cov[c["img"]] = 0
                else:
                    v = decide(c, pool)
                    if v is not None:
                        cov[c["img"]] = v
                        if v:
                            print(f"  {c.get('title','')}: kansikuva {v.rsplit('-',1)[-1]} (1. kuva ulkokuvaa {s:.2f})", flush=True)
            save()
            print(f"  {min(i + 64, len(todo))}/{len(todo)}", flush=True)
    save()
    n = sum(1 for v in cov.values() if v)
    print(f"Valmis {time.time() - t0:.0f} s: {len(cov)} ilmoitusta, kansikuva vaihdettu {n}", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        raise
