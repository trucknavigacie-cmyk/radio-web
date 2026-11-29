const {JSDOM, VirtualConsole}=require('jsdom');
const fs=require('fs');
const path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');

const vc=new VirtualConsole();
vc.on('jsdomError',e=>{const m=String(e.detail&&e.detail.message||e.message||e);if(!/Not implemented|Could not parse CSS|canvas|getContext/i.test(m))console.log('  [jsdomError]',m.slice(0,160))});

const requests=[];
const canned={
 '/json/tags?order=stationcount&reverse=true&limit=100&hidebroken=true':[{name:'jazz',stationcount:5},{name:'rock',stationcount:3}],
 '/json/countries?order=name&hidebroken=true':[{name:'Slovakia',iso_3166_1:'SK',stationcount:9},{name:'Germany',iso_3166_1:'DE',stationcount:20},{name:'Czechia',iso_3166_1:'CZ',stationcount:8}],
};
function fakeFetch(url,opts){
 requests.push(String(url));
 let data=[];
 for(const k in canned)if(String(url).includes(k)){data=canned[k];break}
 if(String(url).includes('/json/stations/search'))data=[
  {stationuuid:'s1',name:'Radio Test 1',url:'http://stream1.example.com/live',url_resolved:'http://stream1.example.com/live',favicon:'',countrycode:'SK',country:'Slovakia',tags:'jazz',codec:'MP3',bitrate:128,hls:0,language:'sk',homepage:'https://test.example.com'},
  {stationuuid:'s2',name:'Radio Test 2',url:'http://stream2.example.com/live',url_resolved:'http://stream2.example.com/live',favicon:'',countrycode:'DE',country:'Germany',tags:'rock',codec:'AAC',bitrate:256,hls:1,language:'de',homepage:''}];
 if(String(url).includes('/json/url/'))data={ok:1};
 if(String(url).includes('ntfy.sh'))data='ok';
 return Promise.resolve(new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}}));
}

const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/',virtualConsole:vc,
 beforeParse(w){
  w.fetch=fakeFetch;
  w.sendBeacon=(u,b)=>{requests.push('BEACON '+u);return true};
  w.Audio=function(){const el={paused:true,volume:1,muted:false,currentTime:0,duration:NaN};el.play=()=>Promise.resolve();el.pause=()=>{};el.load=()=>{};return el};
  w.AudioContext=function(){this.state='running';this.currentTime=0;this.sampleRate=48000;this.destination={};this.resume=()=>Promise.resolve();
   this.createMediaElementSource=()=>({connect:()=>{}});this.createAnalyser=()=>({fftSize:0,connect:()=>{},disconnect:()=>{},getFloatTimeDomainData:()=>{}});
   this.createMediaStreamDestination=()=>({stream:{}});this.createGain=()=>({gain:{value:0,cancelScheduledValues:()=>{},setTargetAtTime:()=>{}},connect:()=>{}})};
  w.MediaRecorder=function(){};w.MediaRecorder.isTypeSupported=()=>true;
  w.Worker=function(){this.onmessage=null;this.onerror=null};
  w.URL.createObjectURL=()=>'blob:fake';w.URL.revokeObjectURL=()=>{};
  if(w.HTMLCanvasElement)w.HTMLCanvasElement.prototype.getContext=function(){const n=()=>{};return new Proxy({},{get:(t,p)=>{if(p==='measureText')return()=>({width:10});return t[p]!==undefined?t[p]:n},set:()=>true})};
  w.HTMLElement.prototype.scrollIntoView=function(){};
 }});
const w=dom.window;
const ev=s=>w.eval(s);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0,fail=0,chain=Promise.resolve();
const t=(name,fn)=>{chain=chain.then(()=>Promise.resolve().then(fn)).then(()=>{pass++;console.log('PASS',name)}).catch(e=>{fail++;console.log('FAIL',name,'—',e.message)})};
const eq=(a,b,m)=>{if(a!==b)throw new Error(`${m||''} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`)};
const ok=(c,m)=>{if(!c)throw new Error(m||'assert failed')};

(async()=>{
 await sleep(700);

 t('script beží, DOM hotový',()=>ok(w.document.getElementById('res')!==null));
 t('search vrátil stanice z API',()=>{const n=ev('found.length');ok(n>=1,'found='+n)});
 t('norm mapovanie polí',()=>{const s=JSON.parse(ev('JSON.stringify(found[0])'));eq(s.n,'Radio Test 1');eq(s.cc,'SK');eq(s.hls,false);ok(s.url.startsWith('http'))});

 t('parseDT validný',()=>{const ms=ev('parseDT("12:30 - 05.12.26")');ok(ms>0);const d=new Date(ms);eq(d.getHours(),12);eq(d.getDate(),5);eq(d.getMonth(),11)});
 t('parseDT nevalidný',()=>{eq(ev('parseDT("32:99 - 99.99.99")'),null);eq(ev('parseDT("abc")'),null)});
 t('parseDT priestupný rok',()=>{ok(ev('parseDT("23:59 - 29.02.24")')>0);eq(ev('parseDT("23:59 - 29.02.23")'),null)});
 t('maskDT formát',()=>eq(ev('maskDT("1230121226")'),'12:30 - 12.12.26'));
 t('maskDT skrátený vstup',()=>eq(ev('maskDT("1")'),'1'));
 t('fmtDT formát',()=>{const s=ev('fmtDT(new Date(2026,10,5,9,7).getTime())');ok(/09:07 - 05\.11\.26/.test(s),s)});
 t('hms formáty',()=>{eq(ev('hms(65000)'),'1:05');eq(ev('hms(3661000)'),'1:01:01');ok(ev('hms(90000000)').includes(' d '))});

 t('overlap detekcia',()=>{
  ev(`timers=[{id:'a',st:{n:'A',id:'a'},start:1000,end:2000,on:true,state:'wait'},
       {id:'b',st:{n:'B',id:'b'},start:2000,end:3000,on:true,state:'wait'},
       {id:'c',st:{n:'C',id:'c'},start:2500,end:3500,on:true,state:'wait'}]`);
  ok(ev('overlap(1500,1600,"x")'),'mal by nájsť overlap');
  ok(!ev('overlap(4000,5000,"x")'),'mimo rozsah nemá kryť');
  ok(!ev('overlap(1000,2000,"a")'),'nemá sa kryť sám so sebou');
  ev('timers=[]')});
 t('overlap off timer sa ignoruje',()=>{
  ev(`timers=[{id:'c',st:{n:'C',id:'c'},start:2500,end:3500,on:false,state:'wait'}]`);
  ok(!ev('overlap(2600,2700,"x")'),'vypnutý časovač sa nemá rátať');ev('timers=[]')});

 t('stripDiacritics',()=>eq(ev('stripDiacritics("Á Č Ď É Í Ľ Ň Ó Ô Ŕ Š Ť Ú Ý Ž")'),'a c d e i l n o o r s t u y z'));
 t('resolveCountry',()=>{ev('countryCache={"slovensko":"SK","nemecko":"DE","czech republic":"CZ","germany":"DE"}');
  eq(ev('resolveCountry("Slovensko")'),'SK');eq(ev('resolveCountry("NEMECKO")'),'DE');eq(ev('resolveCountry("sk")'),'SK');
  ok(!ev('resolveCountry("xy")'),'neznámy 2-písm. kód má vrátiť null (fallback na názov)')});

 t('search countrycode pre alias',async()=>{
  w.document.getElementById('cc').value='slovensko';requests.length=0;
  await ev('search()');await sleep(50);
  const u=requests.find(r=>r.includes('stations/search'));
  ok(u&&u.includes('countrycode=SK'),'countrycode chýba v '+u);
  w.document.getElementById('cc').value=''});
 t('search fallback na názov',async()=>{
  w.document.getElementById('cc').value='atlantida';requests.length=0;
  await ev('search()');await sleep(50);
  const u=requests.find(r=>r.includes('stations/search'));
  ok(u&&u.includes('name=atlantida')&&!u.includes('countrycode'),'zlé parametre: '+u);
  w.document.getElementById('cc').value=''});
 t('search tag ide lowercase (API case-sensitive)',async()=>{
  w.document.getElementById('tag').value='Dance';requests.length=0;
  await ev('search()');await sleep(50);
  const u=requests.find(r=>r.includes('stations/search'));
  ok(u&&u.includes('tag=dance'),'tag má byť lowercase: '+u);
  ok(!u.includes('tag=Dance'),'tagDance prešiel do API: '+u);
  w.document.getElementById('tag').value=''});

 t('exportM3U generuje EXTINF',()=>{
  ev(`favs=[{id:'s1',n:'Radio, Test',url:'http://x/live',fav:'',co:'Slovakia',codec:'MP3',br:128}]`);
  let blob=null;w.URL.createObjectURL=b=>{blob=b;return 'blob:x'};
  ev('exportM3U()');ok(blob,'blob nevytvorený')});
 t('import M3U parsuje + deduplikuje',async()=>{
  const m3u='#EXTM3U\n#EXTINF:-1 tvg-id="abc" tvg-logo="http://l/i.png" group-title="SK",Test [MP3]\nhttp://s.example.com/a\nhttp://s.example.com/a\n#EXTINF:-1,Druga\nhttp://s.example.com/b\n';
  const before=ev('favs.length');
  const evImport=`(async()=>{const f={value:'',files:[{name:'test.m3u',text:async()=>${JSON.stringify(m3u)}}]};await document.getElementById('m3u').onchange({target:f})})()`;
  await ev(evImport);await sleep(80);
  eq(ev('favs.length'),before+2,'dup sa nemal pridať');
  const s=JSON.parse(ev(`JSON.stringify(favs[favs.length-2])`));
  eq(s.n,'Test [MP3]');eq(s.co,'SK');eq(s.fav,'http://l/i.png');eq(s.hls,false);eq(s.codec,'M3U');
  await ev(evImport);await sleep(80);eq(ev('favs.length'),before+2,'druhý import mal byť no-op')});

 t('esc escapuje XSS',()=>eq(ev('esc("<img src=x onerror=alert(1)>")'),'&lt;img src=x onerror=alert(1)&gt;'));

 t('addTimer validácie',async()=>{
  ev(`favs.push({id:'fav1',n:'Fav Station',url:'http://f/live',codec:'MP3',br:0,tags:'',co:'SK',cc:'SK',fav:'',hls:false,lang:'',home:''});timers=[]`);
  await ev('renderRecView()');await sleep(150);
  const tmS=w.document.getElementById('tmS'),tmE=w.document.getElementById('tmE'),tmSt=w.document.getElementById('tmSt');
  ok(tmS&&tmE&&tmSt,'timer UI nenájdené');
  const p2=n=>String(n).padStart(2,'0');const fut=Math.floor(Date.now()/60000)*60000+10*60000;
  const fmt=x=>p2(x.getHours())+':'+p2(x.getMinutes())+' - '+p2(x.getDate())+'.'+p2(x.getMonth()+1)+'.'+String(x.getFullYear()).slice(2);
  const d=new Date(fut),d2=new Date(fut+120000);
  tmSt.value='fav1';tmS.value=fmt(d);tmE.value=fmt(d2);
  ev('addTimer()');await sleep(60);
  eq(ev('timers.length'),1,'časovač sa nepridal');
  eq(JSON.parse(ev('JSON.stringify(timers[0].st)')).n,'Fav Station');
  tmS.value=fmt(d2);tmE.value=fmt(d);ev('addTimer()');await sleep(50);
  eq(ev('timers.length'),1,'nevalidný časovač sa pridal');
  ok(w.document.getElementById('tmErr').textContent.length>0,'chýba error msg')});

 t('reportErr pošle beacon',()=>{requests.length=0;ev('reportErr("TestChybaXYZ","detail")');ok(requests.some(r=>r.includes('ntfy.sh')||r.includes('BEACON')),'beacon neodoslaný')});
 t('verzia v pätičke zodpovedá APPVER',()=>{const v=ev('APPVER');ok(w.document.body.textContent.includes('v'+v),'pätička neobsahuje v'+v)});

 chain.then(()=>{console.log(`\n=== VÝSLEDOK: ${pass} PASS, ${fail} FAIL ===`);process.exit(fail?1:0)});
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
