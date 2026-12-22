// Spracherkennung: Ton vorbereiten, in Häppchen an ears-worker.js geben, Wörter mit genauen Zeiten zurück.
window.Ears=(()=>{
let w=null,busy=null,plan=null;
const can=()=>!!window.LOCAL&&!!window.Worker;
// Mit brauchbarer Grafikkarte das große Modell, sonst eins, das auch auf dem Prozessor erträglich läuft
async function choose(){if(plan)return plan;let gpu=null;try{gpu=await navigator.gpu?.requestAdapter()}catch{}const f16=gpu?.features.has("shader-f16"),soft=gpu?.info?.isFallbackAdapter;
 plan=gpu&&!soft&&f16?{id:"gross",model:"onnx-community/whisper-large-v3-turbo_timestamped",device:"webgpu",dtype:{encoder_model:"q4f16",decoder_model_merged:"q4f16"},mb:565}:gpu&&!soft?{id:"gross",model:"onnx-community/whisper-large-v3-turbo_timestamped",device:"webgpu",dtype:{encoder_model:"q4",decoder_model_merged:"q4"},mb:760}:{id:"klein",model:"onnx-community/whisper-small_timestamped",device:"wasm",dtype:"q8",mb:250};return plan}
const small={id:"klein",model:"onnx-community/whisper-small_timestamped",device:"wasm",dtype:"q8",mb:250};
const talk=(m,tr,on)=>new Promise((r,j)=>{w.onmessage=({data:d})=>{if(d.type==="progress")return on?.(d);d.type==="error"?j(Object.assign(Error(d.message),{code:"ears"})):r(d)};w.onerror=()=>j(Object.assign(Error("Worker"),{code:"ears_net"}));w.postMessage(m,tr||[])});
const stop=()=>{w?.terminate();w=null;busy?.();busy=null};
async function ready(on){const p=await choose(),load=q=>talk({type:"load",model:q.model,device:q.device,dtype:q.dtype},null,d=>on?.({step:"laden",v:d.total?d.loaded/d.total:0,mb:d.loaded/1e6,all:Math.max(d.total/1e6,q.mb)}));if(!w)w=new Worker("ears-worker.js",{type:"module"});try{await load(p)}catch(e){if(p===small||e.code==="ears_net")throw e;w.terminate();w=new Worker("ears-worker.js",{type:"module"});await load(small);plan=small}return plan}
async function mono16(buf){const o=new OfflineAudioContext(1,Math.max(1,Math.ceil(buf.duration*16000)),16000),s=o.createBufferSource();s.buffer=buf;s.connect(o.destination);s.start();return(await o.startRendering()).getChannelData(0)}
// Häppchen von höchstens 26 Sekunden, geteilt in Sprechpausen. Stille wird gar nicht erst vorgelesen, dort erfindet Whisper sonst Text
function chunks(src){const R=Cut.speech(src,{sens:.7,pause:.5,before:.25,after:.35}),out=[];const cutLong=([a,b])=>{if(b-a<=26)return[[a,b]];let best=a+20,m=1e9;for(let t=a+12;t<a+26;t+=.02){let e=0;for(let k=-5;k<=5;k++)e+=src.db?.[Math.round(t/.01)+k]??0;if(e<m){m=e;best=t}}return[[a,best],...cutLong([best,b])]};
 for(const r of R.flatMap(cutLong)){const l=out.at(-1);if(l&&r[1]-l[0]<=26)l[1]=r[1];else out.push([...r])}return out}
// Wörter an die gemessenen Sprechabschnitte anlegen: nichts beginnt in der Stille, nichts überlappt
function tidy(ws,src){const R=Cut.speech(src,{sens:.6,pause:.22,before:.03,after:.06});let W=[];for(const x of ws){if(!x.w.trim())continue;const l=W.at(-1);if(l&&!/^\s/.test(x.w)&&!/^[\p{Lu}]/u.test(x.w)&&x.a-l.b<.2){l.w+=x.w.trim();l.b=Math.max(l.b,x.b)}else W.push({...x,w:x.w.trim()})}
 for(const x of W){if(!(x.b>x.a))x.b=x.a+.12;const m=(x.a+x.b)/2,r=R.find(r=>x.b>r[0]&&x.a<r[1])||R.reduce((q,r)=>Math.min(Math.abs(r[0]-m),Math.abs(r[1]-m))<Math.min(Math.abs(q[0]-m),Math.abs(q[1]-m))?r:q,R[0]);if(!r)continue;if(x.b<=r[0]||x.a>=r[1]){const d=x.b-x.a;x.a=x.b<=r[0]?r[0]:Math.max(r[0],r[1]-d);x.b=Math.min(r[1],x.a+d)}else{x.a=Math.max(x.a,r[0]);x.b=Math.min(x.b,r[1])}if(x.b-x.a<.05)x.b=x.a+.05}
 W.sort((a,b)=>a.a-b.a);W.forEach((x,i)=>{const n=W[i+1];if(n&&x.b>n.a)x.b=Math.max(x.a+.04,n.a)});return W}
// Whisper hängt an leisen Stellen gern Danksagungen aus Fernseh-Untertiteln an
const GHOST=/untertitel(ung)?\b.*(zdf|ard|funk|amara|von)|vielen dank fürs zuschauen|copyright/i;
async function hear(srcs,on){await ready(on);const all=srcs.map(s=>s.audio?chunks(s):[]),sum=all.flat().reduce((a,c)=>a+c[1]-c[0],0)||1;let done=0;const out=[];let id=0;
 for(const[i,s]of srcs.entries()){if(!s.audio)continue;const pcm=await mono16(s.audio),W=[];for(const[a,b]of all[i]){on?.({step:"hören",v:done/sum});const x=pcm.slice(Math.floor(a*16000),Math.ceil(b*16000)),r=await new Promise((ok,no)=>{busy=()=>no({code:"cancelled"});talk({type:"hear",id:++id,audio:x},[x.buffer]).then(ok,no)});busy=null;if(!GHOST.test(r.text)||r.text.length>90)for(const q of r.words)W.push({w:q.w,a:a+(q.a??0),b:a+(q.b??b-a)});done+=b-a}out.push(...tidy(W,s).map(x=>({w:x.w,s:i,a:+x.a.toFixed(2),b:+x.b.toFixed(2)})))}
 on?.({step:"fertig",v:1});return out}
return{can,choose,hear,stop,tidy,chunks};
})();
