// Ilmoitustekstien käsittely (Patrik 15.12.2026): emojisuodatin, myyjän kuvauksen siivous, mittarilukeman poiminta tekstistä ja
// suomenkieliset turvallisuus- ja lisävarustelistat. Puhdas moduuli: EI import-lauseita eikä Node-kirjastoja (0 € API-lisäkulua).
// Käyttö: scripts/fetch-listings.mjs, scripts/ebay-fetcher.mjs, tools/fetch-fbmp.mjs. Selaimen listings.js käyttää samaa emojisuodatinta
// (EMOJI_SRC kopioitu sinne kirjaimellisesti; scripts/engine-test.mjs tarkistaa, että lähde on sama).

// 1) Emojisuodatin: kaikki Unicode-emojit ja koristeelliset symbolit pois (kuvamerkit, liput, näppäinkoristeet, tähdet, ruksit, nuolikuviot,
// geometriset muodot, laatikkopiirrot, sekalaiset symbolit ja dingbatit, muunnosvalitsimet). Tavallinen typografia säilyy: · – — … € ° × © ® ™ → ≤ ₂.
export const EMOJI_SRC = "[#*0-9]\\uFE0F?\\u20E3|[\\u{1F000}-\\u{1FAFF}\\u{1FB00}-\\u{1FBFF}\\u{E0020}-\\u{E007F}\\u{2300}-\\u{23FF}\\u{2500}-\\u{27BF}\\u{2B00}-\\u{2BFF}\\uFE00-\\uFE0F\\u200D\\u20E3]|\\p{Emoji_Presentation}|(?![\\u00A9\\u00AE\\u2122])\\p{Extended_Pictographic}";
const EMOJI_RE = new RegExp(EMOJI_SRC, "gu");
export function poistaEmojit(s) {
  if (typeof s !== "string" || !s) return s;
  return s.replace(EMOJI_RE, "").replace(/[ \t ]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim();
}
// Sisältääkö teksti vielä emojeja (testit)
export function onEmoji(s) { return typeof s === "string" && new RegExp(EMOJI_SRC, "u").test(s); }
// Poistaa emojit rekursiivisesti olion kaikista merkkijonoista (kopio)
export function poistaEmojitKaikki(v) {
  if (typeof v === "string") return poistaEmojit(v);
  if (Array.isArray(v)) return v.map(poistaEmojitKaikki);
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = poistaEmojitKaikki(v[k]); return o; }
  return v;
}

// 2) HTML -> teksti ja myyjän kuvauksen siivous (enintään 1 500 merkkiä, jotta listings.json / data/x pysyy nopeana)
const ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "–", mdash: "—", hellip: "…", bull: "·", deg: "°", copy: "©", reg: "®", trade: "™", middot: "·", times: "×", euro: "€" };
function pura(s) {
  for (let i = 0; i < 2; i++) s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1); try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " "; } catch (x) { return " "; } }
    const k = e.toLowerCase(); return k in ENT ? ENT[k] : m;
  });
  return s;
}
export function htmlTeksti(raw, max = 30000) {
  let s = String(raw == null ? "" : raw).slice(0, max * 4);
  if (!s) return "";
  // Toistuva siivous kunnes teksti ei enää muutu: sisäkkäiset muodot (esim. "<scr<script>ipt>") eivät pääse läpi (CodeQL: incomplete multi-character sanitization)
  const siivoa = (t, fn) => { for (let i = 0; i < 20; i++) { const u = fn(t); if (u === t) return u; t = u; } return t; };
  s = siivoa(s, (t) => t.replace(/<(script|style|head|noscript|iframe|svg|object|form)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<!--[\s\S]*?-->/g, " "));
  s = s.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6]|ul|ol|table|section|article)\s*>/gi, "\n").replace(/<li\b[^>]*>/gi, "\n- ");
  s = siivoa(s, (t) => t.replace(/<\/?(?:b|i|u|em|strong|span|a|font|small|big|sup|sub|mark|abbr)\b[^>]*>/gi, "").replace(/<[^>]*>/g, " "));
  s = siivoa(pura(s), (t) => t.replace(/<[^>]*>/g, " "));
  return poistaEmojit(s.replace(/\r/g, "\n").replace(/[\t  -​ ]+/g, " ")).slice(0, max);
}
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const DOM_RE = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|us|co|biz|info|io|ca|app)\b(?:\/\S*)?/gi;
const MAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE_RE = /(?:\+?1[\s.\-]?)?\(?\b\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}\b/g;
// Mainos-, yhteystieto- ja kauppiaspohjalauseet: pudotetaan lause kerrallaan (tiedot auton kunnosta säilyvät)
const ROSKA = /\b(se habla|hablamos|call (us|now|today|me)|text (us|me|now)|contact (us|me|our)|(click|tap) (here|the link|below|on)|click to|follow us|like us on|subscribe|visit (us|our)|stop by|come (by|visit|see|in)|check out our|see (more|our|all) (of )?(our )?(inventory|vehicles|cars|listings)|view (more|our|all) (of )?(our )?(inventory|vehicles|cars|listings)|browse our|apply (online|today|now)|get (pre-?approved|approved|a quote|your quote)|schedule (a )?(test ?drive|appointment|your)|financing (is )?(available|options|offered)|we (finance|ship|offer financing|accept|can ship|can help|will ship)|worldwide shipping|all (rights|sales)|plus (tax|title|dmv|license|registration|tags?)|not responsible for|errors? (or|and) omissions|(prices?|payments?) (subject|are subject|may|do not include|exclude|plus)|(sales )?tax,? (title|tag|license)|trade-?ins? (welcome|accepted)|buy here pay here|(bad|no|poor) credit|ebay (motors )?(buyer|protection|vehicle purchase|policy|policies|guarantee)|return policy|shipping (policy|info|terms|rates?)|payment (policy|info|methods|terms|options)|paypal|wire transfer|cashier'?s check|powered by|listing (designed|created|template)|auction (management|software)|vehicle purchase protection|disclaimer|copyright|all rights reserved|about us|our (showroom|dealership|team|staff|mission)|family owned|serving .{0,40}since|hours of operation|monday|business hours|dealer license|license (no|number|#)|vin decoder|carfax (report )?(available|link|free)|free carfax|autocheck|scan (the )?qr|qr code|download (our )?app|get directions|we look forward|thank you for (looking|viewing|your interest|shopping|visiting)|thanks for (looking|viewing)|please (call|contact|text|email|visit|feel free)|feel free to (call|contact|text|email|ask|message)|(message|dm|pm) me|inquire|inquiries|serious (buyers|inquiries) only|no (low ?ball|tire kickers|scam|trades|emails)|cash only|obo\b|or best offer)\b/i;
const KONTAKTI = /^\W*(?:(?:call|text|phone|tel|cell|mobile|whatsapp|contact|email|e-mail|fax|office|sales|internet|website|web|visit|address|location|hours|or|and|us|me|at|on|our|the)\b\W*)+$/i;
export function siivoaKuvaus(raw, max = 1500) {
  let s = htmlTeksti(raw);
  if (!s) return "";
  s = s.replace(URL_RE, " ").replace(MAIL_RE, " ").replace(PHONE_RE, " ").replace(DOM_RE, " ").replace(/([\-_=*~#+.|<>•·:])\1{2,}/g, " ");
  const out = [], seen = new Set();
  for (let line of s.split("\n")) {
    line = line.replace(/\s+/g, " ").trim();
    if (!line || /^[\W_]*$/.test(line)) { if (out.length && out[out.length - 1] !== "") out.push(""); continue; }
    const ok = line.split(/(?<=[.!?])\s+/).filter((t) => !ROSKA.test(t) && !(t.split(" ").length <= 6 && KONTAKTI.test(t))).join(" ").trim();
    if (!ok || /^[\W_]*$/.test(ok)) continue;
    const k = ok.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    out.push(ok);
  }
  while (out.length && out[out.length - 1] === "") out.pop();
  s = out.join("\n").replace(/\n{2,}(?=- )/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (s.length > max) {
    let cut = s.slice(0, max - 1);
    const p = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("\n"), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
    cut = p > max - 300 ? cut.slice(0, p + 1) : cut.replace(/\s\S*$/, "");
    s = cut.trim() + "…";
  }
  return s.length >= 15 ? s : "";
}

// 3) Mittarilukeman poiminta. Rakenteiset kentät (miles, mileage, odometer, VehicleMileage, ItemSpecifics "Mileage"): milesFromValue.
// Otsikko ja myyjän teksti: lueMailit. Takuutekstit ("100,000 mile warranty", "5 year/60,000 mile"), matkat ("within 50 miles") ja
// kulutus ("300 miles of range") suodatetaan pois. Tekstistä ei koskaan päätellä 0 mailia: vahvistettu 0 tulee vain rakenteisesta kentästä.
const KMMI = 1 / 1.609344;
// Arvo -> mailit tai null. Hyväksyy luvun, tekstin ("45,000", "45K", "72,000 km", "82500 mi") ja olion ({ value, unit / unitCode / unitText }).
export function milesFromValue(v) {
  if (v === null || v === undefined || v === "") return null;
  let unit = "";
  if (typeof v === "object") { unit = String(v.unitCode || v.unit || v.unitText || v.uom || ""); v = v.value ?? v.amount ?? v.reading ?? v.content ?? null; if (v === null || v === undefined || v === "") return null; }
  const t = String(v).trim();
  const m = t.match(/(\d{1,3}(?:[,.\s]\d{3})+|\d+(?:[.,]\d+)?)\s*(k\b)?/i);
  if (!m) return null;
  let n;
  if (m[2]) n = parseFloat(m[1].replace(",", ".")) * 1000;
  else if (/^\d{1,3}(?:[,.\s]\d{3})+$/.test(m[1])) n = +m[1].replace(/[,.\s]/g, "");
  else n = parseFloat(m[1].replace(",", "."));
  if (!isFinite(n) || n < 0 || n > 2e6) return null;
  const km = /\b(km|kms|kilomet\w+)\b/i.test(t) || /^(KMT|km|kms|kilometers?)$/i.test(unit);
  return Math.round(km ? n * KMMI : n);
}
const NUM = String.raw`(?<![\d,.])(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d+(?:\.\d+)?)`;
const ADJ = String.raw`(?:(?:original|actual|true|total|low|real|documented|verified|one[- ]owner|lady[- ]driven)\s+)?`;
const RE_UNIT = new RegExp(NUM + String.raw`\s*(k\b)?\s*` + ADJ + String.raw`(miles?\b|mi\b|mls\b|kms?\b|kilomet(?:er|re)s?\b)`, "gi");
const RE_LABEL = new RegExp(String.raw`\b(?:mileage|odometer(?: reading)?|odo|miles(?: driven| on (?:the )?odometer)?)\s*(?:is|reads?|shows?|of|:|=|-|–)?\s*(?:approx\.?|approximately|about|only)?\s*` + NUM + String.raw`\s*(k\b)?\s*(miles?\b|mi\b|kms?\b|kilomet(?:er|re)s?\b)?`, "gi");
const ENNEN_KIELLETTY = /(warrant\w*|guarant\w*|powertrain|bumper|coverage|covered|within|located|\bfrom\b|shipping|deliver\w*|\bdrive\b|driving|distance|radius|up to|\bover\b|\bunder\b|every|each|\bper\b|range|\bepa\b|free|complimentary|plan|interval|service|until|before|next|\d\s*(?:years?|yrs?|months?|mos?)\s*(?:[\/,-]|or|and)?\s*$)/i;
const JALKEEN_KIELLETTY = /(warrant|guarant|powertrain|bumper|coverage|covered|maintenance|service (plan|contract|interval)|oil change|roadside|lifetime|per (gallon|hour|year|charge)|\/\s*(gal|hr|year|yr|mo)|mpg|\baway\b|from (here|us|our|you|the)|range|radius|to empty|until|interval|or \d+\s*(?:years?|months?)|\/\s*\d+\s*(?:years?|months?))/i;
export function lueMailit(teksti) {
  const t = String(teksti == null ? "" : teksti).slice(0, 30000);
  if (!t) return null;
  const found = [], labelled = [];
  const scan = (re, isLabel) => {
    re.lastIndex = 0; let m;
    while ((m = re.exec(t))) {
      const idx = m.index, end = idx + m[0].length;
      const unitTxt = (m[3] || "").toLowerCase(), hasK = !!m[2];
      if (isLabel) { if (/^(?:miles per|mpg)/i.test(t.slice(end, end + 12))) continue; }
      // alue "45-50k miles": ensimmäistä lukua ei oteta
      if (/\d\s*[-–]\s*$/.test(t.slice(Math.max(0, idx - 3), idx))) continue;
      const before = t.slice(Math.max(0, idx - 40), idx), after = t.slice(end, end + 45);
      // Rakenne (label + numero) saa seisoa "mileage"-sanan jälkeen, joten ennen-tekstiä ei tarkisteta labelissa kuin takuun osalta
      if (isLabel ? /(warrant\w*|guarant\w*|powertrain|bumper|coverage|covered)\s*$/i.test(before) : ENNEN_KIELLETTY.test(before)) continue;
      if (JALKEEN_KIELLETTY.test(after.split(/[.;,\n]|\band\b/i)[0])) continue;
      let n = m[1];
      let v = hasK ? parseFloat(n.replace(",", ".")) * 1000 : /^\d{1,3}(?:[, ]\d{3})+$/.test(n) ? +n.replace(/[, ]/g, "") : parseFloat(n);
      if (!isFinite(v)) continue;
      if (/^(km|kms|kilomet)/.test(unitTxt)) v = v * KMMI;
      v = Math.round(v);
      if (v < 100 || v > 500000) continue;
      if (!isLabel && !unitTxt) continue;
      (isLabel ? labelled : found).push(v);
    }
  };
  scan(RE_LABEL, true); scan(RE_UNIT, false);
  const uniq = (a) => [...new Set(a)];
  const L = uniq(labelled), F = uniq(found);
  if (L.length === 1) return L[0];
  if (L.length > 1) return null;
  if (F.length === 1) return F[0];
  return null; // ei lukua tai epäselvä (useita eri lukuja)
}

// 4) Turvallisuus- ja lisävarusteet suomeksi. Tunnistus avainsanoilla (myyjän ilmoitus, eBay Item Specifics, MarketCheck extra, Facebookin varustelista).
const NEG = /\b(no|not|non|without|w\/o|lacks?|missing|deleted?|removed|n\/a)\W+(?:\w+\W+){0,2}$/i;
const TURVA = [
  ["ABS-jarrut", /\b(abs|anti[- ]?lock)\b/i],
  ["Ajonvakautusjärjestelmä (ESC)", /\b(esc|esp|electronic stability|stability control|stabilitrak|dsc|vsc|advancetrac|dynamic stability)\b/i],
  ["Luistonesto", /\b(traction control|asr|tcs)\b/i],
  ["Turvatyynyt", /\b(air ?bags?|srs)\b/i],
  ["Rengaspaineiden valvonta", /\b(tpms|tire pressure (monitor\w*|sensor))\b/i],
  ["Peruutuskamera", /\b(back[- ]?up cam\w*|rear[- ]?view cam\w*|reverse cam\w*|rear cam\w*|rearview monitor|rear vision camera)\b/i],
  ["360°-kamera", /\b(360[- ]?(?:degree|°)?\s*(?:camera|view|surround|monitor)|surround[- ]view|bird'?s[- ]eye (?:view|camera)|around view monitor)\b/i],
  ["Kuolleen kulman varoitin", /\bblind[- ]?spot\b/i],
  ["Kaistavahti", /\blane[- ]?(?:departure|warning|change)\b/i],
  ["Kaistallapitoavustin", /\blane[- ](?:keep\w*|centering|assist\w*|tracing)\b/i],
  ["Törmäysvaroitin", /\b(forward collision|collision warning|pre-?collision|front collision|frontal collision)\b/i],
  ["Automaattinen hätäjarrutus", /\b(automatic emergency brak\w+|auto(?:matic)? (?:emergency )?brak\w+|emergency brak\w+|\baeb\b|collision mitigation|city safety)\b/i],
  ["Mukautuva vakionopeudensäädin", /\b(adaptive cruise|dynamic radar cruise|intelligent cruise|radar cruise|distronic|stop[- ]and[- ]go cruise)\b/i],
  ["Peruutusvaroitin poikittaisliikenteelle", /\b(rear cross[- ]traffic|cross[- ]traffic alert|\brcta\b)\b/i],
  ["Pysäköintitutkat / -avustin", /\b(parking (?:sensors?|assist\w*|aid)|park(?:ing)? assist|park distance|parktronic|(?:front|rear) (?:and (?:front|rear) )?(?:parking )?sensors?)\b/i],
  ["Automaattinen hätäilmoitus kolarissa", /\b(onstar|automatic crash notification|\baacn\b|emergency assistance|sos call)\b/i],
];
const VARUSTE = [
  ["Neliveto", /\b(awd|4wd|4x4|all[- ]wheel[- ]drive|four[- ]wheel[- ]drive|xdrive|quattro|4matic|4motion)\b/i],
  ["Nahkaverhoilu", /\bleather(?!ette|[- ](?:wrapped|steering|shift|wheel|trimmed steering|covered steering))\b/i],
  ["Tekonahkaverhoilu", /\b(leatherette|vinyl seats?|sensatec|artico|mb-?tex)\b/i],
  ["Kattoluukku / panoraamakatto", /\b(sun ?roof|moon ?roof|panoramic (?:roof|sunroof|glass|moonroof)|pano(?:ramic)? ?roof|glass roof|power roof|open air roof)\b/i],
  ["Vetokoukku / hinauspaketti", /\b(tow(?:ing)? (?:package|pkg|hitch|capacity|prep\w*|mode)|trailer (?:hitch|tow\w*|package)|hitch receiver|tow hook|max trailering)\b/i],
  ["Navigointijärjestelmä", /\b(navigation|nav system|\bgps\b|navi\b)\b/i],
  ["Istuinlämmitys", /\bheated\s+(?:front\s+|rear\s+|driver\s+|passenger\s+|leather\s+|power\s+)*(?:seats?|bucket)|\bseat heat(?:er|ed|ing)s?\b|\bheated(?:\/| and | & )(?:cooled|ventilated)/i],
  ["Tuuletetut istuimet", /\b(?:ventilated|cooled|air[- ]conditioned)\s+(?:front\s+|driver\s+|leather\s+)*seats?|\bseat (?:cooling|ventilation)|\bheated and (?:cooled|ventilated)|\bheated\/(?:cooled|ventilated)/i],
  ["Ohjauspyörän lämmitys", /\bheated steering( wheel)?/i],
  ["Lämmitettävä tuulilasi", /\bheated (?:wind ?shield|windscreen)/i],
  ["LED-ajovalot", /\b(?:full[- ])?led (?:head ?lights?|headlamps?|lighting|projector|matrix)|\bmatrix led\b/i],
  ["Xenon-ajovalot", /\b(?:xenon|hid)\s+(?:head ?lights?|headlamps?|lamps?|lights?)|\bxenon\b/i],
  ["Apple CarPlay", /\bapple ?car ?play\b|\bcarplay\b/i],
  ["Android Auto", /\bandroid auto\b/i],
  ["Bluetooth", /\bbluetooth\b/i],
  ["Avaimeton käynnistys", /\b(keyless (?:entry|start|go|ignition|access)|push[- ]?button start|smart ?key|proximity key|intelligent key|comfort access)\b/i],
  ["Kaukokäynnistys", /\bremote (?:engine )?start(?:er)?\b/i],
  ["Sähköinen takaluukku", /\b(?:power|hands[- ]free|electric) (?:lift ?gate|tail ?gate|trunk)\b/i],
  ["Tuulilasinäyttö (HUD)", /\bhead[- ]?up( display)?|\bhud\b/i],
  ["Premium-äänentoisto", /\b(bose|harman|burmester|meridian|bang\s*&?\s*olufsen|b&o|mark levinson|mcintosh|jbl|bowers|premium (?:audio|sound|speakers?|stereo)|\d+[- ]speaker (?:premium|audio|sound))\b/i],
  ["Kolmas istuinrivi", /\b(?:third|3rd)[- ]row\b/i],
  ["Muistilla varustetut istuimet", /\bmemory (?:seats?|driver|settings?|function|package)/i],
  ["Sähkösäätöiset istuimet", /\bpower (?:adjustable |driver |front |passenger |heated )*seats?\b|\b\d+[- ]way power (?:driver|passenger|seat)|\bpower (?:driver|passenger)'?s? seat/i],
  ["Langaton lataus", /\bwireless (?:phone |device )?charg\w*/i],
  ["Kevytmetallivanteet", /\b(?:alloy|aluminum|forged|machined) wheels?|\balloys\b|\d\d["”]? alloy/i],
  ["Automaattinen ilmastointi", /\b(?:dual|tri|three|2|3|4|four)[- ]zone\b.{0,15}(?:climate|a\/?c|air)|\b(?:automatic|auto|dual|tri[- ]zone|multi[- ]zone) climate|\bclimate control\b/i],
  ["Sadetunnistin", /\brain[- ]?sens\w+/i],
  ["Ilmajousitus", /\bair (?:suspension|ride)|\badaptive air\b|\bquadra-?lift\b/i],
  ["Säätyvä alusta", /\b(?:adaptive|magnetic|electronic|active) (?:suspension|damp\w*|ride)|\bmagnetic ride\b|\bmagneride\b/i],
  ["Urheilupakoputkisto", /\b(?:sport|performance) exhaust\b/i],
  ["Kosketusnäyttö", /\btouch ?screen\b/i],
  ["Satelliittiradio (USA)", /\b(sirius ?xm|satellite radio|xm radio)\b/i],
  ["Urheiluistuimet", /\bsport (?:front )?seats?|\brecaro\b/i],
  ["Sähkötaittuvat peilit", /\bpower fold(?:ing)? mirrors?/i],
  ["Tunnelmavalaistus", /\bambient (?:interior )?light\w*/i],
  ["Takamatkustajien viihdejärjestelmä", /\b(?:rear (?:seat )?entertainment|dvd (?:player|system)|rear dvd)\b/i],
  ["Vakionopeudensäädin", /(?<!adaptive )(?<!radar )(?<!intelligent )(?<!dynamic )\bcruise control\b/i],
  ["Lavan suojakate / lavamuovi", /\b(tonneau|bed cover|bed ?liner|spray[- ]in bedliner)\b/i],
  ["Astinlaudat", /\b(?:running boards?|side steps?|nerf bars?|power (?:running )?boards)\b/i],
  ["Kattokiskot / kattoteline", /\broof (?:rails?|rack)\b/i],
  ["Lukitseva / rajoitetun luiston tasauspyörästö", /\b(?:locking|limited[- ]slip|e-?locker|electronic locking) (?:rear |front )?(?:differential|diff)\b|\blsd\b/i],
];
function osuu(re, hay) {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m; g.lastIndex = 0;
  while ((m = g.exec(hay))) { if (!NEG.test(hay.slice(Math.max(0, m.index - 28), m.index).split(/[\n,;.]/).pop())) return true; if (m[0].length === 0) g.lastIndex++; }
  return false;
}
// Tunnistaa varusteet rakenteisista listoista (items: merkkijonot) ja vapaasta tekstistä. Palauttaa { t: turvallisuus, v: varusteet } suomeksi.
export function luokitteleVarusteet(items, text) {
  const hay = poistaEmojit([].concat(items || []).filter((x) => typeof x === "string").join("\n") + "\n" + String(text || "")).slice(0, 40000);
  return { t: TURVA.filter(([, re]) => osuu(re, hay)).map((x) => x[0]), v: VARUSTE.filter(([, re]) => osuu(re, hay)).map((x) => x[0]) };
}
const avain = (s) => String(s).split(":")[0].trim().toLowerCase();
// Yhdistää listat (vPIC ensin) ilman kaksoiskappaleita ("Turvatyynyt: edessä" ja "Turvatyynyt" = sama)
export function yhdista(...listat) {
  const seen = new Set(), out = [];
  for (const l of listat) for (const x of l || []) { const t = poistaEmojit(String(x)); const k = avain(t); if (!t || seen.has(k)) continue; seen.add(k); out.push(t); }
  return out;
}
// vPIC-ryhmät (vin-decode.mjs equipFi: [[otsikko, [rivit]], ...]) -> { t: turvallisuus + ajoavustimet, v: valot ja mukavuus }
export function vpicListat(groups) {
  const t = [], v = [];
  for (const [name, arr] of groups || []) (/^(Turvallisuus|Ajoavustimet)$/.test(name) ? t : v).push(...arr);
  return { t, v };
}
// Auton turvallisuus- ja lisävarustelista kaikista lähteistä. src: { vpic: equipFi-ryhmät, ebay/muut valmiit { t, v }, items: merkkijonolistat, text: kuvaus }
export function varusteListat({ vpic, valmis, items, text, maxT = 24, maxV = 40 } = {}) {
  const P = vpicListat(vpic), T = luokitteleVarusteet(items, text), W = valmis || {};
  return { t: yhdista(P.t, W.t, T.t).slice(0, maxT), v: yhdista(P.v, W.v, T.v).slice(0, maxV) };
}
// Merkin yksi kirjoitusasu (2.1.2027): "RAM" ja "Ram" olivat merkkivalikossa kaksi eri merkkiä. Sama merkki eri kirjainkoolla -> aineiston yleisin muoto.
// Muuttaa vain näytettävän merkin ja otsikon, ei laskentaa. Palauttaa muutettujen autojen määrän.
export function yhtenaistaMerkit(cars) {
  const g = new Map(); let n = 0;
  for (const c of cars) if (c.make) { const u = c.make.toUpperCase(), m = g.get(u) || g.set(u, new Map()).get(u); m.set(c.make, (m.get(c.make) || 0) + 1); }
  for (const c of cars) {
    const m = c.make && g.get(c.make.toUpperCase()); if (!m || m.size < 2) continue;
    const [nimi] = [...m].sort((a, b) => b[1] - a[1])[0];
    if (nimi === c.make) continue;
    if (c.title) c.title = c.title.replace(c.make, () => nimi);
    c.make = nimi; n++;
  }
  return n;
}
