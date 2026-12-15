// Hintavahti (S-08, Patrik 15.12.2026): "ilmoita kun F-150 alle 40 000 €".
// Kävijä tilaa vahdin Autot-sivulta (merkki, malli, enimmäishinta Suomessa, sähköposti, suostumus).
// Tuplavarmistus (GDPR): tilaus on voimassa vasta, kun kävijä avaa vahvistuslinkin sähköpostista. Jokaisessa viestissä peruutuslinkki.
// Worker vain tallentaa (KV REPORTS, avain vahti:<id>) ja lähettää vahvistusviestin. Osumat lasketaan ja ilmoitukset lähetetään
// GitHub Actionsissa (scripts/hintavahti.mjs, .github/workflows/hintavahti.yml), koska ilmaisen Workerin suoritinaika ei riitä
// koko autolistan läpikäyntiin.
// Reitit: POST /vahti | GET /vahti/ok?id=&t= | GET /vahti/peru?id=&t= | GET /vahti/lista (Bearer VAHTI_SECRET) | POST /vahti/merkitse (Bearer)
// Sähköposti: Resend (RESEND_API_KEY + MAIL_FROM, vaatii oman domainin). Ilman avainta tilaus palauttaa 503 eikä tallenna mitään.

const MAX_PER_EMAIL = 5, MAX_PER_IP_H = 10, PENDING_TTL = 7 * 86400, ACTIVE_TTL = 365 * 86400;
const escH = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (o, status, cors) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...cors } });

export function vahtiCheck(b) {
  const email = String(b.email || "").trim().toLowerCase(), make = String(b.make || "").trim(), model = String(b.model || "").trim(), pmax = Math.round(+b.pmax || 0);
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(email)) return { err: "Tarkista sähköpostiosoite." };
  if (!make || make.length > 40 || model.length > 60 || /[<>]/.test(make + model)) return { err: "Valitse merkki." };
  if (!(pmax >= 1000 && pmax <= 2000000)) return { err: "Anna enimmäishinta euroina." };
  if (b.consent !== true) return { err: "Hyväksy, että saat sähköpostia hintavahdista." };
  return { v: { email, make, model, pmax } };
}

export async function mail(env, to, subject, html) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, html }),
  });
  if (!r.ok) throw new Error("mail " + r.status);
}

const rid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function vahti(req, env, u, { hmac, page }) {
  const p = u.pathname, site = env.SITE_URL || "";
  const cors = { "access-control-allow-origin": site, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" };
  const tok = async (id) => (await hmac(env.LINK_SECRET, "v:" + id)).slice(0, 24);
  const auth = () => env.VAHTI_SECRET && req.headers.get("authorization") === "Bearer " + env.VAHTI_SECRET;

  if (p === "/vahti" && req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (p === "/vahti" && req.method === "POST") {
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({ ok: false, err: "Hintavahti ei ole vielä käytössä." }, 503, cors);
    let b; try { b = await req.json(); } catch (e) { return json({ ok: false, err: "Virheellinen pyyntö." }, 400, cors); }
    if (b.hp) return json({ ok: true }, 200, cors); // roskapostiansa (piilokenttä)
    const c = vahtiCheck(b); if (c.err) return json({ ok: false, err: c.err }, 400, cors);
    const ip = req.headers.get("cf-connecting-ip") || "x", hk = "vahti-ip:" + ip + ":" + new Date().toISOString().slice(0, 13);
    const n = +(await env.REPORTS.get(hk)) || 0; if (n >= MAX_PER_IP_H) return json({ ok: false, err: "Liian monta tilausta. Yritä myöhemmin." }, 429, cors);
    await env.REPORTS.put(hk, String(n + 1), { expirationTtl: 3600 });
    const ek = "vahti-email:" + (await hmac(env.LINK_SECRET, "e:" + c.v.email)).slice(0, 32);
    const ids = (await env.REPORTS.get(ek, "json")) || [];
    if (ids.length >= MAX_PER_EMAIL) return json({ ok: false, err: "Sinulla on jo " + MAX_PER_EMAIL + " hintavahtia. Peru jokin ensin." }, 400, cors);
    const id = rid(), t = await tok(id);
    await env.REPORTS.put("vahti:" + id, JSON.stringify({ ...c.v, ok: false, at: new Date().toISOString(), sent: [], ek }), { expirationTtl: PENDING_TTL });
    await env.REPORTS.put(ek, JSON.stringify(ids.concat(id)), { expirationTtl: ACTIVE_TTL });
    const what = escH(c.v.make + (c.v.model ? " " + c.v.model : "")) + " alle " + c.v.pmax.toLocaleString("fi-FI") + " €";
    await mail(env, c.v.email, "Vahvista hintavahti: " + c.v.make + " " + c.v.model,
      `<p>Hei,</p><p>Tilasit Velon hintavahdin: <b>${what}</b> (hinta Suomessa kaikkine kuluineen).</p>
<p><a href="${u.origin}/vahti/ok?id=${id}&t=${t}">Vahvista hintavahti</a></p>
<p>Jos et tilannut tätä, voit jättää viestin huomiotta: tietosi poistuvat automaattisesti 7 päivän kuluttua.</p>
<p style="color:#777;font-size:13px">Velo · <a href="${escH(site)}/tietosuojaseloste/">Tietosuojaseloste</a></p>`);
    return json({ ok: true }, 200, cors);
  }

  if ((p === "/vahti/ok" || p === "/vahti/peru") && req.method === "GET") {
    const id = u.searchParams.get("id") || "", t = u.searchParams.get("t") || "";
    if (!/^[0-9a-f]{24}$/.test(id) || t !== (await tok(id))) return page("Virhe", "<h1>Linkki ei kelpaa</h1>", 404);
    const v = await env.REPORTS.get("vahti:" + id, "json");
    if (p === "/vahti/peru") {
      if (v) {
        await env.REPORTS.delete("vahti:" + id);
        const ids = ((await env.REPORTS.get(v.ek, "json")) || []).filter((x) => x !== id);
        if (ids.length) await env.REPORTS.put(v.ek, JSON.stringify(ids), { expirationTtl: ACTIVE_TTL }); else await env.REPORTS.delete(v.ek);
      }
      return page("Hintavahti peruttu", `<h1>Hintavahti peruttu</h1><p>Et saa enää viestejä tästä vahdista, ja tiedot on poistettu.</p><p><a class="b" href="${escH(site)}/autot/">Autot</a></p>`);
    }
    if (!v) return page("Vanhentunut", `<h1>Linkki on vanhentunut</h1><p>Tilaa hintavahti uudelleen Autot-sivulta.</p><p><a class="b" href="${escH(site)}/autot/">Autot</a></p>`, 410);
    v.ok = true; v.okAt = new Date().toISOString();
    await env.REPORTS.put("vahti:" + id, JSON.stringify(v), { expirationTtl: ACTIVE_TTL });
    return page("Hintavahti vahvistettu", `<h1>Hintavahti on päällä</h1><p>Lähetämme sähköpostia, kun sivulle tulee ${escH(v.make + " " + v.model)} alle ${v.pmax.toLocaleString("fi-FI")} € (hinta Suomessa). Vahti on voimassa vuoden, ja jokaisessa viestissä on peruutuslinkki.</p><p><a class="b" href="${escH(site)}/autot/">Autot</a></p>`);
  }

  if (p === "/vahti/lista" && req.method === "GET") {
    if (!auth()) return json({ err: "auth" }, 401, {});
    const out = []; let cursor;
    do {
      const l = await env.REPORTS.list({ prefix: "vahti:", cursor }); cursor = l.list_complete ? null : l.cursor;
      for (const k of l.keys) {
        const v = await env.REPORTS.get(k.name, "json"); if (!v || !v.ok) continue;
        const id = k.name.slice(6);
        out.push({ id, email: v.email, make: v.make, model: v.model, pmax: v.pmax, sent: v.sent || [], peru: `${u.origin}/vahti/peru?id=${id}&t=${await tok(id)}` });
      }
    } while (cursor);
    return json({ vahdit: out }, 200, {});
  }
  if (p === "/vahti/merkitse" && req.method === "POST") {
    if (!auth()) return json({ err: "auth" }, 401, {});
    const b = await req.json(); if (!/^[0-9a-f]{24}$/.test(b.id || "")) return json({ err: "id" }, 400, {});
    const v = await env.REPORTS.get("vahti:" + b.id, "json"); if (!v) return json({ ok: false }, 404, {});
    v.sent = [...new Set((v.sent || []).concat(b.sent || []))].slice(-500); v.lastAt = new Date().toISOString();
    await env.REPORTS.put("vahti:" + b.id, JSON.stringify(v), { expirationTtl: ACTIVE_TTL });
    return json({ ok: true }, 200, {});
  }
  return null;
}
