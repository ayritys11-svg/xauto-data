// Ei-rekisteröitävät ajoneuvot (Patrik 13.12.2026): puhdas tunnistusfunktio, vain varoitusta varten.
// Ei poista autoja eikä vaikuta hintaan, veroon tai hakuehtoihin. Säännöt: config/ei-rekisteroitavat.json.
// Ei import-lauseita: selainkoodi voi ladata tiedoston myöhemmin.
const rx = (s) => { try { return new RegExp(s, "i"); } catch (e) { return null; } };
// car: { make, model, trim, titleStatus, text (ilmoitusteksti), widthIn (leveys tuumina, jos tiedossa) }
export function eiRekisteroitava(car, cfg) {
  if (!cfg || cfg.kaytossa === false || !car) return null;
  const make = String(car.make || "").trim(), model = String(car.model || "").trim();
  const mt = [model, car.trim].filter(Boolean).join(" ");
  for (const r of [...(cfg.mallit || []), ...(cfg.raskaatAlustat || [])]) {
    const a = rx(r.merkki), b = rx(r.malli);
    if (a && b && a.test(make) && b.test(mt)) return r.syy;
  }
  const t = String(car.titleStatus || "");
  for (const s of cfg.titleTilat || []) { const e = rx(s); if (e && e.test(t)) return "Title-tila: " + t; }
  const txt = [car.make, car.model, car.trim, car.text].filter(Boolean).join(" ");
  for (const s of cfg.ilmoitusFraasit || []) { const e = rx(s); if (e) { const m = txt.match(e); if (m) return 'Ilmoituksessa mainitaan "' + m[0] + '"'; } }
  const w = +car.widthIn;
  if (cfg.maxLeveysM > 0 && w > 50 && w * 0.0254 > cfg.maxLeveysM) return "Leveys " + (w * 0.0254).toFixed(2).replace(".", ",") + " m ylittää " + String(cfg.maxLeveysM).replace(".", ",") + " m";
  return null;
}
