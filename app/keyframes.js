// Keyframes im Schnitt: Zoom, Lage, Deckkraft und Ton an einzelnen Stellen festlegen, dazwischen geht es weich über. Grafiken und Clips haben ihre eigenen (o.kf).
// Gerechnet wird in edit.js (keys, keyAt, addKeys), gezeichnet in cut.js. Ein Keyframe hängt wie eine Grafik an einer Stelle der Aufnahme.
const Keys = (() => {
  const NEAR = .02, LOW = 20;
  // Am Ende eines Stücks knapp davor bleiben, sonst gehörte der Keyframe schon zum rausgeschnittenen Teil
  const spot = () => { const q = here(), p = pl()[Cut.at(pl(), X.t)]; return p ? { s: q.s, t: Math.min(q.t, +(p.b - .02).toFixed(3)) } : null };
  const hit = q => q && X.kf.find(k => k.s === q.s && Math.abs(k.t - q.t) < NEAR), own = q => !!q && X.kf.some(k => k.s === q.s);
  const value = q => { const k = Edit.keyAt(Edit.keys(X.kf, pl()), q.s, X.t), mid = X.E.fit === 'fit'; return { z: +(k?.z ?? 1).toFixed(3), x: +(k?.x ?? (mid ? .5 : X.E.fx)).toFixed(3), y: +(k?.y ?? (mid ? .5 : X.E.fy)).toFixed(3), o: +(k?.o ?? 1).toFixed(3), v: +(k?.v ?? 1).toFixed(3) } };
  const show = (f, v) => f === 'z' || f === 'gr' ? nf(v, 2) + '×' : Math.round(v * 100) + ' %';
  const rng = (f, l, a, b, st, at = 'kf') => `<label class="f rg"><span>${l}<output></output></span><input type="range" aria-label="${l}" data-${at}="${f}" min="${a}" max="${b}" step="${st}"></label>`;
  const panel = () => `<h3>Keyframes</h3><p class="small sub">Setz einen Keyframe, geh an eine spätere Stelle und stell dort einen anderen Zoom ein. Dazwischen fährt das Bild weich. In der Zeitleiste sind es Rauten, die du verschieben kannst.</p>
    <div class="row"><button data-a="kfset" id="kfb"></button>${X.kf.length ? '<button data-a="kfdel">Alle entfernen</button>' : ''}</div><div class="stack" id="kfs">${rng('z', 'Zoom an dieser Stelle', 1, Edit.ZMAX, .01)}${rng('x', 'Links oder rechts', 0, 1, .01)}${rng('y', 'Oben oder unten', 0, 1, .01)}${rng('o', 'Deckkraft', 0, 1, .01)}${rng('v', 'Lautstärke der Aufnahme', 0, 1, .01)}</div>`;
  /* ---------- Gewählte Grafik oder gewählter Clip ---------- */
  const item = () => X.selO ? X.ov.find(o => o.id === X.selO && o.mode !== 'voll') : X.selB ? Covers.sel() : null;
  // Wo das Teil im fertigen Video liegt: [Anfang, Dauer, Sekunden, die davon schon vorbei sind]. Ein mitgelaufener Clip hat mehrere Stücke
  const runs = o => o.tpl ? Cut.place(X.ov, pl()).filter(r => r.o === o).map(r => [r.at, r.dur, 0]) : Edit.cover(X.br, pl()).filter(r => r.b === o).map(r => [r.at, r.dur, Edit.since(r, r.at)]);
  const inItem = o => { const r = runs(o).find(([at, d]) => X.t >= at - .001 && X.t <= at + d + .001); return r ? r[2] + Math.max(0, X.t - r[0]) : null };
  const FIELDS = { gr: ['Größe', .4, 1.8], x: ['Links oder rechts', -.5, .5], y: ['Oben oder unten', -.3, .7], z: ['Zoom', 1, Edit.ZMAX], fx: ['Links oder rechts', 0, 1], fy: ['Oben oder unten', 0, 1], o: ['Deckkraft', 0, 1] };
  const itemPanel = o => `<h3>Keyframes</h3><p class="small sub">${o.kf?.length ? 'Stell den Zeiger auf eine andere Stelle und änder dort die Werte. Dazwischen geht es weich über.' : 'Damit bewegst du es über die Zeit oder blendest es ein und aus.'}</p><div class="row"><button data-a="ikset" id="ikb"></button>${o.kf?.length ? '<button data-a="ikdel">Alle entfernen</button>' : ''}</div>
    ${o.kf?.length ? `<div class="chips">${o.kf.map((k, i) => k.t >= 0 && k.t <= o.d + .01 ? `<button data-a="ikgo" data-id="${i}">${nf(k.t, 1)} s</button>` : '').join('')}</div><div class="stack" id="iks">${(o.tpl ? ['gr', 'x', 'y', 'o'] : ['z', 'fx', 'fy', 'o']).map(f => rng(f, FIELDS[f][0], FIELDS[f][1], FIELDS[f][2], .01, 'ik')).join('')}</div>` : ''}`;
  function itemSync() {
    const o = item(), b = $('#ikb'); if (!o || !b) return; const t = inItem(o), v = Edit.itemAt(o, t ?? 0); b.disabled = t == null; b.textContent = t == null ? 'Zeiger liegt daneben' : Edit.keyNear(o, t) ? 'Keyframe hier entfernen' : 'Keyframe hier setzen';
    for (const i of $$('#iks input')) { const f = i.dataset.ik; i.disabled = t == null; i.value = v[f]; $('output', i.closest('label')).textContent = show(f, v[f]) }
  }
  function itemPut(o, v) { const t = inItem(o); if (t != null) Edit.setKey(o, t, v); return t != null }
  function itemInput(t) { const o = item(), n = o?.kf?.length; if (!o || inItem(o) == null) return true; if (X.play) pause(); typed(() => o.kf.length === n ? drawWave() : (edPanel(), drawWave())); itemPut(o, { [t.dataset.ik]: +t.value }); X.env = null; paint(); return true }
  // Kleine Rauten auf dem Balken in der Zeitleiste
  const dots = (c, o, x, k, y) => { for (const q of o.kf || []) { if (q.t < 0 || q.t > o.d) continue; const m = x + q.t * k; c.beginPath(); c.moveTo(m, y - 4); c.lineTo(m + 4, y); c.lineTo(m, y + 4); c.lineTo(m - 4, y); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#111'; c.lineWidth = 1; c.stroke() } };
  // Regler und Knöpfe an die Stelle am Zeiger anpassen, ohne neu zu zeichnen: Sonst risse ein Regler beim Ziehen ab
  function sync() {
    itemSync();
    const q = spot(), k = hit(q), b = $('#kfb'), box = $('#kfs'); $('.trans [data-a="kfset"]')?.setAttribute('aria-pressed', !!k); if (!b || !box) return;
    b.textContent = k ? 'Keyframe hier entfernen' : 'Keyframe hier setzen'; box.hidden = !own(q); if (box.hidden) return; const v = value(q), face = X.E.fit === 'fill' && X.E.follow && X.face?.[q.s];
    for (const i of $$('input', box)) { const f = i.dataset.kf; i.value = v[f]; $('output', i.closest('label')).textContent = show(f, v[f]); i.closest('label').hidden = (f === 'x' || f === 'y') && !!face }
  }
  const put = (q, v) => { const k = hit(q); if (k) Object.assign(k, v); else { X.kf.push({ ...q, ...value(q), ...v }); X.kf.sort((a, b) => a.s - b.s || a.t - b.t) } };
  // Ein Regler ändert den Keyframe am Zeiger. Steht dort keiner, entsteht er
  function input(t) { const q = spot(); if (!q) return true; if (X.play) pause(); typed(() => drawWave()); put(q, { [t.dataset.kf]: +t.value }); X.env = null; paint(); return true }

  /* ---------- Rauten in der Zeitleiste ---------- */
  function lane(c, { k, x0, x1, B }) {
    const y = wb() - 11, now = hit(spot());
    for (const o of X.kf) { const x = toTape(o.s, o.t, o.t, B) * k; if (x < x0 - 8 || x > x1 + 8) continue; const r = o === now ? 8 : 6; c.globalAlpha = Edit.kept(X.segs, { s: o.s, a: o.t, b: o.t }) ? 1 : .5; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = o === now ? '#ffd84a' : '#fff'; c.fill(); c.strokeStyle = '#111'; c.lineWidth = 1.5; c.stroke() }
    c.globalAlpha = 1;
  }
  let drag = null;
  function grab(e, cv, r, g) {
    if (!X.kf.length || e.clientY - r.top < wb() - LOW) return false; const T = srcTotal(), px = o => Math.abs(toTape(o.s, o.t) - g) * TL.W / T, o = [...X.kf].sort((a, b) => px(a) - px(b))[0]; if (px(o) > 9) return false;
    drag = { o, g, t: o.t, r, T, s: snap() }; cv.setPointerCapture(e.pointerId); X.tab = 'bild'; X.selO = X.selB = null; $$('[data-a="et"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === 'bild')); edPanel(); go(o); return true;
  }
  const go = o => { const t = toOutT(o.s, o.t); if (t != null) seekTo(t); else drawWave() };
  document.addEventListener('pointermove', e => { if (!drag) return; const { o, g, t, r, T } = drag, dx = (TL.x + e.clientX - r.left) / TL.W * T - g; if (!drag.moved && Math.abs(dx) * TL.W / T < 3) return; drag.moved = true; o.t = +clampN(t + dx, 0, X.srcs[o.s].dur - .05).toFixed(3); X.env = null; drawWave() });
  document.addEventListener('pointerup', () => { const d = drag; drag = null; if (!d?.moved) return; X.kf = X.kf.filter(k => k === d.o || k.s !== d.o.s || Math.abs(k.t - d.o.t) >= NEAR).sort((a, b) => a.s - b.s || a.t - b.t); X.hist.push(d.s); X.redo = []; keepEdit(); edPanel(); go(d.o) });
  document.addEventListener('pointercancel', () => { if (drag?.moved) { drag.o.t = drag.t; X.env = null; drawWave() } drag = null });

  Object.assign(EA, {
    ikset: () => { pause(); const o = item(), t = o && inItem(o); if (t == null) return; const k = Edit.keyNear(o, t); change(() => { if (!k) return Edit.setKey(o, t, {}); o.kf = o.kf.filter(q => q !== k); if (!o.kf.length) delete o.kf }); edDraw() },
    ikdel: () => { change(() => { delete item().kf }); edDraw(); toast('Keyframes entfernt', 'Rückgängig', cutBack()) },
    ikgo: i => { pause(); const o = item(), k = o?.kf?.[i]; if (!k) return; const r = runs(o).find(([, d, s]) => k.t >= s - .01 && k.t <= s + d + .01); r ? seekTo(r[0] + Math.max(0, k.t - r[2])) : toast('Diese Stelle ist rausgeschnitten.') },
    kfset: () => { const o = item(); if (o && inItem(o) != null) return EA.ikset(); pause(); const q = spot(), k = hit(q); if (!q) return; change(() => { if (k) X.kf = X.kf.filter(o => o !== k); else put(q, {}) }); if (X.tab !== 'bild') EA.et('bild'); edDraw(); $('#kfb')?.scrollIntoView({ block: 'nearest' }) },
    kfdel: () => { change(() => X.kf = []); edDraw(); toast('Keyframes entfernt', 'Rückgängig', cutBack()) },
  });
  return { panel, sync, input, lane, grab, itemPanel, itemInput, itemPut, dots };
})();
