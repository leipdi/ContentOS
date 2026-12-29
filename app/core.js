// Kern: Hilfen, Datenmodell, Speicherung (projects, posts, stats, formats, inspo), Claude-Anfragen
// Die Skripte teilen sich einen globalen Bereich: core → views → studio → editor → numbers → main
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
const plain=o=>JSON.parse(JSON.stringify(o)),clampN=(x,a,b)=>Math.min(b,Math.max(a,x));
const icon=(d,s=22)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const MOD=/Mac|iPhone|iPad/.test(navigator.platform)?"⌘":"Strg";
const arrow=d=>icon(d<0?"M15 5l-7 7 7 7":"M9 5l7 7-7 7",20);

const COLOR=["var(--s1)","var(--s2)","var(--s3)","var(--s4)","var(--s5)","var(--s6)","var(--s7)","var(--s8)"];
let CH={};
function channels(){const c=S.config.main||{},own=c.channels||[];CH={};[...Object.entries(CATALOG).map(([k,[n,up,upn]])=>({k,n,up,upn})),...own.map(o=>({k:o.id,n:o.n,up:/^https:/.test(o.up||"")?o.up:"",upn:o.n}))].forEach(x=>CH[x.k]={...x,s:x.n.slice(0,2).toUpperCase()});Object.assign(CH.instagram,{s:"IG"});Object.assign(CH.youtube,{s:"YT"});Object.assign(CH.tiktok,{s:"TT"});Object.assign(CH.linkedin,{s:"in"});const p=P(),mine=(p?.channels||[]).filter(k=>CH[k]);[...mine,...Object.keys(CH).filter(k=>!mine.includes(k))].forEach((k,i)=>CH[k].c=COLOR[Math.min(i,7)])}

// Arbeitsschritte sind pro Projekt einstellbar: umbenennen, weglassen, eigene ergänzen. "idee" und "live" gibt es immer.
const flow=p=>{const f=(p||P())?.flow;return f?.length?f:ST};
const stN=(k,p)=>flow(p).find(s=>s[0]===k)?.[1]||ST.find(s=>s[0]===k)?.[1]||"Idee",stI=(k,p)=>{const f=flow(p),i=f.findIndex(s=>s[0]===k);if(i>=0)return i;const o=ST.findIndex(s=>s[0]===k);return Math.max(0,f.findLastIndex(s=>ST.findIndex(x=>x[0]===s[0])>=0&&ST.findIndex(x=>x[0]===s[0])<=o))};
const projOf=p=>S.projects[p.project];
const MODULES=[["ideen","Ideen"],["plan","Plan"],["motion","Animation"],["zahlen","Zahlen"]];
const hasMod=k=>(S.config.main?.off||[]).indexOf(k)<0;
const TODO={idee:["Schreib nur den ersten Satz","Schreib Hook und Skript","Schreib das Skript und plane die Einstellungen"],skript:["Nimm nur den ersten Satz auf","Nimm alle Teile einmal auf","Nimm jeden Teil zweimal auf"],dreh:["Schneide die Pausen raus","Schneide das Video fertig","Schneide es fertig, in allen Formaten"],schnitt:["Schreib die Caption","Caption und Titelbild fertig machen","Caption, Titelbild und Planung fertig machen"],bereit:["Jetzt posten","Jetzt posten","Jetzt posten"]};
const STAGE={idee:"skript",skript:"aufnahme",dreh:"schnitt",schnitt:"posten",bereit:"posten",live:"ergebnis"};


const S={projects:{},posts:{},stats:{},formats:{},inspo:{},config:{},pid:ls.get("pid",null),view:"heute",id:null,stage:"skript",week:0,month:0,all:ls.get("all",false),planMode:ls.get("plan","monat"),ideaTab:"sammlung",tab:{motion:"post",zahlen:"stand",mehr:"ablauf"},motOpen:false,motPost:null,motAI:null,motList:[],mins:ls.get("mins",30),skip:0,q:"",fp:"",gen:[],genOpt:{},ready:false,mot:null,num:null,answer:"",shoot:{}};
let db=null,assets=null,sample=null,dl=null,limits=null,mcp=null,dict=null,desk=null;let failed=false;const dirty=new Map(),seen=new Map(); // seen: letzter bekannter Stand auf der Platte, als Text

/* ---------- Speichern: ein Dokument pro Eintrag, immer nur ein Schreibvorgang gleichzeitig ---------- */
const COLS=["projects","posts","stats","formats","inspo","config"];
function save(col,o){S[col][o.id]=o;const k=col+"/"+o.id,e=dirty.get(k)||{};clearTimeout(e.t);e.v=o;e.t=setTimeout(()=>flush(k),500);dirty.set(k,e)}
async function flush(k){const e=dirty.get(k);if(!e||e.busy)return;clearTimeout(e.t);if(!db){dirty.delete(k);return}e.busy=true;const s=JSON.stringify(e.v),d=db.doc(k),b=seen.get(k);try{const r=await(b&&d.merge?d.merge(JSON.parse(s),JSON.parse(b)):d.set(JSON.parse(s)));seen.set(k,s);e.busy=false;failed=false;if(Object.keys(r?.other||{}).length)clash(k,r.other);if(JSON.stringify(e.v)!==s)flush(k);else dirty.delete(k)}catch(x){e.busy=false;failed=true;note(x?.code==="quota_exceeded"?"Der Speicher ist voll. Lösche alte Posts oder Beispiele.":"Speichern hat nicht geklappt. Deine Änderung bleibt hier sichtbar, bis du neu lädst. Ändere etwas, um es noch einmal zu versuchen.")}}
function clash(k,o){const i=k.indexOf("/"),c=k.slice(0,i),id=k.slice(i+1);toast("Dieselbe Stelle wurde gerade auch von außen geändert, zum Beispiel von Claude. Deine Fassung gilt.","Andere nehmen",()=>{const q=S[c][id];if(!q)return;Object.assign(q,o);save(c,q);render()})}
async function del(col,id){const o=S[col][id];delete S[col][id];const k=col+"/"+id,e=dirty.get(k);seen.delete(k);if(e){clearTimeout(e.t);dirty.delete(k)}try{await db?.doc(k).delete()}catch{note("Löschen hat nicht geklappt. Lade die Seite neu und versuch es noch einmal.")}return o}
addEventListener("visibilitychange",()=>{if(document.hidden)for(const k of dirty.keys())flush(k)});
function note(t){const n=$("#note");n.hidden=!t;n.textContent=t||""}
function toast(t,label,fn){const d=document.createElement("div"),s=document.createElement("span");s.textContent=t;d.append(s);if(label){const b=document.createElement("button");b.textContent=label;b.onclick=()=>{fn();d.remove()};d.append(b)}($("dialog[open]")||document.body).append($("#toast"));$("#toast").replaceChildren(d);setTimeout(()=>d.remove(),label?7000:3500)}

/* ---------- Ableitungen ---------- */
const P=()=>S.projects[S.pid],projs=()=>Object.values(S.projects).sort((a,b)=>(a.order??9)-(b.order??9));
const posts=(id=S.pid)=>Object.values(S.posts).filter(p=>p.project===id);
const byDate=(a,b)=>((a.date||"9")+(a.time||"")).localeCompare((b.date||"9")+(b.time||""));
const formats=()=>[...FMT.filter(f=>!(P()?.fmtOff||[]).includes(f.id)),...Object.values(S.formats).filter(f=>f.project===S.pid).map(f=>({...f,own:true,b:f.b.map(x=>[x.k,x.s,x.h])}))];
const fmtOf=id=>formats().find(f=>f.id===id)||FMT.find(f=>f.id===id),mkBeats=f=>f.b.map(([k,s,h])=>({k,s,h,x:""})),isKar=p=>!!fmtOf(p.format)?.kar;
const secs=n=>n>=60?`${Math.floor(n/60)}:${p2(Math.round(n%60))} Min.`:`${Math.round(n)} Sek.`,total=f=>f.b.reduce((a,b)=>a+Number(b[1]||0),0);
function nextFree(pid=S.pid){const p=S.projects[pid],days=p.days?.length?p.days:[1,3,5],used=new Set(posts(pid).map(x=>x.date));for(let i=1;i<120;i++){const d=add(new Date,i);if(days.includes(d.getDay())&&!used.has(iso(d)))return iso(d)}return iso(add(new Date,1))}
function newPost(o={}){const p=S.projects[o.project]||P();return{id:uid(),project:p.id,title:"",status:"idee",pillar:p.pillars?.[0]?.n||"",format:"",channels:[...(p.channels||[])],date:null,time:p.time||"18:00",hook:"",beats:[],shots:[],caption:"",tags:"",metrics:{},created:Date.now(),...o}}
const live=(id=S.pid)=>posts(id).filter(p=>p.status==="live"&&p.date);
const weekCount=(m,id)=>live(id).filter(p=>day(p.date)>=m&&day(p.date)<add(m,7)).length;
const sumM=(p,k)=>Object.values(p.metrics||{}).reduce((a,m)=>a+Number(m?.[k]||0),0),inter=p=>["likes","comments","shares","saves"].reduce((a,k)=>a+sumM(p,k),0);
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:0};
const factor=p=>{const v=sumM(p,"views"),o=live(p.project).filter(x=>x.id!==p.id&&sumM(x,"views")).map(x=>sumM(x,"views"));return v&&o.length>=3?v/median(o):null};
const chTxt=p=>(p.channels||[]).map(c=>CH[c]?.n).filter(Boolean).join(", ");
const nextStage=p=>isKar(p)&&["aufnahme","schnitt"].includes(STAGE[p.status])?"folien":STAGE[p.status]||"posten";
function setStatus(p,k){const was=p.status,od=p.date,t=iso(new Date),put=(st,d)=>{const q=S.posts[p.id];if(!q)return;q.status=st;q.date=d;save("posts",q);render()};p.status=k;if(k==="live"&&(!p.date||p.date>iso(new Date)))p.date=iso(new Date);save("posts",p);if(k==="live"&&was!=="live"){const g=S.projects[p.project].goal||1,n=weekCount(monday(new Date),p.project);if(p.date<t)toast(`Gepostet, eingetragen für den ${fmtD(day(p.date),{day:"numeric",month:"long"})}.`,"Es war heute",()=>put("live",t));else toast(n>=g?"Gepostet. Wochenziel geschafft!":`Gepostet. Noch ${g-n} bis zum Wochenziel.`,"Rückgängig",()=>put(was,od))}}
const atLeast=(p,k)=>{if(flow(projOf(p)).some(s=>s[0]===k)&&stI(p.status,projOf(p))<stI(k,projOf(p)))setStatus(p,k)};
const syncHook=(p,v)=>{const b=p.beats?.[0];if(b&&(!b.x||b.x===p.hook))b.x=v;p.hook=v};
// Schnellprüfung für den ersten Satz, ohne KI
function hookCheck(h){const t=(h||"").trim(),w=t.split(/\s+/).filter(Boolean);if(!w.length)return[["","Noch leer. Fang mit dem an, was dich selbst stoppen würde."]];const r=[];r.push(w.length<=12?["ok",`${w.length} Wörter, gut zu sprechen in 3 Sekunden`]:["no",`${w.length} Wörter sind zu lang. Kürze auf höchstens 12.`]);if(/^(hallo|hi|hey|moin|willkommen|heute zeige|heute möchte|in diesem video)/i.test(t))r.push(["no","Lass die Begrüßung weg und fang mitten im Thema an."]);r.push(/\d|\?|du\b|dein|nicht|nie|kein|diese|warum|wenn/i.test(t)?["ok","Macht neugierig: Zahl, Frage, Gegensatz oder direkte Ansprache"]:["no","Bau eine Zahl, eine Frage oder ein klares Nein ein."]);return r}

/* ---------- Thema ---------- */
// Logos liegen als hochgeladene Datei beim Artifact; Vorschau und Export zeichnen dasselbe Bild
const logos=new Map();
function logoImg(id){if(!logos.has(id)){const e={img:null};logos.set(id,e);const i=new Image;i.onload=()=>{e.img=i};i.src=id.startsWith("data:")?id:"/_blob/"+encodeURIComponent(id)}return logos.get(id)}
const hex=(v,f)=>/^#[0-9a-f]{6}$/i.test(v||"")?v:f;
// Die Oberfläche ist neutral. Ein Projekt kann eigene Farben bekommen (colors:"own"): dann färben sie Videos, Folien, Titelbilder und die Markierung im Plan.
// Mit tint:true färben sie zusätzlich die Oberfläche.
const NEUTRAL={main:"#1b1b1e",accent:"#ffffff"},hasCol=p=>!!p&&p.colors!=="none"&&/^#/.test(p.main||"");
const look=p=>({main:hasCol(p)?hex(p.main,NEUTRAL.main):NEUTRAL.main,accent:hasCol(p)?hex(p.accent,NEUTRAL.accent):NEUTRAL.accent,font:FONTS.includes(p?.font)?p.font:FONTS[0],logo:p?.logo?logoImg(p.logo):null});
const PALETTES=[["#1f3bdb","#c8f04b"],["#42207a","#fec028"],["#0f4c43","#ff9e6d"],["#8a1c1c","#ffd84d"],["#14233f","#ff6fae"],["#5b1a4a","#ffb84d"],["#3b2417","#9be0c4"],["#0b5a7a","#ffe08a"]];
const swatch=p=>hasCol(p)?`<i class="sw" style="background:linear-gradient(135deg,${hex(p.main,"#888888")} 50%,${hex(p.accent,"#cccccc")} 50%)"></i>`:'<i class="sw none"></i>';
const mp=()=>look(P());
function theme(){channels();const p=P(),r=document.documentElement,t=hasCol(p)&&p.tint;r.classList.toggle("tint",!!t);for(const k of["--main","--onmain","--accent","--onaccent"])r.style.removeProperty(k);if(!t)return;const{main:m,accent:a}=look(p);r.style.setProperty("--main",m);r.style.setProperty("--onmain",Motion.on(m));r.style.setProperty("--accent",a);r.style.setProperty("--onaccent",Motion.con(a,m)>=4.5?m:Motion.on(a))}
const markWord=t=>(String(t||"").trim().split(/\s+/).at(-1)||"").replace(/[^\p{L}\p{N}]/gu,"");

/* ---------- Dateien ---------- */
async function saveFile(name,data){if(!dl){toast("Speichern geht nur, wenn du bei Claude angemeldet bist.");return false}try{await dl.save({filename:name,data});return true}catch(e){if(e.code!=="declined")toast(e.code==="host_unavailable"?"Diese App kann keine Dateien speichern. Öffne ContentOS im Browser.":"Das Speichern hat nicht geklappt. Versuch es noch einmal.");return false}}
const fileN=(...a)=>a.filter(Boolean).join("_").replace(/[^\p{L}\p{N}_-]+/gu,"-").slice(0,90).replace(/-+(?=_|$)/g,"");
function zip(files){const T=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const x of b)c=T[(c^x)&255]^(c>>>8);return~c>>>0},E=new TextEncoder,out=[],dir=[];let off=0;const H=(sig,vals)=>{const l=vals.reduce((a,v)=>a+v[1],4),d=new DataView(new ArrayBuffer(l));d.setUint32(0,sig,true);let p=4;for(const[v,s]of vals){s===2?d.setUint16(p,v,true):d.setUint32(p,v,true);p+=s}return new Uint8Array(d.buffer)};
 for(const f of files){const n=E.encode(f.name),c=crc(f.data),s=f.data.length,h=H(0x04034b50,[[20,2],[2048,2],[0,2],[0,2],[33,2],[c,4],[s,4],[s,4],[n.length,2],[0,2]]);out.push(h,n,f.data);dir.push(H(0x02014b50,[[20,2],[20,2],[2048,2],[0,2],[0,2],[33,2],[c,4],[s,4],[s,4],[n.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[off,4]]),n);off+=h.length+n.length+s}
 const ds=dir.reduce((a,b)=>a+b.length,0);return new Blob([...out,...dir,H(0x06054b50,[[0,2],[0,2],[files.length,2],[files.length,2],[ds,4],[off,4],[0,2]])],{type:"application/zip"})}

/* ---------- Claude ---------- */
const ERR={claude_old:"Dein Claude Code ist zu alt. Öffne ein Terminal, gib claude update ein und versuch es noch einmal.",claude_missing:"Claude Code wurde auf diesem PC nicht gefunden. In den Einstellungen unter „Daten und Claude“ steht, wie du es einrichtest.",claude_login:"Claude Code ist nicht angemeldet. Öffne ein Terminal, gib claude ein und melde dich an.",timeout:"Claude hat zu lange gebraucht. Versuch es noch einmal.",offline:"ContentOS läuft nicht mehr. Starte es neu.",rate_limited:"Gerade sind zu viele Anfragen unterwegs oder dein Claude-Limit ist erreicht. Versuch es später noch einmal.",not_granted:"Claude ist für diese App nicht erlaubt. Lade die Seite neu, um es zu erlauben.",refused:"Dazu kann Claude nichts schreiben. Ändere die Eingabe.",invalid_json:"Die Antwort war unvollständig. Versuch es noch einmal.",image_rejected:"Dieses Bild kann nicht gelesen werden. Nimm einen PNG- oder JPG-Screenshot.",session_expired:"Bitte melde dich neu an.",needs_reauth:"Verbinde vidIQ in den Claude-Einstellungen neu.",server_not_connected:"vidIQ ist nicht mit Claude verbunden.",consent_required:"Erlaube ContentOS den Zugriff auf vidIQ und versuch es noch einmal."};
async function ask(btn,label,fn){if(btn._c){btn._c.abort();return}const c=btn._c=new AbortController(),old=btn.innerHTML;btn.textContent=label+", Stopp";btn.classList.add("spin");try{return await fn(c.signal)}catch(e){if(e?.code!=="cancelled")toast(ERR[e?.code]||"Das hat nicht geklappt. Versuch es noch einmal.")}finally{btn._c=null;btn.innerHTML=old;btn.classList.remove("spin")}}
const RULE="Du schreibst Social-Media-Content auf Deutsch, gesprochen, in kurzen Sätzen, ohne Werbefloskeln, ohne Emojis. Erfinde keine Zahlen, Erfolge, Zitate oder Produktfunktionen. Fehlt ein Fakt, schreib in eckigen Klammern, was die Person einsetzen soll.";
function ctx(){const p=P(),top=live().filter(x=>sumM(x,"views")).sort((a,b)=>sumM(b,"views")-sumM(a,"views")).slice(0,5),L=(p.learn||[]).slice(-8);return`Projekt: ${p.name}\nZielgruppe: ${p.audience}\nTon: ${p.tone}\nThemen:\n${(p.pillars||[]).map(x=>`- ${x.n}: ${x.d||""}`).join("\n")}\nKanäle: ${(p.channels||[]).map(c=>CH[c]?.n).filter(Boolean).join(", ")}${top.length?`\nBisher am besten gelaufen: ${top.map(x=>`${x.title} (${sumM(x,"views")} Aufrufe)`).join("; ")}`:""}${L.length?`\nErkenntnisse aus früheren Posts, bitte beachten:\n${L.map(l=>"- "+l.t).join("\n")}`:""}`}
const IDEA='{"titel":"höchstens 60 Zeichen","hook":"erster gesprochener Satz, höchstens 12 Wörter","thema":"genauer Name eines Themas","format":"id","warum":"ein kurzer Satz, warum es funktioniert"';
const fmtList=()=>formats().map(x=>x.id+": "+x.name).join(", ");
