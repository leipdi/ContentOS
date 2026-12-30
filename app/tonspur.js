// Geräusche als Blöcke in der Zeitleiste: verschieben, an beiden Rändern kürzen, lauter oder leiser, verdoppeln.
// Ein Geräusch hängt an einer Stelle der Aufnahme: {id,s,t,k,a?,d?,v?}. a ist sein Beginn im Klang, d die Länge, v die Lautstärke (1 ist normal).
const Tonspur = (() => {
  const sel = () => X.snd.find(o => o.id === X.selN), full = o => Sfx.len(o.k) || 1, len = o => Math.max(.05, Math.min(o.d ?? 1e9, full(o) - (o.a || 0)));
  const high = () => X.snd.length ? GL : 0, play = o => Sfx.play(o.k, X.E.sfxVol * (o.v ?? 1), o.a, o.d);
  const spans = () => { const L = pl(), T = Cut.total(L); return Hilfe.placed(L).map(({ o, at }) => { const g0 = toSrc(at + .002), g1 = toSrc(Math.min(T, at + len(o) * spd()) - .002); return { o, at, g0, g1: g1 < g0 ? g0 + len(o) : g1 } }) };
  // So legen, dass der Klang genau bei at einsetzt
  const put = (o, at) => { const l = Hilfe.lead(o), q = Covers.source(at + (l - (o.a || 0)) * spd()); o.s = q.s; o.t = +(q.t - l).toFixed(3) };
  const sort = () => X.snd.sort((a, b) => a.s - b.s || a.t - b.t);
  const tab = () => { X.tab = 'ton'; $$('[data-a="et"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === 'ton')) };
  function add(k, at) { const o = { id: uid(), k }; change(() => { put(o, at); X.snd.push(o); sort(); X.E.sfx = true; X.selN = o.id; X.selO = X.selB = null }); tab(); edDraw(); play(o) }

  /* ---------- Zeichnen ---------- */
  // Die Länge steht erst fest, wenn der Klang geladen ist
  const asked = new Set;
  function lane(c, { k, x0, x1, main, dim, ink }) {
    const L = X.snd.length ? spans() : [], y = wb(), miss = L.filter(q => !Sfx.len(q.o.k) && !asked.has(q.o.k)); if (miss.length) { miss.forEach(q => asked.add(q.o.k)); Sfx.ready(miss.map(q => ({ snd: q.o.k }))).then(drawWave) }
    for (const { o, g0, g1 } of L) {
      const x = g0 * k, w = Math.max(10, (g1 - g0) * k), on = o.id === X.selN; if (x > x1 || x + w < x0) continue;
      c.fillStyle = on ? main : dim; c.beginPath(); c.roundRect(x, y + 1, w, GL - 5, 6); c.fill(); if (!on) { c.strokeStyle = ink; c.globalAlpha = .5; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1 }
      c.save(); c.beginPath(); c.rect(x + 4, y, w - 8, GL); c.clip(); c.fillStyle = Motion.on(hex(on ? main : toHex(dim), '#333333')); c.fillText(Sfx.NAMES[o.k] || o.k, Math.max(x + 7, x0 + 4), y + GL / 2 - 1); c.restore();
    }
  }

  /* ---------- Ziehen ---------- */
  let drag = null;
  function grab(e, cv, r, g, tol) {
    const q = spans().reverse().find(q => g >= q.g0 - tol && g <= Math.max(q.g1, q.g0 + 10 / TL.W * srcTotal()) + tol); X.selN = q?.o.id || null; X.selO = X.selB = X.selW = null; tab();
    if (q) { const edge = Math.min(tol, (q.g1 - q.g0) / 4), { o } = q; drag = { o, at: q.at, from: Covers.toOut(g), mode: g < q.g0 + edge ? 'a' : g > q.g1 - edge ? 'd' : '', a: o.a || 0, len: len(o), x: e.clientX, r, T: srcTotal(), s: snap(), was: { ...o } }; cv.setPointerCapture(e.pointerId); seekTo(q.at) }
    edPanel(); drawWave();
  }
  const cutTo = (o, a, d) => { const F = full(o); a = +clampN(a, 0, F - .05).toFixed(3); d = +clampN(d, .05, F - a).toFixed(3); if (a) o.a = a; else delete o.a; if (a + d < F - .005) o.d = d; else delete o.d };
  document.addEventListener('pointermove', e => {
    if (!drag) return; if (!drag.moved && Math.abs(e.clientX - drag.x) < 3) return; drag.moved = true;
    const { o, at, from, mode, a, len, r, T } = drag, by = Covers.toOut((TL.x + e.clientX - r.left) / TL.W * T) - from, end = a + len;
    if (mode === 'a') { const x = clampN(a + by / spd(), 0, end - .05); cutTo(o, x, end - x) } else if (mode) cutTo(o, a, len + by / spd()); else put(o, clampN(at + by, 0, Math.max(0, Cut.total(pl()) - .05)));
    X.env = null; drawWave();
  });
  document.addEventListener('pointerup', () => { const d = drag; drag = null; if (!d?.moved) return; sort(); X.hist.push(d.s); X.redo = []; keepEdit(); edDraw() });
  document.addEventListener('pointercancel', () => { if (drag?.moved) { for (const k of ['a', 'd']) delete drag.o[k]; Object.assign(drag.o, drag.was); X.env = null; drawWave() } drag = null });

  /* ---------- Bedienfeld ---------- */
  const pc = v => Math.round(v * 100) + ' %', num = v => +Number(v).toFixed(2);
  function form() {
    const o = sel(); if (!o) return ''; const F = full(o);
    return `<div class="head"><h3>${esc(Sfx.NAMES[o.k] || o.k)}</h3><button data-a="snsel">Fertig</button></div>
    <label class="f rg"><span>Lautstärke<output>${pc(o.v ?? 1)}</output></span><input type="range" aria-label="Lautstärke" data-sn="v" min="0" max="2" step="0.05" value="${o.v ?? 1}"></label>
    <div class="g2"><label class="f">Vorn weg, Sekunden<input type="number" data-sn="a" min="0" max="${num(F - .05)}" step="0.05" value="${num(o.a || 0)}"></label><label class="f">Länge, Sekunden<input type="number" data-sn="d" min="0.05" max="${num(F)}" step="0.05" value="${num(len(o))}"></label></div>
    <p class="small sub">In der Zeitleiste ziehst du den Block an eine andere Stelle oder kürzt ihn an den Rändern.</p>
    <div class="row"><button data-a="snplay">Anhören</button><button data-a="snhere">An den Zeiger setzen</button><button data-a="sndup">Verdoppeln</button><button class="danger" data-a="hsdel" data-id="${esc(o.id)}">Entfernen</button></div>`;
  }
  function input(t) {
    const o = sel(), k = t.dataset.sn, v = +t.value || 0; if (!o) return true; typed(() => drawWave());
    if (k === 'v') { if (v === 1) delete o.v; else o.v = v; t.closest('.rg').querySelector('output').textContent = pc(v) } else if (k === 'a') cutTo(o, v, (o.a || 0) + len(o) - v); else cutTo(o, o.a || 0, v);
    X.env = null; drawWave(); return true;
  }
  Object.assign(EA, {
    snsel: () => { X.selN = null; edPanel(); drawWave() }, snplay: () => play(sel()),
    snhere: () => { change(() => { put(sel(), X.t); sort() }); edDraw() },
    sndup: () => { const o = sel(), at = Hilfe.placed(pl()).find(q => q.o === o)?.at ?? X.t, n = { ...o, id: uid() }; change(() => { put(n, Math.min(Math.max(0, Cut.total(pl()) - .05), at + (len(o) + .1) * spd())); X.snd.push(n); sort(); X.selN = n.id }); edDraw() },
  });
  return { high, lane, grab, form, input, add, play, spans };
})();
