// Farbräder, Kurven und Farbdateien (LUT). Gerechnet wird in edit.js (bake), hier färbt die Grafikkarte das Bild damit und die Regler entstehen.
// E.rad, E.kurve und E.lut nie im Inneren ändern, sondern ersetzen: Der gespeicherte Post zeigt auf dieselben Werte.
const Farbe = (() => {
  const N = 33, luts = new Map(), lutOf = E => E.lut ? luts.get(E.lut.f)?.lut : null, on = E => Edit.graded(E, lutOf(E));

  /* ---------- Bild färben ---------- */
  let G; const VS = '#version 300 es\nin vec2 p;out vec2 u;void main(){u=vec2(p.x+1.,1.-p.y)*.5;gl_Position=vec4(p,0,1);}';
  const FS = `#version 300 es\nprecision highp float;precision highp sampler3D;uniform sampler2D a;uniform sampler3D b;in vec2 u;out vec4 o;void main(){o=vec4(texture(b,texture(a,u).rgb*${((N - 1) / N).toFixed(8)}+${(.5 / N).toFixed(8)}).rgb,1);}`;
  function gpu() {
    if (G !== undefined && !G?.g.isContextLost()) return G; const cv = document.createElement('canvas'), g = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true }); if (!g) return G = null;
    const pr = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); g.attachShader(pr, x) } g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) { console.warn('Farben:', g.getProgramInfoLog(pr)); return G = null }
    g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const p = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(p); g.vertexAttribPointer(p, 2, g.FLOAT, false, 0, 0);
    for (const [i, n, T] of [[0, 'a', g.TEXTURE_2D], [1, 'b', g.TEXTURE_3D]]) { g.uniform1i(g.getUniformLocation(pr, n), i); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(T, g.createTexture()); for (const w of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(T, w, g.CLAMP_TO_EDGE); for (const f of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(T, f, g.LINEAR) }
    return G = { cv, g, key: '' };
  }
  function apply(c, W, H, E) {
    if (!on(E)) return; const x = gpu(); if (!x) return; const { cv, g } = x, lut = lutOf(E), key = JSON.stringify([E.rad, E.kurve, lut && E.lut.f, E.lutk]);
    if (x.key !== key) { g.activeTexture(g.TEXTURE1); g.texImage3D(g.TEXTURE_3D, 0, g.RGBA8, N, N, N, 0, g.RGBA, g.UNSIGNED_BYTE, Edit.bake(E, lut, N)); x.key = key }
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H } g.viewport(0, 0, W, H); g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c.canvas); g.drawArrays(g.TRIANGLES, 0, 3);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.drawImage(cv, 0, 0); c.restore();
  }

  /* ---------- Farbdatei ---------- */
  function sync() {
    const m = X.E?.lut; if (!m || luts.has(m.f)) return; const x = {}; luts.set(m.f, x);
    x.da = Medien.getClip(m.p, m.f).then(b => b.text()).then(t => { x.lut = Edit.cube(t) }).catch(e => { console.warn('Farbdatei fehlt:', m.name, e); x.fehlt = true }).then(() => { if ($('#ev') && X.E?.lut?.f === m.f) { X.env = null; if (!X.play) edDraw() } });
  }
  // Vor dem Speichern: liefert einen Satz, wenn etwas nicht geht
  async function ready() { sync(); const x = X.E.lut && luts.get(X.E.lut.f); await x?.da; return x?.fehlt ? ' Die Farbdatei fehlt auf diesem Gerät.' : on(X.E) && !gpu() ? ' Farbräder, Kurven und Farbdatei gehen auf diesem Gerät nicht und fehlen im Video.' : '' }
  async function take(f) {
    const id = X.id; if (f.size > 2e7) return oops('Diese Datei ist zu groß für eine Farbdatei.'); let lut;
    try { lut = Edit.cube(await f.text()) } catch (e) { return oops(e?.code === '1d' ? 'Diese Farbdatei enthält nur Kurven (1D). Nimm eine 3D-LUT.' : 'Das ist keine lesbare Farbdatei. Nimm eine 3D-LUT mit der Endung .cube.') }
    try { const name = f.name.slice(0, 120), k = await Medien.addClip(id, new Blob([f]), name, 0); luts.set(k, { lut }); if (X.id !== id) return; change(() => X.E.lut = { f: k, p: id, name }); edDraw() } catch (e) { console.warn(e); oops(FULL) }
  }
  const old = () => { const m = new Map; for (const q of posts()) { const x = q.edit?.E?.lut; if (x && x.f !== X.E.lut?.f && !m.has(x.name)) m.set(x.name, x) } return [...m.values()].slice(0, 4) };

  /* ---------- Bedienfeld ---------- */
  const RAD = [['t', 'Tiefen'], ['m', 'Mitten'], ['h', 'Lichter']], CH = [['w', 'Alle'], ['r', 'Rot'], ['g', 'Grün'], ['b', 'Blau']], LINE = [[0, 0], [1, 1]]; let ch = 'w', pt = -1, drag = null;
  const rad = k => ({ x: 0, y: 0, l: 0, ...X.E.rad?.[k] }), pts = () => X.E.kurve?.[ch] || LINE;
  const wheel = ([k, n]) => `<div class="radf"><b>${n}</b><div class="rad" data-rad="${k}" tabindex="0" role="group" aria-label="Farbe der ${n}, mit den Pfeiltasten verschieben"><i></i></div><label class="f rg"><span>Helligkeit</span><input type="range" data-radl="${k}" min="-1" max="1" step=".01" value="${rad(k).l}" aria-label="Helligkeit der ${n}"></label></div>`;
  function panel() {
    const E = X.E, x = E.lut && luts.get(E.lut.f), L = old(), no = G === null ? '<p class="note">Dieses Gerät kann das nicht berechnen. Die Regler oben und die Farbstimmungen gehen trotzdem.</p>' : '';
    return fold('raeder', 'Farbräder', `${no}<p class="small sub">Zieh den Punkt in die Farbe, in die die dunklen, mittleren oder hellen Stellen gehen sollen.</p><div class="raeder">${RAD.map(wheel).join('')}</div><div><button data-a="radreset">Farbräder zurücksetzen</button></div>`, E.rad ? 'Angepasst' : '')
      + fold('kurven', 'Kurven', `${no}<div class="seg" role="group" aria-label="Kanal">${CH.map(([k, n]) => `<button data-a="kurvech" data-id="${k}" aria-pressed="${ch === k}">${n}</button>`).join('')}</div><svg class="kurve" viewBox="-3 -3 106 106" tabindex="0" role="group" aria-label="Kurve, links dunkel, rechts hell. Pfeiltasten verschieben den gewählten Punkt"></svg><p class="small sub">Tipp auf die Linie und zieh. Nach oben wird es heller. Doppelklick entfernt einen Punkt.</p><div><button data-a="kurvereset">Kurven zurücksetzen</button></div>`, E.kurve ? 'Angepasst' : '')
      + fold('lut', 'Farbdatei (LUT)', `${no}${E.lut ? `<p class="small mus"><span>${esc(E.lut.name)}${x?.fehlt ? ' (fehlt auf diesem Gerät)' : x?.lut ? '' : ' (lädt …)'}</span> <button data-a="lutdel">Entfernen</button></p>${rng('lutk', 'Stärke', 0, 1, .01)}` : `<p class="small sub">Fertige Farblooks aus dem Netz oder aus DaVinci, Endung .cube.</p><label class="f">Farbdatei wählen<input type="file" id="lutfile" accept=".cube"></label>`}${L.length ? `<div class="chips"><span class="small sub">Schon benutzt:</span>${L.map((m, i) => `<button data-a="lutold" data-id="${i}">${esc(m.name.replace(/\.\w+$/, ''))}</button>`).join('')}</div>` : ''}`, E.lut ? esc(E.lut.name) : '');
  }
  // Punkte und Linien an die Werte anpassen, ohne die Felder neu zu bauen
  function show() {
    for (const el of $$('.rad')) { const q = rad(el.dataset.rad); el.firstElementChild.style.cssText = `left:${50 + q.x * 50}%;top:${50 - q.y * 50}%` }
    const s = $('.kurve'); if (!s) return; const P = pts(), f = Edit.curve(P);
    s.innerHTML = `<path class="gitter" d="M0 0H100V100H0ZM25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100"/><path class="linie ch-${ch}" d="M${Array.from({ length: 51 }, (_, i) => `${i * 2} ${(100 - f(i / 50) * 100).toFixed(1)}`).join('L')}"/>${P.map((p, i) => `<circle cx="${p[0] * 100}" cy="${100 - p[1] * 100}" r="${i === pt ? 3.6 : 2.6}"/>`).join('')}`;
  }
  const r2 = v => +v.toFixed(3), fresh = () => { X.env = null; show(); paint() };
  function setRad(k, v) { typed(); const q = { ...rad(k), ...v }, n = Math.hypot(q.x, q.y); if (n > 1) { q.x /= n; q.y /= n } X.E.rad = { ...X.E.rad, [k]: { x: r2(q.x), y: r2(q.y), l: r2(q.l) } }; fresh() }
  const setPts = P => { typed(); X.E.kurve = { ...X.E.kurve, [ch]: P }; fresh() };
  // Ein Punkt bleibt zwischen seinen Nachbarn, die beiden äußeren bleiben am Rand
  const movePt = (i, x, y) => { const P = pts(), last = i === P.length - 1; setPts(P.map((p, n) => n !== i ? p : [!i ? 0 : last ? 1 : r2(clampN(x, P[i - 1][0] + .02, P[i + 1][0] - .02)), r2(clampN(y, 0, 1))])) };
  const dropPt = i => { const P = pts(); if (i > 0 && i < P.length - 1) { pt = -1; setPts(P.filter((_, n) => n !== i)) } };
  const spot = (e, r) => [(e.clientX - r.left) / r.width * 1.06 - .03, 1.03 - (e.clientY - r.top) / r.height * 1.06];
  const near = (x, y) => pts().findIndex(p => Math.hypot(p[0] - x, p[1] - y) < .06);
  const move = e => { const { r, k } = drag; if (k) return setRad(k, { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }); movePt(pt, ...spot(e, r)) };
  document.addEventListener('pointerdown', e => {
    const w = e.target.closest?.('.rad'), s = e.target.closest?.('.kurve'); if (!w && !s || e.button) return; e.preventDefault(); (w || s).focus({ preventScroll: true }); if (X.play) pause(); const r = (w || s).getBoundingClientRect();
    if (w) { drag = { r, k: w.dataset.rad }; return move(e) }
    const [x, y] = spot(e, r); pt = near(x, y); if (pt < 0) { if (x < .02 || x > .98 || pts().length >= 12) return show(); const P = [...pts(), [r2(x), r2(clampN(y, 0, 1))]].sort((a, b) => a[0] - b[0]); pt = P.findIndex(p => p[0] === r2(x)); if (P.some((p, i) => i && p[0] - P[i - 1][0] < .02)) { pt = -1; return } setPts(P) } drag = { r }; show();
  });
  document.addEventListener('pointermove', e => { if (drag) move(e) });
  for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, () => { drag = null });
  document.addEventListener('dblclick', e => { const w = e.target.closest?.('.rad'), s = e.target.closest?.('.kurve'); if (w) setRad(w.dataset.rad, { x: 0, y: 0 }); else if (s) dropPt(near(...spot(e, s.getBoundingClientRect()))) });
  // Vor den Tasten des Schnitts: Hier verschieben die Pfeile den Punkt und nicht den Zeiger
  document.addEventListener('keydown', e => {
    const w = e.target.closest?.('.rad'), s = e.target.closest?.('.kurve'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key], del = e.key === 'Delete' || e.key === 'Backspace'; if (!w && !s || !d && !del) return; e.preventDefault(); e.stopPropagation();
    if (w) { const q = rad(w.dataset.rad); return setRad(w.dataset.rad, d ? { x: q.x + d[0] * .04, y: q.y + d[1] * .04 } : { x: 0, y: 0 }) }
    if (pt < 0 || pt >= pts().length) pt = 0; if (del) return dropPt(pt); const p = pts()[pt]; movePt(pt, p[0] + d[0] * .02, p[1] + d[1] * .02);
  });
  const input = t => { setRad(t.dataset.radl, { l: +t.value }); return true };

  Object.assign(EA, {
    radreset: () => { change(() => delete X.E.rad); edDraw() }, kurvereset: () => { pt = -1; change(() => delete X.E.kurve); edDraw() }, kurvech: k => { ch = k; pt = -1; edPanel() },
    lutdel: () => { change(() => delete X.E.lut); edDraw(); toast('Farbdatei entfernt', 'Rückgängig', cutBack()) }, lutold: i => { const m = old()[i]; if (!m) return; change(() => X.E.lut = plain(m)); edDraw() },
  });
  document.addEventListener('change', e => { if (e.target.id === 'lutfile' && e.target.files[0]) take(e.target.files[0]) });
  return { apply, on, sync, ready, panel, show, input };
})();
