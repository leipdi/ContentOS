// Motion-Vorlagen: jede zeichnet ein Bild für den Zeitpunkt t (Sekunden) auf ein Canvas.
// Export läuft Bild für Bild über WebCodecs in eine normale MP4-Datei; ohne WebCodecs wird in Echtzeit aufgenommen.
window.Motion=(()=>{
const FORMATS={"9:16":[1080,1920],"1:1":[1080,1080],"16:9":[1920,1080]};
// cat: Reiter in der Galerie. still: Zeitpunkt für das Standbild, sonst kurz vor Schluss
const CATS=[["text","Text"],["zahlen","Zahlen"],["listen","Listen"],["dialog","Dialog"],["rahmen","Einblendungen"]];
const TPL={
 hook:{name:"Hook-Titel",cat:"text",use:"Der erste Satz, ein Wort markiert",dur:3.5,fields:[["text","Text","textarea","Das macht jeder falsch"],["mark","Hervorgehobenes Wort","input","falsch"]]},
 wort:{name:"Wort für Wort",cat:"text",use:"Ein Wort nach dem anderen, auch ohne Ton stark",dur:4,still:.4,fields:[["text","Text","textarea","Hör auf perfekt sein zu wollen"],["mark","Hervorgehobenes Wort","input","perfekt"]]},
 tippen:{name:"Schreibmaschine",cat:"text",use:"Der Satz entsteht Buchstabe für Buchstabe",dur:4.5,fields:[["text","Text","textarea","Ich muss dir etwas gestehen …"]]},
 marker:{name:"Textmarker",cat:"text",use:"Zeile für Zeile angestrichen, gut für Merksätze",dur:4.5,fields:[["text","Text","textarea","Fang klein an, aber fang heute an"]]},
 zitat:{name:"Zitat",cat:"text",use:"Eine Aussage mit Namen darunter",dur:5,fields:[["text","Zitat","textarea","Hier steht die Aussage"],["sub","Von wem?","input","Name"]]},
 zahl:{name:"Zahl",cat:"zahlen",use:"Zählt bis zu deinem Wert hoch",dur:3.5,fields:[["num","Zahl","input","30"],["unit","Einheit","input","Tage"],["text","Text dazu","input",""]]},
 ring:{name:"Prozent-Ring",cat:"zahlen",use:"Ein Anteil, der sich füllt",dur:4,fields:[["num","Prozent, 0 bis 100","input","72"],["text","Text dazu","textarea","geschafft"]]},
 balken:{name:"Balken",cat:"zahlen",use:"Vergleicht Werte, der größte fällt auf",dur:5,fields:[["text","Titel","input","So viel Zeit geht drauf"],["items","Name und Zahl, eins pro Zeile","textarea","Drehen 20\nSchneiden 60\nPosten 10"]]},
 countdown:{name:"Countdown",cat:"zahlen",use:"Zählt runter und löst dann auf",dur:4,still:.12,fields:[["num","Ab welcher Zahl? 1 bis 10","input","3"],["text","Text am Ende","input","Los geht's"]]},
 wertung:{name:"Wertung",cat:"zahlen",use:"Punkte pro Kategorie mit Gesamtnote",dur:5,fields:[["text","Titel","input","Der Test"],["items","Kategorie und Punkte von 10, eine pro Zeile","textarea","Qualität 8\nPreis 6\nBedienung 9"]]},
 liste:{name:"Liste",cat:"listen",use:"Punkte zum Abhaken",dur:5,fields:[["text","Titel","input","3 Dinge"],["items","Punkte, einer pro Zeile","textarea","Erster Punkt\nZweiter Punkt\nDritter Punkt"]]},
 schritte:{name:"Schritte",cat:"listen",use:"Nummerierte Anleitung mit Verbindungslinie",dur:5.5,fields:[["text","Titel","input","So geht's"],["items","Schritte, einer pro Zeile","textarea","Vorbereiten\nMachen\nFertig"]]},
 vergleich:{name:"Vorher / Nachher",cat:"listen",use:"Zwei Seiten gegenübergestellt",dur:5,fields:[["text","Überschrift erste Seite","input","Vorher"],["items","Text erste Seite","textarea","Drei Stunden pro Video"],["sub","Überschrift zweite Seite","input","Nachher"],["items2","Text zweite Seite","textarea","Dreißig Minuten"]]},
 mythos:{name:"Mythos / Fakt",cat:"listen",use:"Streicht den Irrtum durch",dur:5,fields:[["text","Mythos","textarea","Man braucht eine teure Kamera"],["sub","Fakt","textarea","Dein Handy reicht"]]},
 chat:{name:"Chatverlauf",cat:"dialog",use:"Erzählt eine Szene in Nachrichten",dur:6,fields:[["items","Nachrichten, eine pro Zeile. Eigene beginnen mit >","textarea","Wann kommt das Video?\n> Morgen\nDas sagst du seit Montag"]]},
 umfrage:{name:"Umfrage",cat:"dialog",use:"Eine Frage, die Kommentare holt",dur:5,fields:[["text","Frage","textarea","Was nimmst du?"],["items","Antworten, eine pro Zeile. Mit Zahl dahinter wird es ein Ergebnis in Prozent","textarea","Das Erste\nDas Zweite"]]},
 suche:{name:"Suchleiste",cat:"dialog",use:"Tippt die Frage, die alle haben",dur:4.5,fields:[["text","Suchanfrage","input","wie fange ich an"],["items","Vorschläge darunter, einer pro Zeile","textarea","wie fange ich an ohne Geld\nwie fange ich an ohne Zeit"]]},
 bauch:{name:"Bauchbinde",cat:"rahmen",use:"Name und Rolle unten im Bild",dur:4,bg:"green",fields:[["text","Name","input",""],["sub","Zusatz","input",""]]},
 laufband:{name:"Laufband",cat:"rahmen",use:"Schräge Bänder mit laufendem Text",dur:4,fields:[["text","Text","input","Neue Folge"],["sub","Zweites Band","input","Jetzt ansehen"]]},
 ende:{name:"Endkarte",cat:"rahmen",use:"Aufforderung und Handle zum Schluss",dur:4,fields:[["text","Aufforderung","input","Folge für mehr"],["sub","Name oder Handle","input",""]]}
};
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const out=x=>1-Math.pow(1-cl(x),4);
const back=x=>{x=cl(x);const c=1.6;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const prog=(t,s,d)=>cl((t-s)/d);
const rows=(s,n=6)=>String(s||"").split("\n").map(x=>x.trim()).filter(Boolean).slice(0,n);
// "Drehen 1.200 €" → Name, Wert, Einheit. Ohne Zahl am Ende bleibt v leer
const pair=s=>{const k=s.match(/^(.*?)[\s:]+(\d[\d.,]*)\s*(%|€)?$/);return k?{k:k[1],v:parseFloat(k[2].replace(/\.(?=\d{3}(\D|$))/g,"").replace(",","."))||0,e:k[3]||""}:{k:s,v:null,e:""}};
const de=n=>n.toLocaleString("de-DE",{maximumFractionDigits:n%1?1:0});
const lum=h=>{const n=parseInt(h.slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)};
const con=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const on=h=>con(h,"#ffffff")>=con(h,"#12101a")?"#ffffff":"#12101a";

function lines(c,text,max){const res=[];for(const para of String(text||"").split("\n")){let l="";for(const w of para.split(/\s+/).filter(Boolean)){const n=l?l+" "+w:w;if(c.measureText(n).width>max&&l){res.push(l);l=w}else l=n}if(l)res.push(l)}return res}
function fit(c,text,maxW,maxH,font,wt,start,lh=1.06){let s=start,ls;for(;s>start*.25;s-=start*.03){c.font=`${wt} ${s}px ${font}`;ls=lines(c,text,maxW);if(ls.length*s*lh<=maxH&&ls.every(l=>c.measureText(l).width<=maxW))break}return{s,ls:ls||[],lh:s*lh}}
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,Math.max(0,w),h,Math.min(r,h/2,Math.max(0,w)/2));c.fill()}

function draw(c,W,H,t,spec,P){
 const D=spec.dur,u=Math.min(W,H)/1080,f=`"${P.font}","Schibsted Grotesk",sans-serif`,wt=/Anton|Archivo Black/.test(P.font)?400:/Bricolage/.test(P.font)?700:800;
 const ok=(b,p)=>con(b,p)>=4.5?p:on(b);const bg=spec.bg==="green"?"#00ff00":spec.bg==="accent"?P.accent:P.main;
 const key=spec.bg==="green",ink=key?"#ffffff":spec.bg==="accent"?ok(bg,P.main):on(bg),hi=spec.bg==="accent"?P.main:P.accent,hiInk=ok(hi,hi===P.main?P.accent:P.main);
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.fillStyle=bg;c.fillRect(0,0,W,H);
 const tall=H>W*1.3,M=90*u,x0=M,maxW=W-2*M-(tall?60*u:0),top=tall?H*.16:M,bot=tall?H*.24:M,safeH=H-top-bot;
 const ex=spec.tpl==="ende"?0:out((t-(D-.35))/.35);
 c.textBaseline="alphabetic";c.textAlign="left";c.lineJoin="round";
 // Auf Greenscreen bekommt Schrift eine dunkle Kontur, damit sie auf jedem Video lesbar bleibt
 const txt=(s,x,y,size,col)=>{if(key){c.strokeStyle="#12101a";c.lineWidth=size*.14;c.strokeText(s,x,y)}c.fillStyle=col;c.fillText(s,x,y)};
 c.save();c.translate(-ex*W*1.05,0);
 if(spec.tpl==="hook"){
  const F=fit(c,spec.text,maxW,safeH*.8,f,wt,(tall?190:170)*u),h=F.ls.length*F.lh,y0=top+(safeH-h)/2+F.s*.82;
  const mark=(spec.mark||"").trim().toLowerCase();let i=0;const sp=c.measureText(" ").width,n=spec.text.split(/\s+/).length,st=Math.min(.12,1.2/Math.max(1,n));
  F.ls.forEach((l,li)=>{let x=x0;for(const w of l.split(" ")){const ww=c.measureText(w).width,p=back(prog(t,.08+i*st,.34)),y=y0+li*F.lh,clean=w.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
   const m=mark&&mark.split(/\s+/).includes(clean);
   if(p>0){c.save();c.globalAlpha=cl(p*1.6);c.translate(x+ww/2,y-F.s*.35+(1-p)*F.s*.7);c.scale(.8+.2*p,.8+.2*p);c.translate(-(x+ww/2),-(y-F.s*.35));
    if(m){const q=out(prog(t,.25+n*st,.4));c.fillStyle=hi;rr(c,x-F.s*.12,y-F.s*.86,(ww+F.s*.24)*q,F.s*1.06,F.s*.12);txt(w,x,y,F.s,q>.5?hiInk:ink)}else txt(w,x,y,F.s,ink);c.restore()}
   x+=ww+sp;i++}});
 }
 const cx=x0+maxW/2,cy=top+safeH/2,soft=key?"#12101a":ink,softA=key?1:.15;
 const head=(F,y)=>{const p=out(prog(t,.05,.45));c.save();c.globalAlpha=p;c.font=`${wt} ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,x0-(1-p)*120*u,y+F.s*.82+i*F.lh,F.s,ink));c.restore();return y+F.ls.length*F.lh};
 const mid=(F,y,w=wt)=>{c.textAlign="center";c.font=`${w} ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,cx,y+F.s*.82+i*F.lh,F.s,ink));c.textAlign="left"};
 const arc=(r,a,col,al)=>{if(a<=0)return;c.save();c.globalAlpha*=al;c.strokeStyle=col;c.lineWidth=r*.14;c.lineCap="round";c.beginPath();c.arc(cx,0,r,-Math.PI/2,-Math.PI/2+Math.PI*2*a);c.stroke();c.restore()};
 if(spec.tpl==="wort"){
  const L=String(spec.text||"").split(/\s+/).filter(Boolean),n=L.length||1,st=(D-.5)/n,i=Math.min(n-1,Math.floor(t/st)),w=L[i]||"",clean=x=>x.toLowerCase().replace(/[^\p{L}\p{N}]/gu,""),m=clean(w)&&String(spec.mark||"").split(/\s+/).map(clean).includes(clean(w));
  const F=fit(c,w,maxW-60*u,safeH*.5,f,wt,300*u),p=back(prog(t-i*st,0,Math.min(.2,st*.6))),ww=c.measureText(w).width;c.save();c.translate(cx,cy);c.scale(.7+.3*p,.7+.3*p);c.textAlign="center";if(m){c.fillStyle=hi;rr(c,-ww/2-F.s*.16,-F.s*.62,ww+F.s*.32,F.s*1.2,F.s*.14)}if(m){c.fillStyle=hiInk;c.fillText(w,0,F.s*.28)}else txt(w,0,F.s*.28,F.s,ink);c.restore();
 }
 if(spec.tpl==="tippen"){
  const F=fit(c,spec.text,maxW-30*u,safeH*.8,f,wt,150*u,1.14),T=F.ls.map(l=>[...l]),all=T.reduce((a,l)=>a+l.length,0);let n=Math.floor(all*prog(t,.2,Math.max(.5,D-1.8)));const run=n<all,y0=top+(safeH-F.ls.length*F.lh)/2+F.s*.82;let cxx=x0,cyy=y0;
  T.forEach((l,i)=>{if(n<=0&&i)return;const k=l.slice(0,n).join("");n-=l.length;txt(k,x0,y0+i*F.lh,F.s,ink);cxx=x0+c.measureText(k).width;cyy=y0+i*F.lh});if(run||Math.floor(t*2.5)%2===0){c.fillStyle=hi;rr(c,cxx+F.s*.08,cyy-F.s*.78,F.s*.09,F.s*.95,F.s*.03)}
 }
 if(spec.tpl==="marker"){
  const F=fit(c,spec.text,maxW-40*u,safeH*.8,f,wt,135*u,1.3),n=F.ls.length||1,y0=top+(safeH-n*F.lh)/2+F.s*.95,st=Math.min(.45,(D-1.8)/n),p=out(prog(t,.05,.35));
  F.ls.forEach((l,i)=>{const y=y0+i*F.lh,x=x0+16*u,w=c.measureText(l).width+32*u,q=out(prog(t,.5+i*st,.5));c.save();c.globalAlpha=p;txt(l,x,y,F.s,ink);c.globalAlpha=1;if(q>0){c.beginPath();c.rect(x-16*u,y-F.s,w*q,F.s*1.4);c.clip();c.fillStyle=hi;rr(c,x-16*u,y-F.s*.9,w,F.s*1.18,F.s*.1);c.fillStyle=hiInk;c.fillText(l,x,y)}c.restore()});
 }
 if(spec.tpl==="zitat"){
  const F=fit(c,spec.text,maxW,safeH*.55,f,700,105*u,1.2),h=170*u+F.ls.length*F.lh+(spec.sub?130*u:0),y=top+(safeH-h)/2,q=back(prog(t,.05,.45));c.save();c.globalAlpha=cl(q*1.5);c.fillStyle=hi;c.font=`${wt} ${400*u*q}px ${f}`;c.fillText("“",x0-14*u,y+245*u);c.restore();c.font=`700 ${F.s}px ${f}`;
  const st=Math.min(.3,(D-2)/(F.ls.length||1));F.ls.forEach((l,i)=>{const p=out(prog(t,.35+i*st,.45));c.save();c.globalAlpha=p;txt(l,x0,y+170*u+F.s*.82+i*F.lh+(1-p)*40*u,F.s,ink);c.restore()});
  if(spec.sub){const p=out(prog(t,.6+F.ls.length*st,.45)),yy=y+170*u+F.ls.length*F.lh+85*u;c.fillStyle=hi;rr(c,x0,yy-22*u,90*u*p,10*u,5*u);c.save();c.globalAlpha=p;const G=fit(c,spec.sub,maxW-120*u,70*u,f,500,58*u);txt(G.ls[0]||"",x0+120*u,yy,G.s,ink);c.restore()}
 }
 if(spec.tpl==="ring"){
  const v=cl(pair("x "+(String(spec.num).match(/[\d.,]+/)?.[0]||"0")).v||0,0,100),p=out(prog(t,.15,1.5)),r=Math.min(300*u,safeH*.29),F=fit(c,spec.text,maxW,Math.min(260*u,safeH*.27),f,700,84*u,1.15),h=2*r+90*u+F.ls.length*F.lh,y=top+(safeH-h)/2;
  c.save();c.translate(0,y+r);arc(r,1,soft,softA);arc(r,v/100*p,hi,1);c.textAlign="center";const S=r*.62;c.font=`${wt} ${S}px ${f}`;txt(Math.round(v*p)+" %",cx,S*.35,S,ink);c.restore();c.save();c.globalAlpha=out(prog(t,.9,.5));mid(F,y+2*r+90*u,700);c.restore();
 }
 if(spec.tpl==="countdown"){
  const n=cl(parseInt(spec.num)||3,1,10),st=(D-1.3)/n,i=Math.floor(t/st);
  if(i<n){const k=t/st-i,r=Math.min(330*u,safeH*.4),q=back(prog(k*st,0,Math.min(.25,st*.5))),S=r*1.05*(.75+.25*q);c.save();c.translate(0,cy);arc(r,1,soft,softA);arc(r,1-k,hi,1);c.textAlign="center";c.font=`${wt} ${S}px ${f}`;txt(String(n-i),cx,S*.36,S,ink);c.restore()}
  else{const p=back(prog(t,n*st,.35)),F=fit(c,spec.text,maxW,safeH*.7,f,wt,210*u);c.save();c.globalAlpha=cl(p*1.6);c.translate(cx,cy);c.scale(.7+.3*p,.7+.3*p);c.translate(-cx,-cy);mid(F,cy-F.ls.length*F.lh/2);c.restore()}
 }
 if(spec.tpl==="balken"){
  const it=rows(spec.items).map(pair).filter(x=>x.v!=null),n=it.length||1,mx=Math.max(...it.map(x=>x.v),1e-9),F=fit(c,spec.text,maxW,safeH*.22,f,wt,130*u),B=safeH*(tall?.5:.45),h=F.ls.length*F.lh+60*u+B+110*u;let y=top+(safeH-h)/2;y=head(F,y)+60*u+B;const g=Math.min(40*u,maxW/n*.16),bw=(maxW-g*(n-1))/n;let best=it.findIndex(x=>x.v===mx);
  it.forEach((x,i)=>{const p=out(prog(t,.4+i*.15,.8));if(p<=0)return;const X=x0+i*(bw+g),b=Math.max(8*u,(B-90*u)*x.v/mx*p);c.save();c.fillStyle=i===best?hi:key?"#ffffff":ink;c.globalAlpha=i===best||key?1:.35;rr(c,X,y-b,bw,b,18*u);c.globalAlpha=1;c.textAlign="center";const V=fit(c,de(x.v)+(x.e?" "+x.e:""),bw*1.1,80*u,f,wt,72*u);c.font=`${wt} ${V.s}px ${f}`;txt(de(x.v%1?x.v*p:Math.round(x.v*p))+(x.e?" "+x.e:""),X+bw/2,y-b-24*u,V.s,ink);const G=fit(c,x.k,bw*1.06,100*u,f,700,48*u,1.1);G.ls.forEach((l,k)=>txt(l,X+bw/2,y+24*u+G.s*.82+k*G.lh,G.s,ink));c.restore()});
 }
 if(spec.tpl==="schritte"){
  const it=rows(spec.items),n=it.length||1,F=fit(c,spec.text,maxW,safeH*.25,f,wt,140*u),rowH=Math.min(safeH*.68/n,240*u),R=Math.min(rowH*.3,58*u),h=F.ls.length*F.lh+50*u+n*rowH;let y=top+(safeH-h)/2;y=head(F,y)+50*u;const st=Math.min(.8,(D-1.9)/n),X=x0+R;
  it.forEach((s,i)=>{const p=back(prog(t,.5+i*st,.4)),yy=y+i*rowH+rowH/2;if(p<=0)return;if(i<n-1){const q=out(prog(t,.75+i*st,st*.8));c.save();c.globalAlpha=key?1:.35;c.fillStyle=ink;if(q>0)c.fillRect(X-4*u,yy+R+10*u,8*u,(rowH-2*R-20*u)*q);c.restore()}
   c.save();c.globalAlpha=cl(p*1.5);c.fillStyle=hi;c.beginPath();c.arc(X,yy,R*Math.max(0,p),0,7);c.fill();c.textAlign="center";c.font=`${wt} ${R*1.05}px ${f}`;c.fillStyle=hiInk;c.fillText(String(i+1),X,yy+R*.37);c.textAlign="left";const G=fit(c,s,maxW-2*R-40*u,rowH*.86,f,700,70*u,1.12);G.ls.forEach((l,k)=>txt(l,x0+2*R+40*u+(1-p)*80*u,yy-(G.ls.length-1)*G.lh/2+G.s*.35+k*G.lh,G.s,ink));c.restore()});
 }
 if(spec.tpl==="vergleich"){
  const side=W>H,g=36*u,w=side?(maxW-g)/2:maxW,h=side?safeH*.8:(safeH-g)/2,y0=side?top+safeH*.1:top;
  [[spec.text,spec.items,.1,0],[spec.sub,spec.items2,D*.36,1]].forEach(([a,b,s,k])=>{const p=out(prog(t,s,.5));if(p<=0)return;const X=x0+(side?k*(w+g):0),Y=y0+(side?0:k*(h+g)),I=k?hiInk:ink;c.save();c.globalAlpha=p;c.translate((1-p)*(k?1:-1)*180*u,0);c.save();c.fillStyle=k?hi:soft;c.globalAlpha*=k?1:softA;rr(c,X,Y,w,h,44*u);c.restore();c.fillStyle=I;const A=fit(c,a,w-110*u,h*.2,f,700,58*u);A.ls.forEach((l,i)=>c.fillText(l,X+55*u,Y+60*u+A.s*.82+i*A.lh));const yy=Y+60*u+A.ls.length*A.lh+30*u,B=fit(c,b,w-110*u,Y+h-50*u-yy,f,wt,110*u,1.1);B.ls.forEach((l,i)=>c.fillText(l,X+55*u,yy+B.s*.82+i*B.lh));c.restore()});
 }
 if(spec.tpl==="chat"){
  const it=rows(spec.items,8).map(s=>({me:s[0]===">",x:s.replace(/^>\s*/,"")})),n=it.length||1,st=Math.min(1.1,(D-1.5)/n);let s=66*u,B,h;for(;;s*=.92){c.font=`500 ${s}px ${f}`;B=it.map(m=>{const L=lines(c,m.x,maxW*.78-s*1.3);return{...m,L,w:Math.max(0,...L.map(l=>c.measureText(l).width))+s*1.3,h:L.length*s*1.25+s*.95}});h=B.reduce((a,b)=>a+b.h+s*.45,-s*.45);if(h<=safeH||s<22*u)break}
  let y=top+(safeH-h)/2;B.forEach((b,i)=>{const p=back(prog(t,.15+i*st,.35)),X=b.me?x0+maxW-b.w:x0;if(p>0){c.save();c.globalAlpha=cl(p*1.6);const ox=b.me?X+b.w:X;c.translate(ox,y+b.h);c.scale(.6+.4*p,.6+.4*p);c.translate(-ox,-(y+b.h));c.fillStyle=b.me?hi:ink;rr(c,X,y,b.w,b.h,s*.8);c.fillStyle=b.me?hiInk:on(ink);b.L.forEach((l,k)=>c.fillText(l,X+s*.65,y+s*.48+s*.95+k*s*1.25));c.restore()}y+=b.h+s*.45});
 }
 if(spec.tpl==="umfrage"){
  const it=rows(spec.items,4).map(pair),n=it.length||1,F=fit(c,spec.text,maxW,safeH*.4,f,wt,135*u),rowH=Math.min(170*u,safeH*.5/n),h=F.ls.length*F.lh+60*u+n*rowH;let y=top+(safeH-h)/2;y=head(F,y)+60*u;const b=rowH*.8;
  it.forEach((x,i)=>{const p=back(prog(t,.5+i*.2,.4)),yy=y+i*rowH,q=x.v==null?0:out(prog(t,D*.38,.9))*cl(x.v/100);if(p<=0)return;c.save();c.globalAlpha=cl(p*1.5);c.translate(0,(1-p)*60*u);c.save();c.globalAlpha*=softA;c.fillStyle=soft;rr(c,x0,yy,maxW,b,b*.3);c.restore();
   const pc=x.v==null?"":Math.round(cl(x.v,0,100)*prog(t,D*.38,.9))+" %",G=fit(c,x.k,maxW*.68,b*.8,f,700,62*u,1.05),lab=()=>{c.font=`700 ${G.s}px ${f}`;G.ls.forEach((l,k)=>c.fillText(l,x0+40*u,yy+b/2-(G.ls.length-1)*G.lh/2+G.s*.35+k*G.lh));if(q>0){c.textAlign="right";c.font=`${wt} ${56*u}px ${f}`;c.fillText(pc,x0+maxW-36*u,yy+b/2+20*u);c.textAlign="left"}};
   c.fillStyle=ink;lab();if(q>0){c.beginPath();c.rect(x0,yy,maxW*q,b);c.clip();c.fillStyle=hi;rr(c,x0,yy,maxW,b,b*.3);c.fillStyle=hiInk;lab()}c.restore()});
 }
 if(spec.tpl==="suche"){
  const it=rows(spec.items,4),b=150*u,p=back(prog(t,.05,.4)),n=[...String(spec.text||"")],k=Math.floor(n.length*prog(t,.45,Math.max(.4,D*.4))),F=fit(c,spec.text||" ",maxW-210*u,b*.55,f,500,66*u),done=k>=n.length,h=b+(it.length?30*u+it.length*110*u:0),y=top+(safeH-h)/2,D2="#16131f";
  c.save();c.globalAlpha=cl(p*1.5);const card=(Y,hh,r)=>{c.fillStyle="#ffffff";rr(c,x0,Y,maxW,hh,r);c.strokeStyle="#16131f33";c.lineWidth=4*u;c.stroke()};card(y,b,b/2);c.strokeStyle=D2;c.lineWidth=9*u;c.lineCap="round";c.beginPath();c.arc(x0+78*u,y+b/2-6*u,24*u,0,7);c.moveTo(x0+96*u,y+b/2+12*u);c.lineTo(x0+114*u,y+b/2+30*u);c.stroke();
  // Die Leiste ist einzeilig: Text, der nicht passt, wird kleiner statt umbrochen
  const one=String(spec.text||"");c.font=`500 ${F.s}px ${f}`;const S=Math.min(F.s,F.s*(maxW-210*u)/Math.max(1,c.measureText(one).width));c.font=`500 ${S}px ${f}`;c.fillStyle=D2;const now=n.slice(0,k).join("");c.fillText(now,x0+145*u,y+b/2+S*.35);if(!done||Math.floor(t*2.5)%2===0)c.fillRect(x0+145*u+c.measureText(now).width+6*u,y+b/2-S*.5,5*u,S);c.restore();
  if(it.length){const q=out(prog(t,.55+D*.4,.4)),Y=y+b+30*u;if(q>0){c.save();c.globalAlpha=q;c.translate(0,(1-q)*-30*u);card(Y,it.length*110*u,44*u);c.fillStyle=D2;it.forEach((s,i)=>{c.font=`700 ${50*u}px ${f}`;const z=Math.min(50*u,50*u*(maxW-120*u)/Math.max(1,c.measureText(s).width));c.font=`700 ${z}px ${f}`;c.fillText(s,x0+60*u,Y+i*110*u+72*u)});c.restore()}}
 }
 if(spec.tpl==="laufband"){
  const S=(tall?130:120)*u,p=out(prog(t,.05,.5));[[spec.text,hi,hiInk,-1,-S*.92],[spec.sub,key?"#ffffff":ink,key?"#12101a":on(ink),1,S*.92]].forEach(([s,bgc,col,dir,dy])=>{if(!String(s||"").trim())return;c.save();c.translate(W/2,H/2+dy+dir*(1-p)*H*.6);c.rotate(-.07);c.fillStyle=bgc;c.fillRect(-W*1.2,-S*.8,W*2.4,S*1.6);c.font=`${wt} ${S}px ${f}`;c.fillStyle=col;const one=s.trim()+"  •  ",tw=c.measureText(one).width,off=(t*220*u)%tw;for(let x=-W*1.2-tw+(dir<0?-off:off);x<W*1.2;x+=tw)c.fillText(one,x,S*.35);c.restore()});
 }
 if(spec.tpl==="bauch"){
  const s=(tall?74:66)*u,s2=s*.6;c.font=`${wt} ${s}px ${f}`;let w1=c.measureText(spec.text||"").width;c.font=`500 ${s2}px ${f}`;const w2=c.measureText(spec.sub||"").width;
  const k=Math.min(1,(maxW-2*s*.5)/Math.max(w1,w2,1)),S=s*k,S2=s2*k;w1*=k;const y=H-bot-S*2.4,p=out(prog(t,.1,.45)),q=out(prog(t,.3,.45));
  c.fillStyle=hi;rr(c,x0,y,(w1+S)*p,S*1.45,S*.18);c.save();c.beginPath();c.rect(x0,y,(w1+S)*p,S*1.45);c.clip();c.font=`${wt} ${S}px ${f}`;c.fillStyle=hiInk;c.fillText(spec.text||"",x0+S*.5,y+S*1.08);c.restore();
  if(spec.sub){c.fillStyle=P.main;rr(c,x0,y+S*1.55,(w2*k+S)*q,S2*1.6,S*.14);c.save();c.beginPath();c.rect(x0,y+S*1.55,(w2*k+S)*q,S2*1.6);c.clip();c.font=`500 ${S2}px ${f}`;c.fillStyle=on(P.main);c.fillText(spec.sub,x0+S*.5,y+S*1.55+S2*1.13);c.restore()}
 }
 if(spec.tpl==="zahl"){
  const raw=String(spec.num||"0").replace(/\s/g,""),dec=(raw.split(",")[1]||"").length,val=parseFloat(raw.replace(/\./g,"").replace(",","."))||0,p=out(prog(t,.15,1.5));
  const s=(val*p).toLocaleString("de-DE",{minimumFractionDigits:dec,maximumFractionDigits:dec}),full=val.toLocaleString("de-DE",{minimumFractionDigits:dec,maximumFractionDigits:dec});
  let S=430*u;c.font=`${wt} ${S}px ${f}`;S=Math.min(S,S*maxW/c.measureText(full).width);const F=(c.font=`500 ${70*u}px ${f}`,fit(c,spec.text,maxW,220*u,f,500,70*u,1.2)),h=S*.8+100*u+F.ls.length*F.lh+110*u,y=top+(safeH-h)/2+S*.78;
  c.font=`${wt} ${S}px ${f}`;txt(s,x0-S*.03,y,S,ink);
  c.fillStyle=hi;rr(c,x0,y+42*u,maxW*p,26*u,13*u);
  c.globalAlpha=out(prog(t,.5,.5));c.font=`${wt} ${96*u}px ${f}`;txt(spec.unit||"",x0,y+170*u,96*u,ink);c.globalAlpha=out(prog(t,1,.5));c.font=`500 ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,x0,y+260*u+i*F.lh,F.s,ink));c.globalAlpha=1;
 }
 if(spec.tpl==="liste"){
  const it=String(spec.items||"").split("\n").map(s=>s.trim()).filter(Boolean).slice(0,6),F=fit(c,spec.text,maxW,safeH*.3,f,wt,150*u),n=it.length||1,rowH=Math.min(safeH*.62/n,230*u),box=Math.min(rowH*.62,96*u);
  const h=F.ls.length*F.lh+50*u+n*rowH;let y=top+(safeH-h)/2;const p0=out(prog(t,.05,.45));c.globalAlpha=p0;c.font=`${wt} ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,x0-(1-p0)*120*u,y+F.s*.82+i*F.lh,F.s,ink));c.globalAlpha=1;y+=F.ls.length*F.lh+50*u;
  const st=Math.min(.65,(D-1.9)/n);
  it.forEach((s,i)=>{const p=back(prog(t,.55+i*st,.4));if(p<=0)return;const cy=y+i*rowH+rowH/2;c.save();c.globalAlpha=cl(p*1.5);c.translate((1-p)*200*u,0);c.fillStyle=hi;rr(c,x0,cy-box/2,box,box,box*.24);
   const q=out(prog(t,.75+i*st,.3));c.strokeStyle=hiInk;c.lineWidth=box*.13;c.lineCap="round";c.beginPath();c.moveTo(x0+box*.25,cy+box*.03);c.lineTo(x0+box*(.25+.18*cl(q*2)),cy+box*(.03+.18*cl(q*2)));if(q>.5)c.lineTo(x0+box*(.43+.33*(q*2-1)),cy+box*(.21-.4*(q*2-1)));c.stroke();
   const G=fit(c,s,maxW-box-40*u,rowH*.92,f,700,72*u,1.12);c.font=`700 ${G.s}px ${f}`;G.ls.forEach((l,k)=>txt(l,x0+box+40*u,cy-(G.ls.length-1)*G.lh/2+G.s*.35+k*G.lh,G.s,ink));c.restore()});
 }
 if(spec.tpl==="mythos"){
  const h2=safeH/2,p=out(prog(t,.05,.4)),q=out(prog(t,D*.42,.45));
  const block=(lab,s,y,pr,col,ci,strike)=>{if(pr<=0)return;c.save();c.globalAlpha=cl(pr*1.4);c.translate((1-pr)*-160*u,0);const L=54*u;c.font=`${wt} ${L}px ${f}`;const lw=c.measureText(lab).width;c.fillStyle=col;rr(c,x0,y,lw+L*1.1,L*1.55,L*.3);c.fillStyle=ci;c.fillText(lab,x0+L*.55,y+L*1.12);
   const F=fit(c,s,maxW,h2-L*2.6,f,wt,112*u);c.font=`${wt} ${F.s}px ${f}`;F.ls.forEach((l,i)=>{const yy=y+L*2.1+F.s*.85+i*F.lh;txt(l,x0,yy,F.s,ink);if(strike){const k=out(prog(t,D*.42+i*.08,.3));c.fillStyle=hi;if(k>0)rr(c,x0-10*u,yy-F.s*.38,(c.measureText(l).width+20*u)*k,F.s*.13,F.s*.06)}});c.restore()};
  block("Mythos",spec.text,top,p,ink,on(ink),true);block("Fakt",spec.sub,top+h2,q,hi,hiInk,false);
 }
 if(spec.tpl==="wertung"){
  const it=String(spec.items||"").split("\n").map(s=>{const k=s.match(/^(.*?)[\s:]+(\d+(?:[.,]\d)?)\s*$/);return k&&{k:k[1],v:cl(parseFloat(k[2].replace(",",".")),0,10)}}).filter(Boolean).slice(0,6),n=it.length||1,avg=it.reduce((a,x)=>a+x.v,0)/n;
  const F=fit(c,spec.text,maxW,safeH*.2,f,wt,130*u),rowH=Math.min(150*u,(safeH-F.ls.length*F.lh-300*u)/n),h=F.ls.length*F.lh+40*u+n*rowH+250*u;let y=top+Math.max(0,(safeH-h)/2);const p0=out(prog(t,.05,.4));c.globalAlpha=p0;c.font=`${wt} ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,x0,y+F.s*.82+i*F.lh,F.s,ink));c.globalAlpha=1;y+=F.ls.length*F.lh+40*u;
  const S=Math.min(56*u,rowH*.42),st=Math.min(.45,(D-2.4)/n);it.forEach((x,i)=>{const p=out(prog(t,.4+i*st,.6));if(p<=0)return;const yy=y+i*rowH;c.globalAlpha=cl(p*2);c.font=`700 ${S}px ${f}`;txt(x.k,x0,yy+S,S,ink);const s=(x.v*p).toLocaleString("de-DE",{maximumFractionDigits:x.v%1?1:0}),w=c.measureText(s).width;txt(s,x0+maxW-w,yy+S,S,ink);c.globalAlpha=.25;c.fillStyle=ink;rr(c,x0,yy+S*1.3,maxW,S*.36,S);c.globalAlpha=1;c.fillStyle=hi;rr(c,x0,yy+S*1.3,maxW*x.v/10*p,S*.36,S)});
  const p=back(prog(t,.6+n*st,.45));if(p>0){const B=200*u,yy=y+n*rowH+30*u;c.save();c.globalAlpha=cl(p*1.5);c.translate(x0,yy+B/2);c.scale(p,p);c.translate(0,-B/2);const s=avg.toLocaleString("de-DE",{minimumFractionDigits:1,maximumFractionDigits:1});c.font=`${wt} ${B*.72}px ${f}`;const w=c.measureText(s).width;c.fillStyle=hi;rr(c,0,0,w+B*.5,B,B*.2);c.fillStyle=hiInk;c.fillText(s,B*.25,B*.76);c.font=`700 ${S}px ${f}`;txt("von 10",w+B*.7,B*.66,S,ink);c.restore()}
 }
 if(spec.tpl==="ende"){
  // Logo springt auf, dann Text, dann Handle. Ohne Logo beginnt es mit dem Text
  const I=P.logo?.img,F=fit(c,spec.text,maxW,300*u,f,wt,130*u),cx=W/2;c.textAlign="center";let lw=0,lh=0;if(I){const r=(I.naturalWidth||1)/(I.naturalHeight||1);lh=Math.min(420*u,safeH*.45);lw=lh*r;if(lw>maxW*.9){lw=maxW*.9;lh=lw/r}}
  const h=(I?lh+70*u:0)+F.ls.length*F.lh+(spec.sub?140*u:0);let y=top+(safeH-h)/2;
  if(I){const p=back(prog(t,.1,.55));if(p>0){c.save();c.globalAlpha=cl(p*1.6);c.translate(cx,y+lh/2);c.scale(.6+.4*p,.6+.4*p);c.drawImage(I,-lw/2,-lh/2,lw,lh);c.restore()}y+=lh+70*u}
  const s0=I?.7:.15,p=back(prog(t,s0,.45));c.save();c.globalAlpha=cl(p*1.4);c.translate(0,(1-p)*90*u);c.font=`${wt} ${F.s}px ${f}`;F.ls.forEach((l,i)=>txt(l,cx,y+F.s*.85+i*F.lh,F.s,ink));c.restore();
  if(spec.sub){const q=out(prog(t,s0+.35,.45)),S=62*u;c.font=`700 ${S}px ${f}`;const w=c.measureText(spec.sub).width+S*1.4,yy=y+F.ls.length*F.lh+44*u;c.save();c.beginPath();c.rect(cx-w/2*q,yy,w*q,S*1.7);c.clip();c.fillStyle=hi;rr(c,cx-w/2,yy,w,S*1.7,S);c.fillStyle=hiInk;c.fillText(spec.sub,cx,yy+S*1.2);c.restore()}
 }
 c.restore();
}
// Ohne KI: welche Vorlagen passen zu diesem Post, schon mit seinem Text gefüllt
function suggest(p){const strip=s=>String(s||"").replace(/(^|\s)[#@]\S+/g," ").replace(/\s+/g," ").trim(),T=strip(p.hook)||strip(p.title)||strip(p.caption),B=(p.beats||[]).map(b=>strip(b.x)),L=[];
 const kurz=s=>{const a=s.split(/(?<=[.!?])\s/)[0];return a.length<=60?a:a.slice(0,60).replace(/\s+\S*$/,"")+" …"},add=(tpl,vals,why)=>{if(!L.some(x=>x.tpl===tpl))L.push({tpl,vals,why})};
 const body=(B.length>2?B.slice(1,-1):B).filter(Boolean),items=body.slice(0,5).map(kurz).join("\n"),sen=[T,...B].flatMap(s=>s.split(/(?<=[.!?])\s/)).filter(Boolean),title=kurz(strip(p.title)||T);
 if(T)add("hook",{text:T,mark:p.mark||""},"Dein erster Satz als Titel");
 if(p.m==="mythos"&&body.length)add("mythos",{text:T,sub:kurz(body[1]||body[0])},"Passt zum Format Mythos und Fakt");
 for(const s of sen){const n=s.match(/(?<![\d.,])(\d[\d.]*(?:,\d+)?)\s*(%|€|\p{L}+)?/u);if(!n||/^(19|20)\d\d$/.test(n[1]))continue;const num=n[1].replace(/\.$/,""),un=n[2]||"";/^(%|prozent)$/i.test(un)&&parseFloat(num)<=100?add("ring",{num,text:kurz(s)},"In deinem Text steht ein Anteil"):add("zahl",{num,unit:un,text:kurz(s)},"In deinem Text steht eine Zahl");break}
 if(body.length>1)add(...(/schritt/i.test((p.beats||[]).map(b=>b.k).join(" "))?["schritte",{text:title,items},"Deine Teile als Anleitung"]:["liste",{text:title,items},"Deine Teile als Liste"]));
 const st=sen.map(s=>s.match(/^(.{3,60}?)\s+statt\s+(.{3,60}?)[.!?]?$/i)).find(Boolean);if(st)add("vergleich",{text:"Statt",items:st[2],sub:"Besser",items2:st[1]},"Du stellst zwei Dinge gegenüber");
 const zi=[T,...B].join("\n").match(/[„“"]([^„“”"\n]{12,160})[“”"]/);if(zi)add("zitat",{text:zi[1],sub:""},"In deinem Text steht ein Zitat");
 const fr=sen.find(s=>s.endsWith("?"));if(fr)/^(was|wie|wer|wo|wann|warum|wieso|welche|wor|wof)/i.test(fr)?fr.length<=34&&add("suche",{text:fr.replace(/\?$/,"").toLowerCase(),items:""},"Deine Frage, wie man sie sucht"):add("umfrage",{text:fr,items:"Ja\nNein"},"Deine Frage als Umfrage");
 if(T){if(T.split(" ").length<=14)add("wort",{text:T,mark:p.mark||""},"Kurzer Satz, wirkt auch ohne Ton");add("marker",{text:kurz(T)},"Als Merksatz angestrichen");add("tippen",{text:T},"Baut Spannung auf")}
 add("ende",{sub:p.handle||""},"Schließt jedes Video ab");
 return L.sort((a,b)=>(b.tpl===p.m)-(a.tpl===p.m)).slice(0,8)}
// Eine Karussell-Folie (1080 × 1350). Erste Folie: Titel, letzte: Aufforderung, dazwischen je ein Gedanke
function slide(c,W,H,s,P){const u=W/1080,f=`"${P.font}","Schibsted Grotesk",sans-serif`,wt=/Anton|Archivo Black/.test(P.font)?400:/Bricolage/.test(P.font)?700:800,first=s.i===0,last=s.i===s.n-1&&s.n>1,bg=first?P.main:last?P.accent:"#ffffff",ink=first?on(bg):last?(con(bg,P.main)>=4.5?P.main:on(bg)):con(P.main,"#ffffff")>=4.5?P.main:"#16131f",M=96*u;
 c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.fillStyle=bg;c.fillRect(0,0,W,H);c.textAlign="left";c.textBaseline="alphabetic";
 for(let i=0;i<s.n;i++){const w=(W-2*M-(s.n-1)*10*u)/s.n;c.fillStyle=i<=s.i?(first?P.accent:ink):ink;c.globalAlpha=i<=s.i?1:.2;c.beginPath();c.roundRect(M+i*(w+10*u),M*.72,w,10*u,5*u);c.fill()}c.globalAlpha=1;
 const big=first||last,F=fit(c,s.x||"",W-2*M,H*(big?.62:.56),f,big?wt:700,(big?150:84)*u,big?1.06:1.22);let y=big?(H-F.ls.length*F.lh)/2+F.s*.82:H*.3;
 if(!big&&s.k){c.font=`${wt} ${64*u}px ${f}`;const w=c.measureText(s.k).width;c.fillStyle=P.accent;c.beginPath();c.roundRect(M-14*u,H*.155,w+44*u,92*u,16*u);c.fill();c.fillStyle=con(P.accent,P.main)>=4.5?P.main:on(P.accent);c.fillText(s.k,M+8*u,H*.155+67*u);y=H*.155+92*u+70*u+F.s*.8}
 c.fillStyle=ink;c.font=`${big?wt:700} ${F.s}px ${f}`;F.ls.forEach((l,i)=>c.fillText(l,M,y+i*F.lh));
 c.font=`700 ${36*u}px ${f}`;c.fillText(s.name||"",M,H-M*.8);if(!last){c.strokeStyle=ink;c.lineWidth=8*u;c.lineCap="round";c.lineJoin="round";c.beginPath();const x=W-M,yy=H-M*.92;c.moveTo(x-70*u,yy);c.lineTo(x,yy);c.moveTo(x-26*u,yy-26*u);c.lineTo(x,yy);c.lineTo(x-26*u,yy+26*u);c.stroke()}}
function guides(c,W,H){if(H<=W*1.3)return;c.save();c.fillStyle="rgba(255,0,60,.22)";c.fillRect(0,0,W,H*.13);c.fillRect(0,H*.79,W,H*.21);c.fillRect(W*.88,H*.45,W*.12,H*.34);c.restore()}

// Kleiner MP4-Schreiber: eine H.264-Spur, Index vorn
function mp4(samples,avcC,W,H,fps){
 const u32=n=>[n>>>24&255,n>>>16&255,n>>>8&255,n&255],u16=n=>[n>>8&255,n&255],str=s=>[...s].map(x=>x.charCodeAt(0)),Z=n=>Array(n).fill(0);
 const box=(t,...p)=>{const b=p.flat();return[...u32(b.length+8),...str(t),...b]},full=(t,v,fl,...p)=>box(t,[v,0,0,fl],...p);
 const ts=fps*512,n=samples.length,dur=n*512,mat=[...u32(65536),...Z(12),...u32(65536),...Z(12),...u32(0x40000000)];
 const build=off=>box("moov",full("mvhd",0,0,Z(8),u32(ts),u32(dur),u32(65536),u16(256),Z(10),mat,Z(24),u32(2)),
  box("trak",full("tkhd",0,3,Z(8),u32(1),Z(4),u32(dur),Z(8),Z(8),mat,u32(W*65536),u32(H*65536)),
   box("mdia",full("mdhd",0,0,Z(8),u32(ts),u32(dur),u16(0x55c4),Z(2)),full("hdlr",0,0,Z(4),str("vide"),Z(12),str("Video"),[0]),
    box("minf",full("vmhd",0,1,Z(8)),box("dinf",full("dref",0,0,u32(1),full("url ",0,1))),
     box("stbl",full("stsd",0,0,u32(1),box("avc1",Z(6),u16(1),Z(16),u16(W),u16(H),u32(0x480000),u32(0x480000),Z(4),u16(1),Z(32),u16(24),[255,255],box("avcC",[...avcC]),box("colr",str("nclx"),u16(1),u16(1),u16(1),[0]))),
      full("stts",0,0,u32(1),u32(n),u32(512)),full("stss",0,0,u32(samples.filter(s=>s.key).length),samples.flatMap((s,i)=>s.key?u32(i+1):[])),
      full("stsc",0,0,u32(1),u32(1),u32(n),u32(1)),full("stsz",0,0,u32(0),u32(n),samples.flatMap(s=>u32(s.data.length))),full("stco",0,0,u32(1),u32(off)))))));
 const ftyp=box("ftyp",str("isom"),u32(512),str("isomiso2avc1mp41")),size=samples.reduce((a,s)=>a+s.data.length,0),moov=build(ftyp.length+build(0).length+8);
 return new Blob([new Uint8Array(ftyp),new Uint8Array(moov),new Uint8Array([...u32(size+8),...str("mdat")]),...samples.map(s=>s.data)],{type:"video/mp4"});
}
async function render(spec,P,onp=()=>{},stop=()=>false){
 const[W,H]=FORMATS[spec.format],fps=30,n=Math.round(spec.dur*fps),cv=document.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d");await fonts(P);
 if(window.VideoEncoder){
  let cfg=null;for(const codec of["avc1.640028","avc1.4d0028","avc1.42e028"]){const k={codec,width:W,height:H,bitrate:12e6,framerate:fps,avc:{format:"avc"}};const s=await VideoEncoder.isConfigSupported(k).catch(()=>null);if(s?.supported){cfg=k;break}}
  if(cfg){const S=[];let desc=null,err=null;const enc=new VideoEncoder({output(ch,m){if(m?.decoderConfig?.description){const d=m.decoderConfig.description;desc=new Uint8Array(ArrayBuffer.isView(d)?d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength):d)}const b=new Uint8Array(ch.byteLength);ch.copyTo(b);S.push({data:b,key:ch.type==="key"})},error(e){err=e}});enc.configure(cfg);
   for(let i=0;i<n;i++){if(stop()){enc.close();return null}if(err)throw err;draw(c,W,H,i/fps,spec,P);const fr=new VideoFrame(cv,{timestamp:i*1e6/fps,duration:1e6/fps});enc.encode(fr,{keyFrame:i%30===0});fr.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,4));if(i%5===0){onp(i/n);await new Promise(r=>setTimeout(r))}}
   await enc.flush();enc.close();if(err)throw err;if(desc)return{blob:mp4(S,desc,W,H,fps),ext:"mp4"}}
 }
 const mime=["video/mp4;codecs=avc1.640028","video/mp4","video/webm;codecs=vp9","video/webm"].find(m=>window.MediaRecorder?.isTypeSupported(m));if(!mime)throw new Error("Dieser Browser kann kein Video speichern");
 const rec=new MediaRecorder(cv.captureStream(fps),{mimeType:mime,videoBitsPerSecond:12e6}),ch=[];rec.ondataavailable=e=>e.data.size&&ch.push(e.data);const done=new Promise(r=>rec.onstop=r);draw(c,W,H,0,spec,P);rec.start();const t0=performance.now();
 await new Promise(r=>{const f=()=>{const t=(performance.now()-t0)/1e3;if(stop()||t>=spec.dur)return r();draw(c,W,H,t,spec,P);onp(t/spec.dur);requestAnimationFrame(f)};f()});rec.stop();await done;if(stop())return null;return{blob:new Blob(ch,{type:mime.split(";")[0]}),ext:mime.includes("mp4")?"mp4":"webm"};
}
async function fonts(P){try{await Promise.all([400,500,700,800].map(w=>document.fonts.load(`${w} 40px "${P.font}"`,"Aäßł")))}catch{}}
return{FORMATS,TPL,CATS,suggest,draw,slide,guides,render,fonts,on,con};
})();
