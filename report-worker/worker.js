// Velo-historiaraportti: Stripe Checkout -> maksun varmistus -> raportti (API, välimuistissa VIN:n mukaan) -> oma raporttisivu.
// Ei vaadi kirjautumista. Maksullinen API-kutsu tehdään vasta maksun jälkeen, ja kerran haettu raportti tallennetaan.
// Reitit: /checkout?vin= | /done?session_id= | /r/<VIN>.<allekirjoitus> | /webhook | /demo | /vahti* (hintavahti, ks. hintavahti.js)
import { vahti } from "./hintavahti.js";
const H = (extra) => ({ "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...extra });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- apu ---------- */
function vinOk(v) {
  v = String(v || "").toUpperCase();
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return false;
  const T = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
  const W = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 17; i++) { const ch = v[i]; sum += (/\d/.test(ch) ? +ch : T[ch]) * W[i]; }
  const r = sum % 11, cd = r === 10 ? "X" : String(r);
  return v[8] === cd;
}
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const tokenOf = async (env, vin) => vin + "." + (await hmac(env.LINK_SECRET, "r:" + vin)).slice(0, 24);
async function stripe(env, path, body, method = "POST") {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method, headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: method === "GET" ? undefined : new URLSearchParams(body).toString(),
  });
  const j = await r.json(); if (!r.ok) throw new Error("stripe: " + (j.error && j.error.message)); return j;
}
/* Sallitaan vain VIN:t, jotka ovat omissa ilmoituksissa (estää satunnaisten VIN:ien ostot ja väärinkäytön) */
async function vinListed(env, vin) {
  let set = await env.REPORTS.get("listed-vins");
  if (!set) {
    const r = await fetch(env.DATA_BASE + "data/listings.json"); if (!r.ok) return true; // jos lista ei aukea, ei estetä
    const j = await r.json(); set = "," + (j.cars || []).map((c) => c.vin).join(",") + ",";
    await env.REPORTS.put("listed-vins", set, { expirationTtl: 21600 });
  }
  return set.includes("," + vin + ",");
}

/* ---------- raportin haku ---------- */
// Tarjoajan vastaus muunnetaan omaan muotoon. Kentät on nimetty yleisimpien API:en mukaan; tarkenna kun tarjoaja on valittu.
function normalize(raw, dec) {
  const g = (...ks) => { for (const k of ks) { const v = k.split(".").reduce((o, x) => (o == null ? o : o[x]), raw); if (v != null && v !== "") return v; } return null; };
  const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  return {
    vin: g("vin", "VIN"), fetched: new Date().toISOString().slice(0, 10), decode: dec || null,
    brands: arr(g("title_brands", "brands", "titleBrands", "brand_records")).map((b) => (typeof b === "string" ? { type: b } : b)),
    totalLoss: g("total_loss", "totalLoss", "salvage") ? true : false,
    accidents: arr(g("accidents", "accident_records", "damage")),
    theft: arr(g("theft", "theft_records")),
    odometer: arr(g("odometer", "odometer_readings", "mileage_history")),
    owners: g("owners", "owner_count", "ownerCount"),
    auctions: arr(g("auctions", "auction_records")),
    raw: undefined,
  };
}
async function decodeVin(vin) {
  try {
    const r = await fetch("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/" + vin + "?format=json");
    const x = (await r.json()).Results[0];
    return { Vuosi: x.ModelYear, Merkki: x.Make, Malli: x.Model, Korimalli: x.BodyClass, Moottori: [x.DisplacementL && x.DisplacementL + " l", x.EngineCylinders && x.EngineCylinders + " syl."].filter(Boolean).join(", "), Polttoaine: x.FuelTypePrimary, Vaihteisto: x.TransmissionStyle, Veto: x.DriveType, Valmistusmaa: x.PlantCountry };
  } catch (e) { return null; }
}
async function fetchProvider(env, vin) {
  if (env.PROVIDER === "mock" || !env.PROVIDER_URL) return { mock: true, title_brands: [], odometer: [{ date: "2023-05-01", miles: 31200 }, { date: "2025-02-11", miles: 52800 }], owners: 2, accidents: [] };
  const r = await fetch(env.PROVIDER_URL.replace("{VIN}", vin), { headers: { authorization: "Bearer " + env.PROVIDER_KEY, "x-api-key": env.PROVIDER_KEY, accept: "application/json" } });
  if (!r.ok) throw new Error("provider " + r.status);
  return r.json();
}
async function getReport(env, vin) {
  const key = "rep:" + vin, hit = await env.REPORTS.get(key, "json");
  if (hit) return { rep: hit, cached: true };
  const [raw, dec] = await Promise.all([fetchProvider(env, vin), decodeVin(vin)]);
  const rep = normalize(raw, dec);
  await env.REPORTS.put(key, JSON.stringify(rep)); // pysyvästi: seuraava ostaja ei maksa API-kutsusta
  return { rep, cached: false };
}

/* ---------- sivut ---------- */
const CSS = `:root{--bg:#F2F3F5;--s:#fff;--t:#14171C;--m:#5B636D;--g:#1B7F4B;--r:#B3261E;--a:#14171C}@media(prefers-color-scheme:dark){:root{--bg:#0E1116;--s:#171B22;--t:#EDEFF2;--m:#9AA3AD;--g:#4CC38A;--r:#FF8A80;--a:#fff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:16px/1.5 Inter,system-ui,sans-serif}.w{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font:600 26px/1.2 Jost,Inter,sans-serif;margin:8px 0 4px}h2{font:600 18px Jost,Inter,sans-serif;margin:0 0 10px}.c{background:var(--s);border-radius:16px;padding:18px;margin:14px 0}
.v{font-size:19px;font-weight:600}.ok{color:var(--g)}.bad{color:var(--r)}.m{color:var(--m);font-size:13.5px}table{width:100%;border-collapse:collapse}td,th{padding:8px 6px;border-bottom:1px solid rgba(128,128,128,.2);text-align:left;font-size:15px}
a.b{display:inline-block;background:var(--a);color:var(--bg);padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600}`;
const page = (title, body, status = 200) => new Response(`<!doctype html><html lang="fi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@600&family=Inter:wght@400;600&display=swap"><style>${CSS}</style><div class="w">${body}</div>`, { status, headers: H() });
function reportPage(env, rep, link, cached) {
  const bad = rep.totalLoss || rep.brands.length || rep.accidents.length || rep.theft.length;
  const verdict = bad ? `<div class="v bad">Raportissa on merkintöjä. Lue ne alta ennen ostopäätöstä.</div>` : `<div class="v ok">Ei kolari-, lunastus-, tulva- eikä varkausmerkintöjä.</div><div class="m">Tyhjä raportti on hyvä uutinen: USA:n tietokannoissa ei ole merkintöjä tästä autosta.</div>`;
  const list = (a, f) => (a.length ? `<table>${a.map((x) => `<tr>${f(x)}</tr>`).join("")}</table>` : `<div class="m">Ei merkintöjä.</div>`);
  const d = rep.decode;
  return page("Historiaraportti " + rep.vin,
    `<div class="m"><a href="${esc(env.SITE_URL)}/autot/" style="color:inherit">← Velo</a></div><h1>Historiaraportti</h1><div class="m">VIN ${esc(rep.vin)} · haettu ${esc(rep.fetched)}</div>
<div class="c">${verdict}</div>
${d ? `<div class="c"><h2>Auto</h2><table>${Object.entries(d).filter(([, v]) => v).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table></div>` : ""}
<div class="c"><h2>Lunastus-, tulva- ja romutusmerkinnät</h2>${list(rep.brands, (b) => `<td>${esc(b.type || b.brand || b.name)}</td><td>${esc(b.date || "")}</td><td>${esc(b.state || b.description || "")}</td>`)}</div>
<div class="c"><h2>Kolarit ja vahingot</h2>${list(rep.accidents, (a) => `<td>${esc(a.date || "")}</td><td>${esc(a.description || a.type || a.severity || JSON.stringify(a))}</td>`)}</div>
<div class="c"><h2>Mittarilukemat</h2>${list(rep.odometer, (o) => `<td>${esc(o.date || "")}</td><td>${esc(o.miles != null ? o.miles + " mi (" + Math.round(o.miles * 1.609) + " km)" : o.km != null ? o.km + " km" : o.reading || "")}</td>`)}</div>
<div class="c"><h2>Omistajat</h2><div>${rep.owners != null ? esc(rep.owners) + " omistajaa" : '<span class="m">Tietoa ei saatavilla.</span>'}</div></div>
<div class="c"><h2>Huutokauppatiedot</h2>${list(rep.auctions, (a) => `<td>${esc(a.date || "")}</td><td>${esc(a.house || a.name || "")}</td><td>${esc(a.description || "")}</td>`)}</div>
<div class="c m">Pysyvä linkki raporttiin (tallenna): <br><a href="${esc(link)}">${esc(link)}</a><br><br>Raportti perustuu USA:n viranomaisrekisteri NMVTIS:iin ja sen kumppaneihin, eikä se sisällä huoltohistoriaa. Tieto on haettu ${esc(rep.fetched)}${cached ? " ja tallennettu aiemmasta hausta" : ""}; myöhemmät tapahtumat eivät näy. Raportti ei ole takuu auton kunnosta. Kysy lisää: <a href="${esc(env.SITE_URL)}">Velo</a>.</div>`);
}

/* ---------- toimitus maksun jälkeen ---------- */
async function fulfil(env, session) {
  const vin = session.client_reference_id || (session.metadata && session.metadata.vin);
  if (session.payment_status !== "paid") throw new Error("not paid");
  const done = await env.REPORTS.get("sess:" + session.id);
  if (done) return done;
  try {
    await getReport(env, vin);
  } catch (e) {
    if (session.payment_intent) await stripe(env, "refunds", { payment_intent: session.payment_intent }).catch(() => {}); // automaattinen hyvitys
    await env.REPORTS.put("sess:" + session.id, "FAILED");
    return "FAILED";
  }
  const tok = await tokenOf(env, vin);
  await env.REPORTS.put("sess:" + session.id, tok);
  return tok;
}

// Wayke.se-haku (EU-verrokit, scripts/eu-market.mjs). Suojattu jaetulla salaisuudella (WAYKE_SECRET, otsake x-wayke-secret).
// Vain julkinen hakusivu /sok/<merkki>/<malli>/<vuosi>, robots.txt luetaan ja noudatetaan, tunnistautuva User-Agent
// (ei selaimeksi tekeytymistä), tulos välimuistiin KV:hen 24 h. Ei estojen kiertoa: jos Wayke palauttaa 403/429, se välitetään sellaisenaan.
const WAYKE_UA = "Mozilla/5.0 (compatible; xauto-data/1.0; +https://github.com/ayritys11-svg/xauto-data)";
const WAYKE_H = { "user-agent": WAYKE_UA, accept: "text/html,application/xhtml+xml,application/json", "accept-language": "sv-SE,sv;q=0.9,en;q=0.8" };
const jsonRes = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json", "cache-control": "no-store" } });
function waykeRobotsAllows(txt, pathname) { // yksinkertainen: User-agent * -ryhmän Allow/Disallow, pisin sääntö voittaa
  let ua = false, best = null;
  for (const raw of String(txt || "").split(/\r?\n/)) {
    const l = raw.replace(/#.*/, "").trim(); const m = l.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") ua = v === "*" || /xauto/i.test(v);
    else if (ua && (k === "allow" || k === "disallow") && v && pathname.startsWith(v) && (!best || v.length > best.len || (v.length === best.len && k === "allow"))) best = { len: v.length, allow: k === "allow" };
  }
  return !best || best.allow;
}
async function wayke(req, env, u) {
  if (!env.WAYKE_SECRET || req.headers.get("x-wayke-secret") !== env.WAYKE_SECRET) return new Response("forbidden", { status: 403 });
  const path = (u.searchParams.get("path") || "").toLowerCase();
  if (!/^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}\/(19|20)\d\d$/.test(path)) return jsonRes({ status: 400, text: "", via: "worker", err: "bad path" }, 400);
  const key = "wayke:" + path, hit = await env.REPORTS.get(key, "json");
  if (hit) return jsonRes({ ...hit, via: "worker (välimuisti)" });
  let robots = await env.REPORTS.get("wayke-robots");
  if (robots === null) { try { const r = await fetch("https://www.wayke.se/robots.txt", { headers: WAYKE_H }); robots = r.ok ? await r.text() : ""; await env.REPORTS.put("wayke-robots", robots, { expirationTtl: 86400 }); } catch (e) { robots = ""; } }
  const sp = "/sok/" + path;
  if (!waykeRobotsAllows(robots, sp)) return jsonRes({ status: 451, text: "", via: "worker", err: "robots.txt kieltää " + sp }, 200);
  const r = await fetch("https://www.wayke.se" + sp, { headers: WAYKE_H });
  const out = { status: r.status, text: r.ok ? (await r.text()).slice(0, 1500000) : "", server: r.headers.get("server") || "", via: "worker" };
  if (r.ok || r.status === 404) await env.REPORTS.put(key, JSON.stringify({ status: out.status, text: out.text }), { expirationTtl: 86400 });
  return jsonRes(out);
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    try {
      if (p === "/wayke") return await wayke(req, env, u);
      if (p.startsWith("/vahti")) { const r = await vahti(req, env, u, { hmac, page }); if (r) return r; }
      if (p === "/demo") { const dec = await decodeVin("WP0AB2A71JL142398"); return reportPage(env, normalize(await fetchProvider({ PROVIDER: "mock" }, "x"), dec), u.origin + "/demo", false); }

      if (p === "/checkout") {
        const vin = (u.searchParams.get("vin") || "").toUpperCase();
        if (!vinOk(vin) || !(await vinListed(env, vin))) return page("Virhe", `<h1>VIN-numeroa ei löytynyt</h1><p><a href="${esc(env.SITE_URL)}/autot/">Takaisin autoihin</a></p>`, 400);
        const owned = await env.REPORTS.get("rep:" + vin);
        const price = Math.round(parseFloat(env.PRICE_EUR || "4.9") * 100);
        const s = await stripe(env, "checkout/sessions", {
          mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "eur", "line_items[0][price_data][unit_amount]": String(price),
          "line_items[0][price_data][product_data][name]": "Historiaraportti " + vin, "line_items[0][price_data][product_data][description]": "USA-auton kolari-, lunastus-, tulva-, varkaus- ja mittarihistoria. Hinta sisältää ALV:n.",
          client_reference_id: vin, "metadata[vin]": vin,
          "custom_text[submit][message]": "Maksamalla pyydät raportin toimitusta heti ja menetät 14 päivän peruutusoikeuden. Jos raporttia ei saada tuotettua, maksu palautetaan automaattisesti.",
          success_url: u.origin + "/done?session_id={CHECKOUT_SESSION_ID}", cancel_url: env.SITE_URL + "/autot/",
          locale: "fi", "payment_intent_data[description]": "Velo historiaraportti " + vin,
        });
        return Response.redirect(s.url, 303);
      }

      if (p === "/done") {
        const sid = u.searchParams.get("session_id") || "";
        if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return page("Virhe", "<h1>Virheellinen linkki</h1>", 400);
        const s = await stripe(env, "checkout/sessions/" + sid, null, "GET");
        const tok = await fulfil(env, s);
        if (tok === "FAILED") return page("Raporttia ei saatu", `<h1>Raporttia ei saatu tuotettua</h1><p>Maksu on palautettu automaattisesti (näkyy tilillä muutamassa päivässä). Pahoittelut. Yritä myöhemmin uudelleen tai ota yhteyttä.</p><p><a class="b" href="${esc(env.SITE_URL)}/autot/">Takaisin autoihin</a></p>`, 502);
        return Response.redirect(u.origin + "/r/" + tok, 303);
      }

      if (p.startsWith("/r/")) {
        const tok = decodeURIComponent(p.slice(3)), vin = tok.split(".")[0];
        if (!vinOk(vin) || tok !== (await tokenOf(env, vin))) return page("Virhe", "<h1>Linkki ei kelpaa</h1>", 404);
        const rep = await env.REPORTS.get("rep:" + vin, "json");
        if (!rep) return page("Ei löytynyt", "<h1>Raporttia ei löytynyt</h1>", 404);
        return reportPage(env, rep, u.origin + p, true);
      }

      if (p === "/webhook" && req.method === "POST") { // varmistaa toimituksen, vaikka asiakas sulkisi selaimen ennen paluuta
        const body = await req.text(), sig = req.headers.get("stripe-signature") || "";
        const t = (sig.match(/t=(\d+)/) || [])[1], v1 = (sig.match(/v1=([0-9a-f]+)/) || [])[1];
        if (!t || !v1 || v1 !== (await hmac(env.STRIPE_WEBHOOK_SECRET, t + "." + body)) || Math.abs(Date.now() / 1000 - +t) > 600) return new Response("bad sig", { status: 400 });
        const ev = JSON.parse(body);
        if (ev.type === "checkout.session.completed") await fulfil(env, ev.data.object);
        return new Response("ok");
      }
      return Response.redirect(env.SITE_URL + "/autot/", 302);
    } catch (e) {
      return page("Virhe", "<h1>Jokin meni pieleen</h1><p>Yritä hetken päästä uudelleen. Jos maksu veloitettiin, raportti avautuu viimeistään muutamassa minuutissa tai maksu palautetaan.</p>", 500);
    }
  },
};
