// Julkaisee wordpress/sivut/*.html -sivupohjat WordPressiin REST API:lla (Patrik 25.12.2026). 0 €, ei riippuvuuksia.
// Ajo: node scripts/wp-publish.mjs [--dry-run] [--selftest]
// Tunnukset vain ympäristömuuttujista (GitHub Secrets): WP_URL, WP_USERNAME, WP_APP_PASSWORD. Niitä ei koskaan tulosteta.
// Turvasäännöt:
//  1) Tunnukset puuttuvat -> ajo ohitetaan siististi (exit 0).
//  2) Olemassa olevalta sivulta päivitetään VAIN sisältö (ei otsikkoa, tilaa eikä osoitetta), ja vain jos sivulla on jo
//     pohjan tunniste "velo-wp". Käsin tehtyä sivua ei koskaan ylikirjoiteta.
//  3) Puuttuva sivu luodaan LUONNOKSENA (ei julkaista automaattisesti). Mitään ei koskaan poisteta.
//  4) Skriptiä, tapahtumakäsittelijää tai javascript:-linkkiä sisältävä pohja hylätään.
//  5) Vain https, eikä uudelleenohjauksia seurata (tunnus ei vuoda toiseen osoitteeseen).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "wordpress", "sivut");
const MERKKI = "velo-wp";
const TILAT = "publish,draft,pending,private,future";

const siisti = (s) => String(s).replace(/\r\n/g, "\n").trim();

// Pohjatiedosto -> { slug, title, content }. Slug luetaan alkukommentin "Osoite: /x/" -riviltä (varalla tiedostonimi).
export function lueSivu(nimi, html) {
  const alku = html.match(/^\s*<!--([\s\S]*?)-->/);
  const slug = (alku && (alku[1].match(/Osoite:\s*\/([a-z0-9-]+)\//i) || [])[1]) || nimi.replace(/\.html$/, "");
  const runko = siisti(alku ? html.slice(alku[0].length) : html);
  if (/<script\b|<iframe\b|\son[a-z]+\s*=|javascript:/i.test(runko)) throw new Error(`${nimi}: skripti, iframe tai tapahtumakäsittelijä ei ole sallittu`);
  if (!runko.includes(MERKKI)) throw new Error(`${nimi}: pohjasta puuttuu "${MERKKI}"-tunniste`);
  const title = ((runko.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || slug).replace(/<[^>]*>/g, "").trim();
  return { nimi, slug, title, content: `<!-- wp:html -->\n${runko}\n<!-- /wp:html -->` };
}

export function lueSivut(dir = DIR) {
  return fs.readdirSync(dir).filter((f) => f.endsWith(".html")).sort().map((f) => lueSivu(f, fs.readFileSync(path.join(dir, f), "utf8")));
}

export function tunnukset(env) {
  const url = (env.WP_URL || "").trim(), user = (env.WP_USERNAME || "").trim(), pass = (env.WP_APP_PASSWORD || "").trim();
  const puuttuu = [["WP_URL", url], ["WP_USERNAME", user], ["WP_APP_PASSWORD", pass]].filter(([, v]) => !v).map(([k]) => k);
  if (puuttuu.length) return { puuttuu };
  let u;
  try { u = new URL(url); } catch { throw new Error("WP_URL ei ole kelvollinen osoite"); }
  if (u.protocol !== "https:" || u.username || u.password) throw new Error("WP_URL pitää olla https-osoite ilman tunnuksia");
  return { base: u.origin + u.pathname.replace(/\/+$/, ""), auth: "Basic " + Buffer.from(`${user}:${pass}`).toString("base64") };
}

export async function julkaise({ env = process.env, sivut, dry = false, hae = fetch, loki = console.log, odota = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  const t = tunnukset(env);
  if (t.puuttuu) {
    loki(`::notice::WordPress-julkaisu ohitettu: ${t.puuttuu.join(", ")} puuttuu GitHub Secretsistä.`);
    return { ohitettu: true, virheet: 0, tulokset: [] };
  }
  const api = async (polku, body) => {
    const kutsu = () => hae(`${t.base}/wp-json/wp/v2/${polku}`, {
      method: body ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(30000),
      headers: { Authorization: t.auth, Accept: "application/json", "User-Agent": "xauto-data-wp-publish/1.0", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    // WordPress.com rajoittaa tiheitä kutsuja GitHubista (429): odotetaan ja yritetään uudelleen enintään 3 kertaa.
    await odota(2000);
    let r = await kutsu();
    for (let yritys = 1; r.status === 429 && yritys <= 3; yritys++) {
      const s = Number(r.headers?.get("retry-after")) || 20 * yritys;
      await odota(Math.min(s, 90) * 1000);
      r = await kutsu();
    }
    // Virheestä tulostetaan vain tilakoodi ja WordPressin virhekoodi, ei vastauksen sisältöä.
    let j = null;
    try { j = await r.json(); } catch { /* ei JSON: esim. bottisuoja tai uudelleenohjaus */ }
    if (!r.ok || j === null) throw new Error(`HTTP ${r.status}${j && /^[a-z0-9_]+$/i.test(j.code || "") ? " " + j.code : ""}`);
    return j;
  };
  const tulokset = [];
  for (const s of sivut || lueSivut()) {
    let tulos;
    try {
      const loytyi = await api(`pages?slug=${encodeURIComponent(s.slug)}&status=${TILAT}&context=edit&_fields=id,status,content`);
      if (!Array.isArray(loytyi)) throw new Error("odottamaton vastaus");
      const p = loytyi[0];
      const vanha = p ? siisti(p.content?.raw ?? "") : "";
      if (!p) {
        tulos = dry ? "luotaisiin luonnoksena" : "luotu luonnoksena (julkaise itse WordPressissä)";
        if (!dry) await api("pages", { slug: s.slug, title: s.title, content: s.content, status: "draft" });
      } else if (vanha === siisti(s.content)) tulos = "ennallaan";
      else if (!vanha.includes(MERKKI)) tulos = "OHITETTU: sivua ei ole tehty tästä pohjasta, ei ylikirjoiteta";
      else {
        tulos = dry ? "päivitettäisiin" : "päivitetty";
        if (!dry) {
          const uusi = await api(`pages/${Number(p.id)}`, { content: s.content });
          if (s.content.includes("<style") && !String(uusi.content?.raw ?? "").includes("<style")) throw new Error("WordPress poisti <style>-lohkon (käyttäjältä puuttuu unfiltered_html), palauta edellinen versio");
        }
      }
    } catch (e) {
      tulos = `VIRHE: ${e.message}`;
    }
    loki(`${s.slug}: ${tulos}`);
    tulokset.push({ slug: s.slug, tulos });
  }
  return { ohitettu: false, virheet: tulokset.filter((x) => x.tulos.startsWith("VIRHE")).length, tulokset };
}

async function selftest() {
  const assert = (await import("node:assert")).strict;
  const sivut = lueSivut();
  assert.ok(sivut.length >= 5);
  assert.equal(sivut.find((s) => s.nimi === "usein-kysyttya.html").slug, "ukk");
  for (const s of sivut) assert.ok(s.content.startsWith("<!-- wp:html -->\n<style") && s.title && !/Osoite:/.test(s.content), s.nimi);
  assert.throws(() => lueSivu("x.html", `<div class="velo-wp"><script>1</script></div>`));
  assert.throws(() => lueSivu("x.html", `<div class="velo-wp"><a onclick="x()">a</a></div>`));

  const rivit = [];
  const loki = (l) => rivit.push(l);
  const kielletty = () => { throw new Error("verkkokutsu ei sallittu"); };
  assert.equal((await julkaise({ env: {}, hae: kielletty, loki })).ohitettu, true);
  await assert.rejects(julkaise({ env: { WP_URL: "http://x.test", WP_USERNAME: "u", WP_APP_PASSWORD: "p" }, hae: kielletty, loki }));

  const env = { WP_URL: "https://x.test/", WP_USERNAME: "kayttaja", WP_APP_PASSWORD: "salainen-arvo" };
  const mk = (slug) => lueSivu(`${slug}.html`, `<div class="velo-wp"><h1>${slug}</h1>uusi</div>`);
  const kannassa = { vanha: `<div class="velo-wp">vanha</div>`, kasin: "<p>käsin tehty</p>", sama: mk("sama").content };
  const kirjoitukset = [];
  const hae = async (url, o) => {
    assert.equal(o.redirect, "manual");
    const slug = new URL(url).searchParams.get("slug");
    if (o.method === "POST") { kirjoitukset.push({ url, body: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ content: { raw: JSON.parse(o.body).content } }) }; }
    if (slug === "rikki") return { ok: false, status: 401, json: async () => ({ code: "incorrect_password", message: "salainen-arvo" }) };
    return { ok: true, status: 200, json: async () => (kannassa[slug] ? [{ id: 7, status: "publish", content: { raw: kannassa[slug] } }] : []) };
  };
  const testi = ["uusi", "vanha", "kasin", "sama", "rikki"].map(mk);
  const odota = async () => {};
  await julkaise({ env, sivut: testi, dry: true, hae, loki, odota });
  assert.equal(kirjoitukset.length, 0);
  const r = await julkaise({ env, sivut: testi, hae, loki, odota });
  assert.equal(r.virheet, 1);
  assert.equal(kirjoitukset.length, 2);
  assert.equal(kirjoitukset[0].body.status, "draft");
  assert.deepEqual(Object.keys(kirjoitukset[1].body), ["content"]);
  assert.ok(!rivit.join("\n").includes("salainen-arvo") && !rivit.join("\n").includes("kayttaja"));
  let n = 0;
  const hidas = async () => (++n < 3 ? { ok: false, status: 429, headers: { get: () => "1" }, json: async () => ({}) } : { ok: true, status: 200, json: async () => [{ id: 7, content: { raw: mk("sama").content } }] });
  assert.equal((await julkaise({ env, sivut: [mk("sama")], hae: hidas, loki, odota })).virheet, 0);
  assert.equal(n, 3);
  console.log(`OK: wp-publish (${sivut.length} pohjaa, mock)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--selftest")) await selftest();
  else {
    const r = await julkaise({ dry: process.argv.includes("--dry-run") });
    if (r.virheet) process.exit(1);
  }
}
