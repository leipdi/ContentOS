// Hilfen im Schnitt: Geräusche setzen, Ideen für Clips an der passenden Stelle und automatische Farben.
// Die Regeln stehen in edit.js (addSounds, addIdeas, autoSounds, tune), damit Claude über MCP dasselbe kann.
const Hilfe = (() => {
  // Geräusche im fertigen Ablauf. solo: genau einmal, nicht im Takt einer Grafik
  const lead = o => SOUNDS[o.k]?.[3] || 0, when = (o, L) => Edit.soundAt(o, L, lead(o), X.E.speed);
  const placed = L => X.snd.map(o => ({ at: when(o, L), dur: 1, snd: o.k, solo: true, spec: {}, a: o.a, d: o.d, v: o.v, o })).filter(o => o.at != null);
  const near = o => { const i = X.words.findIndex(w => w.s === o.s && w.b > o.t + .06 + lead(o)); return i < 0 ? '' : X.words.slice(i, i + 4).map(w => w.w).join(' ') };
  const x = icon('M6 6l12 12M18 6L6 18', 18), ask0 = `<button class="ai" data-a="hvor">Claude schlägt Geräusche und Clips vor</button>`;

  // Die Bibliothek zeigt eine Gruppe zur Zeit, erst anhören, dann einfügen
  let group = ''; const GROUPS = [...new Set(Object.values(SOUNDS).map(s => s[2] || ''))];
  function sounds() {
    const P = placed(pl());
    return `${X.snd.length ? `<div class="ovl">${X.snd.map(o => { const q = P.find(p => p.o === o); return `<div><button data-a="hgo" data-id="${esc(o.id)}"><b>${esc(Sfx.NAMES[o.k] || o.k)}</b><small>${esc(near(o))}</small></button><span class="num sub small">${q ? mm(q.at) : 'raus'}</span><button class="icon" data-a="hsdel" data-id="${esc(o.id)}" aria-label="Geräusch entfernen">${x}</button></div>` }).join('')}</div>` : `<p class="small sub">Kleine Geräusche halten die Aufmerksamkeit. Weniger ist mehr: etwa eins alle vier Sekunden.</p>`}
    <div class="row">${X.words.length ? ask0 : ''}${X.words.length && !X.snd.length ? '<button data-a="hauto">Automatisch</button>' : ''}</div>
    <p class="small">Zieh ein Geräusch in die Zeitleiste oder tipp es an, dann landet es bei <span id="gat" class="num">${mm(X.t)}</span>.</p><label class="f">Art<select data-sgroup>${GROUPS.map(g => `<option value="${g}"${g === group ? ' selected' : ''}>${g || 'Grundlagen'}</option>`).join('')}</select></label>
    <div class="ovl">${Object.entries(SOUNDS).filter(([, s]) => (s[2] || '') === group).map(([k, [n, use]]) => `<div draggable="true" data-zug="snd:${k}"><button data-a="hsadd" data-id="${k}" aria-label="${n} einfügen"><b>${n}</b><small>${use}</small></button><button class="icon" data-a="hsplay" data-id="${k}" aria-label="${n} anhören">${icon('M7 5l12 7-12 7z', 18)}</button></div>`).join('')}</div>`;
  }
  function ideas() {
    const L = pl(), I = X.idea.map(o => ({ o, at: Edit.spot(o, L) }));
    return `<h3>Hier hilft ein Clip</h3>${I.length ? `<div class="list">${I.map(({ o, at }) => `<div class="item"><div><button class="num tm" data-a="higo" data-id="${esc(o.id)}" aria-label="Zu dieser Stelle springen">${at == null ? '–' : mm(at)}</button> <b>${esc(o.text)}</b><p class="small sub">${esc(near(o))} …</p></div><div class="row nowrap">${window.LOCAL ? `<button data-a="fcidea" data-id="${esc(o.id)}">Suchen</button>` : ''}<button data-a="hiadd" data-id="${esc(o.id)}">Clip wählen</button><button class="icon" data-a="hidel" data-id="${esc(o.id)}" aria-label="Idee entfernen">${x}</button></div></div>`).join('')}</div>` : `<p class="small sub">Claude liest mit, was du sagst, und schlägt vor, an welchen Stellen ein Bild hilft und was darauf zu sehen sein soll.</p>`}${X.words.length ? `<div>${ask0}</div>` : '<p class="small sub">Dafür muss zuerst die Sprache erkannt sein.</p>'}`;
  }
  async function propose(btn) {
    const p = S.posts[X.id]; if (!X.words.length) return toast('Erkenne zuerst, was gesprochen wird.'); const len = Edit.length(X.segs), own = X.ov.map(o => { const i = X.words.findIndex(w => w.s === o.s && w.b > o.t + .05); return i >= 0 ? `Grafik ab Wort ${i}` : '' }).filter(Boolean).join(', ');
    const r = await ask(btn, 'Claude überlegt', sig => sample.json(`Du hilfst beim Schnitt eines kurzen Social-Media-Videos. Du siehst das Transkript mit der Nummer jedes Wortes in eckigen Klammern. Was zwischen ~Tilden~ steht, ist rausgeschnitten.\n\n${ctx()}\nPost: ${p.title}\nLänge: ${Math.round(len)} Sekunden\n${own ? `Schon im Video: ${own}\n` : ''}\nTranskript:\n${Edit.transcript(X)}\n\n1. sounds: ${Math.max(1, Math.round(len / 9))} bis ${Math.max(2, Math.round(len / 5))} Geräusche, jeweils auf dem Wort, zu dem sie gehören. Nur wo sie etwas verstärken, nie zwei kurz hintereinander. Möglich:\n${Object.entries(SOUNDS).map(([k, [, u]]) => `${k}: ${u}`).join('\n')}\n2. ideas: ${Math.max(1, Math.round(len / 15))} bis ${Math.max(2, Math.round(len / 8))} Stellen, an denen ein eigener Clip über der Stimme hilft: konkrete Dinge, Handlungen, Orte, Beispiele. Nicht über den ersten Satz und nicht über sehr persönliche Aussagen, dort soll man die Person sehen. "at" bis "to" sind zusammenhängende Wörter, 2 bis 5 Sekunden. "text" sagt in höchstens 10 Wörtern, was zu sehen ist, so dass man es selbst mit dem Handy filmen kann. "q" sind 1 bis 3 englische Suchwörter für eine Clip-Datenbank, ohne Namen von Personen oder Marken.\n\nAntworte nur mit JSON: {"sounds":[{"at":nummer,"k":"plopp"}],"ideas":[{"at":nummer,"to":nummer,"text":"...","q":"..."}]}`, { signal: sig, cache: false }));
    if (!r || X.id !== p.id) return; const e = { words: X.words, segs: X.segs, br: X.br, snd: [], idea: [] }, log = [];
    // Kommt für eins von beidem nichts Brauchbares, bleibt das Bisherige stehen
    Edit.addSounds(e, Array.isArray(r.sounds) ? r.sounds : [], log, SOUNDS, uid); Edit.addIdeas(e, Array.isArray(r.ideas) ? r.ideas : [], log, uid); if (log.length) console.info('Übersprungen:', log);
    if (!e.snd.length && !e.idea.length) return toast('Claude hatte diesmal keinen passenden Vorschlag.');
    change(() => { if (e.snd.length) X.snd = e.snd; if (e.idea.length) X.idea = e.idea; X.E.sfx = true }); edDraw(); toast(`${e.snd.length} ${e.snd.length === 1 ? 'Geräusch' : 'Geräusche'} gesetzt, ${e.idea.length} ${e.idea.length === 1 ? 'Idee' : 'Ideen'} unter „Clips“`, 'Rückgängig', cutBack());
  }
  function auto() { const e = { words: X.words, segs: X.segs, snd: [] }; Edit.addSounds(e, Edit.autoSounds(X), [], SOUNDS, uid); if (!e.snd.length) return toast('Hier passt gerade kein Geräusch.'); change(() => { X.snd = e.snd; X.E.sfx = true }); edDraw(); toast(`${e.snd.length} ${e.snd.length === 1 ? 'Geräusch' : 'Geräusche'} gesetzt`, 'Rückgängig', cutBack()) }

  /* ---------- Farben ---------- */
  let busy = false;
  // Ein Clip wird an acht Stellen klein angesehen, das reicht für Helligkeit und Farbstich
  async function gauge(src, L) {
    const r = await Cut.reader(src), c = document.createElement('canvas'); c.width = 48; c.height = 48; const g = c.getContext('2d', { willReadFrequently: true }), Y = [], sum = [0, 0, 0]; let sat = 0, n = 0;
    const T = L.reduce((a, s) => a + s.b - s.a, 0), at = q => { for (const s of L) { if (q < s.b - s.a) return s.a + q; q -= s.b - s.a } return L.at(-1).a };
    try { for (let i = 0; i < 8; i++) { const m = await r.at(Math.min(src.dur - .03, at(T * (i + .5) / 8))); if (!m) continue; Cut.pic(g, m, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data; for (let k = 0; k < d.length; k += 4) { const R = d[k] / 255, G = d[k + 1] / 255, B = d[k + 2] / 255, hi = Math.max(R, G, B); Y.push(R * .3 + G * .59 + B * .11); sum[0] += R; sum[1] += G; sum[2] += B; sat += hi ? (hi - Math.min(R, G, B)) / hi : 0; n++ } } } finally { r.close() }
    if (!n) return null; Y.sort((a, b) => a - b); return Edit.tune({ lo: Y[n * .03 | 0], hi: Y[n * .97 | 0], mid: Y[n >> 1], sat: sat / n, rgb: sum.map(v => v / n) });
  }
  async function match(quiet) {
    if (busy) return; busy = true; const id = X.id; pause(); edPanel();
    try { const col = []; for (const [i, s] of X.srcs.entries()) { const L = X.segs.filter(g => g.s === i && g.on); col[i] = await gauge(s, L.length ? L : [{ a: 0, b: s.dur }]) || null } if (X.id !== id) return; change(() => { X.col = col; X.E.tune = true }); if (!quiet) toast(col.length > 1 ? 'Helligkeit und Farben aller Clips angeglichen' : 'Helligkeit und Farben angepasst', 'Rückgängig', cutBack()) }
    catch (e) { console.warn(e); oops('Die Farben konnten nicht gemessen werden.') } finally { busy = false; X.env = null; if ($('#ev') && X.id === id) edDraw() }
  }
  const colour = () => `<label class="row nowrap ck"><input type="checkbox" data-tune${X.E.tune && X.col ? ' checked' : ''}${busy ? ' disabled' : ''}> ${busy ? 'Messe die Farben …' : 'Farben automatisch anpassen'}</label><p class="small sub">Gleicht Helligkeit, Kontrast und Farbstich aus, bei mehreren Clips passen sie danach zusammen. Darüber liegt die Farbstimmung, die du wählst.</p>`;
  document.addEventListener('change', e => { if (e.target.dataset?.sgroup !== undefined) { group = e.target.value; edPanel(); $('[data-sgroup]')?.focus() } });
  document.addEventListener('change', e => { if (e.target.dataset?.tune === undefined) return; if (e.target.checked && !(X.col?.length === X.srcs.length)) return match(); change(() => X.E.tune = e.target.checked); edDraw() });

  Object.assign(EA, {
    hvor: (_, b) => propose(b), hauto: auto,
    hsadd: k => { const q = here(); change(() => { X.snd.push({ id: uid(), ...q, k }); X.snd.sort((a, b) => a.s - b.s || a.t - b.t); X.E.sfx = true }); edDraw(); Sfx.play(k, X.E.sfxVol) },
    hsplay: k => Sfx.play(k, X.E.sfxVol),
    hsdel: id => { change(() => X.snd = X.snd.filter(o => o.id !== id)); X.selN = null; edDraw(); toast('Geräusch entfernt', 'Rückgängig', cutBack()) },
    hgo: id => { const o = X.snd.find(o => o.id === id), t = o && when(o, pl()); if (!o) return; pause(); X.selN = id; if (t != null) seekTo(t); edPanel(); Tonspur.play(o) },
    higo: id => { const o = X.idea.find(o => o.id === id), t = o && Edit.spot(o, pl()); pause(); if (t != null) seekTo(t) },
    hiadd: id => { const o = X.idea.find(o => o.id === id); if (o) Covers.pick({ s: o.s, t: o.t, d: o.d, idea: o.id }) },
    hidel: id => { change(() => X.idea = X.idea.filter(o => o.id !== id)); edPanel(); toast('Idee entfernt', 'Rückgängig', cutBack()) },
  });
  return { lead, placed, sounds, ideas, colour, match };
})();
