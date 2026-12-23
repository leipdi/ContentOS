// Den Bildschirm aufnehmen, während die Kamera läuft. Er wird ein eigener Clip über dem Video (edit.br mit mit: true),
// der jeden Schnitt der Stimme mitmacht. Ohne Kamera geht auch der Bildschirm allein, dann ist er selbst das Video (post.schirm).
const Schirm = (() => {
  const now = { st: null, rec: null };
  const can = () => !!navigator.mediaDevices?.getDisplayMedia && !!window.MediaRecorder && !matchMedia('(pointer:coarse)').matches;
  const say = t => { const m = $('#cammsg'); if (m) m.textContent = t };
  async function ask() {
    try { return await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: false }) }
    catch (e) { say(e.name === 'NotAllowedError' ? 'Der Bildschirm ist nicht freigegeben. Auf dem Mac erlaubst du das in den Systemeinstellungen unter „Datenschutz und Sicherheit“, „Bildschirmaufnahme“.' : 'Der Bildschirm lässt sich hier nicht aufnehmen.'); return null }
  }
  function draw() {
    const b = $('#scrb'), v = $('#scrv'); if (!b) return; b.hidden = !can() || !!R.only; b.textContent = now.st ? 'Bildschirm weglassen' : 'Bildschirm dazu'; b.setAttribute('aria-pressed', !!now.st);
    v.hidden = !now.st; if (v.srcObject !== now.st) v.srcObject = now.st;
  }
  // Beendet jemand die Freigabe in der Leiste des Browsers, ist damit auch die laufende Aufnahme fertig
  const watch = (st, f) => st.getVideoTracks()[0].addEventListener('ended', () => { if (R.rec?.state === 'recording') R.rec.stop(); f() });
  const off = () => { now.st?.getTracks().forEach(t => t.stop()); now.st = null; draw() };
  async function toggle() {
    if (R.rec?.state === 'recording') return toast('Das geht erst nach „Stopp“'); if (now.st) return off(); say('');
    const st = await ask(); if (!st) return; if (!R.stream || !$('#scrb')) return st.getTracks().forEach(t => t.stop());
    now.st = st; watch(st, () => { if (now.st === st) off() }); draw();
  }
  // Nur der Bildschirm und deine Stimme, für Computer ohne Kamera
  async function only() {
    say(''); const st = await ask(); if (!st) return;
    try { const mic = ls.get('dev-mic', ''), a = await navigator.mediaDevices.getUserMedia({ audio: { ...(mic ? { deviceId: { ideal: mic } } : {}), echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); st.addTrack(a.getAudioTracks()[0]) }
    catch { st.getTracks().forEach(t => t.stop()); return say('Hier wurde kein Mikrofon gefunden, oder es ist nicht erlaubt.') }
    if (!$('#camv')) return st.getTracks().forEach(t => t.stop());
    R.stream?.getTracks().forEach(t => t.stop()); R.stream = st; R.only = true; watch(st, () => { if (R.stream === st) A.camoff() }); showCam();
  }
  // Startet zusammen mit der Kamera. Der Ton läuft nur mit, damit beide Dateien gleich beginnen, auch wenn sich auf dem Bildschirm nichts bewegt
  function start(mime) {
    now.rec = null; if (!now.st) return;
    const ch = [], t0 = performance.now(), r = new MediaRecorder(new MediaStream([...now.st.getVideoTracks(), ...R.stream.getAudioTracks()]), { mimeType: mime, videoBitsPerSecond: 6e6, videoKeyFrameIntervalDuration: 1000 });
    r.ondataavailable = e => { if (e.data.size) ch.push(e.data) };
    now.rec = { r, end: new Promise(k => r.onstop = () => k(ch.length ? { blob: new Blob(ch, { type: mime.split(';')[0] }), len: (performance.now() - t0) / 1e3 } : null)) }; r.start(500);
  }
  // Nach „Stopp“: Datei zum Post legen. Liefert, was sich die Aufnahme merkt
  async function done(id, i) {
    const x = now.rec; now.rec = null; if (!x) return null; if (x.r.state !== 'inactive') x.r.stop();
    const s = await x.end; if (!s) return null; const len = +s.len.toFixed(3); return { f: await Medien.addClip(id, s.blob, `Bildschirm ${i + 1}`, len), len };
  }
  // Neu im Schnitt: über jede Aufnahme den Bildschirm legen, der dazu lief. fresh: nur diese, sonst alle
  function join(list, fresh) {
    list.forEach((s, i) => { if (s && X.srcs[i] && (!fresh || fresh.has(i))) X.br.push({ id: uid(), name: 'Bildschirm', kind: 'video', f: s.f, len: s.len, s: i, t: 0, d: +X.srcs[i].dur.toFixed(3), a: 0, how: 'halb', vol: 0, mit: true }) });
    X.br.sort((a, b) => a.s - b.s || a.t - b.t);
  }
  return { can, draw, toggle, only, off, start, done, join };
})();
