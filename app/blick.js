// Letzter Blick vor dem Posten: sieht und hört sich das fertige Video einmal an und meldet, was sonst erst nach dem Hochladen auffällt.
// judge rechnet nur mit Zahlen, darüber hinaus wird nichts verändert oder verschickt.
const Blick = (() => {
  // Fingerabdruck des Schnitts: Wurde nach dem Speichern noch etwas geändert?
  const mark = e => { if (!e) return ''; let h = 2166136261; for (const c of JSON.stringify({ ...e, rev: 0 })) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36) };
  const s1 = v => String(+v.toFixed(1)).replace('.', ',') + ' Sekunden';
  // db: Lautstärke in gleich langen Schritten (hop Sekunden), null heißt nicht gemessen, false heißt keine Tonspur. dark: Zeiten mit leerem, schwarzem Bild
  function judge({ w, h, dur, db = null, hop = .01, lufs = null, dark = [], channels = [], stale = false }) {
    const out = [], say = (t, at) => out.push({ t, ...(at != null ? { at: +at.toFixed(2) } : {}) });
    if (stale) say('Der Schnitt ist neuer als dieses Video. Speicher es im Schnitt noch einmal.');
    if (dark.length) say(dark[0] < .2 ? 'Das Video beginnt mit einem schwarzen Bild.' : 'Hier ist das Bild schwarz.', dark[0]);
    if (db === false || db && !(lufs > -50)) say('Das Video hat keinen Ton.');
    else if (db) {
      if (lufs < -22) say('Der Ton ist ziemlich leise.');
      const on = lufs - 22, runs = []; let a = -1; for (let i = 0; i <= db.length; i++) if (i < db.length && db[i] < on) { if (a < 0) a = i } else if (a >= 0) { runs.push([a * hop, i * hop]); a = -1 }
      const first = runs[0]?.[0] === 0 ? runs[0][1] : 0; if (first >= 1) say(`Am Anfang ist ${s1(first)} nichts zu hören. Da wischen viele schon weiter.`, 0);
      const gap = runs.filter(r => r[0] > 0 && r[1] < dur - .3).sort((x, y) => y[1] - y[0] - x[1] + x[0])[0]; if (gap && gap[1] - gap[0] >= 2) say(`Hier ist ${s1(gap[1] - gap[0])} nichts zu hören.`, gap[0]);
    }
    if (h > w && dur > 180) { const c = ['youtube', 'instagram'].filter(c => channels.includes(c)); if (c.length) say(`Länger als 3 Minuten. ${c.includes('youtube') ? 'YouTube zeigt es dann nicht als Short' : ''}${c.length > 1 ? ', und ' : ''}${c.includes('instagram') ? 'Instagram schlägt es neuen Leuten nicht vor' : ''}.`) }
    return out;
  }
  const seen = new WeakMap();
  async function measure(blob) {
    const v = document.createElement('video'), url = URL.createObjectURL(blob); v.muted = true; v.preload = 'auto'; v.src = url;
    try {
      await new Promise((r, j) => { v.onloadeddata = r; v.onerror = j; setTimeout(j, 15000) });
      const dur = v.duration, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), dark = []; c.width = 36; c.height = 64;
      for (const t of [.05, ...[...Array(8)].map((_, i) => dur * (i + 1) / 9)]) { await Cut.seek(v, t); x.drawImage(v, 0, 0, 36, 64); const d = x.getImageData(0, 0, 36, 64).data; let top = 0; for (let i = 0; i < d.length; i += 4) top = Math.max(top, d[i], d[i + 1], d[i + 2]); if (top < 24) dark.push(t) }
      // Sehr lange Videos brauchen zum Reinhören zu viel Arbeitsspeicher
      if (dur > 900) return { w: v.videoWidth, h: v.videoHeight, dur, dark };
      const a = await Cut.sound(blob); if (!a) return { w: v.videoWidth, h: v.videoHeight, dur, dark, db: false };
      const db = Cut.loud(a), ch = [0, 1].map(i => a.getChannelData(Math.min(i, a.numberOfChannels - 1)));
      return { w: v.videoWidth, h: v.videoHeight, dur, dark, db, hop: a.duration / db.length, lufs: Cut.lufs(ch) };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url) }
  }
  async function draw(p) {
    const el = $('#vchk'), blob = OUT.id === p.id && OUT.blob; if (!el || !blob) return;
    if (!seen.has(blob)) { el.innerHTML = '<li class="sub">Dein Video wird geprüft …</li>'; seen.set(blob, measure(blob)) }
    let m; try { m = await seen.get(blob) } catch (e) { console.warn(e); el.innerHTML = ''; return }
    if (!el.isConnected || OUT.blob !== blob) return;
    const q = S.posts[p.id] || p, L = judge({ ...m, channels: q.channels, stale: !!(q.outh && q.edit && q.outh !== mark(q.edit)) });
    el.innerHTML = L.length ? L.map(o => `<li class="no">${esc(o.t)}${o.at != null ? ` <button class="lnk" data-a="pvat" data-id="${o.at}">Ansehen</button>` : ''}</li>`).join('') : `<li class="ok">${m.db ? 'Video geprüft: Bild, Ton und Länge passen' : 'Bild und Länge geprüft, den Ton nicht'}</li>`;
  }
  const show = t => { const v = $('#pv'); if (!v) return; v.hidden = false; v.currentTime = +t; v.play().catch(() => {}); $('#pvb').textContent = 'Vorschau zeigen' };
  return { mark, judge, draw, show };
})();
