// Der Schnitt als reine Daten: Wörter mit Zeiten, Abschnitte an oder aus, Grafiken. Kein Bild, kein Ton, kein Browser.
// Oberfläche und MCP-Server benutzen dieselben Funktionen, damit Claude genau das tut, was auch die Knöpfe tun.
// Abschnitt: {s,a,b,on} (Quelle, von, bis in Sekunden). Wort: {w,s,a,b,k?} (k: betont). Grafik: {id,tpl,s,t,d,mode,v:{Felder}}
var Edit=(()=>{
const r3=x=>+Number(x).toFixed(3),norm=w=>w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
/* Einen Zeitraum an- oder ausschalten */
function setRange(segs,s,a,b,on){
 const out=[];
 for(const g of segs){
  if(g.s!==s||g.b<=a+.004||g.a>=b-.004){out.push({...g});continue}
  const x=Math.max(g.a,a),y=Math.min(g.b,b);
  if(x-g.a>.004)out.push({...g,b:r3(x)});
  out.push({s,a:r3(x),b:r3(y),on,n:1});
  if(g.b-y>.004)out.push({...g,a:r3(y)});
 }
 // Gleiches zusammenlegen: Entferntes immer, Behaltenes nur an der eben geänderten Stelle. Eigene Teilungen bleiben
 return out.reduce((m,g)=>{const l=m.at(-1);if(l&&l.s===g.s&&l.on===g.on&&Math.abs(l.b-g.a)<.004&&(!g.on||l.n||g.n)){l.b=g.b;l.n=l.n||g.n}else m.push(g);return m},[]).map(({n,...g})=>g);
}
const applyCuts=(segs,cuts)=>(cuts||[]).reduce((s,c)=>setRange(s,c.s,c.a,c.b,c.on),segs);
const kept=(segs,w)=>{const m=(w.a+w.b)/2;return segs.some(g=>g.on&&g.s===w.s&&m>=g.a&&m<=g.b)};
/* Wörter i bis j: beim Entfernen fällt die Lücke bis zum nächsten Wort mit weg, beim Zurückholen nur die Wörter selbst */
function wordRanges(words,i,j,on){
 const R=[];
 for(let k=i;k<=j;k++){const w=words[k];if(!w)continue;const p=words[k-1],n=words[k+1],ps=p?.s===w.s?p:null,ns=n?.s===w.s?n:null;
  // Liegt davor eine Pause, geht der Schnitt bis in die Pause hinein. Sonst bleibt der Vorlauf stehen und blitzt als einzelnes Bild auf
  const gap=ps?w.a-ps.b:1,a=Math.max(ps?ps.b:0,!on&&gap>.2?Math.max(w.a-.35,ps?ps.b+.14:0):w.a-.06),b=ns?(on?Math.min(ns.a,w.b+.1):Math.max(w.b,ns.a-.05)):w.b+(on?.12:.2),l=R.at(-1);
  if(l&&l.s===w.s&&a-l.b<.3)l.b=Math.max(l.b,b);else R.push({s:w.s,a:r3(a),b:r3(b),on:!!on})}
 return R;
}
function setWords(ed,i,j,on){const R=wordRanges(ed.words,i,j,on);ed.cuts=[...(ed.cuts||[]),...R].slice(-600);ed.segs=applyCuts(ed.segs,R);return ed}
/* Lesbare Zeilen: nach Satzende, langer Pause oder 16 Wörtern */
function lines(words){const L=[];words.forEach((w,i)=>{const l=L.at(-1),p=words[i-1];if(!l||p.s!==w.s||/[.!?]["“”]?$/.test(p.w)||w.a-p.b>.8||i-l.i>=16)L.push({i,j:i,s:w.s,a:w.a,b:w.b});else{l.j=i;l.b=w.b}});return L}
/* Vorschläge ohne KI */
const FILL=/^(ä+h*m*|ö+h*m*|ähm+|öhm+|eh+m*|e+hm+|h+m+|mh+m*|uh+m*|um)$/i;
const fillers=words=>words.flatMap((w,i)=>FILL.test(norm(w.w))?[[i,i]]:[]);
// Neuer Anlauf: dieselben Wörter kommen gleich noch einmal ("ich habe, äh, ich habe"). Der erste Versuch fällt weg
function repeats(words){const X=words.map((w,i)=>[norm(w.w),i]).filter(x=>x[0]&&!FILL.test(x[0])),out=[];
 for(let i=0;i<X.length;i++){let hit=0;for(let j=i+2;j<Math.min(X.length,i+20)&&!hit;j++){let l=0;while(j+l<X.length&&i+l<j&&X[i+l][0]===X[j+l][0])l++;const len=X.slice(i,i+l).reduce((a,x)=>a+x[0].length,0);if(l>=2&&i+l===j||l>=3&&len>=10||l>=2&&len>=12&&j-i<=6)hit=j}if(hit){out.push([X[i][1],X[hit][1]-1]);i=hit-1}}return out}
// Betonen: Zahlen und das längste Hauptwort je Satz (im Deutschen großgeschrieben)
function strong(words){const S=new Set;for(const l of lines(words)){let best=-1,len=6;for(let i=l.i;i<=l.j;i++){const w=words[i].w,n=norm(w);if(/^\d/.test(n)){S.add(i);continue}if(i>l.i&&/^["„(]?\p{Lu}/u.test(w)&&n.length>len){len=n.length;best=i}}if(best>=0)S.add(best)}return[...S].sort((a,b)=>a-b)}
// Grundform statt Beugung: "in 30 Tagen" wird zu "30 Tage"
const nom=w=>/^prozent$/i.test(w)?"%":/^(Tag|Monat|Jahr|Schritt|Punkt|Post|Kommentar|Euro)en$/.test(w)?w.slice(0,-1):w;
const ORD={erstens:1,zweitens:2,drittens:3,viertens:4,fünftens:5};
// Einfache Grafiken aus dem Gesprochenen: Aufzählungen und Zahlen mit Einheit
function auto(ed){const W=ed.words,L=lines(W),out=[];let last=-9;const T=i=>W[i].a+W[i].s*1e4;
 // Dicht aufeinander: die vorige Grafik geht etwas früher, damit bei Aufzählungen keine Nummer fehlt
 const put=(i,tpl,v)=>{const p=out.at(-1);if(p&&T(i)-last<3.2)p.d=+(T(i)-last-.1).toFixed(2);out.push({tpl,at:i,v});last=T(i)};
 W.forEach((w,i)=>{if(!kept(ed.segs,w))return;const n=norm(w.w),o=ORD[n]||(/^[1-9]\.$/.test(w.w)&&/^\p{Lu}/u.test(W[i+1]?.w||"")&&(i===0||/[.!?:]$/.test(W[i-1].w))?+n:0);
  if(o){if(T(i)-last<1.6)return;const e=L.find(l=>l.i<=i+1&&l.j>=i+1)?.j??i,t=W.slice(i+1,Math.min(i+8,e+1)).map(x=>x.w).join(" ").replace(/^[\s,:]+/,"").replace(/[.,:;!?]+$/,"");if(t)put(i,"punkt",{num:String(o),text:t[0].toUpperCase()+t.slice(1)});return}
  if(T(i)-last<3.2)return;const m=w.w.replace(/[.,!?:;]+$/,"").match(/^(\d+(?:\.\d{3})*(?:,\d+)?)(%|€)?$/),nx=W[i+1];if(m&&(m[2]||nx&&/^\p{Lu}|^prozent|^mal\b/u.test(nx.w))&&!/^(19|20)\d\d$/.test(m[1]))put(i,"zahl",{num:m[1],unit:m[2]||nom(nx.w.replace(/[.,!?:;]+$/,"")),text:""})});
 return out}
/* Grafik prüfen und an ein Wort oder eine Zeit hängen */
const FIELD=2000;
function graphic(o,words,GFX,id){const t=GFX[o.tpl];if(!t)throw Error(`Grafik "${o.tpl}" gibt es nicht. Möglich: ${Object.keys(GFX).join(", ")}`);
 const w=o.at!=null?words[o.at]:null;if(o.at!=null&&!w)throw Error(`Wort ${o.at} gibt es nicht, es sind ${words.length}`);
 const v={};for(const[k,,ty,df]of t.fields)v[k]=String(o.v?.[k]??(ty.startsWith("select")?df:"")).slice(0,FIELD);
 return{id:o.id||id(),tpl:o.tpl,s:w?w.s:o.s||0,t:r3(Math.max(0,w?w.a-.1:o.t||0)),d:Math.min(15,Math.max(1,o.tpl==="countdown"?0:readMin(t,v),Number(o.d)||(o.tpl==="countdown"?Number(v.num)||3:t.dur))),mode:["voll","ueber"].includes(o.mode)?o.mode:t.mode,v}}
/* Anweisungen von Claude (Knopf oder MCP) auf einen Schnitt anwenden. Fehlerhafte Teile werden übersprungen und gemeldet */
function direct(ed,d,{GFX,STYLES,id}){
 const e={...ed,words:ed.words.map(w=>({...w})),segs:ed.segs.map(g=>({...g})),ov:[...(ed.ov||[])],br:(ed.br||[]).map(b=>({...b})),snd:(ed.snd||[]).map(o=>({...o})),pool:[...(ed.pool||[])],idea:[...(ed.idea||[])],kf:[...(ed.kf||[])],cuts:[...(ed.cuts||[])],E:{...ed.E}},log=[],n=e.words.length;
 const span=(x,f)=>{const[i,j=i]=Array.isArray(x)?x:[x];if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<i||j>=n){log.push(`Wörter ${JSON.stringify(x)} übersprungen: es gibt 0 bis ${n-1}`);return}f(i,j)};
 if(d.style){const s=STYLES[d.style];if(s){const{pause,sens,...rest}=s.E;Object.assign(e.E,{beat:0},rest);e.E.style=d.style}else log.push(`Stil "${d.style}" gibt es nicht. Möglich: ${Object.keys(STYLES).join(", ")}`)}
 for(const x of d.remove||[])span(x,(i,j)=>setWords(e,i,j,false));
 for(const x of d.restore||[])span(x,(i,j)=>setWords(e,i,j,true));
 placeMedia(e,d.media,log,id);
 for(const x of d.move||[])span([x.from,x.to],(i,j)=>{const k=x.before;if(e.words[i].s!==e.words[j].s||k!==-1&&!e.words[k]||k>=i&&k<=j)log.push(`Verschieben ${i} bis ${j} übersprungen: Ziel ${k} passt nicht`);else move(e,i,j,k)});
 if(d.strong){e.words.forEach(w=>delete w.k);for(const x of d.strong)span(x,(i,j)=>{for(let k=i;k<=j;k++)e.words[k].k=1})}
 for(const x of d.fix||[])if(Number.isInteger(x.i)&&e.words[x.i]&&String(x.w||"").trim())e.words[x.i].w=String(x.w).trim().slice(0,60);
 if(d.clearGraphics)e.ov=[];
 const fresh=new Set; // in diesem Durchgang gesetzt, nur die dürfen für ihre Nachbarn kürzer werden
 for(const g of d.graphics||[])try{const o=graphic(g,e.words,GFX,id);if(needsPic(GFX[o.tpl])&&!o.v.src){log.push("Bild übersprungen: das Bild muss die Person selbst auswählen");continue}
  const w=g.at!=null?e.words[g.at]:null;if(w&&!kept(e.segs,w)){log.push(`Grafik bei Wort ${g.at} übersprungen: die Stelle ist rausgeschnitten`);continue}
  const near=()=>e.ov.find(x=>x.s===o.s&&x.t<o.t+o.d&&o.t<x.t+x.d);let hit;
  while((hit=near())&&fresh.has(hit)&&Math.abs(hit.t-o.t)>=1.6){const a=hit.t<o.t?hit:o,b=a===o?hit:o;a.d=r3(b.t-a.t-.1)}
  if(hit){log.push(`Grafik ${o.tpl} bei ${o.t} s übersprungen: dort liegt schon ${hit.tpl}`);continue}e.ov.push(o);fresh.add(o)}catch(x){log.push(x.message)}
 e.ov.sort((a,b)=>a.s-b.s||a.t-b.t);
 moveCovers(e,d.clips,log);
 if(d.clearSounds)e.snd=[];addSounds(e,d.sounds,log,SOUNDS,id);if(d.ideas)e.idea=[];addIdeas(e,d.ideas,log,id);if(d.clearKeys)e.kf=[];addKeys(e,d.keys,log);for(const k of["snd","idea","kf","pool"])if(!e[k].length)delete e[k];
 for(const k of Object.keys(COLOR))if(Number.isFinite(d.color?.[k]))e.E[k]=Math.min(CMAX,Math.max(-CMAX,d.color[k]/100));
 if(d.turn)TURNS[d.turn]?e.E.turn=d.turn:log.push(`Übergang "${d.turn}" gibt es nicht. Möglich: ${Object.keys(TURNS).join(", ")}`);
 if(d.denoise){const k={aus:0,leicht:1,stark:2}[d.denoise];k==null?log.push(`Rauschen "${d.denoise}" gibt es nicht. Möglich: aus, leicht, stark`):e.E.clean=k}
 if(Number(d.speed))e.E.speed=Math.min(1.5,Math.max(.8,Number(d.speed)));
 if(typeof d.hook==="string"){e.E.hookText=d.hook.slice(0,200);e.E.hook=!!d.hook.trim()}
 if(!e.segs.some(g=>g.on)){log.push("Es wäre nichts übrig geblieben, die Kürzungen wurden nicht übernommen");e.segs=ed.segs;e.cuts=ed.cuts}
 return{edit:e,log}}
// Kurzanleitung für Claude, aus der Liste der Vorlagen erzeugt
const help=GFX=>Object.entries(GFX).filter(([,t])=>!needsPic(t)).map(([k,t])=>`${k}: ${t.use}. Felder: ${t.fields.map(([f,l])=>`${f} (${l})`).join(", ")}`).join("\n");
/* Transkript mit Wortnummern, wie Claude es liest. Rausgeschnittenes steht in ~Tilden~ */
function transcript(ed){return playLines(ed).map(l=>{let o="",off=false;for(let i=l.i;i<=l.j;i++){const w=ed.words[i],k=kept(ed.segs,w);if(!k&&!off){o+=" ~";off=true}else if(k&&off){o+="~ ";off=false}else o+=" ";o+=`${w.w}[${i}]`}return`${l.a.toFixed(1)}s${l.s?` (Clip ${l.s+1})`:""}:${o}${off?"~":""}`}).join("\n")}
/* ---------- Reihenfolge ----------
   ord: Anfänge von Blöcken in der Reihenfolge, in der sie laufen, [{s,t}]. Ein Block reicht bis zum nächsten Anfang im selben Clip.
   Wörter, Stellen und Grafiken behalten ihre Zeiten im Original, deshalb passt nach dem Verschieben alles weiter zusammen. Fehlt ord, gilt die Reihenfolge der Aufnahme */
function blocks(segs,ord){const S=[...new Set(segs.map(g=>g.s))].sort((a,b)=>a-b),L=(ord||[]).filter(o=>S.includes(o.s)).map(o=>({s:o.s,a:o.t}));for(const s of S)if(!L.some(o=>o.s===s&&o.a===0))L.push({s,a:0});
 return L.map(o=>({...o,b:L.reduce((m,x)=>x.s===o.s&&x.a>o.a?Math.min(m,x.a):m,Infinity)}))}
const blockAt=(B,s,t)=>B.findIndex(b=>b.s===s&&t>=b.a&&t<b.b);
// Abschnitte in der Reihenfolge, in der sie laufen, an den Blockgrenzen geteilt. i: Nummer in segs
const pieces=(segs,ord)=>!ord?.length?segs:blocks(segs,ord).flatMap(k=>segs.flatMap((g,i)=>{const a=Math.max(g.a,k.a),b=Math.min(g.b,k.b);return g.s===k.s&&b-a>.004?[{...g,a,b,i}]:[]}));
// Zeilen in der Reihenfolge des Videos
function playLines(ed){if(!ed.ord?.length)return lines(ed.words);const B=blocks(ed.segs,ed.ord),L=B.map(()=>[]);ed.words.forEach((w,i)=>L[blockAt(B,w.s,(w.a+w.b)/2)]?.push(i));
 return L.flatMap(I=>{const out=[];for(const i of I){const r=out.at(-1);if(r&&r[1]===i-1)r[1]=i;else out.push([i,i])}return out.flatMap(([a,z])=>lines(ed.words.slice(a,z+1)).map(l=>({...l,i:l.i+a,j:l.j+a})))})}
// Zeitraum r {s,a,b} vor die Stelle to {s,t} setzen, ohne to ans Ende
function arrange(ed,r,to){let B=blocks(ed.segs,ed.ord);
 // Gespeicherte Zeiten sind gerundet: knapp neben einer Naht ist dieselbe Naht, sonst blieben Splitter von wenigen Millisekunden
 const snap=(s,t)=>B.find(k=>k.s===s&&Math.abs(k.a-t)<.05)?.a??t;r={...r,a:snap(r.s,r.a),b:snap(r.s,r.b)};if(to)to={...to,t:snap(to.s,to.t)};
const split=(s,t)=>{if(!isFinite(t)||B.some(k=>k.s===s&&k.a===t))return;const i=blockAt(B,s,t);if(i>=0)B.splice(i,1,{...B[i],b:t},{...B[i],a:t})};
 split(r.s,r.a);split(r.s,r.b);if(to)split(to.s,to.t);const mine=k=>k.s===r.s&&k.a>=r.a&&k.a<r.b,M=B.filter(mine),R=B.filter(k=>!mine(k));if(!M.length||to&&mine({s:to.s,a:to.t}))return false;
 const at=to?R.findIndex(k=>k.s===to.s&&k.a===to.t):R.length;R.splice(at,0,...M);
 const out=R.reduce((L,k)=>{const l=L.at(-1);if(l&&l.s===k.s&&l.b===k.a)l.b=k.b;else L.push({...k});return L},[]),old=JSON.stringify(ed.ord||null),natural=out.every((k,i)=>!i||out[i-1].s<k.s||out[i-1].s===k.s&&out[i-1].a<k.a);
 if(natural)delete ed.ord;else ed.ord=out.map(k=>({s:k.s,t:k.a}));return JSON.stringify(ed.ord||null)!==old}
// Stück i aus pieces vor Stück j setzen, j = Anzahl heißt ans Ende
function reorder(ed,i,j){const L=pieces(ed.segs,ed.ord),g=L[i],n=L[j];if(!g?.on||i===j||i+1===j)return false;const last=!ed.segs.some(x=>x.s===g.s&&x.a>=g.b-.001);return arrange(ed,{s:g.s,a:g.a,b:last?Infinity:g.b},n?{s:n.s,t:n.a}:null)}
// Grenze vor einem Wort: mitten in der Lücke zum Wort davor
const edge=(W,i)=>{const w=W[i],p=W[i-1];return !p||p.s!==w.s?0:r3((p.b+w.a)/2)};
const rangeOf=(W,i,j)=>({s:W[i].s,a:edge(W,i),b:W[j+1]?.s===W[i].s?edge(W,j+1):Infinity});
const move=(ed,i,j,k)=>{const W=ed.words;return W[i]&&W[j]&&W[i].s===W[j].s?arrange(ed,rangeOf(W,i,j),W[k]?{s:W[k].s,t:edge(W,k)}:null):false};
// Um eine Zeile nach vorn (-1), nach hinten (1) oder ganz an den Anfang (0)
function shift(ed,i,j,d){const L=playLines(ed).filter(l=>ed.words.slice(l.i,l.j+1).some(w=>kept(ed.segs,w))),hit=L.flatMap((l,x)=>l.i<=j&&l.j>=i?[x]:[]);if(!hit.length)return false;const x=hit[0],y=hit.at(-1);
 if(d>0)return y<L.length-1&&move(ed,i,j,L[y+2]?.i??-1);if(d<0&&!x)return false;return move(ed,i,j,L[d?x-1:0].i)}
const sources=ed=>[...new Set(blocks(ed.segs,ed.ord).map(k=>k.s))].filter(s=>!idle(ed,s));
function shiftSource(ed,s,d){const B=blocks(ed.segs,ed.ord),S=sources(ed),x=S.indexOf(s),n=d<0?S[x-1]:S[x+2];if(x<0||!S[x+d]&&S[x+d]!==0)return false;const k=B.find(k=>k.s===n);return arrange(ed,{s,a:0,b:Infinity},k?{s:k.s,t:k.a}:null)}
/* ---------- Ablage ----------
   Importierte Videos sind Quellen wie die Aufnahme selbst (files, durs). In pool stehen die Nummern derer, die noch nicht im Video sind.
   more: Dateien, die nach der ersten Auswahl dazukamen, {f: Datei,z: Größe,name,p?: Post, bei dem sie liegt}. In files stehen sie immer hinten */
const idle=(ed,s)=>!!ed.pool?.includes(s)&&!ed.segs.some(g=>g.s===s&&g.on);
const setSource=(ed,s,L)=>{ed.segs=[...ed.segs.filter(g=>g.s!==s),...L].sort((a,b)=>a.s-b.s||a.a-b.a)};
// Ganz ins Video holen, wie in anderen Schnittprogrammen ohne automatische Kürzung. Liegt es schon dort, wandert es. to: {s,t} der Stelle, vor der es läuft, sonst ans Ende
function insert(ed,s,dur,to,from=0,till=dur){if(idle(ed,s)){const C=[{s,a:0,b:dur,on:true}];if(from>0)C.push({s,a:0,b:r3(from),on:false});if(till<dur)C.push({s,a:r3(till),b:dur,on:false});ed.pool=ed.pool.filter(x=>x!==s);ed.cuts=[...(ed.cuts||[]).filter(c=>c.s!==s),...C];setSource(ed,s,applyCuts([{s,a:0,b:dur,on:true}],C))}arrange(ed,{s,a:0,b:Infinity},to||null)}
// Zurück in die Ablage. Eins muss im Video bleiben
function takeOut(ed,s,dur){if(!ed.segs.some(g=>g.on&&g.s!==s))return false;ed.pool=[...new Set([...(ed.pool||[]),s])];ed.cuts=(ed.cuts||[]).filter(c=>c.s!==s);setSource(ed,s,[{s,a:0,b:dur,on:false}]);const o=(ed.ord||[]).filter(o=>o.s!==s);if(o.some((k,i)=>i&&(o[i-1].s>k.s||o[i-1].s===k.s&&o[i-1].t>=k.t)))ed.ord=o;else delete ed.ord;return true}
// Ein älterer Stand kennt später importierte Videos noch nicht: Sie liegen dann in der Ablage
function fill(ed,durs){durs.forEach((b,s)=>{if(ed.segs.some(g=>g.s===s))return;ed.segs.push({s,a:0,b,on:false});ed.pool=[...(ed.pool||[]),s]});ed.segs.sort((a,b)=>a.s-b.s||a.a-b.a)}
// Dasselbe für Claude. nr zählt ab 1, wie „Clip 2“ im Transkript
function placeMedia(e,list,log,id){for(const x of list||[]){const s=x.nr-1,dur=e.durs?.[s],m=e.more?.[s-(e.files?.length||0)+(e.more?.length||0)],w=e.words[x.before];if(!dur){log.push(`Video ${x.nr} gibt es nicht`);continue}
  if(x.to==="ablage"){if(!takeOut(e,s,dur))log.push(`Video ${x.nr} bleibt drin: Es ist das einzige`)}
  else if(x.to==="video"){const a=Math.max(0,Number(x.start)||0),b=Math.min(dur,Number(x.end)||dur);if(x.before!=null&&x.before!==-1&&(!w||w.s===s)||w&&idle(e,w.s)||b-a<.3){log.push(`Video ${x.nr} nicht eingesetzt: Ziel oder Ausschnitt passt nicht`);continue}if(!idle(e,s)&&(x.start!=null||x.end!=null))log.push(`Video ${x.nr} liegt schon im Video, nur die Stelle hat sich geändert. Für einen anderen Ausschnitt erst in die Ablage legen oder Wörter entfernen`);insert(e,s,dur,w?{s:w.s,t:edge(e.words,x.before)}:null,a,b)}
  else if(!m)log.push(`Video ${x.nr} kann nicht über der Stimme liegen, nur nachträglich importierte`);
  else{const b={id:id(),name:m.name,kind:"video",f:m.f,...(m.p?{p:m.p}:{}),len:dur,a:0,s:0,t:0,d:4,how:"voll",vol:0},n=log.length;e.br.push(b);if(x.at==null)log.push(`Video ${x.nr} braucht mit "darueber" ein Wort in at`);else moveCovers(e,[{id:b.id,at:x.at,...(x.till!=null?{to:x.till}:{}),start:x.start}],log);if(log.length>n)e.br=e.br.filter(o=>o!==b);else e.br.sort((a,b)=>a.s-b.s||a.t-b.t)}}}
/* Eigene Clips und Bilder über der Stimme. Sie hängen wie Grafiken an einer Stelle im Original, der Ton darunter läuft weiter.
   {id,kind:"video"|"bild",f: Datei oder src: Bild,name,s,t,d (Sekunden im Video),a (Beginn im Clip),len,how,vol,move,fx,fy,p?: Post, bei dem die Datei liegt,
   mit?: lief beim Drehen mit, also liegt Sekunde t der Aufnahme immer unter Sekunde a des Clips, egal wie geschnitten wird} */
const HOW={voll:"Ganzes Bild füllen",ganz:"Vollständig zeigen",halb:"Oben, du darunter"};
const plan=(segs,ord)=>{let t=0;return pieces(segs,ord).filter(g=>g.on&&g.b>g.a).map(g=>{const r={...g,at:t,len:g.b-g.a};t+=r.len;return r})};
// Wo im geschnittenen Video liegt eine Stelle? Ist sie weggeschnitten, gilt der nächste behaltene Moment kurz danach
// Beginn eines Geräuschs im Ablauf: Gesucht wird die Stelle, auf der es trifft. Sein Vorlauf darf in einer herausgeschnittenen Pause liegen und bleibt bei jedem Tempo gleich lang
// a: so viele Sekunden sind vorn vom Klang abgeschnitten, um so viel später setzt er ein
function soundAt(o,pl,lead=0,speed=1){const t=lead?spot({s:o.s,t:o.t+lead},pl):null,at=t==null?spot(o,pl):Math.max(0,t-lead*speed);return at==null?null:at+(o.a||0)*speed}
function spot(o,pl){const p=pl.find(p=>p.s===o.s&&o.t>=p.a-.001&&o.t<p.b);if(p)return p.at+Math.max(0,o.t-p.a);return pl.filter(p=>p.s===o.s&&p.a>=o.t&&p.a-o.t<2.5).sort((a,b)=>a.a-b.a)[0]?.at??null}
// Clips auf die geschnittene Zeit legen, ohne Überlappung. Endet oder beginnt einer knapp neben einem Schnitt, rückt er genau darauf, sonst blitzt das Bild darunter auf
function cover(all,pl){const list=(all||[]).filter(b=>!b.mit),live=(all||[]).filter(b=>b.mit);if(live.length)return along(live,cover(list,pl),pl);const T=pl.length?pl.at(-1).at+pl.at(-1).len:0,cuts=[...pl.map(p=>p.at),T],SNAP=.2,room=o=>o.b.kind==="video"&&o.b.len?o.b.len-(o.b.a||0):1e9;
 const out=list.map(b=>{let at=spot(b,pl);if(at==null)return null;let end=at+b.d;const c=cuts.find(c=>at-c>0&&at-c<SNAP);if(c!==undefined)at=c;return{b,at,end}}).filter(Boolean).sort((x,y)=>x.at-y.at);
 out.forEach((o,i)=>{const n=out[i+1],c=cuts.find(c=>Math.abs(c-o.end)<SNAP&&c>o.at);if(n&&o.end>n.at-SNAP)o.end=n.at;else if(c!==undefined)o.end=c;o.dur=r3(Math.min(o.end,T)-o.at);o.dur=Math.min(o.dur,room(o))});
 return out.filter(o=>o.dur>=.25).map(({b,at,dur})=>({b,at,dur}))}
// Der mitgelaufene Bildschirm: ein Stück pro behaltener Stelle, a ist sein Beginn im Clip. Andere Clips liegen darüber. Hört er kurz vor der Aufnahme auf, bleibt sein letztes Bild stehen
function along(live,top,pl){const L=[];
 for(const b of live){const left=(b.len||1e9)-(b.a||0),z=b.t+(left>b.d-.6?b.d:left);
  for(const p of pl){const x=Math.max(p.a,b.t),y=Math.min(p.b,z);if(p.s!==b.s||y-x<.02)continue;
   let free=[[p.at+x-p.a,p.at+y-p.a]];for(const o of top)free=free.flatMap(([m,n])=>o.at>=n||o.at+o.dur<=m?[[m,n]]:[[m,o.at],[o.at+o.dur,n]].filter(q=>q[1]-q[0]>=.25));
   for(const[m,n]of free){const a=(b.a||0)+p.a+m-p.at-b.t,q=L.at(-1);if(q?.b===b&&Math.abs(q.at+q.dur-m)<.002&&Math.abs(q.a+q.dur-a)<.002)q.dur=r3(n-q.at);else L.push({b,at:r3(m),dur:r3(n-m),a:r3(a)})}}}
 return[...top,...L].sort((x,y)=>x.at-y.at)}
// Nur einen Teil davon zeigen: Bereich in Sekunden der Aufnahme. Liefert den Clip, der dort liegt
const part=(b,t,z)=>({...b,t:r3(t),d:r3(z-t),a:r3((b.a||0)+t-b.t),...(b.kf?{kf:b.kf.map(k=>({...k,t:r3(k.t-t+b.t)}))}:{})});
const BMAX=60;
// Anweisungen für vorhandene Clips. Neue Dateien wählt immer die Person aus
function moveCovers(e,list,log){for(const x of list||[]){const b=e.br.find(b=>b.id===x.id);if(!b){log.push(`Clip "${x.id}" gibt es nicht`);continue}
  if(x.remove){e.br=e.br.filter(o=>o!==b);continue}
  if(b.mit){if(x.at!=null||x.to!=null||x.d){const w=e.words[x.at],v=e.words[x.to],t=w?Math.max(b.t,w.a-.05):b.t,z=v?Math.min(b.t+b.d,v.b+.05):b.t+b.d;if(x.at!=null&&w?.s!==b.s||x.to!=null&&v?.s!==b.s||z-t<.3)log.push(`Clip ${b.name} nicht gekürzt: Er läuft mit seiner Aufnahme mit und geht nur zwischen Wörtern dieser Aufnahme`);else Object.assign(b,part(b,t,z))}
   if(x.start!=null)log.push(`Clip ${b.name}: Der Beginn im Clip steht fest, er läuft mit der Aufnahme mit`);if(HOW[x.how])b.how=x.how;else if(x.how)log.push(`Darstellung "${x.how}" gibt es nicht`);continue}
  if(x.at!=null){const w=e.words[x.at];if(!w||!kept(e.segs,w)){log.push(`Clip ${b.name} nicht verschoben: Wort ${x.at} gibt es nicht oder es ist rausgeschnitten`);continue}b.s=w.s;b.t=r3(Math.max(0,w.a-.05))}
  if(x.start!=null&&b.kind==="video")b.a=r3(Math.min(Math.max(0,Number(x.start)||0),Math.max(0,(b.len||0)-.5)));
  if(x.to!=null){const w=e.words[x.to],pl=plan(e.segs,e.ord),a=spot(b,pl),z=w&&kept(e.segs,w)?spot({s:w.s,t:Math.max(w.a,w.b-.02)},pl):null;if(a==null||z==null||z<=a)log.push(`Ende von Clip ${b.name} übersprungen: Wort ${x.to} passt nicht`);else b.d=r3(Math.max(.5,z-a+.1))}
  else if(Number(x.d))b.d=Number(x.d);
  b.d=Math.min(BMAX,Math.max(.5,b.d),b.kind==="video"&&b.len?Math.max(.5,b.len-(b.a||0)):BMAX);
  if(x.how){if(HOW[x.how])b.how=x.how;else log.push(`Darstellung "${x.how}" gibt es nicht. Möglich: ${Object.keys(HOW).join(", ")}`)}}
 e.br.sort((a,b)=>a.s-b.s||a.t-b.t)}
/* ---------- Ausschnitt folgt dem Gesicht ----------
   path: [t,x,y,…] im Original, Werte 0 bis 1. Für ein Stück von a bis b entsteht daraus eine ruhige Kamerafahrt: [[t,x,y],…].
   Sie steht still, solange das Gesicht in der Mitte bleibt, fährt sonst weich nach und springt bei jedem Schnitt gleich an die richtige Stelle */
function follow(path,a,b,see=.32){const P=[];for(let i=0;i<path.length;i+=3)P.push([path[i],path[i+1],path[i+2]]);if(!P.length)return[[a,.5,.5]];
 const mid=(t0,t1)=>{let L=P.filter(p=>p[0]>=t0-.13&&p[0]<=t1);if(!L.length)L=[P.reduce((m,p)=>Math.abs(p[0]-t0)<Math.abs(m[0]-t0)?p:m)];const m=k=>L.map(p=>p[k]).sort((x,y)=>x-y)[L.length>>1];return[m(1),m(2)]};
 const room=see*.16,K=[];let[x,y]=mid(a,Math.min(b,a+.8)),free=a;K.push([a,x,y]);
 for(const p of P){if(p[0]<free||p[0]<=a||p[0]>=b)continue;if(Math.abs(p[1]-x)<=room&&Math.abs(p[2]-y)<=.12)continue;const n=mid(p[0]+.25,Math.min(b,p[0]+1));if(Math.abs(n[0]-x)<=room*.6&&Math.abs(n[1]-y)<=.08)continue;
  const t0=Math.max(a,free,p[0]-.3),t1=t0+.6;K.push([t0,x,y]);[x,y]=n;K.push([t1,x,y]);free=t1}
 return K}
function aim(K,t){let i=K.length-1;while(i>0&&K[i][0]>t)i--;const p=K[i],n=K[i+1];if(!n||n[0]-p[0]<.001)return[p[1],p[2]];let q=Math.min(1,Math.max(0,(t-p[0])/(n[0]-p[0])));q=q*q*(3-2*q);return[p[1]+(n[1]-p[1])*q,p[2]+(n[2]-p[2])*q]}
/* ---------- Tempo ----------
   beat: spätestens nach so vielen Sekunden soll sich im Bild etwas ändern. Lange Stücke bekommen dafür zusätzliche Zoomsprünge, am liebsten am Satzanfang, sonst zwischen zwei Wörtern. Liefert die Zeiten im Video */
function beats(words,pl,beat){if(!(beat>=.5))return[];const out=[];for(const p of pl){if(p.len<beat*1.5)continue;let last=p.at;const end=p.at+p.len,W=words.filter(w=>w.s===p.s&&w.a>p.a+.05&&w.a<p.b-.3).map(w=>({t:p.at+w.a-p.a,go:/[.!?:,]$/.test(words[words.indexOf(w)-1]?.w||"")}));
  while(end-last>beat*1.5){const L=W.filter(w=>w.t>last+beat*.6&&w.t<last+beat*1.4&&end-w.t>beat*.4),t=(L.filter(w=>w.go).sort((a,b)=>Math.abs(a.t-last-beat)-Math.abs(b.t-last-beat))[0]||L.sort((a,b)=>Math.abs(a.t-last-beat)-Math.abs(b.t-last-beat))[0])?.t??(W.length?W.find(w=>w.t>last+beat)?.t:last+beat);if(!t)break;out.push(r3(t));last=t}}return out}
// Einstellungen einer eigenen Vorlage: nur Bekanntes und nur in sinnvollen Grenzen. TURNS und die Namen prüft, wer sie kennt
const LOOKE={feel:["federnd","knall","weich","hand"],capStyle:["mark","karaoke","color","pop","gross","tippen","box","plain","fein","strich","etikett","steigen"],grade:["natur","klar","warm","kino","sw","kalt","frisch","matt","retro","stimmung","hell"],turn:["hart","zoom","schwenk","flaeche","kreis","blitz","blende","unscharf","dreh","stoerung","licht"],pause:[.2,.9],sens:[.2,.8],beat:[0,12],capSize:[44,130],capMax:[1,7],capY:[.2,.88],zoom:0,push:0,hit:0,cap:0,capUp:0,bar:0,tune:0};
function lookE(E={}){const o={};for(const[k,r]of Object.entries(LOOKE)){const v=E?.[k];if(r===0){if(typeof v==="boolean")o[k]=v}else if(typeof r[0]==="string"){if(r.includes(v))o[k]=v}else if(Number.isFinite(+v)&&v!==null&&v!=="")o[k]=+Math.min(r[1],Math.max(r[0],+v)).toFixed(2)}if(o.capMax)o.capMax=Math.round(o.capMax);return o}
// Mitgelieferte Looks und die eigenen Vorlagen eines Projekts zusammen
const styles=(STYLES,looks)=>({...STYLES,...Object.fromEntries((Array.isArray(looks)?looks:[]).filter(l=>l?.id&&l.E).map(l=>[l.id,{name:String(l.name||"Vorlage"),use:[l.name,l.use,l.rules].filter(Boolean).join(". "),E:lookE(l.E)}]))});
/* ---------- Geräusche und Ideen für Clips ----------
   snd: [{id,s,t,k}] Geräusche an einer Stelle der Aufnahme. idea: [{id,s,t,d,text,q}] Vorschläge, wo ein Clip hilft und was darauf zu sehen ist */
// a: Beginn im Klang, d: Länge, beides in Sekunden, v: Lautstärke, 1 ist normal
function soundForm(o,x){const put=(k,v,lo,hi,off)=>{if(!Number.isFinite(v))return;v=r3(Math.min(hi,Math.max(lo,v)));if(v===off)delete o[k];else o[k]=v};put("a",x.start,0,30,0);put("d",x.seconds,.05,30);put("v",x.volume/100,0,2,1);return o}
function addSounds(e,list,log,SOUNDS,id){SOUNDS={__proto__:null,...SOUNDS};for(const x of list||[]){
  // Mit id: ein vorhandenes ändern oder herausnehmen
  if(x.id){const o=e.snd?.find(o=>o.id===x.id),w=e.words[x.at];if(!o){log.push(`Geräusch "${x.id}" gibt es nicht`);continue}if(x.remove){e.snd=e.snd.filter(q=>q!==o);continue}if(x.k!=null&&!SOUNDS[x.k]||x.at!=null&&(!w||!kept(e.segs,w))){log.push(`Geräusch "${x.id}" nicht geändert: Wort oder Art passt nicht`);continue}if(x.k)o.k=x.k;if(w){o.s=w.s;o.t=r3(Math.max(0,w.a-(SOUNDS[o.k]?.[3]||.03)))}soundForm(o,x);continue}
  const w=e.words[x.at];if(!w||!SOUNDS[x.k]){log.push(`Geräusch übersprungen: Wort ${x.at} oder "${x.k}" gibt es nicht. Möglich: ${Object.keys(SOUNDS).join(", ")}`);continue}if(!kept(e.segs,w)){log.push(`Geräusch bei Wort ${x.at} übersprungen: die Stelle ist rausgeschnitten`);continue}
  // Der Klang trifft auf dem Wort, sein Vorlauf liegt davor
  const t=r3(Math.max(0,w.a-(SOUNDS[x.k][3]||.03)));if((e.snd||[]).some(o=>o.s===w.s&&Math.abs(o.t-t)<.4)){log.push(`Geräusch bei Wort ${x.at} übersprungen: dort ist schon eins`);continue}(e.snd??=[]).push(soundForm({id:id(),s:w.s,t,k:x.k},x))}e.snd?.sort((a,b)=>a.s-b.s||a.t-b.t)}
function addIdeas(e,list,log,id){for(const x of list||[]){const w=e.words[x.at],z=e.words[x.to??x.at];if(!w||!z||w.s!==z.s||z.a<w.a||!String(x.text||"").trim()){log.push(`Idee bei Wort ${x.at} übersprungen: Wörter oder Text fehlen`);continue}if(!kept(e.segs,w)||!kept(e.segs,z)){log.push(`Idee bei Wort ${x.at} übersprungen: die Stelle ist rausgeschnitten`);continue}const t=r3(Math.max(0,w.a-.05)),d=r3(Math.min(12,Math.max(1.2,z.b-w.a+.1)));
  if([...(e.idea||[]),...(e.br||[]).filter(b=>!b.mit)].some(o=>o.s===w.s&&t<o.t+o.d&&o.t<t+d)){log.push(`Idee bei Wort ${x.at} übersprungen: dort liegt schon etwas`);continue}(e.idea??=[]).push({id:id(),s:w.s,t,d,text:String(x.text).trim().slice(0,140),q:String(x.q||"").trim().slice(0,60)})}e.idea?.sort((a,b)=>a.s-b.s||a.t-b.t)}
// Ohne Claude: Bumm beim ersten betonten Wort, danach sparsam Plopp und Tick, Wusch, wo Sätze verschoben sind. Nie dichter als alle 3,5 Sekunden und nie auf einer Grafik mit eigenem Ton
function autoSounds(ed){const L=plan(ed.segs,ed.ord),out=[],busy=(ed.ov||[]).filter(o=>o.snd).map(o=>spot(o,L)).filter(t=>t!=null);let last=-9;const W=ed.words.map((w,i)=>({w,i,t:kept(ed.segs,w)?spot({s:w.s,t:w.a+.01},L):null})).filter(x=>x.t!=null).sort((a,b)=>a.t-b.t),K=W.filter(x=>x.w.k).length?null:new Set(strong(ed.words));
 for(const x of W){if(!(K?K.has(x.i):x.w.k)||x.t-last<3.5||busy.some(b=>Math.abs(b-x.t)<1))continue;out.push({at:x.i,k:!out.length?"bumm":/^\d/.test(norm(x.w.w))?"ding":out.length%2?"plopp":"tick"});last=x.t}return out}
/* ---------- Farben automatisch ----------
   m: gemessen an einem Clip, alles von 0 bis 1: lo und hi dunkelste und hellste Stellen, mid Mitte, sat Sättigung, rgb Mittel. Liefert milde Korrekturen, damit verschiedene Clips zusammenpassen */
function tune(m){const l=(v,a,b)=>Math.min(b,Math.max(a,v)),r=v=>Math.round(v*1e3)/1e3,avg=(m.rgb[0]+m.rgb[1]+m.rgb[2])/3||1,g=m.rgb.map(v=>l((avg/Math.max(.02,v))**.35,.9,1.1)),top=Math.max(...g),b=l((.46/Math.max(.05,m.mid))**(m.mid>.46?.35:.6),.88,1.4);
 // Farbstich nur anfassen, wenn er deutlich ist. Haut macht jedes Bild etwas warm
 const cast=Math.max(...m.rgb)-Math.min(...m.rgb)>avg*.22&&m.sat<.6;return{b:r(b*(cast?top**.8:1)),c:r(l((.82/Math.max(.2,(m.hi-m.lo)*b))**.6,.95,1.15)),s:r(l((.34/Math.max(.05,m.sat))**.4,.88,m.sat<.04?1:1.15)),...(cast?{rgb:g.map(v=>r(v/top))}:{})}}
/* ---------- Neu gedreht ----------
   Ein Teil wurde neu aufgenommen, dazugedreht oder umsortiert. sizes: Dateigrößen der jetzigen Aufnahmen, daran erkennt man die unveränderten.
   Deren Schnitt zieht auf die neue Nummer um. fresh: Aufnahmen, für die es noch keinen Schnitt gibt, gone: die es nicht mehr gibt. Ohne Ergebnis, wenn nichts mehr passt.
   keys: Dateinamen der importierten Videos an ihrer Stelle, sonst undefined. Sie gehen vor, denn dieselbe Datei kann zweimal importiert sein */
function rebase(ed,sizes,keys=[]){const old=(ed.files||[]).map(f=>f[1]),K=old.map((_,i)=>ed.more?.[i-old.length+ed.more.length]?.f),to=new Map,used=new Set,take=(i,j)=>{if(j>=0&&!to.has(i)&&!used.has(j)){to.set(i,j);used.add(j)}};
 K.forEach((k,i)=>k&&take(i,keys.indexOf(k)));old.forEach((z,i)=>{if(sizes[i]===z&&!K[i]===!keys[i])take(i,i)});
 for(const same of[true,false])old.forEach((z,i)=>take(i,sizes.findIndex((s,j)=>s===z&&!used.has(j)&&(!same||!K[i]===!keys[j]))));if(!to.size)return null;
 return renumber(ed,to,sizes.length)}
// to: alte Nummer → neue Nummer, n: Zahl der Aufnahmen danach
function renumber(ed,to,n){const used=new Set(to.values());
 const mv=L=>(L||[]).filter(o=>to.has(o.s)).map(o=>({...o,s:to.get(o.s)})),sort=(L,k)=>L.sort((a,b)=>a.s-b.s||a[k]-b[k]),per=(o,r)=>{for(const[i,j]of to)if(o[i])r[j]=o[i];return r};
 const fresh=[...Array(n).keys()].filter(j=>!used.has(j)),gone=(ed.files||[]).map((_,i)=>i).filter(i=>!to.has(i)),out={...ed,segs:sort(mv(ed.segs),"a"),words:sort(mv(ed.words),"a"),cuts:mv(ed.cuts),ov:sort(mv(ed.ov),"t"),br:sort(mv(ed.br),"t"),snd:sort(mv(ed.snd),"t"),idea:sort(mv(ed.idea),"t"),kf:sort(mv(ed.kf),"t")};
 // Eine neue Fassung läuft dort, wo die alte lief
 if(ed.ord){const seen=new Set;out.ord=ed.ord.flatMap(o=>{if(to.has(o.s))return[{...o,s:to.get(o.s)}];if(!fresh.includes(o.s)||seen.has(o.s))return[];seen.add(o.s);return[{s:o.s,t:0}]})}
 if(ed.pool)out.pool=ed.pool.filter(s=>to.has(s)).map(s=>to.get(s));
 if(ed.face)out.face=per(ed.face,{});if(ed.col)out.col=fresh.length?null:per(ed.col,[]);return{ed:out,fresh,gone}}
/* ---------- Keyframes ----------
   kf: [{s,t,z,x,y,o?,v?}] Stelle in der Aufnahme, z: zusätzlicher Zoom ab 1, x und y: Lage des Ausschnitts, o: Deckkraft, v: Lautstärke, alles von 0 bis 1.
   keys rechnet sie auf die geschnittene Zeit um, keyAt liefert den Wert zu einer Zeit. Jede Aufnahme hat ihre eigenen, davor und danach gilt der nächste */
const ZMAX=3;
const keys=(kf,pl)=>(kf||[]).map(k=>({...k,at:spot(k,pl)})).filter(k=>k.at!=null).sort((a,b)=>a.at-b.at||a.t-b.t);
// Wert zwischen zwei Keyframes, weich. K: [{t,…}] nach t sortiert, base: welche Werte es gibt und was ohne Angabe gilt
function tween(K,t,base){const i=K.findLastIndex(k=>k.t<=t+1e-4),p=K[Math.max(0,i)],n=i<0?null:K[i+1];if(!p)return base;let q=n?Math.min(1,Math.max(0,(t-p.t)/(n.t-p.t))):0;q=q*q*(3-2*q);
 return Object.fromEntries(Object.keys(base).map(f=>{const a=p[f]??base[f];return[f,n?a+((n[f]??base[f])-a)*q:a]}))}
function keyAt(K,s,t){const L=(K||[]).filter(k=>k.s===s).map(k=>({...k,t:k.at}));return L.length?tween(L,t,{z:1,x:.5,y:.5,o:1,v:1}):null}
/* Grafiken und eigene Clips tragen ihre Keyframes selbst: o.kf [{t,…}], t in Sekunden ab ihrem Anfang.
   Grafik: x, y, gr (Größe), o (Deckkraft). Clip: z (Zoom), fx, fy, o */
const still=o=>o.tpl?{x:o.x||0,y:o.y||0,gr:o.gr||1,o:1}:{z:1,fx:o.fx??.5,fy:o.fy??.5,o:1};
const itemAt=(o,t)=>tween(o.kf||[],t,still(o));
const keyNear=(o,t)=>(o.kf||[]).find(k=>Math.abs(k.t-t)<.03);
function setKey(o,t,v){t=r3(Math.max(0,t));const k=keyNear(o,t);if(k)Object.assign(k,v);else o.kf=[...(o.kf||[]),{t,...Object.fromEntries(Object.entries(itemAt(o,t)).map(([f,x])=>[f,r3(x)])),...v}].sort((a,b)=>a.t-b.t)}
// Wie weit ein platzierter Clip (cover) schon läuft. Ein mitgelaufener zählt ab seinem Anfang in der Aufnahme, sonst finge er nach jedem Schnitt von vorn an
const since=(o,t)=>(o.b.mit?(o.a??o.b.a??0)-(o.b.a||0):0)+t-o.at;
function addKeys(e,list,log){const num=(v,a,b,d)=>v==null||!Number.isFinite(+v)?d:Math.min(b,Math.max(a,+v));for(const k of list||[]){const w=e.words[k.at];if(!w||!kept(e.segs,w)){log.push(`Keyframe bei Wort ${k.at} übersprungen: Das Wort gibt es nicht oder es ist rausgeschnitten`);continue}
  const t=r3(Math.max(0,w.a)),mid=e.E?.fit==="fit";e.kf=(e.kf||[]).filter(o=>o.s!==w.s||Math.abs(o.t-t)>=.02);e.kf.push({s:w.s,t,z:num(k.z,1,ZMAX,1),x:num(k.x,0,1,mid?.5:e.E?.fx??.5),y:num(k.y,0,1,mid?.5:e.E?.fy??.5),...(k.o==null?{}:{o:num(k.o,0,1,1)}),...(k.v==null?{}:{v:num(k.v,0,1,1)})})}e.kf?.sort((a,b)=>a.s-b.s||a.t-b.t)}
/* Alles vor (-1) oder nach (1) der Stelle t im fertigen Video wegnehmen, bis zum nächsten Schnitt. Ohne Ergebnis, wenn dort nichts liegt */
function trim(ed,t,side){const p=plan(ed.segs,ed.ord).findLast(p=>t>=p.at-1e-4);if(!p)return false;const m=p.a+t-p.at,a=r3(side<0?p.a:m),b=r3(side<0?m:p.b);if(m-p.a<.05||p.b-m<.05)return false;
 const c={s:p.s,a,b,on:false};ed.cuts=[...(ed.cuts||[]),c].slice(-600);ed.segs=applyCuts(ed.segs,[c]);return side<0?p.at:t}
/* Farbregler von Hand, 0 ist unverändert */
const COLOR={hell:"Helligkeit",kont:"Kontrast",satt:"Sättigung",warm:"Wärme"},CMAX=.5;
/* Farbräder E.rad {t,m,h: {x,y,l}} für Tiefen, Mitten, Lichter, Kurven E.kurve {w,r,g,b: [[x,y],…]}, Farbdatei E.lut mit Stärke E.lutk.
   bake rechnet alles in eine Tabelle mit N³ Farben, Rot läuft am schnellsten. Damit färbt die Grafikkarte jedes Bild in einem Schritt */
const clamp1=v=>Math.min(1,Math.max(0,v||0)),RING=[0,1,2].map(i=>[Math.cos(i*2*Math.PI/3),Math.sin(i*2*Math.PI/3)]);
function wheels(R,v){const l=.2126*v[0]+.7152*v[1]+.0722*v[2],out=[...v];for(const[k,w]of[["t",(1-l)**2],["m",2*l*(1-l)],["h",l*l]]){const q=R?.[k];if(q)RING.forEach(([a,b],i)=>out[i]+=w*(.25*((q.x||0)*a+(q.y||0)*b)+.3*(q.l||0)))}return out.map(clamp1)}
// Weiche Kurve durch die Punkte, die nirgends überschwingt (monoton kubisch)
function curve(P){if(!(P?.length>1))return x=>x;const n=P.length,d=P.slice(1).map((p,i)=>(p[1]-P[i][1])/Math.max(1e-4,p[0]-P[i][0])),m=P.map((_,i)=>!i?d[0]:i===n-1?d[n-2]:d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]));
 return x=>{if(x<=P[0][0])return P[0][1];if(x>=P[n-1][0])return P[n-1][1];const i=P.findIndex(p=>p[0]>x)-1,h=P[i+1][0]-P[i][0],t=(x-P[i][0])/h;return clamp1((2*t**3-3*t*t+1)*P[i][1]+(t**3-2*t*t+t)*h*m[i]+(3*t*t-2*t**3)*P[i+1][1]+(t**3-t*t)*h*m[i+1])}}
// Farbdatei im Format .cube lesen
function cube(text){let n=0,lo=[0,0,0],hi=[1,1,1];const d=[];for(const l of String(text).split(/\r?\n/)){const p=l.trim().split(/\s+/);if(p[0]==="LUT_1D_SIZE")throw{code:"1d"};if(p[0]==="LUT_3D_SIZE")n=+p[1];else if(p[0]==="DOMAIN_MIN")lo=p.slice(1,4).map(Number);else if(p[0]==="DOMAIN_MAX")hi=p.slice(1,4).map(Number);else if(/^[-+.\d]/.test(p[0])&&p.length===3)d.push(+p[0],+p[1],+p[2])}
 if(!(Number.isInteger(n)&&n>1&&n<=65)||d.length!==n**3*3||!d.every(Number.isFinite)||[0,1,2].some(i=>!(hi[i]>lo[i])))throw{code:"format"};return{n,lo,hi,d:Float32Array.from(d)}}
function look3({n,lo,hi,d},v){const q=v.map((x,i)=>clamp1((x-lo[i])/(hi[i]-lo[i]))*(n-1)),a=q.map(x=>Math.min(n-2,Math.floor(x))),f=q.map((x,i)=>x-a[i]),out=[0,0,0];for(let c=0;c<8;c++){const b=[c&1,c>>1&1,c>>2],w=b.reduce((m,x,i)=>m*(x?f[i]:1-f[i]),1);if(w)for(let i=0,o=3*(a[0]+b[0]+n*(a[1]+b[1]+n*(a[2]+b[2])));i<3;i++)out[i]+=w*d[o+i]}return out}
const graded=(E,lut)=>!!(lut&&(E.lutk??1)>0||["t","m","h"].some(k=>E.rad?.[k]&&(E.rad[k].x||E.rad[k].y||E.rad[k].l))||["w","r","g","b"].some(k=>E.kurve?.[k]?.some(p=>p[0]!==p[1])));
function bake(E,lut,N=33){const W=curve(E.kurve?.w),C=["r","g","b"].map(k=>curve(E.kurve?.[k])),k=lut?clamp1(E.lutk??1):0,out=new Uint8Array(N**3*4);let o=0;
 for(let b=0;b<N;b++)for(let g=0;g<N;g++)for(let r=0;r<N;r++){let v=wheels(E.rad,[r,g,b].map(x=>x/(N-1))).map((x,i)=>C[i](W(x)));if(k){const q=look3(lut,v);v=v.map((x,i)=>x+(q[i]-x)*k)}for(const x of v)out[o++]=Math.round(clamp1(x)*255);out[o++]=255}return out}
const cubeText=(px,N,name)=>`TITLE "${String(name).replace(/["\r\n]/g,"")}"\nLUT_3D_SIZE ${N}\n${Array.from({length:N**3},(_,i)=>[0,1,2].map(j=>(px[i*4+j]/255).toFixed(5)).join(" ")).join("\n")}\n`;
const length=segs=>r3(segs.filter(g=>g.on).reduce((a,g)=>a+g.b-g.a,0));
/* Aus einem langen Video kurze: ganze Sätze finden und Stellen, die ohne den Rest verständlich sind */
// Ein Satz endet mit Satzzeichen oder einer langen Pause. lines() teilt zusätzlich nach 16 Wörtern, das wird hier wieder verbunden
function units(words, segs) {
  const out = [];
  for (const l of lines(words)) {
    const p = out.at(-1), w = words[l.i - 1];
    if (p && p.s === l.s && !/[.!?…]["“”]?$/.test(w.w) && l.a - w.b <= .8) { p.j = l.j; p.b = l.b } else out.push({ ...l });
  }
  return out.filter(u => words.slice(u.i, u.j + 1).some(w => kept(segs, w)));
}
const between = (segs, s, a, b) => segs.reduce((n, g) => g.on && g.s === s ? n + Math.max(0, Math.min(g.b, b) - Math.max(g.a, a)) : n, 0);
const clipInfo = (words, segs, c) => ({ a: words[c.i].a, b: words[c.j].b, sec: between(segs, words[c.i].s, words[c.i].a, words[c.j].b) });
// Wer so anfängt, setzt etwas voraus, das davor gesagt wurde
const TIED = /^(und|aber|oder|denn|so|weil|also|dann|deshalb|deswegen|darum|außerdem|danach|trotzdem|dadurch|damit|dabei|dazu|davon|dafür|dagegen|sondern|er|sie|es|der|die|das|dies|diese|dieser|dieses|genau|ja|nein|okay|ähm?)$/i;
// „Der größte Fehler …“ und „Das Problem …“ sind trotzdem gute Anfänge: Artikel mit Hauptwort
const tied = (words, u) => { const [a, b, c] = [0, 1, 2].map(k => words[u.i + k]?.w || ''), up = /^[„“"]?\p{Lu}/u; return TIED.test(norm(a)) && !(/^(der|die|das|dies\w*)$/i.test(norm(a)) && (up.test(b) || up.test(c))) };
function clips(words, segs, { min = 20, max = 60, best = 35, count = 6 } = {}) {
  const U = units(words, segs), text = u => words.slice(u.i, u.j + 1).map(w => w.w), all = [];
  U.forEach((u, x) => {
    if (tied(words, u)) return;
    const T = text(u), gap = x && U[x - 1].s === u.s ? u.a - U[x - 1].b : 2, why = [];
    let score = 0;
    if (/\?["“”]?$/.test(T.at(-1))) { score += 2; why.push('Beginnt mit einer Frage') }
    if (/\b(fehler|problem|niemand|keiner|nie|geheimnis|trick|warum|wichtigste|größte|schlimmste|beste|einfachste|stell dir|wenn du)\b/i.test(T.join(' '))) { score += 2; why.push('Der erste Satz macht neugierig') }
    if (T.some(w => /\d/.test(w))) { score += 1; why.push('Beginnt mit einer Zahl') }
    if (gap >= 1) { score += 1; if (x && !why.length) why.push('Davor ist eine Pause, hier fängt etwas Neues an') }
    if (T.length > 20) score -= 1;
    let jumps = 0;
    for (let y = x; y < U.length && U[y].s === u.s; y++) {
      // Eine lange Pause mittendrin heißt meist: danach kommt ein anderes Thema oder der Abschied
      if (y > x && U[y].a - U[y - 1].b >= 1.5) jumps++;
      const e = U[y], sec = between(segs, u.s, u.a, e.b), next = U[y + 1]; if (sec > max) break; if (sec < min || !/[.!?…]["“”]?$/.test(words[e.j].w)) continue;
      // Geht der Gedanke danach weiter, fehlt am Ende vermutlich die Pointe
      const open = next && next.s === e.s && tied(words, next), rest = next && next.s === e.s ? next.a - e.b : 2;
      all.push({ i: u.i, j: e.j, why: why[0] || '', score: score - jumps * 2 - (open ? 2 : 0) + (rest >= 1 ? 1 : 0) - (/\?["“”]?$/.test(words[e.j].w) ? 1 : 0) - Math.abs(sec - best) / 15 });
    }
  });
  const out = [];
  for (const c of all.sort((a, b) => b.score - a.score || a.i - b.i)) if (out.length < count && out.every(o => c.j < o.i || c.i > o.j)) out.push(c);
  return out.sort((a, b) => a.i - b.i).map(({ i, j, why }) => ({ i, j, why }));
}
// Anfang (a) oder Ende (b) um einen Satz verschieben. Ohne Ergebnis, wenn es nicht weitergeht
function moveClip(U, words, c, side, d) {
  const x = U.findIndex(u => c.i >= u.i && c.i <= u.j), y = U.findIndex(u => c.j >= u.i && c.j <= u.j), nx = side === 'a' ? x + d : x, ny = side === 'b' ? y + d : y;
  return U[nx] && U[ny] && nx <= ny && U[nx].s === U[ny].s ? { i: U[nx].i, j: U[ny].j } : null;
}
// Eigener Schnitt für die Wörter i bis j: alles andere ist rausgeschnitten, lässt sich aber zurückholen
// lead: Vorlauf eines Geräuschs, es zählt der Treffer
function clip(ed, i, j, { id, from, hook, lead = () => 0 }) {
  const W = ed.words, s = W[i].s, prev = W[i - 1]?.s === s ? W[i - 1].b : 0, next = W[j + 1]?.s === s ? W[j + 1].a : Infinity;
  const a = r3(Math.max(prev, W[i].a - .15, 0)), b = r3(Math.min(next, W[j].b + .35)), END = 1e5, ends = ed.segs.reduce((m, g) => Math.max(m, g.s), 0), cuts = [...(ed.cuts || [])];
  for (let k = 0; k <= ends; k++) if (k !== s) cuts.push({ s: k, a: 0, b: END, on: false });
  if (a > 0) cuts.push({ s, a: 0, b: a, on: false }); cuts.push({ s, a: b, b: END, on: false });
  // Ein paar Wörter davor und danach bleiben im Text, damit sich die Ränder noch verschieben lassen
  const near = W.slice(Math.max(0, i - 60), j + 61).filter(w => w.s === s).map(w => ({ ...w }));
  const { ord, ...rest } = ed;
  return { ...rest, ...(ed.more ? { more: ed.more.map(m => ({ ...m, p: m.p || from })) } : {}), from: ed.from || from, cuts: cuts.slice(-600), segs: applyCuts(ed.segs, cuts.slice(-ends - 2)), words: near, ov: (ed.ov || []).filter(o => o.s === s && o.t >= a - .2 && o.t < b).map(o => ({ ...o, v: { ...o.v }, id: id() })), br: (ed.br || []).filter(o => o.s === s && (o.mit ? o.t + o.d > a : o.t >= a - .2) && o.t < b).map(o => ({ ...o, p: o.p || from, id: id() })), ...Object.fromEntries(['snd', 'idea'].filter(k => ed[k]).map(k => [k, ed[k].filter(o => { const t = o.t + (k === 'snd' ? lead(o) : 0); return o.s === s && t >= a - .2 && t < b }).map(o => ({ ...o, id: id() }))])), E: { ...ed.E, hook: false, hookText: hook || '' }, text: W.slice(i, j + 1).map(w => w.w).join(' '), heard: true, rev: id() };
}
// Der erste Satz einer Stelle, gekürzt auf eine Zeile
const firstLine = t => { const s = (t.match(/^.*?[.!?…](?=\s|$)/)?.[0] || t).replace(/[.…]+$/, ''); return s.length > 80 ? s.slice(0, 78).replace(/\s+\S*$/, '') + ' …' : s };
/* Schreibweisen: Namen und Fachwörter, die sich die Spracherkennung falsch merkt. Regeln: [[gehört, richtig]]. Satzzeichen am Wort bleiben stehen */
const EDGE = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su, bare = w => String(w || '').match(EDGE)[2];
function spell(words, rules) {
  const map = new Map((rules || []).map(([a, b]) => [norm(a), b])); let n = 0;
  for (const w of words) { const to = map.get(norm(w.w)); if (!to) continue; const [, a, , z] = w.w.match(EDGE), neu = a + to + z; if (neu !== w.w) { w.w = neu; n++ } }
  return n;
}
// Neue Regel aus einer Berichtigung. Ohne Ergebnis, wenn sich nur Satzzeichen geändert haben
const spellRule = (from, to) => { const a = bare(from), b = bare(to); return a && b && a !== b ? [a, b] : null };
/* ---------- Untertitel als Datei und in anderen Sprachen ----------
   Ganze Sinnabschnitte statt einzelner Wörter: höchstens zwei Zeilen und sechs Sekunden, getrennt an Satzenden, sonst möglichst an Kommas.
   Zeiten im fertigen Video ohne Tempo. Übersetzungen hängen am Wortlaut: post.subs = {en: {"Satz": "sentence"}}. So passen sie auch nach dem Kürzen und Umstellen */
const LANGS={en:"Englisch",es:"Spanisch",fr:"Französisch",it:"Italienisch",pt:"Portugiesisch",nl:"Niederländisch",pl:"Polnisch",tr:"Türkisch"};
function subs(ed){const pl=plan(ed.segs,ed.ord),W=[];for(const w of ed.words){const m=(w.a+w.b)/2,p=pl.find(p=>p.s===w.s&&m>=p.a&&m<=p.b);if(p)W.push({w:w.w,a:p.at+Math.max(0,w.a-p.a),b:p.at+Math.min(p.len,w.b-p.a)})}W.sort((x,y)=>x.a-y.a);
 const S=[];for(const w of W){const l=S.at(-1),q=l?.at(-1);if(q&&!/[.!?…]["“”»]?$/.test(q.w)&&w.a-q.b<1.2)l.push(w);else S.push([w])}
 const text=L=>L.map(w=>w.w).join(" "),halve=L=>{const n=text(L).length;if(L.length<2||n<=74&&L.at(-1).b-L[0].a<=6)return[L];let k=1,best=1e9,c=0;for(let i=1;i<L.length;i++){c+=L[i-1].w.length+1;const v=Math.abs(c-n/2)-(/[,;:–]$/.test(L[i-1].w)?n*.2:0);if(v<best){best=v;k=i}}return[...halve(L.slice(0,k)),...halve(L.slice(k))]};
 const B=S.flatMap(halve).map(L=>({t:text(L),a:L[0].a,b:L.at(-1).b}));B.forEach((x,i)=>{const end=B[i+1]?.a??pl.at(-1).at+pl.at(-1).len;x.b=Math.min(end,Math.max(x.b+.3,x.a+1.1))});return B}
// Was im fertigen Video gesagt wird, Zeile für Zeile in der Reihenfolge, in der es läuft
function said(ed){return playLines(ed).flatMap(l=>{const W=ed.words.slice(l.i,l.j+1).filter(w=>kept(ed.segs,w));return W.length?[{s:l.s,t:r3(W[0].a),text:W.map(w=>w.w).join(" ")}]:[]})}
/* Kapitel für YouTube. marks: Stellen im Original [{s,t,n}], damit sie jeden Schnitt überstehen. Heraus kommen Zeiten im fertigen Video.
   Regeln von YouTube: das erste bei 0:00, mindestens drei, jedes mindestens 10 Sekunden. Geht das nicht auf, gibt es keine */
function chapters(ed,marks){const pl=plan(ed.segs,ed.ord),v=ed.E?.speed||1,T=length(ed.segs)/v,L=[];
 for(const m of (marks||[]).map(m=>({n:String(m.n||"").replace(/\s+/g," ").trim().slice(0,80),m,t:spot(m,pl)})).filter(x=>x.n&&x.t!=null).sort((a,b)=>a.t-b.t)){const t=L.length?Math.round(m.t/v):0;if(L.length&&t-L.at(-1).t<10||T-t<10)continue;L.push({t,n:m.n,m:m.m})}
 return L.length>=3?L:[]}
const clock=t=>{const h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=String(t%60).padStart(2,"0");return h?`${h}:${String(m).padStart(2,"0")}:${s}`:`${m}:${s}`};
// Kapitel stehen als Zeilen im Text. Vorhandene werden ersetzt, sonst kommen sie ans Ende
const CHAP=/(^|\n)0?0:00 [^\n]*(?:\n(?:\d+:)?\d{1,2}:\d\d [^\n]*)+/;
const chapterLines=text=>(String(text||"").match(CHAP)?.[0]||"").trim().split("\n").filter(Boolean).map(l=>l.replace(/^\S+ /,"").trim());
function chapterText(text,list){const b=list.map(c=>`${clock(c.t)} ${c.n}`).join("\n"),t=String(text||"");if(CHAP.test(t))return t.replace(CHAP,(_,a)=>b?a+b:"").trim();return[t.trimEnd(),b].filter(Boolean).join("\n\n")}
// Lange Zeilen in zwei möglichst gleich lange teilen
const wrap2=t=>{if(t.length<=42)return t;const W=t.split(" ");let k=1,best=1e9;for(let i=1;i<W.length;i++){const d=Math.abs(W.slice(0,i).join(" ").length-W.slice(i).join(" ").length);if(d<best){best=d;k=i}}return W.slice(0,k).join(" ")+"\n"+W.slice(k).join(" ")};
const stamp=t=>{const m=Math.max(0,Math.round(t*1e3)),z=(v,n=2)=>String(v).padStart(n,"0");return`${z(Math.floor(m/36e5))}:${z(Math.floor(m/6e4)%60)}:${z(Math.floor(m/1e3)%60)},${z(m%1e3,3)}`};
// speed: Tempo des Videos. Was nicht übersetzt ist, fehlt in der Datei, statt in der falschen Sprache zu erscheinen
const srt=(B,speed=1,dict)=>B.map(x=>({...x,t:dict?dict[x.t]:x.t})).filter(x=>x.t).map((x,i)=>`${i+1}\n${stamp(x.a/speed)} --> ${stamp(x.b/speed)}\n${wrap2(x.t)}\n`).join("\n");
return{ZMAX,CMAX,COLOR,keys,keyAt,tween,itemAt,keyNear,setKey,since,reorder,curve,cube,graded,bake,cubeText,trim,LANGS,subs,srt,said,chapters,chapterLines,chapterText,rebase,renumber,addSounds,addIdeas,autoSounds,tune,beats,lookE,styles,follow,aim,HOW,BMAX,idle,insert,takeOut,fill,blocks,blockAt,pieces,playLines,move,shift,sources,shiftSource,plan,spot,soundAt,cover,part,units,clips,firstLine,clipInfo,moveClip,clip,spell,spellRule,help,setRange,applyCuts,kept,setWords,lines,fillers,repeats,strong,auto,graphic,direct,transcript,length,norm};
})();
