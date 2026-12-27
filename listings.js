/* Emojisuodatin (Patrik 15.12.2026): sivustolla ei näytetä emojeja eikä koristeellisia symboleja missään tekstissä. Sama lähde kuin scripts/teksti.mjs EMOJI_SRC
   (engine-test.mjs tarkistaa, että kirjaimellinen lähde on sama). Puhdistus tehdään heti datan latauksessa (myös selaimen muistissa oleva vanha versio) ja kaikessa HTML-tulosteessa (esc). */
if (!window.veloNoEmoji) {
  var VE = new RegExp("[#*0-9]\\uFE0F?\\u20E3|[\\u{1F000}-\\u{1FAFF}\\u{1FB00}-\\u{1FBFF}\\u{E0020}-\\u{E007F}\\u{2300}-\\u{23FF}\\u{2500}-\\u{27BF}\\u{2B00}-\\u{2BFF}\\uFE00-\\uFE0F\\u200D\\u20E3]|\\p{Emoji_Presentation}|(?![\\u00A9\\u00AE\\u2122])\\p{Extended_Pictographic}", "gu");
  window.veloNoEmoji = function (s) { return typeof s === "string" && s ? s.replace(VE, "").replace(/[ \t\u00a0]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim() : s; };
  window.veloCleanData = function (j) { if (j && j.cars) j.cars.forEach(function (c) { for (var k in c) if (typeof c[k] === "string") c[k] = window.veloNoEmoji(c[k]); }); return j; };
}
/* Kevyt etusivu (16.12.2026): ensin piirretään kevyt data/etusivu.json, koko data/listings.json (1,15 Mt) ladataan vasta ensimmäisen piirron jälkeen.
   Taustalämmitys (Patrik 16.12.2026, iltapäivä): veloWarm() ~400 ms ensimmäisen piirron jälkeen (requestIdleCallback), heti jos käyttäjä vie osoittimen
   tai sormen hakuun / kortteihin (pointerover, touchstart, focusin), jolloin valikot ja luvut ovat valmiina klikatessa. Säästötila (Save-Data, 2g) lämmittää vasta kosketuksesta.
   Sama lohko on kirjaimellisesti myös home-search.js:ssä (kumpi tahansa ladataan ensin). */
if (!window.veloWhenFull) { (function () {
  var q = [], on = false, SEL = ".xh .search, .xl-hb, .xl[data-mode='featured'] .car, .xl[data-mode='featured'] .sortbox";
  window.veloFullGo = function () { if (on) return; on = true; q.splice(0).forEach(function (f) { try { f(); } catch (e) {} }); };
  window.veloWhenFull = function (f) { if (on) f(); else q.push(f); };
  /* Kevyt hakuluettelo (etusivu.json -> lite): merkit ja mallit heti. veloStubs tekee siitä pelkkiä valikkoautoja (ei oikeita ilmoituksia). */
  window.veloLite = function (base) { var P = window.__veloLiteP || (window.__veloLiteP = {}); return P[base] || (P[base] = fetch(base + "data/etusivu.json?t=" + Math.floor(Date.now() / 60000)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })); };
  window.veloStubs = function (lt) { var o = [], i = 0; if (!lt || !lt.mm) return o; Object.keys(lt.mm).forEach(function (mk) { (lt.mm[mk].length ? lt.mm[mk] : [""]).forEach(function (m) { o.push({ id: "_f" + (i++), make: mk, model: m, stub: 1 }); }); });
    ["fu:fuel", "bo:body", "ge:transmission", "dr:drivetrain"].forEach(function (p) { var k = p.split(":"); (lt[k[0]] || []).forEach(function (v) { var c = { id: "_f" + (i++), make: "", model: "", stub: 1 }; c[k[1]] = v; o.push(c); }); }); return o; };
  ["pointerover", "pointerdown", "touchstart", "focusin", "input", "change", "keydown"].forEach(function (t) {
    document.addEventListener(t, function (e) { var el = e.target; if (on || !el || !el.closest) return; if (el.closest(SEL)) window.veloFullGo(); }, { capture: true, passive: true });
  });
  var wt = false;
  window.veloWarm = function () {
    if (on || wt) return; wt = true;
    var cn = navigator.connection; if (cn && (cn.saveData || /(^|-)2g$/.test(cn.effectiveType || ""))) return; /* säästötila: vasta kosketuksesta */
    var go = function () { window.veloFullGo(); };
    requestAnimationFrame(function () { setTimeout(function () { if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 1500 }); else go(); }, 400); });
  };
})(); }
/* Yhteinen datalataus: näytetään heti selaimen muistissa oleva versio, haetaan tuore taustalla (yksi haku per sivu). */
if (!window.veloLoad) window.veloLoad = function (base, cb) {
  var K = "velo-data-v2", old = null; try { localStorage.removeItem("velo-data-v1"); } catch (e) {} /* v1 = vanha muistikopio (esim. 3 204 autoa), ei koskaan enää näytetä */
  try { old = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) { old = null; }
  if (old) { window.veloCleanData(old); if (old.cars) cb(old, true); }
  if (!window.__veloP) {
    window.__veloP = fetch(base + "data/listings.json?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) { try { if (t.length < 4500000) localStorage.setItem(K, t); else localStorage.removeItem(K); } catch (e) {} /* liian iso: vanha kopio pois, ettei luku hyppää seuraavalla kerralla */ return window.veloCleanData(JSON.parse(t)); });
  }
  window.__veloP.then(function (j) { if (!old || JSON.stringify(old) !== JSON.stringify(j)) cb(window.veloCleanData(j), false); })
    .catch(function (e) { if (!old) cb(null, false, e); });
};
/* Valikko: painallus valikon oikealla puolella näkyvään sivuun sulkee valikon */
if (!window.__veloMenuOut) { window.__veloMenuOut = 1; document.addEventListener("click", function (e) {
  var c = e.target.closest ? e.target.closest(".wp-block-navigation__responsive-container.is-menu-open") : null; if (!c) return;
  if (e.target.closest("a,button")) return;
  if (e.clientX <= Math.min(window.innerWidth * 0.78, 420)) return;
  var b = c.querySelector(".wp-block-navigation__responsive-container-close"); if (b) { e.preventDefault(); b.click(); }
}, true); }
/* Velo: autoilmoitukset (lista + yksittäinen ilmoitus). Data: data/listings.json */
(function () {
  var root = document.querySelector(".xl"); if (!root) return;
  /* Lista ja ilmoitus omissa paneeleissaan: paluu ilmoituksesta listaan näyttää valmiin listan heti (ei uudelleenpiirtoa, ei kuvien välkkymistä) */
  var HOST = root, LP = null, DP = null, LDATA = null, LSIG = "";
  function pane(w) {
    if (!LP) { HOST.innerHTML = ""; LP = document.createElement("div"); DP = document.createElement("div"); LP.className = "xl-lp"; DP.className = "xl-dp"; HOST.appendChild(LP); HOST.appendChild(DP); HOST.appendChild(autodevBadge()); }
    LP.hidden = w !== "l"; DP.hidden = w !== "d"; root = w === "l" ? LP : DP;
    /* Etusivulla ilmoitus avautuu samalle sivulle: muu etusivun sisältö piiloon ilmoituksen ajaksi */
    if (MODE === "featured") document.documentElement.classList.toggle("xl-hdet", w === "d");
  }
  /* Auto.devin ilmaistason ehto (käyttöehdot 4.6): näkyvä merkki kerran jokaisessa näkymässä, linkki ilman nofollow'ta */
  function autodevBadge() {
    var p = document.createElement("p"), a = document.createElement("a"), i = document.createElement("img");
    p.className = "xl-autodev"; a.className = "autodev-badge"; a.href = "https://auto.dev"; a.target = "_blank"; a.rel = "noopener";
    i.src = "https://auto.dev/badge/powered-by-light.svg"; i.alt = "Powered by Auto.dev"; i.height = 20; i.loading = "lazy";
    a.appendChild(i); p.appendChild(a); return p;
  }
  var MODE = root.dataset.mode || "", LISTURL = root.dataset.list || "", LIMIT = +root.dataset.limit || 12;
  var base = root.dataset.base || "", tarjous = root.dataset.offer || "/kysy-lisatietoa/";
  var DATA = null, F = { make: "", fuel: "", sort: "rec", good: false };
  // Muistetaan vain järjestys, ei suodattimia (muuten kävijä näkee vain osan autoista eikä tiedä miksi)
  try { localStorage.removeItem("xl-f"); var so = localStorage.getItem("xl-sort"); if (so) F.sort = so; } catch (e) {}

  function fmt(n) { return new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 0 }).format(Math.round(n)); }
  function eur(n) { return fmt(n) + " €"; }
  function rng(a, b) { return Math.round(a) === Math.round(b) ? eur(a) : fmt(a) + " – " + fmt(b) + " €"; }
  function pc(n) { return String(n).replace(".", ",") + " %"; }
  function esc(s) { return window.veloNoEmoji(String(s == null ? "" : s)).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* Turvallinen osoite (CodeQL): vain http/https, isäntä tarkistetaan new URL():lla eikä merkkijonohaulla; palauttaa URL-olion tai null */
  function safeUrl(u) { try { var x = new URL(String(u), location.href); return x.protocol === "https:" || x.protocol === "http:" ? x : null; } catch (e) { return null; } }
  function hostIs(u, host) { var x = safeUrl(u); return !!x && x.hostname.toLowerCase() === host; }
  function nobj() { return Object.create(null); } /* avaimet datasta: ei prototyyppiä (remote property injection) */
  var CAR = '<svg viewBox="0 0 120 50" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 36v-7l10-3 14-14h44l16 14 18 2 6 8"/><path d="M6 36h108"/><circle cx="32" cy="38" r="7" fill="#EEF0F3"/><circle cx="90" cy="38" r="7" fill="#EEF0F3"/></svg>';
  try { ["https://retail.photos.vin"].forEach(function (h) { var l = document.createElement("link"); l.rel = "preconnect"; l.href = h; l.crossOrigin = ""; document.head.appendChild(l); }); } catch (e) {}
  function photo(c, tag, eka) {
    if (tag && isRare(c)) tag = tag + " · HARVINAINEN";
    /* Korttikuva valmiiksi rajattuna kuvapalvelussa: tasavärinen reunus (esim. valkoinen kehys auton ympärillä) leikataan pois
       ja kuva täyttää kortin heti ilman viivettä. Jos palvelu ei vastaa, näytetään alkuperäinen kuva. */
    var cu = coverOf(c.img);
    var img = c.img ? '<img ' + (CROPS_READY || eka ? 'src="' + esc(cardImg(cu, true)) + '"' : 'data-s="1"') + (eka ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"') + (cropOf(cu) !== undefined ? " data-cr" : "") + ' data-o="' + esc(cu) + '" data-k="' + esc(c.img) + '" alt="' + esc(altTxt(c)) + '" decoding="async" referrerpolicy="no-referrer" onload="this.classList.add(\'ok\');xlCrop(this)" onerror="xlImgErr(this)">' : CAR;
    return '<div class="ph">' + img + (tag ? '<span class="tag">' + esc(tag) + "</span>" : "") + "</div>";
  }
  window.__xlCar = CAR;
  /* Varusteet VIN-tiedoista ryhmiteltyinä (vain valmistajan vakiovarusteet) */
  function equipHtml(c) {
    var G = c.equip || [];
    if (!G.length) return "";
    /* Turvallisuus, ajoavustimet ja mukavuus samaan listaan */
    var all = []; G.forEach(function (g) { all = all.concat(g[1]); });
    G = [["Turvallisuus ja varusteet", all]];
    return '<div class="eq">' + G.map(function (g) {
      return "<div><h3>" + esc(g[0]) + "</h3><ul>" + g[1].map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>";
    }).join("") + '<p class="eqn">Varusteet valmistajan VIN-tietojen mukaan (vakiovarusteet). Lisävarusteet ja tarkka varustelu varmistetaan tarjousvaiheessa.</p></div>';
  }
  /* Turvallisuusvarusteet ja Varusteet kahtena listana (Patrik 15.12.2026). Data/x: t = turvallisuus, v = varusteet (suomeksi, yöajo tunnistaa vPIC:stä, eBayn Item Specifics:stä,
     MarketCheckistä, Facebookin varustelistasta ja ilmoitustekstistä). Jos kumpaakaan ei ole (vanha data), näytetään entinen näkymä. */
  function listBlock(h, arr) {
    var li = function (t) { return "<li>" + esc(t) + "</li>"; }, N = 12;
    if (!arr.length) return "<div><h3>" + esc(h) + '</h3><p class="eqnone">Ei tietoa ilmoituksessa.</p></div>';
    return "<div><h3>" + esc(h) + "</h3><ul>" + arr.slice(0, N).map(li).join("") + "</ul>" +
      (arr.length > N ? '<details class="more"><summary>Näytä kaikki (' + arr.length + ")</summary><ul>" + arr.slice(N).map(li).join("") + "</ul></details>" : "") + "</div>";
  }
  function listsHtml(c) {
    var T = c.safety || [], V = c.equipV || [];
    if (!T.length && !V.length) return "";
    return '<div class="eq eq2">' + listBlock("Turvallisuusvarusteet", T) + listBlock("Varusteet", V) +
      '<p class="eqn">Turvallisuusvarusteet ja varusteet perustuvat valmistajan VIN-tietoihin (vakiovarusteet) sekä myyjän ilmoitukseen. Tarkka varustelu varmistetaan ennen ostoa.</p></div>';
  }
  function origEqHtml(c) { var ex = extraHtml(c); return ex ? '<details class="eqorig"><summary>Myyjän alkuperäinen varustelista</summary>' + ex + "</details>" : ""; }
  /* Myyjän ilmoittamat varusteet, lisävarusteet ja paketit (MarketCheck). Yleisimmät termit suomeksi, muut alkuperäisinä. */
  var FI_EQ = [[/heated (front )?seats?/i, "Istuinlämmitys"], [/ventilated|cooled seats?/i, "Tuuletetut istuimet"], [/heated steering/i, "Ohjauspyörän lämmitys"],
    [/navigation/i, "Navigointijärjestelmä"], [/(moon|sun)roof|panoramic/i, "Kattoluukku / panoraamakatto"], [/leather/i, "Nahkaverhoilu"],
    [/apple carplay/i, "Apple CarPlay"], [/android auto/i, "Android Auto"], [/bluetooth/i, "Bluetooth"], [/backup camera|rear.?view camera/i, "Peruutuskamera"],
    [/360|surround view|bird.?s eye/i, "360°-kamera"], [/blind spot/i, "Kuolleen kulman varoitin"], [/adaptive cruise/i, "Mukautuva vakionopeudensäädin"],
    [/lane (keep|depart)/i, "Kaistavahti"], [/keyless|push.?button start|smart key/i, "Avaimeton käynnistys"], [/remote start/i, "Kaukokäynnistys"],
    [/power liftgate|power tailgate|hands.?free liftgate/i, "Sähköinen takaluukku"], [/heads?.?up display|hud\b/i, "Tuulilasinäyttö (HUD)"],
    [/premium (audio|sound)|bose|harman|burmester|meridian|bang|mark levinson|jbl/i, "Premium-äänentoisto"], [/third row|3rd row/i, "Kolmas istuinrivi"],
    [/tow(ing)? (package|hitch)|trailer hitch/i, "Vetokoukku / hinauspaketti"], [/memory seat/i, "Muistilla varustetut istuimet"],
    [/power (front )?seats?|power driver seat/i, "Sähkösäätöiset istuimet"], [/wireless (phone )?charg/i, "Langaton puhelimen lataus"],
    [/parking (sensor|assist)|park assist/i, "Pysäköintitutkat"], [/xenon|led headl/i, "LED-/Xenon-ajovalot"], [/alloy wheels/i, "Kevytmetallivanteet"],
    [/all.?wheel drive|\bawd\b|4wd|four.?wheel/i, "Neliveto"], [/climate control|dual.?zone|tri.?zone|automatic climate/i, "Automaattinen ilmastointi"],
    [/rain.?sensing/i, "Sadetunnistin"], [/air suspension/i, "Ilmajousitus"], [/magnetic ride|adaptive suspension/i, "Säätyvä alusta"],
    [/performance exhaust/i, "Urheilupakoputkisto"], [/z51/i, "Z51-suorituskykypaketti"], [/premium speakers/i, "Premium-kaiuttimet"],
    [/satellite radio/i, "Satelliittiradio (USA)"], [/touch ?screen/i, "Kosketusnäyttö"], [/steering wheel controls/i, "Ohjauspyörän säätimet"],
    [/upgraded tire/i, "Paremmat renkaat"], [/upgrade(d)? paint|premium paint|metallic paint/i, "Erikoismaali"], [/advanced headlight|adaptive headl/i, "Mukautuvat ajovalot"],
    [/sport seats?/i, "Urheiluistuimet"], [/sport package/i, "Urheilupaketti"], [/cold weather/i, "Talvipaketti"], [/power folding mirrors?/i, "Sähkötaittuvat peilit"],
    [/ambient lighting/i, "Tunnelmavalaistus"], [/rear entertainment/i, "Takamatkustajien viihdejärjestelmä"], [/carbon fiber/i, "Hiilikuituosat"]];
  function fiEq(t) { for (var i = 0; i < FI_EQ.length; i++) if (FI_EQ[i][0].test(t)) return FI_EQ[i][1]; return t; }
  /* Myyjien varustelistat ovat pitkiä mainostekstejä: lyhennetään ensimmäiseen lauseeseen ja pudotetaan sulkeissa olevat ehdot */
  function shortEq(t) {
    t = String(t).replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
    t = t.split(/\.\s|;\s/)[0];
    if (t.length > 80) t = t.split(/,\s/)[0];
    if (t.length > 90) t = t.slice(0, 87).replace(/\s\S*$/, "") + "…";
    return t.replace(/\.$/, "");
  }
  function uniq(a) { var seen = nobj(), out = []; a.forEach(function (t) { var k = t.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(t); } }); return out; }
  function extraHtml(c) {
    var e = c.extra; if (!e) return "";
    /* tehtaan lyhyet optiokoodit (esim. GM:n "J6N") eivät kerro asiakkaalle mitään: näytetään vain tunnetut */
    var CODE = { Z51: "Z51-suorituskykypaketti", Z06: "Z06", ZR1: "ZR1", "1SS": "1SS-varustetaso", "2SS": "2SS-varustetaso", "3LT": "3LT-varustetaso", "2LT": "2LT-varustetaso" };
    var cl = function (a) { return uniq((a || []).map(function (t) { t = String(t); return /^[A-Z0-9]{2,4}$/.test(t) ? (CODE[t] || "") : t; }).map(shortEq).filter(function (t) { return t.length > 2 && t !== "[object Object]" && !/see dealer|terms apply|subscription|trial/i.test(t); }).map(fiEq)); };
    var G = [["Lisävarusteet ja paketit", cl((e.p || []).concat(e.h || []))], ["Lisävarusteet (myyjän ilmoitus)", cl(e.o)], ["Varusteet (myyjän ilmoitus)", cl(e.f)]]
      .filter(function (g) { return g[1].length; });
    if (!G.length) return "";
    return '<div class="eq eqx">' + G.map(function (g) {
      var li = function (t) { return "<li>" + esc(t) + "</li>"; }, N = 12;
      return "<div><h3>" + esc(g[0]) + "</h3><ul>" + g[1].slice(0, N).map(li).join("") + "</ul>" +
        (g[1].length > N ? '<details class="more"><summary>Näytä kaikki (' + g[1].length + ")</summary><ul>" + g[1].slice(N).map(li).join("") + "</ul></details>" : "") + "</div>";
    }).join("") + '<p class="eqn">Lisävarusteet myyjän ilmoituksesta. Varmistetaan ennen ostoa.</p></div>';
  }
  /* Kuvat haetaan suoraan myyjän palvelimelta (nopea, 0,1 – 1 s). Kuvapalvelu (weserv) on vain varalla: sen ensimmäinen haku kestää usein 3 – 10 s. */
  function wsv(u, w, q) { return "https://images.weserv.nl/?url=" + encodeURIComponent(u) + "&w=" + w + "&h=" + w + "&fit=inside&output=jpg&q=" + q; }
  window.xlCrop = function (im) {
    try {
      var u = im.getAttribute("data-o"), v = cropOf(u), nw = im.naturalWidth, nh = im.naturalHeight;
      if (!Array.isArray(v) || !nw || !nh) return;
      if (String(im.src).indexOf("/s-l500.") > -1 && cropScales(v)) { var k = nw / v[2]; v = [0, v[1] * k, nw, v[3] * k]; }
      im.style.objectViewBox = "inset(" + (v[1] / nh * 100).toFixed(2) + "% " + Math.max(0, (nw - v[0] - v[2]) / nw * 100).toFixed(2) + "% " + Math.max(0, (nh - v[1] - v[3]) / nh * 100).toFixed(2) + "% " + (v[0] / nw * 100).toFixed(2) + "%)";
    } catch (e) {}
  };
  /* Nopeus (15.12.2026): kortin kuva haetaan pienempänä samalla näytetyllä koolla (eBay s-l1600 -> s-l500 (16.12.2026, aiemmin s-l800)). Rajattu kuva pidetään alkuperäisenä, koska rajaus on laskettu sen pikseleistä. Virheessä xlImgErr palaa alkuperäiseen. Avattu ilmoitus ja galleria käyttävät edelleen täyttä kuvaa. */
  /* Rajaus voidaan skaalata pienempään kuvaan vain, kun se ei leikkaa sivuilta (x = 0 ja leveys = eBayn vakioleveys): silloin kerroin = ladatun leveys / rajauksen leveys (S-15, 25.12.2026). */
  function cropScales(v) { return v[0] === 0 && [640, 800, 1024, 1280, 1600].indexOf(v[2]) > -1; }
  /* Selattavan kortin kuvat (ei rajausta): eBay aina s-l500 */
  function smallImg(u) { return typeof u === "string" && hostIs(u, "i.ebayimg.com") ? u.replace(/\/s-l1600\.(jpg|jpeg|png|webp)/i, "/s-l500.$1") : u; }
  function cardImg(u, cr) {
    var v = cropOf(u);
    if (typeof u === "string" && hostIs(u, "i.ebayimg.com") && (!Array.isArray(v) || cropScales(v))) return u.replace(/\/s-l1600\.(jpg|jpeg|png|webp)/i, "/s-l500.$1");
    return u;
  }
  function cardImgOld(u, cr) {
    /* Korttikuva: jos kuvalle on laskettu oma rajaus (autoliikkeen teksti, logo tai numero reunassa), rajataan se pois */
    var v = cr ? cropOf(u) : undefined;
    if (v) return "https://images.weserv.nl/?url=" + encodeURIComponent(u) + "&cx=" + v[0] + "&cy=" + v[1] + "&cw=" + v[2] + "&ch=" + v[3] + "&precrop=true&w=480&h=360&fit=cover&output=jpg&q=80";
    return "https://images.weserv.nl/?url=" + encodeURIComponent(u) + "&trim=12&w=480&h=360&fit=contain&cbg=ffffff&output=jpg&q=80";
  }
  /* Kuvakohtaiset rajaukset (data/crops.json, lasketaan GitHubissa tekstintunnistuksella). Puuttuva = yleinen reunarajaus. */
  var CROPS = null, CROPS_READY = false;
  function cropsDone() {
    if (CROPS_READY) return; CROPS_READY = true;
    Array.prototype.forEach.call(document.querySelectorAll(".xl .car .ph img[data-s]"), function (im) {
      var u = im.getAttribute("data-o"); im.removeAttribute("data-s");
      if (cropOf(u) !== undefined) im.setAttribute("data-cr", "");
      im.src = cardImg(u, true);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".xl .car .ph img[data-o]"), function (im) { if (im.complete && im.naturalWidth) window.xlCrop(im); });
  }
  setTimeout(cropsDone, 1500);
  function cropOf(u) { return CROPS && Object.prototype.hasOwnProperty.call(CROPS, u) ? CROPS[u] : undefined; }
  try {
    fetch(base + "data/crops.json?t=" + Math.floor(Date.now() / 3600000)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) { cropsDone(); return; } CROPS = j; cropsDone();
      Array.prototype.forEach.call(document.querySelectorAll(".xl .car .ph img[data-o]"), function (im) {
        var u = im.getAttribute("data-o"); if (cropOf(u) === undefined) return;
        im.setAttribute("data-cr", ""); im.src = cardImg(u, true);
      });
    }).catch(function () { cropsDone(); });
  } catch (e) { cropsDone(); }
  /* Kortin kansikuva (data/covers.json, valitaan GitHubissa kuvantunnistuksella): jos ilmoituksen 1. kuva on moottoritila,
     sisätila tai muu kuin auto ulkoa, kortissa näytetään ensimmäinen kuva, jossa auto näkyy ulkoa. Muistissa, ettei kuva vaihdu silmien edessä. */
  var COV = null, KCOV = "velo-cov-v1";
  try { COV = JSON.parse(localStorage.getItem(KCOV) || "null"); } catch (e) { COV = null; }
  function coverOf(u) { return u && COV && COV[u] ? COV[u] : u; }
  try {
    fetch(base + "data/covers.json?t=" + Math.floor(Date.now() / 3600000)).then(function (r) { return r.ok ? r.text() : null; }).then(function (t) {
      if (!t) return; var j = JSON.parse(t); COV = j;
      try { localStorage.setItem(KCOV, t); } catch (e) {}
      Array.prototype.forEach.call(document.querySelectorAll(".xl .car .ph img[data-k]"), function (im) {
        var u = coverOf(im.getAttribute("data-k")); if (u === im.getAttribute("data-o")) return;
        im.setAttribute("data-o", u); im.classList.remove("ok");
        if (cropOf(u) !== undefined) im.setAttribute("data-cr", ""); else im.removeAttribute("data-cr");
        im.src = cardImg(u, true);
      });
    }).catch(function () {});
  } catch (e) {}
  /* Pieni esikatselukuva (kuvapalvelu pienentää ja pakkaa): pikkukuvat ja pääkuvan heti näkyvä esiversio */
  function thumbImg(u) { return "https://images.weserv.nl/?url=" + encodeURIComponent(u) + "&w=220&h=165&fit=cover&output=jpg&q=70"; }
  window.xlImgErr = function (im) {
    var o = im.getAttribute("data-o");
    if (o && !im.__w0 && String(im.src).indexOf("/s-l500.") > -1) { im.__w0 = 1; im.src = o; return; }
    if (o && !im.__w) { im.__w = 1; im.style.objectViewBox = ""; im.src = wsv(o, 640, 82); return; }
    /* Pääkuva ei lataudu (403/404, vanhentunut osoite): kokeillaan auton seuraavia kuvaosoitteita, ja jos mikään ei toimi,
       näytetään selkokielinen paikkakortti rikkinäisen kuvakkeen sijaan (Patrik 15.12.2026) */
    var key = im.getAttribute("data-k"), car = key && DATA && DATA.cars ? DATA.cars.filter(function (x) { return x.img === key; })[0] : null;
    var next = function () {
      var pl = (car && car.photoList) || [], i = im.__ni || 1;
      while (i < pl.length && i < 5 && (pl[i] === key || pl[i] === im.getAttribute("data-o"))) i++;
      if (i < pl.length && i < 5) { im.__ni = i + 1; im.__w = 0; im.__w0 = 0; im.setAttribute("data-o", pl[i]); im.removeAttribute("data-cr"); im.style.objectViewBox = ""; im.src = pl[i]; return true; }
      return false;
    };
    if (car && !car._x && !im.__lx && typeof loadX === "function") { im.__lx = 1; loadX(car).then(function () { if (!next()) window.xlImgGone(im); }, function () { window.xlImgGone(im); }); return; }
    if (next()) return;
    window.xlImgGone(im);
  };
  window.xlImgGone = function (im) {
    if (!im.parentNode) return;
    im.replaceWith(document.createRange().createContextualFragment('<div class="xl-exp" role="img" aria-label="Kuva vanhentunut"><div class="xl-expi">' + window.__xlCar + '</div><p>Kuva vanhentunut – katso alkuperäinen ilmoitus</p></div>'));
  };
  var CONFP = { korkea: "Tarkka hinta-arvio", keskitaso: "Kohtalaisen tarkka hinta-arvio", matala: "Epätarkka hinta-arvio" };
  var CONF = { korkea: "Tarkka arvio", keskitaso: "Kohtalainen tarkkuus", matala: "Epävarma arvio" };
  // Tarkkuus = kuinka tarkasti lopullinen autovero tiedetään: autoveron vaihteluväli prosentteina autoveroarviosta
  function taxAcc(c) {
    var t = (c.rows && c.rows.tax) || [0, 0], avg = (c.autovero && c.autovero.avg) || 0;
    var pct = avg > 0 ? Math.max(0, (t[1] - t[0]) / 2) / avg * 100 : 0;
    return { pct: pct, cls: pct <= 10 ? "korkea" : pct <= 30 ? "keskitaso" : "matala" };
  }
  function exact(c) { return taxAcc(c).cls === "korkea"; }
  /* Hinta-arvion tarkkuus: taso arvion luotettavuudesta (korkea = HIGH, keskitaso = MEDIUM, matala = ESTIMATED, ks. tools/valuation.mjs)
     ja montako prosenttia loppuhinta voi heittää = kokonaishinnan haarukan puolikas keskihinnasta */
  function priceAcc(c) {
    var t = c.total || {}, lo = +t.lo || 0, hi = +t.hi || 0, mid = (lo + hi) / 2;
    var pct = mid > 0 ? Math.max(1, Math.round((hi - lo) / 2 / mid * 100)) : 0;
    /* Merkintä seuraa näytettyä heittoprosenttia (ennen datan confidence ohitti sen: ±5 % saattoi näkyä epätarkkana ja ±10 % kohtalaisena) */
    var cls = pct <= 5 ? "korkea" : pct <= 10 ? "keskitaso" : "matala";
    return { pct: pct, cls: cls };
  }
  function conf(c) {
    var a = priceAcc(c);
    return '<span class="conf ' + a.cls + '" title="Kuinka tarkasti auton loppuhinta tiedetään"><i></i>' + CONFP[a.cls] + "<br>Loppuhinta voi heittää ±" + a.pct + "\u00a0%</span>";
  }
  var SHOW_SAVE = false; /* vihreä "halvempi"-laatikko pois toistaiseksi; true palauttaa sen */
  function saveBadge(c, full) {
    var kS = full ? " kuin Suomessa" : "";
    /* Harvinaiset: ei sinistä kpl-laatikkoa eikä punaista kalliimpi-merkintää (kpl-määrä näkyy rivinä kuten muillakin) */
    if (isRare(c)) return SHOW_SAVE && c.saving > 0 ? '<span class="sv g">' + eur(c.saving) + " halvempi" + kS + "</span>" : "";
    if (c.saving == null) return '<span class="sv n">Ei vertailukohtaa Suomessa</span>';
    return c.saving > 0 ? (SHOW_SAVE ? '<span class="sv g">' + eur(c.saving) + " halvempi" + kS + "</span>" : "") : ""; /* kalliimpi-merkintää ei näytetä */
  }
  function origin(c) { return (c.country === "CA" || /^(ON|QC|BC|AB)$/.test(c.state || "") ? "KANADA" : "USA") + (c.state ? " · " + c.state : ""); }

  var QCAN = false; /* true = merkki/malli tuli osoitteesta: kirjainkoko korjataan datan mukaiseksi kerran (valitsimen korostus) */
  var TXT = ["q", "make", "model", "trim", "body", "fuel", "gear", "drive", "loc", "color", "doors", "steer", "vcl", "seller"], NUM = ["pmin", "pmax", "ymin", "ymax", "kmin", "kmax", "dmin", "dmax", "hpmin", "hpmax", "co2max", "smin", "cmax", "emax", "rmin", "mmax"], EXTRA = ["trim", "body", "gear", "drive", "loc", "color", "seller", "pmin", "pmax", "ymin", "ymax", "kmin", "kmax", "dmin", "dmax"], TECH = ["vcl", "steer", "hpmin", "hpmax", "co2max", "smin", "doors", "cmax", "emax", "rmin", "mmax"], OPEN = false;
  // tekninen arvo ilmoituksen teknisistä tiedoista; vaihteluvälistä keskiarvo
  function massKg(c) { var s = (c.spec || []).filter(function (x) { return x[0] === "Omamassa (valmistaja)"; })[0]; if (!s) return null; var n = parseInt(String(s[1]).replace(/[\s\u00a0]/g, ""), 10); return isNaN(n) ? null : n; }
  function sv(c, key) { var s = (c.spec || []).filter(function (x) { return x[0] === key; })[0]; if (!s) return null; var m = String(s[1]).match(/\d+(?:,\d+)?/g); if (!m) return null; var a = m.slice(0, 2).map(function (x) { return parseFloat(x.replace(",", ".")); }); return /–/.test(s[1]) ? (a[0] + a[1]) / 2 : a[0]; }
  function fuelCons(c) { return c.fuel === "Sähkö" ? null : sv(c, "Keskikulutus (EPA)"); }
  function evCons(c) { return c.fuel === "Sähkö" ? sv(c, "Keskikulutus (EPA)") : null; }
  function steerOf(c) { var s = String(c.steering || "").toLowerCase(); if (/right|oikea|rhd/.test(s)) return "Oikealta ohjattava"; if (/left|vasen|lhd/.test(s)) return "Vasemmalta ohjattava"; return /^(JP|GB|UK|IE|AU|NZ)$/.test(c.country || "") ? "Oikealta ohjattava" : "Vasemmalta ohjattava"; }
  /* Myyjän tyyppi: MarketCheck ja auto.dev ovat autoliikkeiden ilmoituksia, Facebookissa myyjä kerrotaan ilmoituksessa. Huutokauppa on tulossa. */
  var SELLER_SOON = "Huutokauppa (tulossa pian)";
  function sellerOf(c) { if (c.fb) return c.fb.seller === "private" ? "Yksityinen myyjä" : c.fb.seller === "dealer" ? "Autoliike" : ""; return "Autoliike"; }
  function doorsOf(c) { var d = sv(c, "Ovet"); return d ? String(d) : ""; }
  function modelName(c) { return /^\d/.test(c.model || "") ? c.make + " " + c.model : c.model || ""; }
  function driveFi(d) { return ({ AWD: "Neliveto", "4WD": "Neliveto", FWD: "Etuveto", RWD: "Takaveto" })[d] || ""; }
  function locFi(c) { var k = String(c.country || "").toUpperCase(); if (!k) k = /^(ON|QC|BC|AB|MB|SK|NS|NB|PE|NL)$/.test(c.state || "") ? "CA" : (c.state ? "US" : ""); return ({ US: "Yhdysvallat", CA: "Kanada", JP: "Japani", CN: "Kiina", DE: "Saksa", SE: "Ruotsi", GB: "Iso-Britannia", UK: "Iso-Britannia", NL: "Alankomaat", BE: "Belgia", FR: "Ranska", IT: "Italia", ES: "Espanja", AT: "Itävalta", DK: "Tanska", NO: "Norja", PL: "Puola", EE: "Viro", KR: "Etelä-Korea", AE: "Arabiemiirikunnat" })[k] || k; }
  function colorFi(s) {
    s = String(s || "").toLowerCase(); if (!s || /unspec|unknown|other/.test(s)) return "";
    var T = [["black", "Musta"], ["white", "Valkoinen"], ["pearl", "Valkoinen"], ["gray", "Harmaa"], ["grey", "Harmaa"], ["silver", "Hopea"], ["blue", "Sininen"], ["navy", "Sininen"], ["red", "Punainen"], ["green", "Vihreä"], ["brown", "Ruskea"], ["beige", "Beige"], ["yellow", "Keltainen"], ["orange", "Oranssi"], ["purple", "Violetti"], ["gold", "Kulta"]];
    for (var i = 0; i < T.length; i++) if (s.indexOf(T[i][0]) >= 0) return T[i][1];
    return "Muu";
  }
  function displ(c) {
    var m = /(\d+(?:[.,]\d+)?)\s*L\b/i.exec(c.engine || "");
    if (!m) { var s = (c.spec || []).filter(function (x) { return x[0] === "Moottori"; })[0]; m = s ? /(\d+(?:,\d+)?)\s*l\b/.exec(s[1]) : null; }
    return m ? parseFloat(m[1].replace(",", ".")) : null;
  }
  function num(s) { s = String(s == null ? "" : s).replace(/\s/g, "").replace(",", "."); var n = parseFloat(s.replace(/[^\d.]/g, "")); return isNaN(n) ? null : n; }
  /* Hakuryhmä: avoautot kuuluvat Sedan-ryhmään (ilmoituksessa näkyy edelleen oikea korimalli) */
  /* Rekisteröintiluokat (c.vcl, vain pickupeilla useampi): suodattimen nimet ilman pilkkuja */
  var VCLF = { M1: "Henkilöauto (M1)", N1_REDUCED: "Pakettiauto (N1 alennettu vero)", N2: "Kuorma-auto (N2 autovero 0 €)" };
  function vclList(c) { return (c.vcl || ["M1"]).map(function (k) { return VCLF[k] || k; }); }
  function vclOf(c) { return vclList(c).join(" / "); }
  function vclCount(O, cars) { O.vcl = nobj(); cars.forEach(function (c) { if (pass(c, "vcl")) vclList(c).forEach(function (x) { O.vcl[x] = (O.vcl[x] || 0) + 1; }); }); }
  function bodyOf(c) { return c.body === "Avoauto" ? "Sedan" : c.body; }
  function hay(c) { return [c.title, c.make, c.model, c.trim, c.body, c.fuel, c.engine, c.color, colorFi(c.color), c.city, locFi(c), driveFi(c.drivetrain), gear(c.transmission)].concat((c.spec || []).map(function (x) { return x[1]; })).join(" ").toLowerCase(); }
  function words(c, q) { q = String(q || "").trim().toLowerCase(); if (!q) return true; var h = hay(c); return q.split(/\s+/).every(function (w) { return h.indexOf(w) >= 0; }); }
  function inR(v, lo, hi) { lo = num(lo); hi = num(hi); if (lo == null) { if (hi == null) return true; } if (v == null) return true; /* puuttuva tieto ei piilota autoa */ if (lo != null) { if (v < lo) return false; } if (hi != null) { if (v > hi) return false; } return true; }
  function pass(c, skip) {
    /* Laiska laskenta (16.12.2026, nopeus): arvo (esim. tekniset tiedot spec-taulukosta) lasketaan vain, kun sen suodatin on valittu.
       Tulos on täsmälleen sama kuin ennen: tyhjä tekstisuodatin ja tyhjä vaihteluväli hyväksyvät aina. Koko datan ensimmäinen piirto ~5 s -> alle 1 s hidastetulla puhelimella. */
    var t = function (k, f) { if (k === skip || !String(F[k] || "").trim()) return true; var val = f(); return !val ? (k !== "make" && k !== "model") : match(val, F[k], k); }; /* puuttuva tieto ei piilota autoa, paitsi valitulla merkillä tai mallilla (Maserati-haku ei saa tuoda merkittömiä Ferrareita, Patrik 16.12.2026) */
    var r = function (lo, hi, f) { if ((lo == null || lo === "") && (hi == null || hi === "")) return true; return (num(lo) == null && num(hi) == null) || inR(f(), lo, hi); };
    return words(c, F.q) && t("make", function () { return c.make; }) && t("model", function () { return modelName(c); }) && t("trim", function () { return c.trim; }) && t("body", function () { return bodyOf(c); }) && t("fuel", function () { return c.fuel; }) && t("gear", function () { return gear(c.transmission); }) && t("drive", function () { return driveFi(c.drivetrain); }) && t("loc", function () { return locFi(c); }) && t("color", function () { return colorFi(c.color); }) && t("doors", function () { return doorsOf(c); }) && t("steer", function () { return steerOf(c); }) && t("seller", function () { return sellerOf(c); }) && t("vcl", function () { return vclOf(c); }) &&
      r(F.pmin, F.pmax, function () { return c.total && c.total.mid; }) && r(F.ymin, F.ymax, function () { return c.year; }) && r(F.kmin, F.kmax, function () { return c.km; }) && r(F.dmin, F.dmax, function () { return displ(c); }) &&
      r(F.hpmin, F.hpmax, function () { return c.hp ? hvHp(c.hp) : null; }) && r(null, F.co2max, function () { return sv(c, "CO₂ (EPA)"); }) && r(F.smin, null, function () { return sv(c, "Istumapaikat"); }) && r(null, F.cmax, function () { return fuelCons(c); }) && r(null, F.mmax, function () { return massKg(c); }) && r(null, F.emax, function () { return evCons(c); }) && r(F.rmin, null, function () { return sv(c, "Toimintamatka (EPA)"); }) &&
      (skip === "good" || !F.good || ok(c)) && (skip === "rare" || !F.rare || isRare(c)) && (skip === "fav" || !F.fav || isFav(c.id));
  }
  var SV = function (c) { return c.saving == null ? -1e9 : c.saving; };
  var HT = function (c) { return Math.round(taxAcc(c).pct * 10); };
  var S = { save: function (a, b) { return (HT(a) - HT(b)) || SV(b) - SV(a); }, saveonly: function (a, b) { return SV(b) - SV(a); }, rare: function (a, b) { return (a.fleet || 0) - (b.fleet || 0) || SV(b) - SV(a); }, low: function (a, b) { return a.total.mid - b.total.mid; }, high: function (a, b) { return b.total.mid - a.total.mid; }, new: function (a, b) { return b.year - a.year || a.km - b.km; }, old: function (a, b) { return a.year - b.year || a.km - b.km; }, km: function (a, b) { return a.km - b.km; }, kmhi: function (a, b) { return (b.km || 0) - (a.km || 0); } };
  var EXO = /ferrari|lamborghini|mclaren|porsche|aston martin|bentley|rolls|maserati|lotus|bugatti|maybach|lucid|genesis|polestar|rivian/i;
  var SPEC = /corvette|mustang (shelby|gt500|gt350|mach|bullitt)|camaro (zl1|ss|z28)|hellcat|demon|redeye|srt|viper|gt-?r\b|supra|amg|\bm[2-8]\b|\brs ?[3-7q]\b|raptor|trx|bronco|g-?class|g 63|defender|land cruiser|plaid|cybertruck|taycan|911|cayman|boxster|panamera|type r|\bsti\b|nsx|lc ?500|rc ?f\b|cadillac .*-v|escalade-v|ct[4-6]-v/i;
  function popScore(c) {
    if (c.lowPrice) return -1e9;
    var t = [c.make, c.model, c.trim].join(" "), s = Math.max(0, c.saving || 0);
    if (EXO.test(c.make || "")) s += 60000;
    if (SPEC.test(t)) s += 25000;
    if (isRare(c)) s += 15000;
    if ((c.total && c.total.mid || 0) > 60000) s += 8000;
    return s;
  }
  function recScore(c) {
    if (c.lowPrice) return -1e9;
    var cf = c.confidence === "korkea" ? 1 : c.confidence === "keskitaso" ? .8 : .55, s = (c.saving > 0 ? Math.min(c.saving, 30000) : 0) * cf;
    if ((+c.photos || 1) >= 8) s += 4000;
    if (c.confidence === "korkea") s += 3000;
    if (!c.noCompare) s += 2000;
    return s;
  }
  /* Suositeltu: sama merkki ja malli eivät saa tulla peräkkäin; valitaan järjestyksessä seuraava, joka eroaa kahdesta viimeisestä */
  function mixMakes(v) {
    var rest = v.slice(), out = [];
    while (rest.length) {
      var pick = -1, alt = -1, a = out[out.length - 1], b = out[out.length - 2];
      for (var i = 0, lim = Math.min(rest.length, 80); i < lim; i++) {
        var c = rest[i];
        if (!a) { pick = 0; break; }
        if (c.make !== a.make && c.model !== a.model && (!b || c.make !== b.make)) { pick = i; break; }
        if (alt < 0 && c.make !== a.make) alt = i;
      }
      if (pick < 0) pick = alt >= 0 ? alt : 0;
      out.push(rest.splice(pick, 1)[0]);
    }
    return out;
  }
  S.pop = function (a, b) { return popScore(b) - popScore(a); };
  S.rec = function (a, b) { return recScore(b) - recScore(a); };
  var SORTOPTS = '<option value="rec">Suositeltu</option><option value="pop">Katsotuimmat</option><option value="save">Tarkin hinta-arvio ensin</option><option value="saveonly">Suurin säästö</option><option value="rare">Harvinaisin Suomessa</option><option value="low">Halvin ensin</option><option value="high">Kallein ensin</option><option value="new">Uusin ensin</option><option value="old">Vanhin ensin</option><option value="km">Vähiten ajettu</option><option value="kmhi">Eniten ajettu</option>';
  /* Autolista sivuttain: 48 korttia sivulla, sivunumerot (1, 2, 3 …) listan alla. Sivun vaihto piirtää uudet kortit
     ja vierittää listan alkuun. Sivunumero muistetaan, jotta paluu ilmoituksesta palaa samalle sivulle. */
  var PAGE = 48, PG = 1, lastSig = "", LASTV = [], SHK = "velo-page:" + location.pathname + location.search;
  try { var ss0 = +sessionStorage.getItem(SHK); if (ss0 > 1) PG = ss0; } catch (e) {}
  function pages(v) { return Math.max(1, Math.ceil(v.length / PAGE)); }
  function pageSlice(v) { if (PG > pages(v)) PG = pages(v); return v.slice((PG - 1) * PAGE, PG * PAGE); }
  function pager(v) {
    var n = pages(v); if (n < 2) return "";
    var L = [], i, last = 0;
    for (i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - PG) <= 2) { if (last && i - last > 1) L.push('<span class="pgg">…</span>'); L.push(i === PG ? '<b class="pgn on" aria-current="page">' + i + "</b>" : '<button type="button" class="pgn" data-pg="' + i + '">' + i + "</button>"); last = i; }
    return '<nav class="pager" id="xl-pager" aria-label="Sivut">' +
      (PG > 1 ? '<button type="button" class="pgs" data-pg="' + (PG - 1) + '" aria-label="Edellinen sivu">‹ Edellinen</button>' : "") + L.join("") +
      (PG < n ? '<button type="button" class="pgs" data-pg="' + (PG + 1) + '" aria-label="Seuraava sivu">Seuraava ›</button>' : "") + "</nav>";
  }
  function goPage(p) {
    var g = root.querySelector(".grid"), nv = root.querySelector("#xl-pager"); if (!g) return;
    PG = Math.max(1, Math.min(pages(LASTV), p));
    try { sessionStorage.setItem(SHK, String(PG)); } catch (e) {}
    g.innerHTML = pageSlice(LASTV).map(card).join("");
    if (nv) nv.outerHTML = pager(LASTV);
    bindMore();
    var y = g.getBoundingClientRect().top + (window.pageYOffset || 0) - 90;
    window.scrollTo(0, Math.max(0, y));
  }
  function bindMore() {
    var nv = root.querySelector("#xl-pager"); if (!nv) return;
    nv.addEventListener("click", function (e) { var t = e.target.closest ? e.target.closest("[data-pg]") : null; if (t) goPage(+t.getAttribute("data-pg")); });
  }
  /* Puhelin: hakuehdot toimivat Nettiauton tapaan. Jokainen rivi näyttää nimen vasemmalla ja valinnan oikealla,
     ja painallus avaa koko ruudun valintasivun (takaisin, otsikko, OK; "Ei väliä" ja kytkimet).
     Merkki & Malli: merkin nimen painallus avaa sen mallit; valinnan jälkeen rivit Merkki ja Malli erikseen. */
  var LASTO = null, CUR_RT = null, HB = null;
  /* Etusivu (puhelin): sama hakuvalikko kuin Autot-sivulla; Hae vie Autot-sivulle valinnoilla */
  function homeUrl() {
    var u = new URLSearchParams();
    TXT.concat(NUM).forEach(function (k) { if (F[k]) u.set(k, F[k]); });
    if (F.good) u.set("good", "1"); if (F.rare) u.set("rare", "1"); if (F.fav) u.set("fav", "1");
    var q = u.toString(); return LISTURL + (q ? (LISTURL.indexOf("?") >= 0 ? "&" : "?") + q : "");
  }
  /* Etusivun korimallikuvakkeet näyttävät samat korimallit kuin valikon Korimalli-valinta */
  function syncTypes() {
    var bs = document.querySelectorAll(".xh .search .type"), sel = pkSplit(F.body).map(function (x) { return x.toLowerCase(); });
    Array.prototype.forEach.call(bs, function (b) { var t = b.textContent.trim().toLowerCase(); if (t === "viisto") t = "viistoperä"; var on = sel.some(function (x) { return x === t || x.indexOf(t) === 0; }); b.setAttribute("aria-pressed", on ? "true" : "false"); });
  }
  /* Etusivu: pikahaku heti "Auto ulkomailta" -osion alla. Välilehti (USA / tulossa), Merkki ja Malli, iso Etsi auto -painike. */
  var VQ = null;
  function quickSync() {
    if (!VQ) return;
    var mk = pkSplit(F.make), md = pkSplit(F.model);
    VQ.querySelector('[data-q="mk"] .vq-v').textContent = mk.length ? mk.join(", ") : "Valitse merkki…";
    VQ.querySelector('[data-q="md"] .vq-v').textContent = md.length ? md.join(", ") : (mk.length ? "Kaikki mallit" : "Valitse ensin merkki");
    VQ.querySelector('[data-q="mk"]').classList.toggle("set", mk.length > 0);
    VQ.querySelector('[data-q="md"]').classList.toggle("set", md.length > 0);
    VQ.querySelector('[data-q="md"]').disabled = !mk.length;
    var b = VQ.querySelector(".vq-go"), n = LASTV ? LASTV.length : 0;
    b.textContent = mk.length ? "Etsi autot (" + n + ")" : "Etsi auto";
  }
  function quickSearch() {
    if (VQ) return;
    var hero = document.querySelector(".xh .hero"); if (!hero) return;
    var q = document.createElement("section"); q.className = "vq"; q.setAttribute("aria-label", "Pikahaku");
    q.innerHTML = '<div class="vq-tabs" role="tablist"><button type="button" role="tab" class="vq-t on" aria-selected="true">Myynnissä nyt</button><button type="button" role="tab" class="vq-t" aria-selected="false" data-soon>Huutokauppa<small class="vq-sb">Tulossa pian</small></button></div>' +
      '<div class="vq-card" hidden><p class="vq-soon" hidden>Huutokauppa-autot ovat tulossa pian. Siihen asti voit hakea Myynnissä nyt -autoja.</p>' +
      '<button type="button" class="vq-f" data-q="mk"><span class="vq-l">Merkki</span><span class="vq-v">Valitse merkki…</span></button>' +
      '<button type="button" class="vq-f" data-q="md"><span class="vq-l">Malli</span><span class="vq-v">Valitse ensin merkki</span></button>' +
      '<button type="button" class="vq-go">Etsi auto</button></div>';
    hero.parentNode.insertBefore(q, hero.nextSibling);
    VQ = q;
    q.querySelector('[data-q="mk"]').addEventListener("click", function () { pkMake(); });
    q.querySelector('[data-q="md"]').addEventListener("click", function () { var mk = pkSplit(F.make); if (mk.length) pkModels(mk, true); });
    q.querySelector(".vq-go").addEventListener("click", function () { location.href = homeUrl(); });
    Array.prototype.forEach.call(q.querySelectorAll(".vq-t"), function (t) {
      t.addEventListener("click", function () {
        Array.prototype.forEach.call(q.querySelectorAll(".vq-t"), function (x) { x.classList.toggle("on", x === t); x.setAttribute("aria-selected", x === t ? "true" : "false"); });
        var soon = t.hasAttribute("data-soon");
        /* Myynnissä nyt: pysytään etusivulla, Huutokauppa-ilmoitus piiloon (haku tehdään alla olevasta laatikosta) */
        q.querySelector(".vq-soon").hidden = !soon;
        q.querySelector(".vq-card").hidden = !soon;
        Array.prototype.forEach.call(q.querySelectorAll(".vq-f,.vq-go"), function (x) { x.hidden = soon; });
      });
    });
    quickSync();
  }
  function homeBar() {
    quickSearch();
    if (HB) return;
    var box = document.querySelector(".xh .search"); if (!box) return;
    var w = document.createElement("div"); w.className = "xl xl-hb"; w.innerHTML = '<div class="xl-lp"></div>';
    var ty = box.querySelector(".types"); if (ty) ty.parentNode.insertBefore(w, ty.nextSibling); else box.appendChild(w);
    HB = w.firstChild;
    if (window.veloStage) window.veloStage(); /* tietokone: kortti heroon samassa ruudussa (ei 150 ms välähdystä hakulaatikossa) */
    box.addEventListener("click", function (e) {
      if (!e.target.closest) return; if (!e.target.closest(".type")) return;
      /* Valinnan reunus piirretään ensin, raskaampi laskenta vasta seuraavassa ruudussa (napautus tuntuu heti) */
      requestAnimationFrame(function () { setTimeout(function () { F.body = Array.prototype.filter.call(box.querySelectorAll(".type"), function (b) { return b.getAttribute("aria-pressed") === "true"; }).map(function (b) { var t = b.textContent.trim(); return t === "Viisto" ? "Viistoperä" : t; }).join(", "); list(); }, 0); });
    });
  }
  function pkMobile() { return window.matchMedia("(max-width: 767px)").matches; }
  function pkSplit(v) { return String(v || "").split(/[|,]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  var PKL = { trim: "Mallitarkennus", body: "Korimalli", fuel: "Käyttövoima", gear: "Vaihteisto", drive: "Vetotapa", loc: "Sijainti", color: "Väri", doors: "Ovien lukumäärä", steer: "Ohjauslaite", seller: "Myyjä", vcl: "Rekisteröintiluokka",
    co2max: "CO₂-päästöt", smin: "Henkilömäärä", cmax: "Polttoaineen kulutus", emax: "Sähkönkulutus", rmin: "Toimintamatka", mmax: "Omamassa" };
  var PKU = { co2max: ["enintään ", " g/km"], smin: ["vähintään ", " henkeä"], cmax: ["enintään ", " l/100 km"], emax: ["enintään ", " kWh/100 km"], rmin: ["vähintään ", " km"], mmax: ["enintään ", " kg"] };
  function pkRow(label, value, set) {
    var b = document.createElement("button"); b.type = "button"; b.className = "pk-open" + (set ? " set" : "");
    b.innerHTML = '<span class="pk-l">' + esc(label) + '</span><span class="pk-v">' + esc(value || "") + "</span>";
    return b;
  }
  function pkOn(b, fn) { b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); fn(); }); }
  function pkBind() {
    var bar = (CUR_RT || root).querySelector(".bar"); if (!bar) return;
    var mk = pkSplit(F.make), md = pkSplit(F.model);
    bar.classList.toggle("has-make", mk.length > 0);
    var w = bar.querySelector('.cb[data-k="make"]');
    if (w) { var b = pkRow(mk.length ? "Merkki" : "Merkki & Malli", mk.join(", "), mk.length > 0); pkOn(b, function () { pkMake(); }); w.appendChild(b); }
    var wm = bar.querySelector('.cb[data-k="model"]');
    if (wm) { if (mk.length) { var bm = pkRow("Malli", md.length ? md.join(", ") : "Kaikki", md.length > 0); pkOn(bm, function () { pkModels(mk, true); }); wm.appendChild(bm); } }
    Object.keys(PKL).forEach(function (k) {
      var c = bar.querySelector('.cb[data-k="' + k + '"]'); if (!c) return;
      var num = !!PKU[k], v = F[k] || "", shown = num ? (v ? PKU[k][0] + v + PKU[k][1] : "") : pkSplit(v).join(", ");
      if (k === "loc") { if (!shown) shown = "Kaikki"; }
      var b = pkRow(PKL[k], shown, !!v); pkOn(b, function () { pkField(k, num); }); c.appendChild(b);
    });
    /* Etusivu (puhelin): Hakusana-rivin tilalla "Lisää…", joka vie Autot-sivulle kaikkiin hakuehtoihin valinnat mukana */
    if (HB && CUR_RT === HB) {
      var wq = bar.querySelector('.cb[data-k="q"]');
      if (wq) { var bq = pkRow("Lisää…", "", false); bq.classList.add("pk-more"); pkOn(bq, function () { location.href = homeUrl(); }); wq.appendChild(bq); }
      if (!bar.querySelector(".hb-more")) { var hm = document.createElement("button"); hm.type = "button"; hm.className = "hb-more"; hm.textContent = "Lisää suodattimia"; hm.addEventListener("click", function () { location.href = homeUrl(); }); bar.appendChild(hm); }
    }
  }
  function pkField(k, num) {
    var cnt = nobj(), order = null;
    if (num) { var d = document.getElementById("xl-" + k + "s"); order = d ? Array.prototype.map.call(d.options, function (x) { return x.value; }) : []; order.forEach(function (x) { cnt[x] = 0; }); }
    else { var src = (LASTO && LASTO[k]) || {}; Object.keys(src).forEach(function (n) { cnt[n] = src[n]; }); }
    if (k === "seller") order = ["Autoliike", "Yksityinen myyjä", SELLER_SOON];
    picker({ title: PKL[k], cnt: cnt, order: order, sel: num ? (F[k] ? [String(F[k])] : []) : pkSplit(F[k]), allLabel: "Ei väliä", single: num,
      noCount: num || k === "color" || k === "steer", fmt: num ? function (x) { return PKU[k][0] + x + PKU[k][1]; } : null,
      onOk: function (sel) { var v = sel.join(", "); if (F[k] === v) return; F[k] = v; listSoon(window.scrollY); } });
  }
  function pkMake(cur) {
    var cnt = nobj(); Object.keys((LASTO && LASTO.make) || {}).forEach(function (n) { cnt[n] = LASTO.make[n]; });
    picker({ title: "Merkki", cnt: cnt, sel: cur || pkSplit(F.make), top: true, search: true, onPick: function (sel) { pkModels(sel); }, onOk: function (sel) {
      if (!sel.length) { pkApply("", ""); return; }
      pkModels(sel);
    } });
  }
  function pkModels(sel, direct) { afterPaint(function () { pkModels2(sel, direct); }); }
  function pkModels2(sel, direct) {
    var old = F.make; F.make = sel.join(", ");
    var mc = nobj(); DATA.cars.forEach(function (c) { if (!pass(c, "model")) return; var m = modelName(c); if (m) mc[m] = (mc[m] || 0) + 1; });
    F.make = old;
    var keep = pkSplit(F.model).filter(function (m) { return m in mc; });
    picker({ title: sel.length === 1 ? sel[0] : "Malli", cnt: mc, sel: keep, flat: true, allLabel: "Kaikki mallit",
      onOk: function (ms) { pkApply(sel.join(", "), ms.join(", ")); }, onBack: direct ? null : function () { pkMake(sel); } });
  }
  /* OK-napin vaste (16.12.2026): valikko suljetaan DOM:sta heti ja raskas suodatus (koko lista) ajetaan vasta seuraavan ruudunpäivityksen jälkeen. Suodatin (F) asetetaan heti, vain piirto viivästyy. */
  var LSOON = false;
  function afterPaint(fn) { requestAnimationFrame(function () { setTimeout(fn, 0); }); }
  function listSoon(y) { if (LSOON) return; LSOON = true; afterPaint(function () { if (!LSOON) return; list(); window.scrollTo(0, y); }); }
  function pkApply(mk, md) { if (F.make === mk && F.model === md) return; F.make = mk; F.model = md; listSoon(window.scrollY); }
  function picker(o) {
    var cnt = o.cnt, sel = o.sel.slice();
    sel.forEach(function (x) { if (!(x in cnt)) cnt[x] = 0; });
    var names = o.order ? o.order.slice() : Object.keys(cnt).sort(function (a, b) { return a.localeCompare(b, "fi"); });
    var flat = o.flat || !!o.order || names.length <= 20, search = o.search || names.length > 15;
    var top = names.slice().sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 10).sort(function (a, b) { return a.localeCompare(b, "fi"); });
    function isSel(n) { return sel.some(function (x) { return x.toLowerCase() === n.toLowerCase(); }); }
    function row(n) { return '<div class="vpk-r' + (isSel(n) ? " on" : "") + '" data-n="' + esc(n.toLowerCase()) + '"><button type="button" class="vpk-n" data-v="' + esc(n) + '">' + esc(o.fmt ? o.fmt(n) : n) + (cnt[n] && !o.noCount ? ' <small>(' + cnt[n] + ')</small>' : "") + '</button><input type="checkbox" class="vpk-sw" value="' + esc(n) + '" aria-label="' + esc(n) + '"' + (isSel(n) ? " checked" : "") + '></div>'; }
    var groups = nobj(), letters = [];
    if (!flat) names.forEach(function (n) { var L = n.charAt(0).toUpperCase(); if (!/[A-ZÅÄÖ]/.test(L)) L = "#"; if (!groups[L]) { groups[L] = []; letters.push(L); } groups[L].push(n); });
    var ck = '<svg class="vpk-ck" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var html = '<div class="vpk' + (o.single ? " single" : "") + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
      '<div class="vpk-h"><button type="button" class="vpk-b" aria-label="Takaisin"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><b>' + esc(o.title) + '</b><button type="button" class="vpk-ok">OK</button></div>' +
      (search ? '<div class="vpk-s"><input type="search" placeholder="Haku" aria-label="Haku" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"></div>' : "") +
      '<div class="vpk-l"><button type="button" class="vpk-all">' + esc(o.allLabel || "Kaikki") + ck + '</button>' +
      (o.top ? (names.length > 12 ? '<div class="vpk-g vpk-top">Suosituimmat</div><div class="vpk-top">' + top.map(row).join("") + "</div>" : "") : "") +
      (flat ? '<div class="vpk-g vpk-gap" data-l="*"></div>' + names.map(row).join("") : letters.map(function (L) { return '<div class="vpk-g" data-l="' + L + '">' + L + "</div>" + groups[L].map(row).join(""); }).join("")) +
      '<p class="vpk-none" hidden>Ei osumia.</p></div>' +
      (!flat && letters.length > 6 ? '<nav class="vpk-ix" aria-label="Aakkoset">' + letters.map(function (L) { return '<button type="button" data-l="' + L + '">' + L + "</button>"; }).join("") + "</nav>" : "") +
      "</div>";
    var t = document.createElement("div"); t.innerHTML = html; var P = t.firstChild; document.body.appendChild(P);
    var de = document.documentElement; if (!de.dataset.pkOv) de.dataset.pkOv = de.style.overflow || "-"; de.style.overflow = "hidden";
    var L = P.querySelector(".vpk-l"), all = P.querySelector(".vpk-all"), S = P.querySelector(".vpk-s input");
    function sync() { all.classList.toggle("on", !sel.length); Array.prototype.forEach.call(P.querySelectorAll(".vpk-r"), function (r) { r.classList.toggle("on", r.querySelector(".vpk-sw").checked); }); }
    sync();
    P.addEventListener("change", function (e) {
      var c = e.target; if (!c.classList.contains("vpk-sw")) return;
      var n = c.value; sel = sel.filter(function (x) { return x.toLowerCase() !== n.toLowerCase(); }); if (c.checked) sel.push(n);
      Array.prototype.forEach.call(P.querySelectorAll(".vpk-sw"), function (x) { if (x.value === n) x.checked = c.checked; });
      sync();
    });
    all.addEventListener("click", function () { sel = []; Array.prototype.forEach.call(P.querySelectorAll(".vpk-sw"), function (x) { x.checked = false; }); sync(); if (o.single) { close(); o.onOk([]); } });
    L.addEventListener("click", function (e) {
      var nb = e.target.closest ? e.target.closest(".vpk-n") : null; if (!nb) return;
      var n = nb.dataset.v;
      if (o.onPick) { if (!isSel(n)) sel.push(n); close(); o.onPick(sel); return; }
      if (o.single) { close(); o.onOk([n]); return; }
      var sw = nb.parentNode.querySelector(".vpk-sw"); sw.checked = !sw.checked; sw.dispatchEvent(new Event("change", { bubbles: true }));
    });
    if (S) S.addEventListener("input", function () {
      var q = S.value.trim().toLowerCase(), any = false;
      P.classList.toggle("q", !!q);
      Array.prototype.forEach.call(L.querySelectorAll(".vpk-g[data-l]"), function (g) {
        var n = g.nextElementSibling, vis = false;
        while (n) { if (!n.classList.contains("vpk-r")) break; var ok = !q || n.dataset.n.indexOf(q) >= 0; n.hidden = !ok; if (ok) vis = true; n = n.nextElementSibling; }
        g.hidden = !vis; if (vis) any = true;
      });
      P.querySelector(".vpk-none").hidden = any;
    });
    Array.prototype.forEach.call(P.querySelectorAll(".vpk-ix button"), function (b) {
      b.addEventListener("click", function () { var g = L.querySelector('.vpk-g[data-l="' + b.dataset.l + '"]'); if (g) L.scrollTop = g.offsetTop - L.offsetTop; });
    });
    function close() { P.remove(); if (!document.querySelector(".vpk")) { var v = de.dataset.pkOv; de.style.overflow = v === "-" ? "" : v; delete de.dataset.pkOv; } }
    P.querySelector(".vpk-b").addEventListener("click", function () { close(); if (o.onBack) o.onBack(); });
    P.querySelector(".vpk-ok").addEventListener("click", function () { close(); o.onOk(sel); });
  }
  /* Rullavalitsimen arvot (puhelin): vuosimalli, mittarilukema, moottorin tilavuus ja teho. Hinta kirjoitetaan numeroina. */
  function wheelSteps(k) {
    var out = [], x;
    if (k === "ymin") { var ys = DATA.cars.map(function (c) { return c.year; }).filter(Boolean).concat(DATA.partial && DATA.lite && DATA.lite.yr ? DATA.lite.yr : []), y1 = Math.max.apply(null, ys), y0 = Math.min.apply(null, ys); for (x = y1; x >= y0; x--) out.push([x, String(x)]); return out; }
    if (k === "kmin") { for (x = 0; x <= 1000000; x += (x < 50000 ? 5000 : x < 150000 ? 10000 : x < 300000 ? 25000 : x < 500000 ? 50000 : 100000)) out.push([x, fmt(x) + " km"]); return out; }
    if (k === "dmin") { for (x = 10; x <= 80; x++) out.push([x / 10, (x / 10).toFixed(1).replace(".", ",") + " l"]); return out; }
    if (k === "hpmin") { for (x = 50; x <= 800; x += (x < 300 ? 10 : 25)) out.push([x, x + " hv"]); return out; }
    return null;
  }
  /* Kevyt data: onko yhtään hakuehtoa valittu (järjestys ei ole ehto). Ilman ehtoja luvut tunnetaan jo etusivu.json:sta. */
  function liteNoF() { return !Object.keys(F).some(function (k) { return k !== "sort" && F[k] && F[k] !== "rec"; }); }
  function list() {
    LSOON = false;
    if (MODE === "featured") { if (!HB) return; }
    if (MODE !== "featured") pane("l");
    var RT = MODE === "featured" ? HB : root; CUR_RT = RT;
    LDATA = DATA; LSIG = JSON.stringify(F);
    var LITE = !!DATA.partial; /* kevyt data: valikot piirretään hakuluettelosta, tuloksia ja lukuja ei näytetä */
    var cars = (LITE ? DATA.fcars || [] : DATA.cars).slice();
    var sig = JSON.stringify(F); if (lastSig) { if (sig !== lastSig) { PG = 1; try { sessionStorage.setItem(SHK, "1"); } catch (e) {} } } lastSig = sig; saveList();
    // vaihtoehdot rajautuvat muiden valintojen mukaan (esim. merkki → mallit)
    var O = {}; ["make", "model", "trim", "body", "fuel", "gear", "drive", "loc", "color", "doors", "steer", "seller"].forEach(function (k) { O[k] = nobj(); });
    var val = { make: function (c) { return c.make; }, model: modelName, trim: function (c) { return c.trim; }, body: bodyOf, fuel: function (c) { return c.fuel; }, gear: function (c) { return gear(c.transmission); }, drive: function (c) { return driveFi(c.drivetrain); }, loc: locFi, color: function (c) { return colorFi(c.color); }, doors: doorsOf, steer: steerOf, seller: sellerOf };
    Object.keys(O).forEach(function (k) { cars.forEach(function (c) { var x = val[k](c); if (x) { if (pass(c, k)) O[k][x] = (O[k][x] || 0) + 1; } }); });
    ["Musta", "Valkoinen", "Harmaa", "Hopea", "Sininen", "Punainen", "Vihreä", "Ruskea", "Beige", "Keltainen", "Oranssi"].forEach(function (k) { O.color[k] = 1; }); /* värit aina valittavissa */
    O.steer["Vasemmalta ohjattava"] = 1; O.steer["Oikealta ohjattava"] = 1; ["Autoliike", "Yksityinen myyjä", SELLER_SOON].forEach(function (k) { if (O.seller && !O.seller[k]) O.seller[k] = 0; }); // molemmat aina valittavissa (Japanin autot oikealta ohjattavia)
    if (!LITE) vclCount(O, cars); else O.vcl = nobj();
    var v = LITE ? [] : cars.filter(function (c) { return pass(c); });
    if (!LITE) { v.sort(S[F.sort] || S.rec);
    if (!F.sort || F.sort === "rec") v = mixMakes(v); }
    function dl(id, o, keep) { var ks = keep ? o : Object.keys(o).sort(function (a, b) { return a.localeCompare(b, "fi"); }); return '<datalist id="' + id + '">' + ks.map(function (k) { return '<option value="' + esc(k) + '">'; }).join("") + "</datalist>"; }
    function cb(k, ph, o) { return '<div class="cb" data-k="' + k + '"><input id="xl-' + k + '" data-f="' + k + '" ' + (Object.keys(o).length ? 'data-list="xl-' + k + 's" ' : "") + (/^(fuel|gear|drive|vcl|seller)$/.test(k) ? 'readonly data-ro inputmode="none" ' : "") + 'type="search" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" placeholder="' + ph + '" aria-label="' + ph + '" value="' + esc(F[k] || "") + '">' + (F[k] ? '<button type="button" class="x" data-k="' + k + '" aria-label="Tyhjennä">×</button>' : "") + dl("xl-" + k + "s", o) + "</div>"; }
    function nb(k, ph, steps) { return '<div class="cb n" data-k="' + k + '"><input id="xl-' + k + '" data-f="' + k + '" data-list="xl-' + k + 's" inputmode="decimal" type="search" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" placeholder="' + ph + '" aria-label="' + ph + '" value="' + esc(F[k] || "") + '">' + dl("xl-" + k + "s", steps, true) + "</div>"; }
    function rg(a, b) { return '<div class="rg">' + a + b + "</div>"; }
    // Vaihteluväli (min – max): napautus avaa alapaneelin numeronäppäimistöllä
    function rtxt(a, b, u) { var f = function (v) { var n = num(v); return n == null ? "" : (u === "l" ? String(n).replace(".", ",") : u === "" ? String(n) : fmt(n)); }; a = f(a); b = f(b); if (!a) { if (!b) return ""; } return (a || "…") + " – " + (b || "…") + (u ? " " + u : ""); }
    function rb(k1, k2, label, u) {
      var t = rtxt(F[k1], F[k2], u), dec = u === "l";
      var sv = function (v) { if (!v) return ""; return dec ? String(v).replace(".", ",") : fmt(+v); };
      var inp = function (k, ph) { return '<input class="rgn" data-rk="' + k + '" data-dec="' + (dec ? 1 : 0) + '" inputmode="' + (dec ? "decimal" : "numeric") + '" type="search" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" placeholder="' + ph + '" aria-label="' + esc(label) + " " + ph.toLowerCase() + '" value="' + esc(sv(F[k])) + '">'; };
      /* Puhelimella painike avaa alapaneelin; tietokoneen sivupalkissa näkyvät suoraan Minimi – Maksimi -kentät */
      return '<div class="rgw" data-k="' + k1 + '"><button type="button" class="vrf' + (t ? " set" : "") + '" data-r="' + k1 + "," + k2 + "," + esc(label) + "," + u + '"><span class="pk-l">' + esc(label) + '</span><span class="pk-v">' + esc(t) + "</span></button>" +
        '<div class="rgi"><span class="rgl">' + esc(label) + (u ? " (" + u + ")" : "") + '</span><div class="rgr">' + inp(k1, "Minimi") + '<span class="rgd">–</span>' + inp(k2, "Maksimi") + "</div></div></div>";
    }
    var st = function (a, b, d, f) { var o = []; for (var x = a; x <= b + 1e-9; x += d) o.push(f ? f(x) : String(x)); return o; };
    var yrs = cars.map(function (c) { return c.year; }), y0 = Math.min.apply(null, yrs), y1 = Math.max.apply(null, yrs);
    if (LITE) { var yl = DATA.lite && DATA.lite.yr; y0 = yl ? yl[0] : 2000; y1 = yl ? yl[1] : new Date().getFullYear(); }
    var PR = st(20000, 200000, 10000, fmt), KM = [10000, 20000, 30000, 50000, 75000, 100000, 150000, 200000, 300000, 500000, 1000000].map(fmt), DS = st(1, 7, 0.5, function (x) { return x.toFixed(1).replace(".", ","); }), YR = st(y0, y1, 1);
    var nExtra = EXTRA.concat(TECH).filter(function (k) { return F[k]; }).length;
    var HP = st(100, 700, 50), CO = st(100, 400, 50), SE = ["2", "4", "5", "7"], CN = st(6, 16, 1), EN = st(16, 26, 2), RA = st(300, 600, 50);
    // Valintaruutujen luvut lasketaan muiden valittujen ehtojen mukaan (esim. Audi → vain Audien halvemmat)
    var good = LITE ? 0 : cars.filter(function (c) { return pass(c, "good") && ok(c); }).length, rareN = LITE ? 0 : cars.filter(function (c) { return pass(c, "rare") && isRare(c); }).length, favN = LITE ? 0 : cars.filter(function (c) { return pass(c, "fav") && isFav(c.id); }).length;
    /* Kevyt data ilman valintoja: luvut etusivu.json:sta (count, lite.ng, lite.nr) = samat kuin koko datalla, joten napin teksti ei vaihdu kesken */
    var LN = LITE && liteNoF() ? { n: DATA.count, g: DATA.lite && DATA.lite.ng, r: DATA.lite && DATA.lite.nr } : null;
    var tgn = function (n, x) { return LITE ? (LN && x != null ? "(" + x + ")" : "") : "(" + n + ")"; };
    var BARH = '<div class="bar' + (OPEN ? " open" : "") + '">' +
      cb("q", "Hakusana", {}) + cb("make", "Kaikki merkit", O.make) + cb("model", "Kaikki mallit", O.model) + cb("fuel", "Kaikki käyttövoimat", O.fuel) +
      '<div class="sech" data-s="tek">Tekniset tiedot</div><div class="sech" data-s="muut">Muut asetukset</div><div class="sech" data-s="hs">Hakusana</div>' +
            '<div class="ext">' +
      cb("trim", "Mallitarkennus", O.trim) + cb("body", "Korimalli", O.body) + cb("gear", "Vaihteisto", O.gear) + cb("drive", "Veto", O.drive) + cb("loc", "Sijainti", O.loc) + cb("color", "Väri", O.color) + cb("seller", "Myyjä", O.seller) + rb("kmin", "kmax", "Mittarilukema", "km") +
      rb("pmin", "pmax", "Hinta", "€") + rb("ymin", "ymax", "Vuosimalli", "") + rb("dmin", "dmax", "Moottorin tilavuus", "l") +
      "</div>" +
      '<div class="tech">' +
      rb("hpmin", "hpmax", "Teho", "hv") + nb("co2max", "CO₂-päästöt max g/km", CO) + nb("smin", "Henkilömäärä vähintään", SE) +
      cb("doors", "Ovien lukumäärä", O.doors) + cb("steer", "Ohjauslaite", O.steer) + cb("vcl", "Rekisteröintiluokka", O.vcl) + nb("cmax", "Keskikulutus max l/100 km", CN) + nb("emax", "Sähkö max kWh/100 km", EN) + nb("rmin", "Toimintamatka min km", RA) + nb("mmax", "Omamassa max kg", ["1 500", "1 750", "2 000", "2 250", "2 500", "3 000"]) +
      "</div>" +
      '<label class="tg"><input type="checkbox" id="xl-good"' + (F.good ? " checked" : "") + '><span class="tgt">Vain Suomen hintaa halvemmat</span> <span class="tgn">' + tgn(good, LN && LN.g) + "</span></label>" +
      '<label class="tg"><input type="checkbox" id="xl-rare"' + (F.rare ? " checked" : "") + '><span class="tgt">Vain harvinaiset mallit Suomessa</span> <span class="tgn">' + tgn(rareN, LN && LN.r) + "</span></label>" +
      '<label class="tg" id="xl-favl"' + (FAV.length || F.fav ? "" : " hidden") + '><input type="checkbox" id="xl-fav"' + (F.fav ? " checked" : "") + '><span id="xl-favn"> Vain suosikit (' + favN + ")</span></label>" +
      '<button type="button" class="moref" id="xl-more" aria-expanded="' + OPEN + '"><span class="mm">' + (OPEN ? "Näytä vähemmän suodattimia" : "Näytä lisää suodattimia") + '</span><span class="md"><span class="mi" aria-hidden="true"></span>' + (OPEN ? "Vähemmän hakuehtoja" : "Kaikki hakuehdot") + '</span><span class="mp">' + (OPEN ? "Vähemmän…" : "Lisää…") + '</span>' + "</button>" +
      '<button type="button" class="pk-clr" id="xl-clr2">Tyhjennä kentät</button>' +
      '<button type="button" class="hae" id="xl-hae">' + (LITE ? (LN && LN.n ? "Hae (" + LN.n + " autoa)" : "Hae autoja") : "Hae (" + v.length + (v.length === 1 ? " auto" : " autoa") + ")") + "</button>" +
      "</div>" ;
    RT.innerHTML = MODE === "featured" ? BARH : 
      '<div class="top"><div><h1>Löydä autosi</h1><p>Hinnassa kaikki kulut Suomeen asti. Edullisimmat Suomen hintoihin verrattuna ensin.</p></div></div>' +
      (DATA.mock ? '<div class="note">Testidata: nämä neljä autoa ovat esimerkkejä hakuohjelman testaamiseen.</div>' : "")  + BARH + '<div class="sortbox"><label for="xl-sort">Järjestys</label><select id="xl-sort" aria-label="Järjestys">' + SORTOPTS + '</select>' + "</div>" +
      '<p class="cnt">' + (v.length < cars.length ? "Näytetään " + v.length + " / " + cars.length + ' autoa · <button type="button" id="xl-clear" class="clr">Tyhjennä suodattimet</button>' : v.length + " autoa") + " · päivitetty " + new Date(DATA.updated).toLocaleDateString("fi-FI") + "</p>" +
      (v.length ? '<div class="grid">' + pageSlice(v).map(card).join("") + "</div>" + pager(v) : '<div class="empty">' + (F.fav ? (FAV.length ? "Suosikeistasi yksikään ei vastaa valittuja ehtoja." : "Sinulla ei ole vielä suosikkeja. Tallenna auto suosikiksi painamalla autokortin tähteä.") : "Valituilla ehdoilla ei löytynyt autoja.") + "</div>");
    LASTV = v; LASTO = O; bindMore(); barSpan(); pkBind(); if (MODE === "featured") { syncTypes(); quickSync(); }
    if (MODE !== "featured") Array.prototype.slice.call(RT.querySelectorAll(".grid .car img"), 0).forEach(function (im, i) { if (i < 1) { im.setAttribute("loading", "eager"); im.setAttribute("fetchpriority", "high"); } else { im.setAttribute("loading", "lazy"); im.setAttribute("decoding", "async"); } }); /* S-15 (25.12.2026): vain ensimmäinen korttikuva heti, muut laiskasti */
    var xs = RT.querySelector("#xl-sort"); if (xs) { xs.value = F.sort; xs.addEventListener("change", function (e) { F.sort = e.target.value; keep(); list(); }); }
    Array.prototype.forEach.call(RT.querySelectorAll("input[data-f]"), function (el) {
      var k = el.dataset.f;
      el.addEventListener("input", function () { F[k] = el.value; var pos = el.selectionStart; list(); var n = RT.querySelector("#xl-" + k); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
    });
    Array.prototype.forEach.call(RT.querySelectorAll("input.rgn"), function (el) {
      var k = el.dataset.rk, dec = el.dataset.dec === "1";
      function val() { var v = String(el.value || "").replace(/\s/g, ""); return dec ? v.replace(",", ".").replace(/[^0-9.]/g, "") : v.replace(/[^0-9]/g, ""); }
      function apply() {
        var v = val(); if ((F[k] || "") === v) return; F[k] = v;
        var a = document.activeElement, ak = a && a.dataset ? a.dataset.rk : null, bt = RT.querySelector(".bar") ? RT.querySelector(".bar").scrollTop : 0, y = window.scrollY;
        list(); window.scrollTo(0, y);
        var nb = RT.querySelector(".bar"); if (nb) nb.scrollTop = bt;
        if (ak) { var n = RT.querySelector('input.rgn[data-rk="' + ak + '"]'); if (n) { try { n.focus({ preventScroll: true }); } catch (e) { n.focus(); } } }
      }
      el.addEventListener("change", function () { setTimeout(apply, 0); });
      el.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); apply(); } });
      el.addEventListener("input", function () { if (dec) return; var raw = el.value.replace(/[^0-9]/g, ""); var f = raw ? fmt(+raw) : ""; if (f !== el.value) { el.value = f; try { el.setSelectionRange(f.length, f.length); } catch (e) {} } });
    });
    Array.prototype.forEach.call(RT.querySelectorAll(".cb .x"), function (b) { b.addEventListener("click", function () { F[b.dataset.k] = ""; list(); }); });
    RT.querySelector("#xl-more").addEventListener("click", function () { var y0 = this.getBoundingClientRect().top, closing = OPEN; OPEN = !OPEN; list(); var nb = RT.querySelector("#xl-more"); if (closing) if (nb) if (window.matchMedia("(max-width: 767px)").matches) window.scrollBy(0, nb.getBoundingClientRect().top - y0); /* vain puhelimella */ });
    /* Hae: vie suoraan tuloksiin (suodattimet päivittyvät jo valittaessa, painike tekee sen selväksi) */
    RT.querySelector("#xl-hae").addEventListener("click", function () {
      if (MODE === "featured") { location.href = homeUrl(); return; }
      var t = RT.querySelector(".cnt"); if (!t) return;
      var hd = document.querySelector("header.wp-block-template-part"), off = hd ? hd.getBoundingClientRect().height : 0;
      window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - off - 12, behavior: "smooth" });
    });
    Array.prototype.forEach.call(RT.querySelectorAll(".vrf[data-r]"), function (b) {
      b.addEventListener("click", function () {
        var r = b.getAttribute("data-r").split(",");
        window.VeloRange({ title: r[2], unit: r[3], dec: r[3] === "l", min: F[r[0]], max: F[r[1]], steps: wheelSteps(r[0]), onOk: function (a, c) { F[r[0]] = a; F[r[1]] = c; list(); } });
      });
    });
    var xg = RT.querySelector("#xl-good"); if (xg) xg.addEventListener("change", function (e) { F.good = e.target.checked; keep(); list(); });
    function clearAll() { TXT.concat(NUM).forEach(function (k) { F[k] = ""; }); F.good = false; F.rare = false; F.fav = false; list(); }
    var clr = RT.querySelector("#xl-clear"); if (clr) clr.addEventListener("click", clearAll);
    var clr2 = RT.querySelector("#xl-clr2"); if (clr2) clr2.addEventListener("click", function () { var y = window.scrollY; clearAll(); window.scrollTo(0, y); });
    RT.querySelector("#xl-rare").addEventListener("change", function (e) { F.rare = e.target.checked; keep(); list(); });
    var xf = RT.querySelector("#xl-fav"); if (xf) xf.addEventListener("change", function (e) { F.fav = e.target.checked; list(); });
  }
  // Suomen hintataso vaihteluvälinä (verotusarvon 80 %:n väli, pyöristys 100 €)
  /* Arvo Suomessa kaikille autoille, myös harvinaisille (Verohallinnon arvio, vaikka vertailukohtaa ei olisi) */
  function arvoFi(c) { var A = c.autovero || {}; if (c.saving == null) { return A.VLo ? (A.VHi ? rng(Math.round(A.VLo / 100) * 100, Math.round(A.VHi / 100) * 100) : "–") : "–"; } return fiR(c); }
  function fiR(c) { if (c.saving == null) return "ei vertailukohtaa"; var A = c.autovero || {}, lo = A.VLo, hi = A.VHi; if (!lo || !hi) return eur(c.fiPrice); return rng(Math.round(lo / 100) * 100, Math.round(hi / 100) * 100); }
  function gear(t) { return !t ? "" : /MANUAL|MT\b|STICK/i.test(t) ? "Manuaali" : "Automaatti"; }
  var RARE = 1500;
  function isRare(c) { return c.fleet != null && c.fleet < RARE; }
  /* Traficom-kappalemäärät (Patrik 14.12.2026): Sama malli <= Koko malli aina; ei löydy = "0 kpl", tunnistamaton malli = "Ei tiedossa" */
  function sameN(c) { return c.fleet != null && c.fleetModel != null ? Math.min(c.fleet, c.fleetModel) : c.fleet; }
  function kplTxt(n, c) { return n != null ? fmt(n) + " kpl" : c.perusMalli === null ? "Ei tiedossa" : ""; }
  function fleetTxt(c) { return kplTxt(sameN(c), c); }
  /* Mittarilukema (Patrik 14.12.2026): tuntematon (null / tyhjä / puuttuu) = "–"; vahvistettu 0 (kmVahvistettu) = "0 km"; vanha tallennettu 0 ilman lippua käytetyssä autossa = "–" */
  function kmTxt(c) { return c.kmt && c.kmt.t === "v" ? "Vahvistamaton" : c.km == null || c.km === "" || c.kmPuuttuu || (!(+c.km > 0) && !c.kmVahvistettu && +c.year < new Date().getFullYear()) ? "–" : fmt(c.km) + " km"; }
  /* Mittaritarkistus (Patrik 23.12.2026): lähde näkyviin avatussa ilmoituksessa */
  function kmNote(c) {
    var k = c.kmt; if (!k) return c.kmTeksti && kmTxt(c) !== "–" ? " (poimittu myyjän ilmoituksesta)" : "";
    return k.t === "p" ? " (lähde: " + k.l + ", suurempi kuin ilmoituksessa)" : k.t === "ok" ? " (vahvistettu: " + k.l + ")" : k.tm ? " – ilmoituksen lukema (" + fmt(Math.round(k.m * 1.609344)) + " km) ja myyjän teksti (" + fmt(Math.round(k.tm * 1.609344)) + " km) ovat ristiriidassa, tarkista ennen ostoa" : " – matalaa lukemaa ei voitu vahvistaa toisesta lähteestä, tarkista ennen ostoa";
  }
  // Haku: kirjoitettu teksti osuu, jos se löytyy nimestä (kirjainkoolla ei väliä)
  // "|" erottaa vaihtoehdot (esim. etusivun korityypit: Sedan|Coupé)
  /* Etusivun hakulomake käyttää samoja suodattimia ja samaa logiikkaa kuin Autot-sivu */
  if (!window.VeloAPI) window.VeloAPI = {
    count: function (cars, f) { var save = F; F = Object.assign({}, f); try { return cars.filter(function (c) { return pass(c); }).length; } finally { F = save; } },
    opts: function (cars, f) {
      var save = F; F = Object.assign({}, f);
      try {
        var O = {}, val = { trim: function (c) { return c.trim; }, fuel: function (c) { return c.fuel; }, gear: function (c) { return gear(c.transmission); }, drive: function (c) { return driveFi(c.drivetrain); }, loc: locFi, color: function (c) { return colorFi(c.color); }, doors: doorsOf, steer: steerOf, seller: sellerOf };
        Object.keys(val).forEach(function (k) { O[k] = nobj(); cars.forEach(function (c) { var x = val[k](c); if (x) { if (pass(c, k)) O[k][x] = (O[k][x] || 0) + 1; } }); });
        ["Musta", "Valkoinen", "Harmaa", "Hopea", "Sininen", "Punainen", "Vihreä", "Ruskea", "Beige", "Keltainen", "Oranssi"].forEach(function (k) { O.color[k] = 1; });
        O.steer["Vasemmalta ohjattava"] = 1; O.steer["Oikealta ohjattava"] = 1; ["Autoliike", "Yksityinen myyjä", SELLER_SOON].forEach(function (k) { if (O.seller && !O.seller[k]) O.seller[k] = 0; });
        vclCount(O, cars);
        var good = 0, rare = 0; cars.forEach(function (c) { if (pass(c, "good")) { if (ok(c)) good++; } if (pass(c, "rare")) { if (isRare(c)) rare++; } });
        O._good = good; O._rare = rare; O._rareN = RARE;
        return O;
      } finally { F = save; }
    }
  };
  /* Tietokone: sivupalkki kattaa niin monta ilmoitusriviä kuin sen korkeus vaatii (vieressä 2 ilmoitusta, alapuolella 3) */
  function barSpan() {
    if (MODE === "featured") return;
    if (MODE === "featured") return; if (!LP) return;
    var bar = LP.querySelector(":scope > .bar"); if (!bar) return;
    if (!window.matchMedia("(min-width: 1024px)").matches) { bar.style.gridRow = ""; return; }
    var cars = LP.querySelectorAll(":scope > .grid > .car"), hdr = 0;
    Array.prototype.forEach.call(LP.querySelectorAll(":scope > .sortbox, :scope > .cnt"), function (x) { hdr += x.offsetHeight; });
    if (!cars.length) { bar.style.gridRow = ""; return; }
    var H = cars[0].offsetHeight + 28, n = Math.max(1, Math.ceil((bar.offsetHeight + 28 - hdr) / H));
    for (var it = 0; it < 4; it++) {
      bar.style.gridRow = "2 / span " + (2 + n);
      var bb = bar.offsetTop + bar.offsetHeight, rows = {}, cnt = 0;
      Array.prototype.forEach.call(cars, function (c) { var t = c.offsetTop; if (t < bb) { if (!rows[t]) { rows[t] = 1; cnt++; } } });
      if (cnt === n) break; n = Math.max(1, cnt);
    }
  }
  var bsT = 0; window.addEventListener("resize", function () { clearTimeout(bsT); bsT = setTimeout(barSpan, 150); });
  /* Merkki ja malli: listasta valittu nimi osuu vain täsmälleen samaan (Cherokee ei tuo Grand Cherokeeta);
     kirjoitettu osa nimestä haetaan edelleen osumana mihin tahansa kohtaan. */
  var EXACT = {};
  /* Osoitteen merkki/malli (esim. ford, f-150) -> datan kirjoitusasu (Ford, F-150); tuntematon arvo jää ennalleen. Ei muuta suodatuksen tulosta, vain valitsimen näkymän. */
  function canonQ() {
    if (!QCAN) return; QCAN = false;
    try { ["make", "model"].forEach(function (k) { if (!F[k]) return; var ex = exactSet(k); if (!ex) return; var names = {}; DATA.cars.forEach(function (c) { var x = k === "make" ? c.make : modelName(c); if (x) names[String(x).toLowerCase()] = x; }); F[k] = pkSplit(F[k]).map(function (x) { return names[x.toLowerCase()] || x; }).join(", "); }); } catch (e) {}
  }
  function exactSet(k) {
    if (EXACT[k]) return EXACT[k];
    var VF = { make: function (c) { return c.make; }, model: modelName, trim: function (c) { return c.trim; }, body: bodyOf, fuel: function (c) { return c.fuel; }, gear: function (c) { return gear(c.transmission); }, drive: function (c) { return driveFi(c.drivetrain); }, loc: locFi, color: function (c) { return colorFi(c.color); }, doors: doorsOf, steer: steerOf, seller: sellerOf };
    var f = VF[k]; if (!f) return null;
    var o = {}; ((DATA && DATA.cars) || []).forEach(function (c) { var x = f(c); if (x) o[String(x).toLowerCase()] = 1; });
    if (DATA && DATA.cars && DATA.cars.length) EXACT[k] = o; return o;
  }
  function match(val, q, k) { q = String(q || "").trim().toLowerCase(); if (!q) return true; var v = String(val || "").toLowerCase(); var ex = k ? exactSet(k) : null; return q.split(/[|,]/).some(function (x) { x = x.trim(); if (!x) return true; if (x === v) return true; if (ex) { if (ex[x]) return false; } return v.indexOf(x) >= 0; }); }
  function ok(c) { return c.saving != null && c.saving > 0; }
  function keep() { try { localStorage.setItem("xl-sort", F.sort); } catch (e) {} }
  // Suosikit: tallennetaan tähän selaimeen (localStorage). Jos tallennus ei toimi, suosikit pysyvät muistissa tämän käynnin ajan.
  var FAV = (function () { try { return JSON.parse(localStorage.getItem("velo-fav") || "[]") || []; } catch (e) { return []; } })();
  function isFav(id) { return FAV.indexOf(id) >= 0; }
  function setFav(id, on) { FAV = FAV.filter(function (x) { return x !== id; }); if (on) FAV.push(id); try { localStorage.setItem("velo-fav", JSON.stringify(FAV)); } catch (e) {} }
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/></svg>';
  function favBtn(c) { var on = isFav(c.id); return '<button type="button" class="fav" data-fav="' + esc(c.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? "Poista suosikeista" : "Tallenna suosikiksi") + '" title="' + (on ? "Poista suosikeista" : "Tallenna suosikiksi") + '">' + STAR + "</button>"; }
  /* Hinnan viereen alin kuukausierä (arvio): pisin laina-aika ja esimerkkikorko, sama kuin tietosivun laskurissa */
  function alkHtml(c, bare) {
    var mid = Math.round(((c.total.lo + c.total.hi) / 2) / 100) * 100;
    var pmt = Math.round(rahoPmt(mid, RAHO_ESIM, RAHO_N)); /* S-02: pisin laina-aika ja esimerkkikorko (RAHO_ESIM), ei 0 % */
    var ex = "esim. " + String(RAHO_ESIM).replace(".", ",") + " % korko (todellinen " + rahoTod(RAHO_ESIM) + " %), " + RAHO_N + " kk";
    return '<span class="alk" title="Arvio, ei rahoitustarjous: ' + ex + '">' + fmt(pmt) + ' €/kk<small class="alx">' + ex + "</small></span>";
  }
  /* Korttikuvien pyyhkäisy: kuvarata ja pisteet luodaan heti kun kortti lähestyy ruutua; kuvat ladataan jonossa etukäteen sen kortin kohdalla, jonka kohdalla ollaan */
  function swLoad(t, k) { var im = t.querySelectorAll("img")[k]; if (im && !im.getAttribute("src")) { im.src = im.getAttribute("data-src"); if (im.__go) im.__go(); } }
  function swWarm(w, upto) { var t = w.querySelector(".ctrack"); if (!t) return; var n = t.querySelectorAll("img").length; for (var k = 0; k < Math.min(n, upto); k++) swLoad(t, k); }
  function buildSwipe(w) {
    if (w.__sw || w.__swp) return;
    var a = w.closest(".car"), id = a && a.getAttribute("data-id"), c = null;
    var L = (DATA && DATA.cars) || [];
    for (var i = 0; i < L.length; i++) if (String(L[i].id) === id) { c = L[i]; break; }
    if (!c) return;
    var U = urls(c).slice(0, 12);
    if (U.length < 2) { if (c.px && (+c.photos || 0) > 1 && !c._x) { w.__swp = 1; loadX(c).then(function () { w.__swp = 0; buildSwipe(w); swWarm(w, 3); }, function () { w.__swp = 0; }); } return; }
    var ph = w.querySelector(".ph"); if (!ph) return;
    w.__sw = 1;
    var first = coverOf(c.img) || U[0];
    var t = document.createElement("div"); t.className = "ctrack";
    t.innerHTML = '<div class="cin">' + U.map(function (u, k) { return '<div class="cs"><img data-src="' + esc(smallImg(k === 0 ? first : u)) + '"' + (k === 0 ? ' src="' + esc(smallImg(first)) + '"' : "") + ' decoding="async" referrerpolicy="no-referrer" alt="' + esc(altTxt(c, k)) + '"></div>'; }).join("") + "</div>";
    ph.appendChild(t); ph.classList.add("sw");
    /* Kuvan lataus epäonnistuu tai jää kesken: yritetään kuvapalvelun kautta ja uudelleen, ei jää rikkinäistä kuvaa */
    Array.prototype.forEach.call(t.querySelectorAll("img"), function (im) {
      var fix = function () { var o = im.getAttribute("data-src"); if (!o) return; if (!im.__w) { im.__w = 1; im.src = wsv(o, 800, 82); } else if (!im.__r) { im.__r = 1; setTimeout(function () { im.src = wsv(o, 800, 82) + "&r=1"; }, 1500); } };
      im.addEventListener("error", fix);
      im.addEventListener("load", function () { clearTimeout(im.__t); });
      im.__go = function () { clearTimeout(im.__t); im.__t = setTimeout(function () { if (!im.naturalWidth) fix(); }, 5000); };
    });
    var d = document.createElement("div"); d.className = "cdots";
    d.innerHTML = U.map(function (u, k) { return '<i data-i="' + k + '"' + (k === 0 ? ' class="on"' : "") + "></i>"; }).join(""); ph.appendChild(d);
    var cur = 0, ims = t.querySelectorAll("img"), cin = t.firstChild, W = 0;
    /* Kuvarata liikkuu GPU:lla (transform), ei vieritä sivun asettelua: sulava myös kun sivua on vierittänyt pitkälle */
    function put(x, anim) { cin.style.transition = anim ? "transform .26s cubic-bezier(.2,.8,.2,1)" : "none"; cin.style.transform = "translate3d(" + x + "px,0,0)"; }
    function load(k) { for (var j = k; j <= k + 2 && j < ims.length; j++) if (ims[j] && !ims[j].getAttribute("src")) { ims[j].src = ims[j].getAttribute("data-src"); if (ims[j].__go) ims[j].__go(); } }
    function to(k, smooth) {
      k = Math.max(0, Math.min(U.length - 1, k)); W = t.clientWidth || W; cur = k; put(-k * W, smooth);
      Array.prototype.forEach.call(d.children, function (x, j) { x.className = j === k ? "on" : ""; }); load(k);
    }
    /* Sormi vie kuvia vain vaakasuunnassa; pystysuuntainen liike vierittää sivua (touch-action: pan-y) */
    (function () {
      var sx = 0, sy = 0, dir = 0, lx = 0, lt = 0, vx = 0, dx = 0, raf = 0;
      t.addEventListener("touchstart", function (e) { var p = e.touches[0]; sx = lx = p.clientX; sy = p.clientY; W = t.clientWidth; dir = 0; dx = 0; lt = Date.now(); vx = 0; load(cur); }, { passive: true });
      t.addEventListener("touchmove", function (e) {
        var p = e.touches[0]; dx = p.clientX - sx; var dy = p.clientY - sy;
        if (!dir && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) dir = Math.abs(dx) > Math.abs(dy) * 1.2 ? 1 : 2;
        if (dir !== 1) return;
        e.preventDefault();
        var now = Date.now(); if (now > lt) vx = (p.clientX - lx) / (now - lt); lx = p.clientX; lt = now;
        var x = dx; if ((cur === 0 && dx > 0) || (cur === U.length - 1 && dx < 0)) x = dx * 0.3;
        if (!raf) raf = requestAnimationFrame(function () { raf = 0; put(-cur * W + x, false); });
      }, { passive: false });
      var end = function () {
        if (dir !== 1) return; dir = 0;
        var k = cur; if (dx < -W * 0.2 || vx < -0.35) k = cur + 1; else if (dx > W * 0.2 || vx > 0.35) k = cur - 1;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        to(k, true);
      };
      t.addEventListener("touchend", end, { passive: true }); t.addEventListener("touchcancel", end, { passive: true });
    })();
    var pv = document.createElement("button"), nx = document.createElement("button");
    pv.type = nx.type = "button"; pv.className = "cnav cp"; nx.className = "cnav cn"; pv.textContent = "‹"; nx.textContent = "›"; pv.setAttribute("aria-label", "Edellinen kuva"); nx.setAttribute("aria-label", "Seuraava kuva");
    function stop(e) { e.preventDefault(); e.stopPropagation(); }
    pv.addEventListener("click", function (e) { stop(e); to(cur - 1, true); }); nx.addEventListener("click", function (e) { stop(e); to(cur + 1, true); });
    d.addEventListener("click", function (e) { var i = e.target.closest("i"); stop(e); if (i) { to(+i.getAttribute("data-i"), true); } });
    ph.appendChild(pv); ph.appendChild(nx);
  }
  var SWIO1 = null, SWIO2 = null;
  function swWatch(w) {
    if (w.__sww) return; w.__sww = 1;
    if (!window.IntersectionObserver) { buildSwipe(w); swWarm(w, 3); return; }
    if (!SWIO1) {
      SWIO1 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { buildSwipe(e.target); swWarm(e.target, 2); } }); }, { rootMargin: "500px 0px" });
      SWIO2 = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { buildSwipe(e.target); swWarm(e.target, 5); } }); }, { rootMargin: "-20% 0px -20% 0px" });
    }
    SWIO1.observe(w); SWIO2.observe(w);
  }
  function swScan(n) { if (!n || n.nodeType !== 1) return; if (n.matches && n.matches(".xl .car .phw")) swWatch(n); var l = n.querySelectorAll ? n.querySelectorAll(".xl .car .phw") : []; for (var i = 0; i < l.length; i++) swWatch(l[i]); }
  new MutationObserver(function (ms) { ms.forEach(function (m) { for (var i = 0; i < m.addedNodes.length; i++) swScan(m.addedNodes[i]); }); }).observe(document.body, { childList: true, subtree: true });
  swScan(document.body);
  /* Kosketus tai hiiri: lataa heti seuraavat kuvat */
  ["touchstart", "mouseover"].forEach(function (ev) { document.addEventListener(ev, function (e) { var w = e.target && e.target.closest ? e.target.closest(".xl .car .phw") : null; if (w) { buildSwipe(w); swWarm(w, 5); } }, { passive: true, capture: true }); });
  /* Ei-rekisteröitävä auto (Patrik 13.12.2026): vain varoitus, auto pysyy sivulla. Tunnistus scripts/rekisterointi.mjs → c.eiRek (syy), teksti sama kuin config/ei-rekisteroitavat.json */
  var EIREK_TXT = "Huomio: Ei ole rekisteröitävissä tieliikennekäyttöön Suomessa (soveltuu vain suljetulle alueelle, kilpakäyttöön tai vientiin EU:n ulkopuolelle).";
  function eiRekHtml(c, full) { return c.eiRek ? '<div class="eirek' + (full ? " eirek-d" : "") + '" role="alert"><b>' + esc(EIREK_TXT) + "</b>" + (full ? "<small>Tunnistuksen syy: " + esc(c.eiRek) + "</small>" : "") + "</div>" : ""; }
  /* Hintakaranteeni S-04 (Patrik 15.12.2026): verotusarvo moninkertainen ostohintaan nähden -> huomautus, ei nosteta etusivulle. Merkintä c.hintaTarkistus tulee yöajosta, hintoja ei muuteta. */
  function hintaTarkHtml(c, full) { return c.hintaTarkistus ? '<div class="eirek hintatark' + (full ? " eirek-d" : "") + '" role="note"><b>Hinta tarkistetaan</b>' + (full ? "<small>Verotusarvo poikkeaa tavallista enemmän ostohinnasta. Lopullinen hinta vahvistetaan ennen tarjousta.</small>" : "") + "</div>" : ""; }
  /* Vaurio- / projekti- / Rebuilt-ajoneuvo (Patrik 16.12.2026): auto pysyy sivulla, mutta kortissa ja avatussa ilmoituksessa on korostettu varoitus. Vain näyttö: hintoja, suodattimia ja julkaisusääntöä ei muuteta. */
  var VAURIO_TXT = "Huomio: Vaurio- / projekti- / Rebuilt-ajoneuvo \u2013 auton kunto ja rekisteröintikelpoisuus tarkistetaan aina ennen ostoa. Verotusarvo lasketaan ehjän vastaavan auton mukaan.";
  var VAURIO_TUONTI = "Tämän auton verotusarvo perustuu osin tuontikustannukseen eli auton omaan ostohintaan, ei pelkästään ehjän vastaavan auton hintaan. Tarkista verotusarvo erikseen ennen ostoa.";
  function vaurio(c) {
    var t = String(c.titleStatus || (c.fb && c.fb.title) || "");
    if (t && !/^clean$/i.test(t) && /salvage|rebuil|flood|lemon|junk|parts|non-?repair|reconstruct|brand|total|wreck|damag/i.test(t)) return t;
    if (c.lowPrice) return "hinta selvästi alle saman mallin";
    if (/\b(project|salvage|rebuilt|wrecked|damaged|flood(ed)?)\b/i.test(String(c.title || ""))) return "otsikko";
    return "";
  }
  function vaurioHtml(c, full) {
    if (!vaurio(c)) return "";
    var tuonti = full && c.autovero && /tuontihinta/.test(String(c.autovero.mKey || ""));
    return '<div class="vaurio' + (full ? " vaurio-d" : "") + '" role="alert"><b>' + esc(VAURIO_TXT) + "</b>" + (full ? "<small>Tunnistuksen syy: " + esc(vaurio(c)) + (tuonti ? ". " + esc(VAURIO_TUONTI) : "") + "</small>" : "") + "</div>";
  }
  /* S-18 (Patrik 23.12. ja 25.12.2026): kortilla ja avatussa ilmoituksessa näkyy selkokielellä, milloin hinta on tarkistettu ja kuinka vanha ilmoitus on.
     "Hinta tarkistettu" vain, kun lähde on vahvistanut hinnan (eBay priceAt); muilla näkyy, milloin ilmoitus nähtiin lähteessä. */
  function lahdeAika(v) { var x = v ? new Date(String(v).replace(" ", "T")) : null; return x && !isNaN(x) ? x : null; }
  function ikaTxt(listedAt) {
    var l = lahdeAika(listedAt), n = l ? Math.floor((Date.now() - l.getTime()) / 864e5) : -1;
    if (n < 0) return "ilmoituksen ikä ei tiedossa";
    return n === 0 ? "ilmoitus lisätty tänään" : "ilmoitus " + n + (n === 1 ? " päivä" : " päivää") + " vanha";
  }
  function ikaRivi(c) {
    var t = lahdeAika(c.priceAt), sn = t ? null : lahdeAika(c.seen && String(c.seen).slice(0, 10) + "T12:00:00"), out = [];
    if (t) out.push("Hinta tarkistettu " + t.toLocaleDateString("fi-FI"));
    else if (sn) out.push("Nähty lähteessä " + sn.toLocaleDateString("fi-FI"));
    out.push(ikaTxt(c.listedAt));
    var s = out.join(" · ");
    return '<p class="ikar">' + esc(s.charAt(0).toUpperCase() + s.slice(1)) + "</p>";
  }
  function card(c, i) {
    /* Jokaisella kortilla samat neljä tietoa samassa järjestyksessä (Patrik 7.12.2026); puuttuva tieto näkyy viivana */
    var eng = cardEng(c).replace(/[()]/g, "").replace(".", ",");
    var rows = [["Vuosimalli", c.year], ["Mittarilukema", kmTxt(c)], ["Polttoaine", String(c.fuel || "").replace(/\s*\(.*\)\s*$/, "")], ["Moottori", c.fuel === "Sähkö" ? "Sähkö" : eng ? eng + " l" : ""]];
    var sp = rows.map(function (r) { return "<dt>" + r[0] + ":</dt><dd>" + esc(r[1] || "–") + "</dd>"; }).join("");
    var n = Math.max(+c.photos || 1, 1);
    return '<a class="car" data-id="' + esc(c.id) + '" href="' + esc(MODE === "featured" ? "" : LISTURL) + '#' + esc(c.id) + '">' +
      '<div class="phw" data-n="' + n + '">' + photo(c, null, i === 0) + "</div>" +
      '<div class="cmain"><h3><span class="tt">' + esc(cardName(c)) + '</span></h3><dl class="specs">' + sp + "</dl>" + ikaRivi(c) +
      (function (b) { return b ? '<div class="badges">' + b + "</div>" : ""; })(saveBadge(c)) + vaurioHtml(c) + eiRekHtml(c) + hintaTarkHtml(c) + "</div>" +
      '<div class="cside"><div class="price"><b>' + eur(Math.round((c.total.lo + c.total.hi) / 200) * 100) + alkHtml(c) + '</b><small>Hinta Suomessa, kaikki kulut mukana</small></div>' +
      '<div class="row arvo r1"><span>Sama malli Suomessa</span> <b' + (isRare(c) ? ' class="rc"' : "") + ">" + (fleetTxt(c) || "–") + "</b></div>" +
      conf(c) +
      "</div></a>";
  }

  /* Teho: valmistajan hv ensisijaisesti; kW:sta laskettu hv vain, jos arvion heitto on enintään noin 10 hv (7 kW), muuten pelkkä kW */
  /* Valmistajan amerikkalainen hp suomalaisiksi hevosvoimiksi (hv, 735,5 W) */
  function hvHp(hp) { return Math.round(hp * 1.01387); }
  /* Kortin otsikko: ilman vuosimallia, moottorin koko suluissa viimeisenä (ei sähköautoille), esim. "Chevrolet Corvette 2LT (6.2)" */
  /* Kakkososio: Arvo Suomessa ja Ero näytetään vain, kun malli on yleinen JA auto on Suomen hintaa halvempi; muuten Sama malli Suomessa (kpl) */
  function noCmp(c) { if (isRare(c)) return true; return !(c.saving > 0); }
  /* Huomautukset selkokielelle: tekniset varoitukset yhdistetään yhdeksi lyhyeksi lauseeksi, jonka kuka tahansa ymmärtää */
  function plainWarn(W, ev) {
    W = W || []; var out = [], why = "";
    W.forEach(function (w) {
      if (/käyttöön ennen/.test(w)) { out.push(w); return; }
      if (/verotettu harvoin|vähän verotuspäätöksiä|vähän tietoa|lähimmästä yleisestä/.test(w)) { if (!why) why = "Tästä mallista tai versiosta on Suomessa vähän vertailutietoa"; return; }
      if (/vanhempi|ajettu|Ajokilometrit/.test(w)) { if (!why) why = "Auto on vanhempi tai enemmän ajettu kuin useimmat Suomessa verotetut"; return; }
      if (/EPA-datassa|poikkeaa paljon/.test(w)) { if (!why) why = "Auton tarkka versio pitää vielä varmistaa"; return; }
      out.push(w);
    });
    if (why) out.unshift(why + ", joten " + (ev ? "auton arvo Suomessa on" : "autoveron arvio on") + " tavallista epävarmempi. Tarkistamme tiedot ja kerromme tarkan summan tarjouksessa.");
    return out;
  }
  /* Sisustus selkokielellä: myyjän englanninkielinen kuvaus väriksi ja materiaaliksi, esim. "with Ebony Premium Synthetic" -> "Musta keinonahka" */
  function interiorFi(v) {
    var t = String(v || "").toLowerCase(); if (!t.trim()) return null;
    var mat = /nap+a/.test(t) ? "nappanahka" : /synthetic|leatherette|vinyl|sensatec|vegan|weavetech|artico/.test(t) ? "keinonahka" : /suede|alcantara|microfib/.test(t) ? "alcantara" : /leather|nahka|mulan|laredo/.test(t) ? "nahka" : /cloth|fabric|kangas/.test(t) ? "kangas" : "";
    var C = [[/black|ebony|jet|onyx|charcoal|graphite|eclipse|night|obsidian/, "Musta"], [/gr[ae]y|slate|zinc|ash|titanium|pewter|platinum/, "Harmaa"], [/brown|brandy|cognac|saddle|mocha|acorn|chestnut|espresso/, "Ruskea"], [/beige|sand|tan\b|caraway|caramel|almond|natural|parchment|oyster|cream/, "Beige"], [/white|ivory/, "Valkoinen"], [/red|adrenaline|carmine|crimson|burgundy/, "Punainen"], [/blue|navy/, "Sininen"], [/orange/, "Oranssi"], [/green|cypress/, "Vihreä"]];
    var best = null, bi = 1e9; C.forEach(function (x) { var m = t.search(x[0]); if (m >= 0) { if (m < bi) { bi = m; best = x[1]; } } });
    if (best) return best + (mat ? " " + mat : "");
    if (mat) return mat.charAt(0).toUpperCase() + mat.slice(1);
    return null; /* ei tunnistettavaa tietoa (esim. "Custom Trim…"): rivi jätetään pois */
  }
  function cardName(c) { return String(c.title || "").replace(/^\s*(19|20)\d\d\s+/, ""); }
  function cardEng(c) {
    if (c.fuel === "Sähkö") return "";
    var m = null, sp = (c.spec || []).filter(function (r) { return r[0] === "Moottori"; })[0];
    if (sp) m = String(sp[1]).match(/(\d+)[,.](\d)\s*l/i);
    if (!m) m = String(c.engine || "").match(/(\d+)\.(\d)\s*L/i);
    return m ? "(" + m[1] + "." + m[2] + ")" : "";
  }
  function cardTitle(c) { var e = cardEng(c); return cardName(c) + (e ? " " + e : ""); }
  /* Pitkä otsikko lyhennetään niin, että moottorin koko näkyy aina lopussa: "Range Rover Sport P400… (3.0)" */
  function fitTitle(h) {
    var n = h.getAttribute("data-n"), e = h.getAttribute("data-e");
    if (!h.clientWidth) return;
    var T = h.querySelector(".tt") || h;
    h.classList.add("fit"); T.textContent = n + " " + e;
    var max = parseFloat(getComputedStyle(h).lineHeight) * 2 + 2;
    if (T.scrollHeight > max) {
      var lo = 0, hi = n.length;
      while (lo < hi) { var k = Math.ceil((lo + hi) / 2); T.textContent = n.slice(0, k).replace(/[\s,.-]+$/, "") + "… " + e; if (T.scrollHeight > max) hi = k - 1; else lo = k; }
      T.textContent = n.slice(0, lo).replace(/[\s,.-]+$/, "") + "… " + e;
    }
  }
  var TRO = window.ResizeObserver ? new ResizeObserver(function (L) { L.forEach(function (x) { fitTitle(x.target); }); }) : null;
  var fitQ = 0;
  if (window.MutationObserver) new MutationObserver(function () { if (!fitQ) fitQ = requestAnimationFrame(function () { fitQ = 0; fitTitles(); }); }).observe(root, { childList: true, subtree: true });
  function fitTitles() {
    Array.prototype.forEach.call(root.querySelectorAll("h3[data-e]:not([data-ro])"), function (h) { h.setAttribute("data-ro", ""); if (TRO) TRO.observe(h); else fitTitle(h); });
  }
  function kwHvOk(c, A) { if (c.hp) return true; if (/ZL1|HELLCAT|GT500|SHELBY|Z06|ZR1|E-RAY|SRT|TRACKHAWK|DEMON|REDEYE|SCAT|RAPTOR|BLACKWING|\bV\b/i.test((c.title || "") + " " + (c.trim || ""))) return false; return !!(A && A.kw && A.kwSp != null && A.kwSp <= 7); }
  function tehoTxt(c, A, both) {
    if (c.hp) return hvHp(c.hp) + " hv" + (both ? " / " + Math.round(c.hp * 0.7457) + " kW" : "");
    if (!A || !A.kw) return "";
    if (kwHvOk(c, A)) { var hv = Math.round(A.kw / 0.7355); return hv + " hv" + (both ? " / " + A.kw + " kW" : ""); }
    return A.kw + " kW";
  }
  /* Ryhmän otsikkorivi hintaerittelyssä (summa ilman valintojen vaikutusta) */
  function grpHead(t, note, r, g) { return '<div class="ln grp" data-g="' + g + '"><div class="t">' + t + '</div><div class="d">' + note + '</div><div class="v">' + (r ? '<span class="xgrp" data-lo="' + r[0] + '" data-hi="' + r[1] + '">' + rng(r[0], r[1]) + "</span>" : "") + "</div></div>"; }
  var GRP_NOTE = "Arvio. Tulli, arvonlisävero ja autovero maksetaan viranomaisille, ja EU-muutostyöt korjaamolle. Nämä kulut veloitetaan toteutuneen mukaan, eli lopullinen summa voi poiketa arviosta kumpaankin suuntaan.";
  function line(t, d, v, chip) { return '<div class="ln"><div class="t">' + t + (chip ? '<span class="chip">' + chip + "</span>" : "") + '</div><div class="d">' + d + '</div><div class="v">' + v + "</div></div>"; }
  var REG_FAST = 200; /* pikarekisteröinnin (48 h) lisähinta perusrekisteröintiin */
  /* täysvakuutus kuljetukselle: 1,5 % auton hinnasta, vähintään 150 € */
  function taxModal(sec, btn) {
    var old = document.getElementById("xl-taxm"); if (old) old.parentNode.removeChild(old);
    if (!sec) { if (btn) btn.style.display = "none"; return; }
    var m = document.createElement("div");
    m.id = "xl-taxm"; m.className = "xl xl-taxm"; m.hidden = true;
    m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Autoveron erittely");
    m.innerHTML = '<div class="tm-bar"><button type="button" class="tm-x" aria-label="Sulje ja palaa ilmoitukseen">‹ Takaisin</button></div><div class="tm-body"></div>';
    /* erittelyssä kaikki selitykset auki, ei ?-nappeja */
    Array.prototype.forEach.call(sec.querySelectorAll(".qh"), function (q) { q.parentNode.removeChild(q); });
    Array.prototype.forEach.call(sec.querySelectorAll(".qht"), function (t) { t.hidden = false; });
    m.querySelector(".tm-body").appendChild(sec);
    document.body.appendChild(m);
    var pushed = false;
    function shut(fromPop) {
      if (m.hidden) return;
      m.hidden = true; document.documentElement.style.overflow = "";
      if (pushed) { pushed = false; if (!fromPop) history.back(); }
    }
    function open() {
      m.hidden = false; m.scrollTop = 0; document.documentElement.style.overflow = "hidden";
      try { history.pushState({ xlTax: 1 }, ""); pushed = true; } catch (e) {}
    }
    m.shut = shut;
    if (btn) btn.addEventListener("click", open);
    m.querySelector(".tm-x").addEventListener("click", function () { shut(false); });
    m.addEventListener("keydown", function (e) { if (e.key === "Escape") shut(false); });
  }
  /* selaimen takaisin-ele sulkee erittelyn eikä poistu ilmoitukselta */
  window.addEventListener("popstate", function () { var m = document.getElementById("xl-taxm"); if (m) if (m.shut) m.shut(true); });
  var QL = '<button type="button" class="qh ql" aria-label="Näytä selitys" aria-expanded="false">?</button>';
  var DET = [150, 450]; /* detailing: peruspesu ja sisäpuhdistus / kiillotus, vahaus ja syväpuhdistus */
  /* valikollinen hintarivi: kiinni näkyy lyhyt nimi, auki pitkä; arvo = perushinta + valinnan lisähinta */
  /* rt: oletusvalinnan oikealla näkyvä teksti (esim. hintahaarukka); x[3] = vaihtoehto ilman hintaa valikossa */
  function opt(t, base, o, info, rt) {
    return line(t + (info ? " " + QL : ""), '<span class="regw"><span class="regshow">' + o[0][0] + '</span><select class="regsel xo" data-base="' + base + '"' + (rt ? ' data-rt="' + rt + '"' : "") + ' aria-label="' + t + '">' +
      o.map(function (x) { return '<option value="' + x[2] + '" data-s="' + x[0] + '">' + (x[3] ? x[1] : x[1] + " " + eur(base + x[2])).replace(/ /g, "\u00a0") + "</option>"; }).join("") + "</select></span>" + (info ? '<span class="qht" hidden>' + info + "</span>" : ""), '<span class="xov">' + (rt || eur(base + o[0][2])) + "</span>");
  }
  /* Tullin selitys selkokielellä (Patrik 7.12.2026): tulli lasketaan aina ilman alkuperäetuutta (N2 22 %). Valmistusmaa: rows.made
     (NHTSA vPIC PlantCountry tai VIN-koodi). USA:ssa valmistetulle näytetään mahdollinen EU:n USA-alkuperäetuus ja säästö rows.usSave. */
  function madeName(c) {
    var R = c.rows || {};
    if (R.made) return R.made;
    if (/^7[F-Z0-9]/i.test(c.vin || "")) return "Yhdysvallat";
    return { "1": "Yhdysvallat", "4": "Yhdysvallat", "5": "Yhdysvallat", "2": "Kanada", "3": "Meksiko", J: "Japani", K: "Etelä-Korea", L: "Kiina", S: "Iso-Britannia", W: "Saksa", Y: "Ruotsi", Z: "Italia", V: "Ranska tai Espanja" }[String(c.vin || "").charAt(0).toUpperCase()] || "";
  }
  /* Kanadasta ostettava auto (27.12.2026): oma rahti, CAD-kurssit, ei USA- eikä CETA-tullietua */
  function onCa(c) { return String(c.country || "").toUpperCase() === "CA"; }
  function dutyTxt(c) {
    var R = c.rows || {}, pct = R.dutyPct || 10, mn = madeName(c);
    var t = "Tulli on " + pct + " % auton hinnasta ja kuljetuksesta, ja se maksetaan Suomen Tullille." +
      (pct === 22 ? (R.cn === "8704" && (c.vcl || []).indexOf("N2") >= 0 ? " Yli 3 500 kg:n kuorma-auto tai pickup (N2) tullataan tavara-autona (nimike 8704), jolloin tulli on 22 %." : " Avolava-auto, jonka lava on pitkä akseliväliin nähden, tullataan tavara-autona (nimike 8704), ja yli 2,8 litran moottorilla tulli on 22 %.") : "");
    t += fxtTxt(c);
    if (onCa(c)) return t + (mn ? " Valmistusmaa on " + mn + (R.madeSrc === "vPIC" ? " (NHTSA:n tehdastieto)." : " (VIN-koodi).") : "") + " Auto ostetaan Kanadasta, joten hinnassa on aina normaali tulli. " +
      (mn === "Yhdysvallat" ? "USA-alkuperän 0 % tulli edellyttää näyttöä suorasta kuljetuksesta USA:sta, eikä sitä ole laskettu mukaan." : mn === "Kanada" ? "EU:n ja Kanadan CETA-sopimuksen 0 % tulli edellyttää viejän alkuperäselvitystä, jota käytetylle autolle ei yleensä saa, joten sitä ei ole laskettu mukaan." : "");
    if (R.usZero) return "Auto on valmistettu Yhdysvalloissa" + (R.madeSrc === "vPIC" ? " (NHTSA:n tehdastieto)" : " (VIN-koodi)") + ". EU:n USA-alkuperäetuuskohtelun (asetus EU 2026/1455) ansiosta tulli on 0 %, kun autolle saadaan alkuperätodistus ja se kuljetetaan suoraan USA:sta Suomeen. Hinta on laskettu tällä oletuksella: säästö on noin " + eur(R.usSave) + " (tulli " + eur(R.dutyStd || 0) + " ja sen arvonlisävero). Jos alkuperätodistusta ei saada, tulli on " + (R.dutyStdPct || 10) + " % eli noin " + eur(R.dutyStd || 0) + " ja loppuhinta nousee " + eur(R.usSave) + "." + fxtTxt(c);
    if (R.usSave > 0) return t + " Auto on valmistettu Yhdysvalloissa" + (R.madeSrc === "vPIC" ? " (NHTSA:n tehdastieto)" : " (VIN-koodi)") + ". EU:n USA-alkuperäetuuskohtelun (asetus EU 2026/1455) ansiosta tulli voi olla 0 %, jos autolle saadaan alkuperätodistus ja se kuljetetaan suoraan USA:sta. Silloin säästö on noin " + eur(R.usSave) + " (tulli ja sen arvonlisävero). Hinnassa tulli on mukana, koska etuus varmistuu vasta tullauksessa.";
    return t + (mn ? " Auto on valmistettu maassa " + mn + ", vaikka se ostetaan USA:sta, joten siihen sovelletaan normaalia tullia." : " Valmistusmaata ei saatu selville, joten tulli on laskettu normaalina.") + (R.madeSrc === "vPIC" ? " Tieto on NHTSA:n tehdasrekisteristä." : " Valmistusmaa näkyy VIN-koodista.");
  }
  /* CARB-päästötodistuksen verosäästöhuomautus (Patrik 11.12.2026): vain tieto ostajalle, hintaan ja autoveroarvioon ei vaikuta (A.carb = {co2, p, save}).
     Esim. "CARB-päästötodistuksella (tarkista konepellin tarra): laskennallinen CO₂ n. 96 g/km (vero 6,5 %) – arvioitu verosäästö n. 2 400 €." */
  /* Kilometrikorjaus (Patrik 13.12.2026, scripts/verotusarvo.mjs kmKorjaus): mittarilukema vs. tyypillinen ajo (18 000 km/v x ikä) */
  function kmAdjTxt(K) {
    var f = function (n) { return fmt(n) + " km"; };
    if (K.vahvistamaton) return "Ilmoituksen mittarilukemaa ei voitu vahvistaa: laskennassa on käytetty saman ikäisen auton tyypillistä ajoa noin " + f(K.km) + ". Tarkista todellinen mittarilukema ennen ostoa.";
    if (K.puuttuu && K.raaka) return "Myyjä ilmoittaa lukeman " + fmt(K.raaka) + ", mutta ei kerro, onko se kilometrejä vai maileja. Laskennassa on käytetty saman ikäisen auton tyypillistä ajoa noin " + f(K.km) + ". Tarkista lukema myyjältä.";
    if (K.puuttuu) return "Mittarilukema puuttuu ilmoituksesta: laskennassa on käytetty saman ikäisen auton tyypillistä ajoa noin " + f(K.km) + " (ei 0 km). Tarkista todellinen mittarilukema myyjältä.";
    return "Mittarilukema " + f(K.km) + ", saman ikäisen auton tyypillinen ajo noin " + f(K.typ) + ". Verohallinnon päätösten ikä- ja km-malli on mukana arvossa; vaikutus tyypilliseen ajoon verrattuna " + (K.effPct >= 0 ? "+" : "−") + String(Math.abs(K.effPct)).replace(".", ",") + " %." + (K.cut ? " Korjausta leikattu ääripäissä (" + esc(K.why) + "): arvo " + (K.factor < 1 ? "laski" : "nousi") + " " + String(Math.abs(Math.round((K.factor - 1) * 1000) / 10)).replace(".", ",") + " %." : "");
  }
  function carbNote(A) {
    var B = A && A.carb; if (!B || !(B.save > 0)) return "";
    return '<br><span class="carb">CARB-päästötodistuksella (tarkista konepellin tarra): laskennallinen CO₂ n. ' + fmt(B.co2) + " g/km (vero " + String(B.p).replace(".", ",") + " %) – arvioitu verosäästö n. " + eur(B.save) + ".</span>";
  }
  /* Ennen 1.1.2008 käyttöön otetun auton veroprosentin selite (Patrik 16.12. ja 25.12.2026): vain teksti, ei vaikuta veroon eikä hintaan.
     Näytetään, kun prosentti tulee ikäluokkataulukosta (calc-vero.js oldRate). */
  function oldTaxNote(A) {
    if (!A || !(+A.p > 0)) return "";
    if (!/ikäluokkataulukko/i.test(String(A.pSrc || "")) && !/^ennen 2008/i.test(String(A.co2src || ""))) return "";
    return '<br><span class="xold">Miten veroprosentti määräytyy? Ennen 1.1.2008 käyttöön otetun auton autoveroa ei lasketa CO₂-päästöistä, koska päästöihin perustuva vero tuli voimaan vasta 1.1.2008. Veroprosentti arvioidaan Verohallinnon toteutuneiden päätösten perusteella auton käyttöönottovuoden ja moottorin koon mukaan. Yksittäisen auton vero voi olla arviota suurempi tai pienempi.</span>';
  }
  /* USA-alkuperätulli 0 % vähennetty hinnasta (Patrik 11.12.2026, rows.usZero / dutyStd / dutyStdPct, scripts/price.mjs) */
  function usZeroNote(c) {
    var R = c.rows || {}, k = fxtNote(c);
    return "Tulli 0 % (alkuperätodistuksella ja suoralla kuljetuksella – säästö " + eur(R.usSave) + ", ilman todistusta tulli " + (R.dutyStdPct || 10) + " %)" + (k ? "<br>" + k : "");
  }
  function dutyNote(c) {
    var R = c.rows || {}, mn = madeName(c), k = fxtNote(c);
    if (R.usSave > 0) return "Valmistettu USA:ssa: alkuperätodistuksella 0 % (EU 2026/1455), säästö n. " + eur(R.usSave) + (k ? "<br>" + k : "");
    return (mn && R.made ? "Valmistusmaa " + esc(mn) : "") + (k ? (mn && R.made ? "<br>" : "") + k : "");
  }
  /* Tullin vahvistama kuukausikurssi (tulli + ALV lasketaan sillä, auton hinta pankin päiväkurssilla), scripts/customs-rate.mjs */
  function fxNum(r) { return String((+r).toFixed(4)).replace(".", ","); }
  function fxtNote(c) {
    if (c.fxTCad && +c.fxTCad.rate > 0) { var q = String(c.fxTCad.kk || "").split("-"); return "Tullin kurssi 1 € = " + fxNum(c.fxTCad.rate) + " CAD" + (q.length === 2 ? " (" + (+q[1]) + "/" + q[0] + ")" : ""); }
    var T = c.fxT; if (!T || !(+T.rate > 0)) return "";
    var kk = String(T.kk || "").split("-");
    return "Tullin kurssi 1 € = " + fxNum(T.rate) + " $" + (kk.length === 2 ? " (" + (+kk[1]) + "/" + kk[0] + ")" : "");
  }
  function fxtTxt(c) {
    if (c.fxTCad && +c.fxTCad.rate > 0) return " Tulli ja arvonlisävero lasketaan kuukausikurssilla 1 € = " + fxNum(c.fxTCad.rate) + " CAD (" + (/^Tulli/.test(c.fxTCad.src || "") ? "Tulli" : "EKP:n kurssi Tullin säännöllä") + "), auton hinta päiväkurssilla 1 € = " + fxNum(c.fxCad) + " CAD.";
    var T = c.fxT; if (!T || !(+T.rate > 0)) return "";
    return " Tulli ja arvonlisävero lasketaan Tullin vahvistamalla kuukausikurssilla 1 € = " + fxNum(T.rate) + " $ (" + esc(/^Tulli/.test(T.src || "") ? "Tulli" : "EKP:n kurssi Tullin säännöllä: edellisen kuun toiseksi viimeinen keskiviikko") + ")" +
      (+c.fx > 0 ? ", auton hinta pankin päiväkurssilla 1 € = " + fxNum(c.fx) + " $." : ".");
  }
  /* eBay-ilmoitus: alkuperäinen kohdelinkki ja hinnan päivitysaika (eBayn käyttöehdot) */
  /* S-18 (Patrik 15.12.2026): avatun ilmoituksen Hinta tarkistettu -leima ja ilmoituksen ikä. */
  function tarkBox(c) {
    /* S-18 (tarkennus 17.12.2026): "Hinta tarkistettu" vain, kun lähde on oikeasti vahvistanut hinnan (eBay priceAt). Muilla lähteillä (MarketCheck, Facebook) näytetään ajankohta, jolloin ilmoitus nähtiin lähteessä viimeksi (seen), eikä yöajon aikaa, koska yöajo ei tarkista näiden hintaa uudelleen. Yli 3 pv vanhaan näkemään lisätään varoitus. */
    var fmtD = function (d) { return d.toLocaleDateString("fi-FI"); };
    var t = c.priceAt ? new Date(c.priceAt) : null, sn = c.seen ? new Date(String(c.seen).slice(0, 10) + "T12:00:00") : null, out = [], old = false;
    if (t && !isNaN(t)) out.push("Hinta tarkistettu " + fmtD(t) + " klo " + t.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" }));
    else if (sn && !isNaN(sn)) { out.push("Ilmoitus nähty lähteessä viimeksi " + fmtD(sn)); old = (Date.now() - sn.getTime()) / 864e5 > 3; }
    out.push(ikaTxt(c.listedAt));
    var txt = out.join(" · ");
    return '<p class="tark" style="margin:8px 0 0"><small style="color:var(--muted)">' + esc(txt.charAt(0).toUpperCase() + txt.slice(1)) + ". " + (old ? "Hinta voi olla muuttunut tai auto myyty jo. " : "") + (onCa(c) ? "Kanadan " : "USA-") + "ilmoitukset myydään nopeasti: vahvistamme saatavuuden ja hinnan ennen tarjousta.</small></p>";
  }
  function ebayBox(c) {
    if (c.src !== "ebay" || !/^https:\/\/www\.ebay\.com\/itm\/\d+$/.test(c.ebayUrl || "") || !hostIs(c.ebayUrl, "www.ebay.com")) return "";
    var t = c.priceAt ? new Date(c.priceAt) : null;
    return '<p class="ebl" style="margin:10px 0 0"><a href="' + esc(c.ebayUrl) + '" target="_blank" rel="noopener nofollow">Näytä ilmoitus eBayssa</a>' +
      (t && !isNaN(t) ? '<br><small style="color:var(--muted)">Hinta päivitetty eBaysta ' + t.toLocaleDateString("fi-FI") + " klo " + t.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" }) + "</small>" : "") + "</p>";
  }
  /* USA-auton muutoskulut omille riveilleen: vastaavuustodistus, EU-valomuutokset ja N2-nopeudenrajoitin.
     Valikko vasemmalla (Perus / Asiakas hoitaa itse), summa oikealla. Hintaan on laskettu haarukka min – max. */
  /* xo = lisävalinta { t: valinnan teksti, s: lyhyt nimi, add: [min, max] lisähinta, note: valittuna näkyvä huomautus }; after = rivin alle aina näkyvä teksti */
  function modOpt(t, r, info, warn, xo, after) {
    return line(t + " " + QL, '<span class="regw"><span class="regshow">Perus</span><select class="regsel xo xmod" data-base="0" data-rt="' + rng(r[0], r[1]) + '" aria-label="' + t + '">' +
      '<option value="0" data-dl="0" data-dh="0" data-s="Perus">Perus</option><option value="' + -Math.round((r[0] + r[1]) / 2) + '" data-dl="' + -r[0] + '" data-dh="' + -r[1] + '" data-s="Itse">' + "Asiakas hoitaa itse 0 €".replace(/ /g, "\u00a0") + "</option>" +
      (xo ? '<option value="' + Math.round((xo.add[0] + xo.add[1]) / 2) + '" data-dl="' + xo.add[0] + '" data-dh="' + xo.add[1] + '" data-s="' + xo.s + '" data-rt="' + rng(r[0] + xo.add[0], r[1] + xo.add[1]) + '">' + (xo.t + " +" + rng(xo.add[0], xo.add[1])).replace(/ /g, "\u00a0") + "</option>" : "") + "</select></span>" +
      '<span class="qht" hidden>' + info + "</span>" + (warn ? '<span class="modw">Huom: ' + warn + "</span>" : "") + (xo && xo.note ? '<span class="modw xvir" hidden>Huom: ' + xo.note + "</span>" : "") + (after || ""), '<span class="xov">' + rng(r[0], r[1]) + "</span>");
  }
  /* Valomuutoksen koostumus (Patrik 11.12.2026, scripts/mods.mjs lightParts): jokainen osa omalla rivillään */
  function lightList(R) {
    var P = R.lightParts; if (!P || !P.length) return "";
    return '<span class="lparts" style="display:block;font-size:.86em;color:var(--muted);margin-top:4px">' + P.map(function (x) {
      return esc(x.t) + ": " + (x.r[1] === 0 ? "0 €" : rng(x.r[0], x.r[1])) + (x.w ? " <small>(" + esc(x.w) + ")</small>" : "");
    }).join("<br>") + "</span>";
  }
  var MOD_END = " Lopullinen hinta tarkentuu, kun auto on nähty, ja laskutetaan todellisten kulujen mukaan. Jos hoidat tämän itse, valitse Asiakas hoitaa itse.";
  function modRows(R) {
    if (!R.coc) return "";
    var vir = !R.mod && R.modAdd ? { t: "Viritetty / muutettu auto", s: "Viritetty", add: R.modAdd, note: "Viritetty tai muutettu auto (esim. moottorin viritys, korotussarja, pakoputkisto, päästölaitteiden muutokset) vaatii muutoskatsastuksen ja selvityksen siitä, että auto täyttää käyttöönottovuotensa päästö- ja meluvaatimukset. Poistetut päästölaitteet (katalysaattori, hiukkassuodatin, EGR) on palautettava. Hintaan on lisätty vastaavuus- ja muutoskatsastusvaraus " + rng(R.modAdd[0], R.modAdd[1]) + ", ja lopullinen hinta tarkentuu, kun muutokset on selvitetty." } : null;
    /* Todistuksen ikä- ja merkkijaottelu (Patrik 14.12.2026, arviohinnat): vm <= 1997 0 €, eurooppalaiset merkit 1998+ 250–350 €, USA-merkit 1998+ 550–850 €, N2 250–450 €.
       Vanhat tallennetut arvot (cocWhy "vanha"/"perus") näytetään kuten ennen, kunnes seuraava yöajo päivittää ne. */
    var W = R.cocWhy, cocT = "Vaatimustenmukaisuus- ja vastaavuustodistus (katsastusta varten)" + (W === "ennen1998" ? ", auto ennen vuotta 1998" : W === "eu" ? ", eurooppalainen merkki" : W === "usa" ? ", USA-merkki (yksittäishyväksyntä)" : W === "N2" ? ", yli 3 500 kg" : W === "vanha" ? ", auto ennen vuotta 2001" : "");
    var cocInfo = "EU:n ulkopuolelta tuotava auto tarvitsee vaatimustenmukaisuus- ja vastaavuustodistuksen ennen rekisteröintiä. Hinnat ovat arvioita: ennen vuotta 1998 käyttöön otettu auto " + eur(0) + " (Traficomin siirtymäsäännöt, pelkkä rekisteröintikatsastus riittää), eurooppalainen merkki (esim. BMW, Mercedes-Benz, Audi, Porsche, Volvo, Volkswagen) vuodesta 1998 " + rng(250, 350) + ", USA-merkki (ei EU-tyyppihyväksyntää) vuodesta 1998 yksittäishyväksynnän vaatimustenmukaisuustodistus " + rng(550, 850) + " ja yli 3 500 kg:n kuorma-auto tai pickup (N2) " + rng(250, 450) + ", sisältäen N2-luokan vastaavuus- ja kuormankiinnitystodistukset. Viritetty tai muutettu auto +" + rng(400, 1200) + " lisäselvityksiin ja testeihin." + (R.mod ? " <b>Ilmoituksen tekstissä on muutokseen viittaava sana (" + esc(R.mod) + "), joten auto voi olla viritetty tai muutettu. Lisäselvitykset on laskettu mukaan.</b>" : "") + MOD_END;
    var cocRow = R.coc[1] === 0 ? line(cocT + " " + QL, '<span class="qht" hidden>' + cocInfo + "</span>", eur(0)) :
      modOpt(cocT, R.coc, cocInfo, R.mod ? "Ilmoituksessa mainitaan " + esc(R.mod) + ": auto voi olla viritetty tai muutettu. Hintaan on lisätty " + rng(400, 1200) + " lisäselvityksiin." : "", vir);
    return cocRow +
      modOpt(R.lightsTitle || "EU-valomuutokset (osat ja työ)", R.lights, (R.lightClass ? "Valomuutoksen laajuus riippuu auton vuosimallista (Traficomin ikärajat) ja valotekniikasta: vuosimalli 1994 ja vanhempi n. 250 €, 1995–1997 n. 490 €, 1998 ja uudemmat halogeenivalot n. 690 €, Xenon/HID n. 1 140 €, moderni LED n. 1 390 € ja urheiluautot (Corvette, Camaro, Mustang GT vm. 2018+) n. 1 650 €. Hinnat ovat arvioita, ei korjaamon hinnastoa. " : "") + "Valot muutetaan EU-määräysten mukaisiksi, esimerkiksi keltaiset takavilkut ja takasumuvalo. Ohjelmoinnilla tai polttimomuutoksella selviävät mallit " + rng(400, 900) + ", umpioiden vaihtoa tai johtosarjamuutoksia vaativat " + rng(1200, 2500) + ". Eurooppalaisissa merkeissä takavilkut ovat usein valmiiksi keltaiset (" + rng(200, 500) + "). <b>Tälle autolle " + rng(R.lights[0], R.lights[1]) + "</b> (" + esc(R.lightsWhy || "") + ")." + (R.lightParts ? " Hinta on laskettu tälle autolle työvaihe kerrallaan (ks. erittely alla). Osien hinnat ovat arvioita." : "") + MOD_END, "", null, lightList(R)) +
      (R.lim ? modOpt("Nopeudenrajoitin (89 km/h) ja kalibrointitodistus", R.lim, "Yli 3 500 kg:n kuorma-autoksi (N2) rekisteröitävään autoon asennetaan 89 km/h nopeudenrajoitin ja kalibrointitodistus. Arvio " + rng(550, 750) + " (keskiarvo 650 €), ei korjaamon hinnastoa." + MOD_END) : "");
  }
  /* USA-vientitullaus (AES-ilmoitus ja Title-käsittely) on ARVIO (Patrik 14.12.2026) kunnes huolintaliikkeiden tarjous vahvistaa summan */
  function aesRow(R) {
    if (!R.aes) return "";
    return line("USA-vientiselvitys ja omistuskirjan (Title) käsittely, arvio " + QL, '<span class="qht" hidden>Auton vieminen USA:sta vaatii vientiilmoituksen (AES) ja auton omistuskirjan (Title) käsittelyn. <b>Summa on arvio ' + (R.aesUsd ? rng(R.aesUsd[0], R.aesUsd[1]).replace(/ €$/, " $") : "") + ' (keskiarvo 200 $)</b> kunnes huolintaliikkeiden tarjous vahvistaa tarkan summan. Veloitetaan toteutuneen mukaan.</span>', rng(R.aes[0], R.aes[1]));
  }
  /* Tullirivi näkyy AINA, myös kun tulli on 0 € (Patrik 15.12.2026). USA-valmisteisella (tulli 0 %) heti rivin alla alkuperätodistuksen ehto. */
  var US_ORIGIN_WARN = "Tulli 0 % edellyttää valmistajan EU 2026/1455 -alkuperätodistusta ja suoraa kuljetusta USA:sta Suomeen. Ilman todistusta tulli on 10 / 22 % (+ ALV).";
  /* Kuljetusrivi: tavallinen konttirahti tai RoRo (Patrik 15.12.2026). RoRo, kun auto ei mahdu standardikonttiin (scripts/roro.mjs):
     selkokielinen rivinimi, syyt ja huomautus ajokuntoisuudesta. Tiedot: rows.kuljetusMuoto, rows.roro. */
  function shipRow(c, R) {
    var rek = R.rekka ? " Summassa on rekkakuljetus Ontariosta Montrealin satamaan, arviolta " + fmt(R.rekka.cad) + " CAD (n. " + eur(R.rekka.eur) + ")." : "";
    var where = c.city || c.state ? esc([c.city, c.state].filter(Boolean).join(", ")) : (origin(c).indexOf("KANADA") === 0 ? "Kanada" : "USA");
    if (R.kuljetusMuoto !== "roro" && onCa(c)) return line("Kuljetus " + where + " → Vantaa, arvio " + QL, '<span class="qht" hidden>Kuljetus Halifaxin tai Montrealin satamasta Suomeen.' + rek + ' Summa on arvio, kunnes huolintaliike vahvistaa sen. Kanadan vientiselvitys kuuluu huolitsijan työhön. Kanadan myyntivero (13–15 %) ei ole hinnassa: sitä ei makseta, kun autoliike luovuttaa auton suoraan kuljetusliikkeelle vientiä varten.</span>', rng(R.ship, R.shipHi));
    if (R.kuljetusMuoto !== "roro") return line("Kuljetus " + where + " → Vantaa", "", rng(R.ship, R.shipHi));
    var Z = R.roro || {}, why = (Z.syyt || []).map(esc).join("; "), M = c.roroMitat, dim = "";
    /* Käytetyt mitat ja kuutiot (Patrik 15.12.2026): lähde valmistaja / vPIC / mitattu / arvio. Pilkku desimaalierottimena. */
    if (M && M.pituusM > 0) {
      var f1 = function (n) { return String(n).replace(".", ","); }, SRC = { valmistaja: "valmistajan mitat", "valmistaja+vPIC": "valmistajan ja NHTSA:n mitat", vPIC: "NHTSA:n mitat", mitattu: "ilmoituksen mitat", "korityypin oletus": "korityypin turvallinen oletus, tarkkoja mittoja ei löytynyt" };
      dim = " Mitat: " + f1(M.pituusM) + " × " + f1(M.leveysM) + " × " + f1(M.korkeusM) + " m = " + f1(M.cbm) + " m³ (" + esc(SRC[M.lahde] || M.lahde) + ").";
    }
    return line("Merirahti Suomeen (RoRo-kuljetus – ei mahdu standardikonttiin, arvio)",
      "Lähtö: " + where + " → Vantaa." + (why ? " Syy: " + why + "." : "") + dim + rek +
      '<span class="xroro-n">RoRo-kuljetus edellyttää ajokuntoista autoa ilman irtotavaraa.</span>', rng(R.ship, R.shipHi));
  }

  function dutyRow(c) {
    var R = c.rows || {}, d = R.duty || [0, 0], zero = !!R.usZero || !(d[0] > 0);
    if (R.usZero) return line("Tulli 0 % " + QL, usZeroNote(c) + '<div class="xus">' + esc(US_ORIGIN_WARN) + "</div>" + '<span class="qht" hidden>' + dutyTxt(c) + "</span>", "0 €");
    if (!zero) return line("Tulli " + (R.dutyPct || 10) + " % " + QL, dutyNote(c) + '<span class="qht" hidden>' + dutyTxt(c) + "</span>", eur(d[0]));
    return line("Tulli " + QL, dutyNote(c) + '<span class="qht" hidden>' + dutyTxt(c) + "</span>", "0 €");
  }
  /* Myyjän käsittelymaksu (Doc Fee, Patrik 15.12.2026): ilmoituksen täsmällinen summa näytetään sellaisenaan, muuten rivillä on selvästi merkitty arvio
     (keskimääräinen 500 $, settings.json vienti.docFee.oletusUsd). Molemmat kuuluvat tullausarvoon (hinta + rahti + Doc Fee). Ei riviä Kanadan autoille eikä jos ilmoitus sanoo "no doc fee". */
  function docFeeRow(R) {
    if (!R.docFee) return "";
    var u = R.docFeeUsd ? fmt(R.docFeeUsd) + " $" : "", est = !!R.docFeeEst;
    return line("Myyjän käsittelymaksu (Doc Fee" + (est ? ", arvio" : "") + ") " + QL, '<span class="qht" hidden>' + (est
      ? "Yhdysvaltalainen autokauppias veloittaa lähes aina käsittelymaksun (Doc Fee) auton hinnan lisäksi. Ilmoituksessa ei kerrota summaa, joten rivillä on keskimääräinen arvio" + (u ? " (" + u + ")" : "") + ". Tarkka summa selviää ennen kauppaa ja hinta tarkistetaan sen mukaan."
      : "Myyjä mainitsee ilmoituksen tekstissä käsittelymaksun (" + u + "), joka maksetaan myyjälle auton hinnan lisäksi. Summa on poimittu suoraan ilmoitustekstistä.") +
      " Käsittelymaksu kuuluu EU:n tullikoodeksin mukaan tullausarvoon (hinta + rahti + käsittelymaksu), joten se vaikuttaa tulliin ja maahantuonnin arvonlisäveroon.</span>", eur(R.docFee));
  }
  var INSP_FULL = 250; /* laaja tarkastus paikan päällä ennen ostoa */
  function insFull(R) { return Math.max(150, Math.round(R.car * 0.015 / 10) * 10); }
  /* Näkyvissä oleva ilmoitus: saman auton uudelleenpiirto ei hyppää ylös; sivun päivitys palaa samaan kohtaan */
  var DETC = null, RESTD = false;
  /* Vierityksen ohjaus: jokainen siirtymä (uusi ilmoitus, paluu listaan) saa oman numeron. Vanhat ajastetut
     scrollTo-kutsut lopettavat, kun numero vaihtuu tai käyttäjä itse vierittää (kosketus, rulla, hiiri, näppäimistö). */
  var NAVG = 0;
  function onUser(f) { ["touchstart", "wheel", "mousedown", "keydown"].forEach(function (ev) { window.addEventListener(ev, f, { once: true, passive: true }); }); }
  function baseSig(c) { return JSON.stringify(c, function (k, v) { return k.charAt(0) === "_" ? undefined : v; }); }
  /* Historiaraportti: maksullinen, ostetaan ilmoituksen alaosasta. Asetukset data/report-config.json (paalla, hinta, api, ulkoinenUrl) */
  var REPC = null, REPP = null;
  function repCfg() {
    if (!REPP) REPP = fetch(base + "data/report-config.json?t=" + Math.floor(Date.now() / 600000)).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { REPC = j || {}; return REPC; }).catch(function () { REPC = {}; return REPC; });
    return REPP;
  }
  /* Hintavahti (S-08, 15.12.2026): sähköposti, kun saman merkin ja mallin auto tulee sivulle tilaajan enimmäishinnan alle.
     Tilaus tallennetaan Workeriin (report-worker/hintavahti.js) ja on voimassa vasta sähköpostin vahvistuslinkistä (GDPR).
     Asetukset data/hintavahti-config.json (paalla, api). Ei päällä = osiota ei näytetä. */
  var VAHC = null, VAHP = null;
  function vahtiCfg() {
    if (!VAHP) VAHP = fetch(base + "data/hintavahti-config.json?t=" + Math.floor(Date.now() / 600000)).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { VAHC = j || {}; return VAHC; }).catch(function () { VAHC = {}; return VAHC; });
    return VAHP;
  }
  function vahtiHtml(c) {
    if (!c.make || !(c.total && c.total.mid > 0)) return "";
    var nm = esc(c.make + (c.model ? " " + c.model : "")), pm = Math.max(1000, Math.floor(c.total.mid * 0.95 / 1000) * 1000);
    return '<section class="sec sec-vahti" id="xl-vahti" hidden><h2>Hintavahti</h2><p class="lead">Ilmoitamme sähköpostilla, kun sivulle tulee ' + nm + ' halvemmalla. Hinta on loppuhinta Suomessa kaikkine kuluineen.</p>' +
      '<form class="vh-f" novalidate><label>Enimmäishinta Suomessa (€)<input type="text" inputmode="numeric" name="pmax" value="' + pm + '" autocomplete="off"></label>' +
      '<label>Sähköposti<input type="email" name="email" autocomplete="email" required></label>' +
      '<input type="text" name="hp" tabindex="-1" autocomplete="off" aria-hidden="true" class="vh-hp">' +
      '<label class="vh-c"><input type="checkbox" name="consent"> Haluan sähköpostia tästä hintavahdista. Voin perua sen milloin tahansa jokaisen viestin linkistä. <a href="/tietosuojaseloste/">Tietosuojaseloste</a></label>' +
      '<button type="submit" class="cta">Tilaa hintavahti</button><p class="vh-m" role="status" aria-live="polite"></p></form></section>';
  }
  function bindVahti(c) {
    var sec = root.querySelector("#xl-vahti"); if (!sec) return;
    vahtiCfg().then(function (C) {
      if (!C.paalla || !C.api) return;
      sec.hidden = false;
      var f = sec.querySelector("form"), m = sec.querySelector(".vh-m");
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var b = { make: c.make, model: c.model || "", pmax: +String(f.pmax.value).replace(/[^0-9]/g, ""), email: f.email.value, consent: f.consent.checked, hp: f.hp.value };
        m.textContent = "Lähetetään…";
        fetch(C.api.replace(/\/$/, "") + "/vahti", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
          .then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (j) { if (j.ok) { m.textContent = "Kiitos! Lähetimme vahvistuslinkin osoitteeseen " + b.email + ". Vahti alkaa, kun avaat linkin."; f.querySelector("button").disabled = true; } else m.textContent = j.err || "Tilaus ei onnistunut. Yritä hetken päästä uudelleen."; })
          .catch(function () { m.textContent = "Tilaus ei onnistunut. Yritä hetken päästä uudelleen."; });
      });
    });
  }
  function reportHtml(c) {
    if (!c.vin || String(c.vin).length !== 17) return "";
    var items = [["Kolari- ja vahinkomerkinnät", "Onko autolla ollut vakuutusyhtiön lunastus tai vakava vahinko."], ["Lunastus-, tulva- ja romutusmerkinnät", "Salvage, flood, junk, rebuilt: yleisimmät syyt, miksi auto on arvoton Suomessa."], ["Mittarilukemahistoria", "Lukemat eri vuosilta: näkee, onko mittaria muutettu."], ["Omistajat ja käyttötarkoitus", "Omistajien määrä ja onko auto ollut vuokra- tai yritysautona."], ["Huutokauppa- ja vauriotiedot", "Jos auto on ollut huutokaupassa, myyntitiedot ja kuvat."], ["Varkausmerkinnät", "Onko autoa ilmoitettu varastetuksi."]];
    return '<section class="sec sec-rep" id="xl-rep"><h2>Historiaraportti</h2><p class="lead">Ennen kuin ostat auton, tarkista sen tausta. Raportti haetaan USA:n viranomaisten ajoneuvorekisteristä (NMVTIS) ja sen kumppaneilta. Se avautuu heti maksun jälkeen.' + (onCa(c) ? " Kanadasta ostettavasta autosta rekisteri kertoo vain mahdollisen USA-historian. Kanadan historia tarkistetaan erikseen ennen ostoa." : "") + '</p><ul class="rep-l">' +
      items.map(function (x) { return '<li><b>' + esc(x[0]) + '</b><button type="button" class="rq" aria-expanded="false" aria-label="Näytä selitys: ' + esc(x[0]) + '">?</button><span>' + esc(x[1]) + "</span></li>"; }).join("") +
      '</ul><div class="rep-b"><div><b class="rep-p"></b><small>Kertamaksu, sis. ALV. Ei tilausta eikä rekisteröitymistä.</small></div><a class="cta rep-go" href="#" aria-disabled="true">Avautuu pian</a></div>' +
      '<p class="rep-n">Jos autolla ei ole merkintöjä, raportti kertoo sen: se on hyvä uutinen. Raportti perustuu USA:n tietokantoihin eikä sisällä huoltohistoriaa. Maksamalla pyydät raportin toimitusta heti ja menetät 14 päivän peruutusoikeuden. Jos raporttia ei saada tuotettua, maksu palautetaan automaattisesti.</p></section>';
  }
  function bindReport(c) {
    var sec = root.querySelector("#xl-rep"); if (!sec) return;
    sec.addEventListener("click", function (e) { var q = e.target.closest(".rq"); if (!q) return; var li = q.parentNode, o = !li.classList.contains("open"); li.classList.toggle("open", o); q.setAttribute("aria-expanded", o ? "true" : "false"); });
    repCfg().then(function (C) {
      var go = sec.querySelector(".rep-go"), pr = sec.querySelector(".rep-p");
      if (!go) return;
      pr.textContent = (C.hinta || 5.9).toLocaleString("fi-FI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
      if (C.paalla && C.api && safeUrl(C.api)) { go.href = C.api.replace(/\/$/, "") + "/checkout?vin=" + encodeURIComponent(c.vin); go.removeAttribute("aria-disabled"); go.textContent = "Osta historiaraportti"; }
      else if (C.paalla && C.ulkoinenUrl && safeUrl(C.ulkoinenUrl)) { go.href = C.ulkoinenUrl.replace("{VIN}", encodeURIComponent(c.vin)); go.target = "_blank"; go.rel = "noopener"; go.removeAttribute("aria-disabled"); go.textContent = "Osta historiaraportti"; }
      else go.addEventListener("click", function (e) { e.preventDefault(); });
    });
  }
  /* Rahoituslaskuri: vain arvio. Korko on esimerkki, käyttäjä voi muuttaa sitä. Ei ole pankin tarjous.
     S-02 (Patrik 17.12.2026): oletus ei ole enää 0 % korko (kuluttajaluotto: kuukausierä numerona vaatii edustavan esimerkin). RAHO_ESIM = nimelliskorko-esimerkki (arvio, ei tarjous), RAHO_N = laina-aika kk. Palautus vanhaan: RAHO_ESIM = 0. */
  var RAHO_ESIM = 6.9, RAHO_N = 84;
  /* Todellinen vuosikorko ilman pankin kuluja (kuluja ei tiedetä: luotonantajaa ei ole). Desimaalipilkku. */
  function rahoTod(rate) { return ((Math.pow(1 + rate / 1200, 12) - 1) * 100).toFixed(1).replace(".", ","); }
  function rahoPmt(P, rate, n) {
    var r = rate / 100 / 12;
    if (!(n > 0) || P <= 0) return 0;
    if (r === 0) return P / n;
    return P * r / (1 - Math.pow(1 + r, -n));
  }
  /* S-11 / S-12 (Patrik 15.12.2026): aikajana ja toteutuneet tuonnit. Sisältö config/settings.json -> tuontiAikajana, tarinat; osiot täytetään asetusten latauduttua. */
  var SETP = null, SETC = null;
  function loadSet() {
    if (!SETP) SETP = fetch(base + "config/settings.json?t=" + Math.floor(Date.now() / 600000)).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { SETC = j || {}; return SETC; }).catch(function () { SETC = {}; return SETC; });
    return SETP;
  }
  function aikajanaHtml(S) {
    var A = S && S.tuontiAikajana; if (!A || A.kaytossa === false || !A.vaiheet || !A.vaiheet.length) return "";
    return '<section class="sec sec-aika"><h2>Näin tuonti etenee</h2>' +
      (A.yhteensaViikkoa ? '<p class="lead">Arvioitu toimitusaika: noin <b>' + esc(A.yhteensaViikkoa) + ' viikkoa</b> maksusta siihen, kun saat auton avaimet.</p>' : "") +
      '<ol class="aika">' + A.vaiheet.map(function (v, i) {
        return '<li><span class="an">' + (i + 1) + '</span><div><b>' + esc(v.otsikko) + '</b>' + (v.viikot ? ' <small>' + esc(v.viikot) + ' vk</small>' : "") + '<p>' + esc(v.teksti || "") + '</p></div></li>';
      }).join("") + '</ol><p class="lead aika-note">Viikot ovat arvioita. Tarkan aikataulun kerromme tarjouksessa.</p></section>';
  }
  /* Kanadasta ostettavan auton aikajana: sama teksti, maa vaihdettu */
  function kanadaksi(h) { return h.replace(/USA:ssa/g, "Kanadassa").replace(/USA:n myyjän/g, "kanadalaisen myyjän").replace(/USA:sta/g, "Kanadasta"); }
  function tarinatHtml(S) {
    var T = S && S.tarinat; if (!T || T.kaytossa === false || !T.lista || !T.lista.length) return "";
    return '<section class="sec sec-tarina"><h2>Toteutuneet tuonnit</h2><div class="tarinat">' + T.lista.map(function (x) {
      return '<figure class="tarina"><b>' + esc(x.auto || "") + '</b>' + (x.saastoEur ? '<span class="ts">Säästö ' + eur(+x.saastoEur) + '</span>' : "") +
        (x.viikkoja ? '<small>Toimitus ' + esc(String(x.viikkoja)) + ' viikossa</small>' : "") +
        (x.lainaus ? '<blockquote>' + esc(x.lainaus) + '</blockquote>' : "") + (x.nimi ? '<figcaption>' + esc(x.nimi) + '</figcaption>' : "") + '</figure>';
    }).join("") + '</div></section>';
  }
  function bindInfoSecs(root, c) {
    var el = root.querySelector(".xl-info-slot"); if (!el) return;
    loadSet().then(function (S) { if (el.isConnected) el.outerHTML = (c && onCa(c) ? kanadaksi(aikajanaHtml(S)) : aikajanaHtml(S)) + tarinatHtml(S); });
  }
  /* S-10 (Patrik 15.12.2026): autokohtainen jaettava osoite (?auto=VIN) ja schema.org Car -merkintä ilmoituksen avautuessa.
     Auto piirretään JavaScriptillä, joten merkintä lisätään sivulle ilmoitusta avattaessa (Google suorittaa JavaScriptin) ja poistetaan listaan palatessa. */
  var SEO0 = null;
  function carUrl(c) {
    var u; try { u = new URL(MODE === "featured" && LISTURL ? LISTURL : location.href, location.href); } catch (e) { return location.href; }
    u.hash = ""; u.search = "?auto=" + encodeURIComponent(c.id); return u.toString();
  }
  function seoOff() {
    var s = document.getElementById("velo-ld"); if (s) s.remove();
    if (SEO0) { document.title = SEO0.t; SEO0.m.forEach(function (m) { if (m.el) m.el.setAttribute("content", m.v); }); var cn = document.getElementById("velo-canon"); if (cn) cn.remove(); SEO0 = null; }
  }
  function seoOn(c) {
    try {
      var url = carUrl(c), name = cardName(c), mid = Math.round((c.total.lo + c.total.hi) / 200) * 100;
      var desc = name + (kmTxt(c) !== "–" && kmTxt(c) !== "Vahvistamaton" ? ", " + kmTxt(c) : "") + (c.fuel ? ", " + c.fuel : "") + ". Hinta Suomessa rekisteröitynä noin " + eur(mid) + ", kaikki kulut mukana.";
      if (!SEO0) SEO0 = { t: document.title, m: ["meta[property='og:title']", "meta[property='og:description']", "meta[property='og:image']", "meta[property='og:url']", "meta[name='description']"].map(function (q) { var el = document.querySelector(q); return { el: el, v: el ? el.getAttribute("content") : "" }; }) };
      document.title = name + " | " + eur(mid) + " Suomeen tuotuna";
      var set = function (q, v) { var el = document.querySelector(q); if (el && v) el.setAttribute("content", v); };
      set("meta[property='og:title']", document.title); set("meta[property='og:description']", desc); set("meta[property='og:image']", c.img); set("meta[property='og:url']", url); set("meta[name='description']", desc);
      var cn = document.getElementById("velo-canon"); if (!cn) { cn = document.createElement("link"); cn.id = "velo-canon"; cn.rel = "canonical"; document.head.appendChild(cn); } cn.href = url;
      var ld = { "@context": "https://schema.org", "@type": "Car", "name": name, "url": url, "description": desc,
        "brand": { "@type": "Brand", "name": c.make }, "model": c.model, "vehicleModelDate": String(c.year || ""), "image": c.img || undefined,
        "vehicleIdentificationNumber": /^[A-HJ-NPR-Z0-9]{17}$/i.test(c.vin) ? c.vin : undefined, "fuelType": c.fuel || undefined, "color": c.color || undefined,
        "vehicleTransmission": c.transmission || undefined,
        "mileageFromOdometer": typeof c.km === "number" ? { "@type": "QuantitativeValue", "value": c.km, "unitCode": "KMT" } : undefined,
        "offers": { "@type": "Offer", "url": url, "priceCurrency": "EUR", "price": mid, "availability": "https://schema.org/InStock", "itemCondition": "https://schema.org/UsedCondition" } };
      var s = document.getElementById("velo-ld"); if (!s) { s = document.createElement("script"); s.id = "velo-ld"; s.type = "application/ld+json"; document.head.appendChild(s); }
      s.textContent = JSON.stringify(ld);
    } catch (e) {}
  }
  /* S-19 (Patrik 16.12.2026): kuvaava alt-teksti jokaiselle autokuvalle (saavutettavuus + Googlen kuvahaku). Muoto "2021 Ford F-150 Lariat, kuva 2". */
  function altTxt(c, k) { var t = String(c.title || [c.year, c.make, c.model].filter(Boolean).join(" ") || "Auto").trim(); return k ? t + ", kuva " + (k + 1) : t; }
  /* S-13 (Patrik 16.12.2026): tarjouspyyntöjen ja jakojen mittaus Jetpack Statsin UTM-raportilla (0 €, ei uusia evästeitä, ei henkilötietoja).
     utm_source = sivu jolla klikattiin (autot / etusivu) tai jako, utm_medium = tarjouspyynto / jako, utm_campaign = merkki-malli. */
  function utmSlug(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60); }
  function utmQ(medium, c, source) {
    var sivu = source || utmSlug(location.pathname.replace(/\/+$/, "").split("/").pop()) || "etusivu";
    return "utm_source=" + sivu + "&utm_medium=" + medium + "&utm_campaign=" + (utmSlug((c.make || "") + " " + (c.model || "")) || "auto");
  }
  function shareHtml() { return '<button type="button" class="shr" aria-label="Jaa tämä auto">Jaa auto</button>'; }
  function bindShare(root, c) {
    var b = root.querySelector(".shr"); if (!b) return;
    b.addEventListener("click", function () {
      var url = carUrl(c) + "&" + utmQ("jako", c, "jako"), lbl = b.textContent;
      var done = function () { b.textContent = "Linkki kopioitu!"; setTimeout(function () { b.textContent = lbl; }, 1800); };
      if (navigator.share) { navigator.share({ title: cardName(c), url: url }).catch(function () {}); return; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { window.prompt("Kopioi linkki", url); });
      else window.prompt("Kopioi linkki", url);
    });
  }
  /* "Näin kauppa ja vastuunjako toimivat" (Patrik 15.12.2026): selkokielinen tietolaatikko avatun ilmoituksen alaosaan */
  /* UKK-linkki (16.12.2026): rauhoittava linkki Usein kysytyt kysymykset -sivulle; hintaerittelyn ja vastuunjako-laatikon yhteydessä */
  var UKK_HTML = '<p class="ukk-link">Jäikö jokin mietityttämään kaupasta, tullista tai rekisteröinnistä? <a href="/ukk/">Lue Usein kysytyt kysymykset (UKK) \u2192</a></p>';
  function vastuuHtml(c) {
    return '<section class="sec sec-vastuu"><h2>Näin kauppa ja vastuunjako toimivat</h2><ol class="vastuu">' +
      "<li><b>Velo tarkistaa etukäteen.</b> Tarkistamme auton historian, kunnon ja kulut ennen kuin mitään ostetaan.</li>" +
      "<li><b>Kauppa tehdään suoraan myyjän kanssa.</b> Kauppasopimus tehdään suoraan " + (c && onCa(c) ? "kanadalaisen myyjän" : "USA-myyjän") + " ja sinun välillesi. Velo toimii asiantuntijana ja välittäjänä.</li>" +
      "<li><b>Loput hoidetaan puolestasi.</b> Vakuutettu merikonttikuljetus, tullaus ja rekisteröintikatsastus Suomeen hoidetaan avaimet käteen -periaatteella.</li></ol>" + UKK_HTML + "</section>";
  }
  function rahoHtml(c) {
    var mid = Math.round(((c.total.lo + c.total.hi) / 2) / 100) * 100;
    var lo = Math.max(1000, Math.round(mid * 0.5 / 100) * 100), hi = Math.round(mid * 1.5 / 100) * 100;
    return '<section class="sec rahoitus" data-mid="' + mid + '"><h2>Rahoituslaskuri</h2>' +
      '<div class="raho-in"><label><span class="rl">Hinta <b class="raho-pv">' + eur(mid) + '</b></span><input class="raho-p" type="range" min="' + lo + '" max="' + hi + '" step="100" value="' + mid + '"></label>' +
      '<label><span class="rl">Laina-aika <b class="raho-nv">' + RAHO_N + ' kk</b></span><input class="raho-n" type="range" min="12" max="84" step="6" value="' + RAHO_N + '"></label>' +
      '<label><span class="rl">Esimerkkikorko <b class="raho-rv">' + String(RAHO_ESIM).replace(".", ",") + ' %</b></span><input class="raho-r" type="range" min="0" max="15" step="0.1" value="' + RAHO_ESIM + '"></label></div>' +
      '<div class="ln sum"><div class="t">Kuukausierä (arvio)</div><div class="v raho-out">–</div></div>' +
      '<div class="ln"><div class="t">Maksettavaa yhteensä (arvio)</div><div class="v raho-tot">–</div></div>' +
      '<p class="lead raho-note" style="margin-top:10px"></p></section>';
  }
  function bindRaho(root, c) {
    var sec = root.querySelector(".rahoitus"); if (!sec) return;
    var mid = +sec.getAttribute("data-mid");
    var n = sec.querySelector(".raho-n"), r = sec.querySelector(".raho-r"), out = sec.querySelector(".raho-out");
    var nv = sec.querySelector(".raho-nv"), rv = sec.querySelector(".raho-rv"), pr = sec.querySelector(".raho-p"), pv = sec.querySelector(".raho-pv");
    var upd = function () {
      var rate = parseFloat(r.value);
      if (isNaN(rate) || rate < 0) { out.textContent = "–"; return; }
      pv.textContent = eur(+pr.value); nv.textContent = n.value + " kk"; rv.textContent = String(rate).replace(".", ",") + " %";
      var pm = Math.round(rahoPmt(+pr.value, rate, +n.value));
      out.textContent = eur(pm);
      var tt = sec.querySelector(".raho-tot"); if (tt) tt.textContent = eur(pm * +n.value);
      var nt = sec.querySelector(".raho-note");
      if (nt) nt.textContent = "Edustava esimerkki: auton hinta " + eur(+pr.value) + ", käsiraha 0 €, luoton määrä " + eur(+pr.value) + ", nimelliskorko " + String(rate).replace(".", ",") + " %, todellinen vuosikorko " + rahoTod(rate) + " % (ilman pankin avaus- ja tilinhoitomaksuja), laina-aika " + n.value + " kk, " + n.value + " kuukausierää à " + eur(pm) + ", maksettavaa yhteensä " + eur(pm * +n.value) + ". Tämä on suuntaa-antava arvio eikä sitova luottotarjous. Velo ei myönnä lainaa. Lainanantaja päättää koron, kulut ja ehdot oman luottopäätöksensä perusteella, ja pankin kulut nostavat todellista vuosikorkoa.";
    };
    n.addEventListener("input", upd); pr.addEventListener("input", upd); r.addEventListener("input", upd); upd();
  }

  /* Rekisteröintiluokka (pickupit): valikko kun sallittuja luokkia on useampi, muuten kiinteä teksti.
     Arvo = muutos- ja katsastuslisä; valinta päivittää autoveron ja loppuhinnan (ero oletusluokkaan). */
  var VCL_INFO = '<span class="qht" hidden><b>Henkilöauto (M1):</b> täysi henkilöauton autovero. Istumapaikat säilyvät, B-kortti jos kokonaismassa on enintään 3 500 kg.<br><b>Kuorma-auto (N2):</b> kokonaismassa yli 3 500 kg. Ei autoveroa. Vaatii C1-ajokortin ja 89 km/h nopeudenrajoittimen. Istumapaikat säilyvät.<br><b>Pakettiauto (N1, alennettu vero):</b> kokonaismassa yli 2 500 kg ja pitkä lava. Vaatii takapenkkien poiston (2–3 istumapaikkaa). Veroprosentista vähennetään kokonaismassan mukainen alennus.<br>Luokka varmistetaan muutoskatsastuksessa ja Verohallinnon päätöksessä.</span>';
  function vclRow(c) {
    var V = c.vc; if (!V || !V.opts || !V.opts.length) return "";
    var o = V.opts, d = o.filter(function (x) { return x.id === V.def; })[0] || o[0];
    var mid = function (x) { return x.avg + x.extra; };
    if (o.length < 2) return line("Rekisteröintiluokka " + QL, esc(o[0].label) + VCL_INFO, "–");
    var srt = [d].concat(o.filter(function (x) { return x !== d; }));
    return line("Rekisteröintiluokka " + QL, '<span class="regw"><span class="regshow">' + esc(d.label) + '</span><select class="regsel xo xvc" data-base="0" aria-label="Rekisteröintiluokka">' +
      srt.map(function (x) {
        var r1 = function (n) { return Math.round(n / 100) * 100; }, dm = r1(mid(x) - mid(d)), dl = r1(x.tax[0] + x.extra - d.tax[0] - d.extra), dh = r1(x.tax[1] + x.extra - d.tax[1] - d.extra);
        return '<option value="' + dm + '" data-dl="' + dl + '" data-dh="' + dh + '" data-x="' + x.extra + '" data-t0="' + x.tax[0] + '" data-t1="' + x.tax[1] + '" data-s="' + esc(x.label) + '">' + (x.label + (x.extra ? " +" + eur(x.extra) : "") + (x.id === "N2" ? " · autovero 0 €" : "")).replace(/ /g, "\u00a0") + "</option>";
      }).join("") + "</select></span>" + VCL_INFO, '<span class="xov">' + (d.extra ? eur(d.extra) : "0 €") + "</span>");
  }
  /* Yksityisen myyjän oma ilmoitusteksti (Facebook Marketplace), alkuperäisellä kielellä */
  function descHtml(c) {
    if (!c.desc) return "";
    return '<section class="sec sec-desc"><h2>Myyjän kuvaus</h2><p class="lead" style="white-space:pre-line">' + esc(c.desc) + '</p>' +
      '<button type="button" class="desc-tr">Käännä suomeksi</button>' +
      '<p class="eqn">Myyjän oma ilmoitusteksti alkuperäisellä kielellä, emojit, linkit ja yhteystiedot poistettu. Tarkistamme tiedot ja auton kunnon ennen ostoa.</p></section>';
  }
  /* Myyjän kuvauksen käännös: painike vaihtaa suomennoksen ja alkuperäisen välillä.
     Käännös haetaan Googlen ilmaisesta käännöspalvelusta vasta painettaessa (ei avaimia selaimessa).
     Jos palvelu ei vastaa, avataan Google-kääntäjä uuteen välilehteen. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".desc-tr") : null; if (!b) return;
    var sec = b.closest(".sec-desc"), p = sec.querySelector(".lead"), note = sec.querySelector(".eqn");
    if (!b._orig) { b._orig = p.textContent; b._noteOrig = note.textContent; }
    if (b._fi && p.textContent === b._fi) { p.textContent = b._orig; note.textContent = b._noteOrig; b.textContent = "Käännä suomeksi"; return; }
    function show(t) { t = window.veloNoEmoji(t); b._fi = t; p.textContent = t; note.textContent = "Konekäännös suomeksi, voi sisältää virheitä. Tarkistamme tiedot ja auton kunnon ennen ostoa."; b.textContent = "Näytä alkuperäinen"; b.disabled = false; }
    if (b._fi) { show(b._fi); return; }
    b.disabled = true; b.textContent = "Käännetään…";
    fetch("https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=fi&dt=t&q=" + encodeURIComponent(b._orig))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { var t = (j[0] || []).map(function (x) { return x[0] || ""; }).join(""); if (!t) throw new Error("tyhjä"); show(t); })
      .catch(function () {
        b.disabled = false; b.textContent = "Käännä suomeksi";
        window.open("https://translate.google.com/?sl=auto&tl=fi&op=translate&text=" + encodeURIComponent(b._orig), "_blank", "noopener");
      });
  });
  function detail(c) {
    var keepY = DETC && DETC.id === c.id && DP && !DP.hidden ? window.scrollY : null;
    pane("d");
    var EVC = c.fuel === "Sähkö"; /* täyssähköauto: ei autoveroa, ei autoverolaatikkoa */
    var R = c.rows, A = c.autovero;
    /* Hintaerittely kahdessa ryhmässä (katteen suojaus, Patrik 7.12.2026):
       1) Sitovat kiinteät erät: auton hinta, kuljetus satamaan, huolinta ja palvelumaksu (+ valinnainen detailing).
       2) Viranomais- ja muutostyöarviot: tulli, ALV, autovero, EU-muutostyöt ja rekisteröinti, veloitetaan toteutuneen mukaan.
       Jokainen kuluerä omalla rivillään. Ryhmän summat: rows.grp (scripts/price.mjs). */
    var G = R.grp || (function (b) { return { bind: b, est: [c.total.lo - b[0], c.total.hi - b[1]] }; })([R.car + R.ship + R.huolinta + R.fee, R.car + R.shipHi + R.huolinta + R.fee]);
    var s1 =
      grpHead("Sitovat kiinteät erät", "Kiinteät erät, jotka sovitaan kanssasi ennen ostoa.", G.bind, "b") +
      line("Auton hinta", c.priceCad && c.fxCad ? "Hinta Kanadassa " + fmt(Math.round(c.priceCad)) + " CAD, kurssi 1 € = " + fxNum(c.fxCad) + " CAD" : "", eur(R.car)) +
      (R.docFeeEst ? "" : docFeeRow(R)) +
      shipRow(c, R) +
      line("Huolinta ja satamamaksut", "", eur(R.huolinta)) +
      line("Velon palvelumaksu " + QL, 'Auton haku, tarkastus, kaupat, kuljetus ja paperit<span class="qht" hidden><br>Kiinteä palkkiomme koko tuonnista. Siihen sisältyy auton historian ja kunnon tarkistus ennen ostoa, kaupat ja maksu myyjälle, kuljetuksen järjestäminen Suomeen, tullaus, autoveroilmoitus sekä rekisteröinnin paperit. Palkkio on sama auton hinnasta riippumatta.</span>', eur(R.fee)) +
      opt("Auton puhdistus", 0, [["Perus", "Peruspesu", 0], ["Laaja", "Laaja puhdistus ja kiillotus", DET[1]]]) +
      grpHead("Viranomais- ja muutostyöarviot", GRP_NOTE, G.est, "e") +
      (R.docFeeEst ? docFeeRow(R) : "") +
      dutyRow(c) +
      line("Arvonlisävero <span class=\"nw\">25,5 % " + QL + "</span>", '<span class="qht" hidden>Arvonlisävero 25,5 % maksetaan Suomen Tullille auton hinnasta, kuljetuksesta' + (R.duty[0] > 0 ? ", tullista" : "") + ' ja huolinnasta.' + fxtTxt(c) + ' Yksityisasiakkaan puolesta maksamme arvonlisäveron Tullille ja veloitamme sen samalla laskulla. Yritysasiakkaalla arvonlisävero hoituu normaalisti verotuksen kautta.' + (R.vat[0] !== R.vat[1] ? " Summa vaihtelee hieman sen mukaan, paljonko kuljetus lopulta maksaa." : "") + "</span>", rng(R.vat[0], R.vat[1])) +
      (EVC ? "" : line('Arvioitu autovero <button type="button" class="qh ql qm" aria-label="Näytä autoveron erittely" aria-haspopup="dialog">?</button>', (A.method && A.p !== 0 ? "Verotusarvo Suomessa: " + esc(A.method) : "") + carbNote(A) + oldTaxNote(A), '<span class="xtax">' + (A.avg === 0 || R.tax[1] === 0 ? "0 €" : rng(R.tax[0], R.tax[1])) + "</span>")) +
      modRows(R) +
      aesRow(R) +
      vclRow(c) +
      opt("Katsastus ja rekisteröinti", R.reg, [["Perus", "Perusrekisteröinti", 0], ["Pika", "Pikarekisteröinti", REG_FAST]], "Rekisteröintikatsastus ja suomalaiset rekisterikilvet." + (c.vc ? " Kuorma-autoksi (N2) tai pakettiautoksi (N1) rekisteröinnin lisäkulu näkyy Rekisteröintiluokka-rivillä." : "")) +
      '<div class="ln sum"><div class="t">Kokonaishinta Suomeen tuotuna (arvio)</div><div class="d">Yhteensä</div><div class="v"><span class="xtot" data-lo="' + c.total.lo + '" data-hi="' + c.total.hi + '">' + rng(c.total.lo, c.total.hi) + "</span></div></div>";
    var s2;
    if (A.p === 0) {
      s2 = line("Veroprosentti", esc(A.pSrc), "0 %") + '<div class="ln sum"><div class="t">Autovero</div><div class="v">0 €</div></div>';
    } else {
      s2 = (A.kmAdj ? line("Kilometrikorjaus (verotusarvo)", kmAdjTxt(A.kmAdj), (A.kmAdj.effPct >= 0 ? "+" : "−") + String(Math.abs(A.kmAdj.effPct)).replace(".", ",") + " %") : "") +
        (A.method ? line("Verotusarvon menetelmä", esc(A.method) + (A.eu ? " · mediaani " + eur(A.eu.med) + " sis. ALV " + Math.round(A.eu.alv * 100) + " % → ilman ALV:ta × 1,255 / (1 − " + pc(A.p) + ")" : ""), "") : "") +
        line('Verotusarvo Suomessa (tullin ja verottajan arvio auton arvosta) <button type="button" class="qh ql" aria-label="Näytä selitys" aria-expanded="false">?</button>', '<span class="qht" hidden>' + esc(A.level) + ". " + (A.n && !/päätös/.test(A.level) ? A.n + " päätöstä. " : "") + "Tyypillinen heitto ±" + pc((A.s * 100).toFixed(1)) + "</span>", eur(A.V)) +
        line('a) CO₂-laskenta ' + QL, '<span class="qht" hidden>CO₂ ' + A.co2 + " g/km (" + esc(A.co2src) + ") → " + esc(A.pSrc) + " " + pc(A.p) + "</span>", eur(A.a)) +
        (A.same ? line("b) Valmiit autoveropäätökset", A.same.n + " päätöstä samasta mallista ja teholla (" + A.kw + " kW). Mediaani " + pc(A.same.p) + " (vaihtelu " + pc(A.same.lo) + " – " + pc(A.same.hi) + ")", eur(A.b)) :
          line("b) Valmiit autoveropäätökset", "Samasta autosta ei ole riittävästi päätöksiä vertailuun. Arvio perustuu CO₂-laskentaan.", "–")) +
        '<div class="ln sum"><div class="t">' + (exact(c) ? "Autovero" : "Autoveroarvio") + '</div><div class="d">' + (A.same ? "a- ja b-tavan keskiarvo, " : "") + "vaihteluväli " + rng(R.tax[0], R.tax[1]) + '</div><div class="v">' + eur(A.avg) + "</div></div>";
    }
    var SP = (c.spec || []).map(function (x) { return EVC ? (x[0] === "Moottori" ? ["Moottori", "Sähkö"] : x) : x; }), has = function (k) { return SP.some(function (x) { return x[0] === k; }); };
    var facts = [["Vuosimalli", c.year], ["Varustelu", c.trim], ["Ajettu", kmTxt(c) + kmNote(c)], ["Väri", c.color], ["Sisustus", c.interior], ["Valmistajan sertifioima käytetty (CPO)", c.cpo ? "Kyllä" : ""]]
      .concat(has("Moottori") ? [] : [["Moottori", EVC ? "Sähkö" : c.engine]])
      .concat(has("Polttoaine") ? [] : [["Käyttövoima", c.fuel]])
      .concat(has("Vaihteisto") ? [] : [["Vaihteisto", gear(c.transmission)]])
      .concat(has("Veto") ? [] : [["Veto", ({ AWD: "Neliveto (AWD)", "4WD": "Neliveto (4WD)", FWD: "Etuveto", RWD: "Takaveto" })[c.drivetrain] || c.drivetrain]])
      .concat(SP)
      .concat(has("Teho (valmistaja)") || !(c.hp || A.kw) ? [] : [["Teho", tehoTxt(c, A, 1)]])
      .concat([["Teho autoverolaskennassa", A.kw ? (kwHvOk(c, A) ? Math.round(A.kw / 0.7355) + " hv / " : "") + A.kw + " kW" : ""], ["Sama malli Suomessa" + ((function () { var AB = { "bensiini": "bens.", "diesel": "dies.", "hybridi": "hybr.", "avoauto": "avo", "farmari": "farm.", "viistoperä": "viistop.", "sedan": "sedan" }; var w = (c.gen ? ["kori " + c.gen[0] + (c.gen[1] < 2090 ? " – " + c.gen[1] : " –")] : []).concat((c.fleetWhy || []).map(function (x) { return AB[x] || x; })).slice(0, 3); return w.length ? " (" + w.join(", ") + ")" : ""; })()), fleetTxt(c)], ["Koko malli Suomessa" + (c.perusMalli ? " (" + c.perusMalli + ", kaikki versiot)" : ""), kplTxt(c.fleetModel, c)], ["Myynnissä Suomessa (Nettiauto)", c.fiMkt ? c.fiMkt.n + " kpl, pyyntihinta yleensä " + (c.fiMkt.lo === c.fiMkt.hi ? eur(c.fiMkt.med) : fmt(c.fiMkt.lo) + " – " + eur(c.fiMkt.hi)) : ""], ["Sijainti", [c.city, c.state].filter(Boolean).join(", ")], ["VIN", /^[A-HJ-NPR-Z0-9]{17}$/i.test(c.vin) ? c.vin : ""]])
      .concat(c.titleStatus ? [[onCa(c) ? "Vauriomerkintä" : "Title (USA)", /^clean/i.test(c.titleStatus) ? "Puhdas (Clean title)" : /rebuil/i.test(c.titleStatus) ? "Rebuilt (korjattu vaurioauto)" : /salvage/i.test(c.titleStatus) ? "Salvage (vaurioauto)" : c.titleStatus]] : [])
      .concat(c.fb ? [["Myyjä", c.fb.seller === "private" ? "Yksityishenkilö" : ""], ["Omistajia", c.fb.owners || ""], ["Title (USA)", c.fb.title === "CLEAN" ? "Puhdas (clean title)" : "Myyjä ei ilmoittanut, tarkistetaan ennen ostoa"]] : [])
      .filter(function (f) { return f[1]; });
    if (c.extra && c.extra.msrp) facts.push(["Uushinta USA:ssa (MSRP)", fmt(Math.round(c.extra.msrp / (+c.fx || (DATA && DATA.fx && DATA.fx.rate) || 1.08) / 100) * 100) + " €"]);
    /* Tärkeysjärjestys: ostajan tärkeimmät tiedot ensin */
    var ORD = [/^Vuosimalli/, /^(Ajettu|Mittarilukema)/, /^(Polttoaine|Käyttövoima)/, /^Sähköistys/, /^Teho/, /^Moottori$/, /^Vaihteisto/, /^Veto/, /^Varustelu/, /^Korimalli/, /^CO/, /^Keskikulutus/, /maantie/i, /kaupun/i, /ulutus/, /^Toimintamatka|^Akku|^Latausteho/, /^Väri/, /^Sisustus/, /^Ovet/, /^Istuma/, /^Omamassa/, /^Vanteet/, /^Huippunopeus/, /^Akseliväli/, /^Valmistusmaa/, /^Moottorikoodi/, /^Sama malli/, /^Koko malli/, /^Myynnissä Suomessa/, /^Uushinta/, /^Sijainti/, /^VIN/];
    var rk = function (f) { if (f[0] === "VIN") return 999; for (var i = 0; i < ORD.length; i++) if (ORD[i].test(f[0])) return i; return 50; };
    facts = facts.map(function (f, i) { return [f, i]; }).sort(function (x, y) { return rk(x[0]) - rk(y[0]) || x[1] - y[1]; }).map(function (x) { return x[0]; });
    var isCons = function (f) { return /ulutus/.test(f[0]); }, cons = facts.filter(isCons), firstCons = facts.findIndex(isCons);
    if (cons.length) { facts = facts.filter(function (f) { return !isCons(f); }); facts.splice(firstCons, 0, ["__CONS__", cons]); }
    var box = function (f) { var k = /Sama malli/.test(f[0]) ? ' class="k-fleet"' : f[0] === "VIN" ? ' class="k-vin"' : ""; return "<div" + k + "><span>" + f[0] + "</span><b>" + esc(f[1]) + "</b>" + (f[0] === "VIN" ? '<button type="button" class="copy" data-copy="' + esc(f[1]) + '" aria-label="Kopioi VIN-koodi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg><span>Kopioi</span></button>' : "") + "</div>"; };
    /* Lyhyet otsikot: "Teho" ja "Omamassa"; vain yksi teho-rivi */
    var hasTeho = facts.some(function (f) { return f[0] === "Teho (valmistaja)" || f[0] === "Teho"; });
    facts = facts.filter(function (f) { if (f[0] === "Vaihteisto") { if (c.fuel === "Sähkö") return false; } return f[0] !== "Sijainti"; }).filter(function (f) { return !(hasTeho && f[0] === "Teho autoverolaskennassa"); }).map(function (f) {
      var L = { "Teho (valmistaja)": "Teho", "Teho autoverolaskennassa": "Teho", "Omamassa (valmistaja)": "Omamassa", "Ajettu": "Mittarilukema" }[f[0]];
      var g = L ? [L].concat(f.slice(1)) : f;
      /* Perusvärit suomeksi (Black -> Musta); nimetyt sävyt kuten "Jet Black" jäävät ennalleen */
      if (g[0] === "Sisustus") { var IF = interiorFi(g[1]); g = IF ? [g[0], IF].concat(g.slice(2)) : null; }
      else if (g[0] === "Väri") { var CF = { black: "Musta", white: "Valkoinen", red: "Punainen", blue: "Sininen", gray: "Harmaa", grey: "Harmaa", silver: "Hopea", green: "Vihreä", brown: "Ruskea", beige: "Beige", yellow: "Keltainen", orange: "Oranssi", gold: "Kulta", purple: "Violetti" }[String(g[1]).trim().toLowerCase()]; if (CF) g = [g[0], CF].concat(g.slice(2)); }
      return g;
    }).filter(Boolean);
    facts = facts.map(function (f) { return f[0] === "__CONS__" ? '<span class="frow">' + f[1].map(box).join("") + "</span>" : box(f); }).join("");
    root.innerHTML =
      '<a class="back" href="#" aria-label="Takaisin kaikkiin autoihin"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></a>' +
      '<div class="hd">' + gallery(c) + '<div class="info"><div class="ttl"><h1>' + esc(cardName(c)) + '</h1>' + favBtn(c) + "</div>" + '<p class="spec dsp">' + [kmTxt(c), c.fuel, (cardEng(c) ? cardEng(c).replace(/[()]/g, "").replace(".", ",") + " l" : ""), tehoTxt(c, A, 0)].filter(Boolean).map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("") + "</p>" +
      '<div><small style="color:var(--muted)">Hinta Suomessa rekisteröitynä</small><div class="big"><span class="xmid" data-lo="' + c.total.lo + '" data-hi="' + c.total.hi + '">' + eur(Math.round((c.total.lo + c.total.hi) / 200) * 100) + '</span>' + alkHtml(c, 1) + '</div><div class="bigr"><span class="xtot" data-lo="' + c.total.lo + '" data-hi="' + c.total.hi + '">' + rng(c.total.lo, c.total.hi) + "</span></div></div>" + saveBadge(c, 1) + conf(c) +
      '<a class="cta" href="' + esc(tarjous + (tarjous.indexOf("?") >= 0 ? "&" : "?") + "auto=" + encodeURIComponent(c.vin) + "&nimi=" + encodeURIComponent(c.title) + "&" + utmQ("tarjouspyynto", c)) + '">Kysy lisätietoa</a>' + shareHtml() + ebayBox(c) + tarkBox(c) +
      "</div></div>" + vaurioHtml(c, 1) + eiRekHtml(c, 1) + hintaTarkHtml(c, 1) +
      '<section class="sec"><h2><b>1</b>Mistä hinta koostuu</h2>' + s1 + "</section>" +
      (EVC ? "" : '<section class="sec sec2" id="xl-sec2"><h2><span>Mistä autoveroarvio koostuu</span><button type="button" class="qh qr" aria-label="Näytä selitys" aria-expanded="false">?</button></h2><p class="lead qht" hidden>Autovero = auton arvo Suomessa × veroprosentti. Auton arvo Suomessa on arvioitu Verohallinnon omista päätöksistä, veroprosentti CO₂-taulukosta ja valmiista päätöksistä.</p>' + s2 +
      ('<ul class="warn"><li>Tarkka autovero lasketaan tarjousvaiheessa auton VIN-numeron ja tarkkojen tietojen perusteella. Lopullisen autoveron määrää Verohallinto.</li>' + plainWarn(c.warnings, c.fuel === "Sähkö").map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>") + "</section>") +
      '<section class="sec"><h2><b>2</b>Loppuhinta ja vertailu Suomeen</h2><div class="cmp"><div><small>Tuotuna ja rekisteröitynä</small><b><span class="xtot" data-lo="' + c.total.lo + '" data-hi="' + c.total.hi + '">' + rng(c.total.lo, c.total.hi) + "</span></b></div>" + (noCmp(c) ? "" : "<div><small>Arvo Suomessa</small><b>" + fiR(c) + "</b></div>") + (noCmp(c) ? '<div class="rare"><small>Sama malli Suomessa (Traficom 9/2026)</small><b>' + (c.fleet === 0 ? "Ei yhtään" : fmt(c.fleet) + " kpl") + "</b>" : c.saving == null ? "<div><small>Ero</small><b>–</b>" : "<div><small>Säästät</small><b style=\"color:var(--good)\">" + eur(Math.abs(c.saving)) + "</b>") + "</div></div>" +
      (EVC ? '<p class="lead" style="margin-top:12px">Hinta on arvio. Kuljetuksen tarkka hinta selviää tarjouksessa, ennen kuin mitään ostetaan.</p>' + (plainWarn(c.warnings, c.fuel === "Sähkö").length ? '<ul class="warn">' + plainWarn(c.warnings, c.fuel === "Sähkö").map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "") : '<p class="lead" style="margin-top:12px">Hinta on arvio. Hinta vaihtelee, koska autoveron, tullin ja kuljetuksen tarkat summat selviävät vasta tarjouksessa. Saat tarkan hinnan ennen kuin mitään ostetaan. Lopullisen autoveron päättää Verohallinto.</p>') + '</section>' +
      vastuuHtml(c) + '<span class="xl-info-slot" hidden></span>' +
      rahoHtml(c) +
      '<section class="sec sec-info"><h2>Tiedot ja varusteet</h2><div class="facts">' + facts + "</div>" + (listsHtml(c) ? listsHtml(c) + origEqHtml(c) : extraHtml(c) + equipHtml(c)) + "</section>" + descHtml(c) + vahtiHtml(c) + reportHtml(c);
    bindGallery(c); bindReport(c); bindVahti(c); bindRaho(root, c); bindInfoSecs(root, c); bindShare(root, c); seoOn(c);
    var single = root.querySelector(".gal .ph:not(.gtr) img");
    if (single) { single.style.cursor = "zoom-in"; single.addEventListener("click", function () { openLB([c.img], 0, c.title); }); }
    Array.prototype.forEach.call(root.querySelectorAll(".copy"), function (b) {
      b.addEventListener("click", function () {
        var t = b.dataset.copy, lbl = b.querySelector("span");
        var done = function () { lbl.textContent = "Kopioitu!"; b.classList.add("ok"); setTimeout(function () { lbl.textContent = "Kopioi"; b.classList.remove("ok"); }, 1800); };
        var fallback = function () { var r = document.createRange(), el = b.previousElementSibling; r.selectNodeContents(el); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); try { document.execCommand("copy"); done(); } catch (e) { lbl.textContent = "Valittu – paina Ctrl+C"; } };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
      });
    });
    // ?-nappi näyttää/piilottaa autoveron selityksen
    Array.prototype.forEach.call(root.querySelectorAll(".qh"), function (q) {
      if (q.classList.contains("qm")) return;
      q.addEventListener("click", function () { var ln = q.closest(".ln"), t = ln ? ln.querySelector(".qht") : q.closest("h2").nextElementSibling; if (!t) return; var open = t.hidden; t.hidden = !open; q.setAttribute("aria-expanded", String(open)); q.classList.toggle("on", open); });
    });
    // Autoveron erittely (osio "Mistä autoveroarvio koostuu") aukeaa omana koko näytön näkymänään Autovero-rivin ?-napista
    taxModal(root.querySelector("#xl-sec2"), root.querySelector(".qm"));
    // Valikolliset rivit (vakuutus, rekisteröinti, tarkastus, detailing) päivittävät rivinsä ja loppuhinnat heti
    var xos = root.querySelectorAll(".xo");
    var estH = root.querySelector('.ln.grp[data-g="e"]');
    function upd() {
      var sL = 0, sH = 0, gS = { b: [0, 0], e: [0, 0] };
      Array.prototype.forEach.call(xos, function (se) {
        var v = +se.value || 0, o = se.options[se.selectedIndex], w = se.closest(".ln");
        var vc = se.classList.contains("xvc");
        var dl = o.getAttribute("data-dl"), aL = dl != null ? +dl : v, aH = dl != null ? +o.getAttribute("data-dh") : v; sL += aL; sH += aH;
        var gk = estH && w && (estH.compareDocumentPosition(w) & 4) ? "e" : "b"; gS[gk][0] += aL; gS[gk][1] += aH;
        var sh = se.parentNode.querySelector(".regshow"); if (sh) sh.textContent = o.getAttribute("data-s");
        var ov = w && w.querySelector(".xov"); if (ov) ov.textContent = vc ? eur(+o.getAttribute("data-x")) : se.classList.contains("xmod") ? (o.getAttribute("data-rt") || (+dl === 0 ? se.getAttribute("data-rt") : "0 €")) : v === 0 && se.getAttribute("data-rt") ? se.getAttribute("data-rt") : eur(+se.getAttribute("data-base") + v);
        var xv = w && w.querySelector(".xvir"); if (xv) xv.hidden = o.getAttribute("data-s") !== "Viritetty"; /* Viritetty / muutettu auto -huomautus */
        if (vc) { var tx = root.querySelector(".xtax"), t0 = +o.getAttribute("data-t0"), t1 = +o.getAttribute("data-t1"); if (tx) tx.textContent = t1 === 0 ? "0 €" : rng(t0, t1); }
      });
      Array.prototype.forEach.call(root.querySelectorAll(".xgrp"), function (el) { var g = gS[el.closest(".grp").getAttribute("data-g")]; el.textContent = rng(+el.getAttribute("data-lo") + g[0], +el.getAttribute("data-hi") + g[1]); });
      Array.prototype.forEach.call(root.querySelectorAll(".xtot"), function (el) { el.textContent = rng(+el.getAttribute("data-lo") + sL, +el.getAttribute("data-hi") + sH); });
      Array.prototype.forEach.call(root.querySelectorAll(".xmid"), function (el) { el.textContent = eur(Math.round((+el.getAttribute("data-lo") + +el.getAttribute("data-hi") + sL + sH) / 200) * 100); });
    }
    Array.prototype.forEach.call(xos, function (se) { se.addEventListener("change", upd); });
    DETC = c;
    if (keepY != null) { window.scrollTo(0, keepY); return; }
    if (RESTD) { RESTD = false; restoreScroll(); return; }
    toTop();
  }
  /* Uusi ilmoitus avautuu aina ylös: sivun korkeus muuttuu kesken latauksen (lista pois, ilmoitus tilalle), joten kohta asetetaan useaan kertaan */
  function toTop() {
    var g = ++NAVG, stop = false;
    window.scrollTo(0, 0);
    onUser(function () { stop = true; });
    [0, 60, 200, 500, 1000].forEach(function (ms) { setTimeout(function () { if (!stop && g === NAVG && window.scrollY > 0) window.scrollTo(0, 0); }, ms); });
  }
  // Kuvagalleria: myyjän kuvat nimetään VIN-1.jpg, VIN-2.jpg, ...
  function urls(c) {
    if (c.photoList && c.photoList.length) return c.photoList;
    if (!c.img) return [];
    var m = c.img.match(/^(.*-)(\d+)(\.\w+)$/) || c.img.match(/^(.*\/)(\d+)(\.\w+)$/), n = Math.min(c.photos || 1, 40), out = [];
    if (!m) return [c.img];
    for (var i = 1; i <= n; i++) out.push(m[1] + i + m[3]);
    return out;
  }
  /* Ilmoituksen kuvat: kevennetty versio (nopea lataus), terävä alkuperäinen avautuu suurennuksessa */
  function galImg(u) { return u; }
  function gallery(c) {
    var U = urls(c);
    if (U.length < 2) return '<div class="gal">' + photo(c, origin(c)) + "</div>";
    /* Kuvanauha: kuva seuraa sormea (selaimen oma vieritys, sulava myös hitailla puhelimilla); viereiset kuvat ladataan valmiiksi */
    return '<div class="gal"><div class="ph main gtr"><div class="gtrack" id="xl-gt">' + U.map(function (u, i) {
        return '<div class="gs"' + (i === 0 && u === c.img ? ' style="background-image:url(\'' + esc(cardImg(u, true)) + '\')"' : "") + '><img class="ok"' + (i === 0 ? ' src="' + esc(galImg(u)) + '"' : "") + ' data-g="' + esc(galImg(u)) + '" data-o="' + esc(u) + '" alt="' + esc(altTxt(c, i)) + '" ' + (i === 0 ? 'fetchpriority="high"' : "") + ' decoding="async" referrerpolicy="no-referrer"></div>';
      }).join("") + '</div><span class="tag">' + esc(origin(c)) + '</span>' +
      '<button type="button" class="nav prev" aria-label="Edellinen kuva">‹</button><button type="button" class="nav next" aria-label="Seuraava kuva">›</button><span class="num" id="xl-num">1 / ' + U.length + "</span></div></div>";
  }
  function bindGallery(c) {
    var U = urls(c), gt = root.querySelector("#xl-gt"); if (!gt || U.length < 2) return;
    var nm = root.querySelector("#xl-num"), n = U.length, cur = 0;
    function idx() { return Math.max(0, Math.min(n - 1, Math.round(gt.scrollLeft / Math.max(1, gt.clientWidth)))); }
    /* Kuvat jonossa: 1. heti, sitten viereiset, muut taustalla 3 kerrallaan (ei kilpaile 1. kuvan kaistasta) */
    var gimgs = gt.querySelectorAll("img"), order = [], act = 0, qi = 0;
    function load(k) { var im = gimgs[k]; if (!im || im.getAttribute("src")) return; im.src = im.getAttribute("data-g"); }
    function pump() { while (act < 3 && qi < order.length) { var im = gimgs[order[qi++]]; if (!im || im.getAttribute("src")) continue; act++; var d = function () { act--; pump(); }; im.addEventListener("load", d, { once: true }); im.addEventListener("error", d, { once: true }); im.src = im.getAttribute("data-g"); } }
    function prio(i) { load(i); load(i + 1); load(i - 1); load(i + 2); }
    for (var q = 1; q < n; q++) order.push(q);
    var f0 = gimgs[0]; if (f0.complete) setTimeout(pump, 50); else { f0.addEventListener("load", pump, { once: true }); f0.addEventListener("error", pump, { once: true }); setTimeout(pump, 2500); }
    prio(1);
    gt.addEventListener("scroll", function () { var i = idx(); if (i !== cur) { cur = i; prio(i); if (nm) nm.textContent = (i + 1) + " / " + n; } }, { passive: true });
    function go(i) { i = ((i % n) + n) % n; gt.scrollTo({ left: i * gt.clientWidth, behavior: Math.abs(i - cur) > 1 ? "auto" : "smooth" }); }
    Array.prototype.forEach.call(gt.querySelectorAll("img"), function (im) {
      im.addEventListener("error", function () { var o = im.getAttribute("data-o"); if (o && !im.__w) { im.__w = 1; im.src = wsv(o, 1600, 85); return; } window.xlImgGone(im); });
      if (im.decode) im.decode().catch(function () {});
      im.addEventListener("click", function () { openLB(U, cur, c.title); });
    });
    root.querySelector(".nav.prev").addEventListener("click", function () { go(cur - 1); });
    root.querySelector(".nav.next").addEventListener("click", function () { go(cur + 1); });
    root.querySelector(".gal").addEventListener("keydown", function (e) { if (e.key === "ArrowLeft") go(cur - 1); if (e.key === "ArrowRight") go(cur + 1); });
  }

  // Kuvien suurennus: koko ruutu, sormilla zoomaus, kaksoisnapautus, vetäminen ja pehmeä pyyhkäisy kuvasta toiseen.
  // Kaikki kuvat ovat valmiina yhdellä radalla (ei kuvien vaihtoa kesken liu'un), ja uuden pyyhkäisyn voi aloittaa
  // kesken edellisen liu'un: rata jatkaa siitä missä se on. Kuvat haetaan kevennettyinä (nopea avautuminen).
  function lbImg(u) { return u; }
  function openLB(list, start, title) {
    if (!list.length) return;
    var n = list.length, i = Math.max(0, Math.min(n - 1, start)), sc = 1, tx = 0, ty = 0, pos = 0;
    var coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    var lb = document.createElement("div"); lb.className = "xl-lb"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", "Kuvat: " + title);
    lb.innerHTML = '<div class="xl-lb-stage"><div class="xl-lb-track xl-lb-all">' + list.map(function (u, k) { return '<div class="xl-lb-slide"><img alt="' + esc(title + " kuva " + (k + 1)) + '" draggable="false" decoding="async"></div>'; }).join("") + '</div></div>' +
      '<button type="button" class="xl-lb-x" aria-label="Sulje">×</button>' +
      (n > 1 ? '<button type="button" class="xl-lb-p" aria-label="Edellinen kuva">‹</button><button type="button" class="xl-lb-n" aria-label="Seuraava kuva">›</button>' : "") +
      '<div class="xl-lb-c"></div><div class="xl-lb-h">' + (coarse ? "Zoomaa sormilla" : "Zoomaa kaksoisklikkauksella tai hiiren rullalla") + '</div>';
    document.body.appendChild(lb);
    var stage = lb.querySelector(".xl-lb-stage"), track = lb.querySelector(".xl-lb-track"), imgs = track.querySelectorAll("img"), cnt = lb.querySelector(".xl-lb-c");
    track.style.width = (n * 100) + "%";
    Array.prototype.forEach.call(track.children, function (sl) { sl.style.flex = "0 0 " + (100 / n) + "%"; });
    var prevOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden";
    function W() { return stage.clientWidth; }
    function cur() { return imgs[i]; }
    function ensure(k) {
      if (k < 0 || k >= n) return; var im = imgs[k]; if (im.getAttribute("src")) return;
      im.alt = title + " kuva " + (k + 1);
      im.onerror = function () { im.onerror = null; im.src = wsv(list[k], 1800, 85); };
      im.src = lbImg(list[k]);
    }
    function near() { for (var d = -1; d <= 2; d++) ensure(i + d); ensure(i - 2); }
    function setPos(x, anim, ms) {
      pos = x;
      track.style.transition = anim ? "transform " + (ms || 280) + "ms cubic-bezier(.2,.7,.2,1)" : "none";
      track.style.transform = "translate3d(" + x + "px,0,0)";
    }
    function livePos() { var m = getComputedStyle(track).transform; if (!m || m === "none") return pos; var v = m.match(/matrix\(([^)]+)\)/); return v ? parseFloat(v[1].split(",")[4]) : pos; }
    function clamp() {
      if (sc <= 1) { sc = 1; tx = 0; ty = 0; return; }
      var img = cur(), r = stage.getBoundingClientRect(), w = img.offsetWidth || r.width, h = img.offsetHeight || r.height;
      var mx = Math.max(0, (w * sc - r.width) / 2), my = Math.max(0, (h * sc - r.height) / 2);
      tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
    }
    function apply(anim) { clamp(); var img = cur(); img.style.transition = anim ? "transform .2s ease" : "none"; img.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + sc + ")"; img.style.cursor = sc > 1 ? "grab" : "zoom-in"; }
    function unzoom() { if (sc > 1 || tx || ty) { sc = 1; tx = 0; ty = 0; apply(true); } }
    // Siirry kuvaan k (rajoissa); reunoilla kevyt jousto
    function goTo(k, ms) {
      k = Math.max(0, Math.min(n - 1, k));
      if (k !== i) { unzoom(); i = k; }
      cnt.textContent = (i + 1) + " / " + n; near();
      setPos(-i * W(), true, ms);
    }
    function go(dir) { goTo(i + dir); }
    function zoomAt(ns, cx, cy) {
      var r = stage.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
      ns = Math.max(1, Math.min(4, ns)); tx = ox - (ox - tx) * (ns / sc); ty = oy - (oy - ty) * (ns / sc); sc = ns;
    }
    /* alas vetäminen: kuva seuraa sormea, tausta haalenee; tarpeeksi pitkä veto sulkee */
    function pull(d, anim) {
      var img = cur(), k = Math.min(1, d / 400), tr = anim ? "transform .1s ease, opacity .1s ease" : "none";
      img.style.transition = tr; img.style.transform = d ? "translate3d(0," + d + "px,0) scale(" + (1 - k * 0.15) + ")" : "";
      lb.style.transition = anim ? "background-color .1s ease" : "none"; lb.style.backgroundColor = d ? "rgba(11,13,16," + (1 - k * 0.85) + ")" : "";
      Array.prototype.forEach.call(lb.querySelectorAll("button,.xl-lb-c,.xl-lb-h"), function (el) { el.style.transition = tr; el.style.opacity = d ? String(1 - k) : ""; });
    }
    function close() { document.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize); document.documentElement.style.overflow = prevOverflow; lb.remove(); }
    function onKey(e) { if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); }
    function onResize() { setPos(-i * W(), false); apply(false); }
    document.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
    lb.querySelector(".xl-lb-x").addEventListener("click", close);
    var bp = lb.querySelector(".xl-lb-p"), bn = lb.querySelector(".xl-lb-n");
    if (bp) bp.addEventListener("click", function () { go(-1); });
    if (bn) bn.addEventListener("click", function () { go(1); });
    stage.addEventListener("click", function (e) { if (!coarse && sc === 1 && e.target.tagName !== "IMG") close(); });
    // Hiiri
    stage.addEventListener("wheel", function (e) { e.preventDefault(); zoomAt(sc * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); apply(false); }, { passive: false });
    stage.addEventListener("dblclick", function (e) { if (coarse) return; zoomAt(sc > 1 ? 1 : 2.5, e.clientX, e.clientY); apply(true); });
    var drag = null;
    stage.addEventListener("mousedown", function (e) { if (sc <= 1) return; e.preventDefault(); drag = { x: e.clientX - tx, y: e.clientY - ty }; cur().style.cursor = "grabbing"; });
    window.addEventListener("mousemove", function (e) { if (!drag) return; tx = e.clientX - drag.x; ty = e.clientY - drag.y; apply(false); });
    window.addEventListener("mouseup", function () { if (drag) { drag = null; apply(false); } });
    // Kosketus
    var t0 = null, pinch = null, lastTap = 0;
    function dist(a, b) { return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); }
    stage.addEventListener("touchstart", function (e) {
      if (e.touches.length === 2) { var a = e.touches[0], b = e.touches[1]; pinch = { d: dist(a, b), s: sc, mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, tx: tx, ty: ty }; if (t0) goTo(i); t0 = null; }
      else if (e.touches.length === 1) {
        // Kesken liu'un: pysäytetään rata siihen kohtaan, jossa se näkyy, ja jatketaan siitä
        var live = livePos(); setPos(live, false);
        var t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY, base: live, tx: tx, ty: ty, time: Date.now(), moved: false, axis: null, lx: t.clientX, lt: Date.now(), v: 0 };
      }
    }, { passive: true });
    stage.addEventListener("touchmove", function (e) {
      e.preventDefault();
      if (pinch) {
        if (e.touches.length < 2) return;
        var a = e.touches[0], b = e.touches[1], mx = (a.clientX + b.clientX) / 2, my = (a.clientY + b.clientY) / 2;
        sc = pinch.s; tx = pinch.tx; ty = pinch.ty; zoomAt(pinch.s * dist(a, b) / pinch.d, pinch.mx, pinch.my);
        tx += mx - pinch.mx; ty += my - pinch.my; apply(false);
      } else if (t0) {
        var t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, now = Date.now();
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) t0.moved = true;
        if (now > t0.lt) { t0.v = 0.7 * ((t.clientX - t0.lx) / (now - t0.lt)) + 0.3 * t0.v; t0.lx = t.clientX; t0.lt = now; }
        if (sc > 1) { tx = t0.tx + dx; ty = t0.ty + dy; apply(false); }
        else {
          if (!t0.axis && t0.moved) t0.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
          if (t0.axis === "x") {
            if (n > 1) { var x = t0.base + dx, min = -(n - 1) * W(); if (x > 0) x = x / 3; else if (x < min) x = min + (x - min) / 3; setPos(x, false); }
          } else if (t0.axis === "y") pull(Math.max(0, dy), false);
        }
      }
    }, { passive: false });
    stage.addEventListener("touchend", function (e) {
      if (pinch) { if (e.touches.length === 0) { pinch = null; if (sc < 1.05) sc = 1; apply(true); } return; }
      if (!t0) return;
      var t = e.changedTouches[0], dt = Math.max(1, Date.now() - t0.time), now = Date.now();
      if (!t0.moved) {
        goTo(i, 180);
        if (now - lastTap < 300) { zoomAt(sc > 1 ? 1 : 2.5, t.clientX, t.clientY); apply(true); lastTap = 0; } else lastTap = now;
      } else if (sc === 1 && t0.axis === "y") {
        var dy = Math.max(0, t.clientY - t0.y);
        if (dy > 70 || (dy / dt > 0.4 && dy > 25)) close(); else { pull(0, true); goTo(i, 180); }
      } else if (sc === 1 && t0.axis === "x" && n > 1) {
        // Lähin kuva sormen nostohetkellä; nopea heilautus vie yhden kuvan eteenpäin vauhdin suuntaan
        var w = W(), at = -pos / w, k = Math.round(at), v = t0.v;
        if (Math.abs(v) > 0.35) k = v < 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1;
        var ms = Math.max(160, Math.min(320, Math.abs(-k * w - pos) / Math.max(0.6, Math.abs(v)) ));
        goTo(k, ms);
      } else goTo(i, 180);
      t0 = null;
    });
    cnt.textContent = (i + 1) + " / " + n; near(); setPos(-i * W(), false); apply(false);
  }

  // Etusivun nosto: samat autokortit kuin Autot-sivulla. Halvemmat ensin (mallit vuorotellen), sitten harvinaiset.
  var FSORT = "";
  function featured() {
    if (DATA.partial && FSORT) return; /* kevyt data: järjestys valittu ennen koko dataa, piirretään kun koko data on tullut */
    var withImg = DATA.cars.filter(function (c) { return c.img && !c.hintaTarkistus; });
    var good = withImg.filter(function (c) { return c.saving > 0; }).sort(function (a, b) { return b.saving - a.saving; });
    var rest = withImg.filter(function (c) { return !(c.saving > 0); }).sort(function (a, b) { return (a.fleet || 0) - (b.fleet || 0); });
    function rounds(list, max) {
      var g = nobj(), order = [], out = [];
      list.forEach(function (c) { var k = c.make + "|" + c.model; if (!g[k]) { g[k] = []; order.push(k); } g[k].push(c); });
      for (var r = 0; r < 60 && out.length < max; r++) { var added = false; order.forEach(function (k) { if (out.length < max && g[k][r]) { out.push(g[k][r]); added = true; } }); if (!added) break; }
      return out;
    }
    var pick = rounds(good, LIMIT); if (pick.length < LIMIT) pick = pick.concat(rounds(rest, LIMIT - pick.length));
    // Järjestys: oletuksena suositellut (yllä), muuten sama järjestys kuin Autot-sivulla
    if (FSORT) pick = withImg.slice().sort(S[FSORT] || S.save).slice(0, LIMIT);
    /* Sama valinta kuin jo näkyvissä (kevyt data -> koko data): ei piirretä uudelleen, ei välkyntää */
    var fsig = pick.map(function (c) { return c.id; }).join(",") + "|" + FSORT;
    if (root.__fsig === fsig && root.querySelector(".grid .car")) return;
    root.__fsig = fsig;
    root.innerHTML = '<div class="sortbox"><label for="xl-fsort">Järjestys</label><select id="xl-fsort" aria-label="Järjestys"><option value="">Suositellut</option>' + SORTOPTS + "</select></div>" +
      '<div class="grid">' + pick.map(card).join("") + '</div><div class="more"><a href="' + esc(LISTURL) + '">Näytä kaikki autot</a></div>';
    Array.prototype.slice.call(root.querySelectorAll(".grid .car img"), 0).forEach(function (im, i) { if (i < 1) { im.setAttribute("loading", "eager"); im.setAttribute("fetchpriority", "high"); } else { im.setAttribute("loading", "lazy"); im.setAttribute("decoding", "async"); } }); /* S-15 (25.12.2026): vain ensimmäinen korttikuva heti (LCP), muut laiskasti */
    var fs = root.querySelector("#xl-fsort"); fs.value = FSORT;
    fs.addEventListener("change", function () { FSORT = fs.value; if (FSORT) { F.sort = FSORT; keep(); } featured(); });
  }
  // Etusivun hakulomake välittää valinnat osoitteessa: /autot/?make=Porsche&pmax=60000&body=Sedan|Coupé&open=1
  (function () {
    try {
      var u = new URLSearchParams(location.search);
      TXT.concat(NUM).forEach(function (k) { var x = u.get(k); if (x) F[k] = x; });
      /* UKK-/SEO-laskeutumissivut (16.12.2026): suomenkieliset osoiteparametrit /autot/?merkki=Ford&malli=F-150; ?make= ja ?model= toimivat edelleen ja voittavat */
      if (!u.get("make") && u.get("merkki")) F.make = u.get("merkki"); if (!u.get("model") && u.get("malli")) F.model = u.get("malli");
      if (F.make || F.model) QCAN = true;
      if (u.get("open") === "1") OPEN = true;
      if (u.get("fav") === "1") F.fav = true;
      if (u.get("good") === "1") F.good = true; if (u.get("rare") === "1") F.rare = true; /* etusivun valintaruudut */ /* valikon Suosikit-linkki: /autot/?fav=1 */
      /* Haku etusivulta ei avaa kaikkia hakuehtoja: valittujen määrä näkyy "Näytä lisää suodattimia (1 valittu)" -painikkeessa */
    } catch (e) {}
  })();
  // Tähti: tallenna/poista suosikki. Kortti on linkki, joten painallus ei saa avata ilmoitusta.
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".xl .fav") : null; if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var id = b.getAttribute("data-fav"), on = !isFav(id); setFav(id, on);
    Array.prototype.forEach.call(document.querySelectorAll(".xl .fav"), function (x) { if (x.getAttribute("data-fav") === id) { x.setAttribute("aria-pressed", String(on)); x.setAttribute("aria-label", on ? "Poista suosikeista" : "Tallenna suosikiksi"); x.title = x.getAttribute("aria-label"); } });
    if (MODE !== "featured") { if (!location.hash || location.hash === "#") {
      if (F.fav) { var y = window.scrollY; list(); window.scrollTo(0, y); return; } /* suosikkinäkymä: poistettu suosikki häviää listasta */
      /* muuten ei piirretä listaa uudelleen (se vilkkui): päivitetään vain suodattimen määrä */
      var fl = root.querySelector("#xl-favl"), fn = root.querySelector("#xl-favn");
      if (fn) { var n = 0; DATA.cars.forEach(function (x) { if (isFav(x.id)) { if (pass(x, "fav")) n++; } }); fn.textContent = " Vain suosikit (" + n + ")"; }
      if (fl) fl.hidden = !FAV.length;
    } }
  }, true);
  /* Ilmoituksen lisätiedot: ladataan kerran ja jo sormen koskiessa korttiin, jolloin ilmoitus aukeaa heti */
  function loadX(c) {
    if (c._xp) return c._xp;
    c._xp = fetch(base + "data/x/" + encodeURIComponent(c.vin) + ".json?v=" + encodeURIComponent((DATA && DATA.updated) || "")).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (x) {
      c._x = 1; if (x.p) c.photoList = x.p; if (x.e) c.extra = x.e; if (x.d) c.desc = window.veloNoEmoji(x.d);
      if (x.t) c.safety = x.t.map(window.veloNoEmoji); if (x.v) c.equipV = x.v.map(window.veloNoEmoji);
      if (x.a) c.autovero = x.a; if (x.r) c.rows = x.r; if (x.vc) c.vc = x.vc; c.warnings = x.w || []; c.equip = x.q || [];
    });
    c._xp.catch(function () { c._xp = null; });
    return c._xp;
  }
  /* Ennakkolataus: kosketuksella heti; hiirellä vasta kun osoitin pysähtyy kortin päälle (ei vierittäessä, ettei sivu nyi) */
  function preCar(a) {
    if (!a) return; if (!DATA) return;
    var id = decodeURIComponent((a.getAttribute("href") || "").split("#")[1] || ""); if (!id) return;
    var c = DATA.cars.filter(function (x) { return x.id === id; })[0]; if (!c) return; if (!c.px) return; if (c._x) return;
    loadX(c).then(function () { var u = urls(c)[0]; if (u) { var im = new Image(); im.referrerPolicy = "no-referrer"; im.src = u; } }, function () {});
  }
  function carOf(e) { return e.target.closest ? e.target.closest("a.car") : null; }
  var hovT = 0, lastWheel = 0;
  HOST.addEventListener("touchstart", function (e) { preCar(carOf(e)); }, { passive: true });
  HOST.addEventListener("mousedown", function (e) { preCar(carOf(e)); });
  var scrT = 0;
  window.addEventListener("wheel", function () {
    lastWheel = Date.now(); clearTimeout(hovT);
    if (!scrT) document.documentElement.classList.add("v-scrl");
    clearTimeout(scrT); scrT = setTimeout(function () { scrT = 0; document.documentElement.classList.remove("v-scrl"); }, 180);
  }, { passive: true });
  HOST.addEventListener("mouseover", function (e) {
    var a = carOf(e); clearTimeout(hovT); if (!a) return;
    hovT = setTimeout(function () { if (Date.now() - lastWheel > 300) preCar(a); }, 250);
  });
  function route() {
    if (!DATA || DATA.partial) return;
    var id = decodeURIComponent(location.hash.slice(1));
    var c = id && DATA.cars.filter(function (x) { return x.id === id; })[0];
    if (MODE === "featured") { if (!c) { var fresh = !LP || LDATA !== DATA || !LP.innerHTML; pane("l"); if (fresh) { LDATA = DATA; featured(); homeBar(); list(); } return; } }
    if (!c) { DETC = null; seoOff(); openVin(null); }
    if (c) openVin(c.id);
    if (c && DETC === c && DP && !DP.hidden) return;
    if (c && !c._b) c._b = baseSig(c);
    if (!c) { if (LP) { if (LDATA === DATA) { if (LSIG === JSON.stringify(F)) { if (LP.innerHTML) { pane("l"); return; } } } } list(); return; }
    // Kuvalista ja myyjän ilmoittamat varusteet ladataan ilmoituskohtaisesta tiedostosta vasta tässä (lista pysyy kevyenä)
    if (c.px && !c._x) {
      /* Sama ilmoitus jo auki (tuore data tuli taustalla): näkymä pysyy paikallaan latauksen ajan, ei hyppyä ylös */
      if (DETC && DETC.id === c.id && DP && !DP.hidden) { loadX(c).then(function () { if (decodeURIComponent(location.hash.slice(1)) === c.id) detail(c); }, function () {}); return; }
      /* Lista pysyy näkyvissä latauksen ajan; "Ladataan…" vain jos lataus kestää */
      var lt = setTimeout(function () { pane("d"); root.innerHTML = '<p class="lead" style="padding:40px 0;text-align:center">Ladataan…</p>'; window.scrollTo(0, 0); }, 120);
      loadX(c).then(function () {
        clearTimeout(lt);
        if (decodeURIComponent(location.hash.slice(1)) === c.id) detail(c);
      }).catch(function () {
        clearTimeout(lt); pane("d");
        root.innerHTML = '<a class="back" href="#" aria-label="Takaisin kaikkiin autoihin"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H5M11 5l-7 7 7 7"/></svg></a><p class="lead" style="padding:40px 0;text-align:center">Ilmoituksen lataus epäonnistui. <a href="javascript:location.reload()">Yritä uudelleen</a></p>';
      });
      return;
    }
    detail(c);
  }
  // Vierityskohta säilyy: sivun päivitys tai paluu ilmoituksesta listaan palauttaa samaan kohtaan.
  // Sisältö piirretään vasta datan tultua, joten selaimen oma palautus ei toimi: tallennetaan kohta itse.
  /* Avattu ilmoitus ja listan tila säilyvät päivityksessä ja puhelimen lepotilan yli (sessionStorage, vain tämä välilehti, 0 €):
     velo_open_vin = avatun auton VIN (osoitteessa on lisäksi #<VIN>), velo_list_state = sivu, suodattimet, lajittelu ja scrollY. */
  var PGK = location.pathname + location.search, LRST = false;
  function openVin(v) {
    try { if (MODE === "featured") return; if (v) { sessionStorage.setItem("velo_open_vin", v); sessionStorage.setItem("velo_open_page", PGK); } else { sessionStorage.removeItem("velo_open_vin"); sessionStorage.removeItem("velo_open_page"); } } catch (e) {}
  }
  function saveList() {
    if (MODE === "featured" || LRST || !DATA || DATA.partial || DETC || location.hash.length > 1) return;
    try { sessionStorage.setItem("velo_list_state", JSON.stringify({ p: PGK, pg: PG, f: F, y: Math.round(window.scrollY) })); } catch (e) {}
  }
  function loadList() { try { var st = JSON.parse(sessionStorage.getItem("velo_list_state") || "null"); return st && st.p === PGK ? st : null; } catch (e) { return null; } }
  var SK = "velo-scroll:" + location.pathname + location.search, firstRoute = true, saveT = 0;
  function skey(h) { return SK + (h == null ? location.hash : h); }
  function saveScroll(h) { if (location.hash.length > 1 && !DETC && h == null) return; try { sessionStorage.setItem(skey(h), String(Math.round(window.scrollY))); } catch (e) {} }
  function restoreScroll() {
    var y = null; try { y = sessionStorage.getItem(skey()); } catch (e) {}
    if (y == null) return;
    y = +y; var g = ++NAVG, h0 = location.hash; window.scrollTo(0, y);
    requestAnimationFrame(function () { if (g === NAVG) window.scrollTo(0, y); });
    /* Sisältö (kuvat, osiot) kasvattaa sivua vähitellen: yritetään uudelleen kunnes kohta on saavutettu tai käyttäjä itse vierittää.
       Lopetetaan heti, jos käyttäjä avaa toisen näkymän (muuten ilmoitus hyppäsi listan kohtaan, usein sivun alaosaan). */
    var tries = 0, stop = false;
    onUser(function () { stop = true; });
    (function again() {
      if (stop || g !== NAVG || location.hash !== h0 || ++tries > 50) return;
      if (Math.abs(window.scrollY - y) > 8 && document.documentElement.scrollHeight >= y + window.innerHeight * 0.6) window.scrollTo(0, y);
      setTimeout(again, 100);
    })();
  }
  {
    try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch (e) {}
    window.addEventListener("scroll", function () { clearTimeout(saveT); saveT = setTimeout(function () { saveScroll(); saveList(); }, 150); }, { passive: true });
    window.addEventListener("pagehide", function () { saveScroll(); saveList(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") { saveScroll(); saveList(); } });
    /* Ennen ilmoituksen avausta: listan kohta talteen (paluu samaan kohtaan) */
    root.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a.car")) saveList(); }, true);
    /* Takaisin-nuoli: jos ilmoitus avattiin toiselta sivulta (esim. etusivulta), palataan sinne eikä Kaikki autot -listaan */
    var INPAGE = false;
    root.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a.back") : null; if (!a || INPAGE) return;
      var r = null; try { r = new URL(document.referrer); } catch (x) {}
      if (!r || r.origin !== location.origin) return;
      if (r.pathname + r.search === location.pathname + location.search) return;
      if (history.length < 2) return;
      e.preventDefault(); history.back();
    });
    window.addEventListener("hashchange", function (e) {
      INPAGE = true; NAVG++;
      clearTimeout(saveT);
      var oh = ""; try { oh = new URL(e.oldURL).hash; } catch (x) {}
      try { sessionStorage.setItem(skey(oh), String(Math.round(window.scrollY))); } catch (x) {}
      route();
      if (!location.hash || location.hash === "#") restoreScroll(); /* takaisin listaan: samaan kohtaan */
    });
  }
  /* Etusivun päivitys: palautetaan sama vierityskohta heti kun kortit on piirretty (yläpalkki piilottaa sivun siihen asti, ei hyppyä ylös) */
  function vrestore() {
    var h = document.documentElement; if (!h.classList.contains("vrest")) return;
    if (location.hash.length > 1) { h.classList.remove("vrest"); return; } /* ilmoitus palauttaa kohdan itse */
    var y = 0; try { y = +sessionStorage.getItem("velo-y:" + location.pathname + location.search) || 0; } catch (e) {}
    window.scrollTo(0, y); requestAnimationFrame(function () { window.scrollTo(0, y); h.classList.remove("vrest"); });
  }
  try { var ne0 = performance.getEntriesByType("navigation")[0]; if (location.hash.length > 1 && ne0 && (ne0.type === "reload" || ne0.type === "back_forward")) RESTD = true; } catch (e) {}
  /* Autojen yhteinen esikäsittely (polttoaine, kulutus, moottorikoodi): sama sekä koko datalle että etusivun kevyelle datalle */
  function fixCars(j) {
    (j.cars || []).forEach(function (c) {
      /* Hybridin laji VIN-/ilmoitustiedoista: lataushybridi, kevythybridi tai tavallinen hybridi */
      var el = (c.spec || []).filter(function (r) { return r[0] === "Sähköistys"; })[0], ek = el ? el[1] : "";
      var kind = /Lataus/.test(ek) ? "Lataushybridi" : /Kevyt/.test(ek) ? "Kevythybridi" : "Hybridi";
      var hyb = /hybridi/i.test(ek);
      (c.spec || []).forEach(function (r) {
      if (r[0] !== "Polttoaine") return;
      if (/\+ sähkö/i.test(r[1]) || (hyb && !/sähkö/i.test(c.fuel || ""))) { r[1] = kind + (/diesel/i.test(r[1]) ? " (diesel/sähkö)" : " (bensiini/sähkö)"); c.fuel = r[1]; }
      else if (/e85/i.test(r[1])) r[1] = "Bensiini / E85";
    });
    /* Kulutus ilmoitetaan pienimmän arvon mukaan: "8,4 – 10,2 l/100 km" → "8,4 l/100 km" */
    (c.spec || []).forEach(function (r) { if (/ulutus/i.test(r[0])) r[1] = String(r[1]).replace(/^\s*([\d,.]+)\s*[–-]\s*[\d,.]+\s*/, "$1 "); });
    /* Moottorikoodi: vain itse koodi (esim. "L86"), ei valmistajan englanninkielistä tekniikkakuvausta. Jos oikeaa koodia ei ole, rivi pois. */
    c.spec = (c.spec || []).filter(function (r) {
      if (r[0] !== "Moottorikoodi") return true;
      var k = String(r[1]).split(/\s+-\s*|:|,/)[0].trim().split(/\s+/)[0];
      if (!/^[A-Z0-9][A-Z0-9\-\/]{1,11}$/.test(k)) return false; /* koodit ovat isoja kirjaimia ja numeroita (esim. L86, LGX, 2GR-FKS) */
      if (!/\d/.test(k)) { if (k.length > 4 || /^(GTDI|SIDI|DOHC|SOHC|VVT|DI|MPI|TDI)$/.test(k)) return false; }
      if (!/[A-Z]/.test(k)) return false;
      if (/^\d+(\.\d)?L$/i.test(k) || /^\d+V$/i.test(k)) return false;
      r[1] = k.toUpperCase(); return true;
    }); });
  }
  /* Etusivun kevyt data (15.12.2026): kortit piirtyvät heti data/etusivu.json:sta (12 autoa, ~20 kt), koko data tulee rinnalla ja korvaa sen.
     Puuttuva tai vanha tiedosto ei haittaa: koko data piirtää kortit kuten ennen. Kevyen datan aikana (DATA.partial) hakua ja suodattimia ei piirretä. */
  /* Auto avataan osoitteesta (#<VIN>, #auto=<VIN>, ?auto=<VIN>): ohitetaan kevyen datan pikapiirto, ettei etusivun lista välähdä ennen ilmoitusta */
  var DEEP = false; try { DEEP = location.hash.length > 1 || !!new URLSearchParams(location.search).get("auto"); } catch (e) {}
  if (MODE === "featured" && !DEEP) {
    try {
      window.veloLite(base).then(function (j) {
        if (!j || !j.cars || !j.cars.length) { window.veloFullGo(); return; }
        if (DATA) return;
        if (window.veloCleanData) window.veloCleanData(j);
        /* Sama paneelirakenne (xl-lp) kuin koko datalla: kortit eivät kapene eivätkä hyppää, kun koko data vaihtuu tilalle (desktop CLS) */
        fixCars(j); j.partial = true; DATA = j; pane("l"); featured();
        /* Hakupalkki ja valikot heti kevyestä luettelosta (merkit, mallit, valikkolistat) ja kokonaismäärä napissa; koko data lämmitetään taustalla */
        if (j.lite) { j.fcars = window.veloStubs(j.lite); try { homeBar(); list(); } catch (e) { console.error("lite", e && e.stack); } }
        var cnt = document.querySelector(".xh .count"); if (cnt && j.count) cnt.innerHTML = "<small>Valitse</small><b>" + fmt(j.count) + "</b><small>autosta</small>";
        if (window.veloWarm) window.veloWarm();
      }).catch(function () { window.veloFullGo(); });
    } catch (e) { window.veloFullGo(); }
  }
  root.innerHTML = '<div class="empty">Ladataan autoja…</div>';
  function startFull() { window.veloLoad(base, FULLCB); }
  var FULLCB = function (j) {
    /* Taustalämmitys epäonnistui (esim. yhteys katkesi): kevyt etusivu ja hakukortti jäävät näkyviin, virheilmoitus vain jos mitään ei ole piirretty */
    if (!j) { if (DATA && DATA.partial) { window.__veloP = null; return; } root.innerHTML = '<div class="empty">Ilmoitusten lataus epäonnistui. Lataa sivu uudelleen.</div>'; return; }
    var had = !!DATA && !DATA.partial, y = window.scrollY;
    /* Polttoaine näkyviin selkeästi: hybridistä aina myös polttomoottorin polttoaine (bensiini/sähkö tai diesel/sähkö), flex-fuel = Bensiini / E85 */
    fixCars(j);
    if (had && DETC) {
      var nc = (j.cars || []).filter(function (x) { return x.id === DETC.id; })[0];
      if (nc && DETC._b && DETC._b === baseSig(nc)) j.cars[j.cars.indexOf(nc)] = DETC;
    }
    /* Palautus (Patrik 16.12.2026): #auto=<VIN> → #<VIN>; ilman osoitteen tunnistetta avattu ilmoitus sessionStoragesta; sivu ja suodattimet ensin */
    var LST = null, nt0 = "";
    if (MODE !== "featured" && !had) {
      try { var ne1 = performance.getEntriesByType("navigation")[0]; nt0 = ne1 ? ne1.type : ""; } catch (e) {}
      try { if (/^#auto=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + "#" + location.hash.slice(6)); } catch (e) {}
      var back = nt0 === "reload" || nt0 === "back_forward";
      if (!location.hash && !new URLSearchParams(location.search).get("auto") && back) {
        try { var ov = sessionStorage.getItem("velo_open_vin"); if (ov && sessionStorage.getItem("velo_open_page") === PGK && j.cars.some(function (x) { return x.id === ov; })) { history.replaceState(null, "", location.pathname + location.search + "#" + encodeURIComponent(ov)); RESTD = true; } } catch (e) {}
      }
      if (!location.hash && back) {
        LST = loadList();
        if (LST) { F = Object.assign({ make: "", fuel: "", sort: "rec", good: false }, LST.f || {}); PG = Math.max(1, LST.pg || 1); LRST = true; }
      }
    }
    if (MODE !== "featured" && !location.hash) { try { var qa = new URLSearchParams(location.search).get("auto"); if (qa) { var u2 = new URL(location.href); u2.searchParams.delete("auto"); history.replaceState(null, "", u2.pathname + u2.search + "#" + encodeURIComponent(qa)); } } catch (e) {} }
    var fa = document.activeElement, fid = fa && fa.id && fa.tagName === "INPUT" ? fa.id : "", fs0 = 0, fe0 = 0; try { fs0 = fa.selectionStart; fe0 = fa.selectionEnd; } catch (e) {}
    DATA = j; canonQ(); route();
    if (fid) { var fn = document.getElementById(fid); if (fn && fn !== document.activeElement) { try { fn.focus(); fn.setSelectionRange(fs0, fe0); } catch (e) {} } } /* kevyt -> koko data: kenttä ei menetä kohdistusta */
    if (LST) {
      /* kortit on piirretty: vieritys vasta sen jälkeen, uudelleen kunnes sivun korkeus riittää tai käyttäjä itse vierittää */
      var ly = LST.y || 0, lt = 0, ls = false; onUser(function () { ls = true; LRST = false; });
      requestAnimationFrame(function () { window.scrollTo(0, ly); (function again() {
        if (ls || ++lt > 30) { LRST = false; return; }
        if (Math.abs(window.scrollY - ly) > 8 && document.documentElement.scrollHeight >= ly + window.innerHeight * 0.6) window.scrollTo(0, ly);
        setTimeout(again, 100);
      })(); });
      firstRoute = false; document.documentElement.classList.remove("vrest"); return;
    }
    /* Etusivun laskuripilleri: autoilmoitusten määrä sivustolla */
    var cnt = document.querySelector(".xh .count");
    if (cnt) { if (j.cars) cnt.innerHTML = "<small>Valitse</small><b>" + fmt(j.cars.length) + "</b><small>autosta</small>"; }
    if (MODE === "featured") { if (!had) vrestore(); return; }
    if (had) { window.scrollTo(0, y); return; } /* tuore data tuli taustalla: ei hypätä ylös */
    if (firstRoute) {
      firstRoute = false;
      var nt = ""; try { var ne = performance.getEntriesByType("navigation")[0]; nt = ne ? ne.type : ""; } catch (e) {}
      if (nt === "reload" || nt === "back_forward") { if (DETC || !location.hash || location.hash === "#") restoreScroll(); }
      document.documentElement.classList.remove("vrest");
    }
  };
  /* Etusivu: koko data vasta käyttäjän toiminnosta (haku, suodatin, lajittelu, kortti); syväosoite (#VIN) ja puuttuva kevyt data lataavat heti */
  if (MODE === "featured" && !DEEP) window.veloWhenFull(startFull); else { startFull(); if (window.veloFullGo) window.veloFullGo(); }
})();

/* Velo-valintalista: oma pudotusvalikko kirjoitettaville kentille (input[data-list] + datalist).
   iPhonen Safari ei näytä datalistia valikkona, joten valinnat näytetään itse. Toimii sekä Autot-sivulla että etusivun haussa. */
(function () {
  if (window.VeloCombo) return;
  window.VeloCombo = true;
  var panel = null, cur = null, act = -1, skipId = null, skipT = 0, openT = 0;
  function opts(inp) {
    var d = document.getElementById(inp.getAttribute("data-list"));
    if (!d) return [];
    var all = Array.prototype.map.call(d.options, function (o) { return o.value; });
    var q = inp.value.trim().toLowerCase();
    if (!q || all.some(function (v) { return v.toLowerCase() === q; })) return all;
    var f = all.filter(function (v) { return v.toLowerCase().indexOf(q) >= 0; });
    return f.length ? f : all;
  }
  function close() { if (panel) { panel.remove(); panel = null; } if (cur) cur.classList.remove("vdd-open"); cur = null; act = -1; }
  function esc(s) { return window.veloNoEmoji(String(s)).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function render() {
    if (!cur) return;
    var list = opts(cur);
    if (!list.length) { close(); return; }
    if (!panel) { openT = Date.now(); panel = document.createElement("div"); panel.className = "vdd"; panel.setAttribute("role", "listbox"); }
    var host = cur.parentNode;
    if (panel.parentNode !== host) host.appendChild(panel);
    cur.classList.add("vdd-open");
    place();
    panel.innerHTML = list.map(function (v, i) { return '<button type="button" role="option" class="vdd-o' + (i === act ? " on" : "") + (v === cur.value ? " sel" : "") + '" data-v="' + esc(v) + '">' + esc(v) + "</button>"; }).join("");
  }
  /* Lista avautuu sinne, missä on tilaa (näppäimistön yläpuolelle), eikä sivua vieritetä */
  function place() {
    if (!panel || !cur) return;
    var r = cur.getBoundingClientRect(), v = window.visualViewport, vh = v ? v.height + v.offsetTop : window.innerHeight;
    var below = vh - r.bottom - 8, above = r.top - 64;
    var up = below < 200 ? above > below : false;
    panel.classList.toggle("up", up);
    panel.style.maxHeight = Math.max(120, Math.min(300, (up ? above : below) - 8)) + "px";
  }
  if (window.visualViewport) { window.visualViewport.addEventListener("resize", function () { place(); }); }
  function open(inp) {
    if (Date.now() - skipT < 450) return; /* juuri valittu: estä haamuklikkaus ja uudelleenpiirron fokus */
    if (cur !== inp) { close(); cur = inp; }
    act = -1; render();
  }
  function pick(v) {
    var inp = cur; if (!inp) return;
    skipId = inp.id; skipT = Date.now();
    inp.value = v; close();
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    var n = inp.id ? document.getElementById(inp.id) : inp;
    if (n) n.blur();
  }
  document.addEventListener("focusin", function (e) { var t = e.target; if (t.matches) { if (t.matches("input[data-list]")) open(t); } });
  /* Kentän painallus avaa listan; uusi painallus samaan kenttään sulkee sen (kuten tavallinen valikko) */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t.matches) return; if (!t.matches("input[data-list]")) return;
    if (!panel) { open(t); return; }
    if (cur === t) { if (Date.now() - openT > 350) { skipT = Date.now(); close(); if (document.activeElement === t) t.blur(); } }
  });
  /* Painallus mihin tahansa muualle sulkee listan (hiiri, kosketus ja kynä) */
  function outside(e) { if (!panel) return; var t = e.target; if (panel.contains(t)) return; if (t === cur) return; close(); }
  document.addEventListener("mousedown", outside, true);
  document.addEventListener("touchstart", outside, { capture: true, passive: true });
  document.addEventListener("input", function (e) { if (e.target === cur) { act = -1; render(); } });
  /* Valinta napautuksella (click), ei kosketuksen alussa: näin listaa voi vierittää sormella. */
  document.addEventListener("click", function (e) {
    var o = e.target.closest ? e.target.closest(".vdd-o") : null;
    if (o) { e.preventDefault(); pick(o.getAttribute("data-v")); }
  });
  document.addEventListener("mousedown", function (e) { if (e.target.closest) { if (e.target.closest(".vdd")) e.preventDefault(); } });
  /* Oikean reunan nuoli avaa ja sulkee valikon ilman näppäimistöä (ei näppäimistön välähdystä) */
  function onArrow(x, t) { var r = t.getBoundingClientRect(); return r.right - x < 52; }
  /* Hiiri nuolen päällä: tavallinen nuolikursori (ei tekstikursoria), muualla kentässä tekstikursori */
  document.addEventListener("mousemove", function (e) {
    var t = e.target; if (!t.matches) return; if (!t.matches("input[data-list]")) return;
    var c = t.readOnly ? "default" : (onArrow(e.clientX, t) ? "default" : "");
    if (t.style.cursor !== c) t.style.cursor = c;
  }, { passive: true });
  function arrowTap(e, x) {
    var t = e.target; if (!t.matches) return; if (!t.matches("input[data-list]")) return; if (!onArrow(x, t)) return;
    e.preventDefault(); e.stopPropagation();
    if (panel) { if (cur === t) { skipT = Date.now(); if (document.activeElement === t) t.blur(); close(); return; } }
    if (document.activeElement) { if (document.activeElement !== t) { if (document.activeElement.blur) document.activeElement.blur(); } }
    skipT = 0; close(); cur = t; act = -1; render();
  }
  /* Kosketus: vain selvä napautus avaa (ei sormen hipaisu vierittäessä). Toimitaan vasta sormen noustessa, jos sormi ei liikkunut. */
  var tS = null;
  document.addEventListener("touchstart", function (e) { var p = e.touches[0]; tS = p ? { x: p.clientX, y: p.clientY, t: Date.now(), el: e.target } : null; }, { capture: true, passive: true });
  document.addEventListener("touchend", function (e) {
    var p = e.changedTouches[0], st = tS; tS = null; if (!p) return; if (!st) return; if (st.el !== e.target) return;
    if (Math.abs(p.clientX - st.x) > 10) return; if (Math.abs(p.clientY - st.y) > 10) return; if (Date.now() - st.t > 600) return;
    arrowTap(e, p.clientX);
  }, { capture: true, passive: false });
  document.addEventListener("mousedown", function (e) { if (e.sourceCapabilities) { if (e.sourceCapabilities.firesTouchEvents) return; } arrowTap(e, e.clientX); }, true);
  document.addEventListener("pointerdown", function (e) {
    if (panel) { if (!panel.contains(e.target)) { if (e.target !== cur) close(); } }
  });
  document.addEventListener("keydown", function (e) {
    if (!cur) return;
    if (e.target !== cur) return;
    var n = panel ? panel.children.length : 0;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); if (!panel) render(); act = Math.min(n - 1, act + 1); render(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, act - 1); render(); }
    else if (e.key === "Enter") { if (act >= 0) { if (panel) { e.preventDefault(); e.stopPropagation(); pick(panel.children[act].getAttribute("data-v")); } } }
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Tab") close(); });
})();

/* Velo-väliikkuna: alhaalta avautuva paneeli "Minimi – Maksimi" numeronäppäimistöllä (kuten Nettiautossa). */
/* Salasanaohjelmat (esim. iCloud-salasanat Chromessa) eivät tarjoa täyttöä kentille, jotka ovat kohdistushetkellä vain luku -tilassa.
   Tietokoneella hakukenttä on hetken readonly juuri kun se saa kohdistuksen, sitten kirjoitus toimii normaalisti. Puhelimilla ei käytetä (näppäimistö). */
(function () {
  if (window.VeloPwGuard) return;
  var fine = false; try { fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches; } catch (e) {}
  function guard(i) {
    if (!fine) return; if (!i) return; if (i.hasAttribute("data-ro")) return;
    i.readOnly = true; clearTimeout(i._pwT); i._pwT = setTimeout(function () { i.readOnly = false; }, 120);
  }
  window.VeloPwGuard = guard;
  document.addEventListener("mousedown", function (e) { var t = e.target; if (t.matches) { if (t.matches("input[data-1p-ignore]")) { if (document.activeElement !== t) guard(t); } } }, true);
})();
(function () {
  if (window.VeloRange) return;
  function fmt(n) { return new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 }).format(n); }
  function clean(v, dec) { v = String(v || "").replace(/\s/g, ""); if (dec) { v = v.replace(".", ",").replace(/[^0-9,]/g, ""); var i = v.indexOf(","); if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, "").slice(0, 1); return v; } return v.replace(/[^0-9]/g, ""); }
  function show(v, dec) { v = clean(v, dec); if (!v) return ""; if (dec) return v; return fmt(+v); }
  function escT(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  window.VeloRange = function (o) {
    var old = document.querySelector(".vrs"); if (old) old.remove();
    /* Puhelimella rullat (kuten Nettiautossa), jos kentälle on annettu askelet */
    var wheel = !!(o.steps && o.steps.length && window.innerWidth < 700), IH = 40;
    var w = document.createElement("div"); w.className = "vrs";
    w.innerHTML = '<div class="vrs-bg"></div><div class="vrs-sh" role="dialog" aria-label="' + escT(o.title) + '"><div class="vrs-hd"><b>' + escT(o.title) + '</b><button type="button" class="vrs-ok">OK</button></div>' +
      '<div class="vrs-row"><input class="vrs-a" inputmode="' + (o.dec ? "decimal" : "numeric") + '" ' + (o.dec ? "" : 'pattern="[0-9]*" ') + 'placeholder="Minimi" aria-label="Minimi" type="search" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"><span class="vrs-d">–</span><input class="vrs-b" inputmode="' + (o.dec ? "decimal" : "numeric") + '" ' + (o.dec ? "" : 'pattern="[0-9]*" ') + 'placeholder="Maksimi" aria-label="Maksimi" type="search" autocomplete="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"><span class="vrs-u">' + (o.unit || "") + '</span></div>' +
      (wheel ? '<div class="vrs-wh"><div class="vrs-wc"><span class="vrs-wl">Minimi</span><div class="vw vw-a"></div></div><div class="vrs-wc"><span class="vrs-wl">Maksimi</span><div class="vw vw-b"></div></div></div>' : "") +
      '<button type="button" class="vrs-clr">Tyhjennä</button></div>';
    if (wheel) w.classList.add("wheel");
    document.body.appendChild(w);
    /* Sivu ei saa liikkua paneelin ollessa auki: lukitaan vieritys ja palautetaan sama kohta suljettaessa */
    var sy = window.scrollY, bs = document.body.style, prev = [bs.position, bs.top, bs.left, bs.right, bs.width];
    bs.position = "fixed"; bs.top = -sy + "px"; bs.left = "0"; bs.right = "0"; bs.width = "100%";
    function unlock() { bs.position = prev[0]; bs.top = prev[1]; bs.left = prev[2]; bs.right = prev[3]; bs.width = prev[4]; window.scrollTo(0, sy); }
    var a = w.querySelector(".vrs-a"), b = w.querySelector(".vrs-b"), sh = w.querySelector(".vrs-sh");
    a.value = show(o.min, o.dec); b.value = show(o.max, o.dec);
    var WA = null, WB = null;
    function mkWheel(el, ph, cur) {
      var items = [[null, ph]].concat(o.steps);
      el.innerHTML = items.map(function (it) { return '<div class="vw-i">' + escT(it[1]) + "</div>"; }).join("");
      var idx = 0, c = cur === "" || cur == null ? null : +String(cur).replace(",", ".");
      if (c != null) { if (!isNaN(c)) { var best = 1e18; items.forEach(function (it, i) { if (it[0] == null) return; var d = Math.abs(it[0] - c); if (d < best) { best = d; idx = i; } }); } }
      function mark() { var i = Math.round(el.scrollTop / IH); Array.prototype.forEach.call(el.children, function (n, j) { n.classList.toggle("on", j === i); }); }
      el.addEventListener("scroll", function () { requestAnimationFrame(mark); }, { passive: true });
      Array.prototype.forEach.call(el.children, function (n, j) { n.addEventListener("click", function () { el.scrollTo({ top: j * IH, behavior: "smooth" }); }); });
      requestAnimationFrame(function () { el.scrollTop = idx * IH; mark(); });
      return function () { var i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / IH))); return items[i][0]; };
    }
    if (wheel) { WA = mkWheel(w.querySelector(".vw-a"), "Minimi", o.min); WB = mkWheel(w.querySelector(".vw-b"), "Maksimi", o.max); }
    [a, b].forEach(function (i) { i.addEventListener("input", function () { var p = i.value.length - i.selectionStart; i.value = show(i.value, o.dec); var q = Math.max(0, i.value.length - p); try { i.setSelectionRange(q, q); } catch (e) {} }); });
    function vp() { var v = window.visualViewport; if (!v) return; if (window.innerWidth >= 700) { sh.style.bottom = ""; return; } var off = window.innerHeight - (v.height + v.offsetTop); sh.style.bottom = Math.max(0, off) + "px"; }
    if (window.visualViewport) { window.visualViewport.addEventListener("resize", vp); window.visualViewport.addEventListener("scroll", vp); }
    function done(ok) {
      if (window.visualViewport) { window.visualViewport.removeEventListener("resize", vp); window.visualViewport.removeEventListener("scroll", vp); }
      document.removeEventListener("keydown", key, true);
      if (wheel) { var va = WA(), vb = WB(); a.value = va == null ? "" : String(va).replace(".", ","); b.value = vb == null ? "" : String(vb).replace(".", ","); }
      var x = clean(a.value, o.dec).replace(",", "."), y = clean(b.value, o.dec).replace(",", ".");
      if (x) { if (y) { if (+x > +y) { var t = x; x = y; y = t; } } }
      if (document.activeElement) document.activeElement.blur();
      unlock();
      w.classList.remove("in"); if (window.innerWidth >= 768) w.style.display = "none"; setTimeout(function () { w.remove(); }, 220);
      if (ok) requestAnimationFrame(function () { setTimeout(function () { o.onOk(x, y); }, 0); });
    }
    function key(e) { if (e.key === "Escape") done(false); if (e.key === "Enter") { e.preventDefault(); if (document.activeElement === a) b.focus(); else done(true); } }
    document.addEventListener("keydown", key, true);
    w.querySelector(".vrs-ok").addEventListener("click", function () { done(true); });
    w.querySelector(".vrs-bg").addEventListener("click", function () { done(true); });
    w.querySelector(".vrs-clr").addEventListener("click", function () { a.value = ""; b.value = ""; if (wheel) { Array.prototype.forEach.call(w.querySelectorAll(".vw"), function (el) { el.scrollTo({ top: 0, behavior: "smooth" }); }); return; } a.focus(); });
    if (!wheel) { if (window.VeloPwGuard) window.VeloPwGuard(a);
    try { a.focus({ preventScroll: true }); } catch (e) { a.focus(); } }
    requestAnimationFrame(function () { w.classList.add("in"); vp(); });
  };
})();
/*FAQ-START*/
(function () {
  /* FAQPage-skeema (16.12.2026): kevyt JSON-LD hakukoneille (0 EUR, ei hidasta piirtoa: lisätään vasta sivun latauduttua). Vastaukset kuvaavat sivun omaa sisältöä; sama lohko on listings.js:ssä ja calc.js:ssä (engine-test vertaa). */
  try {
    if (typeof document === "undefined" || document.getElementById("velo-faq-ld")) return;
    var Q = [
      ["Saako USA:sta tuodulla autolla ajaa Suomessa?", "Kyllä, kun auto on tuotu Suomeen, verotettu ja rekisteröity. USA-autolla ei yleensä ole EU-tyyppihyväksyntää, joten se tarvitsee vaatimustenmukaisuus- ja vastaavuustodistuksen, tarvittavat EU-muutostyöt (esimerkiksi valot) ja rekisteröintikatsastuksen. Katsastaja ja Traficom päättävät lopulta rekisteröinnistä, eikä kaikkia autoja voi rekisteröidä tieliikennekäyttöön. Sivulla tällaisista autoista näytetään varoitus."],
      ["Mitä kokonaishinta sisältää?", "Hinta on arvio Suomessa rekisteröitynä. Se sisältää auton hinnan, merirahdin, huolinnan, palvelumaksun, tullin, arvonlisäveron 25,5 %, autoveron, vaatimustenmukaisuus- ja vastaavuustodistuksen, EU-muutostyöt, USA-vientiselvityksen, myyjän käsittelymaksun (Doc Fee) sekä katsastuksen ja rekisteröinnin. Jokainen erä näkyy hintaerittelyssä omalla rivillään. Viranomais- ja korjaamokulut ovat arvioita ja veloitetaan toteutuneen mukaan."],
      ["Miten 0 % USA-tulli toimii?", "USA:ssa valmistetun auton tulli on hinnassa 0 %, kun autolle saadaan valmistajan EU 2026/1455 -alkuperätodistus ja auto kuljetetaan suoraan USA:sta Suomeen. Ilman todistusta tulli on 10 tai 22 % ja sen lisäksi maksetaan ALV. Muissa maissa valmistetuille autoille käytetään normaalia tullia. Todistus kannattaa tarkistaa ennen ostoa."],
      ["Miten kaupan vastuunjako toimii?", "Velo tarkistaa auton historian, kunnon ja kulut etukäteen. Kauppasopimus tehdään suoraan USA-myyjän ja ostajan välillä, ja Velo toimii asiantuntijana ja välittäjänä. Vakuutettu merikonttikuljetus, tullaus ja rekisteröintikatsastus Suomeen hoidetaan avaimet käteen -periaatteella."]
    ];
    var run = function () {
      try {
        if (document.getElementById("velo-faq-ld")) return;
        var s = document.createElement("script"); s.type = "application/ld+json"; s.id = "velo-faq-ld";
        s.text = JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: Q.map(function (x) { return { "@type": "Question", name: x[0], acceptedAnswer: { "@type": "Answer", text: x[1] } }; }) });
        (document.head || document.documentElement).appendChild(s);
      } catch (e) {}
      /* Näkyvä UKK-haitari (16.12.2026): samat kysymykset ja vastaukset (Q) kuin skeemassa, joten teksti on näkyvissä sivulla (Googlen ehto). Lisätään sivun latauduttua listan / laskurin JÄLKEEN (sisarelementtinä, ei uudelleenpiirretä), vain tekstisolmuja (textContent). */
      try {
        if (document.getElementById("velo-faq")) return;
        var r = document.querySelector(".xl:not(.xl-hb)") || document.querySelector(".xac"); if (!r || !r.parentNode) return;
        /* Ei asettelun hyppyä: haitari lisätään vasta, kun lista / laskuri on piirtynyt ja sen korkeus on pysynyt samana kahdella tarkistuksella (muuten lohko siirtyisi alaspäin listan piirtyessä); enintään 40 x 250 ms, sitten joka tapauksessa. */
        var last = -1, still = 0, tries = 0, tick = function () {
          try {
            var hh = Math.round(r.getBoundingClientRect().height || 0); still = hh > 300 && hh === last ? still + 1 : 0; last = hh;
            if (still < 2 && ++tries < 40) return setTimeout(tick, 250);
            put();
          } catch (e) {}
        };
        var put = function () {
        if (document.getElementById("velo-faq")) return;
        var w = document.createElement("section"); w.id = "velo-faq"; w.className = "velo-faq"; w.setAttribute("aria-labelledby", "velo-faq-h");
        var h = document.createElement("h2"); h.id = "velo-faq-h"; h.textContent = "Usein kysytyt kysymykset"; w.appendChild(h);
        Q.forEach(function (x) { var d = document.createElement("details"), m = document.createElement("summary"), p = document.createElement("p"); m.textContent = x[0]; p.textContent = x[1]; d.appendChild(m); d.appendChild(p); w.appendChild(d); });
        var a = document.createElement("p"), l = document.createElement("a"); a.className = "velo-faq-more"; l.href = "/ukk/"; l.textContent = "Kaikki kysymykset ja vastaukset \u2192"; a.appendChild(l); w.appendChild(a);
        r.parentNode.insertBefore(w, r.nextSibling);
        };
        tick();
      } catch (e) {}
    };
    if (document.readyState === "complete") run(); else window.addEventListener("load", run);
  } catch (e) {}
})();
/*FAQ-END*/
