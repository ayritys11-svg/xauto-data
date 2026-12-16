// Rakentaa tilannekuva.html:n staattisesti: kaikki sisältö on valmiina HTML:ssä (ei JavaScriptiä, ei "Ladataan..."-tekstiä),
// jotta ihmiset ja ulkoiset lukijat/agentit näkevät sen heti. Ajo: node scripts/build-tilannekuva.mjs  (tai --check)
// Kirjoittaa myös kevyen TILANNE.md:n repon juureen (max ~5 000 merkkiä; neuvonantaja lukee sen raw.githubusercontent.com-osoitteesta).
// Lukee vain: repon juuren .md-tiedostot, config/settings.json, config/rates.json, data/report-config.json ja `git log -n 25`.
// Ei salaisuuksia eikä isoja data/-tiedostoja. Uusi julkinen asetustiedosto lisätään ASETUKSET-listaan.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "tilannekuva.html");
const OUT_MD = path.join(ROOT, "TILANNE.md");
const MD_MAX = 5000; // TILANNE.md:n merkkiraja
const BOTTI = /^Päivitä tilannekuva/; // botin oma commit: ei näy commit-listoissa (muuten lista muuttuisi jokaisella ajolla)
const REPO = "ayritys11-svg/xauto-data";
const ENSIN = ["CLAUDE.md", "KARTTA.md", "TUOMIOISTUIN.md", "README.md"]; // järjestys; muut juuren .md-tiedostot perään aakkosjärjestyksessä
const ASETUKSET = ["config/settings.json", "config/rates.json", "data/report-config.json"];
const SUURIN = 400000; // turva: yli 400 kt tiedostoa ei upoteta kokonaan

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (p) => "f-" + p.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

export function tiedostot() {
  const md = fs.readdirSync(ROOT).filter((f) => f.endsWith(".md") && f !== "TILANNE.md" && fs.statSync(path.join(ROOT, f)).isFile());
  const lista = [...ENSIN.filter((f) => md.includes(f)), ...md.filter((f) => !ENSIN.includes(f)).sort()];
  return [...lista, ...ASETUKSET.filter((f) => fs.existsSync(path.join(ROOT, f)))];
}

export function commitit() {
  try {
    const out = execFileSync("git", ["log", "-n", "80", "--format=%H%x1f%cI%x1f%an%x1f%s"], { cwd: ROOT, encoding: "utf8" });
    return out.split("\n").filter(Boolean).map((l) => { const [sha, aika, tekija, viesti] = l.split("\x1f"); return { sha, aika, tekija, viesti }; })
      .filter((c) => !BOTTI.test(c.viesti)).slice(0, 25);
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
<meta http-equiv="refresh" content="30">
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
<div class="meta">Tilanne: viimeisin commit ${esc(tila)} (Suomen aika). Sivu on rakennettu valmiiksi, selain lataa sen uudelleen 30 sekunnin välein, ja sisältö päivittyy kun .md-tiedostot, asetukset tai tämä skripti muuttuvat mainissa. Repo: <a href="https://github.com/${REPO}">github.com/${REPO}</a></div>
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

const lue = (p) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8")); } catch { return null; } };
const onOff = (v) => (v === false ? "POIS" : v === true ? "PÄÄLLÄ" : "ei tiedossa");
const lyhyt = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

// TILANNE.md: kevyt selkokielinen tilannekuva (ei salaisuuksia: vain nimetyt julkiset asetukset, ei data/-tiedostoja).
export function rakennaMd(nyt = new Date()) {
  const cs = commitit();
  const s = lue("config/settings.json") || {};
  const rt = lue("config/rates.json") || {};
  const rc = lue("data/report-config.json") || {};
  const km = lue("config/kokonaismassa.json") || {};
  const ro = lue("config/roro-mitat.json") || {};
  const cp = lue("config/carspecs.json") || {};
  const ab = lue("config/audit-bot.json") || {};
  const hv = lue("data/hintavahti-config.json") || {};
  const L = [];
  L.push("# Xauto-data tilanne", "");
  L.push(`Päivitetty: ${fi(nyt.toISOString())} (Suomen aika). Generoitu: \`node scripts/build-tilannekuva.mjs\`, älä muokkaa käsin.`);
  L.push(cs.length ? `Viimeisin commit: **${fi(cs[0].aika)}** (${cs[0].sha.slice(0, 7)}).` : "Viimeisin commit: tuntematon.", "");
  L.push("## 15 tuoreinta committia");
  for (const c of cs.slice(0, 15)) L.push(`- ${fi(c.aika)} ${c.sha.slice(0, 7)} ${lyhyt(c.viesti.replace(/\s+/g, " "), 90)}`);
  L.push("", "## Asetukset");
  const kk = Object.keys(rt.kuukaudet || {}).sort().pop();
  const ju = s.julkaisu || {};
  L.push(`- Palvelumaksu ${s.palvelumaksu ?? "?"} €, huolinta ${s.huolinta ?? "?"} €, katsastus ja rekisteröinti ${s.katsastusJaRekisterointi ?? "?"} €, ALV ${s.alv != null ? s.alv * 100 : "?"} %`);
  L.push(`- Julkaisusääntö: hinta <= vertailu × ${ju.hintaKerroin ?? "?"} tai alle ${ju.harvinainenRaja ?? "?"} kpl Suomessa; näytäKaikki ${onOff(s.naytaKaikki)}`);
  L.push(`- USA-tulli 0 % alkuperätodistuksella: ${onOff(s.usAlkuperaEtuus)}; varakurssi USD→EUR ${s.usdEurFallback ?? "?"}`);
  L.push(`- Tullin kuukausikurssi: ${kk ? `${kk} = ${rt.kuukaudet[kk].usd}` : "ei tallennettu"}`);
  L.push(`- Historiaraportti: hinta ${rc.hinta ?? "?"} €, palvelin ${onOff(rc.paalla)}; hintavahti ${onOff(hv.paalla)}`);
  L.push(`- CarSpecsAPI-haku ${onOff(cp.kaytossa)}; sivusto julkaistu (audit-botti) ${onOff(ab.sivustoJulkaistu)}`);
  L.push("", "## Taulukot");
  const tilat = {};
  for (const v of Object.values(km.lahteet || {})) tilat[v.tila] = (tilat[v.tila] || 0) + 1;
  L.push(`- Kokonaismassataulukko (config/kokonaismassa.json): ${Object.keys(km.mallit || {}).length} riviä; ${Object.entries(tilat).map(([t, n]) => `${t} ${n}`).join(", ") || "ei lähdetietoja"}`);
  L.push(`- RoRo-mitat (config/roro-mitat.json): ${Array.isArray(ro.rivit) ? ro.rivit.length : Object.keys(ro.rivit || {}).length} riviä, tarkistettu: ${ro.tarkistettu ? "kyllä" : "ei"}`);
  L.push("", "## Avoimet asiat");
  const ev = Object.entries(km.lahteet || {}).filter(([, v]) => v.tila === "ei-vahvistettu").map(([k]) => k);
  L.push(ev.length ? `- Kokonaismassa: ${ev.length} riviä on Clauden arvio ilman vahvistusta: ${lyhyt(ev.join(", "), 400)}` : "- Kokonaismassa: kaikki rivit vahvistettu.");
  if (hv.paalla === false) L.push("- Hintavahti on koodattu mutta pois päältä (odottaa domainia, lähetysosoitetta ja tietosuojaselostetta).");
  if (cp.kaytossa === false) L.push("- CarSpecsAPI on pois (ilmaistaso ei anna versiokohtaisia massoja).");
  if (ab.sivustoJulkaistu === false) L.push("- Sivusto ei vielä julkaistu asiakkaille: domain, yhteystiedot ja ehdot puuttuvat.");
  L.push("- Tarkemmat avoimet: Issue #44 (audit-botti) ja CLAUDE.md. Koko sisältö: tilannekuva.html.");
  let out = L.join("\n") + "\n";
  if (out.length > MD_MAX) out = out.slice(0, MD_MAX - 40).replace(/\n[^\n]*$/, "") + "\n(katkaistu)\n";
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = rakenna();
  if (/Ladataan/.test(html.replace(/<pre>[\s\S]*?<\/pre>/g, ""))) { console.error("Sivulle jäi 'Ladataan'-teksti."); process.exit(1); }
  if (process.argv.includes("--check")) {
    // Tarkistaa vain rakenteen (commit-loki muuttuu jokaisella commitilla, joten sitä ei verrata).
    const need = ["CLAUDE.md", "KARTTA.md", "README.md", "config/settings.json"];
    const puuttuu = need.filter((p) => !html.includes(`id="${slug(p)}"`));
    const md = rakennaMd();
    if (md.length > MD_MAX || !/Viimeisin commit/.test(md) || /(api[_-]?key|secret|token|password)\s*[:=]/i.test(md)) { console.error("tilannekuva: TILANNE.md virheellinen"); process.exit(1); }
    if (puuttuu.length || html.includes("<script") || !html.includes('<meta http-equiv="refresh" content="30">')) { console.error("tilannekuva: rakenne virheellinen", puuttuu); process.exit(1); }
    console.log("OK: tilannekuva rakentuu (" + tiedostot().length + " tiedostoa, TILANNE.md " + md.length + " merkkiä).");
  } else {
    fs.writeFileSync(OUT, html);
    const md = rakennaMd();
    fs.writeFileSync(OUT_MD, md);
    console.log("Kirjoitettu TILANNE.md (" + md.length + " merkkiä).");
    console.log("Kirjoitettu tilannekuva.html (" + html.length + " merkkiä, " + tiedostot().length + " tiedostoa).");
  }
}
