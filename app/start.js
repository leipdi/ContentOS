// Geführter Start: fünf kurze Fragen, daneben eine Vorschau, am Ende steht der erste Post im Plan.
// Läuft beim ersten Öffnen und bei jedem weiteren Projekt. Der Entwurf übersteht ein Neuladen, gespeichert wird das Projekt erst am Schluss.
const WZ_STEPS=["Projekt","Themen","Rhythmus","Look","Erster Post"];
const WZ_DAYS=[[1,"Mo"],[2,"Di"],[3,"Mi"],[4,"Do"],[5,"Fr"],[6,"Sa"],[0,"So"]];
const newWiz=()=>({i:0,tpl:"",p:blank(),desc:"",idea:"",sug:[]});
const wiz=()=>S.draft??=ls.get("draft",null)||newWiz();
const wizTpl=()=>TPL_PROJ.find(t=>t.id===wiz().tpl)||TPL_PROJ.find(t=>t.id==="leer");
const wizKeep=()=>ls.set("draft",S.draft);
const wizEnd=()=>{S.wiz=false;S.draft=null;ls.set("draft",null)};
const wizDate=()=>nextFree(wiz().p);
const wizSpec=()=>{const{p,idea}=wiz(),text=idea.trim()||(p.name.trim()?`Der erste Post von ${p.name.trim()}`:"Dein erster Post beginnt hier");return{tpl:"hook",dur:4,bg:"main",text,mark:markWord(text)}};
const wizRhythm=()=>{const{p}=wiz(),d=WDAY.filter(([k])=>p.days.includes(k)).map(x=>x[1]);
  if(!d.length)return"Wähl mindestens einen Tag, dann schlägt ContentOS dir Termine vor.";
  return`${d.length===1?"Ein Post":`${d.length} Posts`} pro Woche: ${d.length>1?d.slice(0,-1).join(", ")+" und "+d.at(-1):d[0]} um ${p.time} Uhr.`};

const WZ={
  Projekt:()=>{const{p,tpl}=wiz();return`<h1 tabindex="-1">Wofür machst du Content?</h1>
    <p class="lead">${S.wiz?"Jedes Projekt bekommt eigene Themen, Kanäle und einen eigenen Plan.":"ContentOS bringt dich von der Idee bis zum fertigen Post. Fünf kurze Fragen, dann steht dein erster Post im Plan."} Alles lässt sich später ändern.</p>
    <label class="f">Name<input id="wz-name" data-wz="name" maxlength="80" value="${esc(p.name)}" placeholder="Dein Name, deine Marke oder dein Thema" autocomplete="off"></label>
    <div class="stack"><h2>Was passt am besten?</h2><div class="tplgrid" role="group" aria-label="Art des Projekts">${TPL_PROJ.map(t=>`<button type="button" data-a="wztpl" data-id="${t.id}" aria-pressed="${t.id===tpl}"><strong>${t.n}</strong><span>${t.d}</span></button>`).join("")}</div></div>
    <div id="wzclaude">${wizClaude()}</div>`},
  Themen:()=>{const{p,ai}=wiz(),L=p.pillars;return`<h1 tabindex="-1">Worüber sprichst du?</h1>
    <p class="lead">${ai?"Das hat Claude aus deiner Beschreibung gemacht. Ändere, was nicht passt.":"Drei bis fünf Themen reichen. So fällt dir immer etwas ein, und dein Plan bleibt abwechslungsreich."}</p>
    <div class="wzt">${L.map((x,i)=>`<div><input data-wp="${i}.n" value="${esc(x.n)}" aria-label="Thema ${i+1}" placeholder="Thema ${i+1}"><input data-wp="${i}.d" value="${esc(x.d)}" aria-label="Worum es bei Thema ${i+1} geht" placeholder="Worum es dabei geht (freiwillig)"><button type="button" class="icon" data-a="wzdel" data-id="${i}" aria-label="Thema ${i+1} entfernen">${icon("M6 6l12 12M18 6L6 18",18)}</button></div>`).join("")}${L.length<6?`<button type="button" data-a="wzadd">Thema hinzufügen</button>`:""}</div>
    <label class="f">Für wen ist das? (freiwillig)<input data-wz="audience" value="${esc(p.audience)}" placeholder="z. B. Leute, die gerade ihre erste Wohnung einrichten"></label>`},
  Rhythmus:()=>{const{p}=wiz();return`<h1 tabindex="-1">Wo und wann postest du?</h1>
    <p class="lead">Nimm dir lieber wenig vor und bleib dran. Ein fester Tag pro Woche ist ein guter Anfang.</p>
    <div class="stack"><h2>Kanäle</h2><div class="checks" role="group" aria-label="Kanäle">${Object.keys(CH).map(k=>`<label><input type="checkbox" data-wc="${esc(k)}"${p.channels.includes(k)?" checked":""}>${chN(k)}</label>`).join("")}</div></div>
    <div class="stack"><h2>Tage</h2><div class="checks" role="group" aria-label="Posting-Tage">${WZ_DAYS.map(([k,n])=>`<label><input type="checkbox" data-wd="${k}"${p.days.includes(k)?" checked":""}>${n}</label>`).join("")}</div><label class="f wztime">Uhrzeit<input type="time" data-wz="time" value="${esc(p.time)}"></label><p id="wzr" role="status">${esc(wizRhythm())}</p></div>`},
  Look:()=>{const{p}=wiz(),own=hasCol(p),cur=own?p.main+"|"+p.accent:"";return`<h1 tabindex="-1">Wie soll es aussehen?</h1>
    <p class="lead">Farben und Schrift gelten für deine Titelbilder, Folien und Grafiken im Video. Ein Logo kannst du später im Projekt ergänzen.</p>
    <div class="stack"><h2>Farben</h2><div class="wzpal" role="group" aria-label="Farben"><button type="button" data-a="wzcol" data-id="" aria-pressed="${!own}">Neutral</button>${PALETTES.map(([a,b])=>`<button type="button" data-a="wzcol" data-id="${a}|${b}" aria-pressed="${cur===a+"|"+b}" aria-label="Farben ${a} und ${b}"><i class="sw" style="background:linear-gradient(135deg,${a} 50%,${b} 50%)"></i></button>`).join("")}</div>
    <div class="row"><label class="f">Eigene Hauptfarbe<input type="color" data-wz="main" value="${hex(p.main,NEUTRAL.main)}"></label><label class="f">Eigene Akzentfarbe<input type="color" data-wz="accent" value="${hex(p.accent,NEUTRAL.accent)}"></label></div></div>
    <div class="stack"><h2>Schrift</h2><div class="wzfont" role="group" aria-label="Schrift">${FONTS.map(f=>`<button type="button" data-a="wzfont" data-id="${f}" aria-pressed="${p.font===f}" style="font-family:'${f}',sans-serif">${f}</button>`).join("")}</div></div>`},
  "Erster Post":()=>{const{idea,sug}=wiz(),L=sug.length?sug.map(x=>x.titel):wizTpl().ideas;return`<h1 tabindex="-1">Was wird dein erster Post?</h1>
    <p class="lead">Ein Satz reicht. Das Skript schreibst du danach in Ruhe.</p>
    <label class="f">Deine Idee<input id="wz-idea" data-wz="idea" class="hookin" maxlength="120" value="${esc(idea)}" autocomplete="off"></label>
    <div class="stack"><h2>${sug.length?"Vorschläge von Claude":"Fällt dir nichts ein? Nimm eine davon"}</h2><div class="pick">${L.map((t,i)=>`<button type="button" data-a="wzidea" data-id="${i}" aria-pressed="${t===idea}">${esc(t)}</button>`).join("")}</div>${LOCAL_READY()?`<div><button type="button" data-a="wzsug">${sug.length?"Neue Vorschläge":"Claude passende Ideen vorschlagen lassen"}</button></div>`:""}</div>
    <p class="sub">Der Post kommt auf ${fmtD(day(wizDate()),{weekday:"long",day:"numeric",month:"long"})}. Verschieben geht jederzeit.</p>`}
};
// true, wenn Claude benutzbar ist. In der lokalen App erst, wenn Claude Code gefunden und angemeldet ist
const LOCAL_READY=()=>window.LOCAL?LOCAL.ready()===true:!!sample;
function wizClaude(){
  if(LOCAL_READY())return`<div class="describe"><label for="wz-desc"><b>Oder beschreib es, Claude füllt den Rest aus</b></label><textarea id="wz-desc" data-wz="desc" rows="2" placeholder="z. B. Ich baue Möbel aus Altholz und zeige auf Instagram, wie sie entstehen. Zwei Videos pro Woche, locker und ehrlich.">${esc(wiz().desc)}</textarea><button type="button" data-a="wzai">Ausfüllen lassen</button></div>`;
  if(window.LOCAL?.ready()===false)return`<div class="describe row"><p class="grow"><b>Claude kann dir hier helfen.</b> <span class="sub">Freiwillig. Alles in ContentOS geht auch ohne.</span></p><button type="button" data-a="lsetup">Claude einrichten</button></div>`;
  return"";
}
// Der Server meldet erst nach einem Moment, ob Claude da ist. Dann nur diesen Teil austauschen, damit niemand beim Tippen gestört wird
function wizStatus(){const b=$("#wzclaude");if(b&&!b.contains(document.activeElement))b.innerHTML=wizClaude()}

V.start=()=>{const w=wiz(),last=w.i===WZ_STEPS.length-1;return`<div class="setup"><form class="setin" data-s="wiz" novalidate>
  <header><b>ContentOS</b><ol aria-label="Fortschritt">${WZ_STEPS.map((n,i)=>`<li class="${i<w.i?"ok":i===w.i?"now":""}"${i===w.i?' aria-current="step"':""}>${i<w.i?`<button type="button" class="t" data-a="wzgo" data-id="${i}">${n}</button>`:`<span>${n}</span>`}</li>`).join("")}</ol>${S.wiz?`<button type="button" class="quiet" data-a="wzx">Abbrechen</button>`:""}</header>
  <div class="wzq">${WZ[WZ_STEPS[w.i]]()}</div>
  <aside aria-hidden="true"><canvas id="wzc" width="405" height="720"></canvas><div class="wzw">${WZ_DAYS.map(([k,n])=>`<i data-k="${k}" class="${w.p.days.includes(k)?"on":""}">${n}</i>`).join("")}</div></aside>
  <footer>${w.i?`<button type="button" class="big" data-a="wzgo" data-id="${w.i-1}">Zurück</button>`:""}<button class="pri big">${last?"Post einplanen":"Weiter"}</button>${w.i?`<button type="button" class="quiet" data-a="wzskip">${last?"Ohne Post starten":"Rest überspringen"}</button>`:S.wiz?"":`${window.LOCAL?`<p class="small sub">Alles liegt auf deinem Computer, ganz ohne Konto.</p>`:""}${window.LOCAL?`<button type="button" class="quiet" data-a="konto">Mit Konto anmelden</button>`:""}${window.LOCAL?`<button type="button" class="quiet" data-a="kpback">Aus Kopie holen</button>`:""}<label class="linkbtn">Sicherung einspielen<input type="file" id="restore" accept=".json,application/json"></label>`}</footer>
</form></div>`};
after.start=()=>wizPreview();
function wizPreview(){const c=$("#wzc");if(!c)return;const l=()=>look(wiz().p);Motion.fonts(l()).then(()=>c.isConnected&&loop(c,()=>[wizSpec(),l()]))}
function wizGo(i){const w=wiz();w.i=clampN(i,0,WZ_STEPS.length-1);if(w.i===1&&!w.p.pillars.length)w.p.pillars=[1,2,3].map(()=>({n:"",d:""}));wizKeep();render();$("#main").scrollTop=0;($("#wz-idea")||$(".wzq h1"))?.focus()}

async function wizFill(btn){
  const w=wiz(),t=w.desc.trim();
  if(t.length<10)return toast("Schreib ein, zwei Sätze mehr dazu.");
  const r=await ask(btn,"Claude füllt aus",sig=>sample.json(`Jemand richtet ein Werkzeug für Social-Media-Content ein und beschreibt sein Projekt so:\n"${t}"\n${w.p.name.trim()?`Name des Projekts: ${w.p.name.trim()}\n`:""}\nLeite daraus eine Konfiguration ab. Erfinde keine Fakten. Farben nur, wenn in der Beschreibung Farben oder ein farblicher Stil genannt werden: dunkle Hauptfarbe und helle Akzentfarbe. Sonst null.\nMögliche Kanäle: ${Object.keys(CATALOG).join(", ")}. Mögliche Schriften: ${FONTS.join(", ")}.\nAntworte nur mit JSON: {"name":"kurz","audience":"ein Satz","tone":"ein bis zwei Sätze","pillars":[{"n":"kurzer Themenname","d":"ein Satz"}],"channels":["..."],"days":[Wochentage als Zahl, 0 = Sonntag, so viele wie Posts pro Woche],"main":"#rrggbb oder null","accent":"#rrggbb oder null","font":"..."}\nDrei bis fünf Themen.`,{signal:sig,cache:false}));
  // In der Zwischenzeit abgebrochen oder neu angefangen: Antwort verwerfen
  if(!r?.name||S.draft!==w)return;
  const p=w.p,ch=(r.channels||[]).filter(k=>CATALOG[k]),days=[...new Set((r.days||[]).map(Number))].filter(d=>d>=0&&d<7);
  Object.assign(p,{name:p.name.trim()||String(r.name).slice(0,80),audience:String(r.audience||""),tone:String(r.tone||""),pillars:(r.pillars||[]).slice(0,6).map(x=>({n:String(x.n||""),d:String(x.d||"")})).filter(x=>x.n)});
  if(ch.length)p.channels=ch;
  if(days.length)p.days=days;
  if(FONTS.includes(r.font))p.font=r.font;
  if(/^#[0-9a-f]{6}$/i.test(r.main||""))Object.assign(p,{colors:"own",main:r.main,accent:hex(r.accent,"#ffffff")});
  w.ai=true;w.sug=[];wizGo(1);
}
async function wizIdeas(btn){
  const w=wiz(),r=await ask(btn,"Claude überlegt",sig=>sample.json(`${RULE}\n\n${ctx(w.p)}\n\nSchlag 3 Ideen für den allerersten Post dieses Projekts vor. Jede muss allein mit dem Handy in 15 Minuten machbar und konkret sein: eine Situation, ein Ort oder ein Gegenstand, nicht nur ein Thema.\nFormate (id: Name): ${fmtList()}\nAntworte nur mit einem JSON-Array: [${IDEA}}]`,{signal:sig,cache:false}));
  if(!Array.isArray(r)||S.draft!==w)return;
  w.sug=r.filter(x=>x?.titel).slice(0,3).map(x=>({titel:String(x.titel).slice(0,120),hook:String(x.hook||""),thema:x.thema,format:x.format}));
  wizKeep();render();
}
function wizDone(withPost){
  const w=wiz(),p=w.p,idea=w.idea.trim();
  p.name=p.name.trim();p.pillars=p.pillars.map(x=>({n:x.n.trim(),d:x.d.trim()})).filter(x=>x.n);p.goal=Math.max(1,p.days.length);p.order=projs().length;
  save("projects",p);setPid(p.id);S.mot=null;
  let msg="Projekt angelegt.";
  if(withPost&&idea){
    const g=w.sug.find(x=>x.titel===idea),f=g&&fmtOf(g.format),date=wizDate();
    const q=newPost({title:idea,date,...(f?{format:f.id,beats:mkBeats(f)}:{})});
    if(g){q.pillar=p.pillars.find(x=>x.n===g.thema)?.n||q.pillar;syncHook(q,g.hook)}
    save("posts",q);
    msg=`Fertig. Dein erster Post steht am ${fmtD(day(date),{weekday:"long"})} im Plan.`;
  }
  wizEnd();go("heute",true);toast(msg);
}
function openNew(){S.wiz=true;if(BOT.open)botToggle(false);render();$("#wz-name")?.focus()}

const WA={
  wzgo:i=>wizGo(+i),wzskip:()=>wizDone(false),wzx:()=>{wizEnd();render()},
  wztpl:id=>{const w=wiz(),t=TPL_PROJ.find(x=>x.id===id);if(w.tpl===id)return;w.tpl=id;w.ai=false;w.sug=[];w.p.tone=t.tone;w.p.pillars=pilObj(t.pillars.join("\n"));wizKeep();$$('[data-a="wztpl"]').forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===id));if(!w.p.name.trim())$("#wz-name").focus()},
  wzadd:()=>{wiz().p.pillars.push({n:"",d:""});wizKeep();render();$$(".wzt>div").at(-1).firstElementChild.focus()},
  wzdel:i=>{wiz().p.pillars.splice(i,1);wizKeep();render()},
  wzcol:id=>{const p=wiz().p,[a,b]=id.split("|");if(b)Object.assign(p,{colors:"own",main:a,accent:b});else{p.colors="none";delete p.main;delete p.accent}wizKeep();render()},
  wzfont:id=>{wiz().p.font=id;wizKeep();render()},
  wzidea:i=>{const w=wiz();w.idea=(w.sug.length?w.sug.map(x=>x.titel):wizTpl().ideas)[i];wizKeep();render();$("#wz-idea").focus()},
  wzai:(_,b)=>wizFill(b),wzsug:(_,b)=>wizIdeas(b)
};
function wizSubmit(){const w=wiz();
  if(!w.p.name.trim()){if(w.i)wizGo(0);oops("Gib deinem Projekt noch einen Namen.");$("#wz-name").focus();return}
  if(w.i<WZ_STEPS.length-1)return wizGo(w.i+1);
  if(!w.idea.trim()){toast("Schreib eine Idee auf oder nimm einen Vorschlag.");$("#wz-idea").focus();return}
  wizDone(true)}
document.addEventListener("input",e=>{const t=e.target,d=t.dataset;if(!t.closest("[data-s=wiz]"))return;const w=wiz(),p=w.p;
  if(d.wz==="idea"||d.wz==="desc")w[d.wz]=t.value;
  else if(d.wz==="main"||d.wz==="accent"){p.colors="own";p.main=hex(p.main,NEUTRAL.main);p.accent=hex(p.accent,NEUTRAL.accent);p[d.wz]=t.value;$$('[data-a="wzcol"]').forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===p.main+"|"+p.accent))}
  else if(d.wz==="time")p.time=t.value||"18:00";
  else if(d.wz){p[d.wz]=t.value;if(d.wz==="name"&&t.value.trim())$("#toast .bad")?.remove()}
  else if(d.wp){const[i,k]=d.wp.split(".");p.pillars[i][k]=t.value}
  else if(d.wc)p.channels=t.checked?[...p.channels,d.wc]:p.channels.filter(c=>c!==d.wc);
  else if(d.wd){const k=+d.wd;p.days=t.checked?[...p.days,k]:p.days.filter(x=>x!==k);$(`.wzw [data-k="${k}"]`).classList.toggle("on",t.checked)}
  if(d.wd||d.wz==="time")$("#wzr").textContent=wizRhythm();
  if(d.wz==="idea")$$('[data-a="wzidea"]').forEach(b=>b.setAttribute("aria-pressed",b.textContent===t.value));
  wizKeep();if(calm())wizPreview()});

/* ---------- Erste Schritte auf „Heute“: führen am ersten Post entlang ---------- */
function firsts(){
  if(ls.get("firsts",0))return"";
  const A=Object.values(S.posts),mine=posts(),n=tasks()[0]?.p,cut=p=>p.edit||["schnitt","bereit","live"].includes(p.status);
  const L=[
    ["Idee festhalten","Ein Satz reicht",A.length>0,"quick"],
    ["Skript schreiben","Erster Satz, dann ein paar Stichpunkte",A.some(p=>p.beats?.some(b=>b.x)||p.status!=="idee"),"skript"],
    ["Aufnehmen und schneiden","Pausen fliegen von selbst raus",A.some(cut),"aufnahme"],
    ["Posten","Text kopieren, hochladen, abhaken",A.some(p=>p.status==="live"),"posten"],
    ...(window.LOCAL?[["Claude dazuholen","Schreibt und plant mit, freiwillig",LOCAL.ready()===true,"lsetup"]]:[])];
  const done=L.filter(x=>x[2]).length,next=L.findIndex(x=>!x[2]);
  if(next<0){ls.set("firsts",1);return""}
  const act=a=>a==="quick"||a==="lsetup"?`data-a="${a}"`:n?`data-a="open" data-id="${esc(n.id)}" data-tab="${isKar(n)&&a==="aufnahme"?"folien":a}"`:'data-a="quick"';
  return`<section class="firsts"><div class="head"><h2>Erste Schritte <span class="sub num">${done} von ${L.length} erledigt</span></h2><button class="quiet" data-a="firstsx">Ausblenden</button></div><ol>${L.map(([t,d,ok,a],i)=>`<li class="${ok?"ok":i===next?"now":""}">${ok?`<div><b>${t}</b><small>Erledigt</small></div>`:`<button ${act(a)}><b>${t}</b><small>${d}</small></button>`}</li>`).join("")}</ol></section>`;
}
