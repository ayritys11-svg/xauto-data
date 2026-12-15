#!/usr/bin/env node
// Hintavahti (S-08, Patrik 15.12.2026): lähettää vahvistetuille tilaajille sähköpostin, kun sivulle tulee auto,
// jonka merkki ja malli täsmäävät ja hinta Suomessa (total.mid, kaikki kulut) on enintään tilaajan enimmäishinta.
// Tilaukset ovat Workerissa (report-worker/hintavahti.js, KV). Sama auto ilmoitetaan tilaajalle vain kerran (sent).
// Ei muuta hintoja, laskureita eikä dataa. Asetukset data/hintavahti-config.json (paalla, maxAutotViesti, maxViestitAjo).
// Käyttö: node scripts/hintavahti.mjs            (Actions: VAHTI_API, VAHTI_SECRET, RESEND_API_KEY, MAIL_FROM, SITE_URL)
//         node scripts/hintavahti.mjs --mock     (testi ilman verkkoa: tests/fixtures/hintavahti-mock.json, ei lähetä mitään)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";

export const nimi = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
// Malli täsmää, jos tilaajan malli on tyhjä (kaikki mallit) tai normalisoitu nimi on sama tai auton mallin alku (F-150 = F150 = "F-150 Lariat")
export function tasmaa(v, c) {
  if (!c || !c.total || !(c.total.mid > 0) || c.hintaTarkistus || c.mopo) return false;
  if (nimi(c.make) !== nimi(v.make)) return false;
  const m = nimi(v.model); if (m && !nimi(c.model).startsWith(m)) return false;
  return c.total.mid <= v.pmax;
}
export function osumat(v, cars, max = 5) {
  const sent = new Set(v.sent || []);
  return cars.filter((c) => !sent.has(c.id) && tasmaa(v, c)).sort((a, b) => a.total.mid - b.total.mid).slice(0, max);
}
const eur = (n) => Math.round(n).toLocaleString("fi-FI").replace(/ /g, " ") + " €";
const escH = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function viesti(v, list, site) {
  const rows = list.map((c) => `<tr><td style="padding:6px 0"><a href="${escH(site)}/autot/#${encodeURIComponent(c.id)}">${escH(c.title || c.year + " " + c.make + " " + c.model)}</a></td><td style="padding:6px 0 6px 12px;white-space:nowrap"><b>${eur(c.total.mid)}</b></td></tr>`).join("");
  return {
    subject: `Hintavahti: ${v.make} ${v.model} alle ${eur(v.pmax)}`.replace(/\s+/g, " "),
    html: `<p>Hei,</p><p>Sivulle on tullut ${list.length === 1 ? "auto" : list.length + " autoa"}, jotka vastaavat hintavahtiasi (<b>${escH(v.make + " " + v.model)}</b> alle ${eur(v.pmax)}, hinta Suomessa kaikkine kuluineen):</p>
<table>${rows}</table><p style="color:#555;font-size:13px">Hinnat ovat arvioita: autovero, tulli ja muutostyöt tarkentuvat. USA-ilmoitukset myydään nopeasti, joten auto voi olla jo myyty.</p>
<p style="color:#777;font-size:13px">Velo · <a href="${escH(v.peru)}">Peru tämä hintavahti</a> · <a href="${escH(site)}/tietosuojaseloste/">Tietosuojaseloste</a></p>`,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const mock = process.argv.includes("--mock");
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hintavahti-config.json"), "utf8"));
  const E = process.env, site = E.SITE_URL || C.sivusto || "";
  if (!mock && (!C.paalla || !E.VAHTI_API || !E.VAHTI_SECRET || !E.RESEND_API_KEY || !E.MAIL_FROM)) { console.log("Hintavahti: ei käytössä (paalla=false tai salaisuudet puuttuvat), ei tehdä mitään"); process.exit(0); }
  let subs, cars;
  if (mock) { const M = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/hintavahti-mock.json"), "utf8")); subs = M.vahdit; cars = M.cars; }
  else {
    cars = JSON.parse(fs.readFileSync(path.join(ROOT, "data/listings.json"), "utf8")).cars || [];
    const r = await fetch(E.VAHTI_API.replace(/\/$/, "") + "/vahti/lista", { headers: { authorization: "Bearer " + E.VAHTI_SECRET } });
    if (!r.ok) { console.log("Hintavahti: tilauslistaa ei saatu (" + r.status + ")"); process.exit(0); }
    subs = (await r.json()).vahdit || [];
  }
  let sent = 0, fail = 0;
  for (const v of subs) {
    if (sent >= (C.maxViestitAjo || 200)) break;
    const list = osumat(v, cars, C.maxAutotViesti || 5); if (!list.length) continue;
    const m = viesti(v, list, site);
    if (mock) { console.log(`[mock] ${v.id}: ${list.length} autoa, "${m.subject}"`); sent++; continue; }
    try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + E.RESEND_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ from: E.MAIL_FROM, to: [v.email], subject: m.subject, html: m.html, headers: { "List-Unsubscribe": "<" + v.peru + ">" } }) });
      if (!r.ok) throw new Error("mail " + r.status);
      await fetch(E.VAHTI_API.replace(/\/$/, "") + "/vahti/merkitse", { method: "POST", headers: { authorization: "Bearer " + E.VAHTI_SECRET, "content-type": "application/json" }, body: JSON.stringify({ id: v.id, sent: list.map((c) => c.id) }) });
      sent++; await new Promise((ok) => setTimeout(ok, 600)); // Resend ilmaistaso: 2 viestiä / s
    } catch (e) { fail++; console.log("Hintavahti: lähetys epäonnistui (" + e.message + ")"); }
  }
  console.log(`Hintavahti: ${subs.length} vahvistettua vahtia, ${sent} viestiä lähetetty, ${fail} epäonnistui`);
}
