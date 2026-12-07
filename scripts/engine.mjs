// Ajaa autoverolaskurin (calc.js) laskentamoottorin Nodessa ilman selainta.
// Rajapinta: calc-data.js julkaisee XAUTO_DATA:n (tiedostonimet), calc.js julkaisee XAUTO_ENGINE():n.
// Ei tekstikorvauksia calc.js:n riveihin: kunhan nämä kaksi nimeä säilyvät, calc.js:ää voi muokata vapaasti.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

export function loadEngine(root) {
  // Laskuri lukee CO2-haussa lomakkeen tehokentän; Nodessa kentät ovat tyhjiä.
  const el = { value: "", checked: false, dataset: {} };
  const ctx = { document: { querySelector: () => el, getElementById: () => el }, Intl, Date, Math, JSON, Object, Array, String, Number, console, fetch: () => Promise.reject(), XAUTO_HEADLESS: true };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["calc-data.js", "calc.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  if (typeof ctx.XAUTO_ENGINE !== "function" || !ctx.XAUTO_DATA) throw new Error("calc.js/calc-data.js: XAUTO_ENGINE tai XAUTO_DATA puuttuu");
  const X = ctx.XAUTO_ENGINE();
  const F = ctx.XAUTO_DATA.FILES;
  const J = (k) => JSON.parse(fs.readFileSync(path.join(root, "data", F[k]), "utf8"));
  X.set({ core: J("core"), epa: J("epa"), an: J("an"), pt: J("pt"), same: J("same"), c2: J("c2"), cm: J("cm") });
  return X;
}
export { vehicleFacts, getEligibleVehicleClasses, dutyFor, n1Deduction } from "./vehicle-class.mjs";
