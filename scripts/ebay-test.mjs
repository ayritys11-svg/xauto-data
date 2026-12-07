// eBay-testihaku (ajo 7.12. klo 18.45): hakee sovellustokenin (App ID + Cert ID) ja tekee Browse API -haun eBay Motorsista.
// Tulos tallennetaan data/ebay-test.json. Avaimia ei koskaan kirjoiteta tiedostoon tai lokiin.
import { writeFileSync } from "node:fs";
const id = (process.env.EBAY_APP_ID || process.env.EBAY_CLIENT_ID || "").trim();
const sec = (process.env.EBAY_CERT_ID || process.env.EBAY_CLIENT_SECRET || "").trim();
const shape = (k) => ({ len: k.length, prd: /(^|-)PRD-/i.test(k), sbx: /(^|-)SBX-/i.test(k), uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(k) });
const out = { appIdShape: shape(id), certIdShape: shape(sec), at: new Date().toISOString(), appIdSet: !!id, certIdSet: !!sec, sandboxKey: /-SBX-/i.test(id) };
async function main() {
  if (!id || !sec) { out.error = "EBAY_APP_ID tai EBAY_CERT_ID puuttuu GitHubin salaisuuksista"; return; }
  const host = out.sandboxKey ? "api.sandbox.ebay.com" : "api.ebay.com";
  const tr = await fetch(`https://${host}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: "Basic " + Buffer.from(id + ":" + sec).toString("base64") },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
  });
  const tj = await tr.json().catch(() => ({}));
  out.tokenStatus = tr.status;
  if (!tj.access_token) { out.error = "Token epäonnistui: " + (tj.error || "") + " " + (tj.error_description || ""); return; }
  const q = new URLSearchParams({ q: "Toyota", category_ids: "6001", limit: "5" });
  const sr = await fetch(`https://${host}/buy/browse/v1/item_summary/search?` + q, {
    headers: { Authorization: "Bearer " + tj.access_token, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US" },
  });
  const sj = await sr.json().catch(() => ({}));
  out.searchStatus = sr.status;
  if (!sr.ok) { out.error = "Haku epäonnistui: " + JSON.stringify(sj.errors || sj).slice(0, 500); return; }
  out.total = sj.total;
  out.sample = (sj.itemSummaries || []).map((x) => ({ title: x.title, price: x.price, location: x.itemLocation, url: x.itemWebUrl }));
}
main().catch((e) => { out.error = String(e && e.message || e); }).finally(() => {
  writeFileSync("data/ebay-test.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify({ ok: !out.error, status: out.searchStatus || out.tokenStatus, total: out.total, error: out.error }));
});
