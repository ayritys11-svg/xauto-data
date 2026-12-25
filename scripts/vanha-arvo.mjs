// Ennen 1.1.2008 käyttöön otettujen autojen verotusarvo (Patrik 25.12.2026, päätöskortti "Kyllä, Veron tasolle").
// Verotusarvo tulee Veron toteutuneista päätöksistä, EI tuontihinnasta: moottorin arvio (calc-vero.js), ja jos se puuttuu tai
// poikkeaa yli 2-kertaisesti, Veron ennen 2008 -päätöksistä sovitettu regressio (log-arvo: vuosi, km, teho, koko, merkki, malli).
// Puhdas moduuli, ei import-lauseita.

const KNOTS = [1985, 1990, 1995, 1999, 2002, 2004, 2006];
const BASE = 14; // yhteisten muuttujien määrä ennen merkki- ja mallivaikutuksia

function ratkaise(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    for (let q = i + 1; q < n; q++) {
      const f = A[q][i] / A[i][i];
      if (!f) continue;
      for (let j = i; j < n; j++) A[q][j] -= f * A[i][j];
      b[q] -= f * b[i];
    }
  }
  const w = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s -= A[i][j] * w[j];
    w[i] = s / A[i][i];
  }
  return w;
}

// rows: Veron päätökset { k: "MERKKI|MALLI", reg, V, kmK, kw, cc, dc, fc }. Palauttaa funktion (auto) -> arvo, tai null (liian vähän aineistoa).
export function sovitaVanha(rows) {
  const data = rows.filter((r) => r.reg < "2008-01-01" && r.V > 100);
  if (data.length < 200) return null;
  const merkki = (k) => String(k).split("|")[0];
  const n = new Map();
  for (const r of data) n.set(r.k, (n.get(r.k) || 0) + 1);
  const merkit = [...new Set(data.map((r) => merkki(r.k)))], mallit = [...n.keys()].filter((k) => n.get(k) >= 2);
  const mi = new Map(merkit.map((m, i) => [m, BASE + i])), ki = new Map(mallit.map((k, i) => [k, BASE + merkit.length + i]));
  const piirteet = (r) => {
    const y = Math.max(1975, +String(r.reg).slice(0, 4));
    const f = [[0, 1], [1, (y - 2000) / 10]];
    KNOTS.forEach((k, i) => { if (y > k) f.push([2 + i, (y - k) / 10]); });
    f.push([9, Math.min(r.kmK || 0, 400) / 100], [10, Math.log((r.kw || 100) / 120)], [11, Math.log((r.cc || 2000) / 2000)], [12, r.dc === "4WD" ? 1 : 0], [13, r.fc === "D" ? 1 : 0]);
    if (mi.has(merkki(r.k))) f.push([mi.get(merkki(r.k)), 1]);
    if (ki.has(r.k)) f.push([ki.get(r.k), 1]);
    return f;
  };
  const koko = BASE + merkit.length + mallit.length;
  const A = Array.from({ length: koko }, () => new Float64Array(koko)), B = new Float64Array(koko);
  for (const r of data) {
    const f = piirteet(r), y = Math.log(r.V);
    for (const [i, v] of f) { B[i] += v * y; for (const [j, u] of f) A[i][j] += v * u; }
  }
  for (let i = 0; i < koko; i++) A[i][i] += i < 1 ? 0.001 : i < BASE ? 0.5 : i < BASE + merkit.length ? 4 : 3; // harjanne: harvat merkit ja mallit kohti keskiarvoa
  const w = ratkaise(A, B);
  return (r) => Math.exp(piirteet(r).reduce((s, [i, v]) => s + w[i] * v, 0));
}

// Valinta: moottorin arvio, ellei se puutu tai poikkea regressiosta yli 2-kertaisesti. Palauttaa { V, s, lahde }.
export function vanhaArvo(moottori, moottoriS, regressio) {
  const e = moottori > 0 ? moottori : null;
  if (e && (!regressio || (e >= regressio / 2 && e <= regressio * 2))) return { V: e, s: Math.min(Math.max(moottoriS || 0.3, 0.25), 0.45), lahde: "moottori" };
  return regressio ? { V: regressio, s: 0.45, lahde: "regressio" } : null;
}
