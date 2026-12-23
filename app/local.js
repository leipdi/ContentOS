// Nur in der lokalen Version: stellt der Oberfläche dieselben Schnittstellen bereit wie das Claude-Artefakt
// (Speicher, Claude, Dateien, Diktat), aber über den eigenen Server auf diesem Computer. Der Server bindet diese Datei selbst ein.
(()=>{
const H={"X-ContentOS":"1"},J={...H,"Content-Type":"application/json"};
const fail=async r=>{let e={code:"upstream_error",message:""};try{e=await r.json()}catch{}throw e};
const api=async(p,o={})=>{let r;try{r=await fetch("/api/"+p,{...o,headers:{...(o.body&&typeof o.body==="string"?J:H),...o.headers}})}catch(e){throw e.name==="AbortError"?{code:"cancelled"}:{code:"offline"}}return r.ok?r.status===204?null:r.json():fail(r)};
const freeze=o=>Object.freeze(o);

/* Speicher: Dateien im Datenordner. Änderungen von außen (MCP, Editor) kommen über einen Ereignisstrom */
const subs={};let es=null;
// have: letzter bekannter Stand. Der Server nennt die geänderten Einträge, nur die werden geholt. Eigene Änderungen lösen nichts aus
const have={},key=o=>{const{v,...r}=o||{};return JSON.stringify(r)};
// Antworten können sich überholen: nie einen älteren Stand über einen neueren legen
const newer=(c,id,v)=>!have[c]?.[id]||(v.v||0)>=(have[c][id].v||0);
const snap=(c,changed)=>({docs:Object.entries(have[c]).map(([id,v])=>({id,exists:true,data:()=>freeze(v),metadata:{fromCache:false}})),changed,metadata:{fromCache:false}});
const push=async(c,f)=>{try{have[c]=await api("db/"+c);const s=snap(c);(f?[f]:subs[c]||[]).forEach(x=>x(s))}catch{}};
// Unter Windows ist eine Datei beim Schreiben oft kurz gesperrt. Dann noch einmal fragen, sonst bliebe die Änderung bis zum Neuladen unsichtbar
const pull=async(c,ids)=>{if(!ids||!have[c])return push(c);const ch=new Set;await Promise.all(ids.map(async id=>{let v=null;for(let i=0;;i++)try{v=await api(`db/${c}/${encodeURIComponent(id)}`);break}catch(e){if(e.code==="not_found")break;if(i>4)return;await new Promise(r=>setTimeout(r,150*2**i))}if(v&&!newer(c,id,v))return;if(v?key(v)!==key(have[c][id]):have[c][id]){ch.add(id);if(v)have[c][id]=v;else delete have[c][id]}}));if(ch.size){const s=snap(c,ch);(subs[c]||[]).forEach(x=>x(s))}};
const listen=()=>{if(es)return;es=new EventSource("/api/events");es.onmessage=e=>{const{c,ids,konto,bilder,tiktok,youtube,kopie}=JSON.parse(e.data);if(kopie)return KOPIE.load();if(tiktok)return window.TIKTOK?.back();if(youtube)return youtube===true?window.YOUTUBE?.back():window.YOUTUBE?.got(youtube);if(konto)return window.KONTO?.got(konto);if(bilder)return window.KONTO?.pictures();if(subs[c])pull(c,ids)};let lost=false;es.onerror=()=>{lost=true;note("ContentOS läuft gerade nicht. Starte es neu, dann geht es hier weiter.")};es.onopen=()=>{if(lost){lost=false;note("");window.KONTO?.load();for(const k of [...dirty.keys()])flush(k);Object.keys(subs).forEach(c=>push(c))}}};
const db={doc:p=>{const u="db/"+p.split("/").map(encodeURIComponent).join("/");const[c,id]=[p.slice(0,p.indexOf("/")),p.slice(p.indexOf("/")+1)];return{merge:async(q,leaving)=>{const body=JSON.stringify(q),r=await api(u,{method:"PATCH",body,keepalive:!!leaving&&body.length<2e4});if(have[c]&&newer(c,id,r.doc))have[c][id]=r.doc;return r},delete:()=>{if(have[c])delete have[c][id];return api(u,{method:"DELETE"})}}},collection:c=>({onSnapshot:f=>{(subs[c]??=[]).push(f);listen();push(c,f)}})};

/* Claude: der Server startet Claude Code im Hintergrund */
const b64=f=>new Promise((r,j)=>{const x=new FileReader;x.onload=()=>r({type:f.type||"image/png",data:x.result.split(",")[1]});x.onerror=j;x.readAsDataURL(f)});
const run=async(input,o={})=>{const imgs=o.images?await Promise.all((o.images instanceof Blob?[o.images]:[...o.images]).map(b64)):[];const t=typeof input==="string"?input:input.map(m=>m.content).join("\n\n");return api("claude",{method:"POST",signal:o.signal,body:JSON.stringify({prompt:t,images:imgs,web:!!o.webSearch})})};
const parse=t=>{for(const s of[t,t.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1],t.slice(Math.min(...["{","["].map(c=>t.indexOf(c)).filter(i=>i>=0).concat(t.length)),Math.max(t.lastIndexOf("}"),t.lastIndexOf("]"))+1)])try{if(s)return JSON.parse(s)}catch{}throw{code:"invalid_json",text:t}};
const sample=Object.assign(async(i,o)=>{const{text}=await run(i,o);return{text,truncated:false}},{json:async(i,o)=>parse((await run((typeof i==="string"?i:i.map(m=>m.content).join("\n\n"))+"\n\nDeine Antwort wird maschinell gelesen: gib ausschließlich gültiges JSON aus.",o)).text),limits:async()=>({maxPromptBytes:262144,images:{maxCount:4,maxInputBytes:2e7,mediaTypes:["image/png","image/jpeg","image/webp"]},webSearch:true})});

/* Dateien und Logos */
const downloads={save:async({filename,data})=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data])),a=document.createElement("a");a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);return{status:"saved"}}};
const assets={upload:f=>api("assets",{method:"POST",body:f,headers:{"Content-Type":f.type}})};

/* Einsprechen über die Spracherkennung des Browsers (Chrome, Edge). In der Desktop-App gibt es diesen Dienst nicht, dort bleiben die Mikrofon-Knöpfe weg */
const SR=!/Electron/.test(navigator.userAgent)&&(window.SpeechRecognition||window.webkitSpeechRecognition);
const dictation=SR&&(()=>{let r=null,P=()=>{},F=()=>{},T=()=>{};return{onPartial:f=>P=f,onFinal:f=>F=f,onState:f=>T=f,start:()=>new Promise((ok,no)=>{r=new SR;r.lang="de-DE";r.interimResults=true;r.continuous=true;r.onstart=()=>{T({state:"listening"});ok()};r.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)F({text:e.results[i][0].transcript.trim()});else t+=e.results[i][0].transcript;if(t)P({text:t})};r.onerror=e=>no({code:e.error==="not-allowed"?"not_granted":e.error});r.onend=()=>T({state:"idle"});r.start()}),stop:async()=>r?.stop()}})();
addEventListener("load",()=>setTimeout(()=>load(),1500));
window.claude={use:async n=>({db,sample,downloads,assets,dictation:dictation||null})[n]??null};

/* Zusatz in den Einstellungen: Verbindungen, Datenordner, Verlauf */
let st=null,hist=null;const E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// Belegter Platz. Wird erst geholt, wenn man „Sicherung“ öffnet
let sp=null;const gb=n=>n>=1e9?nf(n/1e9,1)+" GB":n>=1e5?nf(n/1e6,1)+" MB":"0 MB";
const spaceTxt=()=>!sp?"Wird gezählt …":(sp.belegt?`${gb(sp.belegt)} bei ${sp.posts} ${sp.posts===1?"Post":"Posts"}.`:"Noch keine.")+(sp.papierkorb?` Dazu ${gb(sp.papierkorb)} im Papierkorb. Verworfenes verschwindet dort nach 30 Tagen von selbst.`:" Löschst du einen Post, bleiben sie noch 30 Tage im Papierkorb.");
async function showSpace(){try{sp=await Medien.space()}catch{return}const e=$("#platz"),b=$("#platzweg");if(e)e.textContent=spaceTxt();if(b)b.hidden=!sp.papierkorb}
// Jede neue Version wird einmal gemeldet, danach steht sie nur noch in den Einstellungen
let nw=null;const lookNews=async()=>{if(!ls.get("neues",true))return;try{nw=await api("neues")}catch{return}if(!nw.neu)return;if(ls.get("neuGesehen","")!==nw.neu&&!inSetup()){ls.set("neuGesehen",nw.neu);toast(`ContentOS ${nw.neu} ist da.`,"Ansehen",()=>{goSet("allgemein");setTimeout(()=>$("#j-news")?.scrollIntoView({block:"center"}),300)})}if(S.view==="mehr"&&quiet())render()};
setTimeout(lookNews,9000);setInterval(lookNews,12*36e5);document.addEventListener("change",e=>{if(e.target.dataset?.news!=null){ls.set("neues",e.target.checked);if(e.target.checked)lookNews();else{nw=null;render()}}});
let ld=null,warned=false;const load=()=>ld??=(KOPIE.load(),refreshStatus()).finally(()=>ld=null);const refreshStatus=async()=>{[st,hist]=await Promise.all([api("status"),api("history")]).catch(()=>[null,null]);setDots();wizStatus();if(BOT.open)drawBot();if(st?.broken?.length&&!warned){warned=true;note(`${st.broken.length===1?"Ein Eintrag lässt":`${st.broken.length} Einträge lassen`} sich nicht lesen. Mehr dazu steht in den Einstellungen unter „Sicherung“.`)}if(st&&["mehr","heute"].includes(S.view)&&quiet()&&!$("dialog[open]"))render()};
// Assistent: Antwort kommt zeilenweise, ein Schritt pro Zeile
const agent=async(q,signal,on)=>{let r;try{r=await fetch("/api/agent",{method:"POST",headers:J,signal,body:JSON.stringify(q)})}catch(e){throw{code:e.name==="AbortError"?"cancelled":"offline"}}if(!r.ok)await fail(r);const rd=r.body.pipeThrough(new TextDecoderStream).getReader();let b="",out=null;try{for(;;){const{value,done}=await rd.read();if(done)break;b+=value;let i;while((i=b.indexOf("\n"))>=0){const d=JSON.parse(b.slice(0,i));b=b.slice(i+1);if(d.type==="step")on(d);else out=d}}}catch(e){throw{code:e.name==="AbortError"?"cancelled":"offline"}}if(!out||out.type==="error")throw out||{code:"upstream_error"};return out};
/* Claude einrichten: Schritt für Schritt, je nach Computer und danach, was noch fehlt */
const WIN=/Win/.test(navigator.platform||navigator.userAgent),TERM=WIN?"PowerShell":"Terminal";
const OPEN=WIN?"Drück die Windows-Taste, tipp <b>PowerShell</b> und öffne es.":MAC?"Drück ⌘ und Leertaste, tipp <b>Terminal</b> und öffne es.":"Öffne ein Terminal.";
const cmdBox=c=>`<div class="cmdbox"><code>${E(c)}</code><button data-a="lcmd" data-id="${E(c)}">Kopieren</button></div>`;
async function setupSheet(again){
  if(!st)await load();
  DG._r=true;
  if(st?.claude&&st.login!==false)return sheet("Claude ist bereit",`<p class="lead">ContentOS nutzt Claude Code ${E(st.claude)} über dein eigenes Abo.</p><p>Überall, wo du einen Claude-Knopf siehst, kann Claude jetzt schreiben, planen und schneiden. Mit „Claude fragen“ gibst du eigene Aufträge. Jede Änderung nimmst du mit einem Klick zurück.</p><div><button class="pri big" data-a="closedlg">Weiter</button></div>`);
  const login=`<li><h2>Anmelden</h2><p>${st?.claude?OPEN:`Öffne ein <b>neues</b> ${TERM}-Fenster.`} Gib diesen Befehl ein, drück Enter und folge der Anmeldung im Browser.</p>${cmdBox("claude")}</li>`;
  const install=`<li><h2>Claude Code installieren</h2><p>${OPEN} Füg diesen Befehl ein und drück Enter. Der Download zeigt keinen Fortschritt, warte einfach kurz.</p>${cmdBox(WIN?"irm https://claude.ai/install.ps1 | iex":"curl -fsSL https://claude.ai/install.sh | bash")}</li>`;
  sheet("Claude einrichten",`<p class="lead">${st?.claude?"Claude Code ist installiert, es fehlt nur noch die Anmeldung.":"Claude schreibt Skripte, füllt deinen Plan und schneidet mit. Du brauchst dafür ein bezahltes Claude-Abo, im kostenlosen ist Claude Code nicht dabei."}</p>${again?`<p class="note" role="status">${st?st.claude?"Noch nicht angemeldet.":"Claude Code wurde noch nicht gefunden.":"ContentOS konnte gerade nicht nachsehen."} Geh die Schritte noch einmal durch und prüf dann erneut.</p>`:""}<ol class="howto">${st?.claude?"":install}${login}<li><h2>Prüfen</h2><p>Komm danach hierher zurück.</p><button class="pri" data-a="lcheck">Jetzt prüfen</button></li></ol><p class="small sub">Klemmt etwas? <a href="https://code.claude.com/docs/de/setup" target="_blank" rel="noopener">Ausführliche Anleitung von Claude</a></p>`);
}
window.LOCAL={api,agent,ready:()=>!st?(load(),null):!!st.claude&&st.login!==false,
 claude:()=>!st?(load(),"wird geprüft …"):st.claude?st.login===false?"gefunden, aber noch nicht angemeldet":`Claude Code ${E(st.claude)} gefunden, läuft über dein Abo`:"noch nicht eingerichtet",
 api,version:()=>st?.version||"",alarm:()=>!!st?.broken?.length||KOPIE.alarm(),
 claudeSet:()=>!st?"<p>Lade …</p>":setRow("Claude in ContentOS",st.claude&&st.login!==false?`Claude Code ${E(st.claude)} läuft über dein Abo.`:st.claude?"Claude Code ist da, aber noch nicht angemeldet.":"Schreibt Skripte, füllt den Plan und schneidet mit. Dafür fehlt noch Claude Code.",st.claude&&st.login!==false?setOk("Bereit"):`<button class="pri" data-a="lsetup">Einrichten</button>`)
  +setRow("Claude Desktop und Claude Code",`Können deine Posts lesen, planen und schreiben. Einmal verbinden, danach Claude Desktop ${MAC?"mit ⌘ Q beenden und neu öffnen":"neu starten"}.`,`<button data-a="lconnect">Verbinden</button>`,`<p id="lmsg" class="small" role="status"></p><details class="fold"><summary>Von Hand verbinden</summary><div class="stack"><p class="small sub">Andere Programme mit MCP-Unterstützung erreichen ContentOS unter dieser Adresse, solange es läuft:</p><div class="cmdbox"><code>${E(st.mcp)}</code><button data-a="lcmd" data-id="${E(st.mcp)}">Kopieren</button></div><div><button data-a="lcopy">Konfiguration für Claude Desktop kopieren</button></div></div></details>`),
 history:()=>!st?"":setRow("Älteren Stand zurückholen","Einmal am Tag wird alles gesichert, auch Bilder. Die letzten 30 Tage bleiben. Aufnahmen und Videos sind wegen ihrer Größe nicht dabei.","",`${st.broken?.length?`<p class="note" role="alert">${st.broken.length===1?"Eine Datei ist":`${st.broken.length} Dateien sind`} beschädigt und ${st.broken.length===1?"fehlt":"fehlen"} in neuen Sicherungen: <code>${st.broken.map(E).join(", ")}</code>. Hol einen älteren Stand zurück oder repariere sie im Datenordner.</p>`:""}${hist?.length?`<div class="row nowrap"><select id="lh" aria-label="Stand wählen">${hist.map(h=>`<option value="${E(h.file)}">${E(h.label)}, ${h.posts} Posts${h.fehlt?", unvollständig":""}</option>`).join("")}</select><button data-a="lrestore">Zurückholen</button></div>`:`<p class="small sub">Noch kein älterer Stand.</p>`}`),
 space:()=>setRow("Aufnahmen und fertige Videos",`<span id="platz">${spaceTxt()}</span>`,`<button data-a="lempty" id="platzweg"${sp?.papierkorb?"":" hidden"}>Verworfene löschen</button>`),
 // Neue Versionen: nur ein Hinweis mit Link, installiert wird von Hand
 lookNews,news:()=>setRow("Nach neuen Versionen sehen",nw?.neu?`Version ${E(nw.neu)} ist da. Lade sie herunter und installier sie über die alte. Deine Inhalte bleiben.`:"Fragt ab und zu bei GitHub nach. Installiert wird nichts von selbst.",(nw?.neu?`<a class="btn pri" href="${E(nw.url)}" target="_blank" rel="noopener">Zum Download</a>`:"")+flip('data-news id="j-news"',ls.get("neues",true),"Nach neuen Versionen sehen")),
 showSpace,folder:()=>st?setRow("Speicherort","In diesem Ordner liegen deine Inhalte, Aufnahmen und fertigen Videos als Dateien.","",`<div class="cmdbox"><code>${E(st.data)}</code><button data-a="lcmd" data-id="${E(st.data)}">Kopieren</button></div>`):"",
 actions:{
  lsetup:()=>setupSheet(),
  lempty:async(_,b)=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent="Wirklich? Das lässt sich nicht zurücknehmen";return}delete b.dataset.sure;b.textContent="Verworfene löschen";try{await Medien.empty();toast("Verworfene Aufnahmen gelöscht")}catch{oops("Das hat nicht ganz geklappt. Versuch es noch einmal.")}showSpace()},
  lcheck:async(_,b)=>{b.disabled=true;b.textContent="Prüfe …";await load();if(DG.open)setupSheet(true)},
  lcmd:async(_,b)=>{try{await navigator.clipboard.writeText(b.dataset.id);toast("Kopiert")}catch{oops("Kopieren ging nicht. Markier den Text und kopier ihn von Hand.")}},
  lconnect:async()=>{const m=$("#lmsg");m.textContent="Verbinde …";try{const r=await api("connect",{method:"POST"});m.textContent=r.lines.join(" ")}catch{m.textContent="Das hat nicht geklappt. Nutze „Konfiguration kopieren“ und füge sie in Claude Desktop unter Einstellungen, Entwickler ein."}},
  lcopy:async()=>{try{await navigator.clipboard.writeText(JSON.stringify(st.config,null,2));toast("Konfiguration kopiert")}catch{$("#lmsg").textContent=JSON.stringify(st.config)}},
  lrestore:async(_,b)=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent="Wirklich? Der jetzige Stand wird vorher gesichert";return}try{await api("history/restore",{method:"POST",body:JSON.stringify({file:$("#lh").value})});toast("Stand zurückgeholt");load()}catch{oops("Dieser Stand konnte nicht gelesen werden.")}}}};
})();
