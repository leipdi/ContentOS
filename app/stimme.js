// Rauschen aus der Stimme entfernen: Lüfter, Rauschen und Brummen werden leiser, die Stimme bleibt. Läuft auf dem Computer, nichts wird hochgeladen.
// Der obere Teil rechnet nur. Er läuft als eigener Hintergrundprozess (diese Datei startet sich selbst als Worker) und in test/test.js.
const Klar = (() => {
  // Stärke: Um höchstens so viele Dezibel wird leiser, was nach Rauschen klingt
  const LEVELS = { 1: 12, 2: 26 };
  const N = 2048, HOP = 512, H = N / 2 + 1;
  const COS = new Float64Array(N / 2), SIN = new Float64Array(N / 2), REV = new Uint32Array(N), WIN = new Float64Array(N);
  for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos(2 * Math.PI * i / N); SIN[i] = Math.sin(2 * Math.PI * i / N) }
  for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << bits - 1 - b; REV[i] = r; WIN[i] = Math.sqrt(.5 - .5 * Math.cos(2 * Math.PI * i / N)) }
  function fft(re, im) {
    for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
    for (let s = 2; s <= N; s *= 2) { const h = s / 2, st = N / s; for (let i = 0; i < N; i += s) for (let j = i, k = 0; j < i + h; j++, k += st) { const l = j + h, x = re[l] * COS[k] + im[l] * SIN[k], y = im[l] * COS[k] - re[l] * SIN[k]; re[l] = re[j] - x; im[l] = im[j] - y; re[j] += x; im[j] += y } }
  }
  // Verstärkung nach Ephraim und Malah (log-MMSE): lässt anders als einfaches Abziehen kein Klimpern zurück. Das Integral darin kommt aus einer Tabelle
  const EI = new Float64Array(2001); { let s = 0; for (let i = 200000; i > 0; i--) { const v = i * .0001; s += Math.exp(-v) / v * .0001; if (i % 100 === 0) EI[i / 100] = s } EI[0] = EI[1] }
  const half = v => Math.exp(.5 * (v >= 20 ? 0 : v < .01 ? -.5772 - Math.log(Math.max(v, 1e-8)) : EI[v * 100 | 0]));

  // x: Ton einer Aufnahme als Float32Array. Liefert den sauberen Ton und wie viel leiser die Pausen geworden sind (dB)
  function clean(x, rate, level, on = () => {}) {
    const n = x.length, F = Math.ceil(n / HOP) + 3, more = level > 1 ? 1.8 : 1.15, floor = 10 ** (-(LEVELS[level] || 12) / 20), out = new Float32Array(n), same = { out: Float32Array.from(x), db: 0 };
    if (n < rate / 2) return same;
    const re = new Float64Array(N), im = new Float64Array(N), at = f => (f - 3) * HOP;
    const load = f => { const o = at(f); for (let i = 0; i < N; i++) re[i] = (x[o + i] || 0) * WIN[i]; im.fill(0); fft(re, im) };
    // Wo ist Pause? Lautstärke jedes Fensters, ohne Trittschall. Ist ein Fünftel völlig still, rauscht nichts oder das Gerät hat es schon entfernt
    const E = new Float32Array(F); { let px = 0, py = 0; const a = Math.exp(-2 * Math.PI * 90 / rate), P = new Float64Array(Math.ceil(n / HOP)); for (let i = 0; i < n; i++) { py = a * (py + x[i] - px); px = x[i]; P[i / HOP | 0] += py * py } for (let f = 0; f < F; f++) { let s = 0; for (let k = 0; k < 4; k++) s += P[f - 3 + k] || 0; E[f] = 10 * Math.log10(s / N + 1e-12) } }
    const heard = E.filter(v => v > -85).sort(); if (heard.length < 20 || heard.length < F * .8) return same;
    const lo = heard[heard.length * .06 | 0], hi = heard[heard.length * .92 | 0];
    // Ohne hörbaren Abstand gibt es keine Pause, an der sich das Rauschen messen ließe
    if (hi - lo < 6) return same;
    const quiet = Math.min(lo + 5, lo + (hi - lo) * .35), noise = new Float64Array(H); let q = 0;
    for (let f = 3; f < F - 3; f++) if (E[f] > -85 && E[f] <= quiet) { load(f); for (let k = 0; k < H; k++) noise[k] += re[k] * re[k] + im[k] * im[k]; q++ }
    if (q < 8) return same; for (let k = 0; k < H; k++) noise[k] = noise[k] / q + 1e-12;
    const past = new Float64Array(H).fill(1), G = new Float64Array(H), S = new Float64Array(H), low = k => { const hz = k * rate / N; return hz < 25 ? .05 : hz < 60 ? .05 + .95 * (hz - 25) / 35 : 1 };
    const LOW = Float64Array.from({ length: H }, (_, k) => low(k)); let before = 0, after = 0;
    for (let f = 0; f < F; f++) {
      load(f); const still = E[f] <= quiet;
      for (let k = 0; k < H; k++) {
        const p = re[k] * re[k] + im[k] * im[k];
        // Das Rauschen darf sich langsam ändern, zum Beispiel wenn der Lüfter hochdreht
        if (still && E[f] > -85) noise[k] += (p - noise[k]) * .02;
        const g = Math.min(p / (noise[k] * more), 1e4), xi = Math.max(.98 * past[k] + .02 * Math.max(g - 1, 0), .003), w = xi / (1 + xi), v = w * g;
        let y = Math.min(1, w * half(v)); past[k] = y * y * g; G[k] = Math.max(floor, y);
      }
      // Benachbarte Töne angleichen, damit einzelne nicht herausstechen
      for (let k = 0; k < H; k++) S[k] = (G[k] * 2 + G[k ? k - 1 : 0] + G[k < H - 1 ? k + 1 : k]) / 4 * LOW[k];
      for (let k = 0; k < H; k++) { re[k] *= S[k]; im[k] *= S[k]; if (k && k < H - 1) { re[N - k] = re[k]; im[N - k] = -im[k] } }
      // Rückweg: Vorzeichen drehen, vorwärts rechnen
      for (let i = 0; i < N; i++) im[i] = -im[i]; fft(re, im);
      const o = at(f); for (let i = 0; i < N; i++) { const t = o + i; if (t >= 0 && t < n) out[t] += re[i] * WIN[i] / (N * 2) }
      if (f % 400 === 0) on(f / F);
    }
    for (let f = 3; f < F - 3; f++) if (E[f] > -85 && E[f] <= quiet) for (let i = at(f), e = Math.min(n, i + HOP); i < e; i++) { before += x[i] * x[i]; after += out[i] * out[i] }
    return { out, db: Math.max(0, Math.round(10 * Math.log10((before + 1e-12) / (after + 1e-12)))) };
  }
  return { clean, LEVELS };
})();
if (typeof document === 'undefined' && typeof self !== 'undefined' && self.postMessage) self.onmessage = ({ data: m }) => { const r = Klar.clean(m.x, m.rate, m.level, v => self.postMessage({ v })); self.postMessage({ x: r.out, db: r.db }, [r.out.buffer]) };

/* ---------- Im Schnitt ---------- */
// Die Stärke steht in E.clean (0 aus, 1 leicht, 2 stark). Der saubere Ton hängt nur im Arbeitsspeicher an der Quelle, die Aufnahme selbst bleibt unverändert
const Stimme = typeof document === 'undefined' ? null : (() => {
  let job = null, at = null, failed = '';
  const want = () => +X.E?.clean || 0, has = s => s.clean?.k === want(), todo = () => want() && X.srcs.some(s => s.audio && !has(s));
  // Von Stereo bleibt die Mitte: Eine Stimme kommt ohnehin von vorn
  const mono = a => { const x = Float32Array.from(a.getChannelData(0)); if (a.numberOfChannels > 1) { const y = a.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + y[i]) / 2 } return x };
  // Zum Vorhören braucht das Abspielen eine Datei, damit die Stimme bei anderem Tempo gleich hoch bleibt
  function wav(x, rate) { const b = new DataView(new ArrayBuffer(44)), n = x.length * 2, t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))), pcm = new Int16Array(x.length); for (let i = 0; i < x.length; i++) pcm[i] = Math.max(-1, Math.min(1, x[i])) * 32767; t(0, 'RIFF'); b.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, n, true); return new Blob([b, pcm], { type: 'audio/wav' }) }
  const free = s => { if (s.clean) { URL.revokeObjectURL(s.clean.url); delete s.clean } };
  function run(s, k, J) {
    return new Promise((ok, no) => {
      const w = J.w = new Worker('stimme.js'), x = mono(s.audio), rate = s.audio.sampleRate; J.no = no;
      w.onmessage = ({ data: m }) => { if (!m.x) return J.show(m.v); w.terminate(); free(s); s.clean = { k, db: m.db, sampleRate: rate, numberOfChannels: 1, duration: s.audio.duration, getChannelData: () => m.x, url: URL.createObjectURL(wav(m.x, rate)) }; ok() };
      w.onerror = e => { w.terminate(); no(e) }; w.postMessage({ x, rate, level: k }, [x.buffer]);
    });
  }
  const stop = () => { if (job) { job.w?.terminate(); job.no?.({ code: 'cancelled' }); job = null } };
  // Rechnet nach, was zur gewählten Stärke fehlt. Läuft bei jedem Neuzeichnen mit, deshalb gilt auch, was „Rückgängig“ oder Claude einstellt
  function sync() {
    if (job && (job.k !== want() || job.id !== X.id)) stop(); if (job || !todo() || failed === `${X.id}|${want()}`) return;
    const L = X.srcs.filter(s => s.audio && !has(s)), k = want(), J = job = { k, id: X.id, v: 0, show: v => { J.v = v; const p = $('#klp'); if (p) p.value = (J.n + v) / L.length }, n: 0 };
    J.done = (async () => { try { for (const s of L) { await run(s, k, J); J.n++ } } catch (e) { if (e?.code === 'cancelled') return; console.warn(e); failed = `${X.id}|${k}`; oops('Das Rauschen konnte nicht entfernt werden. Es gilt der Ton der Aufnahme.') } if (job === J) job = null; if ($('#ev') && X.id === J.id) { pause(); edPanel() } })();
  }
  const ready = async () => { sync(); await job?.done };

  /* Vorhören: Das Video läuft stumm, daneben der saubere Ton */
  const els = s => s.clean.els ??= [0, 1].map(() => { const a = new Audio(s.clean.url); a.preload = 'auto'; return a });
  const on = s => !!want() && has(s) && !!s.audio;
  function play(s, t, rate) { const L = els(s), a = L.find(a => a !== at) || L[0], old = at; at = a; a.playbackRate = rate; if (Math.abs(a.currentTime - t - lead) > .02) a.currentTime = t + lead; since = performance.now(); fresh = true; a.play().catch(() => {}); if (old && old !== a) old.pause() }
  // Ton und Bild starten nie ganz gleich schnell. Der Rest wird unhörbar über das Tempo ausgeglichen, und beim nächsten Stück gleich mit eingerechnet
  let lead = .04, since = 0, fresh = false;
  function tick(t, rate) { if (!at || at.paused || performance.now() - since < 160) return; const d = t - at.currentTime; if (fresh) { fresh = false; if (Math.abs(d) < .3) lead = Math.max(0, Math.min(.2, lead + d * .7)) } if (Math.abs(d) > .3) at.currentTime = t; at.playbackRate = rate * (Math.abs(d) < .015 ? 1 : 1 + Math.max(-.08, Math.min(.08, d * 1.5))) }
  // Die nächste Stelle schon suchen, solange die jetzige läuft
  const prep = (s, t) => { if (on(s)) { const a = els(s).find(a => a !== at); if (a) a.currentTime = t + lead } };
  const volume = v => { if (at) at.volume = v };
  const hush = () => { at?.pause(); at = null };

  // Wie weit liegen Sprache und Pausen auseinander? Unter etwa 32 Dezibel hört man das Rauschen
  const gap = s => { if (!s.db) return null; const a = Float32Array.from(s.db).filter(v => v > -80).sort(); return a.length > s.db.length * .8 && a.length > 100 ? a[a.length * .92 | 0] - a[a.length * .06 | 0] : null };
  const noisy = () => X.srcs.some(s => { const g = gap(s); return g != null && g >= 8 && g < 32 });
  const panel = () => {
    const k = want(), D = X.srcs.filter(has).map(s => s.clean.db), db = D.length ? Math.max(...D) : 0;
    return `<div class="stack"><b id="kll">Rauschen entfernen</b><div class="seg" role="group" aria-labelledby="kll">${['Aus', 'Leicht', 'Stark'].map((n, i) => `<button data-a="clean2" data-id="${i}" aria-pressed="${k === i}">${n}</button>`).join('')}</div>${job ? '<progress id="klp" max="1" value="0" aria-label="Entferne das Rauschen"></progress>' : ''}<p class="small sub">${job ? 'Entferne das Rauschen …' : k && D.length ? db ? `Die Pausen sind jetzt um ${db} Dezibel leiser. Spiel es ab und vergleich mit „Aus“.` : 'Hier war kein gleichmäßiges Rauschen zu finden. Der Ton bleibt, wie er ist.' : noisy() ? 'Im Hintergrund deiner Aufnahme rauscht es hörbar.' : 'Macht Lüfter, Rauschen und Brummen leiser. Hall und laute Stimmen im Hintergrund bleiben.'}</p></div>`;
  };
  // Ein Hinweis im ersten Reiter, solange noch nichts entschieden ist
  const offer = () => X.E.clean === undefined && noisy() ? `<div class="cuthint"><p><b>Hier rauscht es.</b></p><button data-a="clean2" data-id="1">Rauschen entfernen</button><button class="icon quiet" data-a="clean2" data-id="0" title="Nicht nötig" aria-label="Nicht nötig">${icon('M6 6l12 12M18 6L6 18', 18)}</button></div>` : '';
  EA.clean2 = k => { pause(); failed = ''; const first = X.tab === 'text' && +k; change(() => X.E.clean = +k); if (first) EA.et('ton'); edDraw() };
  return { sync, ready, panel, offer, volume, play, prep, tick, hush, on, free, noisy, stop };
})();
