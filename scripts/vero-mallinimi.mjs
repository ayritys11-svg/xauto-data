// Sarja- ja luokkanimet (Patrik 25.12.2026, 2016 BMW 320i): lähde antaa mallin muodossa "3-Series" / "C-Class",
// mutta Veron ja Nettiauton aineistoissa malli on "320" / "C300". Palauttaa ehdokasnimet tai tyhjän listan.
// Puhdas moduuli, ei import-lauseita.
const LUOKKA = { "M": "ML" };
export function sarjaMallit(model, vpicModel, trim) {
  const m = String(model || "").toUpperCase().trim(), v = String(vpicModel || "").toUpperCase().trim(), t = String(trim || "").toUpperCase().trim();
  const sarja = /^([1-8])[\s-]?SERIES$/.exec(m);
  if (sarja) {
    for (const s of [v, t]) {
      const x = /^(\d)(\d\d)([A-Z]{0,3})(?![A-Z0-9])/.exec(s);
      if (x && x[1] === sarja[1]) { const n = x[1] + x[2]; return x[3] ? [n, n + x[3]] : [n]; }
    }
    return [];
  }
  const luokka = /^([A-Z]{1,3})[\s-]CLASS$/.exec(m);
  if (luokka) {
    const c = LUOKKA[luokka[1]] || luokka[1];
    for (const s of [t, v]) {
      const x = new RegExp("^(?:AMG\\s+)?(?:" + c + ")?[\\s-]?(\\d{2,3})(?!\\d)").exec(s);
      if (x) return [c + x[1]];
    }
    return [];
  }
  return m === "300 SERIES" ? ["300"] : [];
}
