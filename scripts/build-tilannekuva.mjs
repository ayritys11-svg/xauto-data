// Rakentaa tilannekuva.html:n staattisesti: kaikki sisältö on valmiina HTML:ssä (ei JavaScriptiä, ei "Ladataan..."-tekstiä),
// jotta ihmiset ja ulkoiset lukijat/agentit näkevät sen heti. Ajo: node scripts/build-tilannekuva.mjs  (tai --check)
// Kirjoittaa myös kevyen TILANNE.md:n repon juureen (max 11 000 merkkiä; neuvonantaja lukee sen raw.githubusercontent.com-osoitteesta).
// Lukee vain: data/tilanne-live.json (scripts/hae-tilanne.mjs: Issue #44 + Actions-ajot), repon juuren .md-tiedostot, config/settings.json, config/rates.json, data/report-config.json ja `git log -n 25`.
// Ei salaisuuksia eikä isoja data/-tiedostoja. Uusi julkinen asetustiedosto lisätään ASETUKSET-listaan.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "tilannekuva.html");
const OUT_MD = path.join(ROOT, "TILANNE.md");
const MD_MAX = 11000; // 22.12.2026: 7 000 → 11 000 (SAHKOPOSTIT.md liitetään TILANNE.md:hen)
// // TILANNE.md:n merkkiraja (16.12.2026: 5 000 → 7 000, kun Tuomioistuin-tiivistelmä ja ajot tulivat mukaan)
const LIVE = path.join(ROOT, "data", "tilanne-live.json"); // scripts/hae-tilanne.mjs kirjoittaa (Issue #44 + Actions-ajot); build ei hae verkosta
const LIVE_MD_RUNKO = 1800; // Tuomioistuin-tiivistelmän enimmäispituus TILANNE.md:ssä
const BOTTI = /^Päivitä tilannekuva/; // botin oma commit: ei näy commit-listoissa (muuten lista muuttuisi jokaisella ajolla)
const REPO = "ayritys11-svg/xauto-data";
const ENSIN = ["CLAUDE.md", "KARTTA.md", "TUOMIOISTUIN.md", "README.md"]; // järjestys; muut juuren .md-tiedostot perään aakkosjärjestyksessä
const ASETUKSET = ["config/settings.json", "config/rates.json", "data/report-config.json"];
// Juuren ulkopuoliset .md-tiedostot, jotka halutaan lukulistalle (lisätään käsin, CLAUDE.md kohta 7).
const MUUT_MD = ["wordpress/sivut/OHJE.md"];
const SUURIN = 400000; // turva: yli 400 kt tiedostoa ei upoteta kokonaan

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slug = (p) => "f-" + p.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

export function tiedostot() {
  const md = fs.readdirSync(ROOT).filter((f) => f.endsWith(".md") && f !== "TILANNE.md" && fs.statSync(path.join(ROOT, f)).isFile());
  const lista = [...ENSIN.filter((f) => md.includes(f)), ...md.filter((f) => !ENSIN.includes(f)).sort()];
  return [...lista, ...MUUT_MD.filter((f) => fs.existsSync(path.join(ROOT, f))), ...ASETUKSET.filter((f) => fs.existsSync(path.join(ROOT, f)))];
}

export function commitit() {
  try {
    const out = execFileSync("git", ["log", "-n", "80", "--format=%H%x1f%cI%x1f%an%x1f%s"], { cwd: ROOT, encoding: "utf8" });
    return out.split("\n").filter(Boolean).map((l) => { const [sha, aika, tekija, viesti] = l.split("\x1f"); return { sha, aika, tekija, viesti }; })
      .filter((c) => !BOTTI.test(c.viesti)).slice(0, 25);
  } catch { return []; }
}

// Tuomioistuin-raportti (Issue #44) ja viimeisimmät ajot: luetaan repon tilannevedoksesta data/tilanne-live.json (EI nykyhetkestä eikä verkosta),
// joten sama syöte antaa aina saman tulosteen: --check ja pr-test eivät riipu ajoajasta eikä synny päivityssilmukkaa (PR 75).
export function lueLive() {
  try { const d = JSON.parse(fs.readFileSync(LIVE, "utf8")); return d && typeof d === "object" ? d : null; } catch { return null; }
}
const tulosTxt = (a) => (a.tila === "completed" ? ({ success: "onnistui", failure: "EPÄONNISTUI", cancelled: "peruttu", skipped: "ohitettu", timed_out: "AIKAKATKAISU" }[a.tulos] || a.tulos || "?") : (a.tila === "in_progress" ? "käynnissä" : a.tila || "?"));
const kestoTxt = (s) => (s == null ? "–" : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const turvallinenUrl = (u) => (/^https:\/\/github\.com\//.test(u || "") ? u : "");

export function liveHtml(d = lueLive()) {
  if (!d) return `<section id="tuomioistuin">\n<h2>24/7 Tuomioistuin-raportti (Issue #44)</h2>\n<p>Tilannevedosta ei ole vielä (data/tilanne-live.json puuttuu). Se haetaan automaattisesti seuraavassa tilannekuva-ajossa.</p>\n</section>\n<section id="ajot">\n<h2>Viimeisimmät ajot</h2>\n<p>Ei tietoa vielä.</p>\n</section>`;
  const i = d.issue;
  const u = i && turvallinenUrl(i.url);
  const issue = i
    ? `<div class="src">Lähde: ${u ? `<a href="${esc(u)}">Issue #${esc(i.numero)}</a>` : `Issue #${esc(i.numero)}`} (${esc(i.tila)}), päivitetty ${esc(fi(i.paivitetty))}, ${esc(i.kommentteja)} kommenttia. Vedos haettu ${esc(fi(d.haettu))} (Suomen aika).</div>\n<pre>${esc(i.runko)}</pre>`
    : `<p>Issue #44:n runkoa ei saatu haettua. ${esc((d.virheet || []).join("; "))}</p>`;
  const rivit = (d.ajot || []).map((a) => {
    const url = turvallinenUrl(a.url);
    const nimi = url ? `<a href="${esc(url)}">${esc(a.nimi)}</a>` : esc(a.nimi);
    const huonot = a.vaiheet && a.vaiheet.length ? `<br>Epäonnistunut vaihe: ${esc(a.vaiheet.join("; "))}` : "";
    return `<tr><td>${esc(fi(a.alkoi))}</td><td>${nimi}</td><td class="${/EPÄ|AIKA|peruttu/.test(tulosTxt(a)) ? "huono" : ""}">${esc(tulosTxt(a))}</td><td>${esc(kestoTxt(a.kestoS))}</td><td>${esc(a.tapahtuma)}</td><td>${esc(a.viesti)}${huonot}</td></tr>`;
  }).join("\n");
  const virh = d.virheet && d.virheet.length ? `<p class="src">Haun huomautukset: ${esc(d.virheet.join("; "))}</p>` : "";
  return `<section id="tuomioistuin">\n<h2>24/7 Tuomioistuin-raportti (Issue #44)</h2>\n${issue}\n</section>\n<section id="ajot">\n<h2>Viimeisimmät ajot</h2>\n<table>\n<tr><th>Alkoi</th><th>Työnkulku</th><th>Tulos</th><th>Kesto</th><th>Tapahtuma</th><th>Otsikko</th></tr>\n${rivit}\n</table>\n${virh}\n</section>`;
}

// TILANNE.md: tiivistelmä Issue #44:stä (tilannerivi + kriittiset/korjattavat otsikot) ja ajojen tilat
export function liveMd(d = lueLive()) {
  const L = [];
  if (!d) return ["## 24/7 Tuomioistuin-raportti (Issue #44)", "- Tilannevedosta ei vielä (data/tilanne-live.json).", "", "## Viimeisimmät ajot", "- Ei tietoa vielä."];
  L.push("## 24/7 Tuomioistuin-raportti (Issue #44)");
  const rk = d.issue?.runko || "";
  if (!d.issue) L.push("- Runkoa ei saatu haettua.");
  else {
    const paiv = (rk.match(/Päivitetty \*\*([^*]+)\*\*/) || [])[1];
    L.push(`Raportti päivitetty: ${paiv || fi(d.issue.paivitetty)}. Koko raportti: tilannekuva.html (osio "24/7 Tuomioistuin-raportti") ja ${d.issue.url}`);
    const osa = (otsikko) => { const m = rk.match(new RegExp("## " + otsikko + "[^\\n]*\\n([\\s\\S]*?)(?=\\n## |$)")); return m ? m[1].trim() : ""; };
    const tilanne = osa("Tilanne yhdellä silmäyksellä").split("\n").filter(Boolean).map((l) => l.replace(/\*\*/g, "")).slice(0, 8);
    const korjaa = osa("Korjattavat nyt").split("\n").filter((l) => /^- \[/.test(l)).map((l) => l.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")).slice(0, 8);
    let t = [...tilanne, ...(korjaa.length ? ["Korjattavat:", ...korjaa.map((l) => lyhyt(l, 150))] : [])].join("\n");
    if (t.length > LIVE_MD_RUNKO) t = lyhyt(t, LIVE_MD_RUNKO);
    if (t) L.push(t.split("\n").map((l) => (l.startsWith("- ") || l.endsWith(":") ? l : `- ${l}`)).join("\n"));
  }
  L.push("", "## Viimeisimmät ajot");
  for (const a of (d.ajot || []).slice(0, 10)) L.push(`- ${fi(a.alkoi)} ${a.nimi}: ${tulosTxt(a)} (${kestoTxt(a.kestoS)})${a.vaiheet?.length ? ` ← ${lyhyt(a.vaiheet.join("; "), 120)}` : ""}`);
  if (!(d.ajot || []).length) L.push("- Ei tietoa.");
  return L;
}

const fi = (iso) => new Date(iso).toLocaleString("fi-FI", { timeZone: "Europe/Helsinki", dateStyle: "short", timeStyle: "short" });

// nyt = rakennushetki (oletus: nykyhetki). --check antaa kiinteän ajan, jotta vertailu pysyy deterministisenä.
// Varapolku: jos botin omat commitit suodattuvat kaikki pois (matala historia CI:ssä), käytetään uusinta committia sellaisenaan.
function viimeisinAika() {
  try { return execFileSync("git", ["log", "-n", "1", "--format=%cI"], { cwd: ROOT, encoding: "utf8" }).trim() || null; } catch { return null; }
}
export function rakenna(nyt = new Date()) {
  const files = tiedostot();
  const cs = commitit();
  const aika0 = cs.length ? cs[0].aika : viimeisinAika();
  const tila = aika0 ? fi(aika0) : "ei saatavilla (git-historiaa ei löytynyt)";
  const rakennettu = fi(nyt.toISOString());
  const toc = ['<a href="#tuomioistuin">Tuomioistuin-raportti</a>', '<a href="#ajot">Viimeisimmät ajot</a>', '<a href="#commits">Commitit</a>', ...files.map((p) => `<a href="#${slug(p)}">${esc(p)}</a>`)].join("\n");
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
td.huono{color:#b00020;font-weight:600}td.sha{font-family:ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}.src{font-size:12px;color:#666;margin-bottom:4px}
</style>
</head>
<body>
<h1>Xauto-data tilannekuva</h1>
<div class="meta">Sivu rakennettu: ${esc(rakennettu)} (Suomen aikaa) · Viimeisin muutos mainissa: ${esc(tila)} · Selain päivittää sivun automaattisesti 30 sekunnin välein. Repo: <a href="https://github.com/${REPO}">github.com/${REPO}</a></div>
<div class="toc">
${toc}
</div>
${liveHtml()}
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

// SAHKOPOSTIT.md → TILANNE.md:n osio "Sähköpostiseuranta ja kumppanivastaukset" (CLAUDE.md kohta 7).
export function sahkopostiMd() {
  let t;
  try { t = fs.readFileSync(path.join(ROOT, "SAHKOPOSTIT.md"), "utf8"); } catch { return []; }
  t = t.replace(/^# [^\n]*\n+/, "").replace(/^## /gm, "### ").trim();
  return ["## Sähköpostiseuranta ja kumppanivastaukset", lyhyt(t, 4500), ""];
}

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
  L.push(...sahkopostiMd());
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
  L.push("", ...liveMd());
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
    for (const id of ["tuomioistuin", "ajot"]) if (!html.includes(`<section id="${id}">`)) puuttuu.push(id);
    // Deterministisyys: sama syöte = sama tuloste (ei riipu ajoajasta → ei päivityssilmukkaa)
    // Aikaleima (rakennushetki) rajataan vertailusta antamalla molemmille rakennuksille sama kiinteä aika.
    const KIINTEA = new Date("2026-01-01T00:00:00Z");
    if (rakenna(KIINTEA) !== rakenna(KIINTEA)) { console.error("tilannekuva: tuloste ei ole deterministinen"); process.exit(1); }
    if (!/Sivu rakennettu: [^<]+ \(Suomen aikaa\) · Viimeisin muutos mainissa: [^<]+ · Selain päivittää sivun automaattisesti 30 sekunnin välein\./.test(html)) { console.error("tilannekuva: aikaleimarivi puuttuu"); process.exit(1); }
    // XSS/salaisuudet: vedoksen teksti on escapattu, eikä tulosteessa ole avaimen näköistä
    if (/<script|\son[a-z]+\s*=\s*["']/i.test(html.replace(/<pre>[\s\S]*?<\/pre>/g, "")) || /(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_)/.test(html)) { console.error("tilannekuva: epäilyttävä sisältö"); process.exit(1); }
    const md = rakennaMd();
    if (md.length > MD_MAX || !/Viimeisin commit/.test(md) || !/## Sähköpostiseuranta ja kumppanivastaukset/.test(md) || /(api[_-]?key|secret|token|password)\s*[:=]/i.test(md)) { console.error("tilannekuva: TILANNE.md virheellinen"); process.exit(1); }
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
