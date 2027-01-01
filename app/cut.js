// Schnitt-Technik ohne Oberfläche: Clips analysieren, Pausen finden, Untertitel aus dem Skript ausrichten, Bild zusammensetzen, exportieren.
// Alles läuft lokal im Browser. Zeiten sind Sekunden. Ein Projekt besteht aus Quellen (src) und Abschnitten (seg: {s,a,b,on}).
window.Cut=(()=>{
const RATE=48000,HOP=.01;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- Quelle laden und Ton messen ---------- */
async function load(file,name,listen=true){
 const url=URL.createObjectURL(file),v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";v.src=url;
 await new Promise((r,j)=>{v.onloadedmetadata=r;v.onerror=()=>j({code:"format"})});
 // Aufnahmen aus dem Browser melden oft keine Länge, bis man ans Ende springt
 if(!isFinite(v.duration)){v.currentTime=1e7;await new Promise(r=>{v.ondurationchange=()=>isFinite(v.duration)&&r();setTimeout(r,3000)});v.currentTime=0}
 const audio=listen?await sound(file):null;
 const dur=Math.min(isFinite(v.duration)?v.duration:1e9,audio&&!isFinite(v.duration)?audio.duration:1e9);
 return{name:name||file.name||"Aufnahme",file,size:file.size,url,video:v,w:v.videoWidth,h:v.videoHeight,dur,audio,db:audio?loud(audio):null,fps:30};
}
// Bei Videos reicht die Tonspur. Die ganze Datei zu laden dauert bei langen Aufnahmen Sekunden und scheitert bei sehr großen
const sound=async file=>{const pcm=async b=>new OfflineAudioContext(1,1,RATE).decodeAudioData(await b.arrayBuffer());try{const s=await window.Demux?.sound(file);if(s)return await pcm(s)}catch{}try{return await pcm(file)}catch{return null}};
function loud(buf){
 const n=Math.floor(buf.duration/HOP),step=Math.round(buf.sampleRate*HOP),out=new Float32Array(n),ch=[...Array(Math.min(2,buf.numberOfChannels))].map((_,i)=>buf.getChannelData(i));
 let px=0,py=0;const a=.984;                       // Hochpass gegen Brummen und Trittschall
 for(let i=0;i<n;i++){let s=0;for(let k=i*step,e=k+step;k<e;k++){let x=0;for(const c of ch)x+=c[k]||0;x/=ch.length;py=a*(py+x-px);px=x;s+=py*py}out[i]=Math.max(-90,10*Math.log10(s/step+1e-9))}
 return out}
const pct=(arr,p)=>{const s=Float32Array.from(arr).sort();return s[Math.floor((s.length-1)*p)]};
/* Pausen: Schwelle zwischen Grundrauschen und Sprache, mit Hysterese; kurze Lücken bleiben, Ränder bekommen Luft */
function speech(src,o={}){
 const{sens=.5,pause=.45,before=.09,after=.14,min=.14}=o;if(!src.db)return[[0,src.dur]];
 const lo=pct(src.db,.08),hi=pct(src.db,.92);if(hi-lo<8)return[[0,src.dur]];
 const on=lo+(hi-lo)*(.62-.36*sens),off=on-4;let act=false,st=0;const raw=[];
 for(let i=0;i<src.db.length;i++){const d=src.db[i];if(!act&&d>on){act=true;st=i}else if(act&&d<off){let j=i;while(j<src.db.length&&j<i+6&&src.db[j]<off)j++;if(j-i>=6||j===src.db.length){raw.push([st*HOP,i*HOP]);act=false}}}
 if(act)raw.push([st*HOP,src.dur]);
 const m=[];for(const r of raw){const l=m.at(-1);if(l&&r[0]-l[1]<pause)l[1]=r[1];else m.push([...r])}
 return m.filter(r=>r[1]-r[0]>=min).map(r=>[Math.max(0,r[0]-before),Math.min(src.dur,r[1]+after)]).reduce((a,r)=>{const l=a.at(-1);if(l&&r[0]<=l[1])l[1]=Math.max(l[1],r[1]);else a.push(r);return a},[])}
function segments(srcs,o){const out=[];srcs.forEach((s,i)=>{const sp=o.cut===false?[[0,s.dur]]:speech(s,o);let t=0;for(const[a,b]of sp){if(a-t>.02)out.push({s:i,a:t,b:a,on:false});out.push({s:i,a:a-t>.02?a:t,b,on:true});t=b}if(s.dur-t>.02)out.push({s:i,a:t,b:s.dur,on:false})});return out}

/* ---------- Zeitleiste ---------- */
const plan=Edit.plan;
const total=pl=>pl.length?pl.at(-1).at+pl.at(-1).len:0;
const at=(pl,t)=>{for(let i=pl.length-1;i>=0;i--)if(t>=pl[i].at-1e-6)return i;return 0};

/* ---------- Untertitel ----------
   Der Text ist bekannt (Skript). Wörter werden so auf die Sprechabschnitte verteilt, dass Länge und Satzzeichen zu den Pausen passen. */
const weight=w=>{const s=w.replace(/[^\p{L}\p{N}]/gu,"");const v=(s.match(/[aeiouyäöü]+/gi)||[]).length||1;return .14+v*.13+s.length*.012+(/\d/.test(s)?.25*s.replace(/\D/g,"").length:0)};
const stop=w=>/[.!?:;,–]["“”]?$/.test(w);
function align(text,runs){ // runs: [[a,b],…] einer Quelle
 const W=text.replace(/\[[^\]]*\]/g," ").split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x));if(!W.length||!runs.length)return[];
 const w=W.map(weight),n=W.length,cum=[0];w.forEach((x,i)=>cum.push(cum[i]+x));const T=runs.reduce((a,r)=>a+r[1]-r[0],0),k=T/cum[n];
 let R=runs;if(R.length>n)R=[...R].sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,n).sort((a,b)=>a[0]-b[0]);
 const m=R.length,INF=1e18,D=[new Float64Array(n+1).fill(INF)],B=[];D[0][0]=0;
 for(let j=1;j<=m;j++){const L=R[j-1][1]-R[j-1][0],d=new Float64Array(n+1).fill(INF),b=new Int32Array(n+1);for(let e=j;e<=n-(m-j);e++)for(let s=j-1;s<e;s++){if(D[j-1][s]>=INF)continue;const x=(cum[e]-cum[s])*k-L,c=D[j-1][s]+x*x/Math.max(.25,L)+(e<n&&!stop(W[e-1])?.09:0);if(c<d[e]){d[e]=c;b[e]=s}}D.push(d);B.push(b)}
 const out=[];let e=n;const parts=[];for(let j=m;j>0;j--){const s=B[j-1][e];parts.unshift([s,e]);e=s}
 parts.forEach(([s,e],j)=>{const[a,b]=R[j],f=(b-a)/(cum[e]-cum[s]);for(let i=s;i<e;i++)out.push({w:W[i],a:a+(cum[i]-cum[s])*f,b:a+(cum[i+1]-cum[s])*f})});return out}
/* Text je Quelle (bei Aufnahme pro Skriptteil) oder ein Text über alle Quellen hinweg */
function captions(srcs,segs,texts){
 const runs=srcs.map((_,i)=>segs.filter(g=>g.s===i&&g.on).map(g=>[g.a,g.b]).reduce((a,r)=>{const l=a.at(-1);if(l&&r[0]-l[1]<.03)l[1]=r[1];else a.push([...r]);return a},[]));
 if(Array.isArray(texts))return srcs.flatMap((_,i)=>align(texts[i]||"",runs[i]).map(w=>({...w,s:i})));
 const off=[];let t=0;srcs.forEach((s,i)=>{off[i]=t;t+=s.dur+10});return align(texts||"",runs.flatMap((r,i)=>r.map(([a,b])=>[a+off[i],b+off[i]]))).map(w=>{let i=off.length-1;while(w.a<off[i]-.001)i--;return{w:w.w,s:i,a:w.a-off[i],b:w.b-off[i]}})}
/* Wörter in Ausgabezeit und in Zeilen gruppiert */
function groups(words,pl,max=3){const o=[];for(const w of words){const mid=(w.a+w.b)/2,p=pl.find(p=>p.s===w.s&&mid>=p.a&&mid<=p.b);if(p)o.push({w:w.w,ref:w,p,a:p.at+Math.max(0,w.a-p.a),b:p.at+Math.min(p.len,w.b-p.a)})}
 o.sort((x,y)=>x.a-y.a);const jump=(x,y)=>x.p!==y.p&&(x.p.s!==y.p.s||y.p.a<x.p.b-.01||y.ref.a-x.ref.b>8);
 const g=[];for(const w of o){const l=g.at(-1);if(l&&!jump(l.words.at(-1),w)&&(l.words.length<max||l.words.length===max&&/[.!?]["“”]?$/.test(w.w)&&w.w.length<9)&&!/[.!?:]["“”]?$/.test(l.words.at(-1).w)&&l.words.map(x=>x.w).join(" ").length+w.w.length<max*7+9&&w.a-l.b<.35){l.words.push(w);l.b=w.b}else g.push({words:[w],a:w.a,b:w.b})}
 // Ein Untertitel wechselt genau mit dem Bild und bleibt nicht über dem nächsten Stück stehen
 const seg=t=>pl[at(pl,t+.001)];g.forEach((x,i)=>{const n=g[i+1],p=seg(x.words.at(-1).a);if(n){const q=seg(n.a);if(q&&q!==p&&n.a-q.at<.25)n.a=q.at}if(n&&n.a-x.b<.4)x.b=n.a;else x.b+=.25;const end=p?p.at+p.len:1e9;if(n&&x.b>end&&end>x.a)x.b=end});return g}

/* ---------- Grafiken auf die geschnittene Zeit legen ---------- */
// Eine Grafik hängt an einer Stelle im Original. Ist die Stelle weggeschnitten, rutscht sie auf den nächsten behaltenen Moment
function place(ov,pl,P){const T=total(pl);return(ov||[]).map(o=>{const G=GFX[o.tpl];if(!G)return null;const at=Edit.spot(o,pl);if(at==null)return null;
 const dur=Math.min(o.d,T-at);if(dur<.5)return null;const voll=o.mode==="voll",spec={...o.v,tpl:o.tpl,dur,bg:voll?o.bg||"main":"none",back:o.back,stay:voll,...(voll?{}:{dx:o.x,dy:o.y,gr:o.gr})};return{o,at,dur,voll,scrim:voll?0:G.scrim??.5,snd:o.snd??G.snd,spec}}).filter(Boolean).sort((a,b)=>a.at-b.at)}

/* ---------- Eigene Clips über der Stimme ---------- */
const over=(E,t)=>E.bro?.find(o=>t>=o.at-1e-4&&t<o.at+o.dur-1e-4)||null,hides=o=>!!o&&o.b.how!=="halb";
// Ein Bild so in einen Bereich legen, dass er gefüllt ist (fit: ganz zu sehen, dahinter unscharf)
function lay(c,m,x,y,w,h,{fit,fx=.5,fy=.5,z=1,gr}){c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);
 if(fit&&Math.abs(m.w/m.h-w/h)>.02){const s=Math.max(w/m.w,h/m.h)*1.15;c.save();c.filter=gr||"none";soft_(c,m,w,h,m.w*s/w,m.h*s/h);c.restore();c.fillStyle="rgba(0,0,0,.42)";c.fillRect(0,0,w,h)}
 const s=(fit?Math.min:Math.max)(w/m.w,h/m.h)*z,W=m.w*s,H=m.h*s;c.filter=gr||"none";pic(c,m,(w-W)*(fit&&W<=w?.5:fx),(h-H)*(fit&&H<=h?.5:fy),W,H);c.restore()}

/* ---------- Bild ---------- */
const GRADES={natur:["Natürlich",""],klar:["Klar","contrast(1.07) saturate(1.14)"],warm:["Warm","sepia(.16) saturate(1.18) contrast(1.03)"],kino:["Kino","contrast(1.13) saturate(.8) brightness(.95)"],sw:["Schwarzweiß","grayscale(1) contrast(1.12)"],kalt:["Kalt","hue-rotate(-10deg) saturate(.95) brightness(1.02)"],frisch:["Frisch","saturate(1.35) contrast(1.08) brightness(1.04)"],matt:["Matt","contrast(.88) saturate(.85) brightness(1.06)"],retro:["Retro","sepia(.38) contrast(1.05) saturate(1.1) brightness(.98)"],stimmung:["Stimmung","contrast(1.2) saturate(.9) brightness(.82)"],hell:["Hell","brightness(1.12) contrast(.96) saturate(1.05)"]};
const CAPS={mark:"Markiert",karaoke:"Mitlesen",color:"Farbwort",pop:"Aufpoppen",gross:"Ein Wort",tippen:"Getippt",box:"Kasten",plain:"Schlicht",fein:"Fein",strich:"Unterstrichen",etikett:"Etikett",steigen:"Aufsteigen"};
const asPic=v=>!v?null:v.src&&v.w?v:{src:v,w:v.videoWidth,h:v.videoHeight,rot:0};
function pic(c,m,x,y,w,h){if(!m.rot)return c.drawImage(m.src,x,y,w,h);const q=m.rot%180;c.save();c.translate(x+w/2,y+h/2);c.rotate(m.rot*Math.PI/180);c.drawImage(m.src,q?-h/2:-w/2,q?-w/2:-h/2,q?h:w,q?w:h);c.restore()}
// Unscharfer Hintergrund: klein weichzeichnen und groß ziehen, das ist um ein Vielfaches schneller als ein Weichzeichner in voller Größe
const SB=[0,1].map(()=>document.createElement("canvas"));
function soft_(c,m,W,H,kx,ky){const w=Math.round(W/12),h=Math.round(H/12),[a,b]=SB;for(const q of SB)if(q.width!==w||q.height!==h){q.width=w;q.height=h}const x=a.getContext("2d"),y=b.getContext("2d");x.imageSmoothingQuality="high";pic(x,m,(w-w*kx)/2,(h-h*ky)/2,w*kx,h*ky);y.filter=`blur(${Math.max(2,w*.035)}px)`;y.drawImage(a,-w*.06,-h*.06,w*1.12,h*1.12);c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(b,0,0,W,H)}
/* ---------- Übergänge zwischen Clips ---------- */
// Beim Export liegt immer nur ein Bild vor. Deshalb besteht jeder Übergang aus zwei Hälften: eine am Ende des alten Clips, eine am Anfang des neuen
const isTurn=(pl,i)=>i>0&&i<pl.length&&pl[i].s!==pl[i-1].s;
const half=(pl,i)=>Math.min(.26,pl[i-1].len*.45,pl[i].len*.45);
const turns=(E,pl)=>TURNS[E.turn]&&E.turn!=="hart"&&!["blende","unscharf","licht"].includes(E.turn)?pl.flatMap((p,i)=>isTurn(pl,i)&&!hides(over(E,p.at))?[{at:Math.max(0,p.at-(/blitz|stoerung/.test(E.turn)?.05:.22)),dur:.5,snd:/blitz|stoerung/.test(E.turn)?"tick":"wusch",spec:{}}]:[]):[];
// q läuft von -1 über 0 (der Schnitt) bis 1, k ist die Stärke
function turn(E,t,pl,i){if(!TURNS[E.turn]||E.turn==="hart")return null;for(const j of[i,i+1])if(isTurn(pl,j)){const h=half(pl,j),q=(t-pl[j].at)/h;if(h>.05&&q>-1&&q<1)return{q,k:1-Math.abs(q)}}return null}
function turnOver(c,W,H,E,{q,k}){const P=E.P;
 if(E.turn==="blitz"){c.fillStyle=`rgba(255,255,255,${(q<0?k**5:k**1.6).toFixed(3)})`;c.fillRect(0,0,W,H)}
 else if(E.turn==="unscharf"){const w=Math.round(W/12),h=Math.round(H/12),[a,b]=SB;for(const s of SB)if(s.width!==w||s.height!==h){s.width=w;s.height=h}const x=a.getContext("2d"),y=b.getContext("2d");x.drawImage(c.canvas,0,0,w,h);const r=w*.09*k;y.filter=`blur(${Math.max(.3,r)}px)`;y.drawImage(a,-r,-r,w+2*r,h+2*r);y.filter="none";c.save();c.globalAlpha=Math.min(1,k*2.2);c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";c.drawImage(b,0,0,W,H);c.restore()}
 // Bildstörung: Streifen rutschen zur Seite, dazu Farbsäume. Der Zufall hängt an der Stelle im Übergang, damit Vorschau und fertiges Video gleich aussehen
 else if(E.turn==="stoerung"){const n0=Math.floor((q+1)*8),r=i=>{const v=Math.sin(i*127.1+n0*311.7)*43758.5453;return v-Math.floor(v)},cv=c.canvas;for(let i=0;i<9;i++){const y=Math.floor(r(i)*H),h=Math.max(2,Math.floor((.02+.1*r(i+20))*H)),d=(r(i+40)-.5)*W*.5*k;if(y+h>H)continue;c.drawImage(cv,0,y,W,h,d,y,W,h);c.save();c.globalCompositeOperation="screen";c.globalAlpha=.5*k;c.fillStyle=i%2?"#f04":"#0cf";c.fillRect(0,y,W,h*.4);c.restore()}}
 // Lichtstreif: warmes Licht wandert einmal durchs Bild
 else if(E.turn==="licht"){const x=W*(.5+q*.75),g=c.createLinearGradient(x-W*.7,0,x+W*.7,H*.25);g.addColorStop(0,"rgba(255,90,20,0)");g.addColorStop(.35,"rgba(255,120,30,.75)");g.addColorStop(.5,"rgba(255,236,190,1)");g.addColorStop(.65,"rgba(255,120,30,.75)");g.addColorStop(1,"rgba(255,90,20,0)");c.save();c.globalCompositeOperation="screen";c.globalAlpha=k**.8;c.fillStyle=g;c.fillRect(0,0,W,H);c.restore()}
 else if(E.turn==="blende"){c.fillStyle=`rgba(0,0,0,${(k**1.4).toFixed(3)})`;c.fillRect(0,0,W,H)}
 else if(E.turn==="kreis"){const R=Math.hypot(W,H)/2,r=R*(1-k)**.8;c.fillStyle=P.main;c.beginPath();c.rect(0,0,W,H);if(r>1){c.moveTo(W/2+r,H/2);c.arc(W/2,H/2,r,0,Math.PI*2,true)}c.fill()}
 else if(E.turn==="flaeche"){const s=H*.12,x=v=>-s+(W+s*2)*clamp(v,0,1),band=(col,d)=>{const a=x(smooth(q-d)),b=x(smooth(1+q+d));if(b<=a)return;c.fillStyle=col;c.beginPath();c.moveTo(a+s,0);c.lineTo(b+s,0);c.lineTo(b-s,H);c.lineTo(a-s,H);c.closePath();c.fill()};band(P.main,.22);band(P.accent,0)}}
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
// Automatische Farben für den Clip, der gerade läuft: als Filter, ein Farbstich danach über tint
// Farbstimmung und die Regler von Hand
const look=E=>[GRADES[E.grade]?.[1],...[["brightness",E.hell],["contrast",E.kont],["saturate",E.satt]].map(([f,v])=>v?`${f}(${(1+v).toFixed(3)})`:"")].filter(Boolean).join(" ");
const tuned=(E,p)=>{const k=E.tune&&E.col?.[p?.s],g=look(E);return k?`brightness(${k.b}) contrast(${k.c}) saturate(${k.s}) ${g}`.trim():g};
function tint(c,E,p,x,y,w,h){const w0=E.warm||0,k=(E.tune&&E.col?.[p?.s]?.rgb||[1,1,1]).map((v,i)=>v*(1-(w0>0?w0*[0,.12,.45][i]:-w0*[.45,.12,0][i])));if(E.grade==="sw"||k.every(v=>v===1))return;c.save();c.globalCompositeOperation="multiply";c.fillStyle=`rgb(${k.map(v=>Math.round(v*255)).join(",")})`;c.fillRect(x,y,w,h);c.restore()}
// Lage des Ausschnitts: folgt dem Gesicht oder steht, wo die Regler ihn hinstellen. m: Bild, w und h: Bereich, z: Vergrößerung
const CAM=new WeakMap;
function aimed(E,p,t,m,w,h,z){const path=E.follow&&E.face?.[p?.s];if(!path){const k=Edit.keyAt(E.keys,p?.s,t);return k?[k.x,k.y]:[E.fx??.5,E.fy??.5]}const s=Math.max(w/m.w,h/m.h)*z,W=m.w*s,H=m.h*s,see=Math.min(1,w/W);let C=CAM.get(path);if(!C)CAM.set(path,C=new Map);const k=`${p.a}|${p.b}|${see.toFixed(2)}`;let K=C.get(k);if(!K){if(C.size>300)C.clear();C.set(k,K=Edit.follow(path,p.a,p.b,see))}
 const[x,y]=Edit.aim(K,p.a+clamp(t-p.at,0,p.len));return[W-w>1?clamp((x*W-w/2)/(W-w),0,1):.5,H-h>1?clamp((y*H-h*.42)/(H-h),0,1):.5]}
// Halb durchsichtig: erst für sich zeichnen, dann als Ganzes auflegen. Sonst schienen die Teile einer Grafik durcheinander durch
const LAY=document.createElement("canvas");
function veil(c,W,H,a,draw){if(a>=1)return draw(c);if(a<=0)return;if(LAY.width!==W||LAY.height!==H){LAY.width=W;LAY.height=H}const x=LAY.getContext("2d");x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.filter="none";x.clearRect(0,0,W,H);draw(x);c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=a;c.drawImage(LAY,0,0);c.restore()}
const dim=(c,o,x,y,w,h)=>{if(o<1){c.fillStyle=`rgba(0,0,0,${(1-o).toFixed(3)})`;c.fillRect(x,y,w,h)}};
function frame(c,W,H,E,t,pl,vid,top){ // E: Einstellungen, vid: Video-Element oder ausgelesenes Bild der aktuellen Quelle auf der richtigen Zeit, top: dasselbe für den Clip darüber
 const P=E.P,T=total(pl);c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter="none";
 if(t>=T&&E.end){Motion.draw(c,W,H,Math.min(t-T,E.endDur-.01),{tpl:"ende",dur:E.endDur,bg:"main",text:E.endText,sub:E.endSub},P);badge(c,W,H,E,t);return}
 const G=E.gfx||[],g=G.find(g=>t>=g.at&&t<g.at+g.dur),gt=g?t-g.at:0,cover=g?.voll?smooth(gt/.28)*(1-smooth((gt-g.dur+.24)/.24)):0,u=Math.min(W,H)/1080;
 const o=over(E,t),om=o&&asPic(top),on=om?.w?o:null,tall_=H>=W;
 const clip=c=>{const b=on.b,K=on.k,q=(t-on.at)/Math.max(.1,on.dur),gr=look(E),half=b.how==="halb",fit=b.how==="ganz"||half&&(b.kind==="bild"||b.mit),z=(b.move&&!b.mit?(fit?.92+.08*q:1+.09*q):1)*K.z,m=asPic(vid);c.fillStyle="#000";c.fillRect(0,0,W,H);
  const w=half&&!tall_?W/2:W,h=half&&tall_?H/2:H;lay(c,om,0,0,w,h,{fit,fx:K.fx,fy:K.fy,z,gr});tint(c,E,null,0,0,w,h);
  if(half&&m?.w){const p=pl[at(pl,t)],key=Edit.keyAt(E.keys,p?.s,t),z=(E.scale||1)*(key?.z||1),[fx,fy]=aimed(E,p,t,m,w,h,z);lay(c,m,W-w,H-h,w,h,{fx,fy,z,gr:tuned(E,p)});tint(c,E,p,W-w,H-h,w,h);dim(c,key?.o??1,W-w,H-h,w,h)}Farbe.apply(c,W,H,E);
  if(E.grade==="kino"){const k=H*(H>W?.055:.09);c.fillStyle="#000";c.fillRect(0,0,W,k);c.fillRect(0,H-k,W,k)}};
 const base=c=>{c.fillStyle="#000";c.fillRect(0,0,W,H);const i=at(pl,t),p=pl[i],m=asPic(vid),vw=m?.w,vh=m?.h;
  if(vw&&p){const key=Edit.keyAt(E.keys,p.s,t);let z=(key?.z||1)*(E.zoom&&(i+(E.beats?.filter(b=>b<=t+.001).length||0))%2?1.12:1)*(E.scale||1);if(E.push)z*=1+.07*(t-p.at)/Math.max(2.5,p.len);if(E.hit&&E.hits)for(const h of E.hits)if(t>h.a-.05&&t<h.b+.7){z*=1+.09*smooth((t-h.a+.05)/.14)*(1-smooth((t-h.b-.3)/.4));break}
   const gr=tuned(E,p),U=turn(E,t,pl,i);if(U&&E.turn==="zoom")z*=1+(U.q<0?.7:.4)*U.k**3;
   const shot=()=>{
   if(E.fit==="fit"&&Math.abs(vw/vh-W/H)>.02){const s=Math.max(W/vw,H/vh)*1.15;c.save();c.filter=gr||"none";soft_(c,m,W,H,vw*s/W,vh*s/H);c.restore();c.fillStyle="rgba(0,0,0,.42)";c.fillRect(0,0,W,H);const f=Math.min(W/vw,H/vh)*z;c.filter=gr||"none";pic(c,m,(W-vw*f)*(key?.x??.5),(H-vh*f)*(key?.y??.5),vw*f,vh*f)}
   else{const s=Math.max(W/vw,H/vh)*z,w=vw*s,h=vh*s,[fx,fy]=aimed(E,p,t,m,W,H,z);c.filter=gr||"none";pic(c,m,(W-w)*fx,(H-h)*fy,w,h)}c.filter="none";tint(c,E,p,0,0,W,H)};
   // Schwenk: das Bild rast zur Seite, daneben steht es gespiegelt, mehrere Lagen verwischen die Bewegung
   if(U&&E.turn==="schwenk"){const x=(U.q<0?-1:1)*W*.8*U.k**3,b=W*.16*U.k**2;for(let n=0;n<5;n++){const d=x+(n-2)*b*.4;c.save();c.globalAlpha=1/(n+1);c.translate(d,0);shot();c.translate(d<0?W*2:0,0);c.scale(-1,1);shot();c.restore()}}
   // Drehung: das Bild wirbelt heraus und wieder herein, vergrößert, damit keine Ecken fehlen
   else if(U&&E.turn==="dreh"){const a=(U.q<0?-1:1)*1.1*U.k**2.4,z=1+U.k**2*1.1;for(let n=0;n<4;n++){c.save();c.globalAlpha=1/(n+1);c.translate(W/2,H/2);c.rotate(a*(1-n*.07*U.k));c.scale(z,z);c.translate(-W/2,-H/2);shot();c.restore()}}
   else shot();
   Farbe.apply(c,W,H,E);dim(c,key?.o??1,0,0,W,H);if(U)turnOver(c,W,H,E,U);
   if(E.grade==="kino"){const b=H*(H>W?.055:.09);c.fillStyle="#000";c.fillRect(0,0,W,b);c.fillRect(0,H-b,W,b)}}};
 if(cover<1){if(on)on.k=Edit.itemAt(on.b,Edit.since(on,t));if(!on||on.k.o<1)base(c);if(on)veil(c,W,H,on.k.o,clip)}
 const f=`"${P.font}","Schibsted Grotesk",sans-serif`,wt=Motion.weight(P.font),tall=H>W*1.3;
 // Ganz bedeckende Grafik schiebt sich von unten ins Bild und nach oben wieder hinaus
 if(g?.voll){const a=smooth(gt/.28),b=smooth((gt-g.dur+.24)/.24);c.save();c.beginPath();c.rect(0,H*(1-a),W,H*(a-b));c.clip();Motion.draw(c,W,H,gt,g.spec,P);c.restore();c.setTransform(1,0,0,1,0,0)}
 else if(g){const e=smooth(gt/.25)*(1-smooth((gt-g.dur+.3)/.3));const k=g.o?.kf?.length?Edit.itemAt(g.o,gt):null;if(g.scrim){c.fillStyle=`rgba(8,7,12,${(g.scrim*e*(k?.o??1)).toFixed(3)})`;c.fillRect(0,0,W,H)}veil(c,W,H,k?.o??1,x=>Motion.draw(x,W,H,gt,k?{...g.spec,dx:k.x,dy:k.y,gr:k.gr}:g.spec,P))}
 if(E.hook&&E.hookText&&t<E.hookDur&&!g){const q=clamp(t/.25,0,1),o=clamp((E.hookDur-t)/.2,0,1),e=1-(1-q)**3;let S=74*u;c.font=`${wt} ${S}px ${f}`;const L=[];let l="";for(const w of E.hookText.split(/\s+/)){const n=l?l+" "+w:w;if(c.measureText(n).width>W*.74&&l){L.push(l);l=w}else l=n}if(l)L.push(l);
  const lh=S*1.42,y0=(tall?H*.16:H*.08);c.save();c.globalAlpha=e*o;c.translate(0,(1-e)*-60*u);c.textAlign="center";c.textBaseline="alphabetic";L.forEach((s,k)=>{const w=c.measureText(s).width+S*.8;c.fillStyle=P.accent;c.beginPath();c.roundRect((W-w)/2,y0+k*lh,w,lh+1,S*.2);c.fill()});c.fillStyle=Motion.con(P.accent,P.main)>=4.5?P.main:Motion.on(P.accent);L.forEach((s,k)=>c.fillText(s,W/2,y0+k*lh+S*1.05));c.restore()}
 const o2=E.subs&&cover<.5?E.subs.find(x=>t>=x.a-.02&&t<x.b):null;if(o2)second(c,W,H,E,o2.t,u,on?.b.how==="halb"&&tall_?.5:E.capY??.68);
 if(E.cap&&E.groups&&cover<.5){const g=E.groups.find(g=>t>=g.a-.02&&t<g.b);if(g)caption(c,W,H,on?.b.how==="halb"&&tall_?{...E,capY:.5}:E,t,g,u,f,wt)}
 if(E.bar&&T){c.fillStyle="rgba(255,255,255,.35)";c.fillRect(0,H-10*u,W,10*u);c.fillStyle=capColor(E);c.fillRect(0,H-10*u,W*clamp(t/T,0,1),10*u)}
 badge(c,W,H,E,t);
}
// Werbekennzeichnung oben links, unter der Leiste der Apps. ad: {text, sec}, ohne sec bleibt sie das ganze Video stehen (siehe kooperationen.js)
function badge(c,W,H,E,t){if(!E.ad||E.ad.sec&&t>=E.ad.sec)return;const u=Math.min(W,H)/1080,S=38*u,x=W*.055,y=H*(H>W*1.3?.1:.045);c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.filter="none";c.font=`700 ${S}px "Schibsted Grotesk",sans-serif`;c.textAlign="left";c.textBaseline="middle";const w=c.measureText(E.ad.text).width;c.fillStyle="rgba(0,0,0,.78)";c.beginPath();c.roundRect(x,y,w+S*1.1,S*1.7,S*.35);c.fill();c.fillStyle="#fff";c.fillText(E.ad.text,x+S*.55,y+S*.9);c.restore()}
// Übersetzung als ganzer Satz in höchstens drei Zeilen. Zeigt das Video beides, steht sie unter den Untertiteln, sonst an ihrer Stelle
function second(c,W,H,E,text,u,y0){const both=E.cap&&E.groups,f='"Schibsted Grotesk",sans-serif',mx=W*(H>W*1.5?.74:.8);let S=(both?44:58)*u,L;const fit=()=>{c.font=`650 ${S}px ${f}`;L=[];let l="";for(const w of text.split(" ")){const n=l?l+" "+w:w;if(l&&c.measureText(n).width>mx){L.push(l);l=w}else l=n}L.push(l)};fit();while(L.length>3&&S>24*u){S*=.9;fit()}
 const lh=S*1.34,cap=(E.capSize||78)*u,h=L.length*lh+S*.5,y=Math.min(H*.97-h,both?H*y0+cap*1.5:H*y0-h/2),w=Math.max(...L.map(s=>c.measureText(s).width));c.save();c.textAlign="center";c.textBaseline="alphabetic";c.fillStyle="rgba(12,12,16,.74)";c.beginPath();c.roundRect(W/2-w/2-S*.55,y,w+S*1.1,h,S*.34);c.fill();c.fillStyle="#fff";L.forEach((s,i)=>c.fillText(s,W/2,y+S*.25+lh*i+S*1.0));c.restore()}
// Ohne Projektfarbe wäre Weiß auf Weiß keine Hervorhebung, dann leuchtet sie gelb
const capColor=E=>/^#[0-9a-f]{6}$/i.test(E.capCol||"")?E.capCol:E.P.own?E.P.accent:"#ffe04a";
function caption(c,W,H,E,t,g,u,f,wt0){
 const P=E.P,st=E.capStyle,hi=capColor(E),hiInk=Motion.con(hi,P.main)>=4.5?P.main:Motion.on(hi),big=st==="gross",thin=st==="fein",wt=thin?600:wt0,S0=(E.capSize||78)*u*(big?1.75:1),mx=W*(H>W*1.5?.76:big?.86:.84),cur=g.words.findLastIndex(w=>t>=w.a-.02);
 const it=g.words.map(w=>({w,s:E.capUp?w.w.toUpperCase():big?w.w.replace(/[.,;:]+$/,""):w.w,k:!!w.ref?.k})),M=S=>{c.font=`${wt} ${S}px ${f}`;const sp=c.measureText(" ").width*(st==="mark"?1.25:st==="etikett"?1.75:1);it.forEach(x=>{x.m=x.k&&!big&&st!=="box"&&st!=="etikett"&&!thin?1.14:1;if(x.m!==1)c.font=`${wt} ${S*x.m}px ${f}`;x.W=c.measureText(x.s).width;if(x.m!==1)c.font=`${wt} ${S}px ${f}`});return sp},len=(L,sp)=>L.reduce((a,x)=>a+x.W+sp,-sp);
 let S=S0,sp=M(S),L=[it];if(len(it,sp)>mx&&it.length>2){let b=1,d=1e9;for(let i=1;i<it.length;i++){const q=Math.abs(len(it.slice(0,i),sp)-len(it.slice(i),sp));if(q<d){d=q;b=i}}L=[it.slice(0,b),it.slice(b)]}const mw=Math.max(...L.map(l=>len(l,sp)));if(mw>mx){S*=mx/mw;sp=M(S)}
 const lh=S*1.32,y=H*(E.capY??.68)-(L.length-1)*lh*.5,e=1-(1-clamp((t-g.a)/.14,0,1))**3,ov=big?1+.12*Math.sin(Math.PI*clamp((t-g.a)/.22,0,1)):1,z=(big?.6+.4*e:["tippen","etikett","steigen"].includes(st)||thin?1:.9+.1*e)*ov;
 c.save();c.translate(W/2,y);c.scale(z,z);c.textAlign="left";c.textBaseline="alphabetic";c.lineJoin="round";if(thin)c.globalAlpha=e;
 if(st==="box"){const w=Math.max(...L.map(l=>len(l,sp)));c.fillStyle=P.own?P.main:"rgba(16,15,20,.86)";c.beginPath();c.roundRect(-w/2-S*.4,-S*1.06,w+S*.8,S*1.5+(L.length-1)*lh,S*.26);c.fill()}
 const base=st==="box"?Motion.on(P.own?P.main:"#101014"):"#ffffff";
 L.forEach((l,li)=>{let x=-len(l,sp)/2;const yy=li*lh;for(const q of l){const i=it.indexOf(q),now=i===cur,past=i<=cur,s=S*q.m;c.font=`${wt} ${s}px ${f}`;
  const put=(col,o=1)=>{if(st!=="box"&&!thin){c.strokeStyle="rgba(0,0,0,.9)";c.lineWidth=s*.17;c.strokeText(q.s,x,yy)}else if(thin){c.shadowColor="rgba(0,0,0,.7)";c.shadowBlur=14*u;c.shadowOffsetY=3*u}c.fillStyle=col;c.fillText(q.s,x,yy);c.shadowColor="transparent"};
  if(st==="mark"&&now){const p=1-(1-clamp((t-q.w.a+.02)/.12,0,1))**3;c.save();c.translate(x+q.W/2,yy-s*.33);c.scale(.8+.2*p,.8+.2*p);c.fillStyle=hi;c.beginPath();c.roundRect(-q.W/2-s*.16,-s*.63,q.W+s*.32,s*1.26,s*.2);c.fill();c.restore();c.fillStyle=hiInk;c.fillText(q.s,x,yy)}
  else if(st==="karaoke"){put(base);const p=clamp((t-q.w.a)/Math.max(.05,q.w.b-q.w.a),0,1);if(p>0){c.save();c.beginPath();c.rect(x-s*.05,yy-s*1.1,(q.W+s*.1)*p,s*1.5);c.clip();c.fillStyle=hi;c.fillText(q.s,x,yy);c.restore()}}
  else if(st==="pop"){if(past){const p=clamp((t-q.w.a+.02)/.2,0,1),k=p<1?1-Math.exp(-6*p)*Math.cos(9*p):1;c.save();c.translate(x+q.W/2,yy-s*.33);c.scale(.5+.5*k,.5+.5*k);c.translate(-x-q.W/2,-yy+s*.33);put(q.k||now?hi:base);c.restore()}}
  else if(st==="tippen"){if(past){const n=Math.ceil(q.s.length*clamp((t-q.w.a+.03)/Math.max(.06,(q.w.b-q.w.a)*.6),0,1)),all=q.s;q.s=all.slice(0,n);put(q.k?hi:base);if(now){const w=c.measureText(q.s).width;c.fillStyle=hi;c.fillRect(x+w+s*.06,yy-s*.82,s*.09,s*1)}q.s=all}}
  // Ein Strich wie von Hand zieht sich unter dem gesprochenen Wort entlang
  else if(st==="strich"){put(q.k?hi:base);const p=clamp((t-q.w.a+.02)/.18,0,1),o=now?1:past?1-clamp((t-q.w.b)/.2,0,1):0;if(p>0&&o>0){c.save();c.globalAlpha*=o;c.lineCap="round";for(const[col,w]of[["rgba(0,0,0,.9)",.22],[hi,.12]]){c.strokeStyle=col;c.lineWidth=s*w;c.beginPath();c.moveTo(x,yy+s*.25);c.quadraticCurveTo(x+q.W*p*.5,yy+s*.14,x+q.W*p,yy+s*.22);c.stroke()}c.restore()}}
  // Jedes Wort klebt als eigener Streifen im Bild, leicht versetzt
  else if(st==="etikett"){if(past){const p=1-(1-clamp((t-q.w.a+.03)/.16,0,1))**3,m=q.k||now;c.save();c.translate(x+q.W/2,yy-s*.33);c.rotate((i%2?1:-1)*.022);c.scale(1.25-.25*p,1.25-.25*p);c.globalAlpha*=p;c.fillStyle=m?hi:"#ffffff";c.beginPath();c.roundRect(-q.W/2-s*.15,-s*.6,q.W+s*.3,s*1.2,s*.08);c.fill();c.fillStyle=m?hiInk:"#16131f";c.fillText(q.s,-q.W/2,s*.33);c.restore()}}
  // Wörter steigen hinter einer unsichtbaren Kante hoch
  else if(st==="steigen"){if(past){const p=1-(1-clamp((t-q.w.a+.03)/.24,0,1))**4;c.save();c.beginPath();c.rect(x-s*.2,yy-s*1.15,q.W+s*.4,s*1.5);c.clip();c.translate(0,(1-p)*s*1.4);put(q.k||now?hi:base);c.restore()}}
  else if(st==="gross")put(q.k?hi:base);
  else if(st==="color")put(now||q.k?hi:base);
  else put(q.k?hi:base);
  x+=q.W+sp}});c.restore()}

/* ---------- Tempo ---------- */
// Schneller oder langsamer, ohne dass die Stimme höher oder tiefer wird: kurze Stücke überlappend neu aneinanderlegen,
// jedes an der Stelle, die am besten zum Vorgänger passt (WSOLA)
function stretch(ch,sp){const n=ch[0].length,H=1024,W=2048,S=480,m=Math.ceil(n/sp),win=new Float32Array(W);for(let i=0;i<W;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/W);const out=ch.map(()=>new Float32Array(m+W)),x=(i)=>{let v=0;for(const c of ch)v+=c[i]||0;return v};let prev=0;
 for(let o=0,k=0;o<m;o+=H,k++){let p=Math.round(o*sp);if(k){const t=prev+H;let best=0,bv=-1e9;const E=[];for(let i=0;i<W;i+=8)E.push(x(t+i));for(let d=-S;d<=S;d+=4){let c=0,e=1e-6;for(let i=0,j=0;i<W;i+=8,j++){const v=x(p+d+i);c+=v*E[j];e+=v*v}const q=c/Math.sqrt(e);if(q>bv){bv=q;best=d}}p+=best}for(let c=0;c<ch.length;c++){const a=ch[c],b=out[c];for(let i=0;i<W;i++)b[o+i]+=(a[p+i]||0)*win[i]}prev=p}
 for(const b of out)for(let i=0;i<H&&i<m;i++)b[i]/=Math.max(.02,win[i]);return out.map(b=>b.subarray(0,m))}

/* ---------- Lautstärke ---------- */
// Lautheit nach ITU-R BS.1770 in LUFS, so wie TikTok, Instagram und YouTube messen. Pausen zählen nicht mit
function lufs(ch){const n=ch[0].length,B=4800,m=Math.floor(n/B),pw=new Float64Array(m);
 for(const c of ch){let x1=0,x2=0,y1=0,y2=0,z1=0,z2=0;for(let b=0,i=0;b<m;b++){let s=0;for(const e=i+B;i<e;i++){const x=c[i],y=1.53512485958697*x-2.69169618940638*x1+1.19839281085285*x2+1.69065929318241*y1-.73248077421585*y2,z=y-2*y1+y2+1.99004745483398*z1-.99007225036621*z2;x2=x1;x1=x;y2=y1;y1=y;z2=z1;z1=z;s+=z*z}pw[b]+=s/B}}
 const W=[];for(let i=0;i+4<=m;i++)W.push((pw[i]+pw[i+1]+pw[i+2]+pw[i+3])/4);const db=p=>-.691+10*Math.log10(p+1e-20),avg=a=>a.reduce((s,x)=>s+x,0)/a.length,A=W.filter(p=>db(p)>-70);if(!A.length)return-Infinity;const g=db(avg(A))-10;return db(avg(A.filter(p=>db(p)>=g)))}
const LOUD=-14;
// Jeder Clip mit Sprache wird für sich auf dieselbe Lautstärke gebracht. Clips ohne Sprache bekommen denselben Wert wie der Rest, sonst würde ihr Rauschen laut
function levels(srcs,pl){const own=srcs.map((s,i)=>{const a=s.audio,P=pl.filter(p=>p.s===i);if(!a||!P.length)return null;const N=P.reduce((x,p)=>x+Math.round(p.len*RATE),0),ch=[...Array(2)].map(()=>new Float32Array(N));let o=0;for(const p of P){const i0=Math.round(p.a*a.sampleRate),m=Math.round(p.len*RATE);ch.forEach((c,j)=>c.set(a.getChannelData(Math.min(j,a.numberOfChannels-1)).subarray(i0,i0+m),o));o+=m}
  const db=s.db||loud(a);return{l:lufs(ch),talk:pct(db,.92)-pct(db,.08)>=8,N}}),gain=l=>clamp(10**((LOUD-l)/20),.2,10),T=own.filter(x=>x?.talk&&isFinite(x.l)),any=T.length?T:own.filter(x=>x&&isFinite(x.l));
 if(!any.length)return null;const all=gain(any.reduce((a,x)=>a+x.l*x.N,0)/any.reduce((a,x)=>a+x.N,0));return own.map(x=>x?.talk&&isFinite(x.l)?gain(x.l):all)}
// Spitzen kurz leiser machen statt sie abzuschneiden: in Schritten von einer Millisekunde, fünf davon im Voraus
function limit(L,R,top=.84){const H=48,m=Math.ceil(L.length/H)+1,need=new Float32Array(m+6).fill(1);let hit=false;for(let b=0;b<m;b++){let p=0;for(let i=b*H,e=Math.min(L.length,i+H);i<e;i++)p=Math.max(p,Math.abs(L[i]),Math.abs(R[i]));if(p>top){need[b]=top/p;hit=true}}if(!hit)return;
 const g=new Float32Array(m+1);let v=1;for(let b=0;b<=m;b++){let t=1;for(let j=-1;j<=5;j++)t=Math.min(t,need[Math.max(0,b+j)]??1);v=t<v?Math.max(t,v-(1-t)/4):Math.min(t,v+(1-v)*.012+1e-5);g[b]=v}
 for(let b=0;b<m;b++)for(let i=b*H,j=0;j<H&&i<L.length;i++,j++){const q=g[b]+(g[b+1]-g[b])*j/H;L[i]*=q;R[i]*=q}}

/* ---------- Ton mischen ---------- */
function mix(srcs,pl,E,len,music){
 // Ohne Rauschen, wenn es so eingestellt und fertig gerechnet ist (stimme.js)
 srcs=srcs.map(s=>E.clean&&s.clean?.k===E.clean?{...s,audio:s.clean}:s);
 const sp=E.speed||1;let n=Math.ceil(len*RATE),vol=E.level!==false?levels(srcs,pl):null,k=vol?1.4:1,L=new Float32Array(n),R=new Float32Array(n),fade=Math.round(.006*RATE);
 for(const p of pl){const a=srcs[p.s].audio;if(!a)continue;const v=vol?.[p.s]??1,c0=a.getChannelData(0),c1=a.numberOfChannels>1?a.getChannelData(1):c0,i0=Math.round(p.a*a.sampleRate),o0=Math.round(p.at*RATE),m=Math.min(Math.round(p.len*RATE),n-o0);const K=E.keys?.some(k=>k.s===p.s&&k.v!=null)?Array.from({length:Math.ceil(m/480)+1},(_,j)=>Edit.keyAt(E.keys,p.s,p.at+j*480/RATE).v):null;for(let i=0;i<m;i++){const j=i/480|0,g=v*Math.min(1,i/fade,(m-i)/fade)*(K?K[j]+(K[j+1]-K[j])*(i/480-j):1);L[o0+i]=(c0[i0+i]||0)*g;R[o0+i]=(c1[i0+i]||0)*g}}
 // Ton der eingeblendeten Clips, wenn er gewünscht ist
 for(const o of E.bro||[]){const a=o.m?.audio;if(!a||!o.b.vol)continue;const A=[0,1].map(j=>a.getChannelData(Math.min(j,a.numberOfChannels-1)).subarray(Math.round((o.a??o.b.a??0)*a.sampleRate),Math.round(((o.a??o.b.a??0)+o.dur)*a.sampleRate))),l=vol?lufs(A):-Infinity,v=o.b.vol*(isFinite(l)?clamp(10**((LOUD-l)/20),.2,4):1),o0=Math.round(o.at*RATE),m=Math.min(A[0].length,n-o0),fd=RATE*.03;for(let i=0;i<m;i++){const g=v*Math.min(1,i/fd,(m-i)/fd);L[o0+i]+=A[0][i]*g;R[o0+i]+=A[1][i]*g}}
 if(sp!==1){[L,R]=stretch([L,R],sp);n=L.length}
 if(music){const a=music.getChannelData(0),b=music.numberOfChannels>1?music.getChannelData(1):a,M=a.length,v=(E.musicVol??.12)*k;let env=0;for(let i=0;i<n;i++){env+=((Math.abs(L[i])>.03?1:0)-env)*(Math.abs(L[i])>.03?.002:.00004);const g=v*(1.7-.7*env)*Math.min(1,(n-i)/(RATE*.8));L[i]+=a[i%M]*g;R[i]+=b[i%M]*g}}
 if(E.sfx!==false)Sfx.add(L,R,[...(E.gfx||[]),...(E.snd||[]),...turns(E,pl)],(E.sfxVol??.4)*k,sp);
 limit(L,R);
 for(let i=0;i<n;i++){L[i]=soft(L[i]);R[i]=soft(R[i])}return[L,R]}
const soft=x=>Math.abs(x)<.8?x:Math.sign(x)*(.8+.19*Math.tanh((Math.abs(x)-.8)/.19));

/* ---------- MP4 schreiben (H.264 + Ton, Index vorn) ---------- */
function mux(V,A,W,H,fps){
 const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255],str=s=>[...s].map(x=>x.charCodeAt(0)),Z=n=>Array(n).fill(0),box=(t,...p)=>{const b=p.flat();return[...u32(b.length+8),...str(t),...b]},full=(t,v,fl,...p)=>box(t,[v,0,0,fl],...p),mat=[...u32(65536),...Z(12),...u32(65536),...Z(12),...u32(0x40000000)];
 const tr=[{...V,ts:fps*512,vid:1}];if(A)tr.push({...A,ts:RATE});
 // Bild und Ton in Halbsekunden-Paketen verschachteln, damit Player sofort starten
 for(const t of tr){t.chunks=[];let c=null,d=0,lim=0;for(const s of t.samples){if(!c||d>=lim){c={n:0,size:0,from:d/t.ts,data:[]};t.chunks.push(c);lim=d+t.ts/2}c.n++;c.size+=s.data.length;c.data.push(s.data);d+=s.dur}t.dur=d}
 const order=tr.flatMap(t=>t.chunks.map(c=>({t,c}))).sort((a,b)=>a.c.from-b.c.from||(a.t.vid?-1:1));
 const stts=t=>{const r=[];for(const s of t.samples){const l=r.at(-1);if(l&&l[1]===s.dur)l[0]++;else r.push([1,s.dur])}return full("stts",0,0,u32(r.length),r.flatMap(x=>[...u32(x[0]),...u32(x[1])]))};
 const stsc=t=>{const r=[];t.chunks.forEach((c,i)=>{if(!r.length||r.at(-1)[1]!==c.n)r.push([i+1,c.n])});return full("stsc",0,0,u32(r.length),r.flatMap(x=>[...u32(x[0]),...u32(x[1]),...u32(1)]))};
 const desc=b=>{const l=b.length;return[3,...len(23+l),0,0,0,4,...len(15+l),0x40,0x15,0,0,0,...u32(192000),...u32(128000),5,...len(l),...b,6,...len(1),2]},len=n=>[0x80,0x80,0x80,n];
 const opus=b=>{const d=new DataView(b.buffer,b.byteOffset);return box("dOps",[0,b[9]||2],u16(d.getUint16(10,true)),u32(RATE),[0,0,0])};
 const entry=t=>t.vid?box("avc1",Z(6),u16(1),Z(16),u16(W),u16(H),u32(0x480000),u32(0x480000),Z(4),u16(1),Z(32),u16(24),[255,255],box("avcC",[...t.desc]),box("colr",str("nclx"),u16(1),u16(1),u16(1),[0])):box(t.opus?"Opus":"mp4a",Z(6),u16(1),Z(8),u16(2),u16(16),Z(4),u32(RATE*65536),t.opus?opus(t.desc):full("esds",0,0,desc([...t.desc])));
 const ms=t=>Math.round(t.dur/t.ts*1000),D=Math.max(...tr.map(ms));
 const moov=off=>box("moov",full("mvhd",0,0,Z(8),u32(1000),u32(D),u32(65536),u16(256),Z(10),mat,Z(24),u32(tr.length+1)),...tr.map((t,i)=>{t.co=order.filter(o=>o.t===t).map(o=>o.c.pos+off);return box("trak",full("tkhd",0,3,Z(8),u32(i+1),Z(4),u32(ms(t)),Z(8),Z(4),u16(t.vid?0:256),Z(2),mat,u32(t.vid?W*65536:0),u32(t.vid?H*65536:0)),box("mdia",full("mdhd",0,0,Z(8),u32(t.ts),u32(t.dur),u16(0x55c4),Z(2)),full("hdlr",0,0,Z(4),str(t.vid?"vide":"soun"),Z(12),str(t.vid?"Video":"Ton"),[0]),box("minf",t.vid?full("vmhd",0,1,Z(8)):full("smhd",0,0,Z(4)),box("dinf",full("dref",0,0,u32(1),full("url ",0,1))),box("stbl",full("stsd",0,0,u32(1),entry(t)),stts(t),...(t.vid?[full("stss",0,0,u32(t.samples.filter(s=>s.key).length),t.samples.flatMap((s,i)=>s.key?u32(i+1):[]))]:[]),stsc(t),full("stsz",0,0,u32(0),u32(t.samples.length),t.samples.flatMap(s=>u32(s.data.length))),full("stco",0,0,u32(t.co.length),t.co.flatMap(u32))))))}));
 let pos=0;for(const o of order){o.c.pos=pos;pos+=o.c.size}const ftyp=box("ftyp",str("isom"),u32(512),str("isomiso2avc1mp41")),m0=moov(0).length;
 return new Blob([new Uint8Array(ftyp),new Uint8Array(moov(ftyp.length+m0+8)),new Uint8Array([...u32(pos+8),...str("mdat")]),...order.flatMap(o=>o.c.data)],{type:"video/mp4"})}

/* ---------- Export ---------- */
async function audioTrack(ch,len){if(!window.AudioEncoder)return null;let cfg=null;for(const codec of["mp4a.40.2","opus"]){const k={codec,sampleRate:RATE,numberOfChannels:2,bitrate:codec==="opus"?160000:192000};const s=await AudioEncoder.isConfigSupported(k).catch(()=>null);if(s?.supported){cfg=k;break}}if(!cfg)return null;
 const samples=[];let desc=null,err=null;const enc=new AudioEncoder({output(c,m){if(m?.decoderConfig?.description){const d=m.decoderConfig.description;desc=new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d.slice(0))}const b=new Uint8Array(c.byteLength);c.copyTo(b);samples.push({data:b,dur:Math.round((c.duration||(cfg.codec==="opus"?2e4:1024/RATE*1e6))*RATE/1e6)})},error(e){err=e}});enc.configure(cfg);
 const n=ch[0].length,N=4800,skip=cfg.codec==="opus"?0:1024;for(let i=skip,t=0;i<n;i+=N,t+=N){const m=Math.min(N,n-i),d=new Float32Array(m*2);d.set(ch[0].subarray(i,i+m),0);d.set(ch[1].subarray(i,i+m),m);const a=new AudioData({format:"f32-planar",sampleRate:RATE,numberOfFrames:m,numberOfChannels:2,timestamp:Math.round(t/RATE*1e6),data:d});enc.encode(a);a.close();if(enc.encodeQueueSize>40)await new Promise(r=>setTimeout(r,2))}
 await enc.flush();enc.close();if(err)throw err;return desc?{samples,desc,opus:cfg.codec==="opus"}:null}
// Springen und warten, bis das neue Bild da ist. Das Bild meldet sich oft schon vor dem Ende des Sprungs, deshalb wird von Anfang an darauf gehört
const seek=(v,t)=>new Promise(r=>{if(Math.abs(v.currentTime-t)<.004&&v.readyState>1)return r();let there=false,shown=!v.requestVideoFrameCallback,id=0;
 const end=()=>{clearTimeout(x);v.removeEventListener("seeked",ok);if(id)v.cancelVideoFrameCallback(id);r()},ok=()=>{there=true;if(shown)return end();clearTimeout(x);x=setTimeout(end,120)};
 const hear=()=>id=v.requestVideoFrameCallback((_,m)=>{id=0;if(Math.abs(m.mediaTime-t)>.15)return hear();shown=true;if(there)end()});
 let x=setTimeout(end,4000);v.addEventListener("seeked",ok);if(!shown)hear();v.currentTime=t});
const bytes=d=>new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d.slice(0));
async function videoConfig(W,H,fps,bitrate){for(const codec of["avc1.640028","avc1.4d0028","avc1.42e028"])for(const hw of["prefer-hardware","no-preference"]){const k={codec,width:W,height:H,bitrate,framerate:fps,hardwareAcceleration:hw,avc:{format:"avc"}};const s=await VideoEncoder.isConfigSupported(k).catch(()=>null);if(s?.supported)return k}return null}
// Erst der schnelle Weg: Bilder direkt aus der Datei lesen. Klappt das nicht, wird das Video einmal in Echtzeit abgespielt
async function render(srcs,segs,E,o){let fast=null;const tops=new Map;if(!o.slow&&window.Demux&&window.VideoDecoder)try{fast=[];for(const s of srcs)fast.push(s.file&&segs.some(g=>g.on&&srcs[g.s]===s)?await Demux.open(s.file):null)}catch(e){console.info("Export in Echtzeit:",e.message);fast?.forEach(r=>r?.close());fast=null}
 try{const r=await render1(srcs,segs,E,o,fast,tops);return r&&{...r,fast:!!fast}}catch(e){if(!fast||e?.code==="browser")throw e;console.info("Export noch einmal in Echtzeit:",e.message);return await render1(srcs,segs,E,o,null,tops)}finally{for(const r of tops.values())r.close();fast?.forEach(r=>r?.close())}}
// Bilder eines eingeblendeten Clips: direkt aus der Datei, sonst durch Springen im Video
async function reader(m){const v=m.video,el={async at(t){await seek(v,t);return asPic(v)},close(){}};if(!window.Demux||!window.VideoDecoder)return el;let r=null;try{r=await Demux.open(m.file)}catch{return el}return{async at(t){if(r)try{return await r.at(t)}catch(e){console.info("Clip über das Video-Element:",e.message);r.close();r=null}return el.at(t)},close(){r?.close()}}}
async function render1(srcs,segs,E,{W,H,music,onp=()=>{},stop=()=>false},fast,tops){
 if(!window.VideoEncoder)throw{code:"browser"};await Motion.fonts(E.P);
 const pl=plan(segs,E.ord),T=total(pl),len=T+(E.end?E.endDur:0),sp=E.speed||1,fps=30/sp,FPS=30,play=new Map,cv=document.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d",{alpha:false});
 const cfg=await videoConfig(W,H,FPS,10e6);if(!cfg)throw{code:"browser"};
 const V={samples:[],desc:null};let err=null;const enc=new VideoEncoder({output(ch,m){if(m?.decoderConfig?.description){V.desc=bytes(m.decoderConfig.description)}const b=new Uint8Array(ch.byteLength);ch.copyTo(b);V.samples.push({data:b,dur:512,key:ch.type==="key"})},error(e){err=e}});enc.configure(cfg);
 let n=0;const N=Math.round(len*fps);
 // from: Beginn des Stücks. Das erste Bild danach liegt durchs Runden manchmal knapp davor und bekäme sonst noch Untertitel und Zoom des alten Stücks
 const topAt=async t=>{const o=t<T?over(E,t):null;if(!o)return null;if(o.m.img)return o.m.img;let r=tops.get(o.m);if(!r)tops.set(o.m,r=await reader(o.m));return r.at(Math.min(o.m.dur-.02,(o.a??o.b.a??0)+Math.max(0,t-o.at)))};
 const put=async(v,from=0)=>{const t=Math.max(from,n/fps),top=E.bro?.length?await topAt(t):null;frame(c,W,H,E,t,pl,v,top);const f=new VideoFrame(cv,{timestamp:Math.round(n*1e6/FPS),duration:Math.round(1e6/FPS)});enc.encode(f,{keyFrame:n%60===0});f.close();n++;if(n%6===0)onp(n/N*.96)};
 const drain=async m=>{while(enc.encodeQueueSize>m)await new Promise(r=>setTimeout(r,5))};
 if(fast)for(const p of pl){const e=Math.round((p.at+p.len)*fps);while(n<e){await put(await fast[p.s].at(Math.min(p.b-.004,p.a+n/fps-p.at)),p.at);if(enc.encodeQueueSize>6)await drain(3);if(n%12===0)await new Promise(r=>setTimeout(r));if(stop()){enc.close();return null}if(err)throw err}}
 // Eigene Video-Elemente: Wer nebenbei in der Vorschau spult oder die Seite wechselt, hält sonst den Export an
 else for(const p of pl){const s=srcs[p.s];let v=play.get(s);if(!v){play.set(s,v=document.createElement("video"));v.muted=true;v.playsInline=true;v.preload="auto";await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(Error("Video nicht lesbar"));v.src=s.url})}await seek(v,p.a);const endN=()=>Math.round((p.at+p.len)*fps);if(n<endN())await put(v,p.at);
  await new Promise((res,rej)=>{let done=false,idle=0,lastN=n;const fin=()=>{if(done)return;done=true;clearInterval(w);v.pause();res()};
   const step=async(_,m)=>{if(done)return;if(stop()||err)return fin();const upto=Math.min(endN(),Math.floor((p.at+m.mediaTime-p.a+.5/fps)*fps)+1);while(n<upto){
    // Solange ein eigener Clip geholt wird, wartet die Aufnahme darunter
    const hold=over(E,n/fps);if(hold)v.pause();await put(v,p.at);if(done)return;if(hold&&n>=upto&&n<endN()&&m.mediaTime<p.b-.5/fps)v.play().catch(()=>{})}
   if(m.mediaTime>=p.b-.5/fps||n>=endN())return fin();if(enc.encodeQueueSize>10){v.pause();await drain(3);if(!done)v.play().catch(()=>{})}v.requestVideoFrameCallback(step)};
   const w=setInterval(()=>{if(n===lastN){if(++idle>6||v.ended)fin()}else{idle=0;lastN=n}},500);v.requestVideoFrameCallback(step);v.play().catch(rej)});
  if(stop()){enc.close();return null}if(err)throw err;while(n<endN()){await put(v,p.at);if(n%10===0)await drain(8)}}
 while(n<N){await put(null);await drain(8);if(stop()){enc.close();return null}}
 await enc.flush();enc.close();if(err)throw err;if(E.sfx!==false)await Sfx.ready([...(E.gfx||[]),...(E.snd||[])]);const A=srcs.some(s=>s.audio)||music||E.sfx!==false&&E.snd?.length||E.bro?.some(o=>o.b.vol&&o.m?.audio)?await audioTrack(mix(srcs,pl,E,len,music),len/sp):null;onp(1);
 return{blob:mux(V,A,W,H,FPS),dur:len/sp,audio:!!A,opus:!!A?.opus}}

/* ---------- Übergabe an andere Programme ---------- */
const tc=(t,s=",")=>{const m=Math.round(t*1000),p=(n,l=2)=>String(n).padStart(l,"0");return`${p(Math.floor(m/36e5))}:${p(Math.floor(m/6e4)%60)}:${p(Math.floor(m/1e3)%60)}${s}${p(m%1000,3)}`};
const srt=g=>g.map((x,i)=>`${i+1}\n${tc(x.a)} --> ${tc(x.b)}\n${x.words.map(w=>w.w).join(" ")}\n`).join("\n");
/* Lage, Zoom, Deckkraft und Lautstärke gehen als Keyframes mit. Maßstab 1 heißt dort: ganz im Bild. Die Lage zählt in Hundertsteln der Bildhöhe ab der Mitte, nach oben positiv */
function pose(E,p,t,m,W,H){const k=Edit.keyAt(E.keys,p.s,t),z=(E.scale||1)*(k?.z||1),fit=E.fit==="fit",s=(fit?Math.min:Math.max)(W/m.w,H/m.h)*z,[fx,fy]=fit?[k?.x??.5,k?.y??.5]:aimed(E,p,t,m,W,H,z),n=v=>+v.toFixed(4)+0;
 return{scale:Array(2).fill(n(s/Math.min(W/m.w,H/m.h))).join(" "),position:`${n((W-m.w*s)*(fx-.5)/H*100)} ${n(-(H-m.h*s)*(fy-.5)/H*100)}`,blend:String(n(k?.o??1)),volume:n(Math.max(-96,20*Math.log10(Math.max(1e-5,k?.v??1))))+"dB"}}
function fcpxml(srcs,segs,name,E,[W,H]){const X=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),F=srcs[0].fps||30,[num,den]={23.976:[1001,24000],24:[1,24],25:[1,25],29.97:[1001,30000],30:[1,30],50:[1,50],59.94:[1001,60000],60:[1,60]}[F]||[1,30],q=t=>`${Math.round(t*den/num)*num}/${den}s`,pl=plan(segs,E.ord);
 const moves=p=>{const face=E.fit!=="fit"&&E.follow&&E.face?.[p.s],T=[p.at,p.at+p.len,...(E.keys||[]).filter(k=>k.s===p.s&&k.at>p.at&&k.at<p.at+p.len).map(k=>k.at),...(face?Array.from({length:Math.floor(p.len)},(_,i)=>p.at+i+1):[])].filter((t,i,a)=>a.indexOf(t)===i).sort((a,b)=>a-b),L=T.map(t=>[q(p.a+t-p.at),pose(E,p,t,srcs[p.s],W,H)]);
  const adj=(tag,keys,none)=>{const still=Object.entries(keys).filter(([,k])=>L.every(l=>l[1][k]===L[0][1][k])),go=Object.entries(keys).filter(([,k])=>!still.some(s=>s[1]===k));if(!go.length&&still.every(([,k])=>L[0][1][k]===none[k]))return"";
   return`<${tag}${still.map(([a,k])=>` ${a}="${L[0][1][k]}"`).join("")}>${go.map(([a,k])=>`<param name="${a}"><keyframeAnimation>${L.map(l=>`<keyframe time="${l[0]}" value="${l[1][k]}"/>`).join("")}</keyframeAnimation></param>`).join("")}</${tag}>`};
  return adj("adjust-transform",{position:"position",scale:"scale"},{position:"0 0",scale:"1 1"})+adj("adjust-blend",{amount:"blend"},{blend:"1"})+adj("adjust-volume",{amount:"volume"},{volume:"0dB"})};
 return`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.9">\n <resources>\n  <format id="r0" frameDuration="${num}/${den}s" width="${srcs[0].w}" height="${srcs[0].h}"/>\n  <format id="r1" frameDuration="${num}/${den}s" width="${W}" height="${H}"/>\n${srcs.map((s,i)=>`  <asset id="a${i}" name="${X(s.name)}" start="0s" duration="${q(s.dur)}" hasVideo="1" hasAudio="${s.audio?1:0}" format="r0" audioSources="1" audioChannels="2" audioRate="48000"><media-rep kind="original-media" src="file:///${encodeURIComponent(s.name)}"/></asset>`).join("\n")}\n </resources>\n <library><event name="ContentOS"><project name="${X(name)}"><sequence format="r1" duration="${q(total(pl))}" tcStart="0s" tcFormat="NDF"><spine>\n${pl.map(p=>`  <asset-clip ref="a${p.s}" name="${X(srcs[p.s].name)}" offset="${q(p.at)}" start="${q(p.a)}" duration="${q(p.len)}" format="r0">${moves(p)}</asset-clip>`).join("\n")}\n </spine></sequence></project></event></library>\n</fcpxml>\n`}
// Alle Farben einer Aufnahme als .cube: Eine Tafel mit allen Farben läuft durch dieselben Schritte wie das Bild. Ohne Ergebnis, wenn nichts eingestellt ist
function colorFile(E,s,name){const N=33,p={s};if(!tuned(E,p)&&!E.warm&&!(E.tune&&E.col?.[s]?.rgb)&&!Farbe.on(E))return null;const mk=()=>{const v=document.createElement("canvas");v.width=N*N;v.height=N;return v.getContext("2d",{willReadFrequently:true})},a=mk(),c=mk(),I=a.createImageData(N*N,N);
 for(let b=0,o;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){o=4*(g*N*N+b*N+r);I.data.set([r,g,b].map(x=>Math.round(x/(N-1)*255)),o);I.data[o+3]=255}a.putImageData(I,0,0);c.filter=tuned(E,p)||"none";c.drawImage(a.canvas,0,0);c.filter="none";tint(c,E,p,0,0,N*N,N);Farbe.apply(c,N*N,N,E);
 const d=c.getImageData(0,0,N*N,N).data,px=new Uint8Array(N**3*4);for(let b=0,i=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++,i+=4)px.set(d.subarray(4*(g*N*N+b*N+r),4*(g*N*N+b*N+r)+4),i);return Edit.cubeText(px,N,name)}
const RATES=[23.976,24,25,29.97,30,50,59.94,60],nearest=f=>RATES.reduce((a,b)=>Math.abs(b-f)<Math.abs(a-f)?b:a);
// Bilder pro Sekunde: steht in der Datei. Nur wenn sie sich nicht lesen lässt, läuft das Video kurz an
async function measureFps(s){try{const f=await Demux.fps(s.file);if(f)return nearest(f)}catch{}const v=s.video;if(!v.requestVideoFrameCallback)return 30;const d=[];let l=null;await new Promise(r=>{const x=setTimeout(r,1500);const f=(_,m)=>{if(l!=null&&m.mediaTime>l)d.push(m.mediaTime-l);l=m.mediaTime;if(d.length>14){clearTimeout(x);r()}else v.requestVideoFrameCallback(f)};v.requestVideoFrameCallback(f);v.play().catch(r)});v.pause();v.currentTime=0;if(d.length<4)return 30;return nearest(1/pct(d,.3))}
const sample=(c,W,H,E,t,groups)=>{const g=groups.find(g=>t>=g.a-.02&&t<g.b);if(g){c.save();caption(c,W,H,E,t,g,Math.min(W,H)/1080,`"${E.P.font}","Schibsted Grotesk",sans-serif`,Motion.weight(E.P.font));c.restore()}};
return{pic,reader,over,sound,lufs,stretch,sample,place,turns,isTurn,GRADES,CAPS,capColor,bytes,videoConfig,audioTrack,loud,load,speech,segments,plan,total,at,captions,groups,align,frame,render,mux,srt,fcpxml,colorFile,measureFps,seek,mix,RATE};
})();
