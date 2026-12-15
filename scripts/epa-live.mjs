// US EPA fueleconomy.gov live-täydennys uusille malleille (Patrik 15.12.2026, 0 €, ei avainta).
// Rajapinta: /ws/rest/vehicle/menu/model?year&make -> menu/options?year&make&model -> /vehicle/{id} (Accept: application/json).
// Vehicle-tietueessa EI ole painokenttää (tarkistettu dokumentaatiosta 15.12.2026): saadaan VClass (kokoluokka), drive, displ, atvType, co2 (g/mailia).
// Käyttö: kokonaismassan haarukka kokoluokasta (uusi-malli.mjs epaKokoluokka, vain korityypin oletuksen kaventamiseen) ja CARB-huomautuksen
// EPA-CO2 (g/km) varalähteenä. EPA-CO2:ta EI KOSKAAN käytetä Suomen veroprosenttiin (CLAUDE.md kohta 2).
// Välimuisti data/epa_live_cache.json (90 pv osumille, eiOsumaPaivaa ei-osumille). Virheet eivät koskaan kaada yöajoa eivätkä tallennu välimuistiin.
import fs from "node:fs";
import path from "node:path";

const up = (x) => String(x || "").trim().toUpperCase();
const zz = (x) => up(x).replace(/[^A-Z0-9]/g, "");
const DAY = 864e5;

export function loadEpaLive(root, { now = new Date(), cfg: cfgIn = null } = {}) {
  const cfgAll = cfgIn || (() => { try { return JSON.parse(fs.readFileSync(path.join(root, "config/uusi-malli.json"), "utf8")); } catch (e) { return {}; } })();
  const cfg = cfgAll.epaLive || {};
  const cp = path.join(root, "data/epa_live_cache.json");
  let cache = { malli: {} };
  try { const c = JSON.parse(fs.readFileSync(cp, "utf8")); if (c && c.malli) cache = c; } catch (e) {}
  const queue = new Map();
  const key = (make, model, year) => [up(make), up(model), +year].join("|");
  const fresh = (e) => e && e.at && (now - new Date(e.at)) < (e.ok ? (cfg.valimuistiPaivaa || 90) : (cfg.eiOsumaPaivaa || 30)) * DAY;

  // Jonoon: malli, jota ei vielä ole tuoreena välimuistissa
  function want(make, model, year) {
    if (cfg.kaytossa === false || !make || !model || !year) return;
    const k = key(make, model, year);
    if (!fresh(cache.malli[k])) queue.set(k, { make: up(make), model: String(model), year: +year });
  }
  // Synkroninen luku laskentaa varten: { vclass, drive, displ, co2gkm, atv, fuel, malli } tai null
  function get(make, model, year) { const e = cache.malli[key(make, model, year)]; return e && e.ok ? e : null; }

  // Hakee jonon (enintään maxMalliaAjo mallia, maxKutsujaAjo kutsua, maxSekunnitAjo s). api(url) -> { status, json } (testin korvike).
  async function refresh({ api = null, log = console.log } = {}) {
    const res = { calls: 0, haettu: 0, osumia: 0, stop: "" };
    if (cfg.kaytossa === false || !queue.size) return res;
    const base = cfg.perusosoite || "https://www.fueleconomy.gov/ws/rest/vehicle";
    const dl = Date.now() + (cfg.maxSekunnitAjo || 90) * 1000, maxC = cfg.maxKutsujaAjo || 60;
    const call = api || (async (u) => {
      const r = await fetch(u, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(cfg.aikakatkaisuMs || 15000) });
      return { status: r.status, json: r.ok ? await r.json() : null };
    });
    const get1 = async (u) => {
      if (res.calls >= maxC) { res.stop = "maxKutsujaAjo"; return null; }
      if (Date.now() > dl) { res.stop = "aikaraja"; return null; }
      res.calls++;
      if (!api && cfg.valiMs) await new Promise((r) => setTimeout(r, cfg.valiMs));
      const r = await call(u);
      return r && r.status === 200 ? r.json : (r && r.status === 404 ? { _tyhja: 1 } : null);
    };
    const items = (j) => { const m = j && j.menuItem; return Array.isArray(m) ? m : m ? [m] : []; };
    let fails = 0;
    for (const q of [...queue.values()].slice(0, cfg.maxMalliaAjo || 15)) {
      if (res.stop || fails >= 3) { if (fails >= 3) res.stop = "3 epäonnistumista"; break; }
      try {
        // 1) EPA:n mallinimi (esim. "F150 Pickup 4WD" -> haetaan nimi, joka alkaa ilmoituksen mallilla)
        const mj = await get1(`${base}/menu/model?year=${q.year}&make=${encodeURIComponent(q.make)}`);
        if (mj === null) { fails++; continue; }
        const k = zz(q.model);
        const names = items(mj).map((x) => x.text).filter(Boolean);
        const nm = k.length >= 2 ? names.filter((n) => zz(n).indexOf(k) === 0).sort((a, b) => a.length - b.length)[0] : null;
        res.haettu++;
        if (!nm) { cache.malli[key(q.make, q.model, q.year)] = { at: now.toISOString(), ok: false }; queue.delete(key(q.make, q.model, q.year)); continue; }
        // 2) versiot -> ensimmäinen vehicle id
        const oj = await get1(`${base}/menu/options?year=${q.year}&make=${encodeURIComponent(q.make)}&model=${encodeURIComponent(nm)}`);
        const opts = items(oj);
        if (!opts.length) { if (oj === null) fails++; else cache.malli[key(q.make, q.model, q.year)] = { at: now.toISOString(), ok: false }; queue.delete(key(q.make, q.model, q.year)); continue; }
        // 3) enintään 3 versiota: kokoluokka (jos vaihtelee, suurin haarukka katteen suojaksi hoituu kutsujassa) ja CO2-vaihteluväli
        const vs = [];
        for (const o of opts.slice(0, 3)) { const v = await get1(`${base}/${o.value}`); if (v && v.VClass) vs.push(v); }
        if (!vs.length) { fails++; continue; }
        const co2 = vs.map((v) => +v.co2TailpipeGpm || +v.co2 || 0).filter((x) => x > 0);
        cache.malli[key(q.make, q.model, q.year)] = {
          at: now.toISOString(), ok: true, malli: nm, vclass: [...new Set(vs.map((v) => v.VClass))].join(" / "), drive: vs[0].drive || "", displ: vs[0].displ || "",
          atv: vs[0].atvType || "", fuel: vs[0].fuelType || "", co2gkm: co2.length ? Math.round(Math.min(...co2) / 1.609) : 0, n: opts.length
        };
        queue.delete(key(q.make, q.model, q.year)); res.osumia++;
      } catch (e) { fails++; log("EPA live:", e.message); }
    }
    try { fs.mkdirSync(path.dirname(cp), { recursive: true }); fs.writeFileSync(cp, JSON.stringify(cache)); } catch (e) { log("EPA live: välimuistia ei voitu tallentaa:", e.message); }
    log(`EPA live (fueleconomy.gov): ${res.haettu} mallia haettu, ${res.osumia} osumaa, ${res.calls} kutsua${res.stop ? ", pysäytys: " + res.stop : ""}`);
    return res;
  }
  return { cfg, cache, queue, key, want, get, refresh };
}
