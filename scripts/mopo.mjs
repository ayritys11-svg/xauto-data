// Mopot, skootterit, moottoripyörät ja mönkijät pois (Patrik 15.12.2026). Puhdas funktio ilman import-lauseita.
// Palauttaa syyn tekstinä tai null. Käyttö: haku (ebay-fetcher, fetch-fbmp, yöajon raw-suodatus) ja julkaisusääntö (julkaisu.mjs: c.mopo).
// car: { make, model, trim, title (otsikko/kategoria), body (vPIC BodyClass tai ilmoituksen korityyppi), vehicleType (vPIC VehicleType) }
// Varovaisuus: tavallisia autoja ei saa osua. Siksi EI "quad" (RAM Quad Cab), EI "trike"/"cruiser" yksin, EI Honda/Suzuki/BMW/Triumph-merkkiä yksin.
const MAKE = /^(harley[- ]?davidson|harley|vespa|piaggio|ducati|aprilia|husqvarna|royal enfield|moto guzzi|mv agusta|buell|bimota|victory|indian( motorcycle)?|polaris|arctic cat|brp|can-?am|kymco|segway|cfmoto|cf moto|club car|e-?z-?go|cub cadet|kawasaki|yamaha|genuine( scooter)?|tao ?tao|sym|textron|john deere|gasgas|sherco|beta|zero( motorcycles)?)$/i;
const KTM_CAR = /x-?bow/i; // KTM X-Bow on auto
const BODY = /motorcycle|moped|scooter|off-?road vehicle|all.?terrain|utility terrain|\batv\b|\butv\b|autocycle|low.speed vehicle|golf ?cart/i;
const VTYPE = /^(motorcycle|low speed vehicle|off road vehicle)/i;
const TEXT = /\b(mopo|moped|scooter|skootteri|motorcycle|motorbike|moottoripy[öo]r[äa]|dirt ?bike|pit ?bike|mini ?bike|sport ?bike|atv|utv|m[öo]nkij[äa]|side[- ]by[- ]side|four[- ]?wheeler|golf ?cart|go[- ]?kart|snowmobile|jet ?ski|vespa|ducati|kawasaki ninja|yamaha (r1|r6|yz|wr|raptor))\b/i;
export function onMopo(car) {
  if (!car) return null;
  const make = String(car.make || "").trim(), model = String(car.model || "").trim();
  if (/^ktm$/i.test(make)) return KTM_CAR.test(model + " " + (car.trim || "")) ? null : "Moottoripyörä (KTM)";
  if (/^zero/i.test(make)) { if (/\b(sr|ds|fx|fxe|fxs|s|dsr|xb|srf|srs)\b/i.test(model)) return "Moottoripyörä (Zero)"; }
  else if (MAKE.test(make)) return "Mopo / moottoripyörä / mönkijä (" + make + ")";
  const vt = String(car.vehicleType || "").trim();
  if (VTYPE.test(vt)) return "Ajoneuvoluokka: " + vt;
  const b = String(car.body || "").trim();
  if (BODY.test(b)) return "Korityyppi: " + b;
  const txt = [make, model, car.trim, car.title].filter(Boolean).join(" ");
  const m = txt.match(TEXT);
  if (m) return 'Ilmoituksessa mainitaan "' + m[0] + '"';
  return null;
}
