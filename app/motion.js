// Motion-Vorlagen: jede zeichnet ein Bild für den Zeitpunkt t (Sekunden) auf ein Canvas.
// Export läuft Bild für Bild über WebCodecs in eine normale MP4-Datei; ohne WebCodecs wird in Echtzeit aufgenommen.
window.Motion=(()=>{
const FORMATS={"9:16":[1080,1920],"1:1":[1080,1080],"16:9":[1920,1080]};
const TPL={
 hook:{name:"Hook-Titel",dur:3.5,fields:[["text","Text","textarea","Das macht jeder falsch"],["mark","Hervorgehobenes Wort","input","falsch"]]},
 bauch:{name:"Bauchbinde",dur:4,bg:"green",fields:[["text","Name","input",""],["sub","Zusatz","input",""]]},
 zahl:{name:"Zahl",dur:3.5,fields:[["num","Zahl","input","30"],["unit","Einheit","input","Tage"],["text","Text dazu","input",""]]},
 liste:{name:"Liste",dur:5,fields:[["text","Titel","input","3 Dinge"],["items","Punkte, einer pro Zeile","textarea",""]]},
 mythos:{name:"Mythos / Fakt",dur:5,fields:[["text","Mythos","textarea",""],["sub","Fakt","textarea",""]]},
 wertung:{name:"Wertung",dur:5,fields:[["text","Titel","input","Der Test"],["items","Kategorie und Punkte von 10, eine pro Zeile","textarea","Qualität 8\nPreis 6\nBedienung 9"]]},
 ende:{name:"Endkarte",dur:4,fields:[["text","Aufforderung","input","Folge für mehr"],["sub","Name oder Handle","input",""]]}
};
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const out=x=>1-Math.pow(1-cl(x),4);
const back=x=>{x=cl(x);const c=1.6;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const prog=(t,s,d)=>cl((t-s)/d);
const lum=h=>{const n=parseInt(h.slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)};
const con=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const on=h=>con(h,"#ffffff")>=con(h,"#12101a")?"#ffffff":"#12101a";

function lines(c,text,max){const res=[];for(const para of String(text||"").split("\n")){let l="";for(const w of para.split(/\s+/).filter(Boolean)){const n=l?l+" "+w:w;if(c.measureText(n).width>max&&l){res.push(l);l=w}else l=n}if(l)res.push(l)}return res}
function fit(c,text,maxW,maxH,font,wt,start,lh=1.06){let s=start,ls;for(;s>start*.25;s-=start*.03){c.font=`${wt} ${s}px ${font}`;ls=lines(c,text,maxW);if(ls.length*s*lh<=maxH&&ls.every(l=>c.measureText(l).width<=maxW))break}return{s,ls:ls||[],lh:s*lh}}
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,Math.max(0,w),h,Math.min(r,h/2,Math.max(0,w)/2));c.fill()}

function draw(c,W,H,t,spec,P){
 const D=spec.dur,u=Math.min(W,H)/1080,f=`"${P.font}","Schibsted Grotesk",sans-serif`,wt=/Anton|Archivo Black/.test(P.font)?400:/Bricolage/.test(P.font)?700:800;
 const pair=(b,p)=>con(b,p)>=4.5?p:on(b);const bg=spec.bg==="green"?"#00ff00":spec.bg==="accent"?P.accent:P.main;
 const key=spec.bg==="green",ink=key?"#ffffff":spec.bg==="accent"?pair(bg,P.main):on(bg),hi=spec.bg==="accent"?P.main:P.accent,hiInk=pair(hi,hi===P.main?P.accent:P.main);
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
async function fonts(P){try{await Promise.all([400,500,700,800].map(w=>document.fonts.load(`${w} 40px "${P.font}"`,"Aäß")))}catch{}}
return{FORMATS,TPL,draw,slide,guides,render,fonts,on,con};
})();
