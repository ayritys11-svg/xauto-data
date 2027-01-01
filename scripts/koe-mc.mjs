const K = process.env.MARKETCHECK_KEY;
const P = { Montreal: [45.50, -73.57], Halifax: [44.65, -63.58], Toronto: [43.65, -79.38] };
for (const [n, [la, lo]] of Object.entries(P)) {
  const q = new URLSearchParams({ api_key: K, country: "ca", latitude: la, longitude: lo, radius: 100, car_type: "used", rows: 50, start: 0, ...(n === "Halifax" ? {} : { price_range: "20000-500000" }) });
  const r = await fetch("https://api.marketcheck.com/v2/search/car/active?" + q); const t = (await r.text()).replaceAll(K, "***");
  console.log("##", n, r.status, [...r.headers].filter((h) => /limit|quota/i.test(h[0])).join(" | "));
  if (!r.ok) { console.log(t.slice(0, 300)); continue; }
  const j = JSON.parse(t), L = j.listings || [];
  console.log("num_found", j.num_found, "rivit", L.length);
  const c = (f) => L.filter(f).length;
  console.log({ vin17: c((x) => (x.vin || "").length === 17), hinta: c((x) => x.price > 0), miles: c((x) => x.miles != null), kuvia: c((x) => x.media?.photo_links?.length) });
  if (L[0]) { const x = structuredClone(L[0]); if (x.media) x.media = { n: x.media.photo_links?.length, eka: x.media.photo_links?.[0] }; for (const k of ["dealer", "mc_dealership"]) if (x[k]) x[k] = { avaimet: Object.keys(x[k]), city: x[k].city, state: x[k].state, zip: x[k].zip, country: x[k].country, type: x[k].dealer_type }; if (x.extra) x.extra = Object.keys(x.extra); console.log(JSON.stringify(x)); }
  for (const x of L) console.log([x.vin, x.build?.year, x.build?.make, x.build?.model, x.build?.trim, "p", x.price, "msrp", x.msrp, "mi", x.miles, x.currency_indicator, x.miles_indicator, x.dealer?.state, x.dealer?.zip, x.dealer?.country, x.vdp_url].join(";"));
}
