// Medien im Schnitt: mehrere Videos importieren, in der Ablage sammeln und in die Zeitleiste ziehen.
// Importierte Videos sind Quellen wie die Aufnahme selbst (X.srcs). Was noch nicht im Video ist, steht mit seiner Nummer in X.pool. Die Regeln stehen in edit.js („Ablage“).
const Ablage = (() => {
  const idle = i => Edit.idle(X, i), isVid = f => f.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(f.name), isPic = f => f.type.startsWith('image/');
  // Importierte Videos, in die noch niemand hineingehört hat, sobald der übrige Text erkannt ist
  function unheard() { const N = X.heard ? X.srcs.flatMap((s, i) => s.f && !s.gehoert && s.audio ? [i] : []) : []; if (N.length || X.unheard) { const all = new Set([...(X.unheard || []), ...N]); X.unheard = all.size ? all : null } }

  /* ---------- Importieren ---------- */
  let busy = false;
  // at: Ziel in der Zeitleiste, {up} über der Stimme oder {to} im Video. Ohne at kommt alles nur in die Ablage
  async function add(files, at) {
    const id = X.id, L = X.srcs, V = files.filter(isVid), P = files.filter(isPic), say = t => { const m = $('#medmsg'); if (m) m.textContent = t }; if (busy) return toast('Der letzte Import läuft noch.');
    if (!V.length && !P.length) return oops('Hier gehen nur Videos und Bilder.'); pause(); busy = true; const made = [];
    // Bilder haben keinen Ton und keine Länge, sie liegen immer über dem Video
    try {
      if (P.length || at?.up) { await Covers.take(at?.up || here(), at?.up ? files.filter(f => isVid(f) || isPic(f)) : P); if (at?.up) return }
      if (V.length && X.tab !== 'medien') EA.et('medien');
      for (const [i, f] of V.entries()) {
        say(`Lade und höre rein: ${f.name} (${i + 1} von ${V.length}) …`);
        try { const s = await Cut.load(f, f.name.slice(0, 120)); if (!s.w) throw { code: 'format' }; const key = await Medien.addClip(id, f, s.name, s.dur); if (X.id !== id || X.srcs !== L) { if (X.halt?.id === id) oops('Der Import ist abgebrochen: Der Schnitt wurde in einem anderen Fenster geändert. Lade den neuen Stand und importiere noch einmal.'); return } made.push(L.push(Object.assign(s, { f: key })) - 1); Edit.fill(X, L.map(s => s.dur)); keepEdit() }
        catch (e) { console.warn(e); oops(e?.code === 'format' ? `„${f.name}“ kann dieser Browser nicht öffnen. Bei iPhone-Videos hilft: Einstellungen, Kamera, Formate, „Maximale Kompatibilität“.` : `„${f.name}“ konnte nicht übernommen werden. Ist noch genug Platz auf der Festplatte?`) }
      }
    } finally { busy = false; say('') }
    if (!made.length) return; unheard(); if (X.E.tune) await Hilfe.match(true); if (X.srcs !== L) return; if (at) insert(made, at.to); else { edDraw(); toast(made.length === 1 ? 'Liegt in der Ablage' : `${made.length} Videos liegen in der Ablage`) }
    if (X.unheard && Ears.can() && ls.get('ears', 0)) hear();
  }
  function pick() { $('#medfile')?.remove(); const i = document.createElement('input'); i.type = 'file'; i.id = 'medfile'; i.accept = 'video/*,image/*'; i.multiple = true; i.hidden = true; document.body.append(i); i.onchange = () => { const f = [...i.files]; i.remove(); add(f) }; i.click() }

  /* ---------- Ins Video und zurück ---------- */
  function insert(list, to) {
    const was = list.every(idle); pause(); change(() => { for (const i of list) Edit.insert(X, i, X.srcs[i].dur, to); X.sel = -1; if (!X.heard && !X.unheard && X.words.length) realign() }); edDraw();
    const g = X.segs.find(g => g.s === list[0] && g.on), at = g && toOutT(g.s, g.a + .02); if (at != null) seekTo(at); toast(was ? 'Im Video' : 'Verschoben', 'Rückgängig', cutBack());
  }
  const over = (i, to) => { const s = X.srcs[i]; return Covers.take(to, s.file.name ? s.file : new File([s.file], s.name, { type: s.file.type }), undefined, s.f ? { f: s.f, ...(s.p ? { p: s.p } : {}) } : undefined) };
  // Ohne neu zu laden: Nur die Nummern dahinter rücken auf. Die Datei selbst räumt ContentOS später weg
  function drop(i) {
    const id = X.id, s = X.srcs[i]; if (!s?.f || !idle(i)) return; if (X.hearing) return toast('Warte, bis die Sprache erkannt ist.'); pause(); keepEdit();
    const to = new Map(X.srcs.map((_, k) => k).filter(k => k !== i).map((k, j) => [k, j])), e = Edit.renumber(S.posts[id].edit, to, to.size).ed, un = [...(X.unheard || [])].filter(k => k !== i).map(k => to.get(k));
    X.srcs = X.srcs.filter(x => x !== s); URL.revokeObjectURL(s.url); Stimme.free(s); adopt(e); Object.assign(X, { hist: [], redo: [], sel: -1, selW: null, env: null, unheard: un.length ? new Set(un) : null }); keepEdit(); render();
    toast('Aus der Ablage entfernt', 'Rückgängig', () => X.id === id && $('#ev') ? add([new File([s.file], s.name, { type: s.file.type })]) : GONE);
  }

  /* ---------- Bedienfeld ---------- */
  const thumb = s => { if (!s.pic && s.video.readyState > 1) { const c = document.createElement('canvas'), k = 96 / Math.max(s.w, s.h); c.width = Math.max(1, s.w * k); c.height = Math.max(1, s.h * k); c.getContext('2d').drawImage(s.video, 0, 0, c.width, c.height); s.pic = c.toDataURL('image/jpeg', .7) } return s.pic || '' };
  const whole = (s, i) => X.cuts.some(c => c.s === i && c.on && c.a === 0 && c.b >= s.dur - .01);
  const panel = () => `<div class="row"><button class="pri" data-a="medadd">Videos hinzufügen</button></div><p id="medmsg" class="small" role="status"></p>
    <div class="ovl med">${X.srcs.map((s, i) => { const off = idle(i), n = esc(s.name), pic = thumb(s); return `<div draggable="true" data-zug="med:${i}"><span class="pic">${pic ? `<img src="${pic}" alt="" draggable="false">` : ''}</span><div><b title="${n}">${n}</b><small>${secs(s.dur)}, ${off ? 'in der Ablage' : 'im Video'}</small></div>
      ${off ? `<button data-a="medin" data-id="${i}" aria-label="${n} hinten anfügen">Anfügen</button><button data-a="medover" data-id="${i}" aria-label="${n} am Zeiger über die Stimme legen">Darüber</button>${s.f ? `<button class="icon" data-a="meddel" data-id="${i}" aria-label="${n} aus der Ablage entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button>` : ''}`
      : `${s.audio && whole(s, i) ? `<button data-a="medpause" data-id="${i}" aria-label="Pausen aus ${n} entfernen">Pausen raus</button>` : ''}${X.srcs.length > 1 ? `<button data-a="medout" data-id="${i}" aria-label="${n} aus dem Video nehmen">Herausnehmen</button>` : ''}`}</div>` }).join('')}</div>
    <p class="small sub">Zieh ein Video in die Zeitleiste: auf den Ton, dann läuft es dort im Video. Oder darüber, dann liegt es als Clip über deiner Stimme. Dateien kannst du auch direkt aus dem Ordner hineinziehen.</p>
    <p class="small sub">Hinzugefügte Videos werden in deinen ContentOS-Ordner kopiert und nirgends hochgeladen.</p>`;

  /* ---------- Ziehen und Ablegen ---------- */
  let zug = null, over_ = null;
  const files = e => e.dataTransfer?.types?.includes('Files'), stop = () => { zug = null; if (over_) { over_ = null; drawWave() } };
  function spot(e) {
    const r = $('#wc').getBoundingClientRect(), g = (TL.x + e.clientX - r.left) / TL.W * srcTotal(); if (zug?.[0] === 'snd') return { g, text: Sfx.NAMES[zug[1]], y: 0 };
    const up = e.clientY - r.top < lane() || !zug && [...e.dataTransfer.items].every(i => i.type.startsWith('image/')); if (up) return { g, up, text: 'Über die Stimme', y: 0 };
    const L = Edit.pieces(X.segs, X.ord), j = dropAt(g); return { g: dropX(L, j), to: L[j] ? { s: L[j].s, t: L[j].a } : null, text: 'Ins Video', y: lane() };
  }
  // Gelber Strich mit einem Wort dazu: So ist vor dem Loslassen klar, was passiert
  function mark(c, { k, x0, x1 }) {
    if (!over_) return; const x = clampN(over_.g * k, x0 + 2, x1 - 2), w = c.measureText(over_.text).width + 14, tx = Math.min(x, x1 - w); c.fillStyle = '#ffd84a'; c.fillRect(x - 2, over_.y, 4, wh() - over_.y); c.beginPath(); c.roundRect(tx, over_.y + 4, w, 22, 5); c.fill(); c.fillStyle = '#111'; c.fillText(over_.text, tx + 7, over_.y + 15.5);
  }
  document.addEventListener('dragstart', e => { const b = e.target.closest?.('[data-zug]'); if (!b) return; pause(); zug = b.dataset.zug.split(':'); e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', b.innerText) });
  document.addEventListener('dragover', e => { if (!edOpen() || !zug && !files(e)) return; if (!e.target.closest?.('#wv')) { if (over_) { over_ = null; drawWave() } return } e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; const q = spot(e), o = over_; over_ = q; if (!o || o.g !== q.g || o.text !== q.text) drawWave() });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget && over_) { over_ = null; drawWave() } });
  document.addEventListener('dragend', stop);
  document.addEventListener('drop', e => {
    if (!edOpen() || !zug && !files(e) || $('dialog[open]')) return stop(); const z = zug, F = [...e.dataTransfer.files], line = e.target.closest?.('#wv'), q = line && spot(e); stop(); if (e.target.closest?.('.drop,.bigdrop') || !e.target.closest?.('.ed')) return; e.preventDefault();
    const up = q && Covers.source(Covers.toOut(q.g));
    if (!z) return add(F, q && (q.up ? { up } : { to: q.to })); if (!q) return; if (z[0] === 'snd') return Tonspur.add(z[1], Covers.toOut(q.g)); q.up ? over(+z[1], up) : insert([+z[1]], q.to);
  });

  Object.assign(EA, {
    medadd: pick, medin: i => insert([+i], null), medover: i => over(+i, here()), meddel: i => drop(+i),
    medout: i => { const t = X.srcs[+i]; if (!X.segs.some(g => g.on && g.s !== +i)) return toast('Ein Video muss drin bleiben.'); pause(); change(() => { Edit.takeOut(X, +i, t.dur); X.ord ??= null; X.sel = -1 }); edDraw(); toast('Liegt wieder in der Ablage', 'Rückgängig', cutBack()) },
    medpause: i => { change(() => { X.cuts = X.cuts.filter(c => !(c.s === +i && c.on && c.a === 0)); recut() }); edDraw(); toast('Pausen sind raus', 'Rückgängig', cutBack()) },
  });
  return { add, unheard, panel, mark };
})();
EP.medien = () => Ablage.panel();
