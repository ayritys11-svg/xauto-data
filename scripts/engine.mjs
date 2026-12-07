// Ajaa autoverolaskurin (calc.js) laskentamoottorin Nodessa ilman selainta.
// Rajapinta: calc-data.js julkaisee XAUTO_DATA:n (tiedostonimet), calc-co2.js XAUTO_CO2:n (CO2-haut), calc-vero.js XAUTO_VERO:n (verotusarvo), calc.js XAUTO_ENGINE():n.
// Ei tekstikorvauksia calc.js:n riveihin: kunhan nämä kaksi nimeä säilyvät, calc.js:ää voi muokata vapaasti.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

export function loadEngine(root) {
  // Lomakekenttien tynkä: moottoritila ei käytä lomaketta, mutta XAUTO_MAIN lukee .xac-elementin data-base-arvon.
  const el = { value: "", checked: false, dataset: {} };
  const ctx = { document: { querySelector: () => el, getElementById: () => el }, Intl, Date, Math, JSON, Object, Array, String, Number, console, fetch: () => Promise.reject(), XAUTO_HEADLESS: true };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["calc-data.js", "calc-co2.js", "calc-vero.js", "calc.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  if (typeof ctx.XAUTO_ENGINE !== "function" || !ctx.XAUTO_DATA || typeof ctx.XAUTO_CO2 !== "function" || typeof ctx.XAUTO_VERO !== "function") throw new Error("calc.js/calc-data.js/calc-co2.js/calc-vero.js: XAUTO_ENGINE, XAUTO_DATA, XAUTO_CO2 tai XAUTO_VERO puuttuu");
  const X = ctx.XAUTO_ENGINE();
  const F = ctx.XAUTO_DATA.FILES;
  const J = (k) => JSON.parse(fs.readFileSync(path.join(root, "data", F[k]), "utf8"));
  X.set({ core: J("core"), epa: J("epa"), an: J("an"), pt: J("pt"), same: J("same"), c2: J("c2"), cm: J("cm") });
  return X;
}
export { vehicleFacts, getEligibleVehicleClasses, dutyFor, n1Deduction } from "./vehicle-class.mjs";
