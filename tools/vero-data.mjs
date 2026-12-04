// Verohallinnon sovelletut verotusarvot (data/vero/*.json.gz, haetaan kuukausittain tools/fetch-vero.py).
// Taso 1b: tuoreet päätökset suoraan. Ensisijaisesti viimeiset 12 kk, vanhemmat vain jos tuoreita on alle 3.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ymd = (s) => { s = String(s); return s.length === 8 ? s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8) : null; };
const yr = (d) => +d.slice(0, 4) + (+d.slice(5, 7) - 1) / 12 + (+d.slice(8, 10) - 1) / 365;
export const veroFuel = (s) => { s = String(s || "").toLowerCase(); return / ja sähkö/.test(s) ? "HYB" : s === "sähkö" ? "EV" : /diesel/.test(s) ? "D" : "B"; };
export const veroDrive = (s) => (/neliveto/i.test(s || "") ? "4WD" : s ? "2WD" : null);

// N: makeNormalizer. kinds: ["ha"] henkilöautot, ["pa"] pakettiautot
export function loadVero(root, N, kinds = ["ha", "pa"]) {
  const dir = path.join(root, "data/vero"), by = new Map();
  if (!fs.existsSync(dir)) return { by, end: null, n: 0 };
  let end = "", n = 0;
  for (const f of fs.readdirSync(dir).filter((f) => /^\d{4}_(ha|pa)\.json\.gz$/.test(f) && kinds.includes(f.slice(5, 7)))) {
    const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))));
    for (const sh of d.sheets) {
      const H = sh.header, ix = (h) => H.indexOf(h);
      const c = { mk: ix("Merkki"), md: ix("Malli"), cc: ix("Cm3"), fu: ix("Käyttövoima"), body: ix("Korimalli"), dr: ix("Vetotapa"), kw: ix("Kw"), dec: ix("Päätöspäivä"), reg: ix("Ensirekisteröintipäivä"), km: ix("Ajokm/1000"), V: ix("Verotusarvo"), p: ix("Veroprosentti"), tax: ix("Autovero") };
      if (c.mk < 0 || c.V < 0 || c.dec < 0) continue;
      for (const r of sh.rows) {
        const dec = ymd(r[c.dec]), reg = ymd(r[c.reg]), V = +r[c.V];
        if (!dec || !reg || !(V > 500)) continue;
        const k = N.key(r[c.mk], r[c.md]);
        const row = { k, kind: f.slice(5, 7), dec, reg, age: Math.max(0, yr(dec) - yr(reg)), t: yr(dec), kmK: +r[c.km] || 0, V, p: +r[c.p], tax: +r[c.tax], kw: +r[c.kw] || 0, cc: +r[c.cc] || 0, fc: veroFuel(r[c.fu]), dc: veroDrive(r[c.dr]), body: r[c.body] };
        if (!by.has(k)) by.set(k, []); by.get(k).push(row); n++;
        if (dec > end) end = dec;
      }
    }
  }
  return { by, end, n };
}

// Taso 1b. t: { make, model, reg|year, km, fuel, drive, kw }, opts: { now: "YYYY-MM-DD", before: "YYYY-MM-DD" (takaisintesti: vain tätä aiemmat päätökset), fuelClass, driveClass, N }
export function tier1b(t, VD, opts) {
  const { N, fuelClass, driveClass } = opts;
  const rows0 = VD.by.get(N.key(t.make, t.model));
  if (!rows0) return null;
  const now = opts.now || VD.end, tNow = yr(now), reg = t.reg || t.year + "-07-01", ry = yr(reg);
  const fc = fuelClass(t.fuel), dc = driveClass(t.drive), kmK = (t.km || 0) / 1000;
  const ok = (r) => (!opts.before || r.dec < opts.before) && r.fc === fc && (!dc || !r.dc || r.dc === dc) &&
    (fc === "HYB" || !t.kw || !r.kw || Math.abs(r.kw - t.kw) <= Math.max(10, t.kw * 0.1)) && Math.abs(yr(r.reg) - ry) <= 1.0; // hybridit: Vero kirjaa polttomoottorin tehon, USA järjestelmätehon
  const pool = rows0.filter(ok);
  const recent = pool.filter((r) => tNow - r.t <= 1.0);
  const use = recent.length >= 3 ? recent : pool, last12 = recent.length >= 3;
  if (use.length < 1) return { n: 0 };
  // Ikä- ja km-korjaus (ikäkerroin x 0,25: takaisintestissä 8–10/2026 täysi ikäkorjaus heikensi tarkkuutta 3,2 % -> 4,4 %): kulmakertoimet saman mallin kaikista päätöksistä (log-lineaarinen), järkevyysrajoin
  const all = rows0.filter((r) => r.fc === fc && (!opts.before || r.dec < opts.before));
  const sl = slopes(all);
  const tAge = Math.max(0, tNow - ry);
  const adj = use.map((r) => {
    const w = Math.pow(0.5, Math.max(0, tNow - r.t) / 0.25) /* puoliintumisaika 3 kk */ / (1 + Math.abs(r.kw - (t.kw || r.kw)) / 20 + Math.abs(r.kmK - kmK) / 50);
    return { r, w, V: r.V * Math.exp(0.25 * sl.age * (tAge - r.age) + sl.km * (kmK - r.kmK)), p: r.p };
  }).sort((a, b) => a.V - b.V);
  const tot = adj.reduce((a, x) => a + x.w, 0); let c = 0, V = adj[adj.length - 1].V;
  for (const x of adj) { c += x.w; if (c >= tot / 2) { V = x.V; break; } }
  const logs = adj.map((x) => Math.log(x.V)), mu = logs.reduce((a, b) => a + b, 0) / logs.length;
  const sd = Math.sqrt(logs.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, logs.length - 1));
  const ps = use.map((r) => r.p).sort((a, b) => a - b);
  return { V, n: use.length, nAll: pool.length, last12, sd, s: Math.max(0.05, Math.hypot(sd / Math.sqrt(use.length), use.length >= 5 ? 0.05 : 0.12)),
    p: ps[Math.floor(ps.length / 2)], pLo: ps[0], pHi: ps[ps.length - 1], lo: adj[Math.floor(adj.length * 0.1)].V, hi: adj[Math.ceil(adj.length * 0.9) - 1].V, slopes: sl };
}

function slopes(rows) {
  const d = { age: -0.1, km: -0.003, t: -0.03 };
  if (rows.length < 15) return d;
  // Yksinkertainen OLS kolmella selittäjällä + harjanne kohti oletusta
  const X = rows.map((r) => [1, r.age, r.kmK, r.t - 2025]), Y = rows.map((r) => Math.log(r.V)), P = [0, d.age, d.km, d.t], L = [0, 20, 20, 20];
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], B = [0, 0, 0, 0];
  X.forEach((x, i) => { for (let a = 0; a < 4; a++) { B[a] += x[a] * Y[i]; for (let b = 0; b < 4; b++) A[a][b] += x[a] * x[b]; } });
  for (let a = 0; a < 4; a++) { A[a][a] += L[a]; B[a] += L[a] * P[a]; }
  const M = A.map((r, i) => [...r, B[i]]);
  for (let i = 0; i < 4; i++) {
    let p = i; for (let q = i + 1; q < 4; q++) if (Math.abs(M[q][i]) > Math.abs(M[p][i])) p = q;
    [M[i], M[p]] = [M[p], M[i]]; if (Math.abs(M[i][i]) < 1e-9) return d;
    for (let q = 0; q < 4; q++) if (q !== i) { const f = M[q][i] / M[i][i]; for (let j = i; j < 5; j++) M[q][j] -= f * M[i][j]; }
  }
  const w = M.map((r, i) => r[4] / r[i]);
  return { age: Math.max(-0.35, Math.min(-0.02, w[1])), km: Math.max(-0.01, Math.min(-0.0005, w[2])), t: Math.max(-0.15, Math.min(0.05, w[3])) };
}
