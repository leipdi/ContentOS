// Liest MP4- und MOV-Dateien selbst aus, damit der Export so schnell läuft, wie der Computer rechnen kann,
// statt das Video einmal in Echtzeit abzuspielen. Kennt normale und fragmentierte Dateien (Kamera-App und Aufnahme im Browser).
window.Demux=(()=>{
const err=m=>Object.assign(Error(m),{code:"demux"});
async function open(file){
 const rd=async(a,n)=>new DataView(await file.slice(a,a+n).arrayBuffer()),T=(d,o)=>String.fromCharCode(d.getUint8(o),d.getUint8(o+1),d.getUint8(o+2),d.getUint8(o+3)),u64=(d,o)=>d.getUint32(o)*4294967296+d.getUint32(o+4);
 let moov=null;const moofs=[];
 for(let p=0;p+8<=file.size;){const h=await rd(p,16);if(h.byteLength<8)break;let n=h.getUint32(0),k=T(h,4),hd=8;if(n===1){n=u64(h,8);hd=16}if(n===0)n=file.size-p;if(n<8)break;if(k==="moov")moov=await rd(p+hd,n-hd);else if(k==="moof")moofs.push([p,await rd(p+hd,n-hd)]);p+=n}
 if(!moov)throw err("kein moov");
 const kids=(d,o,e)=>{const L=[];while(o+8<=e){let n=d.getUint32(o),h=8;const k=T(d,o+4);if(n===1){n=u64(d,o+8);h=16}if(n<8||o+n>e)break;L.push({k,o:o+h,e:o+n});o+=n}return L},find=(d,b,...path)=>{let c=b;for(const k of path){c=kids(d,c.o,c.e).find(x=>x.k===k);if(!c)return null}return c};
 const root={o:0,e:moov.byteLength},d=moov;
 for(const tr of kids(d,0,d.byteLength).filter(x=>x.k==="trak")){
  const hd=find(d,tr,"mdia","hdlr");if(!hd||T(d,hd.o+8)!=="vide")continue;
  const mh=find(d,tr,"mdia","mdhd"),ts=d.getUint32(mh.o+(d.getUint8(mh.o)?20:12)),tk=find(d,tr,"tkhd"),v1=d.getUint8(tk.o),id=d.getUint32(tk.o+(v1?20:12)),mo=tk.o+(v1?52:40),a=d.getInt32(mo)/65536,b=d.getInt32(mo+4)/65536,rot=((Math.round(Math.atan2(b,a)*2/Math.PI)*90)+360)%360;
  const st=find(d,tr,"mdia","minf","stbl"),sd=find(d,st,"stsd"),E=kids(d,sd.o+8,sd.e)[0],w=d.getUint16(E.o+24),h=d.getUint16(E.o+26),cf=kids(d,E.o+78,E.e),B=k=>{const x=cf.find(c=>c.k===k);return x&&new Uint8Array(d.buffer,d.byteOffset+x.o,x.e-x.o)},hx=n=>n.toString(16).padStart(2,"0");let codec,desc;
  const avc=B("avcC"),hev=B("hvcC"),vp=B("vpcC"),av1=B("av1C");
  if(avc){codec="avc1."+hx(avc[1])+hx(avc[2])+hx(avc[3]);desc=avc}
  else if(hev){const pr=hev[1]&31,ti=hev[1]&32?"H":"L",sp=["","A","B","C"][hev[1]>>6];let cp=(hev[2]<<24|hev[3]<<16|hev[4]<<8|hev[5])>>>0,rv=0;for(let i=0;i<32;i++){rv=(rv<<1|cp&1)>>>0;cp>>>=1}const cs=[...hev.slice(6,12)];while(cs.length&&!cs.at(-1))cs.pop();codec=`hvc1.${sp}${pr}.${rv.toString(16)}.${ti}${hev[12]}${cs.map(x=>"."+x.toString(16).toUpperCase()).join("")}`;desc=hev}
  else if(vp)codec=`vp09.0${vp[4]}.${String(vp[5]).padStart(2,"0")}.${String(vp[6]>>4).padStart(2,"0")}`;
  else if(av1)codec=`av01.${av1[1]>>5}.${String(av1[1]&31).padStart(2,"0")}${av1[2]>>7?"H":"M"}.${av1[2]&64?(av1[2]&32?"12":"10"):"08"}`;
  else throw err("unbekanntes Format");
  // Bearbeitungsliste: viele Kameras lassen das Bild einen Moment später beginnen
  let shift=0;const el=find(d,tr,"edts","elst");if(el){const v=d.getUint8(el.o),n=d.getUint32(el.o+4),mv=find(d,root,"mvhd"),mts=d.getUint32(mv.o+(d.getUint8(mv.o)?20:12));let q=el.o+8;for(let i=0;i<n;i++){const du=v?u64(d,q):d.getUint32(q),mt=v?Number(d.getBigInt64(q+8)):d.getInt32(q+4);q+=v?20:12;if(mt<0)shift+=du/mts;else{shift-=mt/ts;break}}}
  const S=[],bx=k=>find(d,st,k),stsz=bx("stsz"),N=stsz?d.getUint32(stsz.o+8):0;
  if(N){const fix=d.getUint32(stsz.o+4),co=bx("stco"),c6=bx("co64"),nc=d.getUint32((co||c6).o+4),off=i=>co?d.getUint32(co.o+8+i*4):u64(d,c6.o+8+i*8),sc=bx("stsc"),ns=d.getUint32(sc.o+4),ss=bx("stss"),sync=ss&&new Set([...Array(d.getUint32(ss.o+4))].map((_,i)=>d.getUint32(ss.o+8+i*4)-1));
   let s=0;for(let c=0,k=0;c<nc&&s<N;c++){while(k+1<ns&&d.getUint32(sc.o+8+(k+1)*12)<=c+1)k++;let p=off(c);const m=d.getUint32(sc.o+12+k*12);for(let i=0;i<m&&s<N;i++,s++){const z=fix||d.getUint32(stsz.o+12+s*4);S.push({p,z,key:!sync||sync.has(s)});p+=z}}
   const tt=bx("stts");let t=0,i=0;for(let k=0,n=d.getUint32(tt.o+4);k<n;k++){const c=d.getUint32(tt.o+8+k*8),dl=d.getUint32(tt.o+12+k*8);for(let j=0;j<c&&i<N;j++){S[i++].t=t;t+=dl}}const ct=bx("ctts");if(ct){let i=0;for(let k=0,n=d.getUint32(ct.o+4);k<n;k++){const c=d.getUint32(ct.o+8+k*8),x=d.getInt32(ct.o+12+k*8);for(let j=0;j<c&&i<N;j++)S[i++].t+=x}}}
  if(moofs.length){let tx=null;const mx=find(d,root,"mvex");if(mx)for(const x of kids(d,mx.o,mx.e))if(x.k==="trex"&&d.getUint32(x.o+4)===id)tx={du:d.getUint32(x.o+12),sz:d.getUint32(x.o+16),fl:d.getUint32(x.o+20)};let run=0;
   for(const[pos,m]of moofs)for(const tf of kids(m,0,m.byteLength).filter(x=>x.k==="traf")){const th=find(m,tf,"tfhd"),fl=m.getUint32(th.o)&0xffffff;if(m.getUint32(th.o+4)!==id)continue;let q=th.o+8,base=pos,du=tx?.du||0,sz=tx?.sz||0,df=tx?.fl||0;if(fl&1){base=u64(m,q);q+=8}if(fl&2)q+=4;if(fl&8){du=m.getUint32(q);q+=4}if(fl&16){sz=m.getUint32(q);q+=4}if(fl&32)df=m.getUint32(q);
    const td=find(m,tf,"tfdt");let t=td?(m.getUint8(td.o)?u64(m,td.o+4):m.getUint32(td.o+4)):run,p=base;for(const r of kids(m,tf.o,tf.e).filter(x=>x.k==="trun")){const rf=m.getUint32(r.o)&0xffffff,n=m.getUint32(r.o+4);let q=r.o+8,ff=null;if(rf&1){p=base+m.getInt32(q);q+=4}if(rf&4){ff=m.getUint32(q);q+=4}for(let i=0;i<n;i++){let D=du,Z=sz,L=i===0&&ff!=null?ff:df,C=0;if(rf&256){D=m.getUint32(q);q+=4}if(rf&512){Z=m.getUint32(q);q+=4}if(rf&1024){L=m.getUint32(q);q+=4}if(rf&2048){C=m.getInt32(q);q+=4}S.push({p,z:Z,key:!(L&65536),t:t+C});p+=Z;t+=D}}run=t}}
  if(!S.length)throw err("keine Bilder");for(const s of S)s.t=s.t/ts+shift;
  const cfg={codec,codedWidth:w,codedHeight:h,...(desc?{description:desc}:{}),hardwareAcceleration:"no-preference",optimizeForLatency:false},ok=await VideoDecoder.isConfigSupported(cfg).catch(()=>null);if(!ok?.supported)throw err("nicht unterstützt: "+codec);
  return new Reader(file,S,cfg,rot,w,h)}
 throw err("keine Bildspur")}

// Nur der Ton: dieselbe Datei ohne Bilder. Der Kopf bleibt, wie er ist, nur die Bildspuren werden stillgelegt und die Fundstellen des Tons umgeschrieben.
// So kommt beim Entschlüsseln genau dasselbe heraus wie bei der ganzen Datei. null: geht hier nicht, dann die ganze Datei nehmen
async function sound(file){
 const T=(d,o)=>String.fromCharCode(d.getUint8(o),d.getUint8(o+1),d.getUint8(o+2),d.getUint8(o+3)),u64=(d,o)=>d.getUint32(o)*4294967296+d.getUint32(o+4);
 let head=null,type=null;for(let p=0;p+8<=file.size;){const h=new DataView(await file.slice(p,p+16).arrayBuffer());if(h.byteLength<8)break;let n=h.getUint32(0);const k=T(h,4);if(n===1){if(h.byteLength<16)break;n=u64(h,8)}if(n===0)n=file.size-p;if(n<8)return null;if(k==="moof")return null;if(k==="ftyp")type=file.slice(p,p+n);if(k==="moov"){if(n>1e8)return null;head=new DataView(await file.slice(p,p+n).arrayBuffer())}p+=n}
 if(!head)return null;
 const kids=(o,e)=>{const L=[];while(o+8<=e){let n=head.getUint32(o),h=8;if(n===1){n=u64(head,o+8);h=16}if(n<h||o+n>e)break;L.push({k:T(head,o+4),at:o,o:o+h,e:o+n});o+=n}return L},find=(b,...path)=>{for(const k of path){b=kids(b.o,b.e).find(x=>x.k===k);if(!b)return null}return b};
 const parts=[];let at=(type?.size||0)+head.byteLength+16,n=0;
 for(const tr of kids(8,head.byteLength).filter(x=>x.k==="trak")){
  const hd=find(tr,"mdia","hdlr"),st=find(tr,"mdia","minf","stbl");if(!hd||T(head,hd.o+8)!=="soun"||!st||n){head.setUint32(tr.at+4,0x66726565);continue}
  const sz=find(st,"stsz"),sc=find(st,"stsc"),co=find(st,"stco"),c6=find(st,"co64");if(!sz||!sc||!(co||c6))return null;n++;
  const fix=head.getUint32(sz.o+4),N=head.getUint32(sz.o+8),runs=head.getUint32(sc.o+4),tab=(co||c6).o,chunks=head.getUint32(tab+4);let s=0;
  // Bei unverpacktem Ton steht hier die Größe eines Messwerts, nicht die eines Pakets. Das ist selten, dann lieber die ganze Datei
  if(fix===1)return null;
  for(let c=0,k=0;c<chunks;c++){while(k+1<runs&&head.getUint32(sc.o+8+(k+1)*12)<=c+1)k++;const m=head.getUint32(sc.o+12+k*12);let z=0;for(let i=0;i<m&&s<N;i++,s++)z+=fix||head.getUint32(sz.o+12+s*4);
   const q=tab+8+c*(co?4:8),from=co?head.getUint32(q):u64(head,q);if(from+z>file.size)return null;parts.push([from,z,at]);if(co)head.setUint32(q,at);else{head.setUint32(q,Math.floor(at/4294967296));head.setUint32(q+4,at%4294967296)}at+=z}}
 if(!n)return null;const p0=(type?.size||0)+head.byteLength+16,len=at-p0+16,box=new DataView(new ArrayBuffer(16)),out=new Uint8Array(at-p0);box.setUint32(0,1);box.setUint32(4,0x6d646174);box.setUint32(8,Math.floor(len/4294967296));box.setUint32(12,len%4294967296);
 // Dicht beieinander liegende Stücke in einem Zug lesen, höchstens 16 MB auf einmal. Jedes Stück einzeln zu holen dauert länger als das bisschen Bild dazwischen
 parts.sort((a,b)=>a[0]-b[0]);const G=[];for(const x of parts){const g=G.at(-1);if(g&&x[0]-g.b<262144&&x[0]+x[1]-g.a<=16777216){g.L.push(x);g.b=Math.max(g.b,x[0]+x[1])}else G.push({a:x[0],b:x[0]+x[1],L:[x]})}
 let next=0;await Promise.all([0,1,2].map(async()=>{while(next<G.length){const g=G[next++],d=new Uint8Array(await file.slice(g.a,g.b).arrayBuffer());for(const[from,z,to]of g.L)out.set(d.subarray(from-g.a,from-g.a+z),to-p0)}}));
 return new Blob([...(type?[type]:[]),head.buffer,box.buffer,out])}
// Bilder pro Sekunde aus den Zeiten der ersten Bilder
async function fps(file){const r=await open(file);try{const t=r.S.slice(0,240).map(s=>s.t).sort((a,b)=>a-b),d=t.slice(1).map((x,i)=>x-t[i]).filter(x=>x>.001).sort((a,b)=>a-b);return d.length>3?1/d[d.length>>1]:0}finally{r.close()}}

class Reader{
 constructor(file,S,cfg,rot,w,h){Object.assign(this,{file,S,cfg,rot,w:rot%180?h:w,h:rot%180?w:h,pos:0,q:[],K:S.flatMap((s,i)=>s.key?[i]:[]),cur:null,end:false,wake:null,err:null,buf:null,b0:0});this.start()}
 start(){this.dec=new VideoDecoder({output:f=>{this.q.push(f);this.wake?.()},error:e=>{this.err=e;this.wake?.()}});this.dec.configure(this.cfg);this.dec.ondequeue=()=>this.wake?.()}
 async data(s){if(!this.buf||s.p<this.b0||s.p+s.z>this.b0+this.buf.byteLength){this.b0=s.p;this.buf=await this.file.slice(s.p,s.p+Math.max(s.z,6e6)).arrayBuffer()}return new Uint8Array(this.buf,s.p-this.b0,s.z)}
 drop(){this.q.forEach(f=>f.close());this.q=[];this.cur?.close();this.cur=null}
 async seek(k){this.drop();if(this.dec.state!=="closed")this.dec.reset();this.dec.configure(this.cfg);this.pos=k;this.end=false}
 // Das Bild, das zum Zeitpunkt t zu sehen ist
 async at(t){t+=.0005;const now=this.cur?this.cur.timestamp/1e6:-1;let k=0;for(const i of this.K){if(this.S[i].t<=t+.001)k=i;else break}if(t<now-.001||k>this.pos)await this.seek(k);
  for(;;){if(this.err)throw this.err;while(this.q.length&&this.q[0].timestamp/1e6<=t){this.cur?.close();this.cur=this.q.shift()}if(this.q.length)break;if(this.end&&!this.q.length)break;
   if(this.pos>=this.S.length){if(!this.fl)this.fl=this.dec.flush().then(()=>{this.end=true;this.fl=null;this.wake?.()},()=>{this.fl=null})}
   else if(this.dec.decodeQueueSize<10){const s=this.S[this.pos++];this.dec.decode(new EncodedVideoChunk({type:s.key?"key":"delta",timestamp:Math.round(s.t*1e6),data:await this.data(s)}));continue}
   if(!this.q.length&&!this.end)await new Promise(r=>{this.wake=()=>{this.wake=null;r()};setTimeout(r,60)})}
  const f=this.cur||this.q[0];return f?{src:f,w:this.w,h:this.h,rot:this.rot}:null}
 close(){this.drop();try{this.dec.close()}catch{}}}
return{open,sound,fps};
})();
