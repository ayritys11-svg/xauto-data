/* X-auto autoverolaskuri: verotusarvolaskenta (vaihe 3). Siirretty calc.js:stä sanasta sanaan, kaavat ennallaan.
   Ei lomaketta, ei DOM:ia, ei verkkohakuja. Aineisto annetaan set({an,same})-kutsulla
   (data/-kansion harvinaisten mallien päätökset ja saman auton päätökset); core annetaan makeAutovero(D):lle.
   calc.js lataa tämän selaimessa, ja scripts/engine.mjs ajaa tämän Nodessa. Julkaisee yhden globaalin: XAUTO_VERO.
   makeAutovero = verotusarvo ja veroprosentti (rate, estimate, oldRate) Verohallinnon päätöksistä
   anResolve    = mallinimen tulkinta Verohallinnon nimeksi
   anP          = lähimmän päätöksen verotusarvoprosentti
   sameCar      = saman auton (malli, teho, ensirekisteröinti) aiemmat päätökset
   veroNames    = merkkialiakset (RAM -> DODGE "RAM 1500"), käytössä estimate-, anP- ja sameCar-hauissa
   anEst/anReg  = harvinaisten mallien arvio (lähimmät päätökset + ridge-regressio) */
(function(G){
G.XAUTO_VERO=function(){
/* Harvinaisten mallien arvio: lähimmät päätökset + yhteiset korjauskertoimet (kalibroitu takaisintestissä) */
var AN=null,SC=null;
function set(o){if("an" in o)AN=o.an;if("same" in o)SC=o.same;}
/* Merkkialiakset (Patrik 7.12.2026): Verohallinnon aineistossa RAM-merkkiset autot ovat merkillä DODGE ja mallinimellä "RAM 1500".
   veroNames palauttaa haettavat [merkki, malli] -parit järjestyksessä: ensin ilmoituksen nimi, sitten DODGE "RAM 1500" ja DODGE "1500". */
function up(x){return String(x||"").trim().toUpperCase().replace(/\s+/g," ");}
function veroNames(make,model){var mk=up(make),md=up(model),L=[[mk,md]];if(mk!=="RAM")return L;
  var b=md.replace(/^RAM[\s-]*/,"");[["RAM",b],["DODGE","RAM "+b],["DODGE",b]].forEach(function(x){if(x[1]&&!L.some(function(y){return y[0]===x[0]&&y[1]===x[1];}))L.push(x);});return L;}
/* Ajaa haun jokaisella nimiparilla, kunnes tulos löytyy (ok(r) = kelpaa) */
function byName(f,make,model,ok){var L=veroNames(make,model),r=null;for(var j=0;j<L.length;j++){r=f(L[j][0],L[j][1]);if(ok(r))return{r:r,n:L[j],j:j};}return{r:r,n:L[0],j:0};}
function anResolve(mk,md,kw){if(!AN)return null;var kb=kw?Math.floor(kw/10):-1,best=null,bs=-1;
  Object.keys(AN.d).forEach(function(k){var p=k.split("|");if(p[0]!==mk)return;var m=p[1],e=AN.d[k];
    if(!(m===md||md.indexOf(m+" ")===0||m.indexOf(md+" ")===0||md.replace(/[\s-]/g,"")===m.replace(/[\s-]/g,"")))return;
    var sc=(m===md&&e.m[0]>=5?3.5e6:0)+(kw&&e.kw[kw]?2e6:0)+(kb>=0&&e.kb[kb]?1e6:0)+e.m[0];if(sc>bs){bs=sc;best=m;}});return best;}
function anP1(make,model,kw,reg){
  if(!AN||!kw)return null;var mk=String(make).trim().toUpperCase().replace(/\s+/g," "),md=String(model).trim().toUpperCase().replace(/\s+/g," ");
  md=anResolve(mk,md,kw)||md;var e=AN.d[mk+"|"+md];if(!e||!e.x)return null;var kb=Math.floor(kw/10),y=+reg.slice(0,4)+(+reg.slice(5,7)-1)/12,R=[];
  [kb,kb-1,kb+1].forEach(function(b){(e.x[b]||[]).forEach(function(x){var ry=+x[1].slice(0,4)+(+x[1].slice(5,7)-1)/12;
    if(x[5]>0&&Math.abs(ry-y)<=1&&Math.abs(x[0]-kw)<=Math.max(10,kw*0.05))R.push({kw:x[0],d:Math.abs(x[0]-kw),dy:Math.abs(ry-y),p:x[5],x:x});});});
  if(!R.length)return null;R.sort(function(a,b){return a.d-b.d||a.dy-b.dy;});
  var ps=R.map(function(r){return r.p;});
  return{p:R[0].p,lo:Math.min.apply(null,ps),hi:Math.max.apply(null,ps),n:R.length,yr:+R[0].x[1].slice(0,4),kw:R[0].kw,level:"lähin päätös, "+md,tier:"matala",fallback:true,rows:R.map(function(r){return r.x;})};
}
function sameCar1(make,model,kw,reg){
  if(!SC||!kw||!reg)return null;var mk=String(make).trim().toUpperCase().replace(/\s+/g," "),md=String(model).trim().toUpperCase().replace(/\s+/g," ");
  var e=SC.d[mk+"|"+md];if(!e||!e[kw]){var m2=anResolve(mk,md,kw);if(m2)e=SC.d[mk+"|"+m2];}
  if(!e||!e[kw])return{none:true};var rm=+reg.slice(0,4)*12+(+reg.slice(5,7)),E=e[kw],T=[["T1",6,3],["T2",12,3],["T3",12,1]];
  for(var t=0;t<T.length;t++){var L=[];Object.keys(E).forEach(function(ym){var y=+ym,xm=Math.floor(y/100)*12+y%100;if(Math.abs(xm-rm)<=T[t][1])E[ym].forEach(function(a){L.push(a);});});
    var n=L.reduce(function(a,b){return a+b[1]},0);if(n<T[t][2])continue;
    L.sort(function(a,b){return a[0]-b[0]});var c=0,med=null;for(var k=0;k<L.length;k++){c+=L[k][1];if(c>=n/2){med=L[k][0]/10;break;}}
    return{p:med,n:n,tier:T[t][0],dm:T[t][1],lo:L[0][0]/10,hi:L[L.length-1][0]/10,e:SC.stat[T[t][0]==="T3"?"T2":T[t][0]]};}
  return{none:true};
}
function anP(make,model,kw,reg){return byName(function(a,b){return anP1(a,b,kw,reg);},make,model,function(r){return r!=null;}).r;}
function sameCar(make,model,kw,reg){return byName(function(a,b){return sameCar1(a,b,kw,reg);},make,model,function(r){return r!=null;}).r;}
function anReg(e,kw,age,k,t){
  if(!e.x)return null;var Y=function(s){return +s.slice(0,4)+(+s.slice(5,7)-1)/12},c=AN.co[e.s],rows=[],kws={};
  Object.keys(e.x).forEach(function(b){e.x[b].forEach(function(x){if(x[4]>0&&x[0]>20){rows.push(x);kws[x[0]]=1;}});});
  if(rows.length<8||Object.keys(kws).length<2)return null;
  var P=[0,0.6,0,0],L=[0,0.5,80,80],M=[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]],B=[0,0,0,0],i,j,q;
  rows.forEach(function(x){var ag=Math.max(0,Y(x[2])-Y(x[1])),kk=x[3]/10,tt=Y(x[2])-2020,y=Math.log(x[4])-(c[0]*ag+c[1]*ag*ag+c[2]*kk+c[3]*kk*kk/10+c[4]*tt),v=[1,Math.log(x[0]),ag,kk];
    for(i=0;i<4;i++){B[i]+=v[i]*y;for(j=0;j<4;j++)M[i][j]+=v[i]*v[j];}});
  for(i=0;i<4;i++){M[i][i]+=L[i];B[i]+=L[i]*P[i];M[i].push(B[i]);}
  for(i=0;i<4;i++){var p=i;for(q=i+1;q<4;q++)if(Math.abs(M[q][i])>Math.abs(M[p][i]))p=q;var tmp=M[i];M[i]=M[p];M[p]=tmp;if(Math.abs(M[i][i])<1e-12)return null;
    for(q=0;q<4;q++){if(q===i)continue;var fq=M[q][i]/M[i][i];for(j=i;j<=4;j++)M[q][j]-=fq*M[i][j];}}
  var w=M.map(function(r,ii){return r[4]/r[ii];});
  return{y:w[0]+w[1]*Math.log(kw)+w[2]*age+w[3]*k,n:rows.length};
}
function anEst(mk,md,kw,age,kmK,today){
  if(!AN)return null;var e=AN.d[mk+"|"+md];if(!e)return null;
  var kb=kw?Math.floor(kw/10):-1,v,lvl,b;
  if(kw&&e.kw[kw]&&e.kw[kw][0]>=2){v=e.kw[kw];lvl="sama malli ja sama teho ("+kw+" kW)";b=v[0]>=12?"kw12+":v[0]>=4?"kw4-11":"kw2-3";}
  else if(kb>=0&&e.kb[kb]){v=e.kb[kb];lvl="sama malli ja tehoryhmä ("+kb*10+ " – " +(kb*10+9)+" kW)";b=v[0]<=3?"kb1-3":"kb4+";}
  else{v=e.m;lvl="sama malli, eri tehot";b="m";}
  var c=AN.co[e.s],k=kmK/10,t=(today-new Date("2020-01-01T00:00:00Z"))/(365.25*86400000);
  var f=c[0]*age+c[1]*age*age+c[2]*k+c[3]*k*k/10+c[4]*t;
  /* Ei päätöksiä tällä teholla eikä tehoryhmällä: sovitetaan mallin kaikista päätöksistä teho, ikä ja ajomäärä
     (ridge-regressio). Takaisintesti eteenpäin ajassa: mediaanivirhe 28 % -> 25 %, systemaattinen aliarvio 22 %. */
  if(b==="m"&&kw){var rg=anReg(e,kw,age,k,t);if(rg){
    var ext2=Math.max(0,kmK-v[3])/10+Math.max(0,age-v[5]),ex2=Math.min(ext2,6);
    return{V:Math.exp(rg.y+f+0.217+AN.cal.bias.ext*ex2),s:Math.sqrt(0.28*0.28+Math.pow(0.03*ex2,2)),lvl:"sama malli, teho sovitettu "+rg.n+" päätöksestä",b:"reg",n:rg.n,ext:ext2,kmMin:v[2],kmMax:v[3],ageMin:v[4],ageMax:v[5],med:0.21,rows:null,seg:e.s};}}
  var ext=Math.max(0,kmK-v[3])/10+Math.max(0,age-v[5]),ex=Math.min(ext,6);
  var lnV=v[1]+f+AN.cal.bias[b]+AN.cal.bias.ext*ex;
  var s=Math.sqrt(Math.pow(AN.cal.s[b],2)+Math.pow(0.03*ex,2));
  return{V:Math.exp(lnV),s:s,lvl:lvl,b:b,n:v[0],ext:ext,kmMin:v[2],kmMax:v[3],ageMin:v[4],ageMax:v[5],med:AN.cal.med[b],rows:(e.x&&kb>=0&&e.x[kb])||null,seg:e.s};
}
function makeAutovero(D){
  var R=D.rates,T=D.tmax,idx={};
  Object.keys(D.g).forEach(function(k){idx[k.toUpperCase()]=D.g[k];});
  var idxW={},idxWF={},idxW3={};if(D.w)Object.keys(D.w).forEach(function(k){idxW[k.toUpperCase()]=D.w[k];});
  if(D.wf)Object.keys(D.wf).forEach(function(k){idxWF[k.toUpperCase()]=D.wf[k];});if(D.w3)Object.keys(D.w3).forEach(function(k){idxW3[k.toUpperCase()]=D.w3[k];});
  function pickG(mk,md,kb,fu,res,age){var k=mk+"|"+md+"|"+kb;if(kb<0)return null;
    /* Suojaus: ryhmä jonka auto on selvästi vanhempi kuin ryhmän vanhin auto (esim. uusi lataushybridi vs. 8 v vanha mild hybrid) ei saa ekstrapoloida */
    var ok=function(g,ia){return !(age>0&&g&&g[ia]>0&&age>g[ia]*1.5+1.5);};
    if(fu&&idxWF[k+"|"+fu.toUpperCase()]&&ok(idxWF[k+"|"+fu.toUpperCase()],6)){res.level="malli, teho ja käyttövoima ("+fu+"), viimeisen 12 kk päätökset";return{g:idxWF[k+"|"+fu.toUpperCase()],wm:true};}
    if(idxW[k]&&ok(idxW[k],6)){res.level="malli ja teho, viimeisen 12 kk päätökset";return{g:idxW[k],wm:true};}
    if(idxW3[k]){res.level="malli ja teho, vain "+idxW3[k][0]+" päätöstä viimeisen 12 kk ajalta (tuettu yhteisillä kertoimilla)";return{g:idxW3[k],wm:true,w3:true};}
    if(idx[k]&&ok(idx[k],7)){res.level="malli ja teho";return{g:idx[k],wm:false};}
    return null;}
  function dt(s){return new Date(s+"T00:00:00Z");}
  function cl(c){c=Math.round(c);return Math.max(0,Math.min(359,c));}
  function rate(reg,co2,wltp,ev){var r0=rate0(reg,co2,wltp,ev);if(r0&&r0.p!=null&&r0.p>MAX_P)r0={p:MAX_P,src:r0.src+", rajattu 50 %:iin"};return r0;}
  function rate0(reg,co2,wltp,ev){
    var d=dt(reg),c=cl(co2),y=d.getUTCFullYear();
    if(ev&&d>=dt("2021-10-01"))return{p:0,src:"täyssähköauto 0 % (käyttöönotto 1.10.2021 tai myöhemmin)"};
    if(co2===0&&d>=dt("2021-10-01"))return{p:0,src:"0 g/km 0 % (laki 1172/2021)"};
    if(wltp){
      if(d>=dt("2019-01-01"))return{p:R.t18[c][1],src:"verotaulukko 1A (WLTP)"};
      if(d>=dt("2018-12-03"))return{p:R.t18[c][0],src:"verotaulukko 1A, laki 1365/2018"};
      if(d>=dt("2018-09-01"))return{p:R.t570_wltp_2018_09_12[c],src:"verotaulukko 1A, laki 570/2018"};
      return{p:null,src:"WLTP-taulukkoa ei ole ennen 1.9.2018 rekisteröidyille autoille"};
    }
    if(y<1958)return{p:0,src:"ennen vuotta 1958 rekisteröidyt: autoveroa ei ole peritty"};
    if(y<2008)return null;
    if(d<dt("2009-04-01"))return{p:R.t08[Math.max(c,60)],src:"verotaulukko 1, laki 1292/2007"};
    if(d<dt("2012-04-01"))return{p:R.t09[Math.max(c,60)],src:"verotaulukko 1, laki 5/2009"};
    if(y<2016)return{p:R.t12[c],src:"verotaulukko 1, laki 1316/2011"};
    return{p:R.t15[c][Math.min(y-2016,3)],src:"verotaulukko 1 (laki 1481/2015, 1172/2021)"};
  }
  /* Ennen 1.1.2008 käyttöön otetut autot (Patrik 14.12.2026): veroprosentti Verohallinnon historiallisen ikäluokkataulukon mukaan
     (vertailuveron keskimääräinen veroprosentti käyttöönottovuoden mukaan). Ei CO2- eikä massakaavaa (laki vasta 1.1.2008 alkaen).
     Ehdoton lakisääteinen yläraja MAX_P = 50 %: mikään polku ei palauta suurempaa prosenttia. */
  var MAX_P=50;
  function capP(p){return p>MAX_P?MAX_P:p;}
  /* Patrik 25.12.2026: prosentit ovat Verohallinnon toteutuneiden päätösten mediaanit (data/vero), ikäluokan ja moottorin koon mukaan.
     Tuntematon iskutilavuus -> isomman moottorin (>= 4 l) prosentti (varovainen suunta). */
  function oldRate(i){
    var y=+i.my>0?+i.my:+i.reg.slice(0,4),k=y>=2003?3:y>=1998?2:y>=1993?1:0,small=+i.cc>0&&+i.cc<4000,
      p=(small?[24,24,24,25]:[25,26,29,27])[k],cls=["1992 ja aiemmin","1993–1997","1998–2002","2003–2007"][k];
    return{p:capP(p),src:"Verohallinnon ikäluokkataulukko (toteutuneet päätökset), käyttöönottovuosi "+cls+", "+(+i.cc>0?"moottori "+(small?"alle 4 l":"vähintään 4 l"):"moottorin koko ei tiedossa")+" ("+p+" %)"};
  }
  function estimate1(i){
    var today=new Date(),res={warnings:[]};
    var r=rate(i.reg,i.co2,!!i.wltp,!!i.ev);
    if(r===null){r=oldRate(i);res.warnings.push("Ennen 2008 käyttöön otetun auton veroprosentti on Verohallinnon ikäluokkataulukon keskimääräinen prosentti, ei auton oma vertailuvero. Todellinen vero voi poiketa.");}
    if(i.pOv!=null&&!(r&&r.p===0)){r={p:capP(i.pOv),src:i.pSrc};}
    res.p=r.p;res.pSource=r.src;
    if(r.p!==null&&r.p!==0&&i.price>0){res.V=i.price;res.given=true;res.tax=i.price*r.p/100;res.taxLow=res.tax;res.taxHigh=res.tax;res.level="annettu hinta";if(r.rough)res.warnings.push("Veroprosentti on karkea (ennen 2008 rekisteröity auto, mallia ei löytynyt luettelosta).");return res;}
    if(r.p===null){res.error=r.src;return res;}
    if(r.p===0){res.V=null;res.tax=0;res.taxLow=0;res.taxHigh=0;res.level="nolla";return res;}
    var mk=String(i.make||"").trim().toUpperCase().replace(/\s+/g," "),md=String(i.model||"").trim().toUpperCase().replace(/\s+/g," ");
    var kb=i.kw?Math.floor(i.kw/10):-1,g=null,wm=false;
    var age=Math.max(0,(today-dt(i.reg))/(365.25*86400000)),km=i.km/1000;
    var w3=false,PG=pickG(mk,md,kb,i.fu,res,age);if(PG){g=PG.g;wm=PG.wm;w3=!!PG.w3;}
    if(!g){var md2=anResolve(mk,md,i.kw);if(md2&&md2!==md){res.warnings.push("Mallin nimi tulkittiin Verohallinnon nimeksi "+md2+".");md=md2;
        PG=pickG(mk,md,kb,i.fu,res,age);if(PG){g=PG.g;wm=PG.wm;w3=!!PG.w3;}}}
    if(!g){var a=anEst(mk,md,i.kw,age,km,today);
      if(a){res.an=a;res.V=a.V;res.s=a.s;res.n=a.n;res.level="lähimmät päätökset: "+a.lvl;res.age=age;res.kmK=km;res.a98=a.ageMax;res.k98=a.kmMax;res.win=false;res.dataEnd=AN.end;
        res.VLow=a.V*Math.exp(-1.28*a.s);res.VHigh=a.V*Math.exp(1.28*a.s);res.tax=a.V*r.p/100;res.taxLow=res.VLow*r.p/100;res.taxHigh=res.VHigh*r.p/100;
        res.warnings.push("Mallia on verotettu harvoin, joten verotusarvo on arvioitu "+a.n+" lähimmästä päätöksestä ("+a.lvl+"). Arvio on epävarmempi kuin yleisillä malleilla.");
        if(a.ext>2)res.warnings.push("Auto on selvästi enemmän ajettu tai vanhempi kuin vertailuautot ("+a.kmMin+ " – " +a.kmMax+" tkm, "+a.ageMin+ " – " +a.ageMax+" v). Arvio ulottuu vertailuaineiston ulkopuolelle.");
        return res;}
      if(idx[mk+"|"+md]){g=idx[mk+"|"+md];res.level="vain malli";res.warnings.push("Tehoa (kW) vastaavia päätöksiä ei löytynyt riittävästi, joten arvio on karkeampi.");}}
    if(!g){res.error="Tätä mallia ei löydy Verohallinnon päätöksistä. Tarkista merkin ja mallin kirjoitusasu (Verohallinnon nimi, esim. CORVETTE) tai syötä verotusarvo hintakenttään.";return res;}
    var t=Math.min((today-dt("2020-01-01"))/(365.25*86400000),T);
    var V,s,a98,k98;
    /* Räjähdyssuoja (14.12.2026): ikäpolynomi (age^2) ekstrapoloi vanhoilla autoilla räjähtäen (1979 Defender: 10^31 €), koska harvoilla päätöksillä
       sovitettu g3 voi olla positiivinen. Aineiston vanhinta autoa (a98) vanhempi auto ei voi olla arvokkaampi kuin a98-ikäinen: V = min(V(ikä), V(a98)). */
    var a98e=wm?g[6]:g[7],ageE=age;
    if(wm){var ne=g[8]||g[0];V=Math.exp(g[1]+g[2]*age+g[3]*age*age+g[4]*km/10);s=w3?(D.w3s||0.13):Math.max(g[5],0.04)*Math.sqrt((ne+5)/Math.max(ne-5,1));a98=g[6];k98=g[7];}
    else{V=Math.exp(g[1]+g[2]*age+g[3]*age*age+g[4]*km/10+g[5]*t);s=Math.max(g[6],0.08)*(res.level==="vain malli"?1.8:1)*Math.sqrt((g[0]+5)/Math.max(g[0]-5,1));a98=g[7];k98=g[8];}
    if(a98e>0&&age>a98e){var Vc=wm?Math.exp(g[1]+g[2]*a98e+g[3]*a98e*a98e+g[4]*km/10):Math.exp(g[1]+g[2]*a98e+g[3]*a98e*a98e+g[4]*km/10+g[5]*t);if(Vc<V){V=Vc;res.ageCap=true;}}
    res.V=V;res.VLow=V*Math.exp(-1.28*s);res.VHigh=V*Math.exp(1.28*s);
    res.tax=V*r.p/100;res.taxLow=res.VLow*r.p/100;res.taxHigh=res.VHigh*r.p/100;
    res.n=g[0];res.s=s;res.age=age;res.kmK=km;res.a98=a98;res.k98=k98;res.win=wm&&!w3;res.w3=w3;res.dataEnd=D.wend||'';
    if(age>a98)res.warnings.push("Auto on vanhempi kuin useimmat vastaavat päätökset, joten arvio on epävarma.");
    if(km>k98)res.warnings.push("Ajokilometrit ovat suuremmat kuin useimmissa vastaavissa päätöksissä, joten arvio on epävarma.");
    return res;
  }
  /* RAM-autot: jos ilmoituksen nimellä ei löydy arviota, haetaan Verohallinnon nimellä (DODGE "RAM 1500") */
  function estimate(i){var B=byName(function(a,b){return estimate1(Object.assign({},i,{make:a,model:b}));},i.make,i.model,function(r){return r&&!r.error;});
    if(B.j>0&&B.r&&!B.r.error){B.r.vMake=B.n[0];B.r.vModel=B.n[1];B.r.warnings.push("Merkki ja malli tulkittiin Verohallinnon nimeksi "+B.n[0]+" "+B.n[1]+".");}
    return B.r;}
  return{rate:rate,estimate:estimate};
}
/* Lisävarusteet ja varustelutaso verotusarvossa vain, kun auto on enintään 24 kk vanha (Verohallinnon ohje, Patrik 9.12.2026).
   Sama sääntö kuin scripts/verotusarvo.mjs optionsAllowed (engine-test vertaa). reg = "VVVV-KK-PP", today = Date. */
function optionsOk(reg,today){if(!reg)return false;today=today||new Date();var d=new Date(reg+"T00:00:00Z");
  var m=(today.getUTCFullYear()-d.getUTCFullYear())*12+(today.getUTCMonth()-d.getUTCMonth())-(today.getUTCDate()<d.getUTCDate()?1:0);return m<=24;}
return{set:set,veroNames:veroNames,makeAutovero:makeAutovero,anResolve:anResolve,anP:anP,sameCar:sameCar,anEst:anEst,anReg:anReg,optionsOk:optionsOk};
};
})(typeof globalThis!=="undefined"?globalThis:window);
