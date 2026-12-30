// Aus einem langen Video mehrere kurze machen. Jedes kurze Video ist ein eigener Post mit eigenem Schnitt,
// das Original bleibt unverändert und wird nicht kopiert: der Schnitt merkt sich in `from`, von welchem Post die Aufnahme stammt.
// Welche Stellen sich eignen, rechnet Edit.clips in edit.js aus.
const LONG = 75;
const clipBtn = () => X.heard && Edit.length(X.segs) > LONG ? `<button data-a="clips">Kurze Videos daraus machen</button>` : '';
const clipText = c => X.words.slice(c.i, c.j + 1).filter(w => Edit.kept(X.segs, w)).map(w => w.w).join(' ');
const clipTitle = Edit.firstLine;

function clipSheet() {
  const C = X.clips, U = Edit.units(X.words, X.segs), n = C.list.filter(c => c.on).length;
  const card = (c, k) => { const i = Edit.clipInfo(X.words, X.segs, c); return `<section class="panel clipc"><div class="row nowrap"><input type="checkbox" id="clip-on-${k}" data-clipon="${k}"${c.on ? ' checked' : ''} aria-label="Dieses Video anlegen"><input id="clip-t-${k}" data-clipt="${k}" maxlength="120" aria-label="Titel" value="${esc(c.title)}"></div>
    <p class="meta">Ab ${mm(X.words[c.i].a)}, ${Math.round(i.sec / (X.E?.speed || 1))} Sekunden${c.why ? `. ${esc(c.why)}` : ''}</p><blockquote>${esc(clipText(c))}</blockquote>
    <div class="row"><button data-a="clipedge" data-id="${k},a,-1"${Edit.moveClip(U, X.words, c, 'a', -1) ? '' : ' disabled'}>Satz davor dazu</button><button data-a="clipedge" data-id="${k},a,1"${Edit.moveClip(U, X.words, c, 'a', 1) ? '' : ' disabled'}>Ersten Satz weg</button><button data-a="clipedge" data-id="${k},b,1"${Edit.moveClip(U, X.words, c, 'b', 1) ? '' : ' disabled'}>Satz danach dazu</button><button data-a="clipedge" data-id="${k},b,-1"${Edit.moveClip(U, X.words, c, 'b', -1) ? '' : ' disabled'}>Letzten Satz weg</button></div></section>` };
  sheet('Kurze Videos daraus machen', `<p class="lead">Diese Stellen könnten allein stehen: Sie fangen mit einem neuen Gedanken an und hören mit einem ganzen Satz auf. Lies kurz drüber, ob ohne den Rest etwas fehlt.</p>
  <div class="row"><button class="ai" data-a="clipai">Claude aussuchen lassen</button></div>
  ${C.list.map(card).join('') || '<p class="empty">Hier war keine Stelle zwischen 20 und 60 Sekunden zu finden, die für sich steht. Claude findet vielleicht trotzdem etwas.</p>'}
  ${C.list.length ? `<button class="pri big" data-a="clipgo"${n ? '' : ' disabled'}>${n === 1 ? 'Ein kurzes Video anlegen' : `${n} kurze Videos anlegen`}</button><p class="small sub">Jedes wird ein eigener Post mit Untertiteln und deinem Look. Dein langes Video bleibt, wie es ist.</p>` : ''}`);
  DG._r = true;
}
const withTitles = L => L.map(c => ({ on: true, ...c, title: c.title || clipTitle(clipText(c)) }));

async function clipAi(btn) {
  const id = X.id, U = Edit.units(X.words, X.segs);
  const r = await ask(btn, 'Claude liest', sig => sample.json(`Du suchst in einem langen Video Stellen, die als eigenes kurzes Hochkantvideo funktionieren. Du siehst jeden Satz mit seiner Nummer und dem Beginn in Sekunden.\n\n${ctx()}\nPost: ${S.posts[id].title}\n\n${U.map((u, k) => `[${k}] ${Math.round(u.a)}s: ${X.words.slice(u.i, u.j + 1).map(w => w.w).join(' ')}`).join('\n')}\n\nWähl höchstens 6 Stellen von je 20 bis 60 Sekunden. Regeln: Wer das lange Video nicht kennt, versteht die Stelle. Der erste Satz macht neugierig und bezieht sich nicht auf etwas davor. Pointe, Ergebnis oder Begründung sind mit drin, lieber einen Satz mehr. Stellen überschneiden sich nicht. Lieber wenige gute.\nAntworte nur mit einem JSON-Array: [{"von":nummer,"bis":nummer,"titel":"kurz, wie man es jemandem erzählt","warum":"ein kurzer Satz"}]`, { signal: sig, cache: false }));
  if (!Array.isArray(r) || X.id !== id) return;
  const L = r.filter(c => U[c.von] && U[c.bis] && c.von <= c.bis).slice(0, 8).map(c => ({ i: U[c.von].i, j: U[c.bis].j, title: String(c.titel || '').slice(0, 120), why: String(c.warum || '').slice(0, 160) })).filter(c => X.words[c.i].s === X.words[c.j].s).sort((a, b) => a.i - b.i);
  if (!L.length) return oops('Claude hat keine passende Stelle gefunden.');
  X.clips.list = withTitles(L); if (DG.open) clipSheet();
}

function clipGo() {
  const src = S.posts[X.id], C = X.clips.list.filter(c => c.on); if (!C.length) return; keepEdit();
  const made = C.map((c, k) => {
    const text = clipText(c), title = c.title.trim() || clipTitle(text), p = newPost({ project: src.project, title, pillar: src.pillar, hook: clipTitle(text), channels: [...src.channels], ...(src.deal ? { deal: src.deal } : {}), created: Date.now() + k, beats: [{ k: 'Gesprochen', s: Math.round(Edit.clipInfo(X.words, X.segs, c).sec), h: '', x: text }] });
    p.edit = Edit.clip({ ...plain(src.edit), segs: X.segs, cuts: X.cuts, words: X.words, ov: X.ov, br: X.br, ...(X.face ? { face: X.face } : {}), ...(X.snd.length ? { snd: X.snd } : {}), ...(X.idea.length ? { idea: X.idea } : {}), ...(X.kf.length ? { kf: plain(X.kf) } : {}), ...(X.col ? { col: X.col } : {}), pool: X.pool, E: X.E }, c.i, c.j, { id: uid, from: src.id, hook: title, lead: Hilfe.lead }); atLeast(p, 'dreh'); save('posts', p); return p;
  });
  sheet(made.length === 1 ? 'Ein kurzes Video angelegt' : `${made.length} kurze Videos angelegt`, `<p class="lead">Sie liegen unter „Ideen“ und „Plan“. Schau jedes kurz an, bevor du es speicherst.</p><div class="list">${made.map(p => `<div class="item"><div><b>${esc(p.title)}</b><p class="meta">${secs(Edit.length(p.edit.segs) / (p.edit.E.speed || 1))}</p></div><button data-a="clipopen" data-id="${esc(p.id)}">Ansehen</button></div>`).join('')}</div><div><button data-a="clipundo" data-id="${made.map(p => esc(p.id)).join(',')}">Alle wieder entfernen</button></div>`);
  DG._r = true;
}

// Ein kurzes Video öffnet die Aufnahme seines Originals: erst die gerade offene, dann die in ContentOS aufgenommene, dann die gemerkte Datei
const ownCut = sAfter.schnitt;
sAfter.schnitt = async p => {
  const from = p.edit?.from; if (!from || X.id === p.id && X.srcs.length) return ownCut(p);
  if (Object.keys(await loadTakes(p)).length) return ownCut(p);
  const fits = (L, F = p.edit.files) => L.length === F.length && L.every((f, i) => f.size === F[i][1]), here = () => S.id === p.id && S.stage === 'schnitt';
  const open = async files => { await edLoad(p, files); if (here()) clipZoom() };
  if (X.srcs.length && fits(X.srcs)) return open(X.srcs.map(s => [s]));
  const takes = Object.values(await idb.get(from) || {}).map((t, i) => [t.blob, `Teil ${i + 1}`]);
  if (takes.length && fits(takes.map(t => t[0]), mainFiles(p.edit))) return here() && open(takes);
  if (!await idb.get('h-' + p.id)) { const h = await idb.get('h-' + from); if (h) await idb.set('h-' + p.id, h) }
  return ownCut(p);
};
// Die Zeitleiste zeigt das ganze Original. Für den Anfang gleich auf die eigene Stelle zoomen
function clipZoom() { const on = X.segs.filter(g => g.on); if (!on.length) return; const a = toTape(on[0].s, on[0].a), len = toTape(on.at(-1).s, on.at(-1).b) - a; X.zoom = clampN(srcTotal() / (len * 1.4), 1, 60); drawWave(); const w = $('#wv'); if (w) { w.scrollLeft = (a - len * .2) / srcTotal() * TL.W; drawWave() } }
// Wird die Aufnahme im Original verworfen oder neu gedreht, behält sie das erste kurze Video, das sie noch braucht
function passTakes(id) { const L = Object.values(S.posts).filter(p => p.edit?.from === id), t = R.pid === id && Object.keys(R.takes).length ? { ...R.takes } : null; if (!L.length || !t) return; idb.set(L[0].id, t).catch(() => oops(FULL)); for (const p of L) { if (p === L[0]) delete p.edit.from; else p.edit.from = L[0].id; save('posts', p) } }

Object.assign(MORE.click, {
  clips: () => { pause(); X.clips = { list: withTitles(Edit.clips(X.words, X.segs)) }; clipSheet() },
  clipai: (_, b) => clipAi(b), clipgo: clipGo,
  clipedge: v => { const [k, side, d] = v.split(','), c = X.clips.list[k], n = Edit.moveClip(Edit.units(X.words, X.segs), X.words, c, side, +d); if (!n) return; const auto = c.title === clipTitle(clipText(c)), y = DG.scrollTop; Object.assign(c, n); if (auto) c.title = clipTitle(clipText(c)); clipSheet(); DG.scrollTop = y; $(`[data-a="clipedge"][data-id="${v}"]`)?.focus() },
  clipopen: id => { DG._r = false; DG.close(); openPost(id, 'schnitt') },
  clipundo: v => { for (const id of v.split(',')) del('posts', id); DG.close(); render(); toast('Die kurzen Videos sind wieder weg') }
});
document.addEventListener('input', e => { const k = e.target.dataset?.clipt; if (k !== undefined) X.clips.list[k].title = e.target.value });
document.addEventListener('change', e => { const k = e.target.dataset?.clipon; if (k !== undefined) { X.clips.list[k].on = e.target.checked; const y = DG.scrollTop; clipSheet(); DG.scrollTop = y; $('#clip-on-' + k)?.focus() } });
