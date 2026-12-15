// Rakentaa tilannekuva.html:n staattisesti: kaikki sisältö on valmiina HTML:ssä (ei JavaScriptiä, ei "Ladataan..."-tekstiä),
// jotta ihmiset ja ulkoiset lukijat/agentit näkevät sen heti. Ajo: node scripts/build-tilannekuva.mjs  (tai --check)
// Lukee vain: repon juuren .md-tiedostot, config/settings.json, config/rates.json, data/report-config.json ja `git log -n 25`.
// Ei salaisuuksia eikä isoja data/-tiedostoja. Uusi julkinen asetustiedosto lisätään ASETUKSET-listaan.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "tilannekuva.html");
const REPO = "ayritys11-svg/xauto-data";
const ENSIN = ["CLAUDE.md", "KARTTA.md", "TUOMIOISTUIN.md", "README.md"]; // järjestys; muut juuren .md-tiedostot perään aakkosjärjestyksessä
const ASETUKSET = ["config/settings.json", "config/rates.json", "data/report-config.json"];
const SUURIN = 400000; // turva: yli 400 kt tiedostoa ei upoteta kokonaan

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (p) => "f-" + p.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

export function tiedostot() {
  const md = fs.readdirSync(ROOT).filter((f) => f.endsWith(".md") && fs.statSync(path.join(ROOT, f)).isFile());
  const lista = [...ENSIN.filter((f) => md.includes(f)), ...md.filter((f) => !ENSIN.includes(f)).sort()];
  return [...lista, ...ASETUKSET.filter((f) => fs.existsSync(path.join(ROOT, f)))];
}

export function commitit() {
  try {
    const out = execFileSync("git", ["log", "-n", "25", "--format=%H%x1f%cI%x1f%an%x1f%s"], { cwd: ROOT, encoding: "utf8" });
    return out.split("\n").filter(Boolean).map((l) => { const [sha, aika, tekija, viesti] = l.split("\x1f"); return { sha, aika, tekija, viesti }; });
  } catch { return []; }
}

const fi = (iso) => new Date(iso).toLocaleString("fi-FI", { timeZone: "Europe/Helsinki", dateStyle: "short", timeStyle: "short" });

export function rakenna() {
  const files = tiedostot();
  const cs = commitit();
  const tila = cs.length ? fi(cs[0].aika) : "tuntematon";
  const toc = ['<a href="#commits">Commitit</a>', ...files.map((p) => `<a href="#${slug(p)}">${esc(p)}</a>`)].join("\n");
  const commitRows = cs.map((c) =>
    `<tr><td>${esc(fi(c.aika))}</td><td class="sha"><a href="https://github.com/${REPO}/commit/${c.sha}">${c.sha.slice(0, 7)}</a></td><td>${esc(c.tekija)}</td><td>${esc(c.viesti)}</td></tr>`).join("\n");
  const osiot = files.map((p) => {
    let t = fs.readFileSync(path.join(ROOT, p), "utf8");
    let huom = "";
    if (t.length > SUURIN) { t = t.slice(0, SUURIN); huom = " (katkaistu 400 000 merkkiin)"; }
    return `<section id="${slug(p)}">\n<h2>${esc(p)}</h2>\n<div class="src">Lähde: <a href="https://github.com/${REPO}/blob/main/${esc(p)}">${esc(p)}</a>, ${t.length} merkkiä${huom}</div>\n<pre>${esc(t)}</pre>\n</section>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="fi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Xauto-data tilannekuva</title>
<!-- TÄMÄ TIEDOSTO ON GENEROITU: scripts/build-tilannekuva.mjs. Älä muokkaa käsin, aja skripti (CLAUDE.md kohta 7). -->
<style>
body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;padding:16px;max-width:1000px;color:#1a1a1a;background:#fff}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 6px;padding-top:10px;border-top:2px solid #1a1a1a}
.meta{color:#555;font-size:13px;margin-bottom:12px}.toc a{margin-right:10px;white-space:nowrap}
pre{white-space:pre-wrap;word-wrap:break-word;background:#f5f5f5;border:1px solid #ddd;border-radius:6px;padding:10px;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;margin:0}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}
td.sha{font-family:ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}.src{font-size:12px;color:#666;margin-bottom:4px}
</style>
</head>
<body>
<h1>Xauto-data tilannekuva</h1>
<div class="meta">Tilanne: viimeisin commit ${esc(tila)} (Suomen aika). Sivu on rakennettu valmiiksi, ja päivittyy automaattisesti kun .md-tiedostot, asetukset tai tämä skripti muuttuvat mainissa. Repo: <a href="https://github.com/${REPO}">github.com/${REPO}</a></div>
<div class="toc">
${toc}
</div>
<section id="commits">
<h2>Viimeiset ${cs.length} committia</h2>
<table>
<tr><th>Aika</th><th>Sha</th><th>Tekijä</th><th>Viesti</th></tr>
${commitRows}
</table>
</section>
${osiot}
</body>
</html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = rakenna();
  if (/Ladataan/.test(html.replace(/<pre>[\s\S]*?<\/pre>/g, ""))) { console.error("Sivulle jäi 'Ladataan'-teksti."); process.exit(1); }
  if (process.argv.includes("--check")) {
    // Tarkistaa vain rakenteen (commit-loki muuttuu jokaisella commitilla, joten sitä ei verrata).
    const need = ["CLAUDE.md", "KARTTA.md", "README.md", "config/settings.json"];
    const puuttuu = need.filter((p) => !html.includes(`id="${slug(p)}"`));
    if (puuttuu.length || html.includes("<script")) { console.error("tilannekuva: rakenne virheellinen", puuttuu); process.exit(1); }
    console.log("OK: tilannekuva rakentuu (" + tiedostot().length + " tiedostoa).");
  } else {
    fs.writeFileSync(OUT, html);
    console.log("Kirjoitettu tilannekuva.html (" + html.length + " merkkiä, " + tiedostot().length + " tiedostoa).");
  }
}
