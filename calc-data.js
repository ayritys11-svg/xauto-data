/* X-auto autoverolaskuri: muotoiluapufunktiot ja aineiston haku.
   Ei laskentakaavoja. calc.js lataa tämän ennen laskuria (selain), ja scripts/engine.mjs ajaa tämän Nodessa.
   Julkaisee yhden globaalin: XAUTO_DATA. */
(function(G){
var XD={};
/* Laskurin aineistotiedostot (data/-kansiossa). Avain = nimi, jolla calc.js ja engine.mjs viittaavat. */
XD.FILES={same:"same.json",epa:"epa_co2.json",an:"analog.json",pt:"p_table.json",cm:"co2_model.json",c2:"co2_table.json",core:"autovero_core.json"};
XD.fmt=function(n){return new Intl.NumberFormat('fi-FI',{maximumFractionDigits:0}).format(Math.round(n))};
XD.fmtp=function(n){return new Intl.NumberFormat('fi-FI',{minimumFractionDigits:1,maximumFractionDigits:1}).format(n)};
XD.esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
/* Hakee kaikki aineistot. on.<avain>(json) kutsutaan kun tiedosto saapuu (lisäaineistolle null, jos haku epäonnistuu).
   Pakollinen core: on.core(json) tai virheessä on.fail(). */
XD.load=function(base,on){
  ["same","epa","an","pt","cm","c2"].forEach(function(k){
    fetch(base+XD.FILES[k]).then(function(r){return r.ok?r.json():null}).then(function(j){on[k](j);}).catch(function(){});
  });
  fetch(base+XD.FILES.core).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(on.core).catch(on.fail);
};
G.XAUTO_DATA=XD;
})(typeof globalThis!=="undefined"?globalThis:window);
