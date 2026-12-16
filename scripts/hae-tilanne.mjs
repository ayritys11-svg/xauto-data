// Hakee tilannekuvaan (16.12.2026, Patrik): Issue #44:n (24/7 Tuomioistuin & Tilanneraportti) rungon ja viimeisimpien
// Actions-ajojen tilat. Kirjoittaa data/tilanne-live.json:n, jonka scripts/build-tilannekuva.mjs upottaa tilannekuva.html:ään ja TILANNE.md:hen.
// Vain LUKEE GitHub APIa (GITHUB_TOKEN: contents/issues/actions read), 0 €. Virhe ei kaada ajoa: vanha tiedosto säilyy.
// Ajo: GITHUB_TOKEN=... GITHUB_REPOSITORY=omistaja/repo node scripts/hae-tilanne.mjs   (--selftest = puhtaiden funktioiden testi)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = path.join(ROOT, "data", "tilanne-live.json");
export const ISSUE = 44;
export const AJOJA = 15;        // viimeisimmät ajot
export const VIRHEITA = 4;      // epäonnistuneiden ajojen vaiheet haetaan enintään näin monelta
export const RUNKO_MAX = 60000; // issuen rungon raja (merkkiä)

// Salaisuuksien siivous (varmuuden vuoksi: repo on julkinen, mutta mitään avaimen näköistä ei upoteta)
export function siivoa(t) {
  return String(t ?? "")
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g, "[poistettu]")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[poistettu]");
}

export function kesto(a, b) {
  const s = Math.round((Date.parse(b) - Date.parse(a)) / 1000);
  if (!Number.isFinite(s) || s < 0) return null;
  return s;
}

export function tiivista(r) {
  return {
    id: r.id, nimi: r.name, tapahtuma: r.event, haara: r.head_branch, tila: r.status, tulos: r.conclusion,
    alkoi: r.run_started_at || r.created_at, paivitetty: r.updated_at, kestoS: kesto(r.run_started_at || r.created_at, r.updated_at),
    url: r.html_url, viesti: (r.display_title || r.head_commit?.message || "").split("\n")[0].slice(0, 120), vaiheet: [],
  };
}

async function api(polku, token, repo) {
  if (process.env.HAE_GH_CLI) { // vain paikalliseen testiin (gh api), Actionsissa käytetään GITHUB_TOKENia
    const { execFileSync } = await import("node:child_process");
    return JSON.parse(execFileSync("gh", ["api", `repos/${repo}/${polku}`], { encoding: "utf8", maxBuffer: 20e6 }));
  }
  const res = await fetch(`https://api.github.com/repos/${repo}/${polku}`, {
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "xauto-data-tilannekuva", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`${polku}: HTTP ${res.status}`);
  return res.json();
}

export async function hae(token, repo) {
  const out = { haettu: new Date().toISOString(), repo, issue: null, ajot: [], virheet: [] };
  try {
    const i = await api(`issues/${ISSUE}`, token, repo);
    out.issue = { numero: i.number, otsikko: siivoa(i.title), tila: i.state, paivitetty: i.updated_at, url: i.html_url, kommentteja: i.comments, runko: siivoa(i.body).slice(0, RUNKO_MAX) };
  } catch (e) { out.virheet.push(`Issue #${ISSUE}: ${e.message}`); }
  try {
    const r = await api(`actions/runs?per_page=${AJOJA}`, token, repo);
    out.ajot = (r.workflow_runs || []).map(tiivista);
    let n = 0;
    for (const a of out.ajot) {
      if (n >= VIRHEITA) break;
      if (!["failure", "timed_out", "cancelled"].includes(a.tulos)) continue;
      n++;
      try {
        const j = await api(`actions/runs/${a.id}/jobs?per_page=30`, token, repo);
        for (const job of j.jobs || []) for (const s of job.steps || []) {
          if (["failure", "timed_out"].includes(s.conclusion)) a.vaiheet.push(`${job.name}: ${s.name}`.slice(0, 160));
        }
      } catch (e) { out.virheet.push(`Ajon ${a.id} vaiheet: ${e.message}`); }
    }
  } catch (e) { out.virheet.push(`Actions-ajot: ${e.message}`); }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--selftest")) {
    const assert = (c, m) => { if (!c) { console.error("FAIL: " + m); process.exit(1); } };
    assert(!/ghp_/.test(siivoa("avain ghp_" + "a".repeat(30))), "token siivotaan");
    assert(siivoa("tavallinen teksti #44") === "tavallinen teksti #44", "tavallinen teksti säilyy");
    assert(kesto("2026-12-16T08:00:00Z", "2026-12-16T08:01:53Z") === 113, "kesto");
    assert(tiivista({ id: 1, name: "X", conclusion: "failure", created_at: "2026-12-16T08:00:00Z", updated_at: "2026-12-16T08:01:00Z", display_title: "a\nb" }).viesti === "a", "viesti");
    console.log("OK: hae-tilanne selftest");
  } else {
    const repo = process.env.GITHUB_REPOSITORY || "ayritys11-svg/xauto-data";
    const d = await hae(process.env.GITHUB_TOKEN || "", repo);
    if (!d.issue && !d.ajot.length) { console.error("Ei saatu mitään (" + d.virheet.join("; ") + "), vanha tiedosto säilyy."); process.exit(0); }
    // Osittainen epäonnistuminen: säilytä edellisen onnistuneen haun osa
    try {
      const vanha = JSON.parse(fs.readFileSync(OUT, "utf8"));
      if (!d.issue && vanha.issue) d.issue = vanha.issue;
      if (!d.ajot.length && vanha.ajot?.length) d.ajot = vanha.ajot;
    } catch { /* ei vanhaa */ }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(d, null, 1) + "\n");
    console.log(`Kirjoitettu data/tilanne-live.json (issue ${d.issue ? "OK" : "puuttuu"}, ${d.ajot.length} ajoa, virheitä ${d.virheet.length}).`);
  }
}
