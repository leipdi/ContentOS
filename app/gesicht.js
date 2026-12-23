// Gesicht im Bild halten: sucht das Gesicht in der Aufnahme, damit der Ausschnitt ihm folgt, wenn aus quer hoch wird.
// Läuft ganz auf diesem Gerät. Verfahren: Vergleiche einzelner Bildpunkte in Entscheidungsbäumen (Markuš u. a., arXiv 1305.4537).
// Die Zahlen dazu liegen in gesicht/merkmale.bin. Wohin der Ausschnitt fährt, rechnet Edit.follow (edit.js) aus.
const Gesicht = (() => {
  const W = 320, STEP = .25; let trees = null, job = null;

  /* ---------- Erkennen ---------- */
  async function load() {
    if (trees) return trees; const r = await fetch('gesicht/merkmale.bin'); if (!r.ok) throw Error('Merkmale fehlen'); const buf = await r.arrayBuffer(), d = new DataView(buf);
    // Kopf: 8 Byte Version, Tiefe, Anzahl. Dann je Baum: Vergleiche (4 Byte pro Knoten), Werte der Blätter, Schwelle
    const depth = d.getInt32(8, true), n = d.getInt32(12, true), leaves = 1 << depth, nodes = new Int8Array(n * leaves * 4), value = new Float32Array(n * leaves), limit = new Float32Array(n); let p = 16;
    for (let i = 0; i < n; i++) { nodes.set(new Int8Array(buf, p, leaves * 4 - 4), i * leaves * 4 + 4); p += leaves * 4 - 4; for (let k = 0; k < leaves; k++, p += 4) value[i * leaves + k] = d.getFloat32(p, true); limit[i] = d.getFloat32(p, true); p += 4 }
    return trees = { depth, n, leaves, nodes, value, limit };
  }
  // Wie sicher ist im Quadrat um (y, x) mit Kantenlänge s ein Gesicht? 0 heißt nein
  function score({ depth, n, leaves, nodes, value, limit }, px, w, y, x, s) {
    y *= 256; x *= 256; let sum = 0;
    for (let i = 0; i < n; i++) {
      let k = 1; const base = i * leaves * 4;
      for (let j = 0; j < depth; j++) { const q = base + k * 4; k = 2 * k + (px[((y + nodes[q] * s) >> 8) * w + ((x + nodes[q + 1] * s) >> 8)] <= px[((y + nodes[q + 2] * s) >> 8) * w + ((x + nodes[q + 3] * s) >> 8)] ? 1 : 0) }
      sum += value[i * leaves + k - leaves]; if (sum <= limit[i]) return 0;
    }
    return sum - limit[n - 1];
  }
  // Alle Gesichter in einem Graustufenbild. Treffer, die sich überdecken, zählen als eins
  function find(T, px, w, h) {
    const hits = [];
    for (let s = Math.max(20, h * .13); s < Math.min(w, h) * .98; s *= 1.12) { const step = Math.max(1, s * .08 | 0), r = s / 2 + 1 | 0; for (let y = r; y <= h - r; y += step) for (let x = r; x <= w - r; x += step) { const q = score(T, px, w, y, x, s | 0); if (q > 0) hits.push([x, y, s, q]) } }
    hits.sort((a, b) => b[3] - a[3]); const out = [];
    for (const [x, y, s, q] of hits) { const o = out.find(o => { const m = o.s / o.n, X = o.x / o.q, Y = o.y / o.q; return Math.abs(X - x) < Math.max(m, s) * .4 && Math.abs(Y - y) < Math.max(m, s) * .4 }); if (o) { o.x += x * q; o.y += y * q; o.s += s; o.q += q; o.n++ } else out.push({ x: x * q, y: y * q, s, q, n: 1 }) }
    return out.map(o => ({ x: o.x / o.q, y: o.y / o.q, s: o.s / o.n, q: o.q })).filter(o => o.q > 12);
  }
  const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
  // Ein Bild ansehen. Wird nichts gefunden, noch einmal mit geneigtem Kopf
  function look(T, m) {
    const w = m.w >= m.h ? W : Math.round(W * m.w / m.h), h = m.w >= m.h ? Math.round(W * m.h / m.w) : W; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
    for (const deg of [0, 28, -28]) {
      const a = deg * Math.PI / 180; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.translate(w / 2, h / 2); c.rotate(a); c.translate(-w / 2, -h / 2); Cut.pic(c, m, 0, 0, w, h);
      const d = c.getImageData(0, 0, w, h).data, px = new Uint8Array(w * h); for (let i = 0, k = 0; i < px.length; i++, k += 4) px[i] = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8;
      const F = find(T, px, w, h); if (!F.length) continue;
      return F.map(f => { const x = f.x - w / 2, y = f.y - h / 2; return { x: (x * Math.cos(-a) - y * Math.sin(-a) + w / 2) / w, y: (x * Math.sin(-a) + y * Math.cos(-a) + h / 2) / h, s: f.s / h, q: f.q } });
    }
    return [];
  }

  /* ---------- Einen Clip durchsehen ---------- */
  // Liefert [t, x, y, …] mit Werten von 0 bis 1 oder null, wenn kaum ein Gesicht zu sehen ist
  async function clip(src, ranges, onp, stop) {
    const T = await load(), r = await Cut.reader(src), seen = [], all = ranges.reduce((n, [a, b]) => n + b - a, 0); let done = 0, miss = 0, last = performance.now();
    try {
      for (const [a, b] of ranges) for (let t = a; t < b; t += STEP) {
        if (stop()) return undefined; const m = await r.at(Math.min(src.dur - .03, t)), F = m ? look(T, m) : []; if (F.length) seen.push({ t, F }); else miss++;
        done += STEP; if (performance.now() - last > 30) { onp(done / all); await new Promise(r => setTimeout(r)); last = performance.now() }
      }
    } finally { r.close() }
    if (seen.length < Math.max(2, (seen.length + miss) * .15)) return null;
    // Sind mehrere Gesichter zu sehen, gilt das, das insgesamt am größten und sichersten ist. Danach bleibt es bei diesem
    const lead = seen.flatMap(o => o.F.map(f => ({ ...f, t: o.t }))).sort((a, b) => b.q * b.s - a.q * a.s)[0], out = new Map, near = (F, p) => F.map(f => [Math.hypot(f.x - p.x, f.y - p.y) - Math.min(.1, f.q / 2000), f]).sort((a, b) => a[0] - b[0])[0], i0 = seen.findIndex(o => o.t === lead.t);
    for (const dir of [1, -1]) { let p = lead; for (let i = i0; seen[i]; i += dir) { const [d, f] = near(seen[i].F, p); // Steht es plötzlich woanders, etwa nach einem Schnitt im Video, zählt das, wenn es auch im nächsten Bild noch dort ist
      const nx = seen[i + dir], stays = nx && nx.F.some(g => Math.hypot(g.x - f.x, g.y - f.y) < .1 && Math.abs(g.s - f.s) < .12) && f.q > lead.q * .25 && !nx.F.some(g => Math.hypot(g.x - p.x, g.y - p.y) < .12);
      if (d < .12 + .25 * Math.abs(seen[i].t - p.t) || stays) { out.set(seen[i].t, f); p = { ...f, t: seen[i].t } } } }
    const L = [...out].sort((a, b) => a[0] - b[0]), mid = (i, k) => { const v = L.slice(Math.max(0, i - 1), i + 2).map(x => x[1][k]).sort((a, b) => a - b); return v[v.length >> 1] };
    return L.flatMap(([t], i) => [+t.toFixed(2), +mid(i, 'x').toFixed(3), +mid(i, 'y').toFixed(3)]);
  }

  /* ---------- Im Schnitt ---------- */
  const wide = () => { const [w, h] = FMX[X.E.format]; return X.srcs.some(s => s.w / s.h > w / h * 1.25) };
  async function run() {
    if (job) return; const id = X.id, J = job = { v: 0 }, face = { ...X.face }; X.E.follow = true; edPanel(); pause();
    try {
      const need = X.srcs.map((s, i) => i).filter(i => !face[i]); let miss = 0;
      for (const [n, i] of need.entries()) {
        const s = X.srcs[i], L = X.segs.filter(g => g.s === i && g.on).map(g => [g.a, g.b]); if (!L.length) continue;
        // Auch das Rausgeschnittene ansehen, damit Zurückgeholtes gleich passt. Bei sehr langen Aufnahmen nur, was drin ist
        const p = await clip(s, s.dur < 300 ? [[0, s.dur]] : L, v => { J.v = (n + v) / need.length; const g = $('#fbar'); if (g) g.value = J.v }, () => J.stop || X.id !== id); if (p === undefined) return void (X.E.follow = false);
        if (p) face[i] = p; else miss++;
      }
      if (X.id !== id) return; if (!Object.keys(face).length) { X.E.follow = false; return oops('In diesem Video ist kein Gesicht zu erkennen. Stell den Ausschnitt mit den Reglern ein.') }
      X.E.follow = false; change(() => { X.face = face; X.E.follow = true }); toast(miss ? 'Gesicht gefunden, aber nicht in jedem Clip' : 'Der Ausschnitt folgt jetzt deinem Gesicht', 'Rückgängig', cutBack());
    } catch (e) { console.warn(e); X.E.follow = false; oops('Das Gesicht konnte nicht gesucht werden. Stell den Ausschnitt mit den Reglern ein.') } finally { job = null; X.env = null; if ($('#ev') && X.id === id) edDraw() }
  }
  const panel = () => job ? `<div class="panel"><p>Suche dein Gesicht …</p><progress id="fbar" max="1" value="${job.v}"></progress><div><button data-a="facestop">Abbrechen</button></div></div>`
    : `<label class="row nowrap ck"><input type="checkbox" data-face${X.E.follow && X.face ? ' checked' : ''}> Gesicht im Bild halten</label>${X.E.follow && X.face ? '' : `<p class="small sub">Der Ausschnitt folgt dir, wenn du dich bewegst. Praktisch, wenn aus einem Quervideo ein Hochvideo wird.</p>`}`;
  document.addEventListener('change', e => { if (e.target.dataset?.face === undefined) return; if (!e.target.checked) { change(() => X.E.follow = false); edDraw() } else if (X.face && X.srcs.every((s, i) => X.face[i])) { change(() => X.E.follow = true); edDraw() } else run() });
  // Bei einem Quervideo im Hochformat steht das Angebot gleich im ersten Reiter, bis es angenommen oder weggeklickt ist
  const offer = () => job ? panel() : X.E.fit === 'fill' && !X.E.follow && !X.E.nofollow && !X.face && wide() ? `<div class="panel"><h3>Dein Video ist quer</h3><p class="small">Der Ausschnitt kann deinem Gesicht folgen, damit du immer im Bild bist.</p><div class="row"><button class="pri" data-a="facefind">Gesicht im Bild halten</button><button data-a="faceno">Nicht nötig</button></div></div>` : '';
  return { panel, offer, run, stop: () => { if (job) job.stop = true }, look: async m => look(await load(), m) };
})();
Object.assign(EA, { facestop: () => Gesicht.stop(), facefind: () => Gesicht.run(), faceno: () => { change(() => X.E.nofollow = true); edPanel() } });
