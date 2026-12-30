// Ablage für Aufnahmen, Stimme und fertige Videos. Mit dem lokalen Server liegen sie als Dateien im Datenordner (siehe src/medien.js),
// sonst im Speicher des Browsers. box ist dieser Speicher selbst: Er merkt sich weiter, wo ausgewählte Videos liegen („h-…“).
const box=(()=>{let d;const open=()=>d||=new Promise((r,j)=>{const q=indexedDB.open("contentos",1);q.onupgradeneeded=()=>q.result.createObjectStore("takes");q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});const run=(m,f)=>open().then(b=>new Promise((r,j)=>{const t=b.transaction("takes",m),q=f(t.objectStore("takes"));t.oncomplete=()=>r(q.result);t.onerror=t.onabort=()=>j(t.error)}));return{get:k=>run("readonly",s=>s.get(k)).catch(()=>null),set:(k,v)=>run("readwrite",s=>s.put(v,k)),del:k=>run("readwrite",s=>s.delete(k)).catch(()=>{}),keys:()=>run("readonly",s=>s.getAllKeys()).catch(()=>[])}})();

const Medien=(()=>{
  const on=()=>!!window.LOCAL,url=(id,file)=>`medien/${encodeURIComponent(id)}${file?"/"+file:""}`,type=b=>(b.type||"").split(";")[0]||"application/octet-stream";
  // Welcher Blob liegt schon als welche Datei? So wird beim Umsortieren nichts noch einmal übertragen
  const known=new WeakMap(),mark=(b,id,file)=>{known.set(b,{...known.get(b),[id]:file});return b};
  // busy: Übertragungen, die noch laufen. Solange fragt ContentOS vor dem Schließen nach
  let busy=0;const turns=new Map(),job=async f=>{busy++;try{return await f()}finally{busy--}};
  const turn=(id,f)=>{const p=(turns.get(id)||Promise.resolve()).then(f,f);turns.set(id,p.catch(()=>{}));return p};
  const send=(id,blob,q="",file)=>LOCAL.api(url(id,file)+q,{method:"POST",body:blob,headers:{"Content-Type":type(blob)}});
  const put=(id,q)=>LOCAL.api(url(id),{method:"PUT",body:JSON.stringify(q)}),list=id=>LOCAL.api(url(id));
  async function load(id,x){const r=await fetch("/api/"+url(id,x.file),{headers:{"X-ContentOS":"1"}});if(!r.ok)throw{code:"fehlt"};return mark(await r.blob(),id,x.file)}
  const file=async(id,b,again)=>!again&&known.get(b)?.[id]||(mark(b,id,(await send(id,b)).file),known.get(b)[id]);
  // Ablegen. Fehlt eine Datei, die schon da sein müsste, wird sie noch einmal übertragen
  async function store(id,make){try{return await put(id,await make(false))}catch(e){if(e?.code!=="fehlt")throw e;return put(id,await make(true))}}
  const takesOf=(id,T)=>async again=>{const takes={};for(const[k,t]of Object.entries(T||{}))takes[k]={file:await file(id,t.blob,again),len:t.len,...(t.screen?{schirm:{file:t.screen.f,len:t.screen.len}}:{})};return{takes}};
  const oneOf=(id,k,blob,name)=>async again=>({[k]:{file:await file(id,blob,again),name}});
  const voice=k=>k.startsWith("v-")?k.slice(2):"";
  return{
    on,busy:()=>busy>0,
    async get(k){const v=voice(k),id=v||k;return turn(id,async()=>{
      const L=await list(id);if(v)return L.stimme?{blob:await load(id,L.stimme)}:box.get(k);
      const T={};for(const[i,x]of Object.entries(L.takes||{}))try{T[i]={blob:await load(id,x),len:x.len,...(x.schirm?{screen:{f:x.schirm.file,len:x.schirm.len}}:{})}}catch{console.warn("Aufnahme fehlt:",id,x.file)}
      return L.takes?T:box.get(k)}).catch(e=>{console.warn(e);return box.get(k)})},
    set(k,x){const v=voice(k),id=v||k;return job(()=>turn(id,async()=>{await store(id,v?oneOf(id,"stimme",x.blob):takesOf(id,x));await box.del(k)}))},
    del(k){const v=voice(k),id=v||k;return job(()=>turn(id,async()=>{await put(id,v?{stimme:null}:{takes:{}});await box.del(k)}))},
    // Das fertige Video eines Posts, damit es beim Posten da ist, auch Wochen später
    setOut:(id,blob,name)=>job(()=>turn(id,()=>store(id,oneOf(id,"fertig",blob,name)))),
    getOut:async id=>{const L=await list(id);return L.fertig?{id,blob:await load(id,L.fertig),name:L.fertig.name||"Video.mp4"}:null},
    // Eigene Clips, die im Schnitt über der Stimme liegen. Sie werden in den Ordner des Posts kopiert, damit sie nach dem Neuladen da sind
    // f: unter diesem Namen ablegen, wenn die Datei hier fehlt oder kaputt ist. Die kaputte kommt in den Papierkorb
    async addClip(id,blob,name,len,f){if(!on()||f?.startsWith("c-")){const k=f||"c-"+uid();await box.set(k,{blob});return k}return job(()=>turn(id,async()=>{if(f)await put(id,{zusatz:{[f]:null}});f=(await send(id,blob,f?"?als="+f:"")).file;await put(id,{zusatz:{[f]:{len,name}}});return f}))},
    async getClip(id,f){if(f.startsWith("c-")){const x=await box.get(f);if(!x)throw{code:"fehlt"};return x.blob}return load(id,{file:f})},
    // Aufräumen: was kein Schnitt mehr benutzt, kommt in den Papierkorb
    async tidyClips(id,used){if(!on())return;const L=await list(id);for(const t of Object.values(L.takes||{}))if(t.schirm)used.add(t.schirm.file);
      // Ganz neue Dateien gehören vielleicht zu einem Import, der in einem anderen Fenster noch läuft. Der Name beginnt mit der Uhrzeit
      const weg=Object.keys(L.zusatz||{}).filter(f=>!used.has(f)&&Date.now()-parseInt(f.slice(0,8),36)>6e5);if(weg.length)await turn(id,()=>put(id,{zusatz:Object.fromEntries(weg.map(f=>[f,null]))}))},
    // Schreibt schon beim Aufnehmen mit. Bricht etwas ab, ist alles bis dahin auf der Festplatte
    live(id,teil,mime){
      let at=0,f="",broken=false,line=turn(id,()=>send(id,new Blob([],{type:mime}),"?teil="+teil)).then(r=>f=r.file);line=line.catch(()=>{broken=true});
      return{add:b=>{line=line.then(async()=>{if(!broken)at=(await send(id,b,"?at="+at,f)).size}).catch(()=>{broken=true})},done:blob=>job(async()=>{await line;if(!broken&&at===blob.size)mark(blob,id,f)})}},
    // Eine Aufnahme, die mittendrin abgebrochen ist: Fenster zu, Absturz, Strom weg
    async rescue(id){const L=await list(id).catch(()=>({})),o=L.offen;if(!o)return null;if(o.ruht<2500)return{warte:true};try{return{teil:o.teil,take:{blob:await load(id,o),len:o.len}}}catch{return null}},
    space:()=>LOCAL.api("medien"),empty:()=>LOCAL.api("medien",{method:"DELETE"}),
    // Früher lagen Aufnahmen im Browser. Einmal in den Ordner übernehmen, erst danach dort entfernen. Unbekannte Posts bleiben unangetastet
    async move(){
      let n=0;for(const k of await box.keys()){const v=typeof k==="string"&&!k.startsWith("h-")&&await box.get(k);if(!v)continue;
        const id=k==="out"?v.id:voice(k)||k;if(!S.posts[id])continue;
        try{await job(()=>turn(id,async()=>{const L=await list(id),now=await box.get(k);if(!now)return;
          if(k==="out"){if(!L.fertig&&now.blob)await store(id,oneOf(id,"fertig",now.blob,now.name))}
          else if(voice(k)){if(L.stimme||!now.blob)return;await store(id,oneOf(id,"stimme",now.blob))}
          else{if(L.takes||!Object.values(now).length||!Object.values(now).every(t=>t?.blob))return;await store(id,takesOf(id,now))}
          await box.del(k);n++}))}catch(e){console.warn("Noch nicht in den Ordner übernommen:",k,e)}}
      return n}
  };
})();
// Die übrige App benutzt nur idb und merkt nicht, wo etwas liegt
const idb=(()=>{const mine=k=>Medien.on()&&!k.startsWith("h-"),blobs=v=>v&&!(v instanceof Blob)&&!Array.isArray(v);return{get:k=>mine(k)?Medien.get(k):box.get(k),set:(k,v)=>mine(k)&&blobs(v)?Medien.set(k,v):box.set(k,v),del:k=>mine(k)?Medien.del(k).catch(e=>console.warn(e)):box.del(k)}})();
