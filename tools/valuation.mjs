// Velo: 3-portainen verotusarvo- ja autoverolaskenta USA-autoille.
//   Taso 1  Verohallinnon toteutuneet päätökset (calc.js-moottori, sama kuin sivulla)      -> HIGH / MEDIUM
//   Taso 2  Suomen markkinadata (Nettiauto), ikä- ja km-korjaus, Veron pyyntihintavähennys -> MEDIUM
//   Taso 3  USA-hinta x kerroin, kerroin opittu luotettavista Taso 1 -arvioista            -> ESTIMATED
// Lisäksi ajoneuvoluokka (BEV, N2, N1 alennettu, N1, M1), autovero-%, tulli ja kokonaishinta Suomessa.
// Säännöt tarkistettu 4.12.2026: vero.fi (autoveroprosentit, verotaulukko 2A, tilastollinen malli),
// EU-asetus 2026/1455 (USA-alkuperä 0 % tulli 1.7.2026 alkaen), CN 8704 31 (pickup >2800 cm3 22 %, muuten 10 %).

import { FEATURES, trimTokens } from "./features.mjs";

// ---------- Nimien normalisointi ----------
export const norm = (s) => String(s ?? "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/g, "");

export function makeNormalizer(alias = { makes: {}, models: {} }) {
  const mk = (m) => { const k = norm(m); return alias.makes[k] || k; };
  const md = (make, model) => { const M = mk(make), k = norm(model); return alias.models[M + "|" + k] || k; };
  return { make: mk, model: md, key: (make, model) => mk(make) + "|" + md(make, model) };
}

// Käyttövoima: B bensiini, D diesel, HYB hybridi (myös lataushybridi: Nettiauto ei erottele niitä luotettavasti, teho erottaa), EV sähkö
export function fuelClass(s) {
  const f = String(s || "").toLowerCase();
  if (/hybrid|hybridi|plug|phev|lataus|4xe|recharge|prime|bensiini ja sähkö/.test(f)) return "HYB";
  if (/electric|sähkö|sahko|\bev\b|bev/.test(f)) return "EV";
  if (/diesel/.test(f)) return "D";
  return "B";
}
// Veto: 4WD (neliveto, AWD) tai 2WD
export function driveClass(s) {
  const d = String(s || "").toLowerCase();
  if (!d) return null;
  return /four|4wd|awd|4x4|neli/.test(d) ? "4WD" : "2WD";
}

// ---------- Ajoneuvoluokka ----------
// v: { fuel, gvwrKg (rekisteriotteelta) tai gvwrRange [ala, ylä] (NHTSA-luokka), body, seatRows, reg }
// Henkilöauto (M1) pysyy henkilöautona massasta riippumatta; N1/N2 koskee vain tavara-autoja (pickup, pakettiauto).
export function vehicleClass(v) {
  const fc = fuelClass(v.fuel), reg = v.reg || "2099-01-01";
  if (fc === "EV" && reg >= "2021-10-01") return { cls: "BEV", label: "Täyssähköauto", note: "Autovero 0 % (käyttöönotto 1.10.2021 tai myöhemmin)." };
  const pickup = /pickup|pick-up|avolava|truck/i.test(v.body || ""), goods = pickup || /paketti|^van$|cargo/i.test(v.body || "");
  if (!goods) return { cls: "M1", label: "Henkilöauto", note: "Vero CO2-päästön mukaan (verotaulukko 1A, 2,7 % – 48,9 %)." };
  const lo = v.gvwrKg || (v.gvwrRange && v.gvwrRange[0]) || 0, hi = v.gvwrKg || (v.gvwrRange && v.gvwrRange[1]) || 0;
  if (lo > 3500) return { cls: "N2", label: "Kuorma-auto (N2)", note: "Kokonaismassa yli 3 500 kg: kuorma-autosta ei makseta autoveroa. Tulli pickupille 22 % (yli 2,8 l) tai 10 %.", pickup };
  const edge = hi > 3500 ? " Kokonaismassa on NHTSA-luokan mukaan 3 500 kg:n rajalla: jos rekisteriotteen massa on yli 3 500 kg, auto on kuorma-auto eikä autoveroa makseta." : "";
  // Alennettu vero: kuljettajan lisäksi enintään 2 istuinta vieressä (1 istuinrivi), kantavuus- ja tavaratilavaatimukset (Traficom/Vero).
  if (v.seatRows === 1) return { cls: "N1R", label: "Pakettiauto, alennettu vero", note: "Yksi istuinrivi: veroprosentista vähennetään kokonaismassan mukainen osuus (verotaulukko 2A). Tavaratilan ehdot tarkistetaan katsastuksessa." + edge, pickup, edge: !!edge };
  return { cls: "N1", label: "Pakettiauto, täysi vero", note: "Kaksi istuinriviä (esim. Crew Cab): vero lasketaan CO2-taulukosta ilman massavähennystä." + edge, pickup, edge: !!edge };
}

// Verotaulukko 2A (laki 777/2020): vähennettävä prosenttiyksikkö kokonaismassan mukaan, 50 kg portain 2 501 – 3 500 kg
const T2A = [14.3, 16.0, 17.3, 18.3, 19.2, 19.9, 20.6, 21.2, 21.7, 22.3, 22.8, 23.2, 23.6, 24.1, 24.4, 24.8, 25.2, 25.5, 25.9, 26.2];
export function massDeduction(gvwrKg) {
  if (!(gvwrKg > 2500)) return 0;
  return T2A[Math.min(T2A.length - 1, Math.floor((Math.min(gvwrKg, 3500) - 2501) / 50))];
}
export function taxPercent(cls, baseP, gvwrKg) {
  if (cls === "BEV" || cls === "N2") return 0;
  if (cls === "N1R") return Math.max(0, +(baseP - massDeduction(gvwrKg)).toFixed(1));
  return baseP;
}

// Tulli: USA:ssa koottu (VIN alkaa 1, 4 tai 5) 0 % (EU 2026/1455, vaatii alkuperäselvityksen). Muuten henkilöauto 10 %,
// pickup / pakettiauto (CN 8704) yli 2 800 cm3 22 %, muuten 10 %.
export function dutyRate(cls, vin, cc) {
  if (/^[145]/.test(String(vin || ""))) return { rate: 0, why: "USA:ssa valmistettu: 0 % (EU 2026/1455, alkuperäselvitys tarvitaan)" };
  if (cls === "N1" || cls === "N1R" || cls === "N2") return cc > 2800 ? { rate: 0.22, why: "tavara-auto yli 2,8 l: 22 %" } : { rate: 0.1, why: "tavara-auto enintään 2,8 l: 10 %" };
  return { rate: 0.1, why: "henkilöauto: 10 %" };
}

// ---------- Apufunktiot ----------
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
function wMedian(vals, ws) {
  const o = vals.map((v, i) => [v, ws[i]]).sort((a, b) => a[0] - b[0]), tot = ws.reduce((a, b) => a + b, 0);
  let c = 0; for (const [v, w] of o) { c += w; if (c >= tot / 2) return v; } return o.length ? o[o.length - 1][0] : null;
}
// Harjanneregressio: y ~ X, kertoimet kutistetaan kohti prioria (lam = vahvuus)
function ridge(X, Y, prior, lam) {
  const k = prior.length, A = Array.from({ length: k }, () => Array(k).fill(0)), B = Array(k).fill(0);
  X.forEach((x, i) => { for (let a = 0; a < k; a++) { B[a] += x[a] * Y[i]; for (let b = 0; b < k; b++) A[a][b] += x[a] * x[b]; } });
  for (let a = 0; a < k; a++) { A[a][a] += lam[a]; B[a] += lam[a] * prior[a]; }
  const M = A.map((r, i) => [...r, B[i]]);
  for (let i = 0; i < k; i++) {
    let p = i; for (let q = i + 1; q < k; q++) if (Math.abs(M[q][i]) > Math.abs(M[p][i])) p = q;
    [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-9) return null;
    for (let q = 0; q < k; q++) if (q !== i) { const f = M[q][i] / M[i][i]; for (let j = i; j <= k; j++) M[q][j] -= f * M[i][j]; }
  }
  return M.map((r, i) => r[k] / r[i]);
}
// log(hinta) ~ ikä + km + varusteet. Varusteiden vaikutus kutistetaan kohti nollaa (vähän dataa -> ei korjausta).
const FK = FEATURES.map((F) => F.k);
function fitSlopes(rows, prior = { age: -0.09, km: -0.0025 }) {
  const out = { age: prior.age, km: prior.km, feat: {} };
  if (rows.length < 10) return out;
  const X = rows.map((r) => [1, r.age, r.kmK, ...FK.map((k) => (r.f[k] ? 1 : 0))]), Y = rows.map((r) => Math.log(r.price));
  const w = ridge(X, Y, [0, prior.age, prior.km, ...FK.map(() => 0)], [0, 15, 15, ...FK.map(() => 8)]);
  if (!w) return out;
  // Järkevyysrajat: arvo ei saa nousta iän tai kilometrien myötä; yksittäinen varuste enintään ±8 %
  out.age = Math.max(-0.3, Math.min(-0.02, w[1])); out.km = Math.max(-0.008, Math.min(-0.0005, w[2]));
  if (rows.length >= 30) FK.forEach((k, i) => { const n = rows.filter((r) => r.f[k]).length; if (n >= 5 && n <= rows.length - 3) out.feat[k] = Math.max(-0.08, Math.min(0.08, w[3 + i])); });
  return out;
}
const flags = (txt) => { const f = {}; for (const F of FEATURES) if (F.re.test(txt)) f[F.k] = 1; return f; };

// Veron pyyntihintavähennys: vero.fi "Verohallinnon tilastollinen malli": vähennys kasvaa iän mukaan, vähintään 3 %, enintään 15 %.
export const askDiscount = (age) => Math.min(0.15, Math.max(0.03, 0.03 + 0.012 * age));

// ---------- Taso 2: Nettiauto ----------
// fi: Nettiauto-rivit ({make, model, year, km, price, fuel, drive, kw}), N: makeNormalizer
export function buildMarket(fi, N, now = new Date()) {
  const by = new Map(), yNow = now.getUTCFullYear() + now.getUTCMonth() / 12;
  for (const r of fi) {
    if (!(r.price > 1000) || !(r.year > 1990)) continue;
    const k = N.key(r.make, r.model);
    // Ulkomaiset / verottamattomat (abroad, taxFree, 15.12.2026): raakahinta talteen (raw), tier2 muuntaa sen opts.adjust-funktiolla
    const row = { id: r.id, price: r.price, ...(r.abroad || r.taxFree || /suomen ulkopuolella/i.test(String(r.region || "")) ? { ulk: 1, raw: r } : {}), year: r.year, age: Math.max(0, yNow - (r.year + 0.5)), km: r.km || 0, kmK: (r.km || 0) / 1000, fc: fuelClass(r.fuel), dc: driveClass(r.drive), kw: r.kw || 0, url: r.url, f: flags([r.variant, r.drive, r.fuel].join(" ")), tt: trimTokens(r.variant) };
    if (!by.has(k)) by.set(k, []); by.get(k).push(row);
  }
  const slopes = new Map();
  for (const [k, rows] of by) for (const fc of new Set(rows.map((r) => r.fc))) slopes.set(k + "|" + fc, fitSlopes(rows.filter((r) => r.fc === fc && !r.ulk)));
  return { by, slopes, yNow };
}

// t: { make, model, year, km, fuel, drive, kw }, opts.exclude = Nettiauto-id joka jätetään pois (takaisintesti)
// opts.adjust(raw) → Suomen verollinen hinta ulkomaiselle / verottamattomalle ilmoitukselle (scripts/nettiauto-match.mjs naHinta) tai null.
// Ilman adjust-funktiota ulkomaiset ja verottamattomat jätetään pois (niiden hinnasta puuttuu Suomen autovero).
export function tier2(t, mkt, N, opts = {}) {
  const k = N.key(t.make, t.model);
  let rows = mkt.by.get(k);
  if (!rows) return null;
  rows = rows.map((r) => { if (!r.ulk) return r; const a = opts.adjust ? opts.adjust(r.raw) : null; return a > 0 ? { ...r, price: a } : null; }).filter(Boolean);
  const fc = fuelClass(t.fuel), dc = driveClass(t.drive), age = Math.max(0, mkt.yNow - (t.year + 0.5)), kmK = (t.km || 0) / 1000;
  const sl = mkt.slopes.get(k + "|" + fc) || { age: -0.09, km: -0.0025 };
  const pass = (r, dy, dkm) => r.id !== opts.exclude && r.fc === fc && (!dc || !r.dc || r.dc === dc) && Math.abs(r.year - t.year) <= dy && Math.abs(r.km - (t.km || 0)) <= dkm &&
    (!t.kw || !r.kw || Math.abs(r.kw - t.kw) <= Math.max(15, t.kw * 0.15));
  // opts.sameYear (Patrik 9.12.2026, yleiset mallit): ensin sama vuosimalli, sitten ±1 v, vasta sitten vanha ±2 v / ±3 v -haku
  let comps = [], widened = false;
  if (opts.sameYear) { comps = rows.filter((r) => pass(r, 0, 35000)); if (comps.length < 3) comps = rows.filter((r) => pass(r, 1, 35000)); }
  if (comps.length < 3) comps = rows.filter((r) => pass(r, 2, 35000));
  if (comps.length < 3) { comps = rows.filter((r) => pass(r, 3, 60000)); widened = true; }
  if (comps.length < 3) return { n: comps.length, k, none: true };
  // Poikkeamat pois: ylin ja alin 10 % (vähintään 1 kpl kummastakin päästä, kun verrokkeja on 6+)
  // Varustekorjaus: (kohdeauton varusteet - verrokin varusteet) x mallin varustekerroin Nettiaudosta, yhteensä enintään ±10 %
  // Varustelutaso ja lisävarusteet vain enintään 2 v (24 kk) vanhoille autoille (Verohallinnon ohje, Patrik 9.12.2026).
  // t.optionsOk (yöajo: scripts/verotusarvo.mjs optionsAllowed) voittaa; muuten ikä vuosimallista.
  const optOk = t.optionsOk != null ? !!t.optionsOk : age <= 2;
  const tf = optOk && t.features ? Object.fromEntries(t.features.map((k) => [k, 1])) : null, tt = optOk ? t.trimTokens || [] : [];
  const eq = (r) => { if (!tf) return 0; let d = 0; for (const [k, b] of Object.entries(sl.feat || {})) d += ((tf[k] || 0) - (r.f[k] || 0)) * b; return Math.max(-0.1, Math.min(0.1, d)); };
  // Sama varustelutaso (esim. Autobiography, Summit, Lariat) painaa kolminkertaisesti
  const same = (r) => tt.length && r.tt.some((x) => tt.includes(x));
  const useTrim = comps.filter(same).length >= 3; // vain kun samaa varustelutasoa on vähintään 3 verrokkia
  const tw = (r) => (useTrim && same(r) ? 3 : 1);
  let adj = comps.map((r) => ({ r, e: eq(r), p: r.price * Math.exp(sl.age * (age - r.age) + sl.km * (kmK - r.kmK) + eq(r)), w: tw(r) / (1 + Math.abs(r.year - t.year) + Math.abs(r.kmK - kmK) / 20) }));
  adj.sort((a, b) => a.p - b.p);
  if (adj.length >= 6) { const cut = Math.max(1, Math.floor(adj.length * 0.1)); adj = adj.slice(cut, adj.length - cut); }
  const ask = wMedian(adj.map((a) => a.p), adj.map((a) => a.w));
  const disc = askDiscount(age);
  const logs = adj.map((a) => Math.log(a.p)), mu = logs.reduce((a, b) => a + b, 0) / logs.length;
  const sd = Math.sqrt(logs.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, logs.length - 1));
  const lo = adj[Math.floor(adj.length * 0.1)].p, hi = adj[Math.min(adj.length - 1, Math.ceil(adj.length * 0.9) - 1)].p;
  return { V: ask * (1 - disc), ask, disc, lo: lo * (1 - disc), hi: hi * (1 - disc), eqAdj: tf ? +(adj.reduce((a, x) => a + x.e, 0) / adj.length * 100).toFixed(1) : null, sameTrim: adj.filter((a) => tw(a.r) > 1).length, n: adj.length, nUlk: adj.filter((a) => a.r.ulk).length, nRaw: comps.length, sd, widened, slopes: sl, comps: adj.slice(0, 12).map((a) => ({ year: a.r.year, km: a.r.km, price: a.r.price, adj: Math.round(a.p), url: a.r.url })) };
}

// ---------- Taso 3: USA-hinta x kerroin ----------
// Kerroin = verotusarvo / USA-hinta (€) luotettavista Taso 1 -arvioista, merkki + ikäryhmä, muuten ikäryhmä
export function buildRatios(samples) {
  const g = new Map(), add = (k, v) => { if (!g.has(k)) g.set(k, []); g.get(k).push(v); };
  const ab = (age) => (age < 3 ? "0-2" : age < 6 ? "3-5" : "6+");
  for (const s of samples) { const r = Math.log(s.V / s.usEur); add(s.make + "|" + ab(s.age), r); add("*|" + ab(s.age), r); }
  const out = {}; for (const [k, a] of g) if (a.length >= 5) out[k] = { k: Math.exp(median(a)), n: a.length, sd: Math.sqrt(a.reduce((x, y) => x + (y - median(a)) ** 2, 0) / a.length) };
  return { get: (make, age, skip) => out[make + "|" + ab(age)] || out["*|" + ab(age)] || null, table: out };
}

// ---------- Yhdistäminen ----------
// t1: Taso 1 -tulos {V, s, n, level, noCompare}; t2: tier2(); t3: {V, n, sd}
export function choose(t1, t2, t3) {
  const t1ok = t1 && t1.V > 0 && !t1.noCompare && (t1.n || 0) >= 3;
  if (t1ok && (t1.s || 1) <= 0.15) {
    // Tarkennus tuoreella markkinahinnalla: painotetaan käänteisvarianssilla, kun Nettiautossa on vähintään 5 verrokkia
    // Ei tarkennusta, jos markkinahinta poikkeaa päätöksistä yli -20 % / +25 % (esim. lihasautojen pyyntihinnat ovat Suomessa usein ylihintaisia ja seisovia)
    const agree = t2 && !t2.none && t2.V / t1.V > 0.8 && t2.V / t1.V < 1.25;
    if (agree && t2.n >= 5 && !t2.widened) {
      const s1 = Math.max(t1.s, 0.04), s2 = Math.max(0.12, Math.hypot(t2.sd / Math.sqrt(t2.n), 0.12)), w1 = 1 / s1 ** 2, w2 = 1 / s2 ** 2;
      const V = Math.exp((w1 * Math.log(t1.V) + w2 * Math.log(t2.V)) / (w1 + w2));
      return { V, tier: 1, reliability: "HIGH", s: 1 / Math.sqrt(w1 + w2), method: "Verohallinnon päätökset, tarkennettu Nettiauton hinnoilla" };
    }
    return { V: t1.V, tier: 1, reliability: "HIGH", s: t1.s, method: "Verohallinnon päätökset" };
  }
  if (t2 && !t2.none && t2.n >= 3) {
    const s2 = Math.max(0.12, Math.hypot(t2.sd / Math.sqrt(t2.n), 0.12));
    if (t1ok) { // Taso 1 epävarma: yhdistetään
      const w1 = 1 / Math.max(t1.s, 0.15) ** 2, w2 = 1 / s2 ** 2;
      return { V: Math.exp((w1 * Math.log(t1.V) + w2 * Math.log(t2.V)) / (w1 + w2)), tier: 2, reliability: "MEDIUM", s: 1 / Math.sqrt(w1 + w2), method: "Nettiauton hinnat ja Verohallinnon päätökset (vähän tai hajanaisia päätöksiä)" };
    }
    return { V: t2.V, tier: 2, reliability: t2.widened ? "ESTIMATED" : "MEDIUM", s: t2.widened ? Math.max(s2, 0.2) : s2, method: "Nettiauton pyyntihinnat miinus Veron pyyntihintavähennys" + (t2.widened ? " (laajennettu haku)" : "") };
  }
  if (t1ok && (t1.s || 1) <= 0.25) return { V: t1.V, tier: 1, reliability: "MEDIUM", s: t1.s, method: "Verohallinnon päätökset (hajonta suuri)" };
  if (t1ok && t3 && t3.V > 0) { // Päätökset hajanaisia: yhdistetään USA-hintaan perustuvaan arvioon
    const s1 = t1.s || 0.35, s3 = Math.max(t3.sd || 0.28, 0.28), w1 = 1 / s1 ** 2, w3 = 1 / s3 ** 2;
    return { V: Math.exp((w1 * Math.log(t1.V) + w3 * Math.log(t3.V)) / (w1 + w3)), tier: 3, reliability: "ESTIMATED", s: 1 / Math.sqrt(w1 + w3), method: "Hajanaiset Verohallinnon päätökset yhdistettynä USA-hintaan" };
  }
  if (t1ok) return { V: t1.V, tier: 1, reliability: "ESTIMATED", s: t1.s, method: "Verohallinnon päätökset (hajonta suuri)" };
  if (t1 && t1.V > 0 && (t1.n || 0) > 0) return { V: t1.V, tier: 1, reliability: "ESTIMATED", s: t1.s || 0.3, method: "Vähän Verohallinnon päätöksiä" };
  if (t3 && t3.V > 0) return { V: t3.V, tier: 3, reliability: "ESTIMATED", s: t3.sd || 0.3, method: "USA-hinta x mallikohtainen kerroin" };
  return null;
}

// ---------- Koko erittely yhdelle autolle ----------
// car: { vin, make, model, year, km, fuel, drive, kw, cc, gvwrKg, body, seatRows, reg, priceUsd, fx, state, titleStatus }
// ctx: { N, mkt, ratios, S (config/settings.json), tier1(car) -> {V,s,n,level,p,pSrc} }
export function valuate(car, ctx) {
  const { N, mkt, ratios, S } = ctx;
  // NHTSA + ilmoitusteksti täydentävät puuttuvat tiedot (veto, kori, istuinrivit, kokonaismassa, teho, varusteet)
  if (ctx.extract) { const x = ctx.extract(car, car.nh || {});
    car = { ...car, features: x.features, featuresFi: x.featuresFi, trimTokens: x.trimTokens, drive: car.drive || x.drive, body: car.body || x.body,
      seatRows: car.seatRows ?? x.seatRows, gvwrRange: car.gvwrRange || x.gvwrRange, kw: car.kw || x.kw, cc: car.cc || x.cc,
      fuel: x.electrification === "PHEV" && !/hybrid|plug/i.test(car.fuel || "") ? "Plug-In Hybrid" : car.fuel }; }
  const vc = vehicleClass(car);
  const age = Math.max(0, mkt.yNow - (car.year + 0.5));
  let t1 = ctx.tier1 ? ctx.tier1(car) : null;
  // Taso 1b: tuoreet Veron päätökset suoraan (data/vero, päivittyy kuukausittain). Yhdistetään calc.js-moottorin arvioon.
  const t1b = ctx.tier1b ? ctx.tier1b(car) : null;
  if (t1b && t1b.n >= 5 && t1b.last12) {
    if (t1 && t1.V > 0 && !t1.noCompare && (t1.n || 0) >= 3) {
      const w1 = 1 / Math.max(t1.s || 0.3, 0.04) ** 2, w2 = 1 / t1b.s ** 2;
      t1 = { ...t1, V: Math.exp((w1 * Math.log(t1.V) + w2 * Math.log(t1b.V)) / (w1 + w2)), s: 1 / Math.sqrt(w1 + w2), n: Math.max(t1.n, t1b.n), level: (t1.level || "") + " + " + t1b.n + " tuoretta päätöstä (12 kk)" };
    } else t1 = { ...(t1 || {}), V: t1b.V, s: t1b.s, n: t1b.n, noCompare: false, level: t1b.n + " tuoretta Veron päätöstä (12 kk)", p: t1 && t1.p != null ? t1.p : t1b.p, pSrc: t1 && t1.pSrc ? t1.pSrc : "Veron päätösten mediaani", pLo: Math.min(t1 && t1.pLo != null ? t1.pLo : t1b.pLo, t1b.p), pHi: Math.max(t1 && t1.pHi != null ? t1.pHi : t1b.pHi, t1b.p) };
  }
  const t2 = tier2(car, mkt, N);
  const usEur = car.priceUsd / car.fx;
  const rr = ratios && ratios.get(N.make(car.make), age);
  const t3 = rr ? { V: usEur * rr.k, n: rr.n, sd: rr.sd, k: rr.k } : null;
  const pick = choose(t1, t2, t3);
  const warnings = [];
  if (/salvage|rebuilt|flood|junk/i.test(car.titleStatus || "")) warnings.push("Title ei ole Clean: Suomen arvo ja vakuutettavuus ovat selvästi alemmat, eikä laskelma koske tällaista autoa.");
  if (vc.cls === "N1R") warnings.push("Alennettu pakettiautovero vaatii, että auto rekisteröidään pakettiautoksi ja täyttää istuin-, kantavuus- ja tavaratilaehdot.");
  if (t2 && t2.widened && !t2.none) warnings.push("Nettiaudon verrokkeja haettiin laajemmalla vuosi- ja km-välillä.");
  const baseP = t1 && t1.p != null ? t1.p : null;
  const gm = car.gvwrKg || (car.gvwrRange && car.gvwrRange[0]);
  const p = baseP == null && vc.cls !== "BEV" && vc.cls !== "N2" ? null : taxPercent(vc.cls, baseP || 0, gm);
  const V = pick ? pick.V : null;
  const tax = V != null && p != null ? V * p / 100 : null;
  // Haarukka: verotusarvon 80 % väli x veroprosentin vaihteluväli (CO2-arvion epävarmuus)
  const VR = V ? [V * Math.exp(-1.28 * pick.s), V * Math.exp(1.28 * pick.s)] : null;
  const pR = p == null ? null : vc.cls === "BEV" || vc.cls === "N2" ? [0, 0] : [taxPercent(vc.cls, (t1 && t1.pLo != null ? t1.pLo : baseP) || 0, gm), taxPercent(vc.cls, (t1 && t1.pHi != null ? t1.pHi : baseP) || 0, gm)];
  const taxR = VR && pR ? [VR[0] * pR[0] / 100, VR[1] * pR[1] / 100] : null;
  // Kokonaishinta Suomessa (sama kaava kuin fetch-listings.mjs)
  const ship = (S.lansiosavaltiot || []).includes(String(car.state || "").toUpperCase()) ? S.kuljetus.lansi : S.kuljetus.ita;
  const du = dutyRate(vc.cls, car.vin, car.cc), duty = (usEur + ship) * du.rate;
  const vat = (usEur + ship + duty + S.huolinta) * S.alv;
  const fixed = S.huolinta + S.katsastusJaRekisterointi + S.palvelumaksu;
  const total = tax != null ? usEur + ship + duty + vat + fixed + tax : null;
  const r = (x) => (x == null ? null : Math.round(x));
  return {
    vin: car.vin, title: [car.year, car.make, car.model, car.trim].filter(Boolean).join(" "),
    model_key: N.key(car.make, car.model),
    vehicle_class: vc.cls, vehicle_class_label: vc.label, vehicle_class_note: vc.note,
    taxable_value_eur: r(V), taxable_value_range_eur: VR ? VR.map(r) : null,
    features: car.featuresFi || [], trim_tokens: car.trimTokens || [],
    tier: pick ? pick.tier : null, reliability: pick ? pick.reliability : null, method: pick ? pick.method : "Ei arviota",
    comparables: {
      tier1b_recent_decisions: t1b && t1b.n ? { V: r(t1b.V), n: t1b.n, last_12_months: t1b.last12, range: [r(t1b.lo), r(t1b.hi)], p_median: t1b.p } : null,
      tier1_vero_decisions: t1 ? { V: r(t1.V), n: t1.n || 0, s: t1.s != null ? +t1.s.toFixed(3) : null, level: t1.level || null, last_12_months: /12 kk/.test(t1.level || "") } : null,
      tier2_nettiauto: t2 && !t2.none ? { V: r(t2.V), range: [r(t2.lo), r(t2.hi)], median_ask: r(t2.ask), discount_pct: +(t2.disc * 100).toFixed(1), equipment_adj_pct: t2.eqAdj, same_trim: t2.sameTrim, n: t2.n, widened: t2.widened, sample: t2.comps.slice(0, 5) } : { n: t2 ? t2.n : 0 },
      tier3_us_ratio: t3 ? { V: r(t3.V), k: +t3.k.toFixed(3), n: t3.n } : null
    },
    car_tax_pct: p, car_tax_source: vc.cls === "N1R" ? (t1 && t1.pSrc ? t1.pSrc + ", " : "") + "vähennys " + massDeduction(gm) + " %-yks. (taulukko 2A)" : vc.cls === "BEV" || vc.cls === "N2" ? vc.note : t1 && t1.pSrc,
    car_tax_eur: r(tax), car_tax_range_eur: taxR ? taxR.map(r) : null,
    landed_cost_eur: { car: r(usEur), shipping: ship, duty: r(duty), duty_rule: du.why, vat: r(vat), forwarding: S.huolinta, inspection_registration: S.katsastusJaRekisterointi, service_fee: S.palvelumaksu, car_tax: r(tax), total: total != null ? Math.round(total / 100) * 100 : null,
      total_range: total != null && taxR ? [Math.round((total - tax + taxR[0]) / 100) * 100, Math.round((total - tax + taxR[1]) / 100) * 100] : null },
    saving_vs_finland_eur: total != null && V ? Math.round((V - total) / 100) * 100 : null,
    warnings
  };
}
