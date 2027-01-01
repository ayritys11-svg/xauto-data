// Matalan mittarilukeman ristiintarkistus (Patrik 23.12.2026). Autot, joiden lukema on alle rajaKm (2 000 km):
//  1) toinen API-lähde: sama VIN tämän ajon muissa lähteissä (0 €) ja MarketCheckin VIN-historia (/v2/history/car/{vin})
//  2) julkinen verkko: VIN-haku Brave Search API:lla (BRAVE_API_KEY). DuckDuckGon HTML/lite-sivuja EI haeta: sen robots.txt kieltää ne.
//  3) tulos: paivitetty (suurempi ulkoinen lukema) / vahvistettu / uusi (uusi tai kallis auto) / vahvistamaton.
// Lukemaa ei koskaan arvata: uusi luku tulee vain ulkoisesta lähteestä, ja lähde + URL tallennetaan.
import { lueMailit } from "./teksti.mjs";

export const OLETUS = { kaytossa: true, rajaKm: 2000, uusiIkaV: 1, kalliinRajaUsd: 40000, tuorePv: 365,
  nollaIkaV: 3, nollaMailit: 1, ristiriitaKerroin: 1.5, ristiriitaMin: 10000,
  mcKutsujaKk: 60, mcKutsujaAjo: 3, webKutsujaKk: 900, webKutsujaAjo: 30, uusintaPv: 90 };
export const onVin = (v) => /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(v || ""));
export const alusta = (src) => src === "mc" ? "MarketCheck" : src === "ebay" ? "eBay" : src === "fb" ? "Facebook" : "auto.dev";
export const matala = (miles, cfg) => miles !== null && miles !== undefined && miles * 1.609344 < cfg.rajaKm;
const pvEro = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;

export function lisaaLukema(e, r) {
  if (!(r.m > 0)) return; // ulkoinen 0 ei todista mitään (täytearvo)
  const h = e.h || (e.h = []), i = h.findIndex((x) => x.l === r.l && x.m === r.m);
  if (i < 0) h.push(r); else h[i] = { ...h[i], ...r };
}

// Myyjän oman tekstin maililuku (kuvaus, sitten otsikko). Moottorin tai vaihteiston ajomäärä ("75,000 miles on the engine") ei ole auton lukema.
export function tekstiLukema(kuvaus, otsikko) {
  const siivoa = (t) => String(t || "").replace(/\d[\d,.]*\s*k?\s*(?:\w+\s+)?(?:miles?|mi)\b\s+(?:on|since)\s+(?:\w+\s+){0,3}?(?:engine|motor|transmission|rebuild)\b/gi, " ");
  return lueMailit(siivoa(kuvaus)) ?? lueMailit(siivoa(otsikko));
}
// Ilmoituksen kenttä on selvästi pienempi kuin myyjän oma teksti -> kumpaankaan ei luoteta
export const ristiriita = (miles, tekstiM, cfg) => miles !== null && miles !== undefined && tekstiM > 0 && tekstiM >= miles * cfg.ristiriitaKerroin && tekstiM - miles >= cfg.ristiriitaMin;

// Tulos autolle, jonka oma lukema (miles) on alle rajan tai ristiriidassa myyjän tekstin (tekstiM) kanssa. null = ei kuulu tarkistukseen.
export function kmRatkaisu({ miles, src, year, priceUsd, lukemat, tekstiM = null, today, cfg = OLETUS }) {
  const risti = ristiriita(miles, tekstiM, cfg);
  if (!cfg.kaytossa || (!matala(miles, cfg) && !risti)) return null;
  const oma = alusta(src), day = today.toISOString().slice(0, 10), h = (lukemat || []).filter((r) => r.m > 0);
  const tieto = (tila, r) => ({ t: tila, m: miles, ...(r ? { l: r.l, um: r.m, ...(r.u ? { url: r.u } : {}), pv: r.pv || day } : {}) });
  const max = h.reduce((a, r) => (!a || r.m > a.m ? r : a), null);
  if (max && max.m > miles) return tieto("p", max);
  if (risti) return { ...tieto("v"), tm: tekstiM };
  const uusi = +year >= today.getUTCFullYear() - cfg.uusiIkaV;
  // Vahvistus vain toiselta alustalta ja tuoreena: uutena kirjattu lukema ei todista vanhan auton nykyistä mittaria.
  const ok = h.find((r) => r.l !== oma && (uusi || (r.pv && pvEro(day, r.pv) <= cfg.tuorePv)));
  if (ok) return tieto("ok", ok);
  // 0–1 mailia vähintään nollaIkaV vuotta vanhassa autossa on täytearvo, oli hinta mikä tahansa (Patrik 25.12.2026)
  if (miles <= cfg.nollaMailit && today.getUTCFullYear() - +year >= cfg.nollaIkaV) return tieto("v");
  return tieto(uusi || +priceUsd >= cfg.kalliinRajaUsd ? "u" : "v");
}

// MarketCheckin VIN-historia -> suurin lukema ja tuorein matala lukema
export function mcLukemat(rivit, cfg = OLETUS) {
  const r = (Array.isArray(rivit) ? rivit : []).filter((x) => +x.miles > 0)
    .map((x) => ({ m: Math.round(+x.miles), l: "MarketCheck", u: x.vdp_url || "", pv: String(x.last_seen_at_date || x.status_date || "").slice(0, 10) }));
  if (!r.length) return [];
  const max = r.reduce((a, x) => (x.m > a.m ? x : a));
  const tuore = r.filter((x) => matala(x.m, cfg)).sort((a, b) => b.pv.localeCompare(a.pv))[0];
  return tuore && tuore !== max ? [max, tuore] : [max];
}

// Hakutulokset (Brave: web.results[]) -> lukemat. Hyväksytään vain, kun sama tulos mainitsee koko VIN:n ja yhden selvän maililuvun.
export function webLukemat(json, vin, src) {
  const V = String(vin).toUpperCase(), out = [];
  for (const x of (json && json.web && json.web.results) || []) {
    let host = ""; try { const u = new URL(x.url); if (!/^https?:$/.test(u.protocol)) continue; host = u.hostname.replace(/^www\./, ""); } catch (e) { continue; }
    const oma = src === "ebay" ? /(^|\.)ebay\./ : src === "fb" ? /(^|\.)facebook\./ : null;
    if (oma && oma.test(host)) continue; // oma ilmoitus ei ole riippumaton lähde
    const text = [x.title, x.description, ...(x.extra_snippets || [])].join(" . ").replace(/<[^<>]*>/g, "");
    if (!(text + " " + x.url).toUpperCase().includes(V)) continue;
    const muutVinit = (text.toUpperCase().match(/\b[A-HJ-NPR-Z0-9]{17}\b/g) || []).some((v) => v !== V && /\d/.test(v) && /[A-Z]/.test(v));
    if (muutVinit) continue; // listaussivu: luku voi kuulua toiselle autolle
    const m = lueMailit(text.replace(new RegExp(V, "gi"), " "));
    if (m !== null) out.push({ m, l: host, u: x.url });
  }
  return out;
}

// Verkkohaut ehdokkaille. tila = data/km_tarkistus.json, ehdokkaat = [{vin, src, year, priceUsd, miles}] (tärkein ensin).
export async function haeLukemat({ ehdokkaat, tila, today, cfg = OLETUS, mcKey = "", braveKey = "", mcSaa = () => false, fetchFn = fetch, odota = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const day = today.toISOString().slice(0, 10), kk = day.slice(0, 7), n = { mc: 0, web: 0, virhe: 0 };
  if (tila.kk !== kk) { tila.kk = kk; tila.mc = 0; tila.web = 0; }
  const vanha = (d) => !d || pvEro(day, d) >= cfg.uusintaPv;
  let mcSeis = !mcKey, webSeis = !braveKey;
  for (const c of ehdokkaat) {
    if (!onVin(c.vin)) continue;
    const e = tila.v[c.vin] || (tila.v[c.vin] = {});
    const loytyi = () => { const r = kmRatkaisu({ ...c, lukemat: e.h, today, cfg }); return r && (r.t === "p" || r.t === "ok"); };
    if (c.maa !== "CA" && !mcSeis && !loytyi() && vanha(e.mc) && n.mc < cfg.mcKutsujaAjo && mcSaa()) {
      n.mc++; tila.mc++;
      try {
        await odota(400);
        const res = await fetchFn("https://api.marketcheck.com/v2/history/car/" + encodeURIComponent(c.vin) + "?api_key=" + mcKey, { signal: AbortSignal.timeout(30000) });
        if (res.ok) { for (const r of mcLukemat(await res.json(), cfg)) lisaaLukema(e, r); e.mc = day; }
        else { n.virhe++; if ([401, 403, 429].includes(res.status)) mcSeis = true; console.error("Mittaritarkistus MarketCheck HTTP", res.status); }
      } catch (err) { n.virhe++; console.error("Mittaritarkistus MarketCheck:", String(err.message).split(mcKey).join("***")); }
    }
    if (!webSeis && !loytyi() && vanha(e.web) && n.web < cfg.webKutsujaAjo && tila.web < cfg.webKutsujaKk) {
      n.web++; tila.web++;
      try {
        await odota(1100);
        const res = await fetchFn("https://api.search.brave.com/res/v1/web/search?count=10&q=" + encodeURIComponent('"' + c.vin + '" miles odometer'), { headers: { "X-Subscription-Token": braveKey, Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
        if (res.ok) { for (const r of webLukemat(await res.json(), c.vin, c.src)) lisaaLukema(e, { ...r, pv: "" }); e.web = day; }
        else { n.virhe++; if ([401, 402, 403, 429].includes(res.status)) webSeis = true; console.error("Mittaritarkistus Brave HTTP", res.status); }
      } catch (err) { n.virhe++; console.error("Mittaritarkistus Brave:", err.message); }
    }
  }
  return n;
}
