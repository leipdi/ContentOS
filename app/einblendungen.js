// Eigene Clips und Bilder über der Stimme: Bedienfeld „Clips“, Spur in der Zeitleiste, Vorschau.
// Wo sie liegen und wie lange, rechnet Edit.cover (edit.js) aus, gezeichnet werden sie in cut.js.
// X.br sind die Einträge im Schnitt, X.bm die geladenen Dateien dazu: Schlüssel → {video|img, file, dur, w, h, audio}.
const Covers = (() => {
  const key = b => b.src || b.f, media = b => X.bm.get(key(b)), sel = () => X.br.find(b => b.id === X.selB);
  const placed = L => Edit.cover(X.br, L).map(o => ({ ...o, m: media(o.b) })).filter(o => o.m?.video || o.m?.img);
  const all = () => Edit.cover(X.br, pl());

  /* ---------- Dateien ---------- */
  async function fetchOne(b, home) {
    if (b.kind === 'bild') { const e = logoImg(b.src); for (let i = 0; i < 100 && !e.img; i++) await new Promise(r => setTimeout(r, 50)); if (!e.img) throw { code: 'fehlt' }; return image(e.img) }
    const file = await Medien.getClip(b.p || home, b.f), m = await Cut.load(file, b.name, false); if (!m.w) throw { code: 'format' }; if (b.vol) m.audio = await Cut.sound(file); return m;
  }
  const image = i => ({ img: { src: i, w: i.naturalWidth, h: i.naturalHeight, rot: 0 }, w: i.naturalWidth, h: i.naturalHeight, dur: 1e9 });
  let loading = Promise.resolve();
  // keep: nichts wegräumen, weil „Rückgängig“ den vorigen Schnitt samt Clips noch zurückholen kann
  function load(p, keep) {
    for (const m of X.bm.values()) if (m.url) URL.revokeObjectURL(m.url);
    const map = X.bm = new Map(), list = [...X.br];
    loading = (async () => {
      for (const b of list) if (!map.has(key(b))) try { map.set(key(b), await fetchOne(b, p.id)) } catch (e) { console.warn('Clip fehlt:', b.name, e); map.set(key(b), { fehlt: true }) }
      if (X.id !== p.id || X.bm !== map) return; X.env = null; if ($('#ev') && !X.play) edDraw(); if (keep) return;
      // Nichts wegräumen, was irgendein Schnitt noch benutzt, auch der eines kurzen Videos
      const used = new Set(Object.values(S.posts).flatMap(q => [q.film?.mus?.f, ...[q.edit, ...(q.cutv || []).map(v => v.edit)].flatMap(e => [e?.mus?.f, e?.E?.lut?.f, ...(e?.more || []).map(m => m.f), ...(e?.br || []).map(b => b.f)])])); X.br.forEach(b => used.add(b.f)); X.srcs.forEach(s => used.add(s.f)); used.add(X.mus?.f); used.add(X.E.lut?.f); await Medien.tidyClips(p.id, used).catch(() => {});
    })();
  }
  // Vor dem Speichern: alles geladen? Liefert, wie viele Dateien auf diesem Gerät fehlen
  async function ready() {
    await loading;
    for (const b of X.br) { const m = media(b); if (b.vol && m?.video && m.audio === null) m.audio = await Cut.sound(m.file) || undefined }
    return new Set(all().map(o => o.b).filter(b => { const m = media(b); return !m || m.fehlt })).size;
  }

  /* ---------- Hinzufügen ---------- */
  let target = null;
  function pick(to) { target = to; $('#brfile')?.remove(); const i = document.createElement('input'); i.type = 'file'; i.id = 'brfile'; i.accept = 'video/*,image/*'; i.multiple = true; i.hidden = true; document.body.append(i); i.onchange = () => { const f = [...i.files]; i.remove(); add(f) }; i.click() }
  // own: liegt die Datei schon im Ordner, wird sie nicht noch einmal kopiert
  async function add(files, src, own) {
    const home = X.id, made = [], to = target || { ...here() }, map = X.bm; let bad = 0; pause();
    const say = t => { const m = $('#brmsg'); if (m) m.textContent = t };
    for (const [i, f] of files.entries()) {
      say(`Lade ${f.name} (${i + 1} von ${files.length}) …`);
      try {
        const b = { id: uid(), name: f.name.slice(0, 120), a: 0, how: 'voll', vol: 0, ...(src ? { q: src } : {}) };
        if (f.type.startsWith('image/')) { const src = await putImage(f); if (!src) return say(''); Object.assign(b, { kind: 'bild', src, move: true }); const m = await fetchOne(b, home), [w, h] = FMX[X.E.format], q = m.w / m.h / (w / h); map.set(src, m); if (q > 1.4 || q < .7) b.how = 'ganz' /* Screenshots sollen lesbar bleiben */ }
        else { const m = await Cut.load(f, f.name, false); if (!m.w) throw { code: 'format' }; Object.assign(b, { kind: 'video', len: +m.dur.toFixed(3), ...(own || { f: await Medien.addClip(home, f, f.name.slice(0, 120), m.dur) }) }); map.set(b.f, m) }
        made.push(b);
      } catch (e) { console.warn(e); bad++; oops(e?.code === 'format' ? `„${f.name}“ kann dieser Browser nicht öffnen. Bei iPhone-Videos hilft: Einstellungen, Kamera, Formate, „Maximale Kompatibilität“.` : `„${f.name}“ konnte nicht übernommen werden. Ist noch genug Platz auf der Festplatte?`) }
    }
    say(''); if (!made.length || X.id !== home) return;
    change(() => {
      // Mehrere auf einmal liegen hintereinander
      const L = pl(); let at = Edit.spot(to, L) ?? X.t;
      for (const b of made) { b.d = +Math.min(b.len || 1e9, made.length === 1 && to.d || (b.kind === 'bild' ? 3 : 4)).toFixed(3); Object.assign(b, made.length === 1 ? { s: to.s, t: to.t } : source(at)); at += b.d; X.br.push(b) }
      // Eine Idee ist erledigt, sobald dort ein Clip liegt
      if (to.idea) X.idea = X.idea.filter(o => o.id !== to.idea);
      X.br.sort((a, b) => a.s - b.s || a.t - b.t); X.selB = made[0].id; X.selO = null;
    });
    tab(); edDraw(); show(made[0]); if (!bad) toast(made.length === 1 ? 'Liegt jetzt über deiner Stimme' : `${made.length} Clips liegen hintereinander über deiner Stimme`, 'Rückgängig', cutBack());
  }
  const source = t => { const L = pl(), p = L[Cut.at(L, t)]; return p ? { s: p.s, t: +(p.a + clampN(t - p.at, 0, p.len - .01)).toFixed(3) } : { s: 0, t: 0 } };
  const tab = () => { X.tab = 'clips'; $$('[data-a="et"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === 'clips')) };
  const show = b => { const L = all().filter(o => o.b === b), o = L[0]; if (o && !L.some(o => X.t >= o.at && X.t < o.at + o.dur && b.mit)) seekTo(o.at + Math.min(.4, o.dur / 2)) };

  /* ---------- Vorschau ---------- */
  const time = (o, t) => Math.min(o.m.dur - .02, (o.a ?? o.b.a ?? 0) + Math.max(0, t - o.at));
  const pic = (E, t) => { const o = Cut.over(E, t); return !o ? null : o.m.img || (o.m.video.readyState > 1 ? o.m.video : null) };
  const seek = async (E, t) => { const o = Cut.over(E, t); if (o?.m.video) await Cut.seek(o.m.video, time(o, t)) };
  // Beim Abspielen läuft der Clip selbst mit. Der nächste wartet schon an seiner ersten Stelle
  let now = null, next = null;
  function run(E, t) {
    const o = Cut.over(E, t); if (o !== now) { if (now?.m.video && now.m !== o?.m) now.m.video.pause(); now = o;
      if (o?.m.video) { const v = o.m.video; v.muted = !o.b.vol; v.volume = clampN(o.b.vol || 0, 0, 1); v.playbackRate = spd(); if (Math.abs(v.currentTime - time(o, t)) > .08) v.currentTime = time(o, t); v.play().catch(() => {}) } }
    else if (o?.m.video && !o.m.video.seeking && Math.abs(o.m.video.currentTime - time(o, t)) > .3) o.m.video.currentTime = time(o, t);
    const n = E.bro.find(q => q.at > t); if (n !== next) { next = n; if (n?.m.video && n.m !== o?.m) n.m.video.currentTime = n.a ?? n.b.a ?? 0 }
  }
  function stop() { now = next = null; for (const m of X.bm.values()) if (m.video) { m.video.pause(); m.video.muted = true } }

  /* ---------- Spur in der Zeitleiste ---------- */
  // Ein Clip reicht vom ersten bis zum letzten Moment, den er bedeckt, auch über rausgeschnittene Stellen hinweg
  const spans = () => { const T = Cut.total(pl()); return all().map(o => ({ ...o, g0: toSrc(o.at + .002), g1: toSrc(Math.min(T, o.at + o.dur) - .002) })).map(o => o.g1 < o.g0 ? { ...o, g1: o.g0 + o.dur } : o).reduce((L, o) => { const q = o.b.mit && L.find(q => q.b === o.b); if (q) { q.g0 = Math.min(q.g0, o.g0); q.g1 = Math.max(q.g1, o.g1) } else L.push(o); return L }, []) };
  function lane(c, { k, x0, x1, main, dim, ink }) {
    for (const { b, g0, g1 } of X.br.length ? spans().sort((a, b) => !!b.b.mit - !!a.b.mit) : []) {
      const x = g0 * k, w = Math.max(8, (g1 - g0) * k), on = b.id === X.selB; if (x > x1 || x + w < x0) continue;
      c.fillStyle = on ? main : dim; c.beginPath(); c.roundRect(x, GL + 1, w, GL - 4, 6); c.fill(); if (!on) { c.strokeStyle = ink; c.globalAlpha = .5; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1 }
      c.save(); c.beginPath(); c.rect(x + 4, GL, w - 8, GL); c.clip(); c.fillStyle = Motion.on(hex(on ? main : toHex(dim), '#333333')); c.fillText(b.name, Math.max(x + 7, x0 + 4), GL * 1.5); c.restore(); Keys.dots(c, b, x, k, GL * 1.8);
    }
  }
  const toOut = g => { const L = pl(), B = tape(); for (const p of L) { const a = toTape(p.s, p.a, p.a + .002, B); if (g < a) return p.at; if (g <= a + p.len) return p.at + g - a } return Cut.total(L) };
  let drag = null;
  function grab(e, cv, r, g, tol) {
    const q = spans().sort((a, b) => !!b.b.mit - !!a.b.mit).reverse().find(q => g >= q.g0 - tol && g <= q.g1 + tol); X.selB = q?.b.id || null; X.selO = null;
    if (q?.b.mit) { tab(); seekTo(toOut(g)) }
    else if (q) { tab(); drag = { b: q.b, at: q.at, from: toOut(g), end: Math.abs(g - q.g1) < tol * 1.4, r, T: srcTotal(), x: e.clientX, d: q.b.d, s: snap() }; cv.setPointerCapture(e.pointerId); show(q.b) }
    edPanel(); drawWave();
  }
  const room = b => Math.min(Edit.BMAX, b.kind === 'video' && b.len ? b.len - (b.a || 0) : Edit.BMAX);
  document.addEventListener('pointermove', e => {
    if (!drag) return; if (!drag.moved && Math.abs(e.clientX - drag.x) < 3) return; drag.moved = true;
    const { b, at, from, end, r, T, d } = drag, t = toOut((TL.x + e.clientX - r.left) / TL.W * T);
    if (end) b.d = +clampN(d + t - from, .5, room(b)).toFixed(3); else Object.assign(b, source(clampN(at + t - from, 0, Math.max(0, Cut.total(pl()) - .3))));
    X.env = null; drawWave(); paint();
  });
  document.addEventListener('pointerup', () => { const d = drag; drag = null; if (!d?.moved) return; X.br.sort((a, b) => a.s - b.s || a.t - b.t); X.hist.push(d.s); X.redo = []; keepEdit(); edDraw(); show(d.b) });

  /* ---------- Bedienfeld ---------- */
  const num = (k, v) => k === 'a' ? nf(v, 1) + ' s' : Math.round(v * 100) + ' %';
  const slider = (b, k, l, a, z, st, d) => `<label class="f rg"><span>${l}<output>${num(k, b[k] ?? d)}</output></span><input type="range" aria-label="${l}" data-br="${k}" min="${a}" max="${z}" step="${st}" value="${b[k] ?? d}"></label>`;
  const form = b => {
    const m = media(b), video = b.kind === 'video';
    return `<div class="head"><h3>${esc(b.name)}</h3><button data-a="brsel" data-id="">Fertig</button></div>${m?.fehlt ? `<p class="note">Diese Datei liegt nicht auf diesem Gerät. Nimm den Clip heraus und füg ihn neu hinzu.</p>` : ''}
    ${b.q?.page ? `<p class="small sub">Von <a href="${esc(b.q.byUrl || b.q.page)}" target="_blank" rel="noopener">${esc(b.q.by || 'unbekannt')}</a> auf <a href="${esc(b.q.page)}" target="_blank" rel="noopener">${esc(b.q.site)}</a></p>` : ''}
    <div class="tpls three">${Object.entries(Edit.HOW).map(([k, n]) => `<button data-a="brhow" data-id="${k}" aria-pressed="${b.how === k}">${n}</button>`).join('')}</div>
    ${b.mit ? `<p class="small sub">Läuft genau mit deiner Aufnahme mit. Schneidest du etwas heraus, fehlt es hier auch.</p><div class="row"><button data-a="brsplit">Hier teilen</button><button class="danger" data-a="brdel" data-id="${esc(b.id)}">Entfernen</button></div><p class="small sub">Teil ihn am Zeiger, wenn du zwischendurch nur dich zeigen willst.</p>` : `<label class="f">Sekunden<input type="number" data-br="d" min="0.5" max="${nfix(room(b))}" step="0.1" value="${nfix(b.d)}"></label>
    ${video && b.len > 1 ? slider(b, 'a', 'Clip beginnt bei', 0, nfix(Math.max(0, b.len - .5)), .1, 0) : ''}${b.kf?.length || b.how === 'ganz' || b.how === 'halb' && !video ? '' : slider(b, 'fx', 'Links oder rechts', 0, 1, .01, .5) + slider(b, 'fy', 'Oben oder unten', 0, 1, .01, .5)}
    <label class="row nowrap ck"><input type="checkbox" data-br="move"${b.move ? ' checked' : ''}> Langsam näher kommen</label>${video ? slider(b, 'vol', 'Ton des Clips', 0, 1, .05, 0) : ''}
    <div class="row"><button data-a="brhere">An den Zeiger setzen</button><button class="danger" data-a="brdel" data-id="${esc(b.id)}">Entfernen</button></div>`}${Keys.itemPanel(b)}`;
  };
  const nfix = v => +Number(v).toFixed(1);
  const panel = () => {
    const b = sel(); if (b) return form(b); const P = all();
    return `<p>Zeig, wovon du sprichst: Leg Videos oder Bilder über dein Video. Deine Stimme und die Untertitel laufen weiter.</p>
    <div class="row"><button class="pri" data-a="bradd">Clip oder Bild wählen</button>${window.LOCAL ? '<button data-a="fcopen">Freie Clips suchen</button>' : ''}<span class="sub small">Beginnt bei <span id="gat" class="num">${mm(X.t)}</span></span></div><p id="brmsg" class="small" role="status"></p>
    ${X.br.length ? `<div class="ovl">${X.br.map(b => { const o = P.find(o => o.b === b), m = media(b); return `<div><button data-a="brsel" data-id="${esc(b.id)}"><b>${esc(b.name)}</b><small>${m?.fehlt ? 'Fehlt auf diesem Gerät' : `${secs(o ? P.filter(o => o.b === b).reduce((a, o) => a + o.dur, 0) / spd() : b.d)}, ${esc(Edit.HOW[b.how] || '')}`}</small></button><span class="num sub small">${o ? mm(o.at) : 'raus'}</span><button class="icon" data-a="brdel" data-id="${esc(b.id)}" aria-label="Entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button></div>` }).join('')}</div>` : `<p class="small sub">Noch genauer geht es im Text: Markier dort Wörter und tipp auf „Clip hier“. Dann liegt der Clip genau über diesen Wörtern.</p>`}
    ${Hilfe.ideas()}
    <p class="small sub">Die Dateien werden in deinen ContentOS-Ordner kopiert und nirgends hochgeladen.</p>`;
  };
  function input(t) {
    const k = t.dataset.br, b = sel(); if (!k || !b) return false;
    typed(() => { if (k === 'a' || k === 'd') edDraw(); else drawWave() });
    b[k] = t.type === 'checkbox' ? t.checked : +t.value || 0; b.d = +clampN(b.d, .5, Math.max(.5, room(b))).toFixed(3);
    const o = t.closest('.rg')?.querySelector('output'); if (o) o.textContent = num(k, b[k]);
    X.env = null; if (k === 'a') show(b); else paint(); return true;
  }
  return { placed, load, ready, pick, take: (to, file, src, own) => { target = to; return add([].concat(file), src, own) }, pic, seek, run, stop, lane, grab, toOut, panel, input, sel, show, source };
})();
EP.clips = () => Covers.panel();
Object.assign(EA, {
  bradd: () => Covers.pick({ ...here() }),
  // Genau über den markierten Wörtern
  brword: () => { if (!X.selW) return; const [i, j] = X.selW, W = X.words.slice(i, j + 1).filter(w => Edit.kept(X.segs, w)); if (!W.length) return toast('Diese Stelle ist rausgeschnitten.'); const L = pl(), a = { s: W[0].s, t: +Math.max(0, W[0].a - .05).toFixed(3) }, x = Edit.spot(a, L), z = Edit.spot({ s: W.at(-1).s, t: W.at(-1).b - .02 }, L); Covers.pick({ ...a, d: x != null && z != null ? Math.max(.8, z - x + .1) : undefined }) },
  brsel: id => { X.selB = id || null; X.selO = null; pause(); edPanel(); drawWave(); const b = Covers.sel(); if (b) Covers.show(b) },
  brhow: id => { change(() => Covers.sel().how = id); edDraw() },
  brsplit: () => { const b = Covers.sel(), c = Covers.source(X.t); if (!b || c.s !== b.s || c.t < b.t + .3 || c.t > b.t + b.d - .3) return toast('Stell den Zeiger auf eine Stelle mitten im Clip.'); change(() => { const n = { ...Edit.part(b, c.t, b.t + b.d), id: uid() }; Object.assign(b, Edit.part(b, b.t, c.t)); X.br.splice(X.br.indexOf(b) + 1, 0, n); X.selB = n.id }); edDraw(); toast('Geteilt. Der hintere Teil ist gewählt.', 'Rückgängig', cutBack()) },
  brhere: () => { change(() => { Object.assign(Covers.sel(), here()); X.br.sort((a, b) => a.s - b.s || a.t - b.t) }); edDraw() },
  brdel: id => { change(() => { X.br = X.br.filter(b => b.id !== id); X.selB = null }); edDraw(); toast('Clip entfernt', 'Rückgängig', cutBack()) }
});
