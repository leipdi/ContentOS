// Nur in der lokalen Version: stellt der Oberfläche dieselben Schnittstellen bereit wie das Claude-Artefakt
// (Speicher, Claude, Dateien, Diktat), aber über den eigenen Server auf diesem PC. Der Server bindet diese Datei selbst ein.
(()=>{
const H={"X-ContentOS":"1"},J={...H,"Content-Type":"application/json"};
const fail=async r=>{let e={code:"upstream_error",message:""};try{e=await r.json()}catch{}throw e};
const api=async(p,o={})=>{let r;try{r=await fetch("/api/"+p,{...o,headers:{...(o.body&&typeof o.body==="string"?J:H),...o.headers}})}catch(e){throw e.name==="AbortError"?{code:"cancelled"}:{code:"offline"}}return r.ok?r.status===204?null:r.json():fail(r)};
const freeze=o=>Object.freeze(o);

/* Speicher: Dateien im Datenordner. Änderungen von außen (MCP, Editor) kommen über einen Ereignisstrom */
const subs={};let es=null;
const snap=async c=>{const d=await api("db/"+c);return{docs:Object.entries(d).map(([id,v])=>({id,exists:true,data:()=>freeze(v),metadata:{fromCache:false}})),metadata:{fromCache:false}}};
const push=async(c,f)=>{try{const s=await snap(c);(f?[f]:subs[c]||[]).forEach(x=>x(s))}catch{}};
const listen=()=>{if(es)return;es=new EventSource("/api/events");es.onmessage=e=>{const c=JSON.parse(e.data);if(S.view==="mehr"&&S.tab.mehr==="daten")load();else st=null;if(subs[c])push(c)};let lost=false;es.onerror=()=>{lost=true;note("ContentOS läuft gerade nicht. Starte es neu, dann geht es hier weiter.")};es.onopen=()=>{if(lost){lost=false;note("");for(const k of [...dirty.keys()])flush(k);Object.keys(subs).forEach(c=>push(c))}}};
const db={doc:p=>{const u="db/"+p.split("/").map(encodeURIComponent).join("/");return{set:v=>api(u,{method:"PUT",body:JSON.stringify(v)}),merge:(doc,base)=>api(u,{method:"PATCH",body:JSON.stringify({doc,base})}),delete:()=>api(u,{method:"DELETE"})}},collection:c=>({onSnapshot:f=>{(subs[c]??=[]).push(f);listen();push(c,f)}})};

/* Claude: der Server startet Claude Code im Hintergrund */
const b64=f=>new Promise((r,j)=>{const x=new FileReader;x.onload=()=>r({type:f.type||"image/png",data:x.result.split(",")[1]});x.onerror=j;x.readAsDataURL(f)});
const run=async(input,o={})=>{const imgs=o.images?await Promise.all((o.images instanceof Blob?[o.images]:[...o.images]).map(b64)):[];const t=typeof input==="string"?input:input.map(m=>m.content).join("\n\n");return api("claude",{method:"POST",signal:o.signal,body:JSON.stringify({prompt:t,images:imgs,web:!!o.webSearch})})};
const parse=t=>{for(const s of[t,t.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1],t.slice(Math.min(...["{","["].map(c=>t.indexOf(c)).filter(i=>i>=0).concat(t.length)),Math.max(t.lastIndexOf("}"),t.lastIndexOf("]"))+1)])try{if(s)return JSON.parse(s)}catch{}throw{code:"invalid_json",text:t}};
const sample=Object.assign(async(i,o)=>{const{text}=await run(i,o);return{text,truncated:false}},{json:async(i,o)=>parse((await run((typeof i==="string"?i:i.map(m=>m.content).join("\n\n"))+"\n\nDeine Antwort wird maschinell gelesen: gib ausschließlich gültiges JSON aus.",o)).text),limits:async()=>({maxPromptBytes:262144,images:{maxCount:4,maxInputBytes:2e7,mediaTypes:["image/png","image/jpeg","image/webp"]},webSearch:true})});

/* Dateien und Logos */
const downloads={save:async({filename,data})=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data])),a=document.createElement("a");a.href=u;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(u),6e4);return{status:"saved"}}};
const assets={upload:f=>api("assets",{method:"POST",body:f,headers:{"Content-Type":f.type}})};

/* Einsprechen über die Spracherkennung des Browsers (Chrome, Edge) */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const dictation=SR&&(()=>{let r=null,P=()=>{},F=()=>{},T=()=>{};return{onPartial:f=>P=f,onFinal:f=>F=f,onState:f=>T=f,start:()=>new Promise((ok,no)=>{r=new SR;r.lang="de-DE";r.interimResults=true;r.continuous=true;r.onstart=()=>{T({state:"listening"});ok()};r.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)F({text:e.results[i][0].transcript.trim()});else t+=e.results[i][0].transcript;if(t)P({text:t})};r.onerror=e=>no({code:e.error==="not-allowed"?"not_granted":e.error});r.onend=()=>T({state:"idle"});r.start()}),stop:async()=>r?.stop()}})();
window.claude={use:async n=>({db,sample,downloads,assets,dictation:dictation||null})[n]??null};

/* Zusatz in den Einstellungen: Verbindungen, Datenordner, Verlauf */
let st=null,hist=null,busy=false,off=false,pick=null;document.addEventListener("change",e=>{if(e.target.id==="lh")pick=e.target.value});const E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const load=async()=>{if(busy)return;busy=true;[st,hist]=await Promise.all([api("status"),api("history")]).catch(()=>[null,null]);busy=false;off=!st;if(S.view==="mehr"&&!$("dialog[open]"))render()};
window.LOCAL={
 claude:()=>!st?off?"nicht erreichbar":(load(),"wird geprüft …"):st.claude?`Claude Code ${E(st.claude)} gefunden, läuft über dein Abo`:`Claude Code fehlt. <a href="https://code.claude.com/docs/de/setup" target="_blank" rel="noopener">So installierst du es</a>`,
 panel:()=>`<section class="panel"><h2>Dieser PC</h2>${st?`<p class="small sub">Deine Inhalte liegen als Dateien hier:</p><p><code>${E(st.data)}</code></p>${st.broken?.length?`<p><b>Nicht lesbar und deshalb ausgeblendet:</b> ${st.broken.map(f=>`<code>${E(f)}</code>`).join(", ")}. Reparier die Datei in einem Texteditor oder hol unten einen älteren Stand zurück.</p>`:""}<h3>Mit Claude steuern</h3><p class="small sub">Claude Desktop und Claude Code können deine Posts lesen, planen und schreiben. Das Verbinden ist einmal nötig, danach Claude Desktop neu starten.</p><div class="row"><button class="pri" data-a="lconnect">Mit Claude verbinden</button><button data-a="lcopy">Konfiguration kopieren</button></div><p id="lmsg" class="small" role="status"></p><p class="small sub">Andere Programme mit MCP-Unterstützung erreichen ContentOS unter <code>${E(st.mcp)}</code>, solange es läuft.</p><h3>Ältere Stände</h3><p class="small sub">Einmal am Tag wird automatisch alles gesichert, die letzten 30 Tage bleiben.</p>${hist?.length?`<div class="row nowrap"><select id="lh" aria-label="Stand wählen">${hist.map(h=>`<option value="${E(h.file)}"${h.file===pick?" selected":""}>${E(h.label)}, ${h.posts} Posts</option>`).join("")}</select><button data-a="lrestore">Zurückholen</button></div>`:`<p class="small">Noch kein älterer Stand.</p>`}`:off?`<p>ContentOS antwortet gerade nicht. Läuft das Terminalfenster noch?</p><div><button data-a="lretry">Noch einmal versuchen</button></div>`:"<p>Lade …</p>"}</section>`,
 actions:{
  lretry:()=>{off=false;render()},
  lconnect:async()=>{const m=$("#lmsg");m.textContent="Verbinde …";try{const r=await api("connect",{method:"POST"});m.textContent=r.lines.join(" ")}catch{m.textContent="Das hat nicht geklappt. Nutze „Konfiguration kopieren“ und füge sie in Claude Desktop unter Einstellungen, Entwickler ein."}},
  lcopy:async()=>{try{await navigator.clipboard.writeText(JSON.stringify(st.config,null,2));toast("Konfiguration kopiert")}catch{$("#lmsg").textContent=JSON.stringify(st.config)}},
  lrestore:async(_,b)=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent="Wirklich? Der jetzige Stand wird vorher gesichert";return}try{await api("history/restore",{method:"POST",body:JSON.stringify({file:$("#lh").value})});toast("Stand zurückgeholt");load()}catch{toast("Dieser Stand konnte nicht gelesen werden.")}}}};
})();
