// Menü zu einem Post: Rechtsklick, langer Druck am Handy oder der Knopf mit den drei Punkten.
// Damit geht ohne Ziehen alles, was im Plan sonst Ziehen braucht: Termin und Arbeitsstand ändern.
const PM_X="M5 12h.01M12 12h.01M19 12h.01";
const dots=p=>`<button class="dots" data-a="pmenu" data-id="${esc(p.id)}" aria-haspopup="menu" aria-label="Mehr zu ${esc(p.title||"diesem Post")}">${icon(PM_X,18).replace('stroke-width="2"','stroke-width="3"')}</button>`;
const PMENU={id:null,from:null,el:document.createElement("div")};
PMENU.el.id="pmenu";PMENU.el.setAttribute("role","menu");PMENU.el.hidden=true;document.body.append(PMENU.el);

function openMenu(id,x,y,from){
  const p=S.posts[id],pr=p&&projOf(p);if(!pr)return;
  const f=flow(pr),at=stI(p.status,pr),el=PMENU.el,free=nextFree(pr);
  const item=(act,label,note="",cls="")=>`<button role="menuitem" data-m="${act}"${cls?` class="${cls}"`:""}><span>${label}</span>${note?`<small>${note}</small>`:""}</button>`;
  Object.assign(PMENU,{id,from,at:performance.now()});
  el.setAttribute("aria-label",p.title||"Post");
  el.innerHTML=`<p class="mt">${esc(p.title||"Ohne Titel")}</p>${item("open","Öffnen")}<hr>
    <h4>Termin</h4><label class="mdate"><span class="vh">Datum</span><input type="date" value="${esc(p.date||"")}"></label>
    ${p.date!==free?item("free","Nächster freier Tag",fmtD(day(free),{weekday:"short",day:"numeric",month:"short"})):""}${p.date?item("nodate","Termin entfernen"):""}<hr>
    <h4>Arbeitsstand</h4>${f.map(([k,n],i)=>`<button role="menuitemradio" aria-checked="${i===at}" data-m="st" data-k="${esc(k)}"><span>${esc(n)}</span></button>`).join("")}<hr>
    ${item("dup","Duplizieren")}${item("del","Löschen","","danger")}`;
  el.hidden=false;
  const w=el.offsetWidth,h=el.offsetHeight;
  el.style.left=clampN(x,8,Math.max(8,innerWidth-w-8))+"px";
  el.style.top=clampN(y,8,Math.max(8,innerHeight-h-8))+"px";
  $("[data-m]",el).focus({preventScroll:true});
}
function closeMenu(back){if(PMENU.el.hidden)return;PMENU.el.hidden=true;if(back&&PMENU.from?.isConnected)PMENU.from.focus({preventScroll:true})}

// Jede Änderung aus dem Menü und durch Ziehen lässt sich zurücknehmen
function movePost(p,o){
  const old={date:p.date,status:p.status};
  if("date"in o){if((p.date||null)===(o.date||null))return;p.date=o.date||null;save("posts",p)}
  if(o.status){if(p.status===o.status)return;setStatus(p,o.status)}
  render();
  if(p.status==="live"&&old.status!=="live")return; // das Posten meldet setStatus selbst
  toast("date"in o?(p.date?`Verschoben auf ${fmtD(day(p.date),{weekday:"long",day:"numeric",month:"long"})}`:"Termin entfernt"):`Arbeitsstand: ${stN(p.status,projOf(p))}`,"Rückgängig",()=>{const q=S.posts[p.id];if(!q)return;Object.assign(q,old);save("posts",q);render()});
}
PMENU.el.addEventListener("click",e=>{
  const b=e.target.closest("[data-m]");if(!b)return;
  const p=S.posts[PMENU.id],m=b.dataset.m;closeMenu();if(!p)return;
  if(m==="open")openPost(p.id);
  if(m==="free")movePost(p,{date:nextFree(projOf(p))});
  if(m==="nodate")movePost(p,{date:null});
  if(m==="st")movePost(p,{status:b.dataset.k});
  if(m==="dup")A.dup(p.id);
  if(m==="del")A.delpost(p.id);
});
PMENU.el.addEventListener("change",e=>{const p=S.posts[PMENU.id];if(e.target.type==="date"&&e.target.value&&p){PMENU.date=e.target.value;if(!PMENU.keys){closeMenu();movePost(p,{date:PMENU.date})}}});
PMENU.el.addEventListener("keydown",e=>{
  const L=$$("button,input",PMENU.el),i=L.indexOf(document.activeElement),date=e.target.type==="date";
  // Im Datumsfeld ändern die Pfeiltasten Tag, Monat und Jahr. Erst Enter übernimmt
  if(date&&e.key==="Enter"){e.preventDefault();const p=S.posts[PMENU.id],v=e.target.value;closeMenu(true);if(p)movePost(p,{date:v||null});return}
  if(date&&e.key!=="Escape"){PMENU.keys=true;return}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();L[(i+(e.key==="ArrowDown"?1:-1)+L.length)%L.length].focus()}
  else if(e.key==="Home"||e.key==="End"){e.preventDefault();L.at(e.key==="Home"?0:-1).focus()}
  else if(e.key==="Escape"){e.stopPropagation();closeMenu(true)}
  else if(e.key==="Tab")closeMenu();
});
PMENU.el.addEventListener("pointerdown",()=>PMENU.keys=false);
document.addEventListener("contextmenu",e=>{
  if(PMENU.el.contains(e.target))return;
  const b=e.target.closest?.("[data-post],#rail [data-a=open]");if(!b)return closeMenu();
  e.preventDefault();const r=b.getBoundingClientRect(),key=!e.clientX&&!e.clientY||e.button===-1;
  openMenu(b.dataset.post||b.dataset.id,key?r.left+20:e.clientX,key?r.top+20:e.clientY,b);
});
document.addEventListener("pointerdown",e=>{if(!PMENU.el.contains(e.target)&&!e.target.closest?.(".dots"))closeMenu()},true);
addEventListener("resize",()=>closeMenu());addEventListener("hashchange",()=>closeMenu());
// Gleich nach dem Öffnen läuft oft noch das Ausrollen vom Scrollen davor, das soll das Menü nicht schließen
document.addEventListener("scroll",e=>{if(!PMENU.el.contains(e.target)&&performance.now()-(PMENU.at||0)>250)closeMenu()},true);
// Schmale Leiste: nur Symbole und Titelbilder, mehr Platz für den Inhalt
const slim=()=>{S.slim=!S.slim;ls.set("slim",S.slim);shell();drawArt()};
addEventListener("keydown",e=>{
  if(inSetup()||$("dialog[open]"))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="b"){e.preventDefault();slim();return}
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==="z"&&UNDO&&Date.now()-UNDO.at<6e4&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&!(S.view==="post"&&S.stage==="schnitt")){e.preventDefault();const{t,fn}=UNDO;fn();return toast(`Zurückgenommen: ${t}`)}
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||!/^Arrow(Left|Right)$/.test(e.key)||!PMENU.el.hidden||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  const f=S.view==="heute"?A.week:S.view==="plan"&&S.planMode==="monat"?A.month:null;
  if(f){e.preventDefault();f(e.key==="ArrowLeft"?-1:1)}
});
const MA={slim,early:()=>{S.early=true;render()},setgo:i=>setPanels()[i]?.scrollIntoView({behavior:calm()?"auto":"smooth",block:"start"}),pmenu:(id,b)=>{if(!PMENU.el.hidden&&PMENU.id===id)return closeMenu(true);const r=b.getBoundingClientRect();openMenu(id,r.left,r.bottom+4,b)}};
