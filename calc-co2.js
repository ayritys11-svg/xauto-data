/* X-auto autoverolaskuri: CO2-haut (vaihe 2). Puhtaat funktiot: ei lomaketta, ei DOM:ia, ei verkkohakuja.
   Aineisto annetaan set({epa,pt,c2,cm})-kutsulla (data/-kansion epa_co2/p_table/co2_table/co2_model.json).
   calc.js lataa tämän selaimessa, ja scripts/engine.mjs ajaa tämän Nodessa. Julkaisee yhden globaalin: XAUTO_CO2.
   lookupCo2  = Verohallinnon CO2-taulukko (malli, teho, cc, vuosi)
   epaLookup  = USA:n EPA-arvot; teho (kW) välitetään 5. parametrina ja palautetaan vain tietona (kw)
   empP       = Verohallinnon aiempien päätösten verotusarvoprosentti
   estCo2     = CO2-arvio moottorin tiedoista (päätöspuumalli)
   massCo2    = laskennallinen CO2 kokonaismassasta ja käyttövoimasta (Verohallinnon taulukko, autoverolaki 5 a §), kun EU-CO2 puuttuu.
                Patrik 9.12.2026 (Verohallinnon ohje): USA:n EPA-arvoa EI käytetä veroprosenttiin, jos virallinen EU-WLTP/NEDC-arvo puuttuu.
   massHint   = laskurin kokonaismassaehdotus (10.12.2026): CarSpecsAPI-välimuisti (data/carspecs_cache.json) → config/kokonaismassa.json.
                Sama järjestys kuin yöajon scripts/verotusarvo.mjs gvwrFor (ilman VIN-dekoodausta). Aineisto set({km,cs}). */
(function(G){
G.XAUTO_CO2=function(){
var EP=null,C2=null,PT=null,CM=null,KMT=null,CSC=null;
function set(o){if("epa" in o)EP=o.epa;if("c2" in o)C2=o.c2;if("pt" in o)PT=o.pt;if("cm" in o)CM=o.cm;if("km" in o)KMT=o.km;if("cs" in o)CSC=o.cs;}
/* Kokonaismassan ehdotus (kg) merkille, mallille ja vuosimallille: { lo, hi, src } tai null. Ei lomaketta: arvot parametreina. */
function massHint(make,model,year){
  var up=function(x){return String(x||"").trim().toUpperCase().replace(/\s+/g," ")},nz=function(x){return up(x).replace(/[\s-]/g,"")};
  var mk=up(make),md=up(model),y=+year||0;if(!mk||!md)return null;
  var e=CSC&&CSC.malli&&CSC.malli[mk+"|"+md+"|"+y];
  if(e&&e.kg)return{lo:e.kg[0],hi:e.kg[1],src:"CarSpecsAPI"+(e.name?" ("+e.name+")":"")};
  var T=(KMT&&KMT.mallit)||{},hit=null;
  Object.keys(T).forEach(function(k){if(hit&&hit.yr)return;var p=k.split("|");if(p[0]!==mk)return;
    if(!(md===p[1]||md.indexOf(p[1]+" ")===0||nz(md)===nz(p[1])))return;
    if(p[2]){var r=p[2].split("-"),a=r[0]?+r[0]:0,b=r[1]?+r[1]:0;if((a&&y<a)||(b&&y>b))return;hit={v:T[k],yr:true};}else if(!hit)hit={v:T[k]};});
  return hit?{lo:hit.v[0],hi:hit.v[1],src:"tyypillinen kokonaismassa (valmistajien GVWR-vaihteluväli)"}:null;
}
function epaLookup(make,model,reg,cc,kw){
  if(!EP||!reg)return null;var mk=String(make).trim().toUpperCase().replace(/\s+/g," "),md=String(model).trim().toUpperCase().replace(/\s+/g," ");
  var mks=[mk];if(mk==="DODGE"&&/^RAM/.test(md))mks.push("RAM");if(mk==="RAM")mks.push("DODGE");
  var best=null,bmk=null;mks.forEach(function(m){var D=EP.d[m];if(!D)return;Object.keys(D).forEach(function(b){var md2=md.replace(/^RAM\s*/,"");
    if((md===b||md.indexOf(b+" ")===0||md2===b||md2.indexOf(b+" ")===0)&&(!best||b.length>best.length)){best=b;bmk=m;}});});
  if(!best)return{none:true};
  var y=+reg.slice(0,4),mo=+reg.slice(5,7),ys=mo>=7?[y,y+1]:[y],L=EP.d[bmk][best].filter(function(r){return ys.indexOf(r[0])>=0&&(!cc||Math.abs(r[1]*1000-cc)<=150);});
  if(!L.length)return{none:true,model:best};
  var vs=L.map(function(r){return r[2]}).sort(function(a,b){return a-b}),lo=vs[0],hi=vs[vs.length-1],med=vs[Math.floor(vs.length/2)],W=reg>="2018-09-01";
  var base={epa:true,lo:lo,hi:hi,n:L.length,wltp:W,t:"",kw:kw||0,cc:cc||0,name:bmk+" "+best};
  if(hi-lo<=6)return Object.assign(base,{v:med,variants:L});
  var seen={},opts=[];L.sort(function(a,b){return a[2]-b[2]}).forEach(function(r){var k=r[3]+r[1]+r[4]+r[5]+r[2];if(seen[k])return;seen[k]=1;
    opts.push(Object.assign({},base,{v:r[2],lo:r[2],hi:r[2],n:1,name:r[3]+", "+r[1].toFixed(1).replace(".",",")+" l, "+r[4]+", "+r[5]+" (EPA "+r[0]+")",cc:Math.round(r[1]*1000),y0:r[0],y1:r[0]}));});
  return{choose:opts.slice(0,12),epa:true};
}
function lookupCo2(make,model,kw,reg,type,cc){
  if(!C2)return null;
  var mk=make.trim().toUpperCase().replace(/\s+/g," "),md=model.trim().toUpperCase().replace(/\s+/g," "),y=+reg.slice(0,4),wf=reg>="2018-09-01",V={},tol=Math.max(3,kw*0.03);
  ["w","n"].forEach(function(b){Object.keys(C2[b]).forEach(function(k){
    var p=k.split("|");if(p[0]!==mk)return;
    if(!(p[1]===md||p[1].indexOf(md+" ")===0||md.indexOf(p[1]+" ")===0))return;
    var vk=p[1]+"|"+p[2]+"|"+p[3]+"|"+p[4];(V[vk]=V[vk]||{name:p[1],t:p[2],kw:+p[3],cc:+p[4]})[b]=C2[b][k];});});
  var all=[];
  Object.keys(V).forEach(function(k){
    var x=V[k];if(type&&x.t!==type&&!(type==="B"&&x.t==="HB")&&!(type==="D"&&x.t==="HD"))return;
    var hyb=x.t.charAt(0)==="H"||x.t.charAt(0)==="P";
    if(!hyb&&kw&&Math.abs(x.kw-kw)>tol)return;
    if(cc>0&&x.cc>0&&Math.abs(x.cc-cc)>cc*0.04)return;
    var v=wf?(x.w||x.n):(x.n||x.w),isW=wf?!!x.w:!x.n;
    if(!v)return;
    if(y<v[4]-1||y>v[5]+1)return;
    all.push({name:x.name,t:x.t,kw:x.kw,cc:x.cc,v:v[0],lo:v[1],hi:v[2],n:v[3],y0:v[4],y1:v[5],wltp:isW,swap:isW!==wf,d:kw?Math.abs(x.kw-kw):0});});
  if(kw){var ex=all.filter(function(a){return a.kw===kw;});if(ex.length)all=ex;}
  all.sort(function(a,b){return b.n-a.n;});
  if(!all.length)return{none:true};
  if(all.length>1){var rest=0;for(var q=1;q<all.length;q++)rest+=all[q].n;if(all[0].n>=5*rest){all[0].dominant=rest;return all[0];}}
  var vs=all.map(function(a){return a.v;}),mx=Math.max.apply(null,vs),mn=Math.min.apply(null,vs);
  if(all.length===1||(mx-mn)<=Math.max(8,mx*0.06))return all[0];
  return{choose:all.slice(0,8)};
}
function empP(make,model,kw,reg){
  if(!PT||reg<"2012-04-01")return null;
  var yr=+reg.slice(0,4),mk=make.trim().toUpperCase().replace(/\s+/g," "),md=model.trim().toUpperCase().replace(/\s+/g," "),ys=[yr],best=null;
  if(yr>=2019)ys.push(yr-1,yr+1,yr-2);
  function mk2(v,lvl,y,kwu){var sp=v[3]-v[2];return{p:v[1],lo:v[2],hi:v[3],n:v[0],sp:sp,share:v[4],yr:y,kw:kwu,level:lvl,tier:(v[0]>=4&&sp<=0.3)?"korkea":(v[0]>=4&&sp<=1)?"keskitaso":"matala"};}
  for(var a=0;a<ys.length&&!best;a++){
    var c=[];[0,-1,1,-2,2].forEach(function(d){if(!kw)return;var v=PT.kw[mk+"|"+md+"|"+(kw+d)+"|"+ys[a]];if(v)c.push(mk2(v,"malli ja teho",ys[a],kw+d));});
    c.sort(function(x,y){return y.n-x.n;});
    if(c.length)best=c[0];}
  if(!best||best.tier==="matala"){for(var b=0;b<ys.length;b++){var v=PT.m[mk+"|"+md+"|"+ys[b]];if(v&&v[0]>=8){var m=mk2(v,"vain malli",ys[b],0);if(m.tier!=="matala"){best=m;break;}if(!best)best=m;}}}
  return best;
}
function estCo2(i){
  if(!CM)return null;
  var m=i.mass>0?CM.m:CM.nm,die=i.die?1:0,W=i.reg>="2019-01-01"?1:0,yr=+i.reg.slice(0,4);
  var x=m.f.map(function(f){return{iskutilavuus:i.cc,suurinNettoteho:i.kw,cyl:i.cyl||(i.cc>4500?8:i.cc>2500?6:4),turbo:i.turbo?1:0,die:die,W:W,yr:yr,mass:i.mass}[f];});
  var s=m.b;
  for(var k=0;k<m.t.length;k++){var t=m.t[k],j=0;for(;;){var n=t[j];if(n[5]){s+=n[4];break;}j=x[n[0]]<=n[1]?n[2]:n[3];}}
  var v=Math.exp(s),q=i.cc>3500?m.q.b:m.q.s;
  return{v:Math.round(v),lo:Math.round(v*Math.exp(q[0])),hi:Math.round(v*Math.exp(q[1])),est:true,wltp:W===1,t:"",withMass:i.mass>0};
}
/* Kokonaismassa (kg) + käyttövoima -> laskennallinen CO2 (g/km). Bensiini ja bensiinihybridit 0,1109 x m - 5,1164, diesel 0,1109 x m - 49,8028
   (vero.fi esimerkki: 1 570 kg bensiini = 169 g/km). Jos teho / kokonaismassa >= 0,15 kW/kg, taulukon (pyöristetty) arvo kerrotaan 1,5:llä ja pyöristetään
   (vero.fi: 257 kW / 1 570 kg = 0,164 -> 169 x 1,5 = 254 g/km -> 42,9 %).
   Veroprosentti haetaan ensirekisteröintipäivän taulukosta 1 (NEDC-sarake, ei WLTP-taulukkoa): rate(reg, v, false). */
function massCo2(gm,kw,diesel){if(!(gm>0))return null;var base=diesel?gm*0.1109-49.8028:gm*0.1109-5.1164,ratio=kw>0?kw/gm:0,mult=ratio>=0.15;
  base=Math.round(base);return{v:Math.round(base*(mult?1.5:1)),base:base,gm:Math.round(gm),ratio:ratio,mult:mult,mass:true,wltp:false};}
return{set:set,lookupCo2:lookupCo2,epaLookup:epaLookup,empP:empP,estCo2:estCo2,massCo2:massCo2,massHint:massHint};
};
})(typeof globalThis!=="undefined"?globalThis:window);
