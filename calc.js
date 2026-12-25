/* X-auto autoverolaskuri: lataa apufunktiot (calc-data.js, calc-co2.js, calc-vero.js) ja laskurin HTML:n ja käynnistää sen.
   Yöajo (scripts/engine.mjs) käyttää samaa laskentamoottoria rajapinnan XAUTO_ENGINE() kautta, ei tekstikorvauksilla. */
(function(){
var G=typeof globalThis!=="undefined"?globalThis:window;
function XVQ(u){var v=G.XAUTO_V;return v?u+(u.indexOf("?")<0?"?":"&")+"v="+encodeURIComponent(v):u;}G.XVQ=XVQ;
/* Rajapinta Nodelle: palauttaa laskentamoottorin funktiot ilman lomaketta ja verkkohakuja. */
G.XAUTO_ENGINE=function(){return XAUTO_MAIN(true);};
if(G.XAUTO_HEADLESS)return;
var root=document.querySelector(".xac");if(!root)return;
var base=root.dataset.base||"";
/* Välimuistin ohitus (15.12.2026): WordPress-lataaja antaa data-v:n (vaihtuu 10 min välein), joka lisätään laskurin omiin koodi- ja asetustiedostoihin (@main-haaran selainvälimuisti on muuten 7 vrk). Isot data/-tiedostot eivät saa sitä. */
G.XAUTO_V=root.dataset.v||"";
function fail(){root.innerHTML='<p style="padding:16px">Laskurin lataus epäonnistui. Lataa sivu uudelleen.</p>';}
function start(){fetch(XVQ(base+"calc.html")).then(function(r){if(!r.ok)throw new Error(r.status);return r.text()}).then(function(h){root.innerHTML=h;XAUTO_MAIN();}).catch(fail);}
/* Apumoduulit ladataan ennen laskuria, ellei sivu ole jo ladannut niitä. */
var need=[["XAUTO_DATA","calc-data.js"],["XAUTO_CO2","calc-co2.js"],["XAUTO_VERO","calc-vero.js"]].filter(function(x){return!G[x[0]]});
function next(){var x=need.shift();if(!x)return start();var sd=document.createElement("script");sd.src=XVQ(base+x[1]);sd.onload=next;sd.onerror=fail;document.head.appendChild(sd);}
next();
function XAUTO_MAIN(headless){var XEL=(document.querySelector(".xac")||{dataset:{}}).dataset,XAB=XEL.data||((XEL.base||"")+"data/"),XBASE=XEL.base||"";
/* jsDelivrin 50 Mt:n pakettiraja (23.12.2026): @main sisältää koko data/-kansion, joten isot data/-tiedostot haetaan suoraan GitHubin raw-osoitteesta. */
XAB=XAB.replace("https://cdn.jsdelivr.net/gh/ayritys11-svg/xauto-data@main/","https://raw.githubusercontent.com/ayritys11-svg/xauto-data/main/");
/* Julkaisuhaara (15.12.2026): koodi ja config tulevat data-base-haarasta (julkaisu), isot data/-tiedostot valinnaisesta data-data-osoitteesta (main, yöajot päivittävät sen). Ilman data-data:ta kuten ennen. */
var D=null,$=function(i){return document.getElementById(i)};
var XD=G.XAUTO_DATA;
/* CO2-haut (calc-co2.js): puhtaat funktiot, aineisto annetaan CO2.set()-kutsulla, teho parametrina. */
var CO2=G.XAUTO_CO2(),lookupCo2=CO2.lookupCo2,epaLookup=CO2.epaLookup,empP=CO2.empP,estCo2=CO2.estCo2,massCo2=CO2.massCo2,massHint=CO2.massHint;
/* Verotusarvolaskenta (calc-vero.js): aineisto annetaan VERO.set({an,same})-kutsulla. */
var VERO=G.XAUTO_VERO(),makeAutovero=VERO.makeAutovero,anResolve=VERO.anResolve,anP=VERO.anP,sameCar=VERO.sameCar,optionsOk=VERO.optionsOk;
/* Moottoritila (scripts/engine.mjs): aineisto annetaan set()-kutsulla, lomaketta ei kytketä. */
if(headless)return{set:function(o){D=o.core;M=makeAutovero(D);VERO.set({an:o.an,same:o.same});CO2.set({epa:o.epa,pt:o.pt,c2:o.c2,cm:o.cm});},
 M:function(){return M},epaLookup:epaLookup,anP:anP,lookupCo2:lookupCo2,sameCar:sameCar,empP:empP,anResolve:anResolve,massCo2:massCo2,massHint:massHint,optionsOk:optionsOk,setMass:function(o){CO2.set({km:o.km||null,cs:o.cs||null});}};
function fmt(n){return XD.fmt(n)}
function fmtp(n){return XD.fmtp(n)}
function esc(s){return XD.esc(s)}
var M=null,makes=[],byMake={};
function init(d){
  D=d;M=makeAutovero(D);
  var s={};Object.keys(D.g).forEach(function(k){var p=k.split("|");if(!byMake[p[0]]){byMake[p[0]]={};makes.push(p[0]);}byMake[p[0]][p[1]]=1;});
  makes.sort();
  $("makes").innerHTML=makes.map(function(m){return'<option value="'+esc(m)+'">'}).join("");
  $("load").textContent="Verohallinnon aineisto ladattu.";
}
var forced=null,TL={B:"bensiini",D:"diesel",HB:"bensiinihybridi (mild/täys, ei ladattava)",HD:"dieselhybridi (mild/täys, ei ladattava)",PB:"lataushybridi (bensiini)",PD:"lataushybridi (diesel)",E:"täyssähkö",G:"kaasu/muu"};
function US(){return $("units").value==="us";}
function KW(){var v=+$("kw").value||0;return Math.round(US()?v*0.7457:v);}
function KM(){var v=+$("km").value||0;return Math.round(US()?v*1.609344:v);}
function MASS(){var v=+$("mass").value||0;return Math.round(US()?v*0.45359:v);}
function CC(){var v=+$("cc").value||0;return v>0&&v<20?Math.round(v*1000):v;}
function applyUnits(){var u=US();$("kwl").textContent=u?"Teho (hp)":"Teho (kW)";$("kml").textContent=u?"Ajomailit (mi)":"Ajokilometrit";$("massl").textContent=u?"Omamassa (lb, valinnainen)":"Omamassa (kg, valinnainen)";var gl=$("gmassl");if(gl)gl.textContent=u?"Kokonaismassa (lb, GVWR)":"Kokonaismassa (kg)";}
function updModels(){
  var m=$("make").value.trim().toUpperCase().replace(/\s+/g," "),o=byMake[m]?Object.keys(byMake[m]).sort():[];
  $("models").innerHTML=o.map(function(x){return'<option value="'+esc(x)+'">'}).join("");
}
var lastText="";
function buildReport(r,inp){
  var R={};var p=r.p,V=r.V;
  R.win=!!r.win;R.w3=!!r.w3;R.vero=!!r.vero;R.ownV=r.ownV||null;R.tri=r.tri||null;R.an=r.an||null;R.tax=r.tax;R.p=p;R.pLo=r.pLo!=null?r.pLo:p;R.pHi=r.pHi!=null?r.pHi:p;R.V=V;R.pSource=r.pSource;R.vLevel=r.level;R.n=r.n||null;R.dataEnd=r.dataEnd||"";
  R.warnings=(r.warnings||[]).slice();
  var reasons=[],tips=[],cap=3;/* 0 matala,1 kohtalainen,2 hyvä,3 korkea */
  /* verotusarvon vaihteluvälit */
  if(r.s&&!r.given&&p){var z80=1.28,z95=1.96,z50=0.674;
    R.V50=[V*Math.exp(-z50*r.s),V*Math.exp(z50*r.s)];R.V80=[V*Math.exp(-z80*r.s),V*Math.exp(z80*r.s)];R.V95=[V*Math.exp(-z95*r.s),V*Math.exp(z95*r.s)];
    R.t50=[R.V50[0]*p/100,R.V50[1]*p/100];
    R.t80=[r.taxLow,r.taxHigh];
    R.t95=[R.V95[0]*R.pLo/100,R.V95[1]*R.pHi/100];
    R.tBestWorst=[Math.min(R.t95[0],R.t80[0]),Math.max(R.t95[1],R.t80[1])];}
  else if(r.given&&p){R.tBestWorst=[V*R.pLo/100,V*R.pHi/100];}
  /* luottamus */
  var pTxt;
  if(r.tax===0){reasons.push("Veroprosentti on 0 %, joten vero on varma 0 €.");}
  else{
    if(inp.co2src&&inp.co2src.est){cap=Math.min(cap,1);reasons.push("CO2 on arvio moottorin tiedoista ("+inp.co2src.lo+ " – " +inp.co2src.hi+" g/km), ei auton oma arvo.");tips.push("Syötä auton todellinen CO2-arvo (rekisteriote, COC-todistus tai tyyppihyväksyntä). Se poistaa veroprosentin epävarmuuden.");}
    else if(inp.emp){var t=inp.emp.tier;cap=Math.min(cap,t==="korkea"?3:t==="keskitaso"?2:1);reasons.push("Veroprosentti perustuu "+inp.emp.n+" saman mallin aiempaan päätökseen (luottamus: "+t+"), prosenttien vaihteluväli "+fmtp(inp.emp.lo)+ " – " +fmtp(inp.emp.hi)+" %.");if(t!=="korkea")tips.push("Tarkka CO2-arvo asiakirjoista varmistaisi veroprosentin.");}
    else if(inp.co2src&&inp.co2src.epa){cap=Math.min(cap,1);reasons.push("CO2 USA:n EPA-datasta (CARB-oletus). Veroprosentti osuu testin perusteella tyypillisesti ±2,5 prosenttiyksikön päähän.");tips.push("Varmista katsastajan CARB-laskelman CO2 ennen sitovaa tarjousta.");}
    else if(inp.co2src){var c=inp.co2src;reasons.push("CO2 haettu Traficomin rekisteristä ("+c.n+" autoa, vaihteluväli "+c.lo+ " – " +c.hi+" g/km).");if(c.hi-c.lo>Math.max(10,c.v*0.08)){cap=Math.min(cap,2);tips.push("Saman mallin CO2 vaihtelee versioiden välillä. Tarkista auton oma arvo.");}if(c.dominant)cap=Math.min(cap,2);if(c.t&&(c.t.charAt(0)==="P"||c.t.charAt(0)==="H")){cap=Math.min(cap,2);tips.push("Hybridillä NEDC/WLTP-peruste vaikuttaa prosenttiin. Varmista peruste asiakirjoista.");}}
    else if(inp.mpgCo2){cap=Math.min(cap,1);reasons.push("CO2 laskettu EPA-kulutuksesta (CARB-auton oletus). Menetelmä on päätelty kolmesta USA-autosta, ei Veron julkaisema.");tips.push("Varmista katsastusasemalta CARB-laskelman CO2-arvo ennen sitovaa tarjousta.");}
    else if(inp.massCo2){reasons.push("CO2 laskettu kokonaismassasta (autoverolaki 5 a §), koska päästöarvoa ei ole asiakirjoissa. Testiautossa (Peugeot 2008, 2016) Veron päätös vastasi täsmälleen tätä laskentaa.");}
    else if(inp.reg&&inp.reg<"2008-01-01"){reasons.push("Auto on rekisteröity ennen vuotta 2008, joten CO2:ta ei tarvita. Vero perustuu mallin vertailuveroon.");}
    else{reasons.push("CO2 annettu käsin, veroprosentti luetaan suoraan Verohallinnon taulukosta.");}
    if(r.pSource&&/vertailuvero|karkea|tyypillistä/.test(r.pSource)){cap=Math.min(cap,1);reasons.push("Ennen 2008 rekisteröidyn auton vero perustuu vertailuveroluetteloon. Tämä on epätarkempaa kuin uudemmilla autoilla.");}
    if(r.given){cap=Math.min(cap,1);reasons.push("Verotusarvona on käytetty annettua hintaa. Verohallinto käyttää päätöksessä oman mallinsa arvoa, joka voi poiketa hinnasta.");tips.push("Syötä merkki, malli, teho ja kilometrit, niin verotusarvo arvioidaan Veron päätösdatasta.");}
    else if(r.vero){reasons.push("Verotusarvo on Verohallinnon oma hintatieto (sama malli, jolla Vero tekee päätöksen). Epävarmuutta jää vain siitä, että hinta muuttuu ennen verotuspäivää, ja siitä, vastaavatko syötetyt tiedot (km, ensirekisteröinti, malli) päätöksen tietoja. Välit ovat oletus (±1,5 %), ei mitattu.");}
    else if(r.an){var a=r.an;cap=Math.min(cap,a.b==="kw12+"?2:1);
      reasons.push("Verotusarvo: mallia on verotettu harvoin, joten arvio perustuu "+a.n+" lähimpään päätökseen ("+a.lvl+"). Ne on säädetty tämän auton ikään, kilometreihin ja nykyhetkeen yhteisillä kertoimilla, jotka on laskettu noin 120 000 päätöksestä (hintaluokka: "+a.seg+").");
      reasons.push("Tämän tason menetelmä on testattu takaisin noin 16 000 ennusteella: mediaanivirhe noin "+Math.round(a.med*100)+" %. Välit on kalibroitu samasta testistä.");
      if(a.ext>2){cap=0;reasons.push("Auto on selvästi vertailuautojen ulkopuolella ("+a.kmMin+ " – " +a.kmMax+" tkm, "+a.ageMin+ " – " +a.ageMax+" v). Tällaisissa tapauksissa virhe oli testissä noin kaksinkertainen, ja väli on levennetty.");}
      tips.push("Tarkista kW-arvo tarkasti: sama teho kuin vertailupäätöksissä tarkentaa arviota eniten.");}
    else if(r.w3){cap=Math.min(cap,1);reasons.push("Verotusarvo: vain "+r.n+" saman mallin ja tehoryhmän päätöstä viimeisen 12 kk ajalta. Arvio käyttää niitä, mutta iän ja kilometrien vaikutus on tuettu yhteisillä kertoimilla. Takaisintestissä (noin 2 500 ennustetta) mediaanivirhe oli noin 7 %, kun vanhalla menetelmällä se oli noin 10 %.");}
    else if(r.n!=null){if(r.win&&r.n>=30)reasons.push("Verotusarvo: "+r.n+" saman mallin ja tehoryhmän päätöstä viimeiseltä 12 kuukaudelta (aineisto päättyy "+(r.dataEnd||"?")+").");
      else if(r.win){cap=Math.min(cap,2);reasons.push("Verotusarvo: vain "+r.n+" päätöstä viimeiseltä 12 kuukaudelta, joten arvio on herkempi.");}
      else if(r.level==="vain malli"){cap=Math.min(cap,1);reasons.push("Verotusarvo on arvioitu koko mallin päätöksistä, ilman tehoryhmää ("+r.n+" päätöstä).");tips.push("Tarkista kW-arvo. Tehoryhmän päätökset tarkentaisivat arviota.");}
      else{cap=Math.min(cap,2);reasons.push("Verotusarvo: "+r.n+" päätöstä koko aineistosta (ei tarpeeksi viimeiseltä 12 kuukaudelta), mukana aikatrendi.");}
      reasons.push("Verotusarvon hajonta mallissa: noin ±"+Math.round(r.s*100)+" % (1 keskihajonta).");
      if(r.age>r.a98){cap=Math.min(cap,1);reasons.push("Auto on vanhempi kuin 98 % vastaavista päätöksistä ("+r.a98.toFixed(1)+" v). Arvio ulottuu aineiston reunalle.");}
      if(r.kmK>r.k98){cap=Math.min(cap,1);reasons.push("Kilometrit ovat suuremmat kuin 98 %:ssa vastaavista päätöksistä ("+Math.round(r.k98)+" tkm).");}
      if(r.kmK<2&&r.age>2){cap=Math.min(cap,2);reasons.push("Ajokilometrit ovat tavallista pienemmät. Vero käsittelee tällaisen auton usein keskimääräistä arvokkaampana.");}
      if(!inp.price)tips.push("Anna ilmoitushinta, niin laskuri vertaa sitä mallin arvioon ja varoittaa isosta erosta.");}
    if(inp.ev||(inp.co2===0&&!inp.pOv)){reasons.push("Sähköauton verotusarvo riippuu myös akun koosta, jota Verohallinnon aineistossa ei ole. Saman mallin ja tehon autoilla voi olla eri akku, jolloin yksittäinen auto voi poiketa välistä.");tips.push("Anna akun koko tai tarkka versio. Se tarkentaa sähköauton verotusarvoa.");}
    var w=R.tBestWorst&&r.tax>0?(R.tBestWorst[1]-R.tBestWorst[0])/2/r.tax:0;R.halfWidth=w;
    var lvl=w<=0.10?3:w<=0.20?2:w<=0.35?1:0;lvl=Math.min(lvl,cap);R.level=lvl;}
  if(r.tax===0)R.level=3;
  R.levelName=["Matala","Kohtalainen","Hyvä","Korkea"][R.level];
  R.reasons=reasons;R.tips=tips;
  /* herkkyydet */
  R.sens={};
  try{if(!r.given&&r.tax>0&&inp.make&&inp.model){var e2=M.estimate(Object.assign({},inp,{km:inp.km+10000,price:0}));if(!e2.error)R.sens.km10k=e2.tax-r.tax;}
    if(r.tax>0&&!inp.pOv&&inp.co2>0){var e3=M.estimate(Object.assign({},inp,{co2:inp.co2+10,price:r.given?inp.price:0}));if(!e3.error)R.sens.co2p10=e3.tax-r.tax;}}catch(x){}
  /* ilmoitushinta */
  if(inp.price>0&&V&&!r.given){R.listPrice=inp.price;R.vsPrice=V/inp.price-1;}
  return R;
}
function reportHtml(R){
  var bar='<span class="lvl l'+R.level+'">'+R.levelName+' luottamus</span>';
  var h='<details class="rep" open><summary>Tarkkuusraportti '+bar+'</summary>';
  if(R.tax===0)h+='<p>'+esc(R.reasons[0])+'</p>';
  else{
    if(R.tBestWorst){h+='<table><tr><td>Odotettu vero<small>'+(R.V80?'Mallin paras arvio':'Laskettu annetusta hinnasta')+'</small></td><td>'+fmt(R.tax)+' €</td></tr>';
      if(R.t50)h+='<tr><td>Todennäköinen väli (50 %)<small>Puolet vastaavista päätöksistä osuu tälle välille</small></td><td>'+fmt(R.t50[0])+ ' – ' +fmt(R.t50[1])+' €</td></tr>';
      if(R.t80)h+='<tr><td>Luotettava väli (80 %)<small>Verotusarvo '+fmt(R.V80[0])+ ' – ' +fmt(R.V80[1])+' €'+(R.pHi>R.pLo+0.05?', veroprosentti huomioiden CO2:n epävarmuus':'')+'</small></td><td>'+fmt(R.t80[0])+ ' – ' +fmt(R.t80[1])+' €</td></tr>';
      var pt=R.pHi>R.pLo+0.05?'veroprosentti '+fmtp(R.pLo)+ ' – ' +fmtp(R.pHi)+' %':'veroprosentti '+fmtp(R.p)+' %';
      if(R.V95)h+='<tr><td>Paras ja pahin tapaus<small>Verotusarvo '+fmt(R.V95[0])+ ' – ' +fmt(R.V95[1])+' € (95 %), '+pt+'</small></td><td>'+fmt(R.tBestWorst[0])+ ' – ' +fmt(R.tBestWorst[1])+' €</td></tr>';
      else if(R.pHi>R.pLo+0.05)h+='<tr><td>Paras ja pahin tapaus<small>Verotusarvo annettu hinta, '+pt+'</small></td><td>'+fmt(R.tBestWorst[0])+ ' – ' +fmt(R.tBestWorst[1])+' €</td></tr>';
      else h+='<tr><td>Vaihteluväli<small>Ei laskettavissa: verotusarvoksi on oletettu annettu hinta. Verohallinnon oma arvo voi olla eri, tyypillisesti muutamia prosentteja.</small></td><td>–</td></tr>';
      h+='</table>';}
    h+='<h3>Mihin arvio perustuu</h3><ul>'+R.reasons.map(function(x){return'<li>'+esc(x)+'</li>'}).join('')+'</ul>';
    if(R.an&&R.an.rows){h+='<h3>Vertailupäätökset (uusimmat)</h3><div style="overflow-x:auto"><table><tr><td><small>Teho · ensirek. · päätös · km</small></td><td><small>Verotusarvo · vero-%</small></td></tr>'+R.an.rows.slice().reverse().map(function(x){return'<tr><td>'+x[0]+' kW · '+x[1]+' · '+x[2]+' · '+fmt(x[3]*1000)+' km</td><td>'+fmt(x[4])+' € · '+fmtp(x[5])+' %</td></tr>'}).join('')+'</table></div>';}
    if(R.pSource)h+='<p class="m">Veroprosentin lähde: '+esc(R.pSource)+' → '+fmtp(R.p)+' %.</p>';
    var sn=[];if(R.sens.km10k!=null)sn.push('+10 000 km ajokilometreissä muuttaisi veroa noin '+(R.sens.km10k>=0?'+':'−')+fmt(Math.abs(R.sens.km10k))+' €');
    if(R.sens.co2p10!=null)sn.push('+10 g/km CO2:ssa muuttaisi veroa noin '+(R.sens.co2p10>=0?'+':'−')+fmt(Math.abs(R.sens.co2p10))+' €');
    if(sn.length)h+='<h3>Herkkyys</h3><ul>'+sn.map(function(x){return'<li>'+esc(x)+'</li>'}).join('')+'</ul>';
    if(R.vsPrice!=null)h+='<p class="m">Verotusarvon arvio on '+(R.vsPrice>=0?'+':'−')+Math.round(Math.abs(R.vsPrice)*100)+' % ilmoitushinnasta ('+fmt(R.listPrice)+' €). Verohallinto vähentää ilmoitushinnoista tyypillisesti 3 – 15 %.</p>';
    if(R.tips.length)h+='<h3>Mikä tarkentaisi arviota</h3><ul>'+R.tips.map(function(x){return'<li>'+esc(x)+'</li>'}).join('')+'</ul>';
    h+='<h3>Menetelmän tarkkuus</h3><p class="m">'+(R.w3?'Vähän päätöksiä: ryhmän omat päätökset, ikä- ja kilometrivaikutus tuettu yhteisillä kertoimilla. Takaisintestissä mediaanivirhe noin 7 % ja 80 % alle noin 17 %; väli on kalibroitu tämän mukaan.':R.vero?'Verotusarvo on Verohallinnon hintatietopalvelusta, joten verotusarvon arviointivirhettä ei ole.':R.an?'Harvinaisen mallin arvio: lähimmät päätökset säädettynä yhteisillä kertoimilla. Kertoimet ja välit on kalibroitu takaisintestissä, jossa jokainen päätös ennustettiin vain sitä edeltävillä päätöksillä (11/2025 – 10/2026).':R.win?'Tämä arvio käyttää viimeisen 12 kuukauden päätöksiä, joissa uusimmat painavat eniten (puoliintumisaika 3 kk). Menetelmä on testattu neljällä erillisellä jaksolla (8/2025 – 10/2026, noin 12 700 päätöstä, malli sovitettu vain testijaksoa edeltäviin päätöksiin): verotusarvon mediaanivirhe oli 3,9 – 4,0 %, ja 80 %:n välille osui 79 – 83 % ja 95 %:n välille 92 – 95 % todellisista päätöksistä.':(R.V80?'Tämä arvio käyttää koko aineiston mallia, koska viimeiseltä 12 kuukaudelta ei ollut tarpeeksi päätöksiä. Tämän tason välien osumatarkkuutta ei ole erikseen mitattu, ja välit on tarkoituksella tehty leveämmiksi.':'Verotusarvo on annettu, joten tarkkuus riippuu siitä, vastaako hinta Verohallinnon omaa arvoa.'))+' Verohallinnon lopullinen päätös perustuu aina sen omaan verotusarvoon.</p>';}
  h+='<details class="json"><summary>Koneluettava raportti (JSON)</summary><pre id="repjson"></pre></details></details>';
  return h;
}
/* UKK-linkki (16.12.2026): sama teksti kuin listings.js:n UKK_HTML (engine-test vertaa) */
var UKK_HTML='<p class="ukk-link">Jäikö jokin mietityttämään kaupasta, tullista tai rekisteröinnistä? <a href="/ukk/">Lue Usein kysytyt kysymykset (UKK) \u2192</a></p>';
function show(r,inp){
  var o=$("out");
  if(r.error){o.innerHTML='<h2>Tulos</h2><div class="note b">'+esc(r.error)+'</div>'+(r.p!==null&&r.p!==undefined?'<p>Veroprosentti: <strong>'+fmtp(r.p)+' %</strong> ('+esc(r.pSource)+')</p>':'');lastText="";return;}
  var rows='<tr><td>Veroprosentti<small>'+esc(r.pSource)+'</small></td><td>'+fmtp(r.p)+' %</td></tr>';
  if(r.given)rows+='<tr><td>Yleinen myyntihinta<small>Annettu hinta</small></td><td>'+fmt(r.V)+' €</td></tr>';
  else if(r.V!=null)rows+='<tr><td>Verotusarvo (arvio)<small>Vastaavien päätösten perusteella, '+r.n+' päätöstä ('+esc(r.level)+')</small></td><td>'+fmt(r.V)+' €<small>'+fmt(r.VLow)+ ' – ' +fmt(r.VHigh)+' €</small></td></tr>';
  if(inp&&inp.co2src&&inp.co2src.est){var e=inp.co2src;rows='<tr><td>CO2-arvo (arvio moottorin tiedoista, EI rekisteriarvo)<small>Vaihteluväli '+e.lo+ ' – ' +e.hi+' g/km, '+(e.wltp?'WLTP':'NEDC')+'-oletus'+(e.withMass?', omamassa mukana':'')+'. Vahvistettava ennen tarjousta.</small></td><td>'+e.v+' g/km</td></tr>'+rows;
    (r.warnings=r.warnings||[]).push("CO2-arvo on arvio rekisterin vastaavista autoista, ei auton oma arvo. Vero voi poiketa tuntuvasti. Todellinen arvo määräytyy yksittäishyväksynnässä.");}
  else if(inp&&inp.co2src&&inp.co2src.epa){var c=inp.co2src;rows='<tr><td>CO2-arvo (USA:n EPA, CARB-oletus)<small>'+esc(c.name)+', '+c.n+' EPA-versio'+(c.n>1?'ta':'')+(c.hi>c.lo?', vaihteluväli '+c.lo+ ' – ' +c.hi+' g/km':'')+'. EPA:n yhdistetty CO2 (g/mailia ÷ 1,609), '+(c.wltp?'WLTP':'NEDC')+'-taulukolla.</small></td><td>'+c.v+' g/km</td></tr>'+rows;
    (r.warnings=r.warnings||[]).push("CO2 on USA:n EPA:n arvo (fueleconomy.gov). Oletus: katsastaja tekee CARB-laskelman, joka vastaa EPA:n arvoa. Testissä 364 USA-mallin Veron päätöksellä (Challenger, Charger, Camaro, Corvette ym.) EPA-arvo antoi veroprosentin tyypillisesti noin 2,5 prosenttiyksikön tarkkuudella ja keskimäärin noin 1 prosenttiyksikön liian suureksi (varovainen suunta). Jos CARB-laskelmaa ei tehdä, Vero laskee CO2:n kokonaismassasta.");}
  else if(inp&&inp.co2src){var c=inp.co2src;rows='<tr><td>CO2-arvo (haettu Traficomin rekisteristä)<small>'+esc(c.name)+', '+(TL[c.t]||'')+', '+(c.cc?c.cc+' cm³, ':'')+c.kw+' kW, '+c.n+' rekisteröityä autoa, vaihteluväli '+c.lo+ ' – ' +c.hi+' g/km, '+(c.wltp?'WLTP':'NEDC')+'</small></td><td>'+c.v+' g/km</td></tr>'+rows;
    if(c.t.charAt(0)==="P"||c.t.charAt(0)==="H"){var ar=M.rate(inp.reg,inp.co2,!inp.wltp,inp.ev);
      if(ar&&ar.p!=null&&r.p!=null&&Math.abs(ar.p-r.p)>0.05){var base=r.given?r.V:r.V,at=base*ar.p/100;
        (r.warnings=r.warnings||[]).push("Hybridin CO2-peruste (NEDC/WLTP) vaikuttaa veroprosenttiin. Rekisterin mukaan peruste on "+(c.wltp?"WLTP":"NEDC")+" ("+fmtp(r.p)+" %). Jos auton asiakirjoissa peruste onkin "+(c.wltp?"NEDC":"WLTP")+", prosentti on "+fmtp(ar.p)+" % ja vero noin "+fmt(at)+" €. Tarkista peruste rekisteriotteesta tai ilmoituksesta.");}}
    if(c.dominant)(r.warnings=r.warnings||[]).push("Rekisterissä on samalle mallille ja teholle myös muita versioita ("+c.dominant+" autoa), joilla CO2 on eri. Valittu yleisin versio. Tarkista CO2 auton asiakirjoista.");
    if(c.swap)(r.warnings=r.warnings||[]).push("CO2-arvo löytyi vain toisella mittaustavalla (WLTP/NEDC) kuin rekisteröintipäivä edellyttäisi. Tarkista arvo.");
    if(c.hi-c.lo>Math.max(10,c.v*0.08))(r.warnings=r.warnings||[]).push("Saman mallin CO2-arvot vaihtelevat ("+c.lo+ " – " +c.hi+" g/km), esim. renkaiden tai varustelun takia. Tarkista oikea arvo rekisteriotteesta tai tyyppihyväksynnästä.");}
  if(r.kmAdj){var K=r.kmAdj;rows+='<tr><td>Kilometrikorjaus<small>Mittarilukema '+fmt(K.km)+' km, saman ikäisen auton tyypillinen ajo noin '+fmt(K.typ)+' km (18 000 km/v × ikä). Verohallinnon päätösten ikä- ja km-malli on mukana verotusarvossa; vaikutus tyypilliseen ajoon verrattuna näytetään tässä.'+(K.cut?' Korjausta leikattu ääripäissä ('+esc(K.why)+'): verotusarvo '+(K.factor<1?'laski':'nousi')+' '+fmtp(Math.abs(K.factor-1)*100)+' %.':'')+'</small></td><td>'+(K.effPct>=0?'+':'−')+fmtp(Math.abs(K.effPct))+' %</td></tr>';}
  if(r.cmp&&!r.cmp.error&&r.cmp.tax!=null&&!r.given)rows+='<tr><td>Vertailu: vero ilmoitushinnasta<small>'+fmt(inp.price)+' € × '+fmtp(r.cmp.p)+' %, Verohallinnon laskurin tapa. Oikea päätös käyttää Veron mallin arvoa.</small></td><td>'+fmt(r.cmp.tax)+' €</td></tr>';
  var warn=(r.warnings||[]).map(function(w){return'<div class="note w">'+esc(w)+'</div>'}).join("");
  /* Ennen 1.1.2008 käyttöön otetun auton veroprosentin selite (Patrik 16.12. ja 25.12.2026): vain teksti, ei vaikuta laskentaan */
  if(/ikäluokkataulukko/i.test(String(r.pSource||"")))warn+='<div class="note">Miten veroprosentti määräytyy? Ennen 1.1.2008 käyttöön otetun auton autoveroa ei lasketa CO₂-päästöistä, koska päästöihin perustuva vero tuli voimaan vasta 1.1.2008. Veroprosentti arvioidaan Verohallinnon toteutuneiden päätösten perusteella auton käyttöönottovuoden ja moottorin koon mukaan. Yksittäisen auton vero voi olla arviota suurempi tai pienempi.</div>';
  var head=null;
  if(r.tax>0&&!r.given&&r.V!=null){var vm=Math.round(0.674*(r.s||0.06)*1000)/10,v80=Math.round(1.28*(r.s||0.06)*1000)/10,e1m=vm,e180=v80;
    if(r.pHi>r.pLo+0.05){var pr=(r.pHi-r.pLo)/2/r.p;e1m=Math.round(Math.sqrt(vm*vm+Math.pow(pr*67,2))*10)/10;e180=Math.round(Math.sqrt(v80*v80+Math.pow(pr*128,2))*10)/10;}
    var S=r.same,has2=S&&!S.none,t2=has2?r.V*S.p/100:null,av=has2&&!inp.massCo2,t3=av?(r.tax+t2)/2:r.tax,pe=has2?(S.hi-S.lo<0.05?[0,0]:S.e):null;
    var e2m=has2?Math.round(Math.sqrt(vm*vm+pe[0]*pe[0])*10)/10:null,e280=has2?Math.round(Math.sqrt(v80*v80+pe[1]*pe[1])*10)/10:null;
    var e3m=av?Math.round((e1m+e2m)/2*10)/10:e1m,e380=av?Math.round((e180+e280)/2*10)/10:e180;
    function F(x){return String(x).replace(".",",")}
    r.tri={V:r.V,r1:r.tax,p1:r.p,r1e:[e1m,e180],r2:t2,p2:has2?S.p:null,r2n:has2?S.n:0,r2e:has2?[e2m,e280]:null,r3:t3,r3e:[e3m,e380]};
    var pSrc1=inp.pOv!=null?'veroprosentti aiemmista päätöksistä, koska CO2 ei ollut tiedossa':(inp.co2src&&inp.co2src.est?'CO2 arvioitu moottorin tiedoista':inp.co2src&&inp.co2src.epa?'CO2 USA:n EPA-datasta ('+inp.co2src.v+' g/km, CARB-oletus)':inp.co2src?'CO2 Traficomin rekisteristä ('+inp.co2src.v+' g/km)':'CO2 '+inp.co2+' g/km')+', Verohallinnon CO2-taulukko';
    head='<div class="tri"><p class="m3">Verotusarvo kaikilla riveillä on '+(r.vero?'Verohallinnon hintatieto':'laskurin arvio')+' <b>'+fmt(r.V)+' €</b> ('+esc(r.level||'')+', heitto ±'+F(vm)+' %, 80 % alle ±'+F(v80)+' %'+(r.vero?', oletus hinnan muutoksesta ennen verotusta':'')+').'+(r.vero&&r.ownV?' Laskurin oma arvio olisi ollut '+fmt(r.ownV)+' €.':'')+' Rivit eroavat vain veroprosentin lähteeltä.</p>'
     +'<div class="tr"><div><b>1. CO2-taulukon veroprosentti</b><small>'+fmt(r.V)+' € × '+fmtp(r.p)+' % ('+esc(pSrc1)+'). Sama laskutapa kuin Verohallinnon laskurissa.</small><small class="he">Heitto: puolet tapauksista ±'+F(e1m)+' %, 80 % alle ±'+F(e180)+' %</small></div><div class="v">'+fmt(r.tax)+' €</div></div>'
     +(has2?'<div class="tr"><div><b>2. Saman auton päätösten veroprosentti</b><small>'+fmt(r.V)+' € × '+fmtp(S.p)+' %. Mediaani '+S.n+' päätöksestä: sama malli, sama teho ('+inp.kw+' kW), ensirekisteröinti ±'+S.dm+' kk. '+(S.hi-S.lo<0.05?'Kaikissa sama prosentti.':'Prosentit '+fmtp(S.lo)+ ' – ' +fmtp(S.hi)+' %.')+(S.tier==="T3"?' Vain '+S.n+' päätös'+(S.n>1?'tä':'')+', joten luotettavuus on heikompi.':'')+'</small><small class="he">Heitto: puolet tapauksista ±'+F(e2m)+' %, 80 % alle ±'+F(e280)+' %</small></div><div class="v">'+fmt(t2)+' €</div></div>'
       :'<div class="tr"><div><b>2. Saman auton päätösten veroprosentti</b><small>Ei päätöksiä samalla mallilla ja teholla ('+(inp.kw||'?')+' kW), joiden ensirekisteröinti on ±12 kk.</small></div><div class="v">–</div></div>')
     +'<div class="tr big3"><div><b>3. '+(av?'Keskiarvo (1 ja 2)':'Lopullinen arvio (vain rivi 1)')+'</b>'+(inp.massCo2?'<small>Rivi 2 ei koske tätä autoa: muiden autojen prosentit perustuvat niiden omiin CO2-arvoihin, mutta tämän auton CO2 lasketaan kokonaismassasta.</small>':'')+'<small class="he">Heitto: puolet tapauksista ±'+F(e3m)+' %, 80 % alle ±'+F(e380)+' %</small></div><div class="v">'+fmt(t3)+' €</div></div>'
     +'</div>'
     +(has2&&!inp.massCo2&&Math.abs(r.p-S.p)>0.5&&Math.abs(r.p/S.p-1)>0.1?'<div class="note w">Veroprosentit eroavat: CO2-taulukosta '+fmtp(r.p)+' %, saman auton päätöksistä '+fmtp(S.p)+' %. Tämä viittaa yleensä väärään CO2-arvoon, eri moottoriversioon tai hybridin NEDC/WLTP-perusteeseen. Tarkista CO2 auton asiakirjoista.</div>':'')
     +'<p class="m3">Takaisintestissä (noin 12 500 päätöstä 8/2025 – 10/2026, verotusarvo arvioitu vain aiemmista päätöksistä): rivi 1 oikealla CO2:lla heitti 3,9 %, rivi 2 4,6 % ja keskiarvo 4,3 % (mediaani). Saman auton päätösten prosentti osui täsmälleen oikeaan 60 %:ssa tapauksista.</p>';}
  if(!head)head=r.tax===0?'<div class="big">0 €</div><div class="range">Autovero on 0 %.</div>':'<div class="big">'+fmt(r.tax)+' €</div><div class="range">'+(r.given&&!r.co2range?'Laskettu annetusta hinnasta. Verohallinto voi päätöksessään käyttää eri verotusarvoa.':(r.given?'Laskettu annetusta hinnasta, vaihteluväli veroprosentin epävarmuuden mukaan ':'Arvio, vaihteluväli ')+fmt(r.taxLow)+ ' – ' +fmt(r.taxHigh)+' €')+'</div>';
  var RP=buildReport(r,inp||{});window.xautoReport=RP;
  o.innerHTML='<h2>Autovero</h2>'+head+'<table>'+rows+'</table>'+warn+'<div id="xmuutos"></div>'+reportHtml(RP)+UKK_HTML+'<div class="actions"><button class="btn" type="button" id="copy">Kopioi erittely</button></div><p class="status" id="cs" role="status"></p>';
  try{var pj=$("repjson");if(pj)pj.textContent=JSON.stringify(RP,function(k,v){return typeof v==="number"?Math.round(v*1000)/1000:v},1);}catch(x){}
  lastText=(inp&&inp.co2src?"CO2: "+inp.co2src.v+" g/km ("+(inp.co2src.est?"ARVIO "+inp.co2src.lo+ " – " +inp.co2src.hi+", vahvistettava":"Traficom, "+inp.co2src.n+" autoa")+")\n":"")+"Autovero"+(r.given&&!r.co2range?"": " (arvio)")+": "+(r.tax===0?"0 €":fmt(r.tax)+" €"+(r.given&&!r.co2range?"":" (vaihteluväli "+fmt(r.taxLow)+ " – " +fmt(r.taxHigh)+" €)"))+"\nVeroprosentti: "+fmtp(r.p)+" % ("+r.pSource+")"+(r.given?"\nYleinen myyntihinta: "+fmt(r.V)+" €":r.V!=null?"\nVerotusarvo (arvio): "+fmt(r.V)+" €":"");
  if(r.tri)lastText="Verotusarvo (arvio): "+fmt(r.tri.V)+" €\n1. CO2-taulukon prosentti "+fmtp(r.tri.p1)+" %: "+fmt(r.tri.r1)+" € (heitto ±"+r.tri.r1e[0]+" %, 80 %: ±"+r.tri.r1e[1]+" %)\n2. Saman auton päätösten prosentti: "+(r.tri.r2!=null?fmtp(r.tri.p2)+" %: "+fmt(r.tri.r2)+" € ("+r.tri.r2n+" päätöstä, heitto ±"+r.tri.r2e[0]+" %)":"ei päätöksiä")+"\n3. "+(r.tri.r2!=null?"Keskiarvo":"Lopullinen arvio")+": "+fmt(r.tri.r3)+" € (heitto ±"+r.tri.r3e[0]+" %, 80 %: ±"+r.tri.r3e[1]+" %)\n"+lastText;
  extras(r,inp);
  $("copy").addEventListener("click",function(){
    var cs=$("cs");
    function fb(){var ta=document.createElement("textarea");ta.value=lastText;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");cs.textContent="Kopioitu.";}catch(e){cs.textContent="Kopiointi ei onnistunut. Valitse teksti käsin.";}document.body.removeChild(ta);}
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(lastText).then(function(){cs.textContent="Kopioitu."},fb);}else fb();
  });
}
/* Lisämoduulit (13.12.2026): yöajon omat funktiot ladataan selaimeen dynaamisella import()-kutsulla, jottei kaavoja kopioida:
   scripts/verotusarvo.mjs (gvwrFor, etwLookup, carbEstimate, kmKorjaus), scripts/mods.mjs (modCosts: valomuutosten osat, ennen 2001 todistus),
   config/settings.json, data/epa_etw.json (EPA-testipainot) ja config/epa-phev.json. Kaikki valinnaisia: virhe ei estä laskuria. */
var VX=null,MODS=null,SET=null,ETW=null,PHEV=null,KMJ=null,XROOT=XBASE;
function XVQ2(u){var G2=typeof globalThis!=="undefined"?globalThis:window;return G2.XVQ&&!/\/data\//.test(u)?G2.XVQ(u):u}
function absu(u){try{return new URL(u,document.baseURI).href}catch(e){return u}}
function jget(u){return fetch(absu(XVQ2(u))).then(function(r){return r.ok?r.json():null}).catch(function(){return null});}
function imp(u){try{return import(absu(XVQ2(u))).catch(function(){return null});}catch(e){return Promise.resolve(null);}}
var XP=Promise.all([imp(XROOT+"scripts/verotusarvo.mjs").then(function(m){VX=m;}),imp(XROOT+"scripts/mods.mjs").then(function(m){MODS=m;}),
  jget(XROOT+"config/settings.json").then(function(j){SET=j;}),jget(XAB+"epa_etw.json").then(function(j){ETW=j;}),jget(XROOT+"config/epa-phev.json").then(function(j){PHEV=j;})]);
function phevCo2(make,model,year,ptype){if(ptype!=="PB"||!PHEV||!PHEV.rivit)return 0;var mk=String(make).toUpperCase().trim(),tx=String(model).toUpperCase().trim();
  for(var i=0;i<PHEV.rivit.length;i++){var x=PHEV.rivit[i];if(mk!==String(x.merkki).toUpperCase().trim()||!(year>=x.vuosi[0]&&year<=x.vuosi[1])||!(x.co2>0))continue;if(new RegExp(x.malli).test(tx))return x.co2;}return 0;}
/* USA-auton Suomeen tuonnin lisäkulut (EU-muutostyöt): sama erittely kuin autoilmoitussivulla (listings.js): vastaavuustodistus (ennen 2001 omana otsikkonaan),
   valomuutoksen osat, nopeudenrajoitin N2:lle ja CARB-verosäästöhuomautus (vain huomautus, ei vaikuta autoveroon). */
function extras(r,inp){
  var el=$("xmuutos");if(!el||!US()||r.error)return;
  XP.then(function(){
    var el2=$("xmuutos");if(!el2)return;
    if(!MODS||!SET||!SET.muutoskulut){el2.innerHTML="";return;}
    var rg=function(x){return fmt(x[0])+(x[1]!==x[0]?" – "+fmt(x[1]):"")+" €"},year=+String(inp.reg||"").slice(0,4)||0,n2=!!(inp.massCo2&&inp.massCo2.gm>3500),mc;
    try{mc=MODS.modCosts({year:year,make:inp.make,model:inp.model,trim:"",text:"",n2:n2,M:SET.muutoskulut,VL:SET.valomuutokset});}catch(x){el2.innerHTML="";return;}
    var h='<h3>Muutostyöt ja todistukset Suomeen tuotaessa (arvio)</h3><table>';
    /* Tullirivi näkyy aina, myös kun tulli on 0 € (Patrik 15.12.2026) */
    h+='<tr><td>Tulli<small>Tulli 0 % edellyttää valmistajan EU 2026/1455 -alkuperätodistusta ja suoraa kuljetusta USA:sta Suomeen. Ilman todistusta tulli on 10 / 22 % (+ ALV).</small></td><td>0 €<small>jos auto on valmistettu USA:ssa</small></td></tr>';
    var W=mc.cocWhy,cocT=W==="ennen1998"?", auto ennen vuotta 1998":W==="eu"?", eurooppalainen merkki":W==="usa"?", USA-merkki (yksittäishyväksyntä)":W==="N2"?", yli 3 500 kg":"";
    var cocN=W==="ennen1998"?'Vuonna 1997 tai aiemmin käyttöön otetulle autolle ei tarvita todistusta (Traficomin siirtymäsäännöt, pelkkä rekisteröintikatsastus riittää).':W==="eu"?'Eurooppalaisella merkillä on EU-tyyppihyväksyntä, joten todistus on edullisempi (arvio).':W==="usa"?'USA-merkillä ei ole EU-tyyppihyväksyntää: yksittäishyväksynnän vaatimustenmukaisuustodistus (arvio).':'EU:n ulkopuolelta tuotava auto tarvitsee todistuksen ennen rekisteröintiä (arvio).';
    h+='<tr><td>Vaatimustenmukaisuus- ja vastaavuustodistus (katsastusta varten)'+cocT+'<small>'+cocN+'</small></td><td>'+rg(mc.coc)+'</td></tr>';
    h+='<tr><td>'+esc(mc.lightsTitle||"EU-valomuutokset (osat ja työ)")+'<small>'+esc(mc.lightsWhy||"")+(mc.lightClass?' Tekniikka päätellään vuosimallista; Xenon/HID-ajovalot lisäävät hintaa (pesurit ja korkeudensäätö).':'')+'</small></td><td>'+rg(mc.lights)+'</td></tr>';
    if(mc.lightParts)mc.lightParts.forEach(function(x){h+='<tr><td style="padding-left:18px"><small>'+esc(x.t)+(x.w?' – '+esc(x.w):'')+'</small></td><td><small>'+rg(x.r)+'</small></td></tr>';});
    if(mc.lim)h+='<tr><td>Nopeudenrajoitin 89 km/h ja kalibrointitodistus<small>Vain yli 3 500 kg:n kuorma-autolle (N2). Arvio 550–750 €.</small></td><td>'+rg(mc.lim)+'</td></tr>';
    var AE=SET.vienti&&SET.vienti.aes;if(AE&&AE.kaytossa!==false&&AE.usd){var ur=+SET.usdEurFallback||1;h+='<tr><td>USA-vientiselvitys ja omistuskirjan (Title) käsittely, arvio<small>Arvio '+AE.usd[0]+' – '+AE.usd[1]+' $ (keskiarvo '+Math.round((AE.usd[0]+AE.usd[1])/2)+' $, asetusten kurssi) kunnes huolintaliikkeiden tarjous vahvistaa summan.</small></td><td>'+rg([Math.round(AE.usd[0]/ur),Math.round(AE.usd[1]/ur)])+'</td></tr>';}
    h+='</table><p class="m">Osahinnat ovat arvioita, ei korjaamon hinnastoa. Rekisteröintikatsastuksen hintaa ei ole mukana.</p>';
    /* CARB-verosäästö (vain huomautus): vain kun CO2 on laskettu kokonaismassasta */
    try{var pt=$("ptype").value;
      if(VX&&inp.massCo2&&!inp.ev&&r.p>0&&r.VLow>0&&["B","HB","PB"].indexOf(pt)>=0){
        var ep=epaLookup(inp.make,inp.model,inp.reg,CC(),inp.kw),ev=0;
        if(ep&&ep.v)ev=ep.v;else if(ep&&ep.choose)ev=Math.max.apply(null,ep.choose.map(function(o){return o.v;}));
        if(!(ev>0))ev=phevCo2(inp.make,inp.model,year,pt);
        var cb=ev>0?VX.carbEstimate({M:M,reg:inp.reg,year:year,ptype:pt,epaCo2:ev,TC:{method:"massa",p:r.p},VLo:r.VLow,cfg:SET.carb}):null;
        if(cb&&cb.save>0)h+='<div class="note i">CARB-päästötodistuksella (tarkista konepellin tarra): laskennallinen CO₂ n. '+fmt(cb.co2)+' g/km (vero '+fmtp(cb.p)+' %) – arvioitu verosäästö n. '+fmt(cb.save)+' €. Tämä on vain huomautus: laskuri käyttää veroarviossa kokonaismassaan perustuvaa prosenttia ('+fmtp(cb.pMass)+' %).</div>';}}catch(x){}
    el2.innerHTML=h;
  });
}
function calc(e){
  if(e)e.preventDefault();
  if(!M){$("out").innerHTML='<div class="note b">Aineisto ei ole vielä latautunut.</div>';return;}
  var reg=$("reg").value,co2=$("co2").value,km=$("km").value;
  var todayS=new Date().toISOString().slice(0,10);
  if(reg&&reg>todayS){$("out").innerHTML='<h2>Tulos</h2><div class="note w">Ensirekisteröintipäivä on tulevaisuudessa. Tarkista päivämäärä.</div>';return;}
  if(+$("km").value<0||+$("price").value<0){$("out").innerHTML='<h2>Tulos</h2><div class="note w">Kilometrit ja hinta eivät voi olla negatiivisia.</div>';return;}
  var old=reg&&reg<"2008-01-01",hasP=+$("price").value>0;
  var needCo2=co2===""&&!old;
  if(!reg||(needCo2&&(!$("make").value.trim()||!$("model").value.trim()))||(!hasP&&(!$("make").value.trim()||!$("model").value.trim()||km===""))){$("out").innerHTML='<h2>Tulos</h2><div class="note w">Täytä ensirekisteröintipäivä. Jos CO2-arvoa ei ole, täytä myös merkki ja malli (sekä teho ja voimansiirto), niin arvo haetaan Traficomin rekisteristä. Lisäksi tarvitaan joko myyntihinta tai merkki, malli ja ajokilometrit.</div>';return;}
  var co2src=null,basisW=$("basis").value==="wltp",massCo2=null,mpgCo2=null;
  var mpg=+$("mpg").value||0;
  /* Patrik 9.12.2026 (Verohallinnon ohje): USA:n EPA-arvoa tai EPA-kulutusta (mpg) EI käytetä veroprosenttiin, jos virallinen EU-CO2 puuttuu.
     Silloin CO2 lasketaan aina kokonaismassasta ja käyttövoimasta (calc-co2.js massCo2, taulukko 1 ensirekisteröintipäivän mukaan). */
  var epaNo=mpg>0&&co2===""&&!$("noco2").checked&&!$("ev").checked;
  var gm0=+$("gmass").value||0;if(US()&&gm0>0)gm0=Math.round(gm0*0.45359);
  var die0=$("ptype").value==="D"||$("ptype").value==="HD";
  function massRule(){var m=CO2.massCo2(gm0,KW(),die0);massCo2={v:m.v,gm:m.gm,ratio:m.ratio,mult:m.mult,base:m.base};co2=String(m.v);needCo2=false;$("co2").value=m.v;basisW=false;}
  var massMsg='<h2>Tulos</h2><div class="note w">Kun autolla ei ole virallista EU-CO2-arvoa (esim. USA-auto), Verohallinto laskee veroprosentin kokonaismassasta ja käyttövoimasta. USA:n EPA-arvoa tai EPA-kulutusta ei hyväksytä ilman erillistä päästömittausta. Täytä kokonaismassa (GVWR, Moottorin tiedot -osiossa).</div>';
  /* Kokonaismassan ehdotus (10.12.2026): CarSpecsAPI-välimuisti → config/kokonaismassa.json. Käyttäjä voi laskea ehdotuksen suurimmalla arvolla
     (varovainen suunta: suurempi massa = suurempi CO2 ja vero). Tarkka arvo on auton tyyppikilvessä (ovenpieli). */
  var mh=massHint($("make").value,$("model").value,reg?+reg.slice(0,4)+(US()?1:0):0);
  /* EPA:n testipaino (data/epa_etw.json, 13.12.2026): sama gvwrFor kuin yöajossa (taulukko + EPA-ajopaino + kantavuuslisä), vain kun EPA-rivi löytyy */
  if(VX&&ETW&&KMJ&&$("make").value&&$("model").value&&reg){try{var emk=$("make").value,emd=$("model").value,ey=+reg.slice(0,4)+(US()?1:0),
      pk=/\b(F-?\d{3}|RAM|SILVERADO|SIERRA|TACOMA|TUNDRA|COLORADO|CANYON|RANGER|FRONTIER|TITAN|GLADIATOR|RIDGELINE|MAVERICK)\b/i.test(emd),
      et=VX.etwLookup(ETW,emk,[emd],ey);
    if(et){var eg=VX.gvwrFor({VF:pk?{pickup:true}:null,make:emk,model:emd,models:[emd],year:ey,body:pk?"Pickup":"",table:KMJ,allowDefault:false,etw:et});
      if(eg&&/EPA testipaino/.test(eg.src))mh={lo:eg.lo,hi:eg.hi,src:eg.src};}}catch(x){}}
  if(mh){var mhV=US()?Math.round(mh.hi/0.45359):mh.hi;massMsg=massMsg.replace('</div>',' <br><b>Ehdotus:</b> '+esc($("make").value.toUpperCase()+' '+$("model").value.toUpperCase())+' '+(mh.lo===mh.hi?fmt(mh.lo):fmt(mh.lo)+' – '+fmt(mh.hi))+' kg ('+esc(mh.src)+'). Tarkka arvo on auton tyyppikilvessä.</div><div class="actions"><button type="button" class="btn" id="usemh">Laske suurimmalla arvolla ('+fmt(mhV)+(US()?' lb':' kg')+')</button></div>');}
  function massPrompt(){$("out").innerHTML=massMsg;var b=$("usemh");if(b)b.addEventListener("click",function(){$("gmass").value=mhV;$("estbox").open=true;calc();});}
  if($("noco2").checked||epaNo){if(!(gm0>0)){massPrompt();return;}massRule();}
  if(reg<"2018-09-01")basisW=false;
  var emp=null,usedEmp=false,xr=null;
  if(needCo2&&!forced&&!$("ev").checked){emp=empP($("make").value,$("model").value,KW(),reg);
    if(emp&&emp.tier!=="matala"&&!US()){usedEmp=true;var L0=lookupCo2($("make").value,$("model").value,KW(),reg,$("ptype").value,CC());if(L0&&!L0.none&&!L0.choose&&!L0.alt&&!L0.est)xr=L0;}}
  if(forced){co2src=forced;forced=null;co2=co2src.v;basisW=co2src.wltp;needCo2=true;}
  else if(usedEmp){co2="100";basisW=false;}
  else if(needCo2){co2src=null;
    /* EU-CO2 Traficomin rekisteristä vain EU-yksiköillä (EU-auto). USA-autolla (USA-yksiköt) ei ole EY-tyyppihyväksyntää eikä siksi
       verotuksessa käytettävää mitattua CO2:ta: rekisterin USA-mallien arvot ovat muiden autojen CARB- tai massalaskelmia. */
    co2src=US()?null:lookupCo2($("make").value,$("model").value,KW(),reg,$("ptype").value,CC());
    /* Ei EU-CO2:ta: kokonaismassan taulukko (ei EPA:ta). USA-autolle massa on pakollinen; EU-autolle käytetään massaa, jos se on annettu. */
    if((!co2src||co2src.none)&&!$("ev").checked&&(gm0>0||US())){if(!(gm0>0)){massPrompt();return;}co2src=null;massRule();}
    if(needCo2){
    if((!co2src||co2src.none)&&CC()>0&&KW()>0&&["HB","HD","PB","PD"].indexOf($("ptype").value)<0){
      var es=estCo2({cc:CC(),kw:KW(),cyl:+$("cyl").value||0,turbo:$("turbo").checked,die:$("ptype").value==="D",mass:MASS(),reg:reg});
      if(es)co2src=es;}
    if(!co2src||co2src.none){var ep=emp||anP($("make").value,$("model").value,KW(),reg);
      if(ep){emp=ep;usedEmp=true;co2="100";basisW=false;co2src=null;emp.fallback=true;}}
    if(!usedEmp&&(!co2src||co2src.none)){$("out").innerHTML='<h2>Tulos</h2><div class="note b">CO2-arvoa ei löytynyt Traficomin rekisteristä tälle merkille, mallille ja teholle'+($("ptype").value?' valitulla voimansiirrolla':'')+' (esim. USA-malli ilman EU-versiota). Syötä CO2-arvo käsin tai täytä alla olevat moottorin tiedot (iskutilavuus ja teho), niin CO2 arvioidaan.</div>';return;}
    if(co2src&&co2src.choose){var el=co2src.choose;$("out").innerHTML='<h2>Valitse oikea versio</h2><div class="note w">'+(co2src.epa?'USA:n EPA-datassa on useita versioita (moottori, vaihteisto, veto), joiden CO2 eroaa. Valitse auton versio ilmoituksen tai ikkunatarran mukaan:':'Rekisterissä on useita versioita, joiden CO2 eroaa. Valitse auton versio (tarkista rekisteriotteesta tai ilmoituksesta):')+'</div><div class="actions" style="flex-direction:column;align-items:stretch">'+el.map(function(a,i){return'<button type="button" class="btn pick" data-i="'+i+'" style="text-align:left;height:auto;padding:8px 12px">'+esc(a.name+', '+(TL[a.t]||a.t)+', '+(a.cc?a.cc+' cm³, ':'')+a.kw+' kW')+'<br><small>'+a.v+' g/km ('+(a.wltp?'WLTP':'NEDC')+')'+(a.epa?', EPA-arvo':', '+a.n+' autoa, rekisteröity '+a.y0+ ' – ' +a.y1)+'</small></button>';}).join("")+'</div>';
      Array.prototype.forEach.call($("out").querySelectorAll(".pick"),function(bt){bt.addEventListener("click",function(){forced=el[+bt.getAttribute("data-i")];calc();});});return;}
    if(co2src){co2=co2src.v;basisW=co2src.wltp;}}}
  var inp={cc:CC(),fu:({B:"Bensiini",D:"Diesel",HB:"Bensiini ja sähkö",PB:"Bensiini ja sähkö",HD:"Diesel ja sähkö",PD:"Diesel ja sähkö"})[$("ptype").value]||"",mpgCo2:mpgCo2,massCo2:massCo2,co2src:co2src,make:$("make").value,model:$("model").value,kw:KW(),reg:reg,km:KM(),co2:+co2||0,price:+$("price").value||0,wltp:basisW,ev:$("ev").checked,emp:usedEmp?emp:null,empInfo:(!usedEmp&&emp)?emp:null,pOv:usedEmp?emp.p:null,pSrc:usedEmp?("Verohallinnon aiemmat päätökset: "+emp.n+" päätöstä ("+emp.level+(emp.kw?", "+emp.kw+" kW":"")+", rekisteröity "+emp.yr+"), luottamus "+emp.tier):null};
  var res,hasMM=inp.make.trim()&&inp.model.trim();
  if(inp.price>0&&hasMM){var rn=M.estimate(Object.assign({},inp,{price:0}));
    if(!rn.error){res=rn;res.cmp=M.estimate(inp);
      if(res.V&&Math.abs(res.V/inp.price-1)>0.25)res.warnings.push("Verotusarvon arvio ("+fmt(res.V)+" €) poikkeaa ilmoitushinnasta yli 25 %. Tarkista merkki, malli, teho, ensirekisteröinti ja kilometrit.");}
    else{res=M.estimate(inp);res.warnings.push("Mallin verotusarvoa ei voitu arvioida ("+rn.error+") joten tulos on laskettu annetusta hinnasta. Verohallinnon päätös voi poiketa.");}}
  else res=M.estimate(inp);
  if(co2src&&co2src.est&&!res.error&&res.p!==0){var a=M.estimate(Object.assign({},inp,{co2:co2src.lo})),b=M.estimate(Object.assign({},inp,{co2:co2src.hi}));
    if(!a.error&&!b.error){res.co2range=true;res.taxLow=Math.min(res.taxLow,a.taxLow,b.taxLow);res.taxHigh=Math.max(res.taxHigh,a.taxHigh,b.taxHigh);}}
  if(inp.emp&&inp.emp.fallback&&!res.error)res.warnings.push("CO2-arvoa ei löytynyt Traficomin rekisteristä tälle teholle (todennäköisesti USA-malli). Veroprosentti on otettu lähimmästä saman mallin Verohallinnon päätöksestä ("+inp.emp.kw+" kW, rekisteröity "+inp.emp.yr+": "+fmtp(inp.emp.p)+" %)"+(inp.emp.hi>inp.emp.lo?". Lähellä olevissa päätöksissä prosentti vaihtelee "+fmtp(inp.emp.lo)+ " – " +fmtp(inp.emp.hi)+" %, mikä voi johtua varustepaketeista (esim. eri CO2)":"")+". Varmista CO2 yksittäishyväksynnästä tai syötä se käsin.");
  if(inp.emp&&!res.error&&res.p!==0){var e=inp.emp,vl=res.given?res.V:res.VLow,vh=res.given?res.V:res.VHigh;
    res.taxLow=Math.min(res.taxLow,vl*e.lo/100);res.taxHigh=Math.max(res.taxHigh,vh*e.hi/100);if(e.hi>e.lo)res.co2range=true;
    if(e.yr!==+reg.slice(0,4))res.warnings.push("Saman mallin päätökset löytyivät vuodelta "+e.yr+", ei rekisteröintivuodelta "+reg.slice(0,4)+". Veroprosentti on lähimmän vuoden mukaan.");
    if(e.tier==="keskitaso")res.warnings.push("Saman mallin päätösten veroprosentit vaihtelevat ("+fmtp(e.lo)+ " – " +fmtp(e.hi)+" %), todennäköisesti versioiden CO2-erojen takia. Tarkista CO2 auton asiakirjoista, jos mahdollista.");
    if(xr){var rr=M.rate(reg,xr.v,xr.wltp,inp.ev);if(rr&&rr.p!=null&&Math.abs(rr.p-e.p)>0.5)res.warnings.push("Ristiintarkistus: Traficomin rekisterin CO2 ("+xr.v+" g/km, "+(xr.wltp?"WLTP":"NEDC")+") antaisi "+fmtp(rr.p)+" %, mutta Verohallinnon päätösten mukaan prosentti on "+fmtp(e.p)+" %. Käytetty päätösten prosenttia.");}}
  if(inp.empInfo&&!res.error)res.warnings.push("Saman mallin aiemmissa päätöksissä veroprosentti vaihtelee paljon ("+fmtp(inp.empInfo.lo)+ " – " +fmtp(inp.empInfo.hi)+" %, "+inp.empInfo.n+" päätöstä), joten sitä ei käytetty pohjana.");
  if(!res.error){var pl=res.p,ph=res.p;
    function rp(c,w){var q=M.rate(reg,c,w,inp.ev);return q&&q.p!=null?q.p:null;}
    if(inp.emp){pl=inp.emp.lo;ph=inp.emp.hi;}
    else if(co2src&&co2src.est){var x1=rp(co2src.lo,co2src.wltp),x2=rp(co2src.hi,co2src.wltp);if(x1!=null)pl=Math.min(pl,x1);if(x2!=null)ph=Math.max(ph,x2);}
    else if(co2src){var y1=rp(co2src.lo,co2src.wltp),y2=rp(co2src.hi,co2src.wltp);if(y1!=null)pl=Math.min(pl,y1);if(y2!=null)ph=Math.max(ph,y2);}
    res.pLo=Math.min(pl,res.p);res.pHi=Math.max(ph,res.p);}
  var vp=+$("vprice").value||0;
  if(vp>0&&!res.error&&res.p>0){var own=res.V;res.ownV=own;res.V=vp;res.given=false;res.an=null;res.win=false;res.w3=false;res.n=null;res.s=0.015;res.vero=true;
    res.level="Verohallinnon hintatietopalvelu, kuluvan päivän hinta";res.tax=vp*res.p/100;res.VLow=vp*Math.exp(-1.28*0.015);res.VHigh=vp*Math.exp(1.28*0.015);res.taxLow=res.VLow*res.p/100;res.taxHigh=res.VHigh*res.p/100;
    if(inp.emp&&res.pLo!=null){res.taxLow=res.VLow*res.pLo/100;res.taxHigh=res.VHigh*res.pHi/100;}
    if(own)res.warnings.unshift("Verotusarvona on Verohallinnon hintatietopalvelun hinta "+fmt(vp)+" €. Laskurin oma arvio oli "+fmt(own)+" € ("+(own>=vp?"+":"−")+Math.round(Math.abs(own/vp-1)*100)+" %). Hintatieto koskee vain kuluvaa päivää: hinnat laskevat tyypillisesti noin 0,4 % kuukaudessa, joten jos auto verotetaan 1 – 2 kuukauden päästä, arvo voi olla hieman pienempi.");}
  if(mpgCo2&&!res.error)res.warnings.unshift("CO2 laskettu EPA-kulutuksesta (CARB-auto): "+(($("ptype").value==="D"||$("ptype").value==="HD")?"10 180":"8 887")+" g CO2/gallona ÷ ("+String(mpgCo2.mpg).replace('.',',')+" mpg × 1,609) = "+mpgCo2.v+" g/km, "+(reg>="2018-09-01"?"WLTP":"NEDC")+"-taulukolla. Tämä on oma päättelymme, ei Veron julkaisema kaava: se vastasi Corvetten (2021) ja Mustang GT:n (2016 – 2017) päätöksiä noin 1 prosenttiyksikön tarkkuudella. Katsastajan CARB-laskelma ratkaisee lopullisen arvon. Jos laskelmaa ei tehdä, Vero laskee CO2:n kokonaismassasta (yleensä selvästi suurempi).");
  if(massCo2&&!res.error)res.warnings.unshift("CO2 on laskettu kokonaismassasta, kuten autoverolaki (5 a §) edellyttää, kun päästöarvoa ei ole tiedossa: "+massCo2.gm+" kg × 0,1109 − "+($("ptype").value==="D"||$("ptype").value==="HD"?"49,8":"5,1")+" = "+massCo2.base+" g/km"+(massCo2.mult?", kerrottuna 1,5:llä, koska teho/kokonaismassa on "+massCo2.ratio.toFixed(3).replace('.',',')+" (vähintään 0,15)":"")+" → "+massCo2.v+" g/km. Veroprosentti on ensirekisteröintipäivän taulukosta 1 (Verohallinnon ohje: kun virallista EU-CO2-arvoa ei ole, USA:n EPA-arvoa ei hyväksytä).");
  /* Käsin syötetty CO2 USA-yksiköillä: Vero hyväksyy vain virallisen EU-arvon tai päästömittauksen, ei EPA-arvoa (Verohallinnon ohje 9.12.2026). */
  if(!res.error&&US()&&co2src===null&&!massCo2&&!usedEmp&&!$("ev").checked&&$("co2").value!=="")res.warnings.unshift("CO2 on syötetty käsin. USA-autolla Verohallinto hyväksyy vain virallisen EU-CO2-arvon tai erillisen päästömittauksen, ei USA:n EPA-arvoa. Jos arvo on EPA:n (ikkunatarra, fueleconomy.gov), tyhjennä CO2-kenttä ja täytä kokonaismassa: Vero laskee CO2:n silloin kokonaismassasta.");
  /* Lisävarusteet vain ≤ 24 kk vanhoille (Verohallinnon ohje 9.12.2026, sama sääntö kuin yöajon optionsAllowed) */
  if(!res.error&&res.p>0&&reg){if(optionsOk(reg))res.warnings.push("Auto on enintään 24 kuukautta vanha, joten Verohallinto huomioi verotusarvossa myös varustelutason ja lisävarusteet. Arvio perustuu vastaavien autojen päätöksiin eikä sisällä tämän auton omia lisävarusteita: kalliit varusteet (esim. kattoluukku, nahat, vetopaketti) voivat nostaa verotusarvoa.");
    else res.warnings.push("Auto on yli 24 kuukautta vanha, joten lisävarusteet ja varustelutaso eivät Verohallinnon ohjeen mukaan nosta verotusarvoa.");}
  if(!res.error&&res.p>0)res.same=sameCar(inp.make,inp.model,inp.kw,inp.reg);
  /* Kilometrikorjaus (13.12.2026): sama kmKorjaus kuin yöajossa (scripts/verotusarvo.mjs). Erittely aina, suojarajat vain ääripäille. */
  if(VX&&SET&&!res.error&&!res.given&&!res.vero&&res.V>0&&res.age!=null&&inp.km>=0&&!inp.ev){try{
    var ka=VX.kmKorjaus({estAt:function(k){var q=M.estimate(Object.assign({},inp,{km:k,price:0}));return q&&!q.error&&q.V?q.V:null;},km:inp.km,age:res.age,cfg:SET.kilometrikorjaus});
    if(ka){res.kmAdj=ka;if(ka.cut){["V","VLow","VHigh","tax","taxLow","taxHigh"].forEach(function(k2){if(res[k2]!=null)res[k2]*=ka.factor;});}}}catch(x){}}
  show(res,inp);
}
$("f").addEventListener("submit",calc);
$("make").addEventListener("input",updModels);
$("units").addEventListener("change",applyUnits);
$("clr").addEventListener("click",function(){setTimeout(function(){applyUnits();$("out").innerHTML='<div class="empty">Täytä tiedot ja paina "Laske autovero".</div>';},0);});
$("sample").addEventListener("click",function(){
  $("units").value="eu";applyUnits();$("make").value="TOYOTA";updModels();$("model").value="RAV4 HYBRID";$("kw").value=131;$("reg").value="2021-04-13";$("km").value=60000;$("co2").value="";$("basis").value="wltp";$("ev").checked=false;calc();
});
/* Kokonaismassan ehdotukset (massHint): taulukko ja CarSpecsAPI-välimuisti. Valinnaisia: virhe ei estä laskuria. */
fetch(XVQ2(XBASE+"config/kokonaismassa.json")).then(function(r){return r.ok?r.json():null}).then(function(j){if(j){KMJ=j;CO2.set({km:j});}}).catch(function(){});
fetch(XAB+"carspecs_cache.json").then(function(r){return r.ok?r.json():null}).then(function(j){if(j)CO2.set({cs:{malli:j.malli||{}}});}).catch(function(){});
XD.load(XAB,{same:function(j){VERO.set({same:j});},epa:function(j){CO2.set({epa:j});},an:function(j){VERO.set({an:j});},pt:function(j){CO2.set({pt:j});},cm:function(j){CO2.set({cm:j});},c2:function(j){CO2.set({c2:j});},
  core:init,fail:function(){$("load").className="note b";$("load").textContent="Aineiston lataus epäonnistui. Lataa sivu uudelleen.";}});
}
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
