// Schnittvorlage aus einem Beispielvideo: misst Tempo, Zooms, Übergänge, Untertitel, Pausen und Farben und macht daraus einen Look.
// Übernommen wird nur, wie geschnitten ist, nie Bild oder Ton. Das Beispiel bleibt auf diesem Gerät und wird nicht gespeichert.
// Der obere Teil rechnet nur mit Zahlen, ohne Browser-Funktionen, damit die Tests ihn prüfen können.
const Vorbild = (() => {
  const W = 108, H = 192, FPS = 10, MAXS = 90, r2 = v => Math.round(v * 100) / 100, lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const mid = L => { const s = [...L].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0 }, avg = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0;

  /* ---------- Messen ---------- */
  // Bildschirmaufnahmen haben einen starren Rand. Liefert den Bereich, in dem sich etwas bewegt: [x, y, w, h] von 0 bis 1
  function area(F, w, h) {
    const n = w * h, lo = new Uint8Array(n).fill(255), hi = new Uint8Array(n); for (const f of F) for (let i = 0; i < n; i++) { if (f[i] < lo[i]) lo[i] = f[i]; if (f[i] > hi[i]) hi[i] = f[i] }
    const live = (x, y) => hi[y * w + x] - lo[y * w + x] > 14, row = y => { let k = 0; for (let x = 0; x < w; x++) k += live(x, y); return k / w > .25 }, col = x => { let k = 0; for (let y = 0; y < h; y++) k += live(x, y); return k / h > .25 };
    let a = 0, b = h - 1, c = 0, d = w - 1; while (a < b && !row(a)) a++; while (b > a && !row(b)) b--; while (c < d && !col(c)) c++; while (d > c && !col(d)) d--;
    const A = [c / w, a / h, (d - c + 1) / w, (b - a + 1) / h]; return A[2] < .3 || A[3] < .25 || A[2] > .96 && A[3] > .96 ? [0, 0, 1, 1] : A.map(r2);
  }
  // Wie viel größer ist b gegenüber a, wenn beide dieselbe Einstellung zeigen? err: wie gut es passt, um 1 heißt gar nicht. Untertitel zählen nicht mit, sie stehen ohne Zoom im Bild
  function scale(a, b, w, h, skip = () => false) {
    const at = (f, x, y) => { const X = Math.max(0, Math.min(w - 1.001, x)), Y = Math.max(0, Math.min(h - 1.001, y)), i = X | 0, j = Y | 0, u = X - i, v = Y - j, o = j * w + i; return (f[o] * (1 - u) + f[o + 1] * u) * (1 - v) + (f[o + w] * (1 - u) + f[o + w + 1] * u) * v };
    let ma = 0, mb = 0, n = 0; const P = []; for (let y = h * .14; y < h * .86; y += 4) if (!skip(y | 0)) for (let x = w * .14; x < w * .86; x += 4) { P.push([x, y]); ma += at(a, x, y); mb += at(b, x, y); n++ } if (!n) return { s: 1, err: 1 }; ma /= n; mb /= n; let sd = 0; for (const [x, y] of P) sd += Math.abs(at(a, x, y) - ma);
    let best = { s: 1, err: Infinity }; for (let s = .8; s <= 1.26; s += .02) for (const dy of [-6, -3, 0, 3, 6]) { let e = 0; for (const [x, y] of P) e += Math.abs(at(a, x, y) - ma - at(b, w / 2 + (x - w / 2) * s, h / 2 + (y - h / 2) * s + dy) + mb); if (e < best.err) best = { s, err: e } }
    return { s: r2(best.s), err: r2(best.err / Math.max(sd, n)) };
  }
  // F: Graustufenbilder w mal h, fps pro Sekunde. col: je Bild [Sättigung, Wärme, Helligkeit]. gaps: Pausen in Sekunden, null wenn sich keine finden lassen
  function measure({ F, w, h, fps, col = [], gaps = null, music = false }) {
    const n = F.length, D = new Float32Array(n), B = new Float32Array(n), M = F.map(f => { let s = 0; for (const v of f) s += v; return s / f.length }), bw = 9, bh = 12;
    for (let i = 1; i < n; i++) { let big = 0, blocks = 0, all = 0; for (let y0 = 0; y0 + bh <= h; y0 += bh) for (let x0 = 0; x0 + bw <= w; x0 += bw) { let d = 0; for (let y = y0; y < y0 + bh; y += 2) for (let x = x0; x < x0 + bw; x += 2) d += Math.abs(F[i][y * w + x] - F[i - 1][y * w + x]); d /= Math.ceil(bh / 2) * Math.ceil(bw / 2); all += d; blocks++; if (d > 9) big++ } D[i] = all / blocks; B[i] = big / blocks }
    // Schnitte: fast das ganze Bild ändert sich auf einmal, viel stärker als kurz davor und danach
    const cuts = []; for (let i = 1; i < n; i++) { const near = []; for (let k = Math.max(1, i - 6); k <= Math.min(n - 1, i + 6); k++) if (Math.abs(k - i) > 1) near.push(D[k]); if (B[i] > .4 && D[i] > Math.max(5, mid(near) * 3) && D[i] >= (D[i - 1] || 0) && D[i] >= (D[i + 1] || 0)) { if (cuts.length && i - cuts.at(-1) < 3) { if (D[i] > D[cuts.at(-1)]) cuts[cuts.length - 1] = i } else cuts.push(i) } }
    const isCut = i => cuts.some(c => Math.abs(c - i) <= 1), T = n / fps, S = [0, ...cuts, n].slice(0, -1).map((a, k, L) => [a, L[k + 1] ?? n]);
    // Untertitel: Zeilen im Bild mit harten hellen oder dunklen Kanten, die immer wieder wechseln, während der Rest stehen bleibt
    const edge = F.map(f => { const E = new Float32Array(h); for (let y = 0; y < h; y++) { let k = 0; for (let x = 4; x < w - 5; x++) { const a = f[y * w + x], b = f[y * w + x + 2]; if (Math.abs(a - b) > 70 && (Math.max(a, b) > 190 || Math.min(a, b) < 35)) k++ } E[y] = k / w } return E });
    const turn = F.map((f, i) => { const E = new Float32Array(h); if (i && !isCut(i)) for (let y = 0; y < h; y++) { let k = 0; for (let x = 0; x < w; x++) if (Math.abs(f[y * w + x] - F[i - 1][y * w + x]) > 60) k++; E[y] = k / w } return E });
    const rate = Array.from({ length: h }, (_, y) => { let k = 0, e = 0; for (let i = 1; i < n; i++) { if (turn[i][y] > .05 && (edge[i][y] > .04 || edge[i - 1][y] > .04)) k++; if (edge[i][y] > .04) e++ } return e / n > .25 ? k / T : 0 });
    let top = -1, peak = .25; for (let y = h * .08 | 0; y < h * .93; y++) if (rate[y] > peak) { peak = rate[y]; top = y } let text = null;
    if (top >= 0) {
      let a = top, b = top; const on = y => rate[y] > peak * .35; while (a > 0 && (on(a - 1) || on(a - 2))) a--; while (b < h - 1 && (on(b + 1) || on(b + 2))) b++;
      if (b - a >= 2 && b - a < h * .4) { let k = 0; for (let i = 1, last = -9; i < n; i++) { const m = Math.max(...turn[i].subarray(a, b + 1)); if (m > .06 && i - last > 1) { k++; last = i } } k += cuts.filter(c => Math.max(...edge[c].subarray(a, b + 1)) > .05).length;
        // Höhe einer Zeile: wie viele Bildzeilen am Stück gleichzeitig Kanten haben
        const L = []; for (let i = 0; i < n; i += 3) { let run = 0; for (let y = a - 2; y <= b + 3; y++) { if (edge[i][y] > .03) run++; else { if (run > 1) L.push(run); run = 0 } } } // Breite der Zeile geteilt durch die Breite eines Wortes: so viele Wörter stehen gleichzeitig da, auch wenn nur die Markierung wandert
        const line = mid(L) / h, wide = []; for (let i = 0; i < n; i += 2) { let l = w, r = 0; for (let y = a; y <= b; y++) if (edge[i][y] > .04) for (let x = 4; x < w - 5; x++) { const p = F[i][y * w + x], q = F[i][y * w + x + 2]; if (Math.abs(p - q) > 70 && (Math.max(p, q) > 190 || Math.min(p, q) < 35)) { if (x < l) l = x; if (x > r) r = x } } if (r > l) wide.push(r - l) }
        text = { y: r2((a + b + 1) / 2 / h), line: Math.round(line * 1e3) / 1e3, perSec: r2(k / T), words: Math.max(1, Math.round(mid(wide) / w * 1080 / (line * 1920 * 1.18 * .56 * 5.6))) } }
    }
    const inText = y => text && Math.abs(y / h - text.y) < .1;
    // Dieselbe Einstellung vor und nach dem Schnitt: herangesprungen oder nur gekürzt. Sonst ist es ein anderes Bild
    const J = cuts.map((c, k) => scale(F[Math.max(S[k][0], c - 2)], F[Math.min(S[k + 1][1] - 1, c + 1)], w, h, inText)), same = J.filter(j => j.err < .62), zooms = same.filter(j => Math.abs(j.s - 1) >= .05);
    const pushes = S.filter(([a, b]) => b - a >= fps * 1.2).map(([a, b]) => { const r = scale(F[Math.min(b - 1, a + 1)], F[Math.max(a, b - 2)], w, h, inText); return r.err < .5 ? r.s : 1 });
    // Übergänge: kurz sehr hell, kurz sehr dunkel oder über mehrere Bilder verwischt
    const kind = c => { const at = M[c], a = M[Math.max(0, c - 4)], b = M[Math.min(n - 1, c + 4)], L = M.slice(Math.max(0, c - 2), c + 3), hi = Math.max(...L), lo = Math.min(...L); if (hi - Math.max(a, b) > 45) return 'blitz'; if (Math.min(a, b) - lo > 35 && lo < 40) return 'blende'; const run = [-2, -1, 1, 2].filter(d => B[c + d] > .45 && D[c + d] > D[c] * .45).length; return at !== undefined && run >= 2 ? 'zoom' : 'hart' };
    const turns = {}; for (const c of cuts) { const k = kind(c); turns[k] = (turns[k] || 0) + 1 }
    // Welche Einstellungen zeigen nicht das, was am häufigsten zu sehen ist?
    const sig = S.map(([a, b]) => { const f = F[(a + b) >> 1], o = []; for (let y = 0; y < 12; y++) for (let x = 0; x < 7; x++) o.push(f[((y + .5) / 12 * h | 0) * w + ((x + .5) / 7 * w | 0)]); const m = avg(o), sd = Math.sqrt(avg(o.map(v => (v - m) ** 2))) || 1; return o.map(v => (v - m) / sd) }), like = (a, b) => avg(a.map((v, i) => v * b[i])) > .55;
    const len = i => S[i][1] - S[i][0], crowd = sig.map((s, i) => sig.reduce((k, q, j) => k + (like(s, q) ? len(j) : 0), 0)), lead = crowd.indexOf(Math.max(...crowd)), other = S.filter((_, i) => !like(sig[i], sig[lead])), talk = crowd[lead] / n;
    const c = k => avg(col.map(x => x[k])), lum = avg(M), con = Math.sqrt(avg(F.filter((_, i) => i % 5 === 0).map(f => { let s = 0; const m = M[F.indexOf(f)]; for (let i = 0; i < f.length; i += 7) s += (f[i] - m) ** 2; return s / Math.ceil(f.length / 7) })));
    return { sec: r2(T), cuts: cuts.length, shot: r2(T / (cuts.length + 1)), first: r2((cuts[0] ?? n) / fps), same: same.length, zooms: zooms.length, zoom: r2(1 + avg(zooms.map(j => Math.abs(j.s - 1)))), push: pushes.length ? r2(pushes.filter(s => s >= 1.03).length / pushes.length) : 0, turns, text, other: talk > .3 && cuts.length > 1 ? other.length : 0, otherShare: talk > .3 && cuts.length > 1 ? r2(1 - talk) : 0, gap: gaps?.length ? r2(gaps.sort((a, b) => a - b)[Math.floor((gaps.length - 1) * .9)]) : null, music, sat: r2(c(0)), warm: Math.round(c(1)), light: Math.round(lum), contrast: Math.round(con) };
  }

  /* ---------- Aus den Zahlen wird ein Look ---------- */
  function look(m) {
    const few = m.text?.perSec || 0, runs = few > 1.6 && m.text.words > 1, max = !few ? 4 : lim(runs ? m.text.words : Math.round(2.7 / few), 1, 7), size = m.text ? Math.round(lim(m.text.line * 1920 * 1.25, 48, 124) / 2) * 2 : 76, hard = m.turns.hart || 0, soft = Object.entries(m.turns).filter(([k]) => k !== 'hart').sort((a, b) => b[1] - a[1])[0];
    return {
      feel: m.shot < 2.2 ? 'knall' : m.shot > 5 ? 'weich' : 'federnd', pause: r2(lim(m.gap ?? (m.shot < 2.5 ? .28 : m.shot < 5 ? .45 : .7), .2, .9)), sens: .5,
      zoom: m.zooms >= 2 && m.zooms >= m.same * .25 || m.shot < 2.5 && m.same > 2, beat: m.cuts >= 2 ? r2(lim(m.shot, .8, 12)) : 0, push: m.push >= .6, hit: m.shot < 2.2, turn: soft && soft[1] >= Math.max(2, hard * .35) ? soft[0] : 'hart',
      cap: !!m.text, capStyle: max === 1 ? 'gross' : runs ? 'mark' : size < 60 ? 'plain' : 'color', capSize: size, capMax: max, capY: m.text ? r2(lim(m.text.y, .2, .88)) : .67, capUp: false,
      grade: m.sat < .05 ? 'sw' : m.light < 85 && m.sat < .3 ? 'kino' : m.warm > 34 ? 'warm' : m.contrast > 58 || m.sat > .42 ? 'klar' : 'natur', bar: false,
    };
  }
  const zahl = v => String(v).replace('.', ',');
  // Was gefunden wurde, in ganzen Sätzen
  function say(m, E = look(m)) {
    return [m.cuts ? `Alle ${zahl(m.shot)} Sekunden wechselt das Bild, das erste Mal nach ${zahl(m.first)} Sekunden.` : 'Das Video läuft ohne Schnitt durch.',
      m.zooms > 1 ? `Bei ${m.zooms} von ${m.cuts} Schnitten springt das Bild näher heran oder zurück.` : '', E.push ? 'Die Kamera kommt langsam näher.' : '', E.turn !== 'hart' ? `Zwischen den Bildern liegt oft ein Übergang (${E.turn === 'blitz' ? 'Blitz' : E.turn === 'blende' ? 'Abblenden' : 'Bewegung'}).` : '',
      m.text ? `Untertitel stehen ${m.text.y < .42 ? 'oben' : m.text.y < .62 ? 'in der Mitte' : 'unten'} und wechseln etwa ${zahl(m.text.perSec)}-mal pro Sekunde: ${E.capMax === 1 ? 'immer ein Wort' : E.capStyle === 'mark' ? `rund ${E.capMax} Wörter auf einmal, das gesprochene ist markiert` : `rund ${E.capMax} Wörter auf einmal`}.` : 'Untertitel, die mitlaufen, sind nicht zu erkennen.',
      m.other ? `An ${m.other === 1 ? 'einer Stelle' : m.other + ' Stellen'} liegt ein anderes Bild über der Stimme, zusammen ${Math.round(m.otherShare * 100)} % der Zeit.` : '', m.gap != null ? `Pausen sind höchstens ${zahl(m.gap)} Sekunden lang.` : '', m.music ? 'Unter der Stimme läuft wahrscheinlich Musik.' : ''].filter(Boolean);
  }
  // Hinweise für Claude beim Schneiden
  const rules = m => [m.cuts && `Etwa alle ${m.shot} Sekunden soll sich im Bild etwas ändern.`, m.first < 2.5 && m.cuts && `In den ersten ${Math.max(1, m.first)} Sekunden passiert schon etwas: kurzer Hook, dann gleich eine Grafik oder ein neuer Gedanke.`, m.other ? `Im Vorbild liegen auf ${Math.round(m.otherShare * 100)} % der Zeit andere Bilder. Nimm dafür Grafiken mit mode "voll", etwa ${Math.max(1, Math.round(m.other / m.sec * 30))} pro halbe Minute.` : m.cuts && 'Die Person ist fast immer zu sehen. Grafiken nur über dem Video, sparsam.', m.gap != null && m.gap < .35 && 'Sehr dicht geschnitten: auch kurze Füllwörter und Nebensätze raus.'].filter(Boolean).join(' ');

  /* ---------- Im Browser ---------- */
  let job = null;
  // Eine Datei durchsehen. Lange Videos nur am Anfang, dort steckt der Stil
  async function read(file, onp, stop) {
    const s = await Cut.load(file, file.name, file.size < 4e8); if (!s.w) throw Error('Format');
    const r = await Cut.reader(s), T = Math.min(MAXS, s.dur), cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }), G = [], col = []; let last = performance.now();
    // Ein Ausschnitt des Videos als kleines Graubild. A: Bereich, der zählt
    const grab = async (t, A, w, h, color) => {
      const m = await r.at(Math.min(s.dur - .03, t)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h } if (m) Cut.pic(c, m, -A[0] / A[2] * w, -A[1] / A[3] * h, w / A[2], h / A[3]);
      const d = c.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); let sat = 0, warm = 0, k = 0; for (let i = 0, q = 0; i < g.length; i++, q += 4) { const R = d[q], Gr = d[q + 1], B = d[q + 2]; g[i] = (R * 77 + Gr * 150 + B * 29) >> 8; if (color && i % 11 === 0) { const x = Math.max(R, Gr, B); sat += x ? (x - Math.min(R, Gr, B)) / x : 0; warm += R - B; k++ } } if (color) color.push([sat / k, warm / k]); return g;
    };
    const step = async v => { if (stop()) throw Object.assign(Error('Stopp'), { code: 'cancelled' }); if (performance.now() - last > 30) { onp(v); await new Promise(r => setTimeout(r)); last = performance.now() } };
    try {
      const rough = []; for (let i = 0; i < 24; i++) { rough.push(await grab(T * (i + .5) / 24, [0, 0, 1, 1], W, H)); await step(i / 24 * .1) }
      const A = area(rough, W, H), n = Math.floor(T * FPS); for (let i = 0; i < n; i++) { G.push(await grab(i / FPS + .02, A, W, H, col)); await step(.1 + .85 * i / n) }
    } finally { r.close(); URL.revokeObjectURL(s.url) }
    // Pausen und Musik aus der Lautstärke
    let gaps = null, music = false; if (s.db) { const L = Float32Array.from(s.db).sort(), lo = L[L.length * .08 | 0], hi = L[L.length * .92 | 0], sp = Cut.speech(s, { pause: .1, before: 0, after: 0 }); music = lo > -52 && hi - lo < 24; if (sp.length > 2) gaps = sp.slice(1).map((x, i) => x[0] - sp[i][1]).filter(x => x > .08 && x < 4) }
    return measure({ F: G, w: W, h: H, fps: FPS, col, gaps, music });
  }
  const mine = () => projOf(S.posts[X.id])?.looks || [];
  async function pick(file) {
    if (job || !file) return; const id = X.id, J = job = { v: 0 }; pause(); edPanel();
    try { const m = await read(file, v => { J.v = v; const b = $('#vbbar'); if (b) b.value = v }, () => J.stop || X.id !== id || !$('#ev')); if (m.sec < 3) throw Error('kurz'); job = null; edPanel(); ask1(m) }
    catch (e) { if (e?.code !== 'cancelled') { console.warn(e); oops(e.message === 'kurz' ? 'Das Video ist zu kurz. Nimm eins, das mindestens drei Sekunden dauert.' : 'Dieses Video kann der Browser nicht öffnen. Bei einem iPhone hilft eine Bildschirmaufnahme.') } } finally { job = null; if ($('#ev')) edPanel() }
  }
  let found = null;
  function ask1(m) {
    found = { m, E: look(m), rules: rules(m) };
    sheet('Das steckt in deinem Beispiel', `<div class="list">${say(m, found.E).map(t => `<div class="item"><span>${esc(t)}</span></div>`).join('')}</div><form data-s="vbsave" class="stack"><label class="f">Name der Vorlage<input name="name" id="vb-name" required maxlength="40" value="Vorlage ${mine().length + 1}"></label><div class="row"><button class="pri">Merken und anwenden</button><button type="button" class="ai" data-a="vbclaude">Claude verfeinern lassen</button></div></form><p class="small sub">Gemessen wird nur, wie geschnitten ist. Bild und Ton des Beispiels übernimmt ContentOS nicht. Musik, Effekte und Schriften erkennt es nicht.</p>`);
  }
  // Claude bekommt nur die Messwerte, nie das Video
  async function refine(btn) {
    const F = found, r = await ask(btn, 'Claude überlegt', sig => sample.json(`Aus einem Beispielvideo wurden diese Werte gemessen, wie es geschnitten ist:\n${say(F.m, F.E).join(' ')}\n${JSON.stringify(F.m)}\n\nDaraus entsteht eine Schnittvorlage für eigene Videos dieses Projekts:\n${ctx()}\n\nJetzige Einstellungen: ${JSON.stringify(F.E)}\nMöglich sind capStyle: ${Object.keys(Cut.CAPS).join(', ')}; grade: ${Object.keys(Cut.GRADES).join(', ')}; turn: ${Object.keys(TURNS).join(', ')}; feel: ${Object.keys(Motion.FEELS).join(', ')}.\n\nÄndere nur Einstellungen, für die die Messwerte sprechen. Erfinde nichts über das Beispiel. Schreib unter "regeln" höchstens fünf kurze Sätze, wie Claude damit später schneiden soll: Anfang, Tempo, wann Grafiken kommen, was wegfällt.\n\nAntworte nur mit JSON: {"name":"höchstens 3 Wörter","kurz":"ein Satz, wofür die Vorlage taugt","einstellungen":{},"regeln":"..."}`, { signal: sig, cache: false }));
    if (!r || found !== F) return; F.E = Edit.lookE({ ...F.E, ...(r.einstellungen || {}) }); if (r.regeln) F.rules = String(r.regeln).slice(0, 700); F.use = String(r.kurz || '').slice(0, 90); const n = $('#vb-name'); if (n && r.name) n.value = String(r.name).slice(0, 40); toast('Claude hat die Vorlage verfeinert');
  }
  function save1(name) { const p = projOf(S.posts[X.id]), L = { id: 'v-' + uid(), name: name.trim(), use: found.use || say(found.m, found.E)[0], E: Edit.lookE(found.E), rules: found.rules }; p.looks = [...(p.looks || []), L]; save('projects', p); DG.close(); apply(L.id) }
  function apply(id) { const l = mine().find(l => l.id === id); if (!l) return; const old = [X.E.pause, X.E.sens]; change(() => { Object.assign(X.E, { beat: 0, turn: 'hart' }, l.E, { style: id }); if (old[0] !== X.E.pause || old[1] !== X.E.sens) recut() }); edDraw(); toast(`„${l.name}“ angewendet${l.rules && X.words.length ? '. „Claude schneiden lassen“ hält sich auch daran' : ''}`, 'Rückgängig', cutBack()) }
  const panel = () => job ? `<div class="panel"><p>Sehe mir an, wie das Beispiel geschnitten ist …</p><progress id="vbbar" max="1" value="${job.v}"></progress><div><button data-a="vbstop">Abbrechen</button></div></div>`
    : `<h3>Eigene Vorlagen</h3>${mine().length ? `<div class="list">${mine().map(l => `<div class="item"><div><b>${esc(l.name)}</b><p class="small sub">${esc(l.use || '')}</p></div><div class="row nowrap"><button data-a="vbuse" data-id="${esc(l.id)}" aria-pressed="${X.E.style === l.id}">${X.E.style === l.id ? 'Aktiv' : 'Anwenden'}</button><button class="icon" data-a="vbdel" data-id="${esc(l.id)}" aria-label="Vorlage entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button></div></div>`).join('')}</div>` : ''}<label class="bigdrop" id="vbdrop"><strong>Beispielvideo hier reinziehen oder wählen</strong><span>Dir gefällt, wie ein Video geschnitten ist? ContentOS misst Tempo, Zooms und Untertitel und baut daraus eine Vorlage. Eine Bildschirmaufnahme reicht.</span><input type="file" id="vbfile" accept="video/*"></label>`;
  // Zusatz für „Claude schneiden lassen“, solange eine eigene Vorlage aktiv ist
  const hint = () => { const l = mine().find(l => l.id === X.E.style); return l?.rules ? `\n\nDas Video soll geschnitten sein wie die Vorlage „${l.name}“. Halte dich daran, solange der Inhalt nicht leidet: ${l.rules}` : '' };
  function del(id) { const p = projOf(S.posts[X.id]), old = plain(p); p.looks = p.looks.filter(l => l.id !== id); save('projects', p); edPanel(); toast('Vorlage entfernt', 'Rückgängig', backTo('projects', old, () => { if ($('#ev')) edPanel() })) }
  if (typeof document !== 'undefined') {
    document.addEventListener('change', e => { if (e.target.id === 'vbfile') pick(e.target.files[0]) });
    document.addEventListener('dragover', e => { if (e.target.closest?.('#vbdrop')) e.preventDefault() });
    document.addEventListener('drop', e => { if (!e.target.closest?.('#vbdrop')) return; e.preventDefault(); e.stopPropagation(); pick(e.dataTransfer.files[0]) }, true);
    Object.assign(EA, { vbstop: () => { if (job) job.stop = true }, vbuse: apply, vbdel: del, vbclaude: (_, b) => refine(b) });
  }
  return { area, scale, measure, look, say, rules, read, panel, hint, save: save1 };
})();
if (typeof MORE !== 'undefined') MORE.submit.vbsave = f => Vorbild.save(f.elements.name.value);
