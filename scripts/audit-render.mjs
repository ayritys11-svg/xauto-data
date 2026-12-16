#!/usr/bin/env node
// Mobiili- ja tietokonerenderöinti (Patrik 15.12.2026, laajennus 16.12.2026): ajaa repon oman etusivun, Autot-sivun ja laskurin koodin oikeassa Chromessa
// puhelimen näkymällä (390 x 844, 2x, suoritin 4x hitaammaksi) ja tietokoneen näkymällä (1280 x 800, 1x) sekä mittaa asettelun hypyn (CLS), LCP:n ja siirretyn datan koon paikallista kopiota vasten, koska WordPress.com estää headless-selaimen sivustolta.
// VAIN LUKU: ei kirjoita repoon eikä sivustolle, vain tuloksen --out-tiedostoon. Käyttö: node scripts/audit-render.mjs --out "$RUNNER_TEMP/audit-render.json"
// Chrome: GitHubin ubuntu-ajoympäristössä asennettu Chrome (channel chrome) tai CHROME_PATH.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Oletustulos turvalliseen yksilölliseen tmp-hakemistoon (ei kiinteää /tmp/audit-render.json -polkua)
const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : path.join(fs.mkdtempSync(path.join(os.tmpdir(), "velo-")), "audit-render.json");
const PORT = 8123, B = `http://localhost:${PORT}/`;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".gz": "application/gzip" };
const SHELL = (head, body) => `<!doctype html><html lang="fi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head><body>${body}</body></html>`;
const PAGES = [
  { nimi: "Etusivu", kortit: ".xl .car", suodatin: ".xl-hb .bar", valikko: "#xl-makes", html: SHELL(`<link rel="stylesheet" href="${B}listings.css"><link rel="stylesheet" href="${B}home-search.css">`, `<div class="xh"><section class="hero"><div class="in"><div><h1>Auto ulkomailta</h1><p class="lead">x</p></div><div class="row"></div><div class="vq"><div class="search"><div class="types"><button class="type" aria-pressed="false">Sedan</button><button class="type" aria-pressed="false">Maastoauto</button></div><div class="fields"><select></select><select></select><select></select></div><div class="sbar"><button>Tyhjennä</button><button>Lisää hakuehtoja</button><button>Hae</button></div></div></div></div></section><div class="listhead"><h2>x</h2></div><div class="grid" id="grid"></div></div><div class="xl" id="xh-feat" data-mode="featured" data-limit="12" data-list="/autot/" data-base="${B}" data-offer="/?page_id=81"></div><script src="${B}home-search.js"></script><script src="${B}listings.js"></script>`) },
  { nimi: "Autot", kortit: ".xl .car", suodatin: ".xl .bar", valikko: "#xl-makes", html: SHELL(`<link rel="stylesheet" href="${B}listings.css">`, `<div class="xl" data-base="${B}" data-offer="/?page_id=81"></div><script src="${B}listings.js"></script>`) },
  { nimi: "Autoverolaskuri", laskuri: true, html: SHELL(`<link rel="stylesheet" href="${B}calc.css">`, `<div class="xac" data-base="${B}"></div><script src="${B}calc.js"></script>`) },
];
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const pg = PAGES.find((p) => u === `/_p/${p.nimi}.html`);
  if (pg) { res.writeHead(200, { "content-type": MIME[".html"] }); return res.end(pg.html); }
  const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "access-control-allow-origin": "*", "content-length": fs.statSync(f).size }); fs.createReadStream(f).pipe(res);
}).listen(PORT);
let pw; try { pw = await import("playwright"); } catch { pw = null; }
const res = { at: new Date().toISOString(), sivut: [], virhe: null };
if (!pw) { res.virhe = "playwright puuttuu"; }
else {
  const browser = await pw.chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" }).catch(async () => pw.chromium.launch());
  const LAITTEET = [
    { laite: "mobiili", ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, cpu: 4 },
    { laite: "tietokone", ctx: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, cpu: 1 },
  ];
  const MITTARI = `window.__m = { cls: 0, lcp: 0 };
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch (e) {}`;
  for (const lt of LAITTEET) for (const pg of PAGES) {
    const ctx = await browser.newContext(lt.ctx);
    await ctx.addInitScript(MITTARI);
    const p = await ctx.newPage(), errs = [], failed = []; let tavut = 0;
    p.on("response", async (r) => { try { const h = r.headers()["content-length"]; if (h) tavut += +h; } catch {} });
    p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 160)));
    p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
    p.on("requestfailed", (r) => failed.push(r.url()));
    const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: lt.cpu });
    const r = { nimi: pg.nimi, laite: lt.laite, virheet: [...new Set(errs)].slice(0, 5) };
    try {
      const t0 = Date.now(); await p.goto(`${B}_p/${pg.nimi}.html`);
      if (pg.laskuri) {
        await p.waitForSelector(".xac button, .xac input", { timeout: 30000 }); r.ensimmainenMs = Date.now() - t0;
        const btn = p.getByText(/Esimerkki/i).first(); if (await btn.count()) { await btn.click(); await p.waitForTimeout(4000); }
        const txt = (await p.locator(".xac").innerText()).replace(/\s+/g, " "); r.tulosOk = /verotusarvo|autovero/i.test(txt) && /\d/.test(txt) && !/lataus epäonnistui/i.test(txt);
      } else {
        await p.waitForSelector(pg.kortit, { timeout: 45000 }); r.ensimmainenMs = Date.now() - t0; await p.waitForTimeout(6000);
        r.kortteja = await p.locator(pg.kortit).count();
        /* Suodatinpalkki (16.12.2026, PR 93 -regressio): palkin pitää olla näkyvissä (korkeus > 0) ja merkkivalikon täynnä ilman koko datan odotusta */
        r.suodatinNakyy = await p.evaluate((a) => { const e = document.querySelector(a.s), d = document.querySelector(a.v), b = e && e.getBoundingClientRect(); return !!e && b.height > 0 && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden" && !!d && d.options.length >= 5; }, { s: pg.suodatin, v: pg.valikko });
        const im = await p.$$eval(`${pg.kortit} .ph img`, (is) => is.filter((i) => i.getAttribute("src")).map((i) => ({ ok: i.complete && i.naturalWidth > 0, vis: i.getBoundingClientRect().top < innerHeight * 2 })));
        const nak = im.filter((x) => x.vis); r.kuviaNakyvissa = nak.length; r.kuviaRikki = nak.filter((x) => !x.ok).length;
      }
      /* OK-napin vaste (16.12.2026): Merkki-valikon OK -> valikko pois seuraavaan ruutuun (Event Timing: klikkauksesta seuraavaan piirtoon). Raja 200 ms hidastetulla suorittimella; ei muuta mitään pysyvästi. */
      if (pg.nimi === "Autot") {
        try {
          await p.evaluate(() => { window.__okEv = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__okEv.push(e.duration); }).observe({ type: "event", durationThreshold: 16 }); } catch (e) {} });
          await p.locator('.bar .cb[data-k="make"] .pk-open').first().click({ force: true }); await p.waitForSelector(".vpk", { timeout: 5000 });
          await p.locator(".vpk-n").nth(1).click(); await p.evaluate(() => { window.__okEv.length = 0; });
          await p.locator(".vpk-ok").click(); await p.waitForTimeout(1500);
          const ev = await p.evaluate(() => window.__okEv.slice()); r.okVasteMs = ev.length ? Math.round(Math.max.apply(null, ev)) : 0;
          if (await p.locator(".vpk").count()) { await p.locator(".vpk-ok").click(); await p.waitForTimeout(500); }
        } catch (e) { r.okVasteVirhe = String(e.message).slice(0, 100); }
      }
      /* FAQPage-skeema (16.12.2026): script#velo-faq-ld on validia JSON-LD:tä, FAQPage + vähintään 3 kysymystä ja vastausta; JS-virheet lasketaan jo virheet-listaan */
      await p.waitForFunction(() => document.getElementById("velo-faq-ld"), null, { timeout: 8000 }).catch(() => {});
      r.faqOk = await p.evaluate(() => { try { const e = document.getElementById("velo-faq-ld"); if (!e || e.type !== "application/ld+json") return false; const j = JSON.parse(e.text); return j["@type"] === "FAQPage" && Array.isArray(j.mainEntity) && j.mainEntity.length >= 3 && j.mainEntity.every((q) => q["@type"] === "Question" && q.name && q.acceptedAnswer && q.acceptedAnswer["@type"] === "Answer" && q.acceptedAnswer.text); } catch (e) { return false; } });
      /* Näkyvä UKK (16.12.2026): details-haitari on sivulla, sen kysymykset ja vastaukset ovat samat kuin JSON-LD:ssä (Googlen ehto: merkitty teksti näkyvissä) */
      await p.waitForFunction(() => document.getElementById("velo-faq"), null, { timeout: 4000 }).catch(() => {});
      r.faqNakyy = await p.evaluate(() => { try { const w = document.getElementById("velo-faq"), e = document.getElementById("velo-faq-ld"); if (!w || !e) return false; const j = JSON.parse(e.text).mainEntity, d = w.querySelectorAll("details"); if (d.length !== j.length || w.getBoundingClientRect().height <= 0) return false; return j.every((q, i) => d[i].querySelector("summary").textContent === q.name && d[i].querySelector("p").textContent === q.acceptedAnswer.text); } catch (e) { return false; } });
      r.ylivuoto = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const m = await p.evaluate(() => window.__m || {}); r.cls = Math.round((m.cls || 0) * 1000) / 1000; r.lcpMs = Math.round(m.lcp || 0); r.siirtoKt = Math.round(tavut / 1024);
      /* Kevyt etusivu + taustalämmitys (Patrik 16.12.2026): koko data/listings.json ei saa alkaa latautua ennen ensimmäistä piirtoa
         (FCP) eikä ensimmäisten 300 ms aikana; sen jälkeen taustalämmitys on sallittu ja odotettu (valikot valmiina klikatessa). */
      if (pg.nimi === "Etusivu") {
        const ajat = await p.evaluate(() => { const f = performance.getEntriesByName("first-contentful-paint")[0], l = performance.getEntriesByType("resource").filter((e) => /data\/listings\.json/.test(e.name))[0]; return { fcp: f ? Math.round(f.startTime) : null, koko: l ? Math.round(l.startTime) : null }; });
        r.fcpMs = ajat.fcp; r.kokoDataAlkaaMs = ajat.koko;
        r.kokoDataEnnenPiirtoa = ajat.koko != null && (ajat.fcp == null || ajat.koko < Math.max(ajat.fcp, 300));
        r.taustalammitys = ajat.koko != null; /* tieto: lämmitys käynnistyi ilman kosketusta (odotettu) */
      }
    } catch (e) { r.virhe = String(e.message).slice(0, 160); }
    res.sivut.push(r); await ctx.close();
  }
  await browser.close();
}
srv.close(); fs.writeFileSync(out, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res));
