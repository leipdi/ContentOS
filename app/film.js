// Video nur aus Grafiken, ohne Kamera: eine Folge von Szenen als reine Daten. Kein Bild, kein Browser.
// Oberfläche und MCP-Server benutzen dieselben Funktionen.
// Film: {format,feel,back,trans,scenes:[{id,tpl,v:{Felder},d,bg,back,trans,snd}]}
var Film=(()=>{
const FORMATS=["9:16","4:5","1:1","16:9"],BGS={main:"Projektfarbe",accent:"Akzentfarbe",hell:"Hell"};
const TRANS={schieben:"Schieben",wischen:"Wischen",kreis:"Kreis",zoom:"Zoom",blende:"Überblenden",hart:"Harter Schnitt"},FEELS=["federnd","knall","weich","hand"];
const MAX=40,FIELD=2000,TR=.5,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),r1=x=>Math.round(x*10)/10;
const words=s=>String(s||"").split(/\s+/).filter(Boolean);
// So lange braucht man, um einen Text im Bild in Ruhe zu lesen
const reading=(text,min=2)=>r1(clamp(words(text).length/2.6+.9,min,9));
/* Eine Szene prüfen. Fehlende Felder bleiben leer, Auswahlfelder bekommen ihren ersten Wert */
function scene(o,GFX,id){
 const t=GFX[o?.tpl];if(!t)throw Error(`Grafik "${o?.tpl}" gibt es nicht. Möglich: ${Object.keys(GFX).join(", ")}`);
 const v={};for(const[k,,ty,df]of t.fields){const x=String(o.v?.[k]??"").slice(0,FIELD);v[k]=ty.startsWith("select:")?(ty.slice(7).split(",").includes(x)?x:df):x}
 return{id:o.id||id(),tpl:o.tpl,v,d:r1(clamp(Number(o.d)||t.dur,1,15)),bg:BGS[o.bg]?o.bg:"main",...(o.back?{back:String(o.back)}:{}),...(TRANS[o.trans]?{trans:o.trans}:{}),...(typeof o.snd==="string"?{snd:o.snd}:{}),...(o.say?{say:String(o.say).slice(0,FIELD)}:{})}}
/* Wann läuft welche Szene? */
function plan(scenes){let t=0;return(scenes||[]).map(s=>{const r={s,at:t,len:s.d};t+=s.d;return r})}
const total=scenes=>(scenes||[]).reduce((a,s)=>a+s.d,0);
const at=(L,t)=>{for(let i=L.length-1;i>=0;i--)if(t>=L[i].at-1e-6)return i;return 0};
// Alle Szenen gemeinsam kürzer oder länger, zum Beispiel passend zu einer Sprachaufnahme
function fit(scenes,len){let k=len/Math.max(.1,total(scenes)),out=scenes;for(let i=0;i<4;i++){out=scenes.map(s=>({...s,d:clamp(s.d*k,1,15)}));const d=total(out);if(Math.abs(d-len)<.05)break;k*=len/d}return out.map(s=>({...s,d:Math.round(s.d*100)/100}))}
// Karussell als Video: jede Folie steht so lange, wie man zum Lesen braucht
const slides=texts=>plan(texts.map(t=>({d:reading(t,2.2)})));
// Was zu einer Szene gesprochen wird. say steht dort, wo die Grafik den Satz anders zeigt.
// Zusammenfassung und Schlusskarte laufen ohne Stimme
const SILENT=["liste","ende"],spoken=s=>(s.say?s.say:SILENT.includes(s.tpl)?"":String(s.v?.text||"")).replace(/\[[^\]]*\]/g," ").split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x)).join(" ");
/* Jede Szene beginnt, wenn ihr Satz gesprochen wird. times: [{a,b}] je Wort, in der Reihenfolge der Szenentexte */
function sync(scenes,times){
 const n=scenes.map(s=>words(spoken(s)).length);if(!times.length||times.length!==n.reduce((a,b)=>a+b,0))return null;
 // Gruppen: eine gesprochene Szene und die stummen danach. Stumme am Anfang gehören zur ersten Gruppe
 const G=[];let k=0;scenes.forEach((s,i)=>{if(n[i]&&(!G.length||G.at(-1).hit)){G.push({at:G.length?Math.max(0,times[k].a-.12):0,ids:[],hit:true})}else if(!G.length)G.push({at:0,ids:[],hit:false});else if(n[i])G.at(-1).hit=true;G.at(-1).ids.push(i);k+=n[i]});
 const end=times.at(-1).b+.35,out=scenes.map(s=>({...s}));let t=0;
 G.forEach((g,j)=>{const last=j===G.length-1,to=last?end:G[j+1].at,L=last?g.ids.filter((i,x)=>n[i]||x<g.ids.findIndex(i=>n[i])):g.ids,room=Math.max(0,to-t),part=(I,r)=>{const sum=I.reduce((a,i)=>a+scenes[i].d,0);return i=>r*scenes[i].d/sum},p0=part(L,room),wide=L.filter(i=>p0(i)>=1),p1=part(wide,Math.max(0,room-L.length+wide.length));for(const i of L){const d=Math.round(clamp(wide.includes(i)?p1(i):1,1,15)*100)/100;out[i].d=d;t+=d}});
 return out}
/* Das wichtigste Wort: Zahl oder längstes Hauptwort, nie das erste */
function mark(text){const W=words(text).map(w=>w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,""));return W.find(w=>/^\d/.test(w))||W.slice(1).filter(w=>/^\p{Lu}/u.test(w)&&w.length>4).sort((a,b)=>b.length-a.length)[0]||""}
// Lange Sätze an einem Komma teilen, damit jede Szene einen Gedanken zeigt
function sentences(text){return String(text||"").replace(/\[[^\]]*\]/g," ").split(/(?<=[.!?…])\s+|\n+/).map(s=>s.trim()).filter(s=>/[\p{L}\p{N}]/u.test(s)).flatMap(s=>{const n=words(s).length;if(n<=17)return[s];
 const P=s.split(/(?<=[,;:–])\s+/);let best=0,d=1e9,c=0;P.slice(0,-1).forEach((p,i)=>{c+=words(p).length;const x=Math.abs(c-n/2);if(x<d&&c>3&&n-c>3){d=x;best=i+1}});if(!best)return[s];const a=P.slice(0,best).join(" ").replace(/[,;:–]$/,""),b=P.slice(best).join(" ");return[a,b[0].toUpperCase()+b.slice(1)]})}
const NUM=/(?:^|\s)(\d+(?:\.\d{3})*(?:,\d+)?)\s*(%|€|[\p{Lu}][\p{L}-]+|Prozent|Mal|mal)/u;
const ORD=/^(erstens|zweitens|drittens|viertens|fünftens|punkt \d+|schritt \d+)\b[:,.]?\s*/i;
// Manche Sätze verraten, welche Grafik sie brauchen. Nur eindeutige Muster, sonst lieber schlichter Text
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s,trim=s=>s.trim().replace(/[.!,;:]+$/,"").trim();
function shape(s){let m;
 if(m=s.match(/(\d{1,2}) von (\d{1,2})(?![\d.,])\s+(.+)/u)){const a=+m[1],b=+m[2];if(a<=b&&b>=2&&b<=20)return{tpl:"anteil",v:{num:m[1],of:m[2],text:cap(trim(m[3]))}}}
 if(m=s.match(/\bvon (\d+(?:\.\d{3})*(?:,\d+)?)\s*(%|€|[\p{Lu}][\p{L}-]+)? auf (\d+(?:\.\d{3})*(?:,\d+)?)\s*(%|€|[\p{Lu}][\p{L}-]+)?/u)){const unit=m[4]||m[2]||"";return{tpl:"balken",v:{text:/^[%€]?$/.test(unit)||/^(Prozent|Euro)$/.test(unit)?"Vorher und nachher":unit,items:`Vorher ${m[1]}\nNachher ${m[3]}`,unit:unit==="Prozent"?"%":unit==="Euro"?"€":/^[%€]$/.test(unit)?unit:""}}}
 if((m=s.match(/^([^:]{3,60}):\s+(.+)$/))&&/,/.test(m[2])){const L=trim(m[2]).split(/\s*,\s*|\s+und\s+/).map(trim).filter(Boolean);if(L.length>=3&&L.length<=6&&L.every(x=>words(x).length<=4))return{tpl:"liste",v:{text:trim(m[1]),items:L.map(cap).join("\n")}}}
 if((m=s.match(/^Nicht (.+?), sondern (.+)$/u))&&words(m[1]).length<=8&&words(m[2]).length<=10&&words(m[1]).length>1)return{tpl:"mythos",v:{text:cap(trim(m[1])),sub:cap(trim(m[2]))}};
 if((m=s.match(/^[„"“]([^„"“”]{8,140})[“”"][.!]?$/u)))return{tpl:"zitat",v:{text:m[1].trim(),sub:""}};
 return null}
// „Kosten: 0 Euro.“ neben einer großen 0 Euro sagt alles doppelt, dann reicht „Kosten“
const beside=(s,hit)=>{const r=s.replace(hit," ").replace(/[\s.,:;!–]+$/,"").trim();return words(r).length<=2?r:s};
/* Aus dem Skript einen ersten Entwurf bauen, ohne KI */
function auto(p,GFX,id,end={}){
 const out=[],put=(tpl,v,d,bg,say)=>{if(out.length<MAX-1)out.push(scene({tpl,v,d,bg,say},GFX,id))},norm=s=>String(s||"").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
 // Hat der Hook mehrere Sätze, bekommt der erste das Bild für sich. Die anderen folgen als eigene Szenen
 const hook=p.hook||p.title||"",H=hook.split(/(?<=[.!?…])\s+/).filter(s=>/[\p{L}\p{N}]/u.test(s)),first=H[0]||"",more=H.slice(1).join(" ");if(first)put("hook",{text:first,mark:mark(first)},reading(first,2.5));
 const B=(p.beats||[]).filter(b=>String(b.x||"").trim()).map(b=>({...b}));
 // Meist steht der Hook auch am Anfang des Skripts, dann nicht zweimal zeigen
 if(B[0]&&norm(B[0].x).startsWith(norm(hook))){let k=0;const n=norm(hook).length;while(k<B[0].x.length&&norm(B[0].x.slice(0,k)).length<n)k++;const r=B[0].x.slice(k);if(!/^[\p{L}\p{N}]/u.test(r))B[0].x=r.replace(/^[^\p{L}\p{N}„“"(\[]+/u,"")}
 if(more)B.unshift({k:"",x:more});
 let n=0,quiet=0;const points=[];
 B.forEach(b=>{
  const S=sentences(b.x);
  const num=ORD.test(b.k||"")||ORD.test(S[0]||"")?++n:0;
  S.forEach((s,i)=>{
   if(num&&!i){const t=s.replace(ORD,"").replace(/[.!]$/,"");const T=t[0]?.toUpperCase()+t.slice(1);points.push(T);put("punkt",{num:String(num),text:T},reading(s,2.4),"accent");return}
   const g=shape(s);if(g&&GFX[g.tpl])return put(g.tpl,g.v,reading(s,GFX[g.tpl].dur),"",s);
   const w=words(s).length,m=s.match(NUM),year=m&&/^(19|20)\d\d$/.test(m[1]);
   if(m&&!year&&w<=12)return put("zahl",{num:m[1],unit:/^prozent$/i.test(m[2])?"%":m[2],text:beside(s,m[0])},reading(s,3));
   if(/\?["“”]?$/.test(s))return put("hook",{text:s,mark:""},reading(s,2.4),"accent");
   if(w<=6)return put("plakat",{text:s.replace(/\.$/,""),mark:mark(s)},reading(s,2.2));
   if(w>13)return put("textstelle",{text:s,mark:mark(s)},reading(s,3.5));
   put("hook",{text:s,mark:mark(s)},reading(s),["main","hell","main"][quiet++%3]);
  });
 });
 // Ab drei Punkten hilft eine Zusammenfassung zum Speichern
 const short=points.filter(t=>words(t).length<=8);if(points.length>=3&&short.length===points.length)put("liste",{text:"Kurz gesagt",items:short.slice(0,6).join("\n")},r1(2.4+short.length*.7));
 if(end.text||end.sub)out.push(scene({tpl:"ende",v:{text:end.text||"",sub:end.sub||""},d:3},GFX,id));
 return out}
/* Anweisungen von Claude (Knopf oder MCP). Fehlerhafte Szenen werden übersprungen und gemeldet */
function direct(film,d,{GFX,id}){
 const f={format:"9:16",feel:"federnd",back:"",trans:"schieben",scenes:[],...(film||{})},log=[];
 if(d.format)FORMATS.includes(d.format)?f.format=d.format:log.push(`Format "${d.format}" gibt es nicht. Möglich: ${FORMATS.join(", ")}`);
 if(d.feel)FEELS.includes(d.feel)?f.feel=d.feel:log.push(`Bewegung "${d.feel}" gibt es nicht. Möglich: ${FEELS.join(", ")}`);
 if(d.trans)TRANS[d.trans]?f.trans=d.trans:log.push(`Übergang "${d.trans}" gibt es nicht. Möglich: ${Object.keys(TRANS).join(", ")}`);
 if(Array.isArray(d.scenes)){const S=[];for(const x of d.scenes.slice(0,MAX))try{if(GFX[x.tpl]&&needsPic(GFX[x.tpl])&&!x.v?.src){log.push("Bild übersprungen: das Bild muss die Person selbst auswählen");continue}const s=scene(x,GFX,id),t=GFX[s.tpl];if(s.tpl!=="countdown")s.d=r1(Math.max(readMin(t,s.v),Number(x.d)?s.d:Math.min(s.d,readMin(t,s.v)+1.5)));S.push(s)}catch(e){log.push(e.message)}if(d.scenes.length>MAX)log.push(`Nur die ersten ${MAX} Szenen übernommen`);if(S.length)f.scenes=S;else log.push("Keine gültige Szene, der Film bleibt, wie er war")}
 return{film:f,log}}
return{FORMATS,BGS,TRANS,FEELS,TR,MAX,scene,plan,total,at,fit,slides,spoken,sync,shape,mark,sentences,reading,auto,direct};
})();
