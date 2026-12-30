// Kern: Hilfen, Datenmodell, Speicherung (projects, posts, stats, formats, inspo), Claude-Anfragen
// Die Skripte teilen sich einen globalen Bereich: core → views → studio → editor → blitz → bot → numbers → start → menu → main
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const p2=n=>String(n).padStart(2,"0"),iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const day=s=>{const[y,m,d]=String(s).split("-").map(Number);return new Date(y,m-1,d)};
const add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),monday=d=>add(d,-((d.getDay()+6)%7));
const fmtD=(d,o)=>d.toLocaleDateString("de-DE",o),nf=(n,k=0)=>Number(n||0).toLocaleString("de-DE",{maximumFractionDigits:k});
const short=n=>n>=1e6?nf(n/1e6,1)+" Mio.":n>=1e4?nf(n/1e3,1)+" Tsd.":nf(n);
const kw=d=>{const t=add(monday(d),3),y=new Date(t.getFullYear(),0,4);return 1+Math.round((monday(t)-monday(y))/6048e5)};
const ls={get(k,f){try{return JSON.parse(localStorage.getItem("cos."+k))??f}catch{return f}},set(k,v){try{localStorage.setItem("cos."+k,JSON.stringify(v))}catch{}}};
const MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent),CTRL=MAC?"⌘":"Strg";
const plain=o=>JSON.parse(JSON.stringify(o)),clampN=(x,a,b)=>Math.min(b,Math.max(a,x));
const icon=(d,s=22)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
// Das Claude-Zeichen steht überall dort, wo Claude arbeitet. Als Maske, damit es auf farbigen Knöpfen die Schriftfarbe annimmt
document.documentElement.style.setProperty("--claude",`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='${CLAUDE_LOGO}'/></svg>`)}")`);
const CL=`<i class="cl" aria-hidden="true"></i>`,chN=k=>logo(CH[k]?k:"")+esc(CH[k]?.n||k);
const arrow=d=>icon(d<0?"M15 5l-7 7 7 7":"M9 5l7 7-7 7",20);

// Hell, dunkel oder wie das System. Gilt nur für diesen Computer
const setMode=m=>{ls.set("mode",m);const r=document.documentElement;m?r.dataset.theme=m:delete r.dataset.theme};setMode(ls.get("mode",""));

const COLOR=["var(--s1)","var(--s2)","var(--s3)","var(--s4)","var(--s5)","var(--s6)","var(--s7)","var(--s8)"];
let CH={};
function channels(){const c=S.config.main||{},own=c.channels||[];CH={};[...Object.entries(CATALOG).map(([k,[n,up,upn]])=>({k,n,up,upn})),...own.map(o=>({k:o.id,n:o.n,up:/^https:/.test(o.up||"")?o.up:"",upn:o.n}))].forEach(x=>CH[x.k]={...x,s:x.n.slice(0,2).toUpperCase()});Object.assign(CH.instagram,{s:"IG"});Object.assign(CH.youtube,{s:"YT"});Object.assign(CH.tiktok,{s:"TT"});Object.assign(CH.linkedin,{s:"in"});const p=P(),mine=(p?.channels||[]).filter(k=>CH[k]);[...mine,...Object.keys(CH).filter(k=>!mine.includes(k))].forEach((k,i)=>CH[k].c=COLOR[Math.min(i,7)])}

// Arbeitsschritte sind pro Projekt einstellbar: umbenennen, weglassen, eigene ergänzen. "idee" und "live" gibt es immer.
const flow=p=>{const f=(p||P())?.flow;return f?.length?f:ST};
const stN=(k,p)=>flow(p).find(s=>s[0]===k)?.[1]||ST.find(s=>s[0]===k)?.[1]||"Idee",stI=(k,p)=>{const f=flow(p),i=f.findIndex(s=>s[0]===k);if(i>=0)return i;const o=ST.findIndex(s=>s[0]===k);return Math.max(0,f.findLastIndex(s=>ST.findIndex(x=>x[0]===s[0])>=0&&ST.findIndex(x=>x[0]===s[0])<=o))};
const projOf=p=>S.projects[p.project];
const MODULES=[["ideen","Ideen"],["plan","Plan"],["schnitt","Schnitt"],["motion","Grafiken"],["zahlen","Zahlen"]];
const hasMod=k=>(S.config.main?.off||[]).indexOf(k)<0;
const TODO={idee:["Schreib nur den ersten Satz","Schreib Hook und Skript","Schreib das Skript und plane die Einstellungen"],skript:["Nimm nur den ersten Satz auf","Nimm alle Teile einmal auf","Nimm jeden Teil zweimal auf"],dreh:["Schneide die Pausen raus","Schneide das Video fertig","Schneide es fertig, in allen Formaten"],schnitt:["Schreib die Caption","Caption und Titelbild fertig machen","Caption, Titelbild und Planung fertig machen"],bereit:["Jetzt posten","Jetzt posten","Jetzt posten"]};
const STAGE={idee:"skript",skript:"aufnahme",dreh:"schnitt",schnitt:"posten",bereit:"posten",live:"ergebnis"};


// Neue Funktionen in eigenen Dateien tragen hier ein, was beim Klick auf data-a und beim Absenden von data-s passiert
const MORE={click:{},submit:{}};

const S={tray:ls.get("tray",true),slim:ls.get("slim",false),projects:{},posts:{},stats:{},formats:{},inspo:{},config:{},pid:ls.get("pid",null),view:"heute",id:null,stage:"skript",week:0,month:0,all:ls.get("all",false),planMode:ls.get("plan","monat"),ideaTab:"sammlung",mins:ls.get("mins",30),skip:0,q:"",fp:"",gen:[],genOpt:{},ready:false,mot:null,num:null,answer:"",shoot:{},blitz:null};
let db=null,assets=null,sample=null,dl=null,limits=null,mcp=null,dict=null,desk=null;const dirty=new Map();

/* ---------- Speichern: nur geänderte Felder, pro Eintrag immer nur ein Schreibvorgang gleichzeitig ---------- */
const COLS=["projects","posts","stats","formats","inspo","config"];
// base: letzter bekannter Stand auf der Festplatte. Der Unterschied dazu ist das, was hier geändert wurde (siehe merge.js)
const base=new Map(),keyParts=k=>[k.slice(0,k.indexOf("/")),k.slice(k.indexOf("/")+1)];
function save(col,o){
  S[col][o.id]=o;
  const k=col+"/"+o.id,e=dirty.get(k)||{};
  clearTimeout(e.t);
  e.v=o;
  e.t=setTimeout(()=>flush(k),500);
  dirty.set(k,e);
  saved(col,o.id);
}
// Kleine Rückmeldung im offenen Post: wird gespeichert, ist gespeichert
function saved(col,id){
  const el=$("#sav");if(!el||col!=="posts"||id!==S.id)return;
  const t=dirty.has("posts/"+id)?"Speichert …":"Gespeichert";
  if(el.textContent!==t)el.textContent=t;
}
// Felder, die gerade unterwegs sind, aus src nehmen. Stellt man so ein Feld inzwischen zurück, sieht es aus wie nie geändert,
// und die eigene Änderung käme von der Festplatte wieder herein
const own=(doc,c,src)=>{const d={...doc};for(const f of[...Object.keys(c.set),...c.drop])if(f in src)d[f]=src[f];else delete d[f];return d};
async function flush(k,leaving){
  const e=dirty.get(k);
  if(!e||e.busy)return;
  clearTimeout(e.t);
  if(!db){dirty.delete(k);return}
  const[col,id]=keyParts(k),sent=plain(e.v),known=base.get(k),c=Merge.diff(known,sent);
  if(known&&Merge.empty(c)){dirty.delete(k);unstash(k);saved(col,id);if(col==="posts"&&id===X.id)edSync();return}
  e.busy=true;e.c=c;e.late=null;
  try{
    const r=await db.doc(k).merge({...c,create:!known},leaving);
    e.busy=false;
    if(dirty.get(k)!==e)return; // inzwischen gelöscht
    const got=Merge.adopt(e.v,[sent,own(base.get(k)||sent,c,sent)],r.doc);
    base.set(k,r.doc);
    if(r.conflicts.length)clash(col,id,r.conflicts);
    // Kam unterwegs schon etwas Neueres an, gilt es jetzt. Es wird nicht noch einmal gemeldet
    if(e.late?.v>r.doc.v)mix(col,id,e.late);
    if(Merge.empty(Merge.diff(base.get(k),e.v))){dirty.delete(k);unstash(k);saved(col,id);if(col==="posts"&&id===X.id)edSync()}else flush(k);
    if(got.length)refresh(col,id);
  }catch(x){
    e.busy=false;
    // Der Eintrag wurde woanders gelöscht, hier aber weiter bearbeitet: neu anlegen statt verlieren
    if(x?.code==="not_found"&&known){base.delete(k);return flush(k)}
    note(x?.code==="quota_exceeded"?"Der Speicher ist voll. Lösche alte Posts oder Beispiele.":"Speichern hat nicht geklappt. Deine Änderung bleibt hier sichtbar, bis du neu lädst. Ändere etwas, um es noch einmal zu versuchen.");
  }
}
async function del(col,id){
  const o=S[col][id],k=col+"/"+id,e=dirty.get(k);
  delete S[col][id];
  if(e){clearTimeout(e.t);dirty.delete(k)}
  base.delete(k);unstash(k);
  try{await db?.doc(k).delete()}catch{note("Löschen hat nicht geklappt. Lade die Seite neu und versuch es noch einmal.")}
  return o;
}
// Dasselbe Feld wurde an zwei Stellen geändert. Deine Eingabe gilt, die andere Fassung ist einen Klick entfernt und liegt im Papierkorb
const FIELD={title:"den Titel",hook:"den ersten Satz",beats:"das Skript",caption:"den Text",caps:"die Texte pro Kanal",tags:"die Hashtags",date:"das Datum",status:"den Status",edit:"den Schnitt",shots:"die Aufnahmeliste",metrics:"die Zahlen",learn:"die Erkenntnisse"};
function clash(col,id,list){
  const what=[...new Set(list.map(x=>FIELD[x.field]||"einen Eintrag"))].join(" und ");
  toast(`An anderer Stelle wurde gleichzeitig ${what} geändert. Deine Fassung gilt.`,"Andere nehmen",()=>{
    const o=S[col][id];if(!o)return;
    for(const x of list)if(x.other===null)delete o[x.field];else o[x.field]=plain(x.other);
    save(col,o);refresh(col,id);
  });
}
// Übernommene Änderungen zeigen: sofort in den Feldern des offenen Posts, sonst beim nächsten Neuzeichnen
function refresh(col,id){
  if(col==="posts"&&S.view==="post"&&id===S.id)fillOpen();
  if(col==="posts"&&id===X.id)edSync();
  if(quiet())render();
}
function fillOpen(){
  const p=cur();if(!p)return;
  const put=(el,v)=>{v=String(v??"");if(el.value===v)return;const at=el===document.activeElement?el.selectionStart:null;el.value=v;if(at!=null)el.setSelectionRange(Math.min(at,v.length),Math.min(at,v.length))};
  $$("[data-f]",$("#view")).forEach(el=>put(el,p[el.dataset.f]));
  $$("[data-b]",$("#view")).forEach(el=>p.beats?.[el.dataset.b]&&put(el,p.beats[el.dataset.b].x));
  $$("[data-cap]",$("#view")).forEach(el=>put(el,p.caps?.[S.capc]?.[el.dataset.cap]));
  $$("[data-sht]",$("#view")).forEach(el=>p.shots?.[el.dataset.sht]&&put(el,p.shots[el.dataset.sht].t));
}
/* Ein neuer Stand kommt von der Festplatte, während hier an demselben Eintrag gearbeitet wird:
   nur übernehmen, was hier niemand geändert hat. Bei echten Konflikten bleibt base alt, dann meldet sie der Server beim Speichern */
function mix(col,id,fresh){
  const k=col+"/"+id,o=S[col][id],known=base.get(k),e=dirty.get(k);
  if(!known)return;
  if(e?.busy){e.late=fresh;fresh=own(fresh,e.c,o)}
  const got=Merge.adopt(o,[known],fresh),b={...fresh};
  for(const f of Merge.fields(known,fresh,o))if(!Merge.equal(o,fresh,f)&&!Merge.equal(known,fresh,f))b[f]=known[f];
  // Scheitert das Speichern, muss das Unterwegs weiter als ungespeichert gelten
  base.set(k,e?.busy?own(b,e.c,known):b);
  if(got.length)setTimeout(()=>refresh(col,id));
}
/* Fenster zu, bevor gespeichert ist: den Rest noch abschicken und zusätzlich merken. Beim nächsten Start wird er nachgeholt */
const unstash=k=>{const m=ls.get("offen",{});if(k in m){delete m[k];ls.set("offen",m)}};
function leave(){
  if(!db||!dirty.size)return;
  const m=ls.get("offen",{});
  for(const[k,e]of dirty){const known=base.get(k),c=Merge.diff(known,plain(e.v));if(!known||!Merge.empty(c))m[k]={...c,create:!known}}
  ls.set("offen",m);
  for(const k of[...dirty.keys()])flush(k,true);
}
async function catchUp(){
  for(const[k,c]of Object.entries(ls.get("offen",{})))try{
    const r=await db.doc(k).merge({...c,gentle:true});
    unstash(k);
    if(r.conflicts.length)toast("Beim letzten Schließen war eine Änderung noch nicht gespeichert. Inzwischen steht dort etwas Neueres, das bleibt.");
  }catch(x){if(x?.code==="not_found"||x?.code==="invalid_argument")unstash(k)}
}
addEventListener("visibilitychange",()=>{if(document.hidden)leave()});
addEventListener("pagehide",leave);
function note(t){const n=$("#note");n.hidden=!t;n.textContent=t||""}
// Die letzte Änderung mit „Rückgängig“ bleibt eine Minute lang mit Strg+Z erreichbar, auch wenn die Meldung schon weg ist
let UNDO=null;
const LATER="Daran wurde inzwischen weitergearbeitet. Das bleibt, wie es ist.";
// Einen Eintrag von now auf old zurückdrehen, aber nur die Felder, die seitdem niemand geändert hat. Liefert einen Hinweis, wenn etwas stehen blieb
function unwind(col,id,old,now){
  const q=S[col][id];if(!q)return"Den Eintrag gibt es nicht mehr.";
  const c=Merge.diff(now,old),r=Merge.apply(plain(q),c,true);
  for(const k of Object.keys(q))if(!(k in r.doc))delete q[k];
  Object.assign(q,plain(r.doc));save(col,q);
  return r.conflicts.length?LATER:"";
}
// Für „Rückgängig“: old ist die Kopie von vor der Änderung, der Stand danach ist der jetzige. then zeichnet neu
function backTo(col,old,then){const now=plain(S[col][old.id]);return()=>{const t=unwind(col,old.id,old,now);then?.();return t}}
// Fehler und Warnungen: rot, mit Zeichen, und sie bleiben länger stehen
const WARN="M12 4l9 16H3zM12 10v4M12 17v.1",oops=(t,label,fn)=>toast(t,label,fn,true);
// Fest gemerkt: Wird ein Fenster neu gefüllt, in dem die Meldung gerade steht, wäre sie sonst für immer weg und jede weitere Meldung ein Fehler
const TOAST=$("#toast");
function toast(t,label,fn,bad){if(label==="Rückgängig"){const f=fn,me=UNDO={t,at:Date.now(),fn:()=>{if(UNDO===me)UNDO=null;return f()}};fn=()=>Promise.resolve(me.fn()).then(x=>{if(typeof x==="string"&&x)toast(x)})}const d=document.createElement("div"),s=document.createElement("span");s.textContent=t;if(bad){d.className="bad";d.innerHTML=icon(WARN,19)}d.append(s);if(label){const b=document.createElement("button");b.textContent=label;b.onclick=()=>{d.remove();fn()};d.append(b)}($("dialog[open]")||document.body).append(TOAST);TOAST.replaceChildren(d);const bye=()=>d.matches(":hover,:focus-within")?setTimeout(bye,1500):d.remove();setTimeout(bye,Math.max(label||bad?7000:3500,t.length*65))}

/* ---------- Ableitungen ---------- */
const P=()=>S.projects[S.pid],projs=()=>Object.values(S.projects).sort((a,b)=>(a.order??9)-(b.order??9));
const posts=(id=S.pid)=>Object.values(S.posts).filter(p=>p.project===id);
const byDate=(a,b)=>((a.date||"9")+(a.time||"")).localeCompare((b.date||"9")+(b.time||""));
const formats=()=>[...FMT.filter(f=>!(P()?.fmtOff||[]).includes(f.id)),...Object.values(S.formats).filter(f=>f.project===S.pid).map(f=>({...f,own:true,b:f.b.map(x=>[x.k,x.s,x.h])}))];
const fmtOf=id=>formats().find(f=>f.id===id)||FMT.find(f=>f.id===id),mkBeats=f=>f.b.map(([k,s,h])=>({k,s,h,x:""})),isKar=p=>!!fmtOf(p.format)?.kar;
const secs=n=>(n=Math.round(n))>=60?`${Math.floor(n/60)}:${p2(n%60)} Min.`:`${n} Sek.`,total=f=>f.b.reduce((a,b)=>a+Number(b[1]||0),0);
function nextFree(p=P()){const days=p.days?.length?p.days:[1,3,5],used=new Set(posts(p.id).map(x=>x.date));for(let i=1;i<120;i++){const d=add(new Date,i);if(days.includes(d.getDay())&&!used.has(iso(d)))return iso(d)}return iso(add(new Date,1))}
function newPost(o={}){const p=S.projects[o.project]||P();return{id:uid(),project:p.id,title:"",status:"idee",pillar:p.pillars?.[0]?.n||"",format:"",channels:[...(p.channels||[])],date:null,time:p.time||"18:00",hook:"",beats:[],shots:[],caption:"",tags:"",metrics:{},created:Date.now(),...o}}
const live=(id=S.pid)=>posts(id).filter(p=>p.status==="live"&&p.date);
const weekCount=(m,id)=>{const a=iso(m),b=iso(add(m,7));return live(id).filter(p=>p.date>=a&&p.date<b).length};
const sumM=(p,k)=>Object.values(p.metrics||{}).reduce((a,m)=>a+Number(m?.[k]||0),0),inter=p=>["likes","comments","shares","saves"].reduce((a,k)=>a+sumM(p,k),0);
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:0};
const factor=p=>{const v=sumM(p,"views"),o=live(p.project).filter(x=>x.id!==p.id&&sumM(x,"views")).map(x=>sumM(x,"views"));return v&&o.length>=3?v/median(o):null};
// Der Vergleich in Worten. Kleine Unterschiede sind Zufall und bekommen keine Zahl
const asUsual=f=>f>=1.2?`${nf(f,1)}-mal so viele Aufrufe wie dein mittlerer Post`:f>.8?"Etwa so viele Aufrufe wie sonst":"Weniger Aufrufe als sonst";
const chTxt=p=>(p.channels||[]).map(c=>CH[c]?.n).filter(Boolean).join(", ");
const nextStage=p=>isKar(p)&&["aufnahme","schnitt"].includes(STAGE[p.status])?"folien":STAGE[p.status]||"posten";
// old: Stand für „Rückgängig“, wenn der Aufrufer davor schon etwas geändert hat
function setStatus(p,k,old=plain(p)){const was=p.status;p.status=k;if(k==="live"&&(!p.date||p.date>iso(new Date)))p.date=iso(new Date);save("posts",p);if(k==="live"&&was!=="live"){const g=S.projects[p.project].goal||1,n=weekCount(monday(new Date),p.project);if(n>=g)party();toast(n>=g?"Gepostet. Wochenziel geschafft!":`Gepostet. Noch ${g-n} bis zum Wochenziel.`,"Rückgängig",backTo("posts",old,()=>{if(S.view==="post"&&S.id===p.id)S.stage="posten";render()}))}}
const atLeast=(p,k)=>{if(flow(projOf(p)).some(s=>s[0]===k)&&stI(p.status,projOf(p))<stI(k,projOf(p)))setStatus(p,k)};
const syncHook=(p,v)=>{const b=p.beats?.[0];if(b&&(!b.x||b.x===p.hook))b.x=v;p.hook=v};
// Schnellprüfung für den ersten Satz, ohne KI
function hookCheck(h,slide){const t=(h||"").trim(),w=t.split(/\s+/).filter(Boolean);if(!w.length)return[["","Noch leer. Fang mit dem an, was dich selbst stoppen würde."]];const r=[];r.push(w.length<=12?["ok",`${w.length} ${w.length===1?"Wort":"Wörter"}, ${slide?"passt gut auf die Folie":"gut zu sprechen in 3 Sekunden"}`]:["no",`${w.length} Wörter sind zu lang. Kürze auf höchstens 12.`]);if(/^(hallo|hi|hey|moin|willkommen|heute zeige|heute möchte|in diesem video)/i.test(t))r.push(["no","Lass die Begrüßung weg und fang mitten im Thema an."]);r.push(/\d|\?|(^|[^\p{L}])(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|hundert|tausend)(?!\p{L})|du\b|dein|nicht|nie|kein|diese|warum|wenn/iu.test(t)?["ok","Macht neugierig: Zahl, Frage, Gegensatz oder direkte Ansprache"]:["no","Bau eine Zahl, eine Frage oder ein klares Nein ein."]);return r}

/* ---------- Thema ---------- */
// Logos liegen als hochgeladene Datei beim Artifact; Vorschau und Export zeichnen dasselbe Bild
const logos=new Map();
function logoImg(id){if(!logos.has(id)){const e={img:null};logos.set(id,e);const i=new Image;i.onload=()=>{e.img=i};i.src=id.startsWith("data:")?id:"/_blob/"+encodeURIComponent(id)}return logos.get(id)}
const hex=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f;
// Die Oberfläche ist neutral. Ein Projekt kann eigene Farben bekommen (colors:"own"): dann färben sie Videos, Folien, Titelbilder und die Markierung im Plan.
// Mit tint:true färben sie zusätzlich die Oberfläche.
const NEUTRAL={main:"#1b1b1e",accent:"#ffffff"},hasCol=p=>!!p&&p.colors!=="none"&&/^#/.test(p.main||"");
const look=p=>({main:hasCol(p)?hex(p.main,NEUTRAL.main):NEUTRAL.main,accent:hasCol(p)?hex(p.accent,NEUTRAL.accent):NEUTRAL.accent,font:FONTS.includes(p?.font)?p.font:FONTS[0],logo:p?.logo?logoImg(p.logo):null,own:hasCol(p),back:p?.back||"",pic:id=>logoImg(id).img});
const PALETTES=[["#1f3bdb","#c8f04b"],["#42207a","#fec028"],["#0f4c43","#ff9e6d"],["#8a1c1c","#ffd84d"],["#14233f","#ff6fae"],["#5b1a4a","#ffb84d"],["#3b2417","#9be0c4"],["#0b5a7a","#ffe08a"]];
const swatch=p=>hasCol(p)?`<i class="sw" style="background:linear-gradient(135deg,${hex(p.main,"#888888")} 50%,${hex(p.accent,"#cccccc")} 50%)"></i>`:'<i class="sw none"></i>';
const mp=()=>look(P());
function theme(){channels();const p=P(),r=document.documentElement,t=hasCol(p)&&p.tint;r.classList.toggle("tint",!!t);for(const k of["--main","--onmain","--accent","--onaccent"])r.style.removeProperty(k);if(!t)return;const{main:m,accent:a}=look(p);r.style.setProperty("--main",m);r.style.setProperty("--onmain",Motion.on(m));r.style.setProperty("--accent",a);r.style.setProperty("--onaccent",Motion.con(a,m)>=4.5?m:Motion.on(a))}
const markWord=t=>(String(t||"").trim().split(/\s+/).at(-1)||"").replace(/[^\p{L}\p{N}]/gu,"");

/* ---------- Dateien ---------- */
async function saveFile(name,data){if(!dl){oops("Speichern geht nur, wenn du bei Claude angemeldet bist.");return false}try{await dl.save({filename:name,data});return true}catch(e){if(e.code!=="declined")oops(e.code==="host_unavailable"?"Diese App kann keine Dateien speichern. Öffne ContentOS im Browser.":"Das Speichern hat nicht geklappt. Versuch es noch einmal.");return false}}
const fileN=(...a)=>a.filter(Boolean).join("_").replace(/[^\p{L}\p{N}_-]+/gu,"-").slice(0,90).replace(/-+(?=_|$)/g,"");
function zip(files){const T=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=T[(c^x)&255]^(c>>>8);return~c>>>0},E=new TextEncoder,out=[],dir=[];let off=0;const H=(sig,vals)=>{const l=vals.reduce((a,v)=>a+v[1],4),d=new DataView(new ArrayBuffer(l));d.setUint32(0,sig,true);let p=4;for(const[v,s]of vals){s===2?d.setUint16(p,v,true):d.setUint32(p,v,true);p+=s}return new Uint8Array(d.buffer)};
 for(const f of files){const n=E.encode(f.name),c=crc(f.data),s=f.data.length,h=H(0x04034b50,[[20,2],[2048,2],[0,2],[0,2],[33,2],[c,4],[s,4],[s,4],[n.length,2],[0,2]]);out.push(h,n,f.data);dir.push(H(0x02014b50,[[20,2],[20,2],[2048,2],[0,2],[0,2],[33,2],[c,4],[s,4],[s,4],[n.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[off,4]]),n);off+=h.length+n.length+s}
 const ds=dir.reduce((a,b)=>a+b.length,0);return new Blob([...out,...dir,H(0x06054b50,[[0,2],[0,2],[files.length,2],[files.length,2],[ds,4],[off,4],[0,2]])],{type:"application/zip"})}

/* ---------- Claude ---------- */
const ERR={claude_old:"Dein Claude Code ist zu alt. Öffne ein Terminal, gib claude update ein und versuch es noch einmal.",claude_missing:"Claude Code wurde auf diesem Computer nicht gefunden. In den Einstellungen steht, wie du es einrichtest.",claude_login:"Claude Code ist nicht angemeldet. Öffne ein Terminal, gib claude ein und melde dich an.",timeout:"Claude hat zu lange gebraucht. Versuch es noch einmal.",offline:"ContentOS läuft nicht mehr. Starte es neu.",rate_limited:"Gerade sind zu viele Anfragen unterwegs oder dein Claude-Limit ist erreicht. Versuch es später noch einmal.",not_granted:"Claude ist für diese App nicht erlaubt. Lade die Seite neu, um es zu erlauben.",refused:"Dazu kann Claude nichts schreiben. Ändere die Eingabe.",invalid_json:"Die Antwort war unvollständig. Versuch es noch einmal.",image_rejected:"Dieses Bild kann nicht gelesen werden. Nimm einen PNG- oder JPG-Screenshot.",session_expired:"Bitte melde dich neu an.",needs_reauth:"Verbinde vidIQ in den Claude-Einstellungen neu.",server_not_connected:"vidIQ ist nicht mit Claude verbunden.",consent_required:"Erlaube ContentOS den Zugriff auf vidIQ und versuch es noch einmal."};
async function ask(btn,label,fn){if(btn._c){btn._c.abort();return}const c=btn._c=new AbortController(),old=btn.innerHTML;btn.textContent=label+", Stopp";btn.classList.add("spin");try{return await fn(c.signal)}catch(e){if(e?.code!=="cancelled")oops(ERR[e?.code]||"Das hat nicht geklappt. Versuch es noch einmal.",window.LOCAL&&/^claude_(missing|login)$/.test(e?.code)?"Einrichten":"",()=>LOCAL.actions.lsetup())}finally{btn._c=null;btn.innerHTML=old;btn.classList.remove("spin")}}
const RULE="Du schreibst Social-Media-Content auf Deutsch, gesprochen, in kurzen Sätzen, ohne Werbefloskeln, ohne Emojis. Erfinde keine Zahlen, Erfolge, Zitate oder Produktfunktionen. Fehlt ein Fakt, schreib in eckigen Klammern, was die Person einsetzen soll.";
function ctx(p=P()){const top=live(p.id).filter(x=>sumM(x,"views")).sort((a,b)=>sumM(b,"views")-sumM(a,"views")).slice(0,5),L=(p.learn||[]).slice(-8);return`Projekt: ${p.name}\nZielgruppe: ${p.audience}\nTon: ${p.tone}\nThemen:\n${(p.pillars||[]).map(x=>`- ${x.n}: ${x.d||""}`).join("\n")}\nKanäle: ${(p.channels||[]).map(c=>CH[c]?.n).filter(Boolean).join(", ")}${top.length?`\nBisher am besten gelaufen: ${top.map(x=>`${x.title} (${sumM(x,"views")} Aufrufe)`).join("; ")}`:""}${L.length?`\nErkenntnisse aus früheren Posts, bitte beachten:\n${L.map(l=>"- "+l.t).join("\n")}`:""}`}
const IDEA='{"titel":"höchstens 60 Zeichen","hook":"erster gesprochener Satz, höchstens 12 Wörter","thema":"genauer Name eines Themas","format":"id","warum":"ein kurzer Satz, warum es funktioniert"';
const fmtList=()=>formats().map(x=>x.id+": "+x.name).join(", ");

if(MAC){$("#ck").textContent="⌘ K";$("#cj").textContent="⌘ J"}
