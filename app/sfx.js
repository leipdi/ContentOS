// Geräusche: zehn berechnet der Browser selbst, die übrigen liegen als Dateien in geraeusche/ (alle CC0, siehe LIZENZ.txt dort).
window.Sfx=(()=>{
const R=48000,cache={};
const NAMES={"":"Kein Ton",...Object.fromEntries(Object.entries(SOUNDS).map(([k,[n]])=>[k,n]))};
const mk=(len,f)=>{const n=Math.round(len*R),o=new Float32Array(n);f(o,n);for(let i=0;i<240&&i<n;i++)o[n-1-i]*=i/240;let p=0;for(const x of o)p=Math.max(p,Math.abs(x));if(p)for(let i=0;i<n;i++)o[i]*=.8/p;return o};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/1073741823.5-1;
// Rauschen durch ein wanderndes Bandfilter
const noise=(o,f0,f1,q,env)=>{let l=0,b=0;const n=o.length;for(let i=0;i<n;i++){const x=i/n,f=2*Math.sin(Math.PI*Math.min(.22,(f0*(f1/f0)**x)/R)),h=rnd()-l-q*b;b+=f*h;l+=f*b;o[i]+=b*env(x)}};
const tone=(o,at,f0,f1,len,vol,curve=6)=>{let ph=0;const s=Math.round(at*R),m=Math.round(len*R);for(let i=0;i<m&&s+i<o.length;i++){const x=i/m;ph+=2*Math.PI*(f0*(f1/f0)**x)/R;o[s+i]+=Math.sin(ph)*vol*Math.exp(-curve*x)*Math.min(1,i/90)}};
const click=(o,at,vol,f=2600)=>{tone(o,at,f,f*.5,.018,vol,5);const s=Math.round(at*R);for(let i=0;i<300&&s+i<o.length;i++)o[s+i]+=rnd()*vol*.5*Math.exp(-i/50)};
const GEN={
 wusch:()=>mk(.42,o=>noise(o,350,3800,.5,x=>Math.sin(Math.PI*x**.75)**2)),
 plopp:()=>mk(.16,o=>tone(o,0,310,820,.14,1,4)),
 ding:()=>mk(1.1,o=>{tone(o,0,1318,1318,1.05,.7,6);tone(o,0,2637,2637,.7,.25,7);tone(o,.09,1975,1975,1,.55,6)}),
 tick:()=>mk(.07,o=>click(o,.002,1)),
 zaehler:()=>mk(1.35,o=>{let t=0,d=.035;while(t<1.25){click(o,t,.35+.4*t,1800+900*t);t+=d;d*=1.07}tone(o,1.22,900,1300,.12,.8,4)}),
 tippen:()=>mk(1.3,o=>{let t=0;while(t<1.25){click(o,t,.55+.3*Math.abs(rnd()),1500+500*rnd());t+=.065+.035*Math.abs(rnd())}}),
 bumm:()=>mk(.9,o=>{tone(o,0,120,38,.85,1,4.5);noise(o,900,120,.8,x=>.3*Math.exp(-9*x))}),
 anlauf:()=>mk(1.2,o=>{noise(o,300,6500,.45,x=>x**2.6*(x>.97?(1-x)/.03:1));tone(o,0,180,900,1.18,.25,-2.2)}),
 klick:()=>mk(.24,o=>{click(o,.002,1,3400);noise(o,3200,1500,.9,x=>.35*Math.exp(-14*x));click(o,.11,.8,2300)}),
 falsch:()=>mk(.62,o=>{for(const[t,f]of[[0,196],[.25,147]])for(const h of[1,2,3,5])tone(o,t,f*h,f*h*.985,.33,.5/h,3)})};
const get=k=>cache[k]??=GEN[k]?GEN[k]():null;
// Dateien werden erst geholt, wenn sie gebraucht werden. Vor jedem Mischen ready() abwarten, sonst fehlen sie im Ton
const wait={},load=k=>wait[k]??=(async()=>{try{const r=await fetch(`geraeusche/${k}.flac`);if(!r.ok)throw Error(r.status);cache[k]=(await new OfflineAudioContext(1,1,R).decodeAudioData(await r.arrayBuffer())).getChannelData(0)}catch(e){delete wait[k];console.warn("Geräusch nicht geladen:",k,e)}})();
const ready=ov=>Promise.all([...new Set((ov||[]).map(o=>o.snd))].filter(k=>SOUNDS[k]&&!get(k)).map(load));
// Wann in einer Grafik etwas zu hören ist: einmal, oder bei jedem Punkt, der erscheint
function times(spec,dur,snd){const n=k=>String(spec[k]||"").split("\n").filter(x=>x.trim()).length,D=dur;
 if(snd==="plopp"){if(spec.tpl==="liste")return[...Array(Math.min(6,n("items")))].map((_,i)=>.45+i*Math.min(.6,(D-1.9)/Math.max(1,n("items"))));if(spec.tpl==="schritte")return[...Array(Math.min(6,n("items")))].map((_,i)=>.4+i*Math.min(.7,(D-1.7)/Math.max(1,n("items"))));if(spec.tpl==="chat")return[...Array(Math.min(8,n("items")))].map((_,i)=>.3+i*Math.min(1.3,(D-1)/Math.max(1,n("items"))));if(spec.tpl==="ort")return[.4];
  const m=Math.max(1,Math.min(6,n("items")));if(spec.tpl==="rangliste")return[...Array(m)].map((_,i)=>.4+i*Math.min(.6,(D-2)/m)+(i===m-1&&m>1?.25:0));if(spec.tpl==="umfrage")return[...Array(Math.min(4,m))].map((_,i)=>.35+i*.12)}
 if(snd==="zaehler"&&spec.tpl==="bon"){const m=Math.max(1,Math.min(8,n("items")));return[.55+m*Math.min(.45,Math.max(.08,(D-3)/m))]}
 if(snd==="tick"){if(spec.tpl==="countdown"){const c=Math.max(1,Math.min(9,Math.round(+spec.num||3)));return[...Array(c)].map((_,i)=>i*D/c)}if(spec.tpl==="wort"){const c=n("text")===1?String(spec.text).trim().split(/\s+/).length:n("text");return[...Array(Math.max(1,c))].map((_,i)=>i*D/Math.max(1,c))}}
 return[snd==="tippen"?.45:0]}
const events=ov=>ov.flatMap(o=>o.snd&&SOUNDS[o.snd]?(o.solo?[0]:times(o.spec,o.dur,o.snd)).map(t=>({t:o.at+t,k:o.snd,...(o.solo?{a:o.a,d:o.d,v:o.v}:{})})):[]);
// Der gewählte Teil eines Klangs, an den Schnittkanten 10 ms geblendet, damit nichts knackt
function part(k,a=0,d=1e9){const b=get(k);if(!b)return null;const i=Math.round(a*R),z=Math.min(b.length,i+Math.round(d*R));if(!i&&z===b.length)return b;const o=b.slice(i,z),n=Math.min(480,o.length>>1);for(let q=0;q<n;q++){if(i)o[q]*=q/n;if(z<b.length)o[o.length-1-q]*=q/n}return o}
const len=k=>(get(k)?.length||0)/R;
// Auf zwei Kanäle legen (verändert L und R)
function add(L,Rr,ov,vol=.5,sp=1){for(const e of events(ov)){const b=part(e.k,e.a,e.d),s=Math.round(e.t/sp*R),g=vol*(e.v??1);if(!b)continue;for(let i=0;i<b.length&&s+i<L.length;i++)if(s+i>=0){L[s+i]+=b[i]*g;Rr[s+i]+=b[i]*g}}}
const track=(ov,len,vol=.6)=>{const n=Math.ceil(len*R),L=new Float32Array(n),Q=new Float32Array(n);add(L,Q,ov,vol);return[L,Q]};
let ac=null,run=0;const now=new Set,stop=()=>{run++;for(const s of now)s.stop();now.clear()};
const play=async(k,vol=.5,a,d)=>{if(!SOUNDS[k])return;const r=run;if(!get(k))await load(k);const b=part(k,a,d);if(!b?.length||r!==run)return;ac??=new AudioContext({sampleRate:R});ac.resume();const s=ac.createBufferSource(),g=ac.createGain(),u=ac.createBuffer(1,b.length,R);u.copyToChannel(b,0);s.buffer=u;g.gain.value=vol;s.connect(g).connect(ac.destination);now.add(s);s.onended=()=>now.delete(s);s.start()};
return{NAMES,get,len,ready,events,add,track,play,stop};
})();
