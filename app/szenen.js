// Weitere Vorlagen für Motion. Jede zeichnet wie in motion.js ein Bild für den Zeitpunkt t.
// g: c (Canvas), t, D (Dauer), u (Maßeinheit), W, H, A (Fläche x,y,w,h), Farben ink, hi, hiInk, bg, Schrift f und wt, over, key, v (Felder), P (Projekt)
(()=>{
const {slim,cl,out,io,spring,prog,rgba,mixc,on,split,value,pairs,num,fit,rr,F,rise,card,center,title}=Motion.kit;
// Immer dieselben Zufallszahlen, damit Vorschau und Export Bild für Bild gleich sind
const rnd=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const words=s=>String(s||"").split(/\s+/).filter(Boolean);
const bare=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
const plain=c=>{c.shadowColor="transparent"};
// Eine Linie Stück für Stück zeichnen. pts: Punkte [x,y], q: 0 bis 1
function trace(c,pts,q){
 if(q<=0||pts.length<2)return null;
 const L=[0];for(let i=1;i<pts.length;i++)L.push(L[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 const end=L.at(-1)*cl(q);let last=pts[0],prev=pts[0];c.beginPath();c.moveTo(...pts[0]);
 for(let i=1;i<pts.length;i++){
  prev=pts[i-1];
  if(L[i]>end){const k=(end-L[i-1])/(L[i]-L[i-1]||1);last=[prev[0]+(pts[i][0]-prev[0])*k,prev[1]+(pts[i][1]-prev[1])*k];c.lineTo(...last);break}
  last=pts[i];c.lineTo(...last);
 }
 c.stroke();return{x:last[0],y:last[1],a:Math.atan2(last[1]-prev[1],last[0]-prev[0])};
}

Motion.add({
/* ---------- Text ---------- */
// Jede Zeile füllt die ganze Breite, wie auf einem Plakat
plakat(g){
 const{c,t,D,u,A,v,W,H}=g;let L=split(v.text);const auto=L.length===1;
 if(auto){const w=words(L[0]);L=[];for(const x of w){const l=L.at(-1);if(l&&(l+" "+x).length<=(g.tall||W===H?9:18))L[L.length-1]=l+" "+x;else L.push(x)}}
 L=L.slice(0,7);if(!L.length)return;
 const mark=words(v.mark).map(bare),gap=20*u,R=L.map(s=>{F(g,100);const m=c.measureText(s),h=(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)/100,S=Math.min(100*A.w/m.width,A.h*.34);return{s,S,h:h*S,up:m.actualBoundingBoxAscent/100*S,left:m.actualBoundingBoxLeft/100*S,hot:words(s).some(x=>mark.includes(bare(x)))}});
 // Füllwörter wie „und“ sollen allein in einer Zeile nicht zum größten Wort werden
 if(auto){const top=Math.max(...R.filter(r=>r.s.length>4).map(r=>r.S));if(isFinite(top))for(const r of R)if(r.s.length<=4&&!r.hot&&/^\p{Ll}/u.test(r.s)&&r.S>top*.8){const q=top*.8/r.S;for(const m of["S","h","up","left"])r[m]*=q}}
 const tot=R.reduce((a,r)=>a+r.h+gap+(r.hot?gap*2.4:0),-gap),k=Math.min(1,A.h/tot),st=Math.min(.16,(D*.4)/L.length);
 c.save();c.translate(W>H?(W-A.w*k)/2:A.x,center(g,tot*k));c.scale(k,k);let y=0;
 R.forEach((r,i)=>{
  const a=.04+i*st,p=out(prog(t,a,.5)),pad=r.hot?gap*1.2:0,h=r.h+pad*2;
  if(p>0){
   c.save();c.beginPath();c.rect(-g.W,y-gap*.4,g.W*3,h+gap*.8);c.clip();
   c.translate((1-p)*(i%2?1:-1)*g.W*1.1/k,0);F(g,r.S);
   if(r.hot){c.save();plain(c);c.fillStyle=g.hi;rr(c,-pad,y,c.measureText(r.s).width+pad*2,h,18*u);c.fillStyle=g.hiInk;c.fillText(r.s,r.left,y+pad+r.up);c.restore()}
   else g.txt(r.s,r.left,y+pad+r.up,r.S,g.ink);
   c.restore();
  }
  y+=h+gap;
 });
 c.restore();
},
// Absatz auf Papier, wichtige Stellen werden nacheinander angestrichen
textstelle(g){
 const{c,t,D,u,A,v,P}=g,pad=64*u,w=A.w,src=v.sub?70*u:0,R=fit(c,v.text||" ",w-pad*2,A.h-pad*2-src,g.f,500,92*u,1.42),h=R.ls.length*R.lh+pad*2+src,x=A.x,y=center(g,h),p=out(prog(t,0,.6)),z=1+.05*io(t/D);
 // Welche Wörter gehören zu einer gesuchten Stelle?
 const W=R.ls.flatMap((l,li)=>words(l).map(s=>({s,li}))),hit=[];
 for(const m of split(v.mark)){const q=words(m).map(bare).filter(Boolean);if(q.length)for(let i=0;i+q.length<=W.length;i++)if(q.every((s,j)=>bare(W[i+j].s)===s)){hit.push([i,i+q.length-1]);break}}
 c.save();plain(c);c.globalAlpha*=cl(p*2);c.translate(x+w/2,y+h/2+(1-p)*200*u);c.rotate(-.012-(1-p)*.05);c.scale(z,z);c.translate(-x-w/2,-y-h/2);
 card(g,x,y,w,h,14*u,"#fbfaf5");
 F(g,R.s,500);const sp=c.measureText(" ").width,ink="#1d1b22",mk=[P.accent,P.main,"#ffe04a"].find(x=>Motion.con(x,ink)>=5&&Motion.con(x,"#fbfaf5")>1.15)||"#ffe04a",col=P.own?mixc(mk,"#ffffff",.12):"#ffe04a";
 let i=0;const pos=[];R.ls.forEach((l,li)=>{let xx=x+pad;for(const s of words(l)){const ww=c.measureText(s).width;pos.push({x:xx,w:ww,li});xx+=ww+sp;i++}});
 const st=Math.min(.9,(D-1.6)/Math.max(1,hit.length));
 hit.forEach(([a,b],n)=>{
  const rows=[];for(let k=a;k<=b;k++){const q=pos[k],l=rows.at(-1);if(l&&l.li===q.li)l.b=q.x+q.w;else rows.push({li:q.li,a:q.x,b:q.x+q.w})}
  const all=rows.reduce((s,r)=>s+r.b-r.a,0);let done=io(prog(t,.65+n*st,Math.min(st*.9,.3+all/(2200*u))))*all;
  for(const r of rows){const len=Math.min(r.b-r.a,done);done-=len;if(len<=0)continue;const yy=y+pad+r.li*R.lh+R.s*.98;c.fillStyle=col;c.beginPath();const o=R.s*.14;c.moveTo(r.a-o,yy-R.s*.92);c.lineTo(r.a+len+o*.6,yy-R.s*.98);c.lineTo(r.a+len+o,yy+R.s*.2);c.lineTo(r.a-o*.5,yy+R.s*.27);c.closePath();c.fill()}
 });
 c.fillStyle=ink;F(g,R.s,500);W.forEach((q,k)=>c.fillText(q.s,pos[k].x,y+pad+q.li*R.lh+R.s*.98));
 if(v.sub){slim(g,v.sub,w-pad*2,38*u,600);c.fillStyle="#77737f";c.fillText(v.sub,x+pad,y+h-pad*.8)}
 c.restore();
},
// Bänder laufen schräg über das Bild
laufband(g){
 const{c,t,u,W,H,v,A}=g,s=String(v.text||"").trim()||" ",S=(g.tall?88:80)*u,h=S*1.7,cy=g.over?A.y+A.h*.62:H/2,p=out(prog(t,0,.55)),R=Math.hypot(W,H);
 c.save();plain(c);
 [[.085,-1,g.P.main===g.hi?g.P.accent:g.over?g.P.main:g.ink,.9],[-.055,1,g.hi,1]].forEach(([rot,dir,col,k],i)=>{
  c.save();c.translate(W/2+(1-p)*dir*-R,cy+(i?0:h*1.3));c.rotate(rot);c.scale(k,k);
  c.shadowColor="rgba(0,0,0,.3)";c.shadowBlur=40*u;c.shadowOffsetY=14*u;c.fillStyle=col;c.fillRect(-R,-h/2,R*2,h);plain(c);
  F(g,S);const one=c.measureText(s).width,step=one+S*1.5,o=((t*210*u*dir)%step+step)%step;c.fillStyle=col===g.hi?g.hiInk:on(col);
  for(let x=-R-step+o;x<R;x+=step){c.fillText(s,x,S*.35);c.beginPath();c.arc(x+one+S*.75,0,S*.13,0,7);c.fill()}
  c.restore();
 });
 c.restore();
},
/* ---------- Zahlen ---------- */
// 7 von 10: als Menschen oder als Ring
anteil(g){
 const{c,t,D,u,A,v}=g,n=Math.max(0,value(v.num)),of=Math.max(1,value(v.of)||10),k=cl(n/of),ring=v.art==="Ring"||of>30,R=v.text?fit(c,v.text,A.w,A.h*.24,g.f,700,76*u,1.16):{ls:[],lh:0,s:0},big=ring?`${num(k*100,k*100%1?1:0)} %`:`${num(n,n%1?1:0)} von ${num(of)}`;
 if(ring){
  const r=Math.min(A.w*.4,(A.h-R.ls.length*R.lh-90*u)/2),h=r*2+(R.ls.length?70*u+R.ls.length*R.lh:0),y=center(g,h),cx=g.W/2,cy=y+r,q=io(prog(t,.15,Math.min(1.3,D*.5))),lw=r*.26;
  c.save();plain(c);c.lineWidth=lw;c.strokeStyle=rgba(g.ink,.2);c.beginPath();c.arc(cx,cy,r-lw/2,0,7);c.stroke();
  if(q*k>0){c.strokeStyle=g.hi;c.lineCap=k<1?"round":"butt";c.beginPath();c.arc(cx,cy,r-lw/2,-Math.PI/2,-Math.PI/2+Math.PI*2*k*q);c.stroke()}c.restore();
  const S=r*.56;F(g,S);c.textAlign="center";g.txt(`${num(k*100*q)} %`,cx,cy+S*.35,S,g.ink);c.textAlign="left";
  if(R.ls.length)rise(g,R.ls,cx,y+r*2+70*u+R.s*.82,R.s,R.lh,g.ink,.6,.1,"center",700);return;
 }
 const N=Math.round(of),cols=N<=5?N:N<=10?5:N<=20?Math.ceil(N/ (g.tall?4:2)):10,rows=Math.ceil(N/cols),head=170*u,room=A.h-head-R.ls.length*R.lh-90*u,cw=Math.min(A.w/cols,room/rows/1.75),ch=cw*1.75,h=head+rows*ch+50*u+R.ls.length*R.lh,y=center(g,h),st=Math.min(.09,1.2/N);
 const S=Math.min(170*u,170*u*A.w/(F(g,170*u),c.measureText(big).width));rise(g,[big],A.x,y+S*.82,S,S,g.ink,.05);
 for(let i=0;i<N;i++){
  const a=.25+i*st,p=spring(prog(t,a,.5));if(t<=a)continue;
  const X=A.x+(i%cols+.5)*cw,Y=y+head+Math.floor(i/cols)*ch+ch*.55,full=cl(n-i),q=io(prog(t,.55+N*st+i*st*.6,.25));
  const man=()=>{c.beginPath();c.arc(0,-cw*.52,cw*.19,0,7);c.roundRect(-cw*.3,-cw*.27,cw*.6,cw*.92,cw*.26);c.fill()};
  c.save();plain(c);c.translate(X,Y);c.scale(p,p);c.fillStyle=rgba(g.ink,.3);man();
  if(full>0&&q>0){c.beginPath();c.rect(-cw/2,-cw,cw*(full<1?.5-.3+.6*full:1),cw*2);c.clip();const z=1+.18*Math.sin(Math.PI*q);c.scale(z,z);c.globalAlpha*=q;c.fillStyle=g.hi;man()}
  c.restore();
 }
 if(R.ls.length)rise(g,R.ls,A.x,y+head+rows*ch+50*u+R.s*.82,R.s,R.lh,g.ink,.8,.1,"left",700);
},
// Vom letzten zum ersten Platz, der Sieger wird groß
rangliste(g){
 const{c,t,D,u,A,v}=g,it=split(v.items).slice(0,6),n=it.length||1,R=v.text?fit(c,v.text,A.w,A.h*.22,g.f,g.wt,130*u):{ls:[],lh:0},th=R.ls.length*R.lh+(R.ls.length?56*u:0),gap=18*u,row=Math.min(180*u,(A.h-th-gap*n)/(n+.55)),h=th+row*(n+.55)+gap*(n-1);let y=center(g,h);
 g.y=y;title(g,v.text,A.h*.22,130*u);y+=th;const st=Math.min(.6,(D-2)/n);
 it.forEach((s,i)=>{
  const top=!i,H0=top?row*1.55:row,Y=y+(top?0:row*1.55+gap+(i-1)*(row+gap)),a=.4+(n-1-i)*st+(top&&n>1?.25:0),p=top?spring(prog(t,a,.8)):out(prog(t,a,.5));if(t<=a)return;
  const col=top?g.hi:mixc(g.over||g.key?"#1b1b1e":g.bg,g.ink,.16),ci=top?g.hiInk:g.ink,b=H0*.62;
  c.save();plain(c);c.globalAlpha*=cl((t-a)*8);c.translate(A.x+A.w/2,Y+H0/2);if(top){const z=(.6+.4*p)*(1+.012*Math.sin(Math.max(0,t-a-.8)*5));c.scale(z,z)}else c.translate((1-p)*160*u,0);c.translate(-A.w/2,-H0/2);
  c.fillStyle=col;rr(c,0,0,A.w,H0,H0*.24);
  F(g,b);c.fillStyle=ci;const nw=H0*(top?.86:1.0);c.textAlign="center";c.fillText(String(i+1),nw*.52,H0/2+b*.35);c.textAlign="left";
  const G=fit(c,s,A.w-nw-44*u,H0*.78,g.f,top?g.wt:700,H0*(top?.42:.4),1.1);G.ls.forEach((l,k)=>c.fillText(l,nw+6*u,H0/2-(G.ls.length-1)*G.lh/2+G.s*.35+k*G.lh));
  c.restore();
 });
},
// Kassenbon: läuft von oben ins Bild, unten steht die Summe
bon(g){
 const{c,t,D,u,A,v}=g,it=pairs(v.items).slice(0,8),n=it.length||1,w=Math.min(A.w,860*u),x=(g.W-w)/2,pad=60*u,unit=v.unit?" "+v.unit:"",dec=it.some(q=>q.v%1)?2:0,sum=it.reduce((a,q)=>a+q.v,0),T=v.text?fit(c,v.text,w-pad*2,150*u,g.f,g.wt,72*u):{ls:[],lh:0},row=Math.min(104*u,(A.h-T.ls.length*T.lh-440*u)/n),h=pad*2+T.ls.length*T.lh+40*u+n*row+200*u,y=center(g,h),S=Math.min(58*u,row*.56),st=Math.min(.45,Math.max(.08,(D-3)/n)),ink="#1d1b22",soft="#8b8791";
 const need=i=>pad+T.ls.length*T.lh+40*u+Math.max(0,i)*row+70*u;let show=need(0)*out(prog(t,0,.45));it.forEach((_,i)=>show+=row*out(prog(t,.45+i*st,.3)));const a=.55+n*st;show+=(h-need(n))*out(prog(t,a,.35));
 c.save();plain(c); c.save();c.shadowColor="rgba(0,0,0,.35)";c.shadowBlur=50*u;c.shadowOffsetY=20*u;c.fillStyle="#fdfcf8";
 // Unterkante gezackt wie abgerissen
 const zz=22*u,m=Math.round(w/(zz*2)),dw=w/m/2;c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y);c.lineTo(x+w,y+show);for(let i=0;i<m*2;i++)c.lineTo(x+w-(i+1)*dw,y+show+(i%2?0:zz));c.closePath();c.fill();c.restore();
 c.beginPath();c.rect(x,y,w,show);c.clip();c.fillStyle=ink;
 T.ls.forEach((l,i)=>{F(g,T.s);c.textAlign="center";c.fillText(l,x+w/2,y+pad+T.s*.85+i*T.lh);c.textAlign="left"});
 let yy=y+pad+T.ls.length*T.lh+40*u;const line=Y=>{c.strokeStyle=soft;c.lineWidth=4*u;c.setLineDash([14*u,12*u]);c.beginPath();c.moveTo(x+pad,Y);c.lineTo(x+w-pad,Y);c.stroke();c.setLineDash([])};line(yy-14*u);
 it.forEach((q,i)=>{const Y=yy+i*row+row*.5+S*.35,val=num(q.v,dec)+unit;slim(g,val,(w-pad*2)*.6,S,600);c.fillStyle=ink;const vw=c.measureText(val).width;c.fillText(val,x+w-pad-vw,Y);const K=fit(c,q.k,w-pad*2-vw-30*u,row,g.f,500,S,1);F(g,K.s,500);c.fillText(K.ls[0]||"",x+pad,Y)});
 yy+=n*row;line(yy+14*u);const q=out(prog(t,a+.1,Math.min(.9,D*.25)));let B=100*u;const val=num(sum*q,dec)+unit,full=num(sum,dec)+unit;F(g,B);B=Math.min(B,B*(w-pad*2)*.62/c.measureText(full).width);F(g,B);const vw=c.measureText(full).width;slim(g,v.sub||"Summe",w-pad*2-vw-50*u,46*u,700);c.fillStyle=ink;c.fillText(v.sub||"Summe",x+pad,yy+128*u);F(g,B);
 c.fillStyle=g.hi===ink||Motion.con(g.hi,"#fdfcf8")<1.2?"#ffe04a":g.hi;rr(c,x+w-pad-vw-24*u,yy+44*u,(vw+48*u)*q,B*1.2,14*u);c.fillStyle=q>.6?on(c.fillStyle):ink;c.textAlign="right";c.fillText(val,x+w-pad,yy+44*u+B*.95);
 c.restore();
},
/* ---------- Aufbau ---------- */
// Eine Kamera fährt an der Zeitachse entlang, die aktuelle Station steht groß in der Mitte
zeitstrahl(g){
 const{c,t,D,u,A,v,H}=g,it=split(v.items).slice(0,8).map(l=>{const m=l.match(/^(\S+(?:\s\d{4})?)\s*[:|–-]?\s+(.*)$/);return m?{k:m[1].replace(/:$/,""),s:m[2]}:{k:"",s:l}}),n=it.length||1,R=v.text?fit(c,v.text,A.w,A.h*.18,g.f,g.wt,96*u):{ls:[],lh:0};g.y=A.y;title(g,v.text,A.h*.18,96*u);
 const top=A.y+R.ls.length*R.lh+(R.ls.length?40*u:0),h=A.y+A.h-top,step=Math.min(h*.46,430*u),x=A.x+26*u,hold=(D-.5)/n;let pos=0;for(let i=1;i<n;i++)pos+=io(prog(t,.3+i*hold-.25,.55));const cy=top+h*.42,Y=i=>cy+(i-pos)*step;
 c.save();c.beginPath();c.rect(-50*u,top-10*u,g.W+100*u,h+20*u);c.clip();
 const p0=out(prog(t,.05,.5));c.lineCap="round";c.lineWidth=10*u;c.strokeStyle=rgba(g.ink,.22);c.beginPath();c.moveTo(x,Y(0));c.lineTo(x,Y(0)+(Y(n-1)-Y(0))*p0);c.stroke();if(pos>0){c.strokeStyle=g.hi;c.beginPath();c.moveTo(x,Y(0));c.lineTo(x,cy);c.stroke()}
 it.forEach((q,i)=>{
  const d=Math.abs(i-pos),near=1-cl(d),yy=Y(i),a=cl(1.35-d*.62)*cl((yy-top)/(110*u))*cl((top+h-yy)/(110*u))*cl(prog(t,.1+Math.min(i,2)*.12,.3));if(a<=0)return;
  c.save();c.globalAlpha*=a;c.save();plain(c);c.fillStyle=i<=pos+.5?g.hi:mixc(g.over||g.key?"#555555":g.bg,g.ink,.4);c.beginPath();c.arc(x,yy,(16+16*near)*u,0,7);c.fill();c.fillStyle=g.over||g.key?"#1b1b1e":g.bg;c.beginPath();c.arc(x,yy,12*u*near,0,7);c.fill();c.restore();
  const X=x+84*u,w=A.x+A.w-X,z=.72+.28*near;c.translate(X,yy);c.scale(z,z);const K=(g.tall?120:110)*u;let S=K;F(g,S);S=Math.min(S,S*w/Math.max(1,c.measureText(q.k).width));
  if(q.k){F(g,S);g.txt(q.k,0,S*.35,S,near>.5&&Motion.con(g.hi,g.bg)>2?g.hi:g.ink)}const G=fit(c,q.s,w,step*.52,g.f,700,78*u,1.15);F(g,G.s,700);G.ls.forEach((l,k)=>g.txt(l,0,(q.k?S*.42:-G.s*.5)+G.s*1.1+k*G.lh,G.s,g.ink));c.restore();
 });
 c.restore();
},
// Frage mit zwei bis vier Antworten, die Balken füllen sich
umfrage(g){
 const{c,t,D,u,A,v}=g,it=split(v.items).slice(0,4).map(l=>{const p=pairs(l)[0];return p?{k:p.k,v:p.v}:{k:l,v:null}}),n=it.length||1,vals=it.some(q=>q.v!=null),sum=it.reduce((a,q)=>a+(q.v||0),0)||1,mx=Math.max(...it.map(q=>q.v||0)),R=fit(c,v.text||" ",A.w,A.h*.36,g.f,g.wt,120*u),row=Math.min(150*u,(A.h*.6)/n),gap=26*u,h=R.ls.length*R.lh+60*u+n*(row+gap);let y=center(g,h);rise(g,R.ls,A.x,y+R.s*.82,R.s,R.lh,g.ink,.05);y+=R.ls.length*R.lh+60*u;const b=Math.min(1.5,D*.4);
 it.forEach((q,i)=>{
  const a=.35+i*.12,p=spring(prog(t,a,.65));if(t<=a)return;const share=(q.v||0)/sum,f=vals?io(prog(t,b,.9)):0,best=vals&&q.v===mx,Y=y+i*(row+gap);
  c.save();plain(c);c.globalAlpha*=cl((t-a)*8);c.translate(A.x+A.w/2,Y+row/2);c.scale(.9+.1*p,.9+.1*p);c.translate(-A.w/2,-row/2);
  const base=g.over||g.key?"#26252c":mixc(g.bg,g.ink,.16),ci=g.over||g.key?"#ffffff":g.ink;c.fillStyle=base;rr(c,0,0,A.w,row,row*.28);
  const S=row*.4,pc=`${Math.round(share*100*f)} %`;F(g,S);const pw=vals?c.measureText("100 %").width+30*u:0,K=fit(c,q.k,A.w-90*u-pw,row*.86,g.f,700,S*1.2,1.1);
  const txt=col=>{c.fillStyle=col;F(g,K.s,700);K.ls.forEach((l,k)=>c.fillText(l,44*u,row/2-(K.ls.length-1)*K.lh/2+K.s*.35+k*K.lh));if(f>0){F(g,S);c.textAlign="right";c.fillText(pc,A.w-40*u,row/2+S*.35);c.textAlign="left"}};
  txt(ci);const bw=A.w*share*f;if(bw>1){c.save();c.beginPath();c.roundRect(0,0,A.w,row,row*.28);c.clip();c.beginPath();c.rect(0,0,bw,row);c.clip();const col=best?g.hi:mixc(base,ci,.28);c.fillStyle=col;c.fillRect(0,0,bw,row);txt(best?g.hiInk:ci);c.restore()}
  c.restore();
 });
},
/* ---------- Szenen ---------- */
// Von Hand gezeichneter Hinweis auf eine Stelle im Video. Verschieben im Vorschaubild
zeigen(g){
 const{c,t,D,u,A,v,W,H}=g,cx=W/2,cy=g.over?H*.4:H/2,s=(g.tall?1:.85)*u,q=io(prog(t,.05,.5)),f=v.form||"Pfeil rechts",arrow=!/^(Kreis|Kasten|Unterstrich|Kreuz)$/.test(f),m=f==="Pfeil links"?-1:1,wob=Math.floor(t*7),j=(i,m)=>(rnd(i+wob*17)-.5)*m*u;
 c.save();c.lineCap=c.lineJoin="round";c.lineWidth=20*s;c.strokeStyle=g.over?(g.P.own?g.hi:"#ffe04a"):g.hi;if(!g.over)plain(c);
 let ty=cy+330*s;
 if(f==="Kreis"){const pts=[];for(let i=0;i<=44;i++){const a=-2.2+i/44*Math.PI*2.18,r=1+.05*Math.sin(i*.31)+i*.0022;pts.push([cx+Math.cos(a)*300*s*r+j(i%22>>2,5),cy+Math.sin(a)*205*s*r+j((i%22>>2)+50,5)])}trace(c,pts,q)}
 else if(f==="Kasten"){const w=300*s,h=205*s,P4=[[cx-w-8*s,cy-h],[cx+w+j(1,8),cy-h-6*s],[cx+w-4*s,cy+h+j(2,8)],[cx-w+j(3,8),cy+h],[cx-w+4*s,cy-h-18*s]];trace(c,P4,q)}
 else if(f==="Unterstrich"){trace(c,[[cx-330*s,cy+j(1,8)],[cx+330*s,cy-14*s+j(2,8)]],prog(q,0,.55));trace(c,[[cx+250*s,cy+26*s+j(4,8)],[cx-200*s,cy+44*s+j(3,8)]],prog(q,.55,.45));ty=cy+170*s}
 else if(f==="Kreuz"){const r=190*s;trace(c,[[cx-r,cy-r+j(1,8)],[cx+r+j(2,8),cy+r]],prog(q,0,.5));trace(c,[[cx+r,cy-r+j(3,8)],[cx-r+j(4,8),cy+r]],prog(q,.5,.5))}
 else{const pts=[];for(let i=0;i<=30;i++){const k=i/30;pts.push([cx+m*(-280*s+(280*2-60)*s*k-60*s*Math.sin(k*3.1))+j(i>>3,4),cy-210*s+350*s*k*k+70*s*Math.sin(k*3.1)*-1+j((i>>3)+9,4)])}
  const e=trace(c,pts,q),h=out(prog(t,.45,.22))*110*s;if(e&&h>1){const a=e.a;c.beginPath();c.moveTo(e.x-Math.cos(a-.6)*h,e.y-Math.sin(a-.6)*h);c.lineTo(e.x,e.y);c.lineTo(e.x-Math.cos(a+.6)*h,e.y-Math.sin(a+.6)*h);c.stroke()}ty=cy-290*s}
 c.restore();
 if(v.text){const a=.45,p=spring(prog(t,a,.6)),R=fit(c,v.text,Math.min(A.w,760*u),210*u,g.f,g.wt,92*u,1.12),x=arrow?(m>0?Math.max(A.x+R.w/2,cx-280*s):Math.min(W-A.x-R.w/2,cx+280*s)):cx,y0=arrow?ty-(R.ls.length-1)*R.lh+R.s*.35:ty+R.s*.35;if(t>a){c.save();c.globalAlpha*=cl((t-a)*8);c.translate(x,y0);c.scale(.6+.4*p,.6+.4*p);c.rotate(-.03);c.textAlign="center";F(g,R.s);R.ls.forEach((l,i)=>g.txt(l,0,i*R.lh,R.s,g.ink));c.restore();c.textAlign="left"}}
},
// Symbol zeichnet sich Strich für Strich, darunter ein Wort
symbol(g){
 const{c,t,D,u,A,v}=g,I=ICONS[v.form]||ICONS.Idee,R=v.text?fit(c,v.text,A.w,A.h*.34,g.f,g.wt,130*u):{ls:[],lh:0,s:0},B=Math.min(440*u,A.h*.5),h=B+(R.ls.length?80*u+R.ls.length*R.lh:0),y=center(g,h),cx=g.W/2,p=spring(prog(t,.02,.7)),q=io(prog(t,.2,.75)),bob=Math.sin(Math.max(0,t-1)*2.4)*8*u;
 c.save();plain(c);c.translate(cx,y+B/2+bob);c.scale(p,p);c.rotate((1-p)*-.4);c.fillStyle=g.hi;c.beginPath();c.arc(0,0,B/2,0,7);c.fill();
 const k=B*.56/24;c.scale(k,k);c.translate(-12,-12);c.strokeStyle=g.hiInk;c.lineWidth=2;c.lineCap=c.lineJoin="round";
 const L=I.map(len),all=L.reduce((a,b)=>a+b,0);let left=all*q;I.forEach((d,i)=>{const n=Math.min(L[i],left);left-=n;if(n<=.01)return;c.setLineDash(n<L[i]?[n,L[i]+9]:[]);c.stroke(path(d))});c.restore();
 // Kurze Strahlen, sobald das Symbol fertig ist
 const z=prog(t,.85,.5);if(z>0&&z<1){c.save();plain(c);c.translate(cx,y+B/2);c.strokeStyle=g.hi;c.lineCap="round";c.lineWidth=12*u*(1-z);for(let i=0;i<10;i++){c.rotate(Math.PI/5);const a=B*(.56+.16*out(z)),b=B*(.6+.24*out(z));c.beginPath();c.moveTo(a,0);c.lineTo(b,0);c.stroke()}c.restore()}
 if(R.ls.length)rise(g,R.ls,cx,y+B+80*u+R.s*.82,R.s,R.lh,g.ink,.4,.1,"center");
},
// Kalenderblatt: blättert bis zum Termin
termin(g){
 const{c,t,D,u,A,v}=g,day=String(v.num||"1"),n=parseInt(day)||1,w=Math.min(A.w*.72,560*u,A.h*.5),head=w*.25,ph=w*1.06,R=v.text?fit(c,v.text,A.w,A.h*.22,g.f,g.wt,110*u):{ls:[],lh:0,s:0},h=ph+(R.ls.length?70*u+R.ls.length*R.lh:0)+(v.sub?90*u:0),y=center(g,h),x=(g.W-w)/2,p=spring(prog(t,.02,.7)),k=Math.min(4,Math.max(0,n-1)),f0=.4,df=.17;
 const page=(txt)=>{c.fillStyle="#ffffff";c.beginPath();c.roundRect(x,y+head,w,ph-head,[0,0,34*u,34*u]);c.fill();c.fillStyle="#1d1b22";let S=w*.62;F(g,S);S=Math.min(S,S*w*.84/c.measureText(txt).width);F(g,S);c.textAlign="center";c.fillText(txt,x+w/2,y+head+(ph-head)/2+S*.36);c.textAlign="left"};
 c.save();plain(c);c.translate(g.W/2,y+ph/2);c.scale(p,p);c.rotate((1-p)*.2-.02);c.translate(-g.W/2,-y-ph/2);card(g,x,y,w,ph,34*u,"#ffffff");
 const e=t-f0,i=k?Math.min(k,Math.max(0,Math.floor(e/df))):0,fr=k&&i<k?cl(e/df-i):0,num_=j=>j>=k?day:String(n-k+j);page(num_(Math.min(k,i+(fr>0?1:0))));
 if(i<k){c.save();c.translate(0,y+head);c.transform(1,0,fr*.12,Math.max(.001,1-out(fr)),0,0);c.translate(0,-y-head);page(num_(i));c.fillStyle=`rgba(0,0,0,${.25*fr})`;c.beginPath();c.roundRect(x,y+head,w,ph-head,[0,0,34*u,34*u]);c.fill();c.restore()}
 c.fillStyle=g.hi;c.beginPath();c.roundRect(x,y,w,head,[34*u,34*u,0,0]);c.fill();c.fillStyle=g.hiInk;const M=fit(c,v.unit||" ",w*.86,head,g.f,g.wt,head*.5,1);F(g,M.s);c.textAlign="center";c.fillText(M.ls[0]||"",x+w/2,y+head/2+M.s*.36);c.textAlign="left";c.restore();
 const a=.5+k*df;if(R.ls.length)rise(g,R.ls,g.W/2,y+ph+70*u+R.s*.82,R.s,R.lh,g.ink,a,.1,"center");if(v.sub){const q=out(prog(t,a+.25,.45));c.save();c.globalAlpha*=q;const Z=slim(g,v.sub,A.w,56*u,600);c.textAlign="center";g.txt(v.sub,g.W/2,y+ph+(R.ls.length?70*u+R.ls.length*R.lh:0)+72*u,Z,g.ink);c.restore();c.textAlign="left"}
},
// Konfetti platzt aus beiden Ecken
feier(g){
 const{c,t,u,A,v,W,H}=g,R=v.text?fit(c,v.text,A.w,A.h*.6,g.f,g.wt,190*u):null,col=[g.hi,g.P.main,"#ffffff",mixc(g.hi,"#ffffff",.45)];
 const bits=front=>{c.save();plain(c);for(let i=0;i<110;i++){if((i%3===0)!==front)continue;const l=i%2,T=t-.12-rnd(i+400)*.1;if(T<=0)continue;const sp=(1500+1500*rnd(i))*u*(H>W?1.25:1),a=(l?Math.PI+1:-1)+(rnd(i+99)-.5)*.9*(l?1:1),dr=(1-Math.exp(-2.1*T))/2.1,x=(l?W+20*u:-20*u)+Math.cos(a)*sp*dr*(.6)+Math.sin(T*3+i)*24*u,y=(g.over?H*.62:H*.86)+Math.sin(a)*sp*dr+330*u*T*T;if(y>H+40*u)continue;c.save();c.translate(x,y);c.rotate(T*(3+5*rnd(i+7))*(l?1:-1)+i);c.scale(1,Math.cos(T*(6+6*rnd(i+3))+i));c.fillStyle=col[i%4];const s=(16+16*rnd(i+5))*u;i%5?c.fillRect(-s/2,-s*.8,s,s*1.6):(c.beginPath(),c.arc(0,0,s*.6,0,7),c.fill());c.restore()}c.restore()};
 bits(false);
 if(R){const p=spring(prog(t,.05,.8)),h=R.ls.length*R.lh,y=center(g,h);c.save();c.globalAlpha*=cl(t*8);c.translate(W/2,y+h/2);c.scale(.5+.5*p,.5+.5*p);c.rotate((1-p)*-.12);c.textAlign="center";F(g,R.s);R.ls.forEach((l,i)=>g.txt(l,0,-h/2+R.s*.82+i*R.lh,R.s,g.ink));c.restore();c.textAlign="left"}
 bits(true);
},
// Zwei Bilder übereinander. Die Linie schwingt erst zur Probe und fährt dann ganz hinüber
schieber(g){
 const{c,t,D,u,A,v,W,P}=g,R=v.text?fit(c,v.text,A.w,A.h*.2,g.f,g.wt,110*u):null,th=R?R.ls.length*R.lh+50*u:0,x=A.x,w=W-A.x*2,y=A.y+th,h=A.h-th,p=out(prog(t,.05,.6));
 const at=t<.9?.5:t<D*.62?.5+.32*Math.sin((t-.9)/(D*.62-.9)*Math.PI*2):.5-.44*io(prog(t,D*.62,D*.24)),X=x+w*(1-(1-at)*p);
 const pic=(id,col,s)=>{const I=id&&P.pic?.(id);if(!I){c.fillStyle=col;c.fillRect(x,y,w,h);c.fillStyle="#ffffff";F(g,52*u,600);c.textAlign="center";c.fillText("Bild auswählen",s,y+h/2);c.textAlign="left";return}const k=Math.max(w/I.naturalWidth,h/I.naturalHeight),a=I.naturalWidth*k,b=I.naturalHeight*k;c.drawImage(I,x+(w-a)/2,y+(h-b)/2,a,b)};
 if(R)rise(g,R.ls,x,A.y+R.s*.82,R.s,R.lh,g.ink,.05);
 c.save();plain(c);c.globalAlpha*=cl(t*5);c.beginPath();c.roundRect(x,y,w,h,40*u);c.clip();
 const half=(a,b,f)=>{if(b<=a)return;c.save();c.beginPath();c.rect(a,y,b-a,h);c.clip();f();c.restore()};
 half(x,X,()=>pic(v.src,"#8a8a94",x+w*.25));half(X,x+w,()=>pic(v.src2,"#5d5d68",x+w*.75));
 const S=50*u,tag=(s,left)=>{if(!s)return;F(g,S,700);const m=c.measureText(s).width+S*1.1,tx=left?x+30*u:x+w-30*u-m,room=left?(X-tx)/m:(tx+m-X)/m,o=cl((room-.9)*5)*cl((t-.4)*4);if(o<=0)return;c.save();c.globalAlpha*=o;c.fillStyle=left?"rgba(12,11,16,.72)":g.hi;rr(c,tx,y+30*u,m,S*1.7,S*.4);c.fillStyle=left?"#ffffff":g.hiInk;c.fillText(s,tx+S*.55,y+30*u+S*1.2);c.restore()};
 tag(v.a,true);tag(v.b,false);
 if(p>0&&X>x&&X<x+w){c.fillStyle="#ffffff";c.fillRect(X-5*u,y,10*u,h);const r=52*u,yy=y+h*.6;c.beginPath();c.arc(X,yy,r,0,7);c.fill();c.strokeStyle="#16131f";c.lineWidth=9*u;c.lineCap=c.lineJoin="round";c.beginPath();for(const d of[-1,1]){c.moveTo(X+d*12*u,yy-15*u);c.lineTo(X+d*28*u,yy);c.lineTo(X+d*12*u,yy+15*u)}c.stroke()}
 c.restore();
}
});

/* Strichsymbole auf einem Raster von 24 × 24 */
const ICONS={
 Idee:["M9.5 18h5","M10.5 21h3","M12 3a6 6 0 0 0-3.8 10.6c.8.7 1.3 1.4 1.3 2.4h5c0-1 .5-1.7 1.3-2.4A6 6 0 0 0 12 3z"],
 Herz:["M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20z"],
 Stern:["M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"],
 Haken:["M4.5 12.5l5 5L19.5 7"],
 Kreuz:["M6 6l12 12","M18 6L6 18"],
 Frage:["M8.5 9a3.5 3.5 0 1 1 5.2 3c-1.2.7-1.7 1.4-1.7 2.8","M12 18.6v.1"],
 Achtung:["M12 4l9 15.5H3z","M12 10v4.5","M12 17v.1"],
 Uhr:["M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17z","M12 7.5V12l3 2"],
 Geld:["M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17z","M15.4 8.8A4.3 4.3 0 1 0 15.4 15.2","M7 11h5.5","M7 13.3h5"],
 Ziel:["M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 0 1 0-17z","M12 8a4 4 0 1 1 0 8a4 4 0 0 1 0-8z","M12 12v.1"],
 Blitz:["M13 3L5 13.5h6L10 21l8.5-11H12.5z"],
 Trend:["M3.5 17.5l6-6 4 4 7-8","M15 7.5h5.5V13"],
 Kamera:["M4 8h3.5L9 5.5h6L16.5 8H20v11H4z","M12 10a3.2 3.2 0 1 1 0 6.4a3.2 3.2 0 0 1 0-6.4z"],
 Handy:["M7.5 3h9v18h-9z","M11 18h2"],
 Mensch:["M12 4a3.7 3.7 0 1 1 0 7.4A3.7 3.7 0 0 1 12 4z","M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6"],
 Haus:["M3.5 11.5L12 4l8.5 7.5","M6 9.5V20h12V9.5","M10 20v-5.5h4V20"],
 Schloss:["M5.5 10.5h13V20h-13z","M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3","M12 14.5v2"],
 Buch:["M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z","M12 6.5V20"]
};
Motion.ICONS=Object.keys(ICONS);
const P2=new Map,LN=new Map,path=d=>P2.get(d)||(P2.set(d,new Path2D(d)),P2.get(d));
const len=d=>{if(!LN.has(d)){const e=document.createElementNS("http://www.w3.org/2000/svg","path");e.setAttribute("d",d);LN.set(d,Math.max(.1,e.getTotalLength()))}return LN.get(d)};
})();
