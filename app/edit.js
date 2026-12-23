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
  const a=Math.max(ps?ps.b:0,w.a-.06),b=ns?(on?Math.min(ns.a,w.b+.1):Math.max(w.b,ns.a-.05)):w.b+(on?.12:.2),l=R.at(-1);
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
 return{id:o.id||id(),tpl:o.tpl,s:w?w.s:o.s||0,t:r3(Math.max(0,w?w.a-.1:o.t||0)),d:Math.min(15,Math.max(1,Number(o.d)||(o.tpl==="countdown"?Number(v.num)||3:t.dur))),mode:["voll","ueber"].includes(o.mode)?o.mode:t.mode,v}}
/* Anweisungen von Claude (Knopf oder MCP) auf einen Schnitt anwenden. Fehlerhafte Teile werden übersprungen und gemeldet */
function direct(ed,d,{GFX,STYLES,id}){
 const e={...ed,words:ed.words.map(w=>({...w})),segs:ed.segs.map(g=>({...g})),ov:[...(ed.ov||[])],cuts:[...(ed.cuts||[])],E:{...ed.E}},log=[],n=e.words.length;
 const span=(x,f)=>{const[i,j=i]=Array.isArray(x)?x:[x];if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<i||j>=n){log.push(`Wörter ${JSON.stringify(x)} übersprungen: es gibt 0 bis ${n-1}`);return}f(i,j)};
 if(d.style){const s=STYLES[d.style];if(s){const{pause,sens,...rest}=s.E;Object.assign(e.E,rest);e.E.style=d.style}else log.push(`Stil "${d.style}" gibt es nicht. Möglich: ${Object.keys(STYLES).join(", ")}`)}
 for(const x of d.remove||[])span(x,(i,j)=>setWords(e,i,j,false));
 for(const x of d.restore||[])span(x,(i,j)=>setWords(e,i,j,true));
 if(d.strong){e.words.forEach(w=>delete w.k);for(const x of d.strong)span(x,(i,j)=>{for(let k=i;k<=j;k++)e.words[k].k=1})}
 for(const x of d.fix||[])if(Number.isInteger(x.i)&&e.words[x.i]&&String(x.w||"").trim())e.words[x.i].w=String(x.w).trim().slice(0,60);
 if(d.clearGraphics)e.ov=[];
 for(const g of d.graphics||[])try{const o=graphic(g,e.words,GFX,id);if(o.tpl==="bild"&&!o.v.src){log.push("Bild übersprungen: das Bild muss die Person selbst auswählen");continue}
  const w=g.at!=null?e.words[g.at]:null;if(w&&!kept(e.segs,w)){log.push(`Grafik bei Wort ${g.at} übersprungen: die Stelle ist rausgeschnitten`);continue}
  const hit=e.ov.find(x=>x.s===o.s&&x.t<o.t+o.d&&o.t<x.t+x.d);if(hit){log.push(`Grafik ${o.tpl} bei ${o.t} s übersprungen: dort liegt schon ${hit.tpl}`);continue}e.ov.push(o)}catch(x){log.push(x.message)}
 e.ov.sort((a,b)=>a.s-b.s||a.t-b.t);
 if(Number(d.speed))e.E.speed=Math.min(1.5,Math.max(.8,Number(d.speed)));
 if(typeof d.hook==="string"){e.E.hookText=d.hook.slice(0,200);e.E.hook=!!d.hook.trim()}
 if(!e.segs.some(g=>g.on)){log.push("Es wäre nichts übrig geblieben, die Kürzungen wurden nicht übernommen");e.segs=ed.segs;e.cuts=ed.cuts}
 return{edit:e,log}}
// Kurzanleitung für Claude, aus der Liste der Vorlagen erzeugt
const help=GFX=>Object.entries(GFX).filter(([k])=>k!=="bild").map(([k,t])=>`${k}: ${t.use}. Felder: ${t.fields.map(([f,l])=>`${f} (${l})`).join(", ")}`).join("\n");
/* Transkript mit Wortnummern, wie Claude es liest. Rausgeschnittenes steht in ~Tilden~ */
function transcript(ed){return lines(ed.words).map(l=>{let o="",off=false;for(let i=l.i;i<=l.j;i++){const w=ed.words[i],k=kept(ed.segs,w);if(!k&&!off){o+=" ~";off=true}else if(k&&off){o+="~ ";off=false}else o+=" ";o+=`${w.w}[${i}]`}return`${l.a.toFixed(1)}s${l.s?` (Clip ${l.s+1})`:""}:${o}${off?"~":""}`}).join("\n")}
const length=segs=>r3(segs.filter(g=>g.on).reduce((a,g)=>a+g.b-g.a,0));
/* Schreibweisen: Namen und Fachwörter, die sich die Spracherkennung falsch merkt. Regeln: [[gehört, richtig]]. Satzzeichen am Wort bleiben stehen */
const EDGE = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su, bare = w => String(w || '').match(EDGE)[2];
function spell(words, rules) {
  const map = new Map((rules || []).map(([a, b]) => [norm(a), b])); let n = 0;
  for (const w of words) { const to = map.get(norm(w.w)); if (!to) continue; const [, a, , z] = w.w.match(EDGE), neu = a + to + z; if (neu !== w.w) { w.w = neu; n++ } }
  return n;
}
// Neue Regel aus einer Berichtigung. Ohne Ergebnis, wenn sich nur Satzzeichen geändert haben
const spellRule = (from, to) => { const a = bare(from), b = bare(to); return a && b && a !== b ? [a, b] : null };
return{spell,spellRule,help,setRange,applyCuts,kept,setWords,lines,fillers,repeats,strong,auto,graphic,direct,transcript,length,norm};
})();
