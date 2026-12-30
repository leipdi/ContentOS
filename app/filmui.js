// Oberfläche für Videos nur aus Grafiken. Die Regeln stehen in film.js, gezeichnet wird mit motion.js.
// Der Film liegt im Post unter „film“. Er erscheint im Schritt „Schnitt“, solange film.on gesetzt ist.
const F={id:null,sel:null,t:0,play:false,tab:"szene",hist:[],redo:[],busy:null,music:null,voice:null,rec:null,add:false};
const film=()=>cur()?.film,fOn=()=>S.view==="post"&&S.stage==="schnitt"&&!!film()?.on;
const fSel=()=>film().scenes.find(s=>s.id===F.sel)||film().scenes[0];
const fLen=()=>Film.total(film().scenes);

/* ---------- Ändern mit Rückgängig ---------- */
const fSnap=()=>JSON.stringify(film());
// last: der Stand, den diese Oberfläche kennt. Weicht der Post davon ab, war es Claude
const fKeep=()=>{F.last=fSnap();up()};
function fChange(f){F.hist.push(fSnap());if(F.hist.length>80)F.hist.shift();F.redo=[];f(film());fKeep();fDraw()}
const filmBack=()=>{const h=F.hist,n=h.length;return()=>fOn()&&F.id===S.id&&F.hist===h&&h.length===n?FA.fundo():GONE};
function fUndo(a,b){if(!a.length||F.id!==S.id)return;fPause();b.push(fSnap());cur().film=JSON.parse(a.pop());fKeep();fDraw()}
let fTimer=0;
// Tippen und Regler: ein Schritt für Rückgängig pro Pause, nicht pro Buchstabe
function fTyped(f){if(!fTimer){F.hist.push(fSnap());F.redo=[]}clearTimeout(fTimer);fTimer=setTimeout(()=>{fTimer=0;up();fStrip()},350);f(fSel(),film());fKeep();fPaint()}

/* ---------- Ein Bild des Films ---------- */
const BUF=[0,1].map(()=>document.createElement("canvas"));
const fSpec=(s,f)=>({...s.v,tpl:s.tpl,dur:s.d,bg:s.bg||"main",back:s.back||f.back||"",feel:f.feel,stay:true});
function filmFrame(c,W,H,t,f,P){
 const L=Film.plan(f.scenes);if(!L.length){c.setTransform(1,0,0,1,0,0);c.fillStyle="#000";c.fillRect(0,0,W,H);return}
 const i=Film.at(L,t),n=L[i],lt=Math.min(t-n.at,n.len-.001),kind=i?n.s.trans||f.trans||"schieben":"hart",dur=Math.min(Film.TR,n.len*.5,(L[i-1]?.len||1)*.5),q=lt/dur;
 // Das erste Bild ist nie leer, es ist auf vielen Kanälen das Vorschaubild
 if(kind==="hart"||q>=1)return Motion.draw(c,W,H,i?lt:lt+.3,fSpec(n.s,f),P);
 const[A,B]=BUF;for(const b of BUF){if(b.width!==W)b.width=W;if(b.height!==H)b.height=H}
 Motion.draw(A.getContext("2d"),W,H,L[i-1].len+(i>1?0:.3),fSpec(L[i-1].s,f),P);Motion.draw(B.getContext("2d"),W,H,lt,fSpec(n.s,f),P);
 const e=q<.5?8*q**4:1-Math.pow(-2*q+2,4)/2,o=1-(1-q)**3;
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.save();
 if(kind==="schieben"){c.drawImage(A,0,-H*e);c.drawImage(B,0,H*(1-e))}
 else if(kind==="wischen"){
  // Schräge Kante mit einem Streifen in der Gegenfarbe
  const k=H*.18,x=-k+(W+k*2+W*.22)*e,edge=(a)=>{c.beginPath();c.moveTo(-9,-9);c.lineTo(a+k*.5,-9);c.lineTo(a-k*.5,H+9);c.lineTo(-9,H+9);c.closePath()};
  c.drawImage(A,0,0);c.fillStyle=(n.s.bg||"main")==="accent"?P.main:P.accent;edge(x);c.fill();edge(x-W*.22);c.clip();c.drawImage(B,0,0);
 }
 else if(kind==="kreis"){c.drawImage(A,0,0);c.beginPath();c.arc(W/2,H/2,Math.hypot(W,H)/2*e+1,0,7);c.clip();c.drawImage(B,0,0)}
 else if(kind==="zoom"){const z=(b,s,a)=>{c.globalAlpha=a;c.setTransform(s,0,0,s,W/2*(1-s),H/2*(1-s));c.drawImage(b,0,0)};c.fillStyle="#000";c.fillRect(0,0,W,H);z(B,.72+.28*o,1);z(A,1+1.4*e,1-e)}
 else{c.drawImage(A,0,0);c.globalAlpha=q;c.drawImage(B,0,0)}
 c.restore();c.globalAlpha=1;
}
// Szenen als Liste, wie sie auch Sfx für Geräusche versteht
const fSounds=f=>f.mute?[]:Film.plan(f.scenes).map(({s,at,len})=>({at,dur:len,snd:s.snd??GFX[s.tpl].snd,spec:{...s.v,tpl:s.tpl}}));

/* ---------- Oberfläche ---------- */
const filmCard=p=>isKar(p)?"":`<section class="panel nocam"><div><h3>Ohne Kamera</h3><p class="sub">${p.film?.scenes?.length?"Dein Video aus Grafiken ist gespeichert.":"ContentOS baut aus deinem Skript ein Video nur aus animierten Grafiken. Danach änderst du jede Szene, wie du willst."}</p></div><button data-a="fopen">${p.film?.scenes?.length?"Weiter daran arbeiten":"Video aus Grafiken bauen"}</button></section>`;
const fOpt=(L,v)=>Object.entries(L).map(([k,n])=>`<option value="${k}"${k===v?" selected":""}>${n}</option>`).join("");
const FP={
 szene:f=>{
  if(F.add||!f.scenes.length)return`<div class="head"><h3>Welche Grafik kommt dazu?</h3>${f.scenes.length?`<button data-a="fadd">Abbrechen</button>`:""}</div>${gallery("fnew",108,150)}`;
  const s=fSel(),t=GFX[s.tpl],i=f.scenes.indexOf(s);
  return`<div class="head"><h3>Szene ${i+1}</h3><div class="row"><button class="icon" data-a="fmove" data-id="-1" aria-label="Szene früher"${i?"":" disabled"}>${icon("M14 6l-6 6 6 6",20)}</button><button class="icon" data-a="fmove" data-id="1" aria-label="Szene später"${i<f.scenes.length-1?"":" disabled"}>${icon("M10 6l6 6-6 6",20)}</button></div></div>
  <label class="f">Grafik<select data-fs="tpl">${fOpt(Object.fromEntries(Object.entries(GFX).map(([k,g])=>[k,g.name])),s.tpl)}</select></label>${t.fields.map(x=>field(x,s.v[x[0]]??"","fv")).join("")}
  <label class="f rg"><span>Dauer<output>${nf(s.d,1)} s</output></span><input type="range" aria-label="Dauer" data-fs="d" min="1" max="12" step="0.1" value="${s.d}"></label>
  <div class="g2"><label class="f">Farbe<select data-fs="bg">${fOpt(Film.BGS,s.bg||"main")}</select></label><label class="f">Hintergrund<select data-fs="back"><option value="">Wie im Video</option>${fOpt(Motion.BACKS,s.back)}</select></label>
  <label class="f">Übergang davor<select data-fs="trans"${i?"":" disabled"}><option value="">Wie im Video</option>${fOpt(Film.TRANS,s.trans)}</select></label><label class="f">Geräusch<select data-fs="snd">${fOpt(Sfx.NAMES,s.snd??t.snd??"")}</select></label></div>
  <div class="row"><button data-a="fdup">Verdoppeln</button><button class="danger" data-a="fdel">Entfernen</button></div>`},
 look:f=>`<h3>Bildformat</h3><div class="tpls four">${Film.FORMATS.map(k=>`<button data-a="ffmt" data-id="${k}" aria-pressed="${f.format===k}">${k}</button>`).join("")}</div>
  <h3>Bewegung</h3><div class="tpls four">${Object.entries(Motion.FEELS).map(([k,n])=>`<button data-a="ffeel" data-id="${k}" aria-pressed="${(f.feel||"federnd")===k}">${n}</button>`).join("")}</div>
  <h3>Übergang zwischen den Szenen</h3><div class="tpls three">${Object.entries(Film.TRANS).map(([k,n])=>`<button data-a="ftrans" data-id="${k}" aria-pressed="${(f.trans||"schieben")===k}">${n}</button>`).join("")}</div>
  <label class="f">Hintergrund<select data-ff="back"><option value="">Wie im Projekt</option>${fOpt(Motion.BACKS,f.back)}</select></label>
  <p class="small sub">Farben und Schrift kommen aus deinem Projekt.</p>`,
 ton:f=>`<h3>Deine Stimme</h3>${F.rec?`<p role="status">Aufnahme läuft. Sprich zu den Szenen, das Video läuft mit.</p><div><button class="acc" data-a="fvoice">Stopp</button></div>`:F.voice?`<p>Aufgenommen, ${nf(F.voice.buf.duration,1)} Sekunden. Das Video dauert ${nf(fLen(),1)} Sekunden.</p><div class="row"><button class="pri" data-a="ffit">Szenen nach der Stimme takten</button><button data-a="fvoice">Neu aufnehmen</button><button class="danger" data-a="fvdel">Entfernen</button></div>`:`<p class="small sub">Das Video läuft mit, während du sprichst. Lies die Texte der Szenen vor. Danach wechselt das Bild auf Wunsch genau zu deinen Sätzen.</p><div><button class="pri" data-a="fvoice">Stimme aufnehmen</button></div>`}
  <h3>Musik</h3>${f.mus?Musik.row(f.mus,F.music,"fnomusic"):Musik.pick("fmusic","foldmusic")}<label class="f rg"><span>Lautstärke der Musik<output>${Math.round((f.vol??.25)*100)} %</output></span><input type="range" aria-label="Lautstärke der Musik" data-ff="vol" min="0" max="1" step="0.01" value="${f.vol??.25}"></label><p class="small sub">Nutze nur Musik, die du verwenden darfst.</p>
  <h3>Geräusche</h3><label class="row nowrap ck"><input type="checkbox" data-ff="mute"${f.mute?"":" checked"}> Geräusche bei den Grafiken</label>`};
const filmUI=p=>`<div class="ed film"><div class="edp"><div class="row"><div class="seg tabs" role="group" aria-label="Werkzeuge">${[["szene","Szene"],["look","Look"],["ton","Ton"]].map(([k,n])=>`<button data-a="ftab" data-id="${k}" aria-pressed="${F.tab===k}">${n}</button>`).join("")}</div><button class="ai" data-a="fai">Claude baut es neu</button></div><div class="stack" id="fp-">${FP[F.tab](p.film)}</div></div>
 <div class="edv"><canvas id="fv" role="img" aria-label="Vorschau des Videos"></canvas></div>
 <div class="edt"><div class="row trans"><button class="icon" data-a="fplay" id="fpb" aria-label="Abspielen">${icon("M7 5l12 7-12 7z")}</button><span class="num" id="ftc"></span><button class="icon" data-a="fundo" aria-label="Rückgängig">${icon("M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3",20)}</button><button class="icon" data-a="fredo" aria-label="Wiederholen">${icon("M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h3",20)}</button><span class="grow"></span><details class="menu up"><summary>Mehr</summary><div class="pop"><button data-a="fauto">Neu aus dem Skript bauen</button><button data-a="fall">In 9:16, 1:1 und 16:9 speichern</button><button data-a="fclose">Doch ein Video schneiden</button></div></details><button class="pri" data-a="fsave" id="frb">Video speichern</button></div><progress id="frp" max="1" value="0" hidden></progress><input type="range" id="fseek" min="0" step="0.01" aria-label="Stelle im Video"><div class="fstrip" id="fstrip" role="group" aria-label="Szenen"></div></div></div>`;

/* ---------- Zeichnen ---------- */
function fDraw(){if(!$("#fv"))return;Musik.sync(F,film().mus,fDraw);fPanel();fStrip();fPaint()}
function fPanel(){const b=$("#fp-"),y=$(".film .edp");if(!b)return;const top=y.scrollTop;b.innerHTML=FP[F.tab](film());y.scrollTop=top;$$('.film [data-a="ftab"]').forEach(x=>x.setAttribute("aria-pressed",x.dataset.id===F.tab));if($("canvas[data-g]",b))drawGal()}
function fPaint(){
 const cv=$("#fv"),f=film();if(!cv||!f)return;const[W,H]=Motion.FORMATS[f.format],k=.5,T=fLen();if(cv.width!==W*k||cv.height!==H*k){cv.width=W*k;cv.height=H*k}
 F.t=clampN(F.t,0,Math.max(0,T-.01));filmFrame(cv.getContext("2d"),cv.width,cv.height,F.t,f,mp());
 $("#ftc").textContent=`${nf(F.t,1)} / ${nf(T,1)} s`;const s=$("#fseek");s.max=T;s.value=F.t;
 const L=Film.plan(f.scenes),id=L[Film.at(L,F.t)]?.s.id;$$("#fstrip [data-id]").forEach(b=>b.classList.toggle("now",b.dataset.id===id));
}
function fStrip(){
 const el=$("#fstrip"),f=film();if(!el)return;const[W,H]=Motion.FORMATS[f.format],h=96,w=Math.round(h*W/H),x=el.scrollLeft,sel=fSel()?.id;
 el.innerHTML=f.scenes.map((s,i)=>`<button data-a="fsel" data-id="${esc(s.id)}" draggable="true" aria-pressed="${s.id===sel}" aria-label="Szene ${i+1}, ${esc(GFX[s.tpl].name)}, ${nf(s.d,1)} Sekunden"><canvas width="${w*2}" height="${h*2}" style="width:${w}px;height:${h}px"></canvas><small class="num">${nf(s.d,1)} s</small></button>`).join("")+`<button data-a="fadd" class="fplus" aria-label="Szene hinzufügen">${icon("M12 5v14M5 12h14")}</button>`;
 el.scrollLeft=x;const P_=mp();$$("canvas",el).forEach((c,i)=>{const s=f.scenes[i];Motion.draw(c.getContext("2d"),c.width,c.height,s.d*.7,fSpec(s,f),P_)});
}

/* ---------- Abspielen ---------- */
let fRaf=0,fAc=null,fSrc=[];
function fPause(){F.play=false;cancelAnimationFrame(fRaf);for(const s of fSrc)try{s.stop()}catch{}fSrc=[];const b=$("#fpb");if(b){b.innerHTML=icon("M7 5l12 7-12 7z");b.setAttribute("aria-label","Abspielen")}}
// Derselbe Ton wie im fertigen Video: Stimme, Musik und Geräusche in einem Stück
function fMix(){const f=film(),T=fLen(),v=F.voice&&!F.rec?F.voice.buf:null;return Cut.mix(v?[{audio:v}]:[],v?[{s:0,a:0,at:0,len:Math.min(T,v.duration)}]:[],{gfx:fSounds(f),sfxVol:.4,musicVol:v?(f.vol??.25)*.5:(f.vol??.25)},T,F.music?.buf)}
async function fPlay(quiet){
 if(F.play)return fPause();if(F.busy||!film().scenes.length)return;const T=fLen();if(F.t>=T-.1)F.t=0;F.play=true;const b=$("#fpb");b.innerHTML=icon("M7 5v14M17 5v14");b.setAttribute("aria-label","Anhalten");
 if(!quiet){fAc??=new AudioContext({sampleRate:Cut.RATE});fAc.resume();await Sfx.ready(fSounds(film()));if(!F.play||!fOn())return;const M=fMix(),B=fAc.createBuffer(2,Math.max(1,M[0].length),Cut.RATE);M.forEach((d,i)=>B.copyToChannel(d,i));const s=fAc.createBufferSource();s.buffer=B;s.connect(fAc.destination);s.start(0,F.t);fSrc=[s]}
 const t0=performance.now()-F.t*1e3,step=()=>{if(!F.play||!$("#fv"))return fPause();F.t=(performance.now()-t0)/1e3;if(F.t>=T){F.t=T;if(!F.rec){fPause();F.t=0}else F.play=false;return fPaint()}fPaint();fRaf=requestAnimationFrame(step)};fRaf=requestAnimationFrame(step)}
const fGo=id=>{const L=Film.plan(film().scenes),r=L.find(r=>r.s.id===id);if(r)F.t=r.at+r.len*.7};

/* ---------- Stimme ---------- */
const readAudio=async b=>new OfflineAudioContext(1,1,Cut.RATE).decodeAudioData(await b.arrayBuffer());
async function fVoice(){
 if(F.rec)return F.rec.stop();fPause();let st;try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}catch{return oops("Das Mikrofon ist nicht verfügbar. Erlaube es in den Einstellungen und versuch es noch einmal.")}
 if(!fOn())return st.getTracks().forEach(t=>t.stop());
 const id=S.id,ch=[],r=F.rec=new MediaRecorder(st);r.ondataavailable=e=>e.data.size&&ch.push(e.data);
 // Wer die Seite verlässt, beendet damit auch die Aufnahme
 const away=setInterval(()=>{if(!fOn()&&r.state==="recording")r.stop()},400);
 r.onstop=async()=>{clearInterval(away);st.getTracks().forEach(t=>t.stop());F.rec=null;fPause();const blob=new Blob(ch,{type:r.mimeType});try{const buf=await readAudio(blob);await idb.set("v-"+id,{blob});if(S.id===id)F.voice={buf}}catch{oops("Die Aufnahme konnte nicht gelesen werden. Versuch es noch einmal.")}if(S.id===id&&fOn()){F.t=Math.min(1.6,fLen()*.5);fDraw()}};
 r.start(300);F.t=0;fPanel();fPlay(true)}

/* ---------- Speichern ---------- */
async function fSave(list){
 if(F.busy){F.busy.stop=true;return}const p=cur(),f=plain(p.film),job=F.busy={stop:false},b=$("#frb");fPause();b.textContent="Abbrechen";
 try{await Sfx.ready(fSounds(f));const T=Film.total(f.scenes),sound=fMix(),P_=mp();
  for(const fm of list){const[W,H]=Motion.FORMATS[fm],g={...f,format:fm},r=await Motion.encode({W,H,dur:T,P:P_,draw:(c,t)=>filmFrame(c,W,H,t,g,P_),audio:sound,onp:v=>{const x=$("#frp");if(x){x.hidden=false;x.value=v}},stop:()=>job.stop});
   if(!r)break;const fn=fileN(P().name,p.title,fm.replace(":","x"))+"."+r.ext;if(!await saveFile(fn,r.blob))break;if(fm===list[0])setOut(p.id,r.blob,fn);
   if(fm===list.at(-1)){const q=S.posts[p.id]||p;delete q.outh;atLeast(q,"schnitt");q.saved=(q.saved||0)+1;save("posts",q);toast(`Video gespeichert, ${nf(r.blob.size/1e6,1)} MB.`,...toPost(p))}}}
 catch(e){console.warn(e);oops("Das Video konnte nicht erzeugt werden. Probier es in Chrome oder Edge am Computer.")}
 finally{F.busy=null;const x=$("#frp");if(x)x.hidden=true;const y=$("#frb");if(y)y.textContent="Video speichern";fPaint()}}

/* ---------- Karussell als Video ---------- */
// Die Folien wischen von selbst weiter, der Balken oben zeigt wie bei einer Story, wie lange noch
function karFrame(c,W,H,t,L,S,P){
 const i=Film.at(L,t),n=L[i],lt=t-n.at,q=i?lt/.45:1,one=(cc,j,at)=>Motion.slide(cc,W,H,{...S[j],t:at,q:at/L[j].len},P);
 if(q>=1)return one(c,i,i?lt-.2:lt+.35);
 const[A,B]=BUF;for(const b of BUF){if(b.width!==W)b.width=W;if(b.height!==H)b.height=H}
 one(A.getContext("2d"),i-1,L[i-1].len);one(B.getContext("2d"),i,Math.max(0,lt-.2));const e=1-(1-q)**4;c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.drawImage(A,-W*e,0);c.drawImage(B,W*(1-e),0);
}
async function karVideo(){
 if(F.busy){F.busy.stop=true;return}const p=cur();if(!slidesOf(p).length)return toast("Schreib zuerst etwas auf die Folien.");const job=F.busy={stop:false},say=t=>{const b=$("#kv");if(b)b.textContent=t};say("0 % · Abbrechen");
 try{const S=slidesOf(p),L=Film.slides(S.map(s=>s.x)),T=Film.total(L.map(x=>x.s)),P_=mp(),sound=Cut.mix([],[],{gfx:L.slice(1).map(x=>({at:x.at,dur:.45,snd:"wusch",spec:{}})),sfxVol:.35},T);
  const r=await Motion.encode({W:1080,H:1350,dur:T,P:P_,draw:(c,t)=>karFrame(c,1080,1350,t,L,S,P_),audio:sound,onp:v=>say(`${Math.round(v*100)} % · Abbrechen`),stop:()=>job.stop}),fn=r&&fileN(P().name,p.title,"Karussell")+"."+r.ext;
  if(r&&await saveFile(fn,r.blob)){const q=S.posts[p.id]||p;setOut(p.id,r.blob,fn);delete q.outh;atLeast(q,"schnitt");save("posts",q);toast(`Video gespeichert, ${Math.round(T)} Sekunden.`)}}
 catch(e){console.warn(e);oops("Das Video konnte nicht erzeugt werden. Probier es in Chrome oder Edge am Computer.")}
 finally{F.busy=null;say("Als Video speichern")}}

/* ---------- Bauen lassen ---------- */
const fEnd=()=>({text:"Folge für mehr",sub:P().handle||P().name});
const fBlank=()=>({on:true,format:cur().format==="lang"?"16:9":"9:16",feel:"federnd",back:"",trans:"schieben",scenes:[]});
async function fClaude(btn){
 const p=cur(),r=await ask(btn,"Claude baut",sig=>sample.json(`Du baust ein kurzes Social-Media-Video nur aus animierten Grafiken, ohne Kamera. Es wird meist ohne Ton gesehen, die Szenen müssen allein verständlich sein.\n\n${ctx()}\n\nTitel: ${p.title}\nErster Satz: ${p.hook||"noch offen"}\nSkript:\n${(p.beats||[]).map(b=>`${b.k}: ${b.x||b.h||""}`).join("\n").slice(0,5000)}\n\nRegeln:\n- 6 bis 12 Szenen, zusammen 20 bis 45 Sekunden. Ein Gedanke pro Szene, höchstens 12 Wörter.\n- Die erste Szene zeigt in den ersten zwei Sekunden, worum es geht.\n- Nimm die Vorlage, die den Inhalt am klarsten zeigt, und wechsle ab. Dieselbe Vorlage nie zweimal hintereinander.\n- Nur Inhalte aus dem Skript. Erfinde keine Zahlen, Namen oder Zitate.\n- Dauer so, dass man den Text in Ruhe lesen kann: etwa 1 Sekunde plus 0,4 Sekunden pro Wort.\n- say ist der Satz aus dem Skript, der zu der Szene gesprochen wird, wörtlich. Bei Szenen ohne Sprache leer.\n- bg ist "main", "accent" oder "hell". Meist main, accent nur für das Wichtigste.\n- Die letzte Szene ist "ende" mit einer Aufforderung.\nVorlagen:\n${Edit.help(GFX)}\n\nMehrere Zeilen in einem Feld mit \\n trennen. Antworte nur mit JSON: {"scenes":[{"tpl":"hook","v":{"text":"...","mark":"..."},"d":3,"bg":"main","say":"..."}],"warum":"ein kurzer Satz"}`,{signal:sig,cache:false}));
 const now=S.posts[p.id];if(!r||!now)return;const x=Film.direct(now.film,{scenes:Array.isArray(r.scenes)?r.scenes:[]},{GFX,id:uid});if(x.log.length)console.info("Übersprungen:",x.log);const same=!x.film.scenes.length||JSON.stringify(x.film.scenes)===JSON.stringify(now.film?.scenes||[]);if(S.id!==p.id||!fOn()){if(!same){now.film=x.film;save("posts",now)}return}
 if(same)return oops("Claude hat keine brauchbaren Szenen geliefert. Versuch es noch einmal.");fPause();F.sel=null;F.t=0;F.add=false;fChange(()=>cur().film=x.film);toast(String(r.warum||"Fertig gebaut").slice(0,160),"Rückgängig",filmBack())}

const FA={
 karvid:karVideo,
 fopen:()=>{const p=cur();pause();if(p.film?.scenes?.length)p.film.on=true;else{p.film=fBlank();p.film.scenes=Film.auto(p,GFX,uid,fEnd())}atLeast(p,"dreh");up();F.id=null;S.stage="schnitt";render()},
 fclose:()=>{fPause();film().on=false;up();render()},
 fauto:()=>{fPause();F.sel=null;F.t=0;fChange(f=>f.scenes=Film.auto(cur(),GFX,uid,fEnd()));toast("Aus dem Skript gebaut","Rückgängig",filmBack())},fai:(_,b)=>fClaude(b),
 ftab:id=>{F.tab=id;F.add=false;fPanel();$(".film .edp").scrollTop=0},fplay:()=>fPlay(),fundo:()=>fUndo(F.hist,F.redo),fredo:()=>fUndo(F.redo,F.hist),
 fsel:id=>{fPause();F.sel=id;F.tab="szene";F.add=false;fGo(id);fDraw();$(`#fstrip [data-id="${CSS.escape(id)}"]`)?.focus()},
 fadd:()=>{F.add=!F.add;F.tab="szene";fPanel();$(".film .edp").scrollTop=0},
 fnew:k=>{const{tpl,dur,bg,...v}=demoSpec(k),s=Film.scene({tpl:k,v},GFX,uid);fPause();F.add=false;fChange(f=>{const i=f.scenes.indexOf(fSel());f.scenes.splice(i<0?0:i+1,0,s);F.sel=s.id;fGo(s.id)})},
 fmove:d=>{fPause();fChange(f=>{const s=fSel(),i=f.scenes.indexOf(s),j=i+ +d;if(j<0||j>=f.scenes.length)return;f.scenes.splice(i,1);f.scenes.splice(j,0,s);F.sel=s.id;fGo(s.id)})},
 fdup:()=>{fPause();fChange(f=>{const s=fSel(),n={...plain(s),id:uid()};f.scenes.splice(f.scenes.indexOf(s)+1,0,n);F.sel=n.id;fGo(n.id)})},
 fdel:()=>{fPause();fChange(f=>{const i=f.scenes.indexOf(fSel());f.scenes.splice(i,1);F.sel=(f.scenes[i]||f.scenes[i-1])?.id;if(F.sel)fGo(F.sel)});toast("Szene entfernt","Rückgängig",filmBack())},
 ffmt:k=>fChange(f=>f.format=k),ffeel:k=>fChange(f=>f.feel=k),ftrans:k=>{fPause();fChange(f=>f.trans=k);const L=Film.plan(film().scenes);if(L[1]){F.t=Math.max(0,L[1].at-.6);fPlay()}},
 fvoice:()=>fVoice(),ffit:()=>{fPause();const f=film(),b=F.voice.buf,runs=Cut.speech({db:Cut.loud(b),dur:b.duration}),S=Film.sync(f.scenes,Cut.align(f.scenes.map(Film.spoken).join(" "),runs)),T=b.duration+.3;
  if(S){fChange(f=>f.scenes=S);F.t=0;fPaint();return toast("Jede Szene beginnt jetzt etwa mit ihrem Satz","Rückgängig",filmBack())}
  fChange(f=>f.scenes=Film.fit(f.scenes,T));toast(Math.abs(fLen()-T)<.5?"Szenen angepasst":"So weit es geht angepasst. Jede Szene braucht mindestens eine Sekunde.","Rückgängig",filmBack())},fvdel:()=>{fPause();idb.del("v-"+S.id);F.voice=null;fPanel()},foldmusic:i=>{fPause();const m=Musik.old(i);fChange(f=>f.mus=m)},fnomusic:()=>{fPause();fChange(f=>{delete f.mus});toast("Musik entfernt","Rückgängig",filmBack())},
 fsave:()=>fSave([film().format]),fall:()=>fSave(["9:16","1:1","16:9"])};

/* ---------- Einhängen in den Schritt „Schnitt“ ---------- */
{const html=SV.schnitt,mount=sAfter.schnitt;
 SV.schnitt=p=>p.film?.on&&!isKar(p)?filmUI(p):html(p);
 sAfter.schnitt=p=>{if(!(p.film?.on&&!isKar(p)))return mount(p);pause();
  if(F.id!==p.id){fPause();Object.assign(F,{id:p.id,sel:null,t:0,hist:[],redo:[],voice:null,music:null,add:false,tab:"szene"});idb.get("v-"+p.id).then(async v=>{if(!v?.blob)return;const buf=await readAudio(v.blob);if(F.id===p.id){F.voice={buf};if(F.tab==="ton"&&fOn())fPanel()}}).catch(()=>{})}
  else if(F.last&&F.last!==fSnap()){F.hist.push(F.last);F.redo=[];toast("Claude hat das Video geändert","Rückgängig",filmBack())}F.last=fSnap();
  if(!F.t&&!F.play)F.t=Math.min(1.6,fLen()*.5);Motion.fonts(mp()).then(()=>fDraw())}}
const fInput=e=>{const t=e.target,d=t.dataset;if(!fOn())return;
 if(t.id==="fseek"){fPause();F.t=+t.value;return fPaint()}
 if(t.type==="range"){const o=t.closest(".rg")?.querySelector("output");if(o)o.textContent=d.fs==="d"?nf(+t.value,1)+" s":Math.round(t.value*100)+" %"}
 if(d.fv){const s=fSel();fPause();fGo(s.id);return fTyped(s=>s.v[d.fv]=t.value)}
 if(d.fs==="d"){fPause();return fTyped(s=>{s.d=+t.value;fGo(s.id)})}
 if(d.ff==="vol"){fPause();return fTyped((_,f)=>f.vol=+t.value)}};
document.addEventListener("input",fInput);
document.addEventListener("change",async e=>{const t=e.target,d=t.dataset;if(!fOn())return;
 // Beim Wechsel der Vorlage bleibt gleichnamiger Text erhalten
 if(d.fs==="tpl")return fChange(()=>{const s=fSel(),n=demoSpec(t.value),old=s.v;s.tpl=t.value;s.v=Object.fromEntries(GFX[t.value].fields.map(([k,,ty])=>[k,ty.startsWith("select")?n[k]:old[k]||n[k]||""]));delete s.snd;fGo(s.id)});
 if(d.fs&&d.fs!=="d"){if(d.fs==="snd")Sfx.play(t.value,.4);return fChange(()=>{const s=fSel();if(t.value||d.fs==="snd")s[d.fs]=t.value;else delete s[d.fs];fGo(s.id)})}
 if(d.ff==="back")return fChange(f=>f.back=t.value);if(d.ff==="mute")return fChange(f=>f.mute=!t.checked);
 if(t.id==="fmusic"&&t.files[0]){fPause();const id=S.id,m=await Musik.add(id,t.files[0]);if(m&&S.id===id&&fOn())fChange(f=>f.mus=m)}});
document.addEventListener("click",e=>{if(e.target.id==="fv")fPlay()});
// Szenen in der Leiste umsortieren
let fDrag=null;
document.addEventListener("dragstart",e=>{const b=e.target.closest?.("#fstrip [draggable]");if(!b)return;fDrag=b.dataset.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",fDrag)});
document.addEventListener("dragover",e=>{const b=fDrag&&e.target.closest?.("#fstrip [data-id]");if(!b)return;e.preventDefault();$$("#fstrip .to").forEach(x=>x.classList.remove("to"));b.classList.add("to")});
document.addEventListener("drop",e=>{const b=fDrag&&e.target.closest?.("#fstrip [data-id]"),id=fDrag;fDrag=null;if(!b||b.dataset.id===id)return;e.preventDefault();fPause();fChange(f=>{const j=f.scenes.findIndex(s=>s.id===b.dataset.id),i=f.scenes.findIndex(s=>s.id===id),[s]=f.scenes.splice(i,1);f.scenes.splice(j,0,s);F.sel=id;fGo(id)})});
document.addEventListener("dragend",()=>{fDrag=null;$$("#fstrip .to").forEach(x=>x.classList.remove("to"))});
// Tasten: vor dem Videoschnitt prüfen, damit nicht beide reagieren
addEventListener("keydown",e=>{if(!fOn()||$("dialog[open]"))return;const inp=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.target.type!=="range"&&e.target.type!=="checkbox",z=(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z";if(inp)return;
 if(z){e.preventDefault();e.stopImmediatePropagation();return e.shiftKey?FA.fredo():FA.fundo()}if(e.ctrlKey||e.metaKey)return;
 if(e.key===" "&&e.target.tagName!=="BUTTON"&&e.target.tagName!=="SUMMARY"){e.preventDefault();e.stopImmediatePropagation();fPlay()}
 if((e.key==="Delete"||e.key==="Backspace")&&e.target.closest?.("#fstrip")){e.preventDefault();e.stopImmediatePropagation();FA.fdel()}},true);
