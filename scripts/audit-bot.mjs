#!/usr/bin/env node
// AutoVelo 24/7 -syväskanneri (Patrik 15.12.2026).
// VAIN LUKEE, TESTAA JA RAPORTOI. Ei koskaan muuta koodia, dataa, asetuksia, WordPressiä eikä GitHubin asetuksia.
// Ainoa kirjoitus: yhden GitHub Issuen ("AutoVelo 24/7 Tuomioistuin & Tilanneraportti") runko + kommentti uusista kriittisistä havainnoista.
// 0 € kulut: vain ilmaiset julkiset osoitteet (sivusto, jsDelivr, viranomaissivut, GitHub API, PageSpeed Insights).
//
// Käyttö:
//   node scripts/audit-bot.mjs                 täysi ajo (Actions: GITHUB_TOKEN + GITHUB_REPOSITORY), päivittää Issuen
//   node scripts/audit-bot.mjs --dry           ei kirjoita Issueen, tulostaa raportin (paikallinen testi)
//   node scripts/audit-bot.mjs --offline --dry vain repon omat tiedostot, ei verkkoa
//   node scripts/audit-bot.mjs --selftest      itsetesti ilman verkkoa (PR-testit)
//   --ajastus "<cron>"                         workflow antaa github.event.schedule: ohittaa väärän vuodenajan cronin
//   --out raportti.md                          kirjoittaa raportin myös tiedostoon
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const OFFLINE = flag("--offline"), DRY = flag("--dry") || flag("--offline");
const REPO = process.env.GITHUB_REPOSITORY || "ayritys11-svg/xauto-data";
const TOKEN = process.env.GITHUB_TOKEN || "";

// ---------- Apurit ----------
const readJson = (p, d = null) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8")); } catch { return d; } };
const fmt = (n) => (n == null || isNaN(n) ? "–" : Math.round(n).toLocaleString("fi-FI").replace(/ /g, " "));
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const hoursAgo = (iso, now) => (iso ? (now - new Date(iso)) / 36e5 : Infinity);

export function helsinki(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("fi-FI", { timeZone: "Europe/Helsinki", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const off = +(String(p.timeZoneName || "").match(/[+-]\d+/) || [2])[0];
  return { off, txt: `${+p.day}.${+p.month}.${p.year} klo ${p.hour}.${p.minute}`, kk: `${p.year}-${p.month}` };
}

// Cron on UTC:ssä. Workflow sisältää talvi- (UTC+2) ja kesäajan (UTC+3) cronit; ajetaan vain se, joka osuu Suomen
// ajoon 07:30 / 14:30 / 21:30. Tunnistetaan cronin tunneista: talvi 5,12,19 ja kesä 4,11,18.
export function ajastusOK(cron, now = new Date(), ajat = ["07:30", "14:30", "21:30"]) {
  if (!cron) return { ok: true, syy: "käsin käynnistetty" };
  const m = cron.trim().split(/\s+/);
  const tunnit = (m[1] || "").split(",").map(Number);
  const { off } = helsinki(now);
  const halutut = ajat.map((a) => (+a.split(":")[0] - off + 24) % 24);
  const ok = tunnit.every((t) => halutut.includes(t));
  return { ok, syy: ok ? `UTC+${off}, cron osuu Suomen aikaan` : `UTC+${off}: tämä cron on toisen vuodenajan, ohitetaan` };
}

async function http(url, { method = "GET", timeout = 15000, headers = {}, body, text = true } = {}) {
  if (OFFLINE) return { ok: false, status: 0, ms: 0, err: "offline", headers: {} };
  const t0 = Date.now();
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { method, headers: { "user-agent": "AutoVelo-audit-bot/1.0 (+github actions, read-only)", ...headers }, body, signal: ac.signal, redirect: "follow" });
    const h = Object.fromEntries(r.headers.entries());
    let data = null;
    if (method !== "HEAD") data = text ? await r.text() : Buffer.from(await r.arrayBuffer());
    return { ok: r.ok, status: r.status, ms: Date.now() - t0, headers: h, data, url: r.url };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, err: e.name === "AbortError" ? "aikakatkaisu" : e.message, headers: {} };
  } finally { clearTimeout(tm); }
}

async function gh(p, { method = "GET", body } = {}) {
  if (!TOKEN || OFFLINE) return null;
  const r = await http(`https://api.github.com/${p}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { authorization: `Bearer ${TOKEN}`, accept: "application/vnd.github+json", "content-type": "application/json" } });
  if (!r.ok) { console.log(`GitHub API ${method} ${p}: ${r.status} ${r.err || ""}`); return null; }
  try { return JSON.parse(r.data); } catch { return null; }
}

// ---------- HTML-jäsennys (ei riippuvuuksia) ----------
const attr = (tag, n) => { const m = tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return m ? (m[1] ?? m[2] ?? m[3]) : null; };
export function parseHtml(html, base) {
  const tags = (re) => html.match(re) || [];
  // Linkit ja kuvat vain varsinaisesta HTML:stä: skriptien merkkijonot ('+t[1]+') eivät ole oikeita osoitteita
  const body = html.replace(/<script\b[\s\S]*?<\/script\s*[^>]*>|<style\b[\s\S]*?<\/style\s*[^>]*>/gi, " ");
  const btags = (re) => body.match(re) || [];
  const okUrl = (u) => !!u && !/^(#|javascript:|mailto:|tel:|data:)/i.test(u) && !/['"]\s*\+|\+\s*['"]|^null$|^undefined$/.test(u.trim());
  const metas = tags(/<meta\b[^>]*>/gi);
  const meta = (k) => { for (const t of metas) { const n = (attr(t, "name") || attr(t, "property") || "").toLowerCase(); if (n === k) return attr(t, "content"); } return null; };
  const abs = (u) => { try { return new URL(u.replace(/&amp;/g, "&"), base).href; } catch { return null; } };
  const links = btags(/<a\b[^>]*>[\s\S]*?<\/a>/gi).map((a) => ({ href: attr(a, "href"), text: a.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }));
  const imgs = btags(/<img\b[^>]*>/gi).filter((t) => okUrl(attr(t, "src"))).map((t) => ({ src: abs(attr(t, "src")), alt: attr(t, "alt") }));
  const scripts = tags(/<script\b[^>]*\bsrc\s*=[^>]*>/gi).map((t) => abs(attr(t, "src")));
  const styles = tags(/<link\b[^>]*>/gi).filter((t) => /stylesheet/i.test(attr(t, "rel") || "")).map((t) => abs(attr(t, "href")));
  const bases = tags(/\bdata-base\s*=\s*"[^"]*"/gi).map((t) => t.replace(/^.*?"|"$/g, ""));
  const text = html.replace(/<script\b[\s\S]*?<\/script\s*[^>]*>|<style\b[\s\S]*?<\/style\s*[^>]*>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  return {
    title: (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || null,
    desc: meta("description"), robots: meta("robots"), viewport: meta("viewport"), ogTitle: meta("og:title"), ogImage: meta("og:image"),
    canonical: (tags(/<link\b[^>]*rel=["']?canonical[^>]*>/gi)[0] && attr(tags(/<link\b[^>]*rel=["']?canonical[^>]*>/gi)[0], "href")) || null,
    lang: attr((html.match(/<html\b[^>]*>/i) || [""])[0], "lang"),
    h1: tags(/<h1\b/gi).length, jsonld: tags(/application\/ld\+json/gi).length,
    links, imgs, scripts, styles, bases, text, okUrl,
  };
}

// jsDelivr-viittausten luokittelu: @main / @<sha> / muu
export function cdnRefs(urls) {
  return urls.filter(Boolean).filter((u) => /^https?:\/\/cdn\.jsdelivr\.net\/gh\/[^/]+\/xauto-data@/i.test(u)).map((u) => {
    const ref = u.match(/xauto-data@([^/]+)\//i)?.[1] || "";
    return { url: u, ref, tyyppi: ref === "main" ? "main" : ref === "julkaisu" ? "julkaisu" : /^[0-9a-f]{7,40}$/i.test(ref) ? "sha" : "muu" };
  });
}

// VELO-lataajan haara: julkaisu (normaali), main (vanha) tai sha (hätäpaluu). 16.12.2026: tunnistaa myös Autot-sivun muodon,
// jossa B on alias (B=J / B=M) ja F on varaversion kiinteä sha; varaversion sha ei ole hätäpaluu eikä aiheuta varoitusta.
export function lataaja(html) {
  if (!/VeloLoad/.test(html || "")) return null;
  const v = {}; for (const m of html.matchAll(/\b([MJFB])\s*=\s*["']([^"']+)["']/g)) if (!(m[1] in v)) v[m[1]] = m[2];
  const alias = (html.match(/\bB\s*=\s*([MJF])\b(?!\s*=\s*["'])/) || [])[1];
  const B = v.B || (alias && v[alias]) || "";
  const vara = (v.F || "").match(/xauto-data@([0-9a-f]{7,40})\b/i)?.[1] || null;
  const url = B || (/xauto-data@julkaisu\//.test(html) ? v.J || "@julkaisu" : "");
  const haara = /@julkaisu/.test(url) ? "julkaisu" : /@main\//.test(url) ? "main" : /@[0-9a-f]{7,40}\b/i.test(url) ? "sha" : /xauto-data@julkaisu\//.test(html) ? "julkaisu" : "sha";
  return { url, haara, vara };
}

// PageSpeedin tarkat syyt (Lighthouse-raportista): mittarit, LCP-elementti, suurimmat säästöt, raskaimmat tiedostot
export function psiSyyt(lh) {
  const a = lh?.audits || {}, out = [], kb = (x) => `${Math.round((x || 0) / 1024)} kt`, lyh = (u) => String(u || "").replace(/^https?:\/\//, "").replace(/\?.*$/, "").slice(0, 90);
  const m = ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "speed-index", "server-response-time"].map((k) => a[k]?.displayValue ? `${a[k].title}: ${a[k].displayValue}` : null).filter(Boolean);
  if (m.length) out.push(`Mittarit: ${m.join(" · ")}`);
  const el = a["largest-contentful-paint-element"]?.details?.items?.flatMap((x) => x.items || [x]).find((x) => x.node)?.node;
  if (el) out.push(`Hitain näkyvä osa (LCP): ${(el.nodeLabel || "").slice(0, 80)} <${(el.snippet || "").replace(/[<>]/g, "").slice(0, 80)}>`);
  const op = Object.values(a).filter((x) => x?.details?.type === "opportunity" && (x.details.overallSavingsMs || 0) >= 150).sort((x, y) => y.details.overallSavingsMs - x.details.overallSavingsMs).slice(0, 6);
  for (const x of op) out.push(`Säästö ${Math.round(x.details.overallSavingsMs)} ms: ${x.title} (${(x.details.items || []).slice(0, 3).map((i) => `${lyh(i.url)}${i.wastedBytes ? " " + kb(i.wastedBytes) : ""}`).join(", ")})`);
  const tw = a["total-byte-weight"]; if (tw?.numericValue) out.push(`Sivun koko yhteensä ${kb(tw.numericValue)}. Raskaimmat: ${(tw.details?.items || []).slice(0, 6).map((i) => `${lyh(i.url)} ${kb(i.totalBytes)}`).join(", ")}`);
  const bt = a["bootup-time"]?.details?.items; if (bt?.length) out.push(`JavaScriptin suoritus: ${bt.slice(0, 5).map((i) => `${lyh(i.url)} ${Math.round(i.total)} ms`).join(", ")}`);
  const mt = a["mainthread-work-breakdown"]?.details?.items; if (mt?.length) out.push(`Pääsäie: ${mt.slice(0, 4).map((i) => `${i.groupLabel || i.group} ${Math.round(i.duration)} ms`).join(", ")}`);
  const lcpd = a["largest-contentful-paint-element"]?.details; if (lcpd) out.push(`LCP-erittely: ${JSON.stringify(lcpd).replace(/"(boundingRect|lhId|path|selector)":("[^"]*"|\{[^}]*\}),?/g, "").slice(0, 420)}`);
  const nr0 = a["network-requests"]?.details?.items; if (nr0?.length) out.push(`Hitaimmat pyynnöt (valmistuu ms): ${nr0.slice().sort((x, y) => (y.networkEndTime || 0) - (x.networkEndTime || 0)).slice(0, 6).map((i) => `${lyh(i.url)} ${Math.round(i.networkEndTime)} (${kb(i.transferSize)})`).join(", ")}`);
  const nr = a["network-requests"]?.details?.items; if (nr?.length) out.push(`Pyyntöjä ${nr.length}, joista kolmannen osapuolen: ${nr.filter((i) => !/wpcomstaging|jsdelivr|githubusercontent/.test(i.url)).length}`);
  return out;
}

// ---------- Havainnot ----------
// taso: "kriittinen" | "varoitus" | "ok" | "info". id pysyvä, jotta muutokset edelliseen ajoon voidaan laskea.
function F() {
  const list = [];
  const add = (alue, id, taso, teksti, lisa) => list.push({ alue, id, taso, teksti, lisa });
  return { list, add };
}

// ---------- A: Sivusto, nopeus, mobiili, skriptien ajantasaisuus ----------
async function osaA(cfg, f, ctx) {
  ctx.sivut = [];
  if (OFFLINE) return;
  const R = cfg.rajat, site = cfg.sivusto.replace(/\/$/, "");
  ctx.sivut = [];
  const host = new URL(site).host;
  for (const s of cfg.sivut) {
    const url = site + s.polku;
    const r = await http(url, { timeout: R.aikakatkaisuMs });
    if (!r.ok) { f.add("A", `A-down-${s.polku}`, "kriittinen", `${s.nimi} (${url}) ei vastaa: ${r.status || r.err}`); continue; }
    const p = parseHtml(r.data, url);
    ctx.sivut.push({ ...s, url, ms: r.ms, html: r.data, kb: Math.round(r.data.length / 1024), p, xrobots: r.headers["x-robots-tag"] || "" });
    f.add("A", `A-ms-${s.polku}`, r.ms > R.hidasSivuMs ? "varoitus" : "ok", `${s.nimi}: HTML ${r.ms} ms, ${Math.round(r.data.length / 1024)} kt${r.ms > R.hidasSivuMs ? ` (yli ${R.hidasSivuMs} ms)` : ""}`);
    if (!p.viewport) f.add("A", `A-viewport-${s.polku}`, "kriittinen", `${s.nimi}: mobiilin viewport-meta puuttuu`);
    // jsDelivr: @main vai lukittu sha
    // Myös VELO @main -lataajan inline-skriptin osoitteet (B = @main, F = varaversio ei ole käytössä normaalisti)
    const lat = lataaja(r.data), inl = lat?.url || null;
    const refs = cdnRefs([...p.scripts, ...p.styles, ...p.bases, inl]);
    if (lat) { ctx.lataaja = ctx.lataaja || lat.haara; f.add("A", `A-lataaja-${s.polku}`, lat.haara === "sha" ? "varoitus" : "ok", `${s.nimi}: VELO-lataaja ${lat.haara === "julkaisu" ? "käyttää julkaisuhaaraa (@julkaisu, julkaise.yml siirtää sen mainiin automaattisesti)" : lat.haara === "main" ? "käyttää @main-haaraa (vanha tapa: odotettu on @julkaisu)" : `osoittaa lukittuun versioon (${inl}): hätäpaluu päällä?`}`); }
    // Julkaisu-/main-lataajan varaversion (F) sha on odotettu viite, ei hätäpaluu: ei varoitusta
    const shat = [...new Set(refs.filter((x) => x.tyyppi === "sha").map((x) => x.ref))].filter((x) => !(lat && lat.haara !== "sha" && lat.vara && (lat.vara.startsWith(x) || x.startsWith(lat.vara))));
    const main = refs.filter((x) => x.tyyppi === "main").length;
    if (shat.length) {
      const vanha = shat.filter((x) => !ctx.head.startsWith(x.slice(0, 7)) && !x.startsWith(ctx.head.slice(0, 7)));
      f.add("A", `A-sha-${s.polku}`, vanha.length ? "varoitus" : "info", vanha.length
        ? `${s.nimi}: lataa lukitun version @${vanha.map((x) => x.slice(0, 7)).join(", @")}, main on @${ctx.head.slice(0, 7)} → uusimmat muutokset eivät näy`
        : `${s.nimi}: lataa lukitun version @${shat[0].slice(0, 7)} (= main nyt)`);
    } else if (main) f.add("A", `A-main-${s.polku}`, "ok", `${s.nimi}: lataa ${main} tiedostoa @main-haarasta`);
    else if (refs.some((x) => x.tyyppi === "julkaisu") || lat?.haara === "julkaisu") f.add("A", `A-main-${s.polku}`, "ok", `${s.nimi}: lataa tiedostot julkaisuhaarasta`);
    else if (!refs.length && s.polku !== "/") f.add("A", `A-noref-${s.polku}`, "varoitus", `${s.nimi}: sivulta ei löytynyt xauto-data-latausta`);
  }
  // Rikkinäiset kuvat ja sisäiset linkit (staattinen HTML; JS:n piirtämät autokortit eivät näy tässä)
  const imgs = [...new Set(ctx.sivut.flatMap((s) => s.p.imgs.map((i) => i.src)).filter((u) => u && /^https?:/.test(u)))].slice(0, R.maxKuvat);
  const rikki = [];
  for (const u of imgs) { const r = await http(u, { method: "HEAD", timeout: 10000 }); if (!r.ok && r.status !== 405) rikki.push(`${u} (${r.status || r.err})`); }
  f.add("A", "A-kuvat", rikki.length ? "varoitus" : "ok", rikki.length ? `${rikki.length}/${imgs.length} kuvaa ei lataudu` : `${imgs.length} kuvaa tarkistettu, kaikki latautuvat`, rikki.slice(0, R.esimerkkeja));
  const noAlt = ctx.sivut.flatMap((s) => s.p.imgs).filter((i) => i.alt == null || i.alt === "").length;
  if (noAlt) f.add("A", "A-alt", "info", `${noAlt} kuvalta puuttuu alt-teksti (saavutettavuus + kuvahaku)`);
  const sis = [...new Set(ctx.sivut.flatMap((s) => s.p.links.filter((l) => s.p.okUrl(l.href)).map((l) => { try { return new URL(l.href, s.url); } catch { return null; } }))
    .filter((u) => u && u.host === host && !/\/wp-(admin|login)/.test(u.pathname)).map((u) => u.origin + u.pathname))].slice(0, R.maxLinkit);
  const rl = [];
  for (const u of sis) { const r = await http(u, { method: "HEAD", timeout: 10000 }); if (r.status >= 400 || r.status === 0) rl.push(`${u} (${r.status || r.err})`); }
  f.add("A", "A-linkit", rl.length ? "varoitus" : "ok", rl.length ? `${rl.length}/${sis.length} sisäistä linkkiä rikki` : `${sis.length} sisäistä linkkiä tarkistettu, kaikki toimivat`, rl.slice(0, R.esimerkkeja));
  // jsDelivr @main: vastaako CDN:n tiedosto repon mainia + välimuistiotsakkeet (näyttää todellisen viiveen)
  const vanhat = [], otsakkeet = [], hr = ctx.lataaja === "julkaisu" ? "julkaisu" : "main";
  for (const fn of cfg.cdnTiedostot) {
    let r = await http(`https://cdn.jsdelivr.net/gh/${REPO}@${hr}/${fn}`, { text: false, timeout: R.aikakatkaisuMs });
    if (!r.ok) { await new Promise((ok) => setTimeout(ok, 5000)); r = await http(`https://cdn.jsdelivr.net/gh/${REPO}@${hr}/${fn}`, { text: false, timeout: R.aikakatkaisuMs }); }
    if (!r.ok) { vanhat.push(`${fn}: HTTP ${r.status || r.err} ${r.data ? Buffer.from(r.data).toString("utf8", 0, 160).replace(/\s+/g, " ") : ""}`); continue; }
    let local;
    if (hr === "main") { try { local = fs.readFileSync(path.join(ROOT, fn)); } catch { continue; } }
    else { const g = await http(`https://raw.githubusercontent.com/${REPO}/${hr}/${fn}`, { text: false, timeout: R.aikakatkaisuMs }); if (!g.ok) continue; local = g.data; }
    if (sha256(r.data) !== sha256(local)) vanhat.push(`${fn}: CDN:n @${hr}-kopio eri kuin GitHubin ${hr} (age ${r.headers.age || "?"} s)`);
    if (otsakkeet.length < 2) otsakkeet.push(`${fn}: cache-control "${r.headers["cache-control"] || "-"}", age ${r.headers.age || "-"} s, x-cache ${r.headers["x-cache"] || "-"}`);
  }
  if (cfg.cdnTiedostot.length && !OFFLINE) f.add("A", "A-cdn", vanhat.length ? "varoitus" : "ok", vanhat.length ? `jsDelivr @${hr} jäljessä ${vanhat.length}/${cfg.cdnTiedostot.length} tiedostossa (purku: ${hr === "main" ? "cdn-purge.yml" : "julkaise.yml"})` : `jsDelivr @${hr} = GitHubin ${hr} kaikissa ${cfg.cdnTiedostot.length} tiedostossa`, [...vanhat.slice(0, R.esimerkkeja), ...otsakkeet]);
  // Julkaisuhaara: montako sivun tiedostoa odottaa julkaisua (main → julkaisu, julkaise.yml)
  if (ctx.lataaja === "julkaisu" && TOKEN) {
    const c = await gh(`repos/${REPO}/compare/julkaisu...main`);
    if (c) {
      const sivu = (c.files || []).map((x) => x.filename).filter((x) => cfg.cdnTiedostot.includes(x) || /^(scripts\/(verotusarvo|mods)\.mjs|config\/(settings|kokonaismassa|epa-phev)\.json|img\/)/.test(x));
      const pv = c.merge_base_commit ? Math.floor((ctx.now - new Date(c.merge_base_commit.commit.committer.date)) / 864e5) : 0;
      f.add("A", "A-julkaisu", !sivu.length ? "ok" : pv > 3 ? "varoitus" : "info", !sivu.length ? "Julkaisuhaara ajan tasalla: kaikki sivun tiedostot julkaistu" : `${sivu.length} sivun tiedostoa odottaa julkaisua (julkaisu ${pv} pv vanha). Julkaise sivustolle -ajo käynnistyy itse mainiin mergetyistä sivun tiedostoista; käsiajo: Actions → Julkaise sivustolle`, sivu.slice(0, R.esimerkkeja));
    }
  }
  // PageSpeed Insights (ilmainen; avain valinnainen PSI_API_KEY). 16.12.2026: sekä mobiili että tietokone, sivut: Etusivu, Autot, Autoverolaskuri
  if (cfg.pagespeed?.kaytossa && !OFFLINE) {
    const strategiat = cfg.pagespeed.strategiat || [cfg.pagespeed.strategia || "mobile"];
    const nimet = cfg.pagespeed.nimet || {};
    ctx.psi = ctx.psi || {}; ctx.psiKaikki = [];
    const psiT0 = Date.now(), psiMaxMs = (cfg.pagespeed.maxMinuutit || 8) * 60000; /* ajon 15 min aikaraja: ylimääräiset mittaukset jäävät seuraavaan ajoon */
    for (const pth of cfg.pagespeed.sivut) {
      for (const str of strategiat) {
        if (Date.now() - psiT0 > psiMaxMs) { f.add("A", `A-psi-${str}-${pth}`, "info", `PageSpeed (${str}, ${pth}) ohitettu tällä ajolla: mittausten aikaraja ${cfg.pagespeed.maxMinuutit || 8} min täynnä`); continue; }
        const k = process.env.PSI_API_KEY ? `&key=${process.env.PSI_API_KEY}` : "";
        const id = `A-psi-${str}-${pth}`;
        const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(site + pth)}&strategy=${str}&category=performance&category=seo&category=accessibility&category=best-practices${k}`;
        let r = await http(psiUrl, { timeout: 90000 });
        if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 30000)); r = await http(psiUrl, { timeout: 90000 }); }
        if (!r.ok) { f.add("A", id, "info", `PageSpeed Insights (${str}) ei vastannut (${r.status || r.err})${k ? "" : ": ilman avainta Googlen kiintiö on jaettu ja usein täynnä. Lisää ilmainen avain GitHubin salaisuudeksi PSI_API_KEY"}`); continue; }
        try {
          const j = JSON.parse(r.data), c = j.lighthouseResult.categories, a = j.lighthouseResult.audits;
          const sc = (x) => Math.round((c[x]?.score || 0) * 100);
          const perf = sc("performance"), nimi = nimet[pth] || (pth === "/" ? "Etusivu" : pth), laite = str === "desktop" ? "Tietokone" : "Mobiili";
          const cls = a["cumulative-layout-shift"]?.numericValue;
          const huono = perf < (str === "desktop" ? 70 : 50) || (typeof cls === "number" && cls > 0.1);
          f.add("A", id, huono ? "varoitus" : "ok", `${laite} · ${nimi}: suorituskyky ${perf}/100, LCP ${a["largest-contentful-paint"]?.displayValue || "-"}, CLS ${a["cumulative-layout-shift"]?.displayValue || "-"} · SEO ${sc("seo")}, saavutettavuus ${sc("accessibility")}, käytännöt ${sc("best-practices")}`, str === "mobile" && pth === "/" ? psiSyyt(j.lighthouseResult) : undefined);
          const rec = { sivu: pth, nimi, laite: str, perf, lcp: a["largest-contentful-paint"]?.numericValue, cls, seo: sc("seo") };
          ctx.psiKaikki.push(rec);
          if (str === "mobile" && pth === "/") ctx.psi = { perf, seo: sc("seo"), lcp: a["largest-contentful-paint"]?.numericValue };
        } catch { f.add("A", id, "info", `PageSpeed-vastausta (${str}) ei voitu lukea`); }
      }
    }
  }
}

// ---------- R: Mobiilirenderöinti oikealla Chromella (scripts/audit-render.mjs, paikallinen kopio) ----------
export function osaR(cfg, f, ctx, tulos) {
  if (!tulos) return;
  if (tulos.virhe) { f.add("A", "A-render", "info", `Mobiilirenderöinti ei onnistunut tällä ajolla: ${tulos.virhe}`); return; }
  const R = cfg.rajat;
  for (const s of tulos.sivut || []) {
    const ongelmat = [];
    if (s.virhe) ongelmat.push(`sivu ei latautunut kokonaan (${s.virhe})`);
    if (s.virheet?.length) ongelmat.push(`JavaScript-virheitä: ${s.virheet.slice(0, 2).join(" | ")}`);
    if (s.kortteja === 0) ongelmat.push("yhtään autokorttia ei piirtynyt");
    if (s.suodatinNakyy === false) ongelmat.push("suodatinpalkki ei ole näkyvissä tai merkkivalikko on tyhjä");
    if (s.faqOk === false) ongelmat.push("FAQPage-skeema (script#velo-faq-ld) puuttuu tai ei ole validia JSON-LD:tä");
    if (s.faqNakyy === false) ongelmat.push("näkyvä UKK-haitari (#velo-faq) puuttuu tai sen teksti eroaa FAQPage-skeemasta (Googlen ehto: merkitty teksti näkyviin)");
    if (s.tulosOk === false) ongelmat.push("laskurin Esimerkki-tulos ei piirtynyt");
    const krit = ongelmat.length > 0;
    const muut = [];
    /* 16.12.2026: koko data saa lämmetä taustalla ensimmäisen piirron jälkeen, mutta ei ennen sitä (FCP / 300 ms) */
    if (s.kokoDataEnnenPiirtoa === true) muut.push(`etusivu alkoi ladata koko data/listings.json -tiedostoa ennen ensimmäistä piirtoa (${s.kokoDataAlkaaMs} ms, FCP ${s.fcpMs} ms): kevyt alku ei toimi`);
    if (typeof s.okVasteMs === "number" && s.okVasteMs > 200) muut.push(`Merkki-valikon OK-nappi: ruutu päivittyy vasta ${s.okVasteMs} ms klikkauksen jälkeen (raja 200 ms, hidastettu puhelin 4x): valikon sulkeminen odottaa suodatusta`);
    if (s.ylivuoto > 1) muut.push(`sivu leviää sivusuunnassa ${s.ylivuoto} px (vaakavieritys puhelimella)`);
    if (s.kuviaNakyvissa >= 3 && s.kuviaRikki / s.kuviaNakyvissa > 0.2) muut.push(`${s.kuviaRikki}/${s.kuviaNakyvissa} näkyvää kuvaa ei latautunut`);
    if (s.ensimmainenMs > R.renderMs) muut.push(`ensimmäinen sisältö vasta ${(s.ensimmainenMs / 1000).toFixed(1)} s (${s.laite === "tietokone" ? "tietokone" : "hidastettu puhelin 4x"}, raja ${R.renderMs / 1000} s)`);
    const tk = s.laite === "tietokone", lait = tk ? "tietokoneella" : "puhelimella";
    if (typeof s.cls === "number" && s.cls > (R.renderCls ?? 0.1)) muut.push(`asettelu hyppii (CLS ${s.cls}, raja ${R.renderCls ?? 0.1})`);
    const tiedot = `${s.nimi} ${lait}: ${typeof s.cls === "number" ? "CLS " + s.cls + ", " : ""}${s.lcpMs ? "LCP " + (s.lcpMs / 1000).toFixed(1) + " s, " : ""}${s.siirtoKt ? "siirretty " + s.siirtoKt + " kt, " : ""}${s.kortteja != null ? s.kortteja + " korttia, " : ""}${s.ensimmainenMs != null ? "sisältö " + (s.ensimmainenMs / 1000).toFixed(1) + (tk ? " s" : " s (hidastettu puhelin)") : ""}${s.kuviaNakyvissa != null ? `, kuvia ${s.kuviaNakyvissa - s.kuviaRikki}/${s.kuviaNakyvissa} latautui` : ""}`;
    f.add("A", tk ? `A-render-tk-${s.nimi}` : `A-render-${s.nimi}`, krit ? "kriittinen" : muut.length ? "varoitus" : "ok", krit || muut.length ? `${s.nimi} ${lait}: ${[...ongelmat, ...muut].join("; ")}` : tiedot);
  }
}

// ---------- K: Jokaisen auton kuva (kiertävä otos listings.json:sta, N / ajo; kattaa koko kannan muutamassa päivässä) ----------
export async function osaK(cfg, f, ctx, L, ajo) {
  if (OFFLINE) return;
  // Facebook Marketplace -kuvat vanhenevat nopeimmin (allekirjoitetut osoitteet): ne tarkistetaan KAIKKI joka ajolla (Patrik 15.12.2026).
  // Muut lähteet (eBay ym.) kiertävät kuten ennen: `kuviaAjo` kuvaa / ajo kiertävänä otoksena.
  const kaikki = (L?.cars || []).filter((c) => c.img && /^https?:/.test(c.img)), n = cfg.rajat.kuviaAjo || 300;
  const fb = kaikki.filter((c) => c.src === "fb"), cars = kaikki.filter((c) => c.src !== "fb");
  if (!kaikki.length) return;
  const alku = cars.length ? (((ajo || 1) - 1) * n) % cars.length : 0;
  const otos = fb.concat(Array.from({ length: Math.min(n, cars.length) }, (_, i) => cars[(alku + i) % cars.length]));
  const rikki = [], isot = [];
  let i = 0, rikkiFb = 0;
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (i < otos.length) {
      const c = otos[i++];
      const r = await http(c.img, { headers: { range: "bytes=0-0" }, text: false, timeout: 12000 });
      if (!(r.ok || r.status === 206)) { if (c.src === "fb") rikkiFb++; rikki.push(`${(c.title || c.id || "").slice(0, 40)} (${new URL(c.img).host}, ${r.status || r.err})`); }
      else { const len = +(String(r.headers["content-range"] || "").split("/")[1] || 0); if (len > 600000) isot.push(`${new URL(c.img).host} ${Math.round(len / 1024)} kt`); }
    }
  }));
  const kierros = Math.ceil(cars.length / n);
  f.add("B", "B-kuvat-kaikki", rikki.length > otos.length * 0.05 ? "varoitus" : "ok", rikki.length ? `${rikki.length}/${otos.length} tämän ajon autokuvasta ei lataudu (joista Facebook-autoja ${rikkiFb})` : `${otos.length} autokuvaa tarkistettu tällä ajolla (kaikki ${fb.length} Facebook-autoa + kiertävä otos), kaikki latautuvat (muu kanta ${cars.length} kuvaa kiertää ~${kierros} ajossa)`, rikki.slice(0, cfg.rajat.esimerkkeja));
  if (isot.length > otos.length * 0.2) f.add("B", "B-kuvat-isot", "info", `${isot.length}/${otos.length} kuvaa on yli 600 kt (hidastaa mobiilia)`, isot.slice(0, 3));
}

// ---------- B: Autokannan poikkeamavahti ----------
export function osaB(cfg, f, ctx, L) {
  const R = cfg.rajat, cars = (L && L.cars) || [], n = cars.length, now = ctx.now;
  ctx.autot = n;
  const ex = (arr, fn) => arr.slice(0, R.esimerkkeja).map(fn);
  const nimi = (c) => `${c.title || [c.year, c.make, c.model].join(" ")} (${c.vin || c.id})`;
  if (!n) { f.add("B", "B-tyhja", "kriittinen", "data/listings.json on tyhjä tai puuttuu"); return; }
  f.add("B", "B-maara", n < R.minAutot ? "kriittinen" : "ok", `${fmt(n)} autoa sivulla${n < R.minAutot ? ` (alle ${R.minAutot})` : ""}`);
  if (ctx.edellinen?.autot && n < ctx.edellinen.autot * (1 - R.pudotusPct / 100)) f.add("B", "B-pudotus", "kriittinen", `Autoja ${fmt(ctx.edellinen.autot)} → ${fmt(n)} (yli ${R.pudotusPct} % pudotus edellisestä ajosta)`);
  const ika = hoursAgo(L.updated, now);
  f.add("B", "B-tuoreus", ika > R.listingsMaxIkaH ? "kriittinen" : "ok", `Autolista päivitetty ${Math.round(ika)} h sitten${ika > R.listingsMaxIkaH ? " (yöajo ei ole onnistunut)" : ""}`);
  const nolla = cars.filter((c) => !(c.priceUsd > 0) || !(c.total?.mid > 0));
  if (nolla.length) f.add("B", "B-nolla", "kriittinen", `${nolla.length} autolla nolla- tai puuttuva hinta`, ex(nolla, nimi));
  const kerroin = cars.filter((c) => c.priceUsd > 0 && c.total?.mid > 0 && c.fx).map((c) => ({ c, k: c.total.mid / (c.priceUsd / c.fx) }));
  const outK = kerroin.filter((x) => x.k > R.hintaKerroinMax || x.k < R.hintaKerroinMin).sort((a, b) => b.k - a.k);
  f.add("B", "B-kerroin", outK.length ? "varoitus" : "ok", outK.length ? `${outK.length} autolla loppuhinta / ostohinta poikkeava (< ${R.hintaKerroinMin} tai > ${R.hintaKerroinMax})` : "Loppuhinta / ostohinta normaalilla välillä kaikilla", ex(outK, (x) => `${nimi(x.c)}: ${fmt(x.c.priceUsd)} $ → ${fmt(x.c.total.mid)} € (×${x.k.toFixed(1)})`));
  const va = cars.filter((c) => c.autovero?.VLo && c.priceUsd > 0 && c.fx).map((c) => ({ c, k: c.autovero.VLo / (c.priceUsd / c.fx) })).filter((x) => x.k > R.verotusarvoKerroinMax).sort((a, b) => b.k - a.k);
  f.add("B", "B-verotusarvo", va.length ? "varoitus" : "ok", va.length ? `${va.length} autolla verotusarvon alaraja yli ${R.verotusarvoKerroinMax} × ostohinta (todennäköinen väärä verrokki tai malli)` : "Verotusarvot järkevässä suhteessa ostohintaan", ex(va, (x) => `${nimi(x.c)}: ostohinta ${fmt(x.c.priceUsd / x.c.fx)} €, verotusarvo ${fmt(x.c.autovero.VLo)}–${fmt(x.c.autovero.VHi)} € (×${x.k.toFixed(1)}), Suomen vertailuhinta ${fmt(x.c.fiPrice)} €`));
  const pr = cars.filter((c) => Array.isArray(c.rows?.tax) && c.autovero?.VLo && c.autovero?.VHi).map((c) => ({ c, p: ((c.rows.tax[0] + c.rows.tax[1]) / 2) / ((c.autovero.VLo + c.autovero.VHi) / 2) * 100 }));
  const yli = pr.filter((x) => x.p > 50.5 || x.p < 0);
  f.add("B", "B-veropct", yli.length ? "kriittinen" : "ok", yli.length ? `${yli.length} autolla veroprosentti yli 50 % katon tai negatiivinen` : `Veroprosentit 0–50 % välillä (${pr.length} autoa)`, ex(yli, (x) => `${nimi(x.c)}: ${x.p.toFixed(1)} %`));
  const saasto = cars.filter((c) => c.savingPct > R.maxSaastoPct);
  if (saasto.length) f.add("B", "B-saasto", "varoitus", `${saasto.length} autolla säästö yli ${R.maxSaastoPct} % (liian hyvää ollakseen totta? tarkista vertailuhinta)`, ex(saasto.sort((a, b) => b.savingPct - a.savingPct), (c) => `${nimi(c)}: säästö ${c.savingPct} % (${fmt(c.saving)} €)`));
  const km = cars.filter((c) => c.km == null);
  f.add("B", "B-km", pct(km.length, n) > R.kmPuuttuuMaxPct ? "varoitus" : "ok", `Mittarilukema puuttuu ${km.length} autolta (${pct(km.length, n)} %)`);
  const img = cars.filter((c) => !c.img);
  if (img.length) f.add("B", "B-kuva", "varoitus", `${img.length} autolta puuttuu pääkuva`, ex(img, nimi));
  const orig = cars.filter((c) => !c.origin_country);
  if (orig.length) f.add("B", "B-origin", "varoitus", `${orig.length} autolta puuttuu origin_country (CLAUDE.md kohta 5)`);
  // Tuplat: sama VIN tai sama sormenjälki eri tunnuksella
  const vin = new Map(), fp = new Map(), tupla = [];
  for (const c of cars) {
    if (c.vin) { if (vin.has(c.vin)) tupla.push(`VIN ${c.vin} kahdesti`); vin.set(c.vin, c); }
    const k = [c.make, c.model, c.year, c.priceUsd, c.miles].join("|");
    if (c.miles > 500 && fp.has(k) && fp.get(k).vin !== c.vin) tupla.push(`${nimi(c)} ≈ ${nimi(fp.get(k))}`);
    fp.set(k, c);
  }
  f.add("B", "B-tupla", tupla.length ? "varoitus" : "ok", tupla.length ? `${tupla.length} mahdollista tuplailmoitusta` : "Ei tuplailmoituksia", tupla.slice(0, R.esimerkkeja));
  // Julkaisusäännön rajatapaukset
  const j = cfg._julk || { hintaKerroin: 1.15, harvinainenRaja: 2000 };
  const syyt = {}; cars.forEach((c) => { syyt[c.julkaisusyy || "(puuttuu)"] = (syyt[c.julkaisusyy || "(puuttuu)"] || 0) + 1; });
  const raja15 = cars.filter((c) => c.fiPrice && c.total?.mid / c.fiPrice >= j.hintaKerroin - 0.02 && c.total.mid / c.fiPrice <= j.hintaKerroin).length;
  const raja2k = cars.filter((c) => c.julkaisuKpl >= j.harvinainenRaja * 0.95 && c.julkaisuKpl < j.harvinainenRaja).length;
  const harv = syyt["harvinainen < 2 000 kpl"] || 0;
  f.add("B", "B-julkaisu", pct(harv, n) > R.harvinainenMaxOsuusPct ? "varoitus" : "info",
    `Julkaisusyyt: ${Object.entries(syyt).map(([k, v]) => `${k} ${fmt(v)}`).join(", ")}. Rajalla: ${raja15} autoa 13–15 % kalliimpia, ${raja2k} autoa 1 900–1 999 kpl${pct(harv, n) > R.harvinainenMaxOsuusPct ? `. ${pct(harv, n)} % pääsee sivulle pelkän harvinaisuuden perusteella: hintaehto ei käytännössä suodata` : ""}`);
  if (syyt["(puuttuu)"]) f.add("B", "B-julkaisu-puuttuu", "varoitus", `${syyt["(puuttuu)"]} autolta puuttuu julkaisusyy`);
  // Kuvaukset ja varusteet (data/x/VIN.json)
  const xdir = path.join(ROOT, "data/x");
  if (fs.existsSync(xdir)) {
    let d = 0, v = 0, t = 0, m = 0;
    for (const c of cars) {
      const id = c.vin || c.id; let x = null;
      try { x = JSON.parse(fs.readFileSync(path.join(xdir, `${id}.json`), "utf8")); } catch { m++; continue; }
      if (x.d) d++; if (x.v?.length) v++; if (x.t?.length) t++;
    }
    const kp = pct(d, n);
    f.add("B", "B-kuvaus", kp < 50 ? "varoitus" : "info", `Myyjän kuvaus ${pct(d, n)} %, varusteet ${pct(v, n)} %, turvallisuusvarusteet ${pct(t, n)} % autoista${m ? `, ${m} autolta puuttuu lisätietotiedosto` : ""}`);
  }
  // Tietolähteet (Uuden mallin tiedonhakija, Patrik 15.12.2026): autot, joiden massa / mitat / valot / todistus jäi oletuksen varaan (od), ja täysin uudet mallit (um).
  // Vain tiedoksi: oletus on turvallinen arvio, mutta uusi malli kannattaa lisätä taulukkoon (config/kokonaismassa.json, config/roro-mitat.json).
  const od = cars.filter((c) => Array.isArray(c.od) && c.od.length), um = cars.filter((c) => c.um);
  const odMalli = {}; for (const c of od) { const k = `${c.make} ${c.model}`; odMalli[k] = odMalli[k] || { n: 0, mit: new Set() }; odMalli[k].n++; c.od.forEach((x) => odMalli[k].mit.add(x)); }
  const odLista = Object.entries(odMalli).sort((a, b) => b[1].n - a[1].n).slice(0, R.esimerkkeja).map(([k, v]) => `${k}: ${v.n} autoa (${[...v.mit].join(", ")})`);
  f.add("B", "B-oletus", od.length ? "info" : "ok", od.length ? `${od.length} autolla massa, mitat, valot tai todistus perustuu oletukseen (ei viranomaislähteeseen): ${[...new Set(od.map((c) => `${c.make} ${c.model}`))].length} mallia. Uusia malleja ilman taulukkoriviä: ${um.length} autoa` : "Kaikilla autoilla massa ja mitat tulivat viranomaislähteestä tai taulukosta", odLista);
  if (Array.isArray(L.failedSearches) && L.failedSearches.length) f.add("B", "B-haut", "info", `${L.failedSearches.length} hakua epäonnistui viime yöajossa: ${L.failedSearches.slice(0, 8).join(", ")}`);
  ctx.harvOsuus = pct(harv, n); ctx.vaOutliers = va.length;
}

// ---------- B2: Laajennettu datan laatu ja laskurin eheys (Patrik 16.12.2026, 0 €, vain lukee) ----------
// Kaikki raja-arvot ovat hälytysrajoja (config/audit-bot.json → rajat), eivät vaikuta hintoihin.
// N2-rekisteröintiluokka (GVWR > 3 500 kg): listan `n2`-merkintä (yöajo 16.12.2026 alkaen), muuten valitun luokan merkintä tai raskaan sarjan malli
// (F-250/350/450, RAM/Dodge 2500–5500, Silverado/Sierra 2500/3500) kunnes yöajo on päivittänyt listan.
export function onN2(c) {
  if (!c) return false;
  if (c.n2 || c.vc?.def === "N2" || c.vc?.duty?.n2 || (c.vc?.facts?.gvwr_kg_lo ?? 0) > 3500) return true;
  const t = `${c.make || ""} ${c.model || ""} ${c.title || ""}`.toUpperCase();
  return /\bF[- ]?(250|350|450|550)\b/.test(t) || /\b(RAM|DODGE)\b.*\b(2500|3500|4500|5500)\b/.test(t) || /\b(SILVERADO|SIERRA)\b.*\b(2500|3500)\b/.test(t);
}

export function osaB2(cfg, f, ctx, L) {
  const R = cfg.rajat, cars = (L && L.cars) || [], n = cars.length, now = ctx.now;
  if (!n) return;
  const ex = (arr, fn) => arr.slice(0, R.esimerkkeja).map(fn);
  const nimi = (c) => `${c.title || [c.year, c.make, c.model].join(" ")} (${c.vin || c.id})`;
  const yhteensa = (id, arr, teksti, taso = "varoitus", fn = nimi) => f.add("B", id, arr.length ? taso : "ok", arr.length ? `${arr.length} autoa (${pct(arr.length, n)} %): ${teksti}` : `Ei löydöksiä: ${teksti}`, ex(arr, fn));
  // Kuvat
  const ei1 = cars.filter((c) => (c.photos ?? 0) <= 1 && c.img);
  yhteensa("B-kuvat-yksi", ei1, "vain yksi kuva (1 kuva myy huonosti, tavoite 5+)", pct(ei1.length, n) > R.yksiKuvaMaxPct ? "varoitus" : "info");
  // Myyjän kuvaus ja varustelista (data/x/VIN.json)
  const xdir = path.join(ROOT, "data/x");
  if (fs.existsSync(xdir)) {
    const eiKuv = [], eiVar = [];
    for (const c of cars) {
      let x = null; try { x = JSON.parse(fs.readFileSync(path.join(xdir, `${c.vin || c.id}.json`), "utf8")); } catch {}
      if (!x?.d) eiKuv.push(c);
      if (!x?.v?.length) eiVar.push(c);
    }
    yhteensa("B-kuvaus-puuttuu", eiKuv, "myyjän kuvaus puuttuu", pct(eiKuv.length, n) > R.kuvausPuuttuuMaxPct ? "varoitus" : "info");
    yhteensa("B-varusteet-puuttuu", eiVar, "varustelista puuttuu", pct(eiVar.length, n) > R.varusteetPuuttuuMaxPct ? "varoitus" : "info");
  }
  // Autovero: poikkeavan suuri (> 45 %) tai 0 % ilman syytä (muu kuin sähköauto tai ennen 1958 rekisteröity)
  const vp = cars.filter((c) => Array.isArray(c.rows?.tax) && c.autovero?.VLo && c.autovero?.VHi).map((c) => ({ c, p: ((c.rows.tax[0] + c.rows.tax[1]) / 2) / ((c.autovero.VLo + c.autovero.VHi) / 2) * 100 }));
  const isoVero = vp.filter((x) => x.p > R.veroPctVaroitus && x.p <= 50.5);
  yhteensa("B-vero-iso", isoVero.map((x) => x.c), `autovero yli ${R.veroPctVaroitus} % verotusarvosta (tarkista CO₂ / massa)`, "info", (c) => `${nimi(c)}: ${vp.find((x) => x.c === c).p.toFixed(1)} %`);
  // N2 (GVWR > 3 500 kg, esim. F-250/350, RAM 2500/3500, Silverado 2500/3500): autovero on Suomessa laillisesti 0 € → ei varoitusta (Patrik 16.12.2026)
  const nolla = vp.filter((x) => x.p <= 0.05 && !/sähkö/i.test(x.c.fuel || "") && x.c.year >= 1958 && !onN2(x.c));
  yhteensa("B-vero-nolla", nolla.map((x) => x.c), "autovero 0 % ilman selvää syytä (ei sähköauto, ei N2-kuorma-auto, vm 1958+)");
  // Poikkeava rahti/tulli/Doc Fee: kokonaishinnan ja ostohinnan + veron erotus = muut kulut
  const muut = cars.filter((c) => c.priceUsd > 0 && c.fx && c.total?.mid > 0 && Array.isArray(c.rows?.tax)).map((c) => ({ c, e: c.total.mid - c.priceUsd / c.fx - (c.rows.tax[0] + c.rows.tax[1]) / 2 }));
  const kulutPois = muut.filter((x) => x.e < R.muutKulutMin || x.e > Math.max(R.muutKulutMax, 0.7 * x.c.priceUsd / x.c.fx)); // kalliilla autolla ALV 25,5 % + tulli selittävät ison summan (23.12.2026)
  yhteensa("B-muut-kulut", kulutPois.map((x) => x.c), `muut kulut (rahti, tulli, ALV, Doc Fee, työt) ostohinnan ja veron jälkeen alle ${fmt(R.muutKulutMin)} tai yli ${fmt(R.muutKulutMax)} € (ja yli 70 % auton hinnasta)`, "varoitus", (c) => `${nimi(c)}: ${fmt(kulutPois.find((x) => x.c === c).e)} €`);
  // Vanhentuneet ilmoitukset
  // Vahvistetusti aktiivinen = lähde palautti auton viimeisen `vahvistettuPv` päivän aikana (`seen`, yöajo): ikä ei ole syy varoittaa (16.12.2026)
  const vahvistettu = (c) => c.seen && (now - new Date(c.seen)) / 864e5 <= (R.vahvistettuPv ?? 2);
  const vanha = cars.filter((c) => c.listedAt && (now - new Date(c.listedAt)) / 864e5 > R.ilmoitusMaxIkaPv && !vahvistettu(c));
  yhteensa("B-vanha", vanha, `ilmoitus yli ${R.ilmoitusMaxIkaPv} pv vanha eikä lähde ole vahvistanut sitä myynnissä ${R.vahvistettuPv ?? 2} pv aikana (voi olla jo myyty)`, pct(vanha.length, n) > R.vanhaMaxPct ? "varoitus" : "info", (c) => `${nimi(c)}: ${Math.round((now - new Date(c.listedAt)) / 864e5)} pv (${c.src || "?"})`);
  // Puuttuvat perustiedot
  const puute = cars.map((c) => ({ c, p: [!c.year && "vuosimalli", !(c.hp > 0 || c.kw > 0 || c.power > 0) && "teho", !c.fuel && "käyttövoima"].filter(Boolean) })).filter((x) => x.p.length);
  const tehoPuute = puute.filter((x) => x.p.includes("teho")).length;
  const kriit = puute.filter((x) => x.p.some((k) => k !== "teho"));
  yhteensa("B-perustiedot", kriit.map((x) => x.c), "vuosimalli tai käyttövoima puuttuu", "varoitus", (c) => `${nimi(c)}: puuttuu ${puute.find((x) => x.c === c).p.join(", ")}`);
  f.add("B", "B-teho", pct(tehoPuute, n) > R.tehoPuuttuuMaxPct ? "info" : "ok", `Teho (hp/kW) puuttuu ${tehoPuute} autolta (${pct(tehoPuute, n)} %)`);
  // Laskurin ja hintojen eheys
  const neg = cars.filter((c) => c.saving < 0 || c.savingPct < 0);
  yhteensa("B-saasto-neg", neg, "negatiivinen säästö (loppuhinta yli Suomen vertailuhinnan)", "info", (c) => `${nimi(c)}: ${fmt(c.saving)} € (${c.savingPct} %)`);
  const hh = cars.filter((c) => c.total && (c.total.lo > c.total.mid || c.total.mid > c.total.hi || !(c.total.lo > 0)));
  yhteensa("B-haarukka", hh, "hintahaarukka epäjohdonmukainen (lo > mid > hi tai nolla) – CLAUDE.md: näytä aina haarukka", "kriittinen", (c) => `${nimi(c)}: ${fmt(c.total.lo)}–${fmt(c.total.hi)} (keski ${fmt(c.total.mid)})`);
  const va = cars.filter((c) => c.autovero && c.autovero.VLo > c.autovero.VHi);
  yhteensa("B-verotusarvo-haarukka", va, "verotusarvon alaraja yli ylärajan", "kriittinen");
  const fxP = cars.filter((c) => !(c.fx > 0.7 && c.fx < 1.6) || (c.fxT && !(c.fxT.rate > 0.7 && c.fxT.rate < 1.6)));
  yhteensa("B-fx", fxP, "valuuttakurssi epäuskottava (EKP/Tulli, odotettu 0,7–1,6)", "kriittinen");
  const raja = cars.filter((c) => c.fiPrice && c.total?.mid && Math.abs(c.total.mid / c.fiPrice - (cfg._julk?.hintaKerroin || 1.15)) < 0.005);
  f.add("B", "B-julkaisu-raja", raja.length ? "info" : "ok", `Julkaisusäännön rajatapaus (±0,5 % kohdassa ×${cfg._julk?.hintaKerroin || 1.15}): ${raja.length} autoa`, ex(raja, nimi));
  const ilmanSyyta = cars.filter((c) => !c.julkaisusyy);
  yhteensa("B-julkaisusyy", ilmanSyyta, "julkaisusyy puuttuu (sääntö ei ole päättänyt näkyvyydestä)");
}

// ---------- F: Järjestelmä, kiintiöt ja välimuistit (repon tiedostot, 0 €, vain lukee) ----------
export function osaF(cfg, f, ctx, tiedostot = {}) {
  const R = cfg.rajat, now = ctx.now, kb = (b) => Math.round(b / 1024), mb = (b) => (b / 1048576).toFixed(1);
  const rd = (p, d = null) => (tiedostot[p] !== undefined ? tiedostot[p] : readJson(p, d));
  const koko = (p) => { try { return fs.statSync(path.join(ROOT, p)).size; } catch { return 0; } };
  // Suurikokoiset JSON-tiedostot (selaimeen ladattavat vs. vain yöajon käyttämät)
  const selain = ["data/listings.json", "data/etusivu.json", "data/fleet.json", "data/covers.json"];
  const isot = selain.map((p) => [p, koko(p)]).filter(([, b]) => b > R.jsonMaxKb * 1024);
  f.add("F", "F-json-koko", isot.length ? "varoitus" : "ok", isot.length ? `${isot.length} selaimeen ladattavaa JSON-tiedostoa yli ${fmt(R.jsonMaxKb)} kt: ${isot.map(([p, b]) => `${p} ${mb(b)} Mt`).join(", ")}` : `Selaimeen ladattavat JSON-tiedostot alle ${fmt(R.jsonMaxKb)} kt`);
  // Välimuistien koko (git-repon turvaraja: GitHub varoittaa 50 Mt, estää 100 Mt)
  const valim = ["data/vin_cache.json", "data/ebay_items.json", "data/mc_extra.json", "data/fleet_detail.json", "data/listings.json", "data/analog.json", "data/same.json"].map((p) => [p, koko(p)]).filter(([, b]) => b);
  const iso = valim.filter(([, b]) => b > R.valimuistiMaxMb * 1048576), kriit = valim.filter(([, b]) => b > 90 * 1048576);
  f.add("F", "F-valimuisti", kriit.length ? "kriittinen" : iso.length ? "varoitus" : "ok", kriit.length ? `Tiedosto lähellä GitHubin 100 Mt:n estorajaa: ${kriit.map(([p, b]) => `${p} ${mb(b)} Mt`).join(", ")}` : iso.length ? `Välimuisti kasvanut yli ${R.valimuistiMaxMb} Mt: ${iso.map(([p, b]) => `${p} ${mb(b)} Mt`).join(", ")}` : `Välimuistit kunnossa (suurin ${valim.length ? mb(Math.max(...valim.map(([, b]) => b))) : "0"} Mt)`);
  // Kurssit: Tullin kuukausikurssi kuluvalle kuulle, arvon uskottavuus
  const rates = rd("config/rates.json", {}), kk = helsinki(now).kk, kt = rates.kuukaudet || {}, kasin = rates.kasin || {};
  const nyt = kasin[kk] || kt[kk]?.usd;
  const viim = Object.keys(kt).sort().pop();
  f.add("F", "F-kurssi-kk", nyt ? "ok" : "varoitus", nyt ? `Tullin kuukausikurssi ${kk}: ${nyt}` : `Tullin kuukausikurssia kuluvalle kuulle (${kk}) ei ole tallennettu; viimeisin tallennettu ${viim || "ei yhtään"}`);
  const vaara = Object.entries(kt).filter(([, v]) => !(v?.usd > 0.7 && v.usd < 1.6));
  if (vaara.length) f.add("F", "F-kurssi-arvo", "kriittinen", `Epäuskottava Tullin kurssi: ${vaara.map(([k, v]) => `${k} ${v?.usd}`).join(", ")}`);
  // Taulukoiden ikä ja eheys (Vero.fi, Nettiauto, Traficom, EPA): tiedostojen sisäiset aikaleimat ja koko
  const rajaTaul = [["data/vero", "Vero.fi-taulukot"], ["data/traficom", "Traficom-luvut"]];
  for (const [d, nm] of rajaTaul) {
    let tied = []; try { tied = fs.readdirSync(path.join(ROOT, d)); } catch {}
    const tyhjat = tied.filter((x) => koko(`${d}/${x}`) < 200);
    f.add("F", `F-taulukko-${d.split("/")[1]}`, !tied.length || tyhjat.length ? "kriittinen" : "ok", !tied.length ? `${nm}: kansio ${d} on tyhjä tai puuttuu` : tyhjat.length ? `${nm}: ${tyhjat.length} tyhjää tiedostoa (${tyhjat.slice(0, 3).join(", ")})` : `${nm}: ${tied.length} tiedostoa, kaikilla sisältöä`);
  }
  for (const p of ["data/same.json", "data/p_table.json", "data/autovero_core.json", "data/co2_table.json", "data/epa_co2.json"]) {
    if (!koko(p)) f.add("F", `F-moottori-${path.basename(p, ".json")}`, "kriittinen", `Laskentamoottorin aineisto ${p} puuttuu tai on tyhjä`);
  }
  // Apify-kiintiö (Nettiauto + Facebook): ei kutsuja, vain Nettiauton oma laskuri
  const na = rd("data/nettiauto_state.json", {}), nac = rd("config/nettiauto.json", {}), usd = na.usd?.[kk] || {};
  const kaytetty = (usd.pika || 0) + (usd.taysi || 0), katto = nac.budjetti?.kkMaxUsd || 2.65;
  f.add("F", "F-apify", kaytetty > katto * 0.9 ? "varoitus" : "ok", `Nettiauton Apify-kulu ${kk}: ${kaytetty.toFixed(2)} $ / ${katto} $ (koko Apify-tilin ilmaiskiintiö 5 $ / kk jaetaan Facebookin kanssa; tilin todellinen käyttö nähdään Apifysta, bottia ei kytketä Apifyyn)`);
  // eBay- ja MarketCheck-kiintiöt (vuorokausi)
  const eu = rd("data/ebay_usage.json", {}), em = rd("config/settings.json", {})?.ebay || {};
  const paiva = now.toISOString().slice(0, 10), tuore = eu.day === paiva || eu.day === new Date(now - 864e5).toISOString().slice(0, 10);
  const ebayKatto = em.hakuKiintio || 5000, ebayKaytetty = (eu.search || 0) + (eu.item || 0);
  f.add("F", "F-ebay-kiintio", tuore && ebayKaytetty > ebayKatto * 0.9 ? "varoitus" : "ok", tuore ? `eBay-kiintiö ${eu.day}: haut ${fmt(eu.search)} + yksittäiset ${fmt(eu.item)} = ${fmt(ebayKaytetty)} / ${fmt(ebayKatto)} (hakuja, getItem erikseen 5 000)` : `eBay-käyttölaskuri on vanha (${eu.day || "puuttuu"}): ei ajoja viime vuorokaudessa`);
  const mc = rd("data/mc_usage.json", {});
  if (mc && Object.keys(mc).length) f.add("F", "F-marketcheck", "info", `MarketCheck-käyttö: ${JSON.stringify(mc).slice(0, 120)}`);
}

// ---------- C: Viranomais- ja lähdevahti ----------
// Epäonnistunut PR-testit-ajo, jonka avasi Dependabot (dependabot[bot]): odottaa dokumentaatiokuittausta, ei kriittinen hälytys
export function dependabotOdottaa(r) {
  if (!r || r.conclusion !== "failure" || !/PR-testit/i.test(r.name || "")) return false;
  const k = (x) => String(x || "").toLowerCase();
  return k(r.actor?.login) === "dependabot[bot]" || k(r.triggering_actor?.login) === "dependabot[bot]" || /^dependabot\//.test(r.head_branch || "");
}

async function osaC(cfg, f, ctx, L) {
  const now = ctx.now, R = cfg.rajat;
  const fxIka = L?.fx?.date ? (now - new Date(L.fx.date)) / 864e5 : Infinity;
  f.add("C", "C-ekp", fxIka > R.kurssiMaxIkaPv ? "varoitus" : "ok", `EKP:n päiväkurssi ${L?.fx?.rate ?? "–"} (${L?.fx?.date || "–"}, ${Math.floor(fxIka)} pv vanha)`);
  const kk = helsinki(now).kk, rates = readJson("config/rates.json", {});
  const tkk = rates?.kasin?.[kk] || rates?.kuukaudet?.[kk];
  f.add("C", "C-tulli", tkk ? "ok" : "varoitus", tkk ? `Tullin kuukausikurssi ${kk} tallessa (${L?.fxT?.src || "rates.json"})` : `Tullin kuukausikurssia kuulle ${kk} ei ole tallennettu (käytössä varakurssi)`);
  const tied = [
    ["Vero.fi verotusarvot", "data/vero/meta.json", 40],
    ["Nettiauto-hinnat", "data/nettiauto.json.gz", 40],
    ["EPA-testipainot", "data/epa_etw.json", 45],
    ["EU-verrokit (eBay.de / Wayke)", "data/eu_market.json", 10],
    ["Traficom-kanta", "data/fleet_detail.json", 200],
    ["eBay-muisti", "data/ebay_items.json", 3],
  ];
  for (const [nm, p, maxPv] of tied) {
    let at = null;
    const c = await gh(`repos/${REPO}/commits?path=${encodeURIComponent(p)}&per_page=1`);
    if (c?.[0]) at = c[0].commit.committer.date;
    if (!at) { try { if (execSync("git rev-parse --is-shallow-repository", { cwd: ROOT }).toString().trim() === "false") at = execSync(`git log -1 --format=%cI -- ${p}`, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || null; } catch {} }
    if (!at) { f.add("C", `C-${p}`, "info", `${nm}: päivityspäivää ei saatu`); continue; }
    const pv = Math.floor((now - new Date(at)) / 864e5);
    f.add("C", `C-${p}`, pv > maxPv ? "varoitus" : "ok", `${nm}: päivitetty ${pv} pv sitten${pv > maxPv ? ` (odotettu ≤ ${maxPv} pv)` : ""}`);
  }
  const eu = readJson("data/eu_market.json", {}); let se = 0, de = 0, seYr = 0;
  for (const v of Object.values(eu?.malli || {})) { if (v.se?.p?.length) se++; if (v.seAt) seYr++; if (v.de) de++; }
  const wOff = readJson("config/eu-verrokit.json", {})?.wayke?.kaytossa === false; // Wayke pois päältä 16.12.2026 (Cloudflare-haaste): ei varoitusta, Ruotsi käsin
  f.add("C", "C-eu", se || wOff ? "ok" : "varoitus", `EU-verrokit: eBay.de ${de} mallivuodella, ${wOff ? "Wayke.se pois päältä (Cloudflare-haaste, Ruotsi käsin ruotsi-taulukosta, ks. CLAUDE.md 3c)" : `Wayke.se ${se} osumaa / ${seYr} yritystä${se ? "" : " (Wayke ei tuota hintoja, ks. CLAUDE.md 3c)"}`}`);
  const eb = readJson("data/ebay_usage.json", {});
  if (eb.day) f.add("C", "C-ebay", "info", `eBay-kiintiö ${eb.day}: ${fmt(eb.search)} hakua, ${fmt(eb.item)} ilmoitushakua`);
  for (const s of cfg.lahteet) {
    const r = await http(s.url, { method: "GET", timeout: 15000 });
    if (OFFLINE) continue;
    f.add("C", `C-live-${s.nimi}`, r.status && r.status < 500 ? "ok" : "varoitus", `${s.nimi}: ${r.status || r.err} (${r.ms} ms)`);
  }
  // Actions-ajojen terveys (48 h)
  const since = new Date(now - 48 * 36e5).toISOString().slice(0, 19) + "Z";
  const runs = await gh(`repos/${REPO}/actions/runs?per_page=100&created=%3E%3D${since}`);
  if (runs?.workflow_runs) {
    const per = {}, dep = [];
    for (const r of runs.workflow_runs) {
      if (r.status !== "completed") continue;
      // Dependabotin PR, jonka PR-testit odottaa dokumentaatiokuittausta (kartta-tarkistus: PR ei päivitä CLAUDE.md / KARTTA.md / jarjestelmakartta.html): ei kriittinen (16.12.2026)
      if (dependabotOdottaa(r)) { dep.push(r); continue; }
      (per[r.name] ||= []).push(r);
    }
    if (dep.length) f.add("C", "C-dependabot-pr", "info", `${dep.length} Dependabotin PR:n PR-testit odottaa dokumentaatiokuittausta (ei kriittinen; Patrik tai Claude kuittaa)`, dep.map((r) => r.html_url).slice(0, R.esimerkkeja));
    const huono = Object.entries(per).filter(([, rs]) => rs[0].conclusion === "failure");
    f.add("C", "C-actions", huono.length ? "kriittinen" : "ok", huono.length ? `${huono.length} automaattiajoa epäonnistui viimeksi: ${huono.map(([nm]) => nm).join(", ")}` : `Kaikki ${Object.keys(per).length} automaattiajoa onnistuivat viimeisen 48 h aikana`, huono.map(([nm, rs]) => `${nm}: ${rs[0].html_url}`).slice(0, R.esimerkkeja));
  }
}

// ---------- D: SEO, luottamus ja lakivahti ----------
async function osaD(cfg, f, ctx) {
  const site = cfg.sivusto.replace(/\/$/, ""), host = new URL(site).host;
  if (/(^|\.)wpcomstaging\.com$|(^|\.)wordpress\.com$/.test(host)) f.add("D", "D-domain", "kriittinen", `Sivusto pyörii väliaikaisessa osoitteessa ${host}: Google ei luota siihen eikä asiakas muista sitä. Oma .fi-domain ensimmäiseksi.`);
  const all = ctx.sivut.map((s) => s.p.text).join(" ").toLowerCase();
  const hrefs = ctx.sivut.flatMap((s) => s.p.links).map((l) => `${l.href || ""} ${l.text || ""}`.toLowerCase()).join(" ");
  for (const s of ctx.sivut) {
    const p = s.p, puute = [];
    if (!p.title) puute.push("title");
    if (!p.desc) puute.push("meta-kuvaus");
    if (!p.canonical) puute.push("canonical");
    if (!p.ogTitle) puute.push("og:title");
    if (!p.ogImage) puute.push("og:image");
    if (p.h1 !== 1) puute.push(`h1-otsikoita ${p.h1}`);
    if (!/^fi/i.test(p.lang || "")) puute.push(`lang="${p.lang || ""}"`);
    const noindex = /noindex/i.test(`${p.robots || ""} ${s.xrobots}`);
    if (noindex) f.add("D", `D-noindex-${s.polku}`, "kriittinen", `${s.nimi}: sivu on piilotettu hakukoneilta (noindex)`);
    f.add("D", `D-meta-${s.polku}`, puute.includes("meta-kuvaus") || puute.includes("title") ? "varoitus" : puute.length ? "info" : "ok",
      puute.length ? `${s.nimi}: puuttuu ${puute.join(", ")}` : `${s.nimi}: perus-SEO kunnossa (title, kuvaus, canonical, OG, yksi h1)`);
    // Laajennus 16.12.2026: otsikkorakenne, schema.org, canonical, pituudet
    const huom = [];
    if (p.title && (p.title.length < 15 || p.title.length > 65)) huom.push(`title ${p.title.length} merkkiä (sopiva 15–65)`);
    if (p.desc && (p.desc.length < 70 || p.desc.length > 170)) huom.push(`meta-kuvaus ${p.desc.length} merkkiä (sopiva 70–170)`);
    if (p.canonical) { try { if (new URL(p.canonical, s.url).pathname.replace(/\/$/, "") !== new URL(s.url).pathname.replace(/\/$/, "")) huom.push(`canonical osoittaa toiseen sivuun (${p.canonical})`); } catch {} }
    if (!p.jsonld) huom.push("schema.org-merkintä (JSON-LD) puuttuu");
    if ((s.html || "").length && !/<h2\b/i.test(s.html)) huom.push("ei yhtään h2-väliotsikkoa");
    f.add("D", `D-seo-${s.polku}`, huom.length ? "info" : "ok", huom.length ? `${s.nimi}: ${huom.join("; ")}` : `${s.nimi}: otsikkorakenne, schema.org ja canonical kunnossa`);
  }
  if (ctx.sivut.length) {
    const tark = [
      ["D-tietosuoja", /tietosuoja|privacy|rekisteriseloste/, "kriittinen", "Tietosuojaselosteen linkki", hrefs],
      ["D-ehdot", /käyttöehdo|toimitusehdo|sopimusehdo|ehdot|terms/, "kriittinen", "Käyttö-/toimitusehtojen linkki (Stripe ja kuluttajansuoja vaativat)", hrefs],
      ["D-yhteys", /mailto:|tel:|\+358|@[a-z0-9-]+\.[a-z]{2,}/, "varoitus", "Yhteystiedot (sähköposti tai puhelin)", hrefs + " " + all],
      ["D-ytunnus", /y-tunnus|\b\d{7}-\d\b/, "varoitus", "Y-tunnus ja yrityksen nimi", all],
      ["D-cta", /pyydä tarjous|kysy lisätietoa|ota yhteyttä|tilaa|varaa/, "varoitus", "Selkeä toimintakehote (Pyydä tarjous / Ota yhteyttä)", all + " " + hrefs],
      ["D-luottamus", /arvostel|asiakaskokemu|tähte|takuu|referen|google-arvio|trustpilot/, "info", "Luottamustekijät (arvostelut, takuu, referenssit)", all],
      ["D-eväste", /eväste|cookie/, "info", "Evästeilmoitus / evästekäytäntö", all + " " + hrefs],
    ];
    for (const [id, re, taso, nm, hay] of tark) f.add("D", id, re.test(hay) ? "ok" : taso, `${nm}: ${re.test(hay) ? "löytyy" : "EI LÖYDY"}`);
    // Laajempi lakitarkistuslista: selvitetään myös tietosuoja- ja ehtosivut (max 3). EI ole juristin lausunto, vaan lista siitä, mitä sanoja ja asioita ei löydy.
    let lisa = "";
    if (!OFFLINE) for (const m of [...new Set(ctx.sivut.flatMap((s) => s.p.links).map((l) => l.href).filter((h) => /tietosuoja|ehdot|kayttoehdot|toimitus|privacy|terms/i.test(h || "")))].slice(0, 3)) { const r = await http(new URL(m, site + "/").href, { timeout: 15000 }).catch(() => null); if (r?.ok) lisa += " " + String(r.data).replace(/<script\b[\s\S]*?<\/script\s*[^>]*>|<style\b[\s\S]*?<\/style\s*[^>]*>|<[^>]+>/g, " ").toLowerCase(); }
    const L2 = (all + " " + lisa).toLowerCase();
    const lista = [
      ["yritys- ja Y-tunnustiedot", /y-tunnus|\b\d{7}-\d\b/],
      ["peruuttamisoikeus tai sen puuttuminen kerrottu (etämyynti)", /peruuttamis|peruutus|14 päivää|etämyynti/],
      ["virhevastuu ja reklamaatio", /reklamaatio|virhevastuu|virhe|takuu/],
      ["riidanratkaisu (kuluttajariitalautakunta / kuluttajaneuvonta)", /kuluttajariita|kuluttajaneuvonta|kuluttaja-asiamies/],
      ["rekisteriseloste: mitä henkilötietoja kerätään ja miksi", /henkilötieto|rekisterinpitäjä|tietosuojaseloste|gdpr/],
      ["välittäjä vai myyjä: kuka on sopimuspuoli", /välittäjä|myyjä|sopimuspuoli|toimeksianto/],
      ["hinnan sitovuus ja arvioiden selitys (verot, tulli)", /arvio|sitova|toteutuneen mukaan/],
      ["evästeet", /eväste|cookie/],
      ["hinnat sisältävät ALV:n / hintojen verotieto (kuluttajansuoja)", /alv|arvonlisävero|sis\. ?alv/],
      ["toimitusaika ja maksuehdot", /toimitusaika|toimitus|maksuehto|maksutapa|varausmaksu/],
      ["vastuunjako: tuonti, kuljetusvakuutus ja takuu", /vakuutu|vastuunjako|kuljetusvakuutus|takuu/],
    ];
    const puuttuu = lista.filter(([, re]) => !re.test(L2)).map(([t]) => t);
    f.add("D", "D-laki-lista", puuttuu.length ? "varoitus" : "ok", puuttuu.length ? `Lakitarkistuslista: ${lista.length - puuttuu.length}/${lista.length} asiaa löytyy sivuilta tai ehtosivuilta (sanahaku, ei juristin lausunto)` : `Lakitarkistuslista: kaikki ${lista.length} asiaa löytyy sanahaulla (ei juristin lausunto)`, puuttuu.map((t) => `Puuttuu: ${t}`));
    const ph = [...new Set(all.match(/[^.]{0,40}\b(lisätään|tulossa pian|lorem ipsum|todo|placeholder)\b[^.]{0,40}/g) || [])].slice(0, 5);
    if (ph.length) f.add("D", "D-placeholder", "kriittinen", `Sivulla on keskeneräisiä tekstejä (${ph.length})`, ph.map((x) => `"…${x.trim()}…"`));
    if (/0\s*%\s*(korko|korolla)|korko\s*0\s*%/.test(all)) f.add("D", "D-korko", "varoitus", "Sivulla mainitaan 0 % korko: luoton markkinoinnissa pitää näyttää todellinen vuosikorko ja esimerkkilaskelma (KSL 7 luku)");
  }
  if (!OFFLINE) {
    const rb = await http(site + "/robots.txt", { timeout: 10000 });
    const sm = await http(site + "/sitemap.xml", { timeout: 10000 });
    f.add("D", "D-robots", rb.ok && !/Disallow:\s*\/\s*$/m.test(rb.data || "") ? "ok" : "varoitus", rb.ok ? (/Disallow:\s*\/\s*$/m.test(rb.data) ? "robots.txt estää koko sivuston" : "robots.txt OK") : `robots.txt puuttuu (${rb.status})`);
    f.add("D", "D-sitemap", sm.ok ? "ok" : "varoitus", sm.ok ? "sitemap.xml löytyy" : `sitemap.xml puuttuu (${sm.status})`);
  }
}

// ---------- E: Sokeat pisteet (ideat). Botti EHDOTTAA, Patrik päättää. Max N / raportti. ----------
const has = (f, re) => f.list.some((x) => re.test(x.id) && (x.taso === "kriittinen" || x.taso === "varoitus"));
export const IDEAT = [
  { id: "S-01", julk: true, prio: 10, t: "Oma .fi-domain ja siirto pois staging-osoitteesta", miksi: "Väliaikaiseen osoitteeseen ei kerry Google-näkyvyyttä eikä luottamusta.", hyoty: "Pohja kaikelle SEO:lle ja mainonnalle", haitta: "Domainin vaihto vaatii uudelleenohjaukset ja WordPress-asetukset; väärin tehtynä vanhat linkit katkeavat. Vuosimaksu.", tyo: "pieni (domain ~15 €/v)", kun: (f) => has(f, /^D-domain|^D-noindex/) },
  { id: "S-02", prio: 9, t: "Rahoituslaskurin 0 % -korko-oletus lainmukaiseksi", miksi: "Kortilla näkyvä €/kk lasketaan 0 % korolla. Kun kuluttajaluoton kuukausierä mainitaan numerona, kuluttajansuojalaki (7 luku 8 §) edellyttää todellisen vuosikoron ja edustavan esimerkin. Tarkistettava juristilla.", hyoty: "Poistaa juridisen riskin ja harhaanjohtavuuden", haitta: "Korkoesimerkki nostaa näkyvää kuukausierää, mikä voi vähentää klikkauksia. Tekstit tarkistettava juristilla.", tyo: "pieni", kun: () => true },
  { id: "S-03", julk: true, prio: 9, t: "Tietosuojaseloste, toimitusehdot ja välitys vs. kauppa -selvennys", miksi: "Stripe ja kuluttajansuoja vaativat ehdot. Asiakkaan pitää tietää, onko Velo myyjä vai välittäjä (vastuu virheistä).", hyoty: "Luottamus + maksujen avaaminen", haitta: "Vaatii juridista harkintaa ja ylläpitoa; väärin muotoiltu ehto sitoo Veloa. Pitkä teksti voi pelottaa ensiostajaa.", tyo: "keskikokoinen", kun: (f) => has(f, /^D-(tietosuoja|ehdot)/) },
  { id: "S-04", prio: 8, t: "Poikkeavien verotusarvojen karanteeni ennen julkaisua", miksi: "Auto, jonka verotusarvo on moninkertainen ostohintaan nähden, näyttää asiakkaalle järjettömän hinnan. Piilota tai merkitse 'hinta tarkistetaan'.", hyoty: "Ei noloja hintoja, parempi konversio", haitta: "Karanteeni piilottaa myös aidosti halvat autot, jos raja on väärä; lisää yhden ylläpidettävän säännön.", tyo: "pieni", kun: (f) => has(f, /^B-(verotusarvo|kerroin|veropct)/) },
  { id: "S-05", prio: 8, t: "Julkaisusäännön harvinaisuusehto liian löysä", miksi: "Lähes kaikki autot pääsevät sivulle 'harvinainen < 2 000 kpl' -syyllä, joten hintaehto (+15 %) ei suodata. Kalliita autoja näkyy edullisten seassa.", hyoty: "Sivulla vain aidosti kannattavat autot", haitta: "Tiukempi sääntö pienentää autojen määrää sivulla (vähemmän SEO-sivuja). Vaikea perua, jos kävijät tottuvat valikoimaan.", tyo: "pieni (päätös + asetus)", kun: (f) => has(f, /^B-julkaisu$/) },
  { id: "S-06", julk: true, prio: 8, t: "Yhteystiedot, Y-tunnus ja kasvot sivulle", miksi: "Ulkomaan autokaupassa suurin pelko on huijaus. Nimi, Y-tunnus, puhelin ja kuva yrittäjästä poistavat sen.", hyoty: "Tarjouspyyntöjen määrä", haitta: "Puhelinnumero tuo yhteydenottoja, joihin on vastattava nopeasti; henkilötiedot julkisiksi.", tyo: "pieni", kun: (f) => has(f, /^D-(yhteys|ytunnus|placeholder)/) },
  { id: "S-07", prio: 7, t: "Laskeutumissivut Google-hauille", miksi: "Suomalaiset hakevat 'auton tuonti USA:sta', 'autovero laskuri', 'F-150 maahantuonti'. Jokaiselle oma sivu, jossa laskuri ja esimerkkiauto.", hyoty: "Ilmainen liikenne, joka kasvaa kuukausittain", haitta: "Jokainen sivu on ylläpidettävä (hinnat, säännöt vanhenevat); ohut sisältö voi heikentää koko sivuston SEO:ta.", tyo: "keskikokoinen", kun: () => true },
  { id: "S-08", prio: 7, t: "Hintavahti sähköpostilla ('ilmoita kun F-150 alle 40 000 €')", miksi: "Suurin osa kävijöistä ei osta heti. Sähköposti on ainoa tapa saada heidät takaisin.", hyoty: "Liidirekisteri + toistuvat käynnit", haitta: "Sähköpostirekisteri tuo GDPR-velvoitteet, Resend-/domain-asetukset ja ylläpidon; roskapostiriski.", tyo: "keskikokoinen", kun: () => true },
  { id: "S-09", prio: 7, t: "Meta-kuvaukset ja Open Graph -kuvat kaikille sivuille", miksi: "Ilman kuvausta Google ja Facebook keksivät tekstin itse.", hyoty: "Klikkausprosentti hakutuloksissa ja jaoissa", haitta: "Pieni ylläpitovaiva: uusi sivu tarvitsee aina kuvauksen ja kuvan.", tyo: "pieni", kun: (f) => has(f, /^D-meta/) },
  { id: "S-10", prio: 6, t: "Autokohtaiset jaettavat osoitteet + schema.org Vehicle -merkintä", miksi: "Autot piirretään JavaScriptillä yhdelle sivulle, joten Google ei näe yksittäisiä autoja eikä niitä voi jakaa.", hyoty: "Autot Googlen tuloksiin, WhatsApp-jaot", haitta: "Lisää koodia ilmoitussivulle (latausaika, ylläpito); virheellinen schema voi tuoda Googlen varoituksia.", tyo: "iso", kun: () => true },
  { id: "S-11", prio: 6, t: "'Näin tuonti etenee' -aikajana ja toimitusaika", miksi: "Ensiostaja ei tiedä mitä tapahtuu maksun jälkeen. Selkeät vaiheet + viikot poistavat pelon.", hyoty: "Konversio", haitta: "Aikataulut ovat arvioita; liian lupaava aikajana voi johtaa reklamaatioihin. Lisää yhden näkymän ensiostajalle.", tyo: "pieni", kun: () => true },
  { id: "S-12", prio: 6, t: "Toteutuneet tuonnit -tarinat ('säästi 11 400 €')", miksi: "Laskettu säästö on lupaus, toteutunut säästö on todiste.", hyoty: "Luottamus", haitta: "Vaatii aitoja kauppoja ja asiakkaan luvan; liioiteltu säästö on harhaanjohtavaa markkinointia.", tyo: "pieni (kun 1. kauppa tehty)", kun: () => true },
  { id: "S-13", prio: 6, t: "Kävijäanalytiikka ja tarjouspyyntöjen mittaus", miksi: "Ilman mittausta ei tiedetä, mikä sivu tai auto tuo tarjouspyynnöt.", hyoty: "Päätökset dataan, ei arvauksiin", haitta: "Analytiikka ja evästeet voivat vaatia tietosuojaselosteen päivityksen ja suostumuksen; ulkoinen skripti hidastaa sivua.", tyo: "pieni (Jetpack Stats on jo WP:ssä)", kun: () => true },
  { id: "S-14", prio: 5, t: "Epäonnistuneiden automaattiajojen hälytys puhelimeen", miksi: "Yöajo voi kaatua päiviksi huomaamatta.", hyoty: "Data pysyy tuoreena", haitta: "Liian herkkä hälytys aiheuttaa turhia ilmoituksia; uusi palvelu tai salaisuus ylläpidettäväksi.", tyo: "pieni", kun: (f) => has(f, /^C-actions|^B-tuoreus/) },
  { id: "S-15", prio: 5, t: "Kuvien optimointi ja lazy-load", miksi: "Mobiilin latausaika ratkaisee, jääkö kävijä.", hyoty: "Nopeus, Google-sijoitus", haitta: "Lazy-load voi rikkoa kuvien varaversiot tai ensimmäisen kuvan näkyvyyden (LCP), jos tehdään huolimattomasti.", tyo: "pieni", kun: (f) => has(f, /^A-(ms|psi)/) },
  { id: "S-16", prio: 5, t: "Varausmaksu (esim. 200 €) Stripellä auton pitämiseksi", miksi: "Sitouttaa asiakkaan ja karsii turhat tarjouspyynnöt.", hyoty: "Kassavirta ja parempi liidien laatu", haitta: "Rahan käsittely tuo palautus-, kirjanpito- ja kuluttajansuojavelvoitteet (Stripe-ehdot, etämyynti); vaikea purkaa myöhemmin.", tyo: "keskikokoinen", kun: () => true },
  { id: "S-17", prio: 5, t: "UKK-sivu + FAQ-merkintä Googleen", miksi: "'Paljonko autovero on USA-autosta?' on yleinen haku; vastaus suoraan hakutulokseen.", hyoty: "Näkyvyys + vähemmän samoja kysymyksiä", haitta: "Vastaukset vanhenevat lakien ja hintojen muuttuessa; virheellinen vastaus vahingoittaa luottamusta.", tyo: "pieni", kun: () => true },
  { id: "S-18", prio: 4, t: "'Hinta tarkistettu' -leima ja ilmoituksen ikä näkyviin", miksi: "USA-ilmoitukset myydään nopeasti. Kertomalla tarkistushetken vältetään pettymys ja reklamaatiot.", hyoty: "Luottamus, kuluttajansuoja", haitta: "Leima on lupaus: vanhentunut hinta leimalla on pahempi kuin ilman. Ikä näkyvissä voi saada autot näyttämään vanhoilta.", tyo: "pieni", kun: () => true },
  { id: "S-19", prio: 4, t: "Kuvien alt-tekstit", miksi: "Saavutettavuusdirektiivi ja Googlen kuvahaku.", hyoty: "SEO + saavutettavuus", haitta: "Pieni: tekstit pitää pitää ajan tasalla uusille kuvatyypeille.", tyo: "pieni", kun: (f) => f.list.some((x) => x.id === "A-alt") },
  { id: "S-20", prio: 4, t: "Google-yritysprofiili", miksi: "Paikallinen näkyvyys ja arvostelut Google Mapsissa.", hyoty: "Luottamus + ilmainen liikenne", haitta: "Julkinen osoite ja arvostelut: negatiiviset arviot näkyvät kaikille; vaatii postiosoitteen vahvistuksen.", tyo: "pieni", kun: () => true },
];
export function valitseIdeat(f, tila, n, toistoPv, now) {
  const paat = tila.paatokset || {}, shown = tila.ideat || {};
  const kand = IDEAT.filter((i) => !paat[i.id] && !(i.julk && tila.ennenJulkaisua)).map((i) => {
    const viim = shown[i.id] ? (now - new Date(shown[i.id])) / 864e5 : Infinity;
    return { i, s: i.prio + (i.kun(f) ? 5 : 0) - (viim < toistoPv ? 20 : 0) };
  }).sort((a, b) => b.s - a.s);
  return kand.slice(0, n).map((x) => x.i);
}

// ---------- Tila (piilotettuna Issuen runkoon, ei repoon) ----------
const TILA_RE = /<!-- audit-tila:([\s\S]*?) -->/;
export const lueTila = (body) => { try { return JSON.parse(Buffer.from((body || "").match(TILA_RE)?.[1] || "", "base64").toString()) || {}; } catch { return {}; } };
export const tilaTxt = (t) => `<!-- audit-tila:${Buffer.from(JSON.stringify(t)).toString("base64")} -->`;
export function lueLuvat(comments, owner) {
  const out = {};
  for (const c of comments || []) {
    if (owner && c.user?.login?.toLowerCase() !== owner.toLowerCase() && !["OWNER", "MEMBER", "COLLABORATOR"].includes(c.author_association)) continue;
    for (const m of (c.body || "").matchAll(/\b(LUPA|EI)\s+(S-\d{2})\b/gi)) out[m[2].toUpperCase()] = { p: m[1].toUpperCase() === "LUPA" ? "lupa" : "ei", at: c.created_at };
  }
  return out;
}

// Helppo lupa: Patrik rastii ruudun Issuessa (vain kirjoitusoikeudella voi muokata runkoa)
export function lueRastit(body, at) {
  const out = {};
  for (const m of (body || "").matchAll(/^\s*[-*] \[[xX]\] (Kyllä|Ei)[^\n]*?\((S-\d{2})\)/gm)) out[m[2]] = { p: m[1] === "Kyllä" ? "lupa" : "ei", at: at || new Date().toISOString(), tapa: "rasti" };
  return out;
}
// Ennen julkaisua (ei asiakkaita, ei myyntiä): domain, ehdot, yhteystiedot yms. vain tiedoksi
export function ennenJulkaisua(cfg, f) {
  if (cfg.sivustoJulkaistu !== false) return;
  const ids = cfg.ennenJulkaisua || [];
  for (const x of f.list) if (ids.some((p) => x.id === p || x.id.startsWith(p + "-")) && (x.taso === "kriittinen" || x.taso === "varoitus")) { x.taso = "info"; x.ennen = true; x.teksti = `(ennen julkaisua) ${x.teksti}`; }
}

// Korjausehdotukset havainnon tunnuksen mukaan (vain teksti, botti ei koskaan korjaa itse)
const EHDOTUKSET = [
  [/^B-nolla/, "Tarkista lähde (eBay/MarketCheck/Facebook) ja hinnan muunnos; auto pitäisi piilottaa, kunnes hinta on kunnossa."],
  [/^B-haarukka|^B-verotusarvo-haarukka/, "Kaava tuottaa epäjohdonmukaisen haarukan: aja `node scripts/engine-test.mjs` ja tutki `scripts/price.mjs`."],
  [/^B-verotusarvo$|^B-kerroin/, "Tarkista verrokki ja mallin nimi (`scripts/verotusarvo.mjs`, `config/model_alias`), harkitse S-04 karanteenia."],
  [/^B-vero-nolla|^B-vero-iso|^B-veropct/, "Tarkista CO₂ / kokonaismassa ja ikäluokka (`scripts/verotusarvo.mjs`, `calc-vero.js`)."],
  [/^B-muut-kulut/, "Tarkista rahti, Doc Fee ja muutostyöt (`config/settings.json`: kuljetus, vienti, muutoskulut)."],
  [/^B-vanha/, "Vanhat ilmoitukset poistuvat seuraavassa yöajossa, jos lähde ei enää palauta niitä; tarkista `keepDays`-asetukset."],
  [/^B-kuvat-yksi|^B-kuva$/, "Haetaan lisäkuvia lähteestä (eBay getItem, MarketCheck) tai piilotetaan yhden kuvan autot."],
  [/^B-kuvaus-puuttuu|^B-varusteet-puuttuu/, "Täydennä kuvaus ja varusteet (`data/x/VIN.json`, `scripts/teksti.mjs`): eBay-täydennys `taydennysMaxAjo`."],
  [/^B-julkaisu/, "Tarkista julkaisusääntö (`scripts/julkaisu.mjs`, `config/settings.json` → julkaisu); älä muuta rajoja ilman Patrikin lupaa."],
  [/^B-fx|^F-kurssi/, "Tarkista `config/rates.json` ja `scripts/customs-rate.mjs`; käsin vahvistettu kurssi kohtaan `kasin`."],
  [/^F-json-koko|^F-valimuisti/, "Pienennä tiedostoa (karsi vanhat rivit, pakkaa .gz) ennen kuin GitHubin 100 Mt:n raja tulee vastaan."],
  [/^F-apify|^F-ebay/, "Hidasta tai karsi hakuja; älä nosta kiintiörajoja ilman lupaa."],
  [/^C-actions/, "Avaa epäonnistunut ajo (linkki yllä) ja korjaa syy; sama työnkulku voi kaatua yöllä uudelleen."],
  [/^A-ms|^A-psi/, "Kevennä sivua (kuvat, skriptit): PageSpeedin syyt löytyvät tarkistuksista alla."],
  [/^D-meta|^D-seo/, "Lisää puuttuvat meta-kuvaukset, canonical ja schema.org WordPressin SEO-asetuksista."],
  [/^D-laki-lista|^D-tietosuoja|^D-ehdot|^D-yhteys|^D-ytunnus/, "Teksti tehdään ennen julkaisua; lakilista ei ole juristin lausunto."],
  [/^D-domain|^D-noindex|^D-robots/, "Oma .fi-domain ja indeksointi päälle vasta julkaisupäivänä."],
];
export const ehdotus = (id) => (EHDOTUKSET.find(([re]) => re.test(id)) || [])[1] || "";

// ---------- Raportti ----------
const MERKKI = { kriittinen: "[KRIITTINEN]", varoitus: "[VAROITUS]", ok: "[OK]", info: "[INFO]" };
const ALUEET = { A: "A. Sivusto, nopeus ja mobiili", B: "B. Autokannan poikkeamavahti", C: "C. Viranomais- ja lähdevahti", D: "D. Hakukoneet, luottamus ja laki", F: "F. Järjestelmä, kiintiöt ja välimuistit" };
export function raportti(cfg, f, ctx, ideat, tila, muutos) {
  const h = helsinki(ctx.now), L = [];
  const krit = f.list.filter((x) => x.taso === "kriittinen"), var_ = f.list.filter((x) => x.taso === "varoitus");
  L.push(`# ${cfg.issueOtsikko}`, "");
  L.push(`Päivitetty **${h.txt}** (Suomen aikaa) · ajo nro ${tila.ajo} · main @${ctx.head.slice(0, 7)} · ajot ${cfg.ajoajat.join(", ")} · [ajon loki](${ctx.runUrl || "#"})`, "");
  L.push(`> Botti vain lukee ja raportoi. Se ei muuta koodia, dataa, asetuksia eikä sivustoa. Ideaan vastaat rastimalla ruudun "Kyllä" tai "Ei" (tai sanot Claudelle "kyllä S-05"). Toteutus tehdään vasta, kun pyydät Claudea.`, "");
  L.push(`## Tilanne yhdellä silmäyksellä`, "");
  L.push(`**${krit.length} kriittistä · ${var_.length} varoitusta** · ${fmt(ctx.autot)} autoa sivulla`, "");
  for (const [k, nm] of Object.entries(ALUEET)) {
    const a = f.list.filter((x) => x.alue === k), kk = a.filter((x) => x.taso === "kriittinen").length, vv = a.filter((x) => x.taso === "varoitus").length;
    const osat = [kk && `${kk} kriittistä`, vv && `${vv} varoitusta`].filter(Boolean);
    L.push(`- **${nm}:** ${a.length ? (osat.join(", ") || "kunnossa") : "ei tarkistettu tällä ajolla"}`);
  }
  L.push("", `## Muuttui edellisestä ajosta`, "");
  if (!muutos.uudet.length && !muutos.korjatut.length) L.push("Ei muutoksia edelliseen ajoon.");
  for (const x of muutos.uudet) L.push(`- UUSI ${MERKKI[x.taso]} ${x.teksti}`);
  for (const x of muutos.korjatut) L.push(`- KORJAANTUI: ${x}`);
  const heti = [...krit, ...var_].filter((x) => !x.ennen), ennen = f.list.filter((x) => x.ennen);
  L.push("", `## Välittömät korjausehdotukset (${heti.length}, kriittiset ensin)`, "");
  if (!heti.length) L.push("Ei korjattavaa.");
  for (const x of heti) {
    L.push(`- ${MERKKI[x.taso]} **${x.alue}** ${x.teksti}`);
    for (const e of x.lisa || []) L.push(`  - ${e}`);
    const eh = ehdotus(x.id); if (eh) L.push(`  - Ehdotus: ${eh}`);
  }
  L.push("", `## Ennen julkaisua tehtävät asiat (${ennen.length})`, "");
  L.push(cfg.sivustoJulkaistu === false ? "Sivusto ei ole vielä julkaistu asiakkaille, joten nämä ovat vain tiedoksi eivätkä ilmoita kommentilla. Kun julkaisupäivä on lähellä, vaihda `sivustoJulkaistu` arvoon true: silloin ne nousevat korjattaviin." : "Sivusto on merkitty julkaistuksi: nämä näkyvät korjattavissa.", "");
  if (!ennen.length) L.push("Ei avoimia julkaisua edeltäviä asioita.");
  for (const x of ennen) { L.push(`- **${x.alue}** ${x.teksti.replace(/^\(ennen julkaisua\) /, "")}`); const eh = ehdotus(x.id); if (eh) L.push(`  - Ehdotus: ${eh}`); }
  L.push("", `## Kehitysideat (${ideat.length}, kaikki kerralla)`, "");
  L.push(`Kaikki avoimet ideat näytetään joka ajolla (raja ${cfg.ideoitaPerRaportti}, sama idea uudelleen aikaisintaan ${cfg.ideaToistoPv} pv päästä, eli käytännössä aina). Tärkeimmät ja tähän tilanteeseen liittyvät ensin. Mitään ei toteuteta ilman lupaasi.`, "");
  for (const i of ideat) L.push(`- **${i.id} ${i.t}** (työmäärä: ${i.tyo})  \n  Miksi: ${i.miksi}  \n  Hyödyt (plussat): ${i.hyoty}  \n  Haitat, riskit ja vaiva (miinukset): ${i.haitta || "arvioitava ennen toteutusta"}\n  - [ ] Kyllä, tee tämä (${i.id})\n  - [ ] Ei kiitos (${i.id})`);
  const luvat = Object.entries(tila.paatokset || {});
  if (luvat.length) {
    L.push("", "**Päätöksesi:**");
    for (const [id, p] of luvat) { const i = IDEAT.find((x) => x.id === id); L.push(`- ${id} ${i ? i.t : ""}: ${p.p === "lupa" ? "KYLLÄ → sano Claudelle \"tee hyväksytyt ideat\"" : "hylätty, ei ehdoteta uudelleen"}`); }
  }
  L.push("", `## Kaikki tarkistukset`, "");
  for (const [k, nm] of Object.entries(ALUEET)) {
    const a = f.list.filter((x) => x.alue === k);
    L.push(`<details><summary>${nm} (${a.length})</summary>`, "");
    for (const x of a) { L.push(`- ${MERKKI[x.taso]} ${x.teksti}`); for (const e of x.lisa || []) L.push(`  - ${e}`); }
    L.push("", "</details>", "");
  }
  L.push(`## Tuomioistuin`, "");
  L.push("Haluatko 6 asiantuntijan väittelyn näistä havainnoista? Avaa Claude ja kirjoita: *\"Aja TUOMIOISTUIN.md tämän raportin pohjalta\"* ja liitä tämän Issuen linkki. Päätuomari tiivistää 3–5 toimenpidettä ja kysyy luvan ennen kuin mitään muutetaan.", "");
  L.push(`## Mitä botti ei näe`, "");
  L.push("- Autokorttien kuvat: kaikki Facebook Marketplace -autojen kuvat joka ajolla (vanhenevat nopeimmin), muut kiertävällä otoksella (" + (cfg.rajat.kuviaAjo || 300) + " kuvaa / ajo, koko kanta muutamassa päivässä). Kuvan ulkonäköä (rajaus, laatu) botti ei arvioi.", "- Mobiili: oikea Chrome puhelimen näkymällä ja hidastetulla suorittimella ajaa repon koodin paikallista kopiota vasten, koska WordPress.com estää headless-selaimen itse sivustolta. Tuotantosivun nopeus tulee Googlen PageSpeedistä. Oikeaa puhelinta se ei korvaa.", "- Lakitarkistus on sanahakulista (8 asiaa) etusivulta, Autot-sivulta ja ehtosivuilta. Se ei ole juristin lausunto: Tuomioistuinta ajettaessa juristi-ääni arvioi sisällön, ja varsinainen tarkistus kuuluu ihmisjuristille ennen myyntiä.", "");
  L.push(tilaTxt(tila));
  return L.join("\n");
}

// ---------- Pääohjelma ----------
async function main() {
  const cfg = readJson("config/audit-bot.json");
  if (!cfg) throw new Error("config/audit-bot.json puuttuu");
  cfg._julk = readJson("config/settings.json", {})?.julkaisu;
  const aj = ajastusOK(opt("--ajastus"), new Date(), cfg.ajoajat);
  if (!aj.ok) { console.log(`Ajastus: ${aj.syy}`); return; }
  let head = "";
  try { head = execSync("git rev-parse HEAD", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch {}
  const ctx = { now: new Date(), head: head || "0000000", runUrl: process.env.GITHUB_RUN_ID ? `https://github.com/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}` : "" };

  // Edellinen tila ja Patrikin päätökset Issuesta
  let issue = null, comments = [];
  if (TOKEN && !OFFLINE) {
    for (let page = 1; page <= 3 && !issue; page++) {
      const arr = await gh(`repos/${REPO}/issues?state=all&per_page=100&page=${page}`);
      if (!arr?.length) break;
      issue = arr.find((i) => i.title === cfg.issueOtsikko && !i.pull_request) || null;
    }
    if (issue) comments = (await gh(`repos/${REPO}/issues/${issue.number}/comments?per_page=100`)) || [];
  }
  const edellinen = lueTila(issue?.body);
  ctx.edellinen = edellinen;
  const f = F();
  const L = readJson("data/listings.json", {});
  await osaA(cfg, f, ctx).catch((e) => f.add("A", "A-virhe", "info", `Sivustotarkistus keskeytyi: ${e.message}`));
  try { osaB(cfg, f, ctx, L); } catch (e) { f.add("B", "B-virhe", "info", `Datatarkistus keskeytyi: ${e.message}`); }
  try { osaB2(cfg, f, ctx, L); } catch (e) { f.add("B", "B-virhe2", "info", `Laajennettu datatarkistus keskeytyi: ${e.message}`); }
  try { osaF(cfg, f, ctx); } catch (e) { f.add("F", "F-virhe", "info", `Järjestelmätarkistus keskeytyi: ${e.message}`); }
  await osaC(cfg, f, ctx, L).catch((e) => f.add("C", "C-virhe", "info", `Lähdetarkistus keskeytyi: ${e.message}`));
  await osaD(cfg, f, ctx).catch((e) => f.add("D", "D-virhe", "info", `SEO-tarkistus keskeytyi: ${e.message}`));
  { let rt = null; try { rt = JSON.parse(fs.readFileSync(opt("--render") || path.join(process.env.RUNNER_TEMP || os.tmpdir(), "audit-render.json"), "utf8")); } catch {} osaR(cfg, f, ctx, rt); }
  await osaK(cfg, f, ctx, L, (edellinen.ajo || 0) + 1).catch((e) => f.add("B", "B-kuvat-virhe", "info", `Kuvatarkistus keskeytyi: ${e.message}`));
  ennenJulkaisua(cfg, f);

  // Muutokset edelliseen ajoon (vain kriittiset ja varoitukset)
  const nyt = Object.fromEntries(f.list.filter((x) => x.taso === "kriittinen" || x.taso === "varoitus").map((x) => [x.id, x.taso]));
  const ennen = edellinen.havainnot || {};
  const muutos = {
    uudet: f.list.filter((x) => nyt[x.id] && ennen[x.id] !== x.taso),
    korjatut: Object.keys(ennen).filter((k) => !nyt[k]).map((k) => (edellinen.tekstit || {})[k] || k),
  };
  const paatokset = { ...(edellinen.paatokset || {}), ...lueLuvat(comments, REPO.split("/")[0]), ...lueRastit(issue?.body) };
  const tila = { v: 1, ajo: (edellinen.ajo || 0) + 1, at: ctx.now.toISOString(), autot: ctx.autot, havainnot: nyt, tekstit: Object.fromEntries(f.list.filter((x) => nyt[x.id]).map((x) => [x.id, x.teksti.slice(0, 160)])), ideat: { ...(edellinen.ideat || {}) }, paatokset, ennenJulkaisua: cfg.sivustoJulkaistu === false };
  const ideat = valitseIdeat(f, tila, cfg.ideoitaPerRaportti, cfg.ideaToistoPv, ctx.now);
  for (const i of ideat) tila.ideat[i.id] = ctx.now.toISOString();
  let body = raportti(cfg, f, ctx, ideat, tila, muutos);
  if (opt("--out")) fs.writeFileSync(opt("--out"), body);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, body.replace(TILA_RE, ""));

  if (DRY || !TOKEN) { console.log(body.replace(TILA_RE, "<!-- tila -->")); console.log(`\n(kuiva ajo: Issueen ei kirjoitettu)`); return; }
  if (!issue) issue = await gh(`repos/${REPO}/issues`, { method: "POST", body: { title: cfg.issueOtsikko, body } });
  else {
    // Rasti, joka tehtiin ajon aikana, ei saa hävitä: luetaan runko uudelleen juuri ennen kirjoitusta
    const tuore = await gh(`repos/${REPO}/issues/${issue.number}`), uudet = lueRastit(tuore?.body);
    const puuttuu = Object.keys(uudet).filter((k) => !tila.paatokset[k]);
    if (puuttuu.length) { for (const k of puuttuu) tila.paatokset[k] = uudet[k]; body = raportti(cfg, f, ctx, ideat.filter((i) => !uudet[i.id]), tila, muutos); }
    await gh(`repos/${REPO}/issues/${issue.number}`, { method: "PATCH", body: { body } });
  }
  // Ilmoitus (kommentti = sähköposti/puhelinilmoitus) VAIN uusista kriittisistä: ei kohinaa joka ajolla
  const uudetKrit = muutos.uudet.filter((x) => x.taso === "kriittinen");
  if (issue && uudetKrit.length && edellinen.ajo) await gh(`repos/${REPO}/issues/${issue.number}/comments`, { method: "POST", body: { body: `Uusi kriittinen havainto (${helsinki(ctx.now).txt}):\n\n${uudetKrit.slice(0, 8).map((x) => `- ${x.teksti}`).join("\n")}${uudetKrit.length > 8 ? `\n- ... ja ${uudetKrit.length - 8} muuta (ks. raportti)` : ""}\n\nKoko raportti ylhäällä.` } });
  console.log(`Raportti päivitetty: issue #${issue?.number} (${Object.keys(nyt).length} korjattavaa, ${uudetKrit.length} uutta kriittistä)`);
}

// ---------- Itsetesti (ei verkkoa) ----------
async function selftest() {
  const assert = (c, m) => { if (!c) { console.error("VIRHE: " + m); process.exit(1); } };
  // Ajastus: talvi 15.12. (UTC+2) ja kesä 15.6. (UTC+3)
  const talvi = new Date("2026-12-15T05:30:00Z"), kesa = new Date("2026-06-15T04:30:00Z");
  assert(helsinki(talvi).off === 2 && helsinki(kesa).off === 3, "Helsingin aikavyöhyke");
  assert(ajastusOK("30 5,12,19 * * *", talvi).ok && !ajastusOK("30 4,11,18 * * *", talvi).ok, "talviajan cron");
  assert(ajastusOK("30 4,11,18 * * *", kesa).ok && !ajastusOK("30 5,12,19 * * *", kesa).ok, "kesäajan cron");
  assert(ajastusOK(undefined, talvi).ok, "käsiajo aina");
  // Workflow sisältää molemmat cronit
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/audit-bot.yml"), "utf8");
  assert(wf.includes('"30 5,12,19 * * *"') && wf.includes('"30 4,11,18 * * *"') && wf.includes("workflow_dispatch"), "audit-bot.yml cronit");
  assert(!/contents:\s*write/.test(wf) && /issues:\s*write/.test(wf), "audit-bot.yml: vain luku + issues");
  assert(!/git (push|commit)/.test(wf + fs.readFileSync(new URL(import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/assert\([^\n]*/g, "")), "botti ei koskaan pushaa");
  // HTML-jäsennys ja jsDelivr-luokittelu
  const html = `<html lang="fi"><head><title>Velo</title><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/ayritys11-svg/xauto-data@f1e2f29c354b61273f6bdb469339718c71de017b/listings.css"></head>
    <body><h1>Autot</h1><div class="xac" data-base="https://cdn.jsdelivr.net/gh/ayritys11-svg/xauto-data@main/"></div>
    <img src="/a.jpg"><a href="/tietosuoja/">Tietosuoja</a><a href="null">x</a><script>var h='<a href="'+c.href+'"><img src="'+t[1]+'">';</script><p>Yhteystiedot lisätään pian.</p><script src="https://cdn.jsdelivr.net/gh/ayritys11-svg/xauto-data@main/calc.js"></script></body></html>`;
  const p = parseHtml(html, "https://esim.fi/");
  assert(p.imgs.length === 1 && p.links.filter((l) => p.okUrl(l.href)).length === 1, "skriptien merkkijonot ja null eivät ole linkkejä");
  assert(p.title === "Velo" && p.viewport && /noindex/.test(p.robots) && p.h1 === 1 && p.lang === "fi" && !p.desc, "parseHtml perus");
  const refs = cdnRefs([...p.scripts, ...p.styles, ...p.bases]);
  assert(refs.length === 3 && refs.filter((r) => r.tyyppi === "main").length === 2 && refs.filter((r) => r.tyyppi === "sha").length === 1, "cdnRefs");
  // Datatarkistukset synteettisellä aineistolla
  const cfg = readJson("config/audit-bot.json"); cfg._julk = { hintaKerroin: 1.15, harvinainenRaja: 2000 };
  const car = (o) => ({ vin: "V" + Math.random(), title: "t", make: "Ford", model: "F-150", year: 2020, priceUsd: 30000, fx: 1.08, total: { mid: 60000 }, km: 1000, miles: 600, img: "x", origin_country: "US", julkaisusyy: "halvempi", autovero: { VLo: 30000, VHi: 40000 }, rows: { tax: [8000, 12000] }, ...o });
  const cars = [car({}), car({ priceUsd: 0 }), car({ autovero: { VLo: 120000, VHi: 150000 }, rows: { tax: [60000, 80000] } }), car({ km: null }), car({ vin: "SAMA" }), car({ vin: "SAMA" })];
  const f = F(), ctx = { now: new Date(), head: "abc" };
  osaB({ ...cfg, rajat: { ...cfg.rajat, minAutot: 1 } }, f, ctx, { updated: new Date().toISOString(), cars });
  const id = (k) => f.list.find((x) => x.id === k);
  assert(id("B-nolla")?.taso === "kriittinen", "nollahinta");
  assert(id("B-verotusarvo")?.taso === "varoitus", "verotusarvon poikkeama");
  assert(id("B-veropct")?.taso === "kriittinen", "veroprosentti > 50 %");
  assert(id("B-tupla")?.taso === "varoitus", "tupla-VIN");
  assert(id("B-km")?.taso === "varoitus", "puuttuva km > 5 %");
  const f2 = F(); osaB({ ...cfg, rajat: { ...cfg.rajat, minAutot: 1 } }, f2, { now: new Date(), head: "abc" }, { updated: new Date().toISOString(), cars: [car({}), car({ od: ["massa", "mitat"], um: 1 })] });
  assert(f2.list.find((x) => x.id === "B-oletus")?.taso === "info" && /1 autolla massa/.test(f2.list.find((x) => x.id === "B-oletus").teksti || f2.list.find((x) => x.id === "B-oletus").viesti || JSON.stringify(f2.list.find((x) => x.id === "B-oletus"))), "oletus-havainto (od)");
  // Ideat: enintään N, hylättyä ei ehdoteta, juuri näytetty siirtyy taakse
  const tila = { paatokset: { "S-02": { p: "ei" } }, ideat: { "S-04": new Date().toISOString() } };
  const id3 = valitseIdeat(f, tila, 3, 7, new Date());
  assert(id3.length === 3 && !id3.some((i) => i.id === "S-02") && !id3.some((i) => i.id === "S-04"), "ideavalinta");
  assert(new Set(IDEAT.map((i) => i.id)).size === IDEAT.length, "idea-tunnukset uniikit");
  // Hyödyt ja haitat aina esille (Patrik 16.12.2026): jokaisella idealla plussat ja miinukset, raportti näyttää molemmat
  assert(IDEAT.every((i) => i.hyoty && i.haitta), "jokaisella idealla hyoty + haitta");
  // Luvat kommenteista vain omistajalta
  const lv = lueLuvat([{ user: { login: "ayritys11-svg" }, body: "LUPA S-05 ja EI s-07", created_at: "x" }, { user: { login: "vieras" }, author_association: "NONE", body: "LUPA S-01" }], "ayritys11-svg");
  assert(lv["S-05"]?.p === "lupa" && lv["S-07"]?.p === "ei" && !lv["S-01"], "luvat kommenteista");
  // Rastit Issuen rungosta
  const rr = lueRastit("- [x] Kyllä, tee tämä (S-05)\n  - [ ] Ei kiitos (S-05)\n  - [ ] Kyllä, tee tämä (S-07)\n  - [X] Ei kiitos (S-07)\n- [ ] Kyllä (S-09)");
  assert(rr["S-05"]?.p === "lupa" && rr["S-07"]?.p === "ei" && !rr["S-09"], "rastit");
  // Ennen julkaisua: domain/ehdot/yhteystiedot vain tiedoksi, S-01/03/06 eivät nouse
  const fj = F(); fj.add("D", "D-domain", "kriittinen", "x"); fj.add("D", "D-noindex-/", "kriittinen", "x"); fj.add("B", "B-nolla", "kriittinen", "x");
  ennenJulkaisua({ sivustoJulkaistu: false, ennenJulkaisua: ["D-domain", "D-noindex"] }, fj);
  assert(fj.list[0].taso === "info" && fj.list[1].taso === "info" && fj.list[2].taso === "kriittinen", "ennen julkaisua -tila");
  const ij = valitseIdeat(fj, { ennenJulkaisua: true }, 20, 7, new Date());
  assert(!ij.some((i) => i.julk) && ij.length > 3, "julkaisua odottavat ideat");
  assert(cfg.sivustoJulkaistu === false && cfg.ennenJulkaisua.includes("D-domain"), "config: sivustoJulkaistu");
  // Lataajan haara
  assert(lataaja('VeloLoad var M="x@main/",J="https://cdn.jsdelivr.net/gh/a/xauto-data@julkaisu/",B=J').haara === "julkaisu", "lataaja julkaisu");
  assert(lataaja('VeloLoad var B="https://cdn.jsdelivr.net/gh/a/xauto-data@main/"').haara === "main" && lataaja('VeloLoad var B="https://cdn.jsdelivr.net/gh/a/xauto-data@e673fee/"').haara === "sha" && !lataaja("x"), "lataaja main/sha");
  // Autot-sivun muoto: B = alias J, F = varaversio (sha) → julkaisu, ei hätäpaluuta
  const la = lataaja('<script>VeloLoad var M="https://cdn.jsdelivr.net/gh/a/xauto-data@main/",J="https://cdn.jsdelivr.net/gh/a/xauto-data@julkaisu/",F="https://cdn.jsdelivr.net/gh/a/xauto-data@52abd0dd/",B=J;</script>');
  assert(la.haara === "julkaisu" && la.vara === "52abd0dd", "lataaja: B=J ja varaversio F ei ole hätäpaluu");
  assert(lataaja('VeloLoad var J="https://cdn.jsdelivr.net/gh/a/xauto-data@julkaisu/",B=location.search.indexOf("x")>0?M:J').haara === "julkaisu", "lataaja: ehdollinen B");
  const cp = fs.readFileSync(path.join(ROOT, "scripts/cdn-purge.sh"), "utf8");
  assert(/listings\.js listings\.css/.test(cp) && /for round in 1 2 3/.test(cp) && /cdn-purge\.sh julkaisu/.test(fs.readFileSync(path.join(ROOT, ".github/workflows/julkaise.yml"), "utf8")), "cdn-purge: listings.js/css + uusintakierrokset, julkaise.yml kutsuu sitä");
  const jw = fs.readFileSync(path.join(ROOT, ".github/workflows/julkaise.yml"), "utf8");
  assert(jw.includes("workflow_dispatch") && jw.includes("engine-test.mjs") && jw.includes("refs/heads/julkaisu") && !/refs\/heads\/main/.test(jw), "julkaise.yml: testi ennen julkaisua, ei koske mainiin");
  // PageSpeedin syyt
  const ps = psiSyyt({ audits: { "largest-contentful-paint": { title: "LCP", displayValue: "13 s" }, "render-blocking-resources": { title: "Estävät resurssit", details: { type: "opportunity", overallSavingsMs: 900, items: [{ url: "https://x.fi/a.css?v=1", wastedBytes: 2048 }] } }, "total-byte-weight": { numericValue: 4096, details: { items: [{ url: "https://x.fi/b.json", totalBytes: 4096 }] } } } });
  assert(ps.length === 3 && /Säästö 900 ms: Estävät resurssit \(x\.fi\/a\.css 2 kt\)/.test(ps[1]), "psiSyyt");
  // Mobiilirenderöinti ja kuvatarkistus
  const fr = F(); osaR({ rajat: { renderMs: 5000 } }, fr, {}, { sivut: [{ nimi: "Etusivu", kortteja: 0, ensimmainenMs: 1000, kuviaNakyvissa: 4, kuviaRikki: 0, ylivuoto: 0, virheet: [] }, { nimi: "Autot", kortteja: 48, ensimmainenMs: 9000, kuviaNakyvissa: 10, kuviaRikki: 5, ylivuoto: 12, virheet: ["TypeError x"] }, { nimi: "Autoverolaskuri", tulosOk: true, ensimmainenMs: 800, ylivuoto: 0, virheet: [] }] });
  const rid = (k) => fr.list.find((x) => x.id === k);
  assert(rid("A-render-Etusivu")?.taso === "kriittinen" && rid("A-render-Autot")?.taso === "kriittinen" && rid("A-render-Autoverolaskuri")?.taso === "ok", "osaR tasot");
  assert(/vaakavieritys|sivusuunnassa/.test(rid("A-render-Autot").teksti) && /ei latautunut/.test(rid("A-render-Autot").teksti), "osaR sisältö");
  { const fr2 = F(); osaR({ rajat: { renderMs: 5000, renderCls: 0.1 } }, fr2, {}, { sivut: [{ nimi: "Etusivu", laite: "tietokone", suodatinNakyy: true, kortteja: 12, ensimmainenMs: 900, kuviaNakyvissa: 4, kuviaRikki: 0, ylivuoto: 0, virheet: [], cls: 0.02, lcpMs: 1500, siirtoKt: 300 }, { nimi: "Etusivu", laite: "mobiili", kortteja: 12, ensimmainenMs: 900, kuviaNakyvissa: 4, kuviaRikki: 0, ylivuoto: 0, virheet: [], cls: 0.4 }] });
    const x1 = fr2.list.find((x) => x.id === "A-render-tk-Etusivu"), x2 = fr2.list.find((x) => x.id === "A-render-Etusivu");
    { const fr5 = F(); osaR({ rajat: { renderMs: 5000 } }, fr5, {}, { sivut: [{ nimi: "Autot", kortteja: 48, suodatinNakyy: true, faqOk: true, faqNakyy: false, ensimmainenMs: 900, virheet: [] }] }); assert(fr5.list.find((x) => x.id === "A-render-Autot")?.taso === "kriittinen" && /näkyvä UKK/.test(fr5.list.find((x) => x.id === "A-render-Autot").teksti), "osaR: näkyvä UKK puuttuu = kriittinen"); }
    { const fr4 = F(); osaR({ rajat: { renderMs: 5000 } }, fr4, {}, { sivut: [{ nimi: "Autot", kortteja: 48, suodatinNakyy: true, faqOk: false, ensimmainenMs: 900, virheet: [] }] }); assert(fr4.list.find((x) => x.id === "A-render-Autot")?.taso === "kriittinen" && /FAQPage/.test(fr4.list.find((x) => x.id === "A-render-Autot").teksti), "osaR: FAQPage puuttuu = kriittinen"); }
    { const fr3 = F(); osaR({ rajat: { renderMs: 5000 } }, fr3, {}, { sivut: [{ nimi: "Autot", kortteja: 48, suodatinNakyy: false, ensimmainenMs: 900, virheet: [] }] }); assert(fr3.list.find((x) => x.id === "A-render-Autot")?.taso === "kriittinen", "osaR: suodatinpalkki puuttuu = kriittinen"); }
    assert(x1?.taso === "ok" && /tietokoneella/.test(x1.teksti) && /CLS 0\.02/.test(x1.teksti) && x2?.taso === "varoitus" && /CLS 0\.4/.test(x2.teksti), "osaR: tietokone + CLS"); }
  assert(JSON.stringify(cfg.pagespeed.strategiat) === JSON.stringify(["mobile", "desktop"]) && ["/", "/autot/", "/autoverolaskuri/"].every((x) => cfg.pagespeed.sivut.includes(x)), "PSI: mobiili + tietokone, Etusivu / Autot / Autoverolaskuri");
  assert(/laite: "tietokone"/.test(fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8")) && /width: 1280/.test(fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8")) && /width: 390/.test(fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8")), "render: 390 px ja 1280 px");
  const rw = fs.readFileSync(path.join(ROOT, "scripts/audit-render.mjs"), "utf8");
  assert(!/writeFileSync\((?!out)/.test(rw) && /continue-on-error: true/.test(wf) && /audit-render\.mjs/.test(wf), "renderöinti vain lukee ja on valinnainen");
  // Laajennetut tarkistukset (16.12.2026): datan laatu, laskurin eheys, järjestelmä
  assert(cfg.ideoitaPerRaportti === 99 && cfg.ideaToistoPv === 1, "config: kaikki ideat näkyviin");
  const iso = new Date(Date.now() - 20 * 864e5).toISOString();
  const cars2 = [car({ photos: 1, listedAt: iso, fuel: "" }), car({ photos: 5, total: { lo: 70000, mid: 60000, hi: 65000 } }), car({ fx: 3, fxT: { rate: 3 } }), car({ rows: { tax: [0, 0] }, autovero: { VLo: 50000, VHi: 60000 }, fuel: "Bensiini" }), car({ saving: -500, savingPct: -1 })];
  const fb = F(); osaB2({ ...cfg, rajat: { ...cfg.rajat, minAutot: 1 } }, fb, { now: new Date(), head: "abc" }, { cars: cars2 });
  const bid = (k) => fb.list.find((x) => x.id === k);
  assert(bid("B-kuvat-yksi")?.taso !== "ok" && /yksi kuva/.test(bid("B-kuvat-yksi").teksti), "yksi kuva");
  assert(bid("B-vanha")?.taso !== "ok", "vanhentunut ilmoitus");
  assert(bid("B-perustiedot")?.taso === "varoitus", "puuttuva käyttövoima");
  assert(bid("B-haarukka")?.taso === "kriittinen", "haarukka lo > mid");
  assert(bid("B-fx")?.taso === "kriittinen", "epäuskottava kurssi");
  assert(bid("B-vero-nolla")?.taso === "varoitus", "autovero 0 % ilman syytä");
  assert(bid("B-saasto-neg")?.taso === "info", "negatiivinen säästö");
  // N2: autovero 0 % ei varoitusta, tavallinen 0 % varoittaa; vahvistetusti aktiivinen vanha ilmoitus ei varoita
  const cn2 = [car({ make: "Ford", model: "F-350 Super Duty", rows: { tax: [0, 0] }, autovero: { VLo: 50000, VHi: 60000 }, fuel: "Diesel" }), car({ model: "Silverado 2500HD", rows: { tax: [0, 0] }, autovero: { VLo: 50000, VHi: 60000 }, fuel: "Diesel", n2: 1 }), car({ rows: { tax: [0, 0] }, autovero: { VLo: 50000, VHi: 60000 }, fuel: "Bensiini" })];
  const fn2 = F(); osaB2({ ...cfg, rajat: { ...cfg.rajat, minAutot: 1 } }, fn2, { now: new Date(), head: "abc" }, { cars: cn2 });
  const nz = fn2.list.find((x) => x.id === "B-vero-nolla");
  assert(nz?.taso === "varoitus" && /^1 autoa/.test(nz.teksti) && onN2(cn2[0]) && onN2(cn2[1]) && !onN2(cn2[2]) && !onN2({ make: "Ford", model: "F-150" }) && !onN2({ make: "Ford", model: "Mustang" }), "N2-autoilla 0 % autovero ei varoitusta");
  const pv = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const cv = [car({ listedAt: pv(40), seen: pv(0) }), car({ listedAt: pv(40), seen: pv(9) }), car({ listedAt: pv(40) })];
  const fv = F(); osaB2({ ...cfg, rajat: { ...cfg.rajat, minAutot: 1 } }, fv, { now: new Date(), head: "abc" }, { cars: cv });
  assert(/^2 autoa/.test(fv.list.find((x) => x.id === "B-vanha").teksti), "vahvistetusti aktiivinen vanha ilmoitus ei varoita");
  // Dependabot: PR-testit-epäonnistuminen ei nosta kriittistä
  assert(dependabotOdottaa({ name: "PR-testit", conclusion: "failure", actor: { login: "dependabot[bot]" } }) && dependabotOdottaa({ name: "PR-testit", conclusion: "failure", head_branch: "dependabot/npm_and_yarn/x" }) && !dependabotOdottaa({ name: "PR-testit", conclusion: "failure", actor: { login: "ayritys11-svg" }, head_branch: "x" }) && !dependabotOdottaa({ name: "Autoilmoitukset", conclusion: "failure", actor: { login: "dependabot[bot]" } }) && !dependabotOdottaa({ name: "PR-testit", conclusion: "success", actor: { login: "dependabot[bot]" } }), "dependabotOdottaa");
  assert(/dependabotOdottaa\(r\)\) \{ dep\.push/.test(fs.readFileSync(new URL(import.meta.url), "utf8")), "osaC käyttää dependabot-suodatinta");
  const ff = F(); osaF(cfg, ff, { now: new Date("2026-12-16T08:00:00Z"), head: "abc" }, { "config/rates.json": { kuukaudet: {}, kasin: {} } });
  assert(ff.list.find((x) => x.id === "F-kurssi-kk")?.taso === "varoitus" && ff.list.some((x) => x.id === "F-valimuisti"), "järjestelmätarkistukset");
  assert(ehdotus("B-nolla") && ehdotus("F-valimuisti") && ehdotus("A-ms-/"), "korjausehdotukset");
  // Raportin osiot: välittömät korjaukset ja ennen julkaisua omina osioinaan
  const fr2 = F(); fr2.add("B", "B-nolla", "kriittinen", "x"); fr2.add("D", "D-domain", "kriittinen", "domain"); ennenJulkaisua({ sivustoJulkaistu: false, ennenJulkaisua: ["D-domain"] }, fr2);
  const md2 = raportti({ ...cfg, sivustoJulkaistu: false }, fr2, ctx, IDEAT, { ajo: 1, paatokset: {} }, { uudet: [], korjatut: [] });
  assert(/## Välittömät korjausehdotukset \(1/.test(md2) && /## Ennen julkaisua tehtävät asiat \(1\)/.test(md2) && /## Kehitysideat \(\d+/.test(md2), "raportin osiot");
  assert(md2.split("## Ennen julkaisua")[0].includes("B-nolla") === false && md2.split("## Ennen julkaisua")[1].includes("domain"), "ennen julkaisua erillään");
  assert(valitseIdeat(F(), { ennenJulkaisua: false }, 99, 1, new Date()).length === IDEAT.length, "kaikki ideat näkyvät (julkaistu-tila)");
  // CodeQL ja Dependabot (0 €, vain lukevat)
  const cq = fs.readFileSync(path.join(ROOT, ".github/workflows/codeql.yml"), "utf8"), db = fs.readFileSync(path.join(ROOT, ".github/dependabot.yml"), "utf8");
  assert(/javascript-typescript/.test(cq) && /python/.test(cq) && /pull_request/.test(cq) && /push:/.test(cq) && /schedule:/.test(cq) && /security-events:\s*write/.test(cq) && !/contents:\s*write/.test(cq), "codeql.yml");
  assert(/package-ecosystem: "?npm/.test(db) && /package-ecosystem: "?github-actions/.test(db) && /interval: "?weekly/.test(db), "dependabot.yml");
  // Tila kulkee Issuen rungossa
  const t = { ajo: 3, havainnot: { "B-km": "varoitus" } };
  assert(lueTila("abc\n" + tilaTxt(t)).ajo === 3, "tilan tallennus");
  // Raportti: ei emojeja (CLAUDE.md 3a1), sisältää lupaohjeen
  const md = raportti(cfg, f, ctx, id3, { ajo: 1, paatokset: {} }, { uudet: [], korjatut: [] });
  assert(/- \[ \] Kyllä, tee tämä \(S-\d\d\)/.test(md) && md.includes("Tuomioistuin"), "raportin sisältö");
  assert(Object.keys(lueRastit(md.replace("- [ ] Kyllä", "- [x] Kyllä"))).length === 1, "raportin rastit luettavissa");
  assert(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(md), "raportissa ei emojeja");
  console.log("audit-bot itsetesti: OK");
}

if (flag("--selftest")) selftest();
else main().catch((e) => { console.error(e); process.exit(1); });
