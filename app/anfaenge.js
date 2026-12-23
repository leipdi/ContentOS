/* ---------- Anfänge testen ----------
   Dasselbe Video mit verschiedenen ersten Sekunden: anderer Text im Bild, auf Wunsch ein anderer Satz zuerst.
   post.anf = [{ id, t: Text im Bild, at: { s, a, b } Satz am Anfang, n: Aufrufe, sec: Sehdauer }]. Der Schnitt selbst bleibt, wie er ist. */
const Starts = (() => {
  // Welcher Anfang liegt vorn? Die Sehdauer sagt mehr als die Aufrufe, zählt aber nur, wenn sie überall eingetragen ist
  const MANY = 200;
  function best(list) {
    const L = (list || []).filter(x => x.n > 0 || x.sec > 0); if (L.length < 2) return null; const by = L.every(x => x.sec > 0) ? 'sec' : L.every(x => x.n > 0) ? 'n' : null; if (!by) return null;
    const S = [...L].sort((a, b) => b[by] - a[by]), f = S[0][by] / S[1][by];
    return { id: S[0].id, by, f, sure: f >= 1.15 && L.every(x => x.n >= MANY) };
  }
  return { best, MANY };
})();

/* ---------- Oberfläche ---------- */
const Anf = (() => {
  const MAX = 4, L = 'ABCD', here = () => S.posts[X.id], list = p => p?.anf || [];
  const lines = () => Edit.playLines(X).filter(l => l.j - l.i >= 2 && X.words.slice(l.i, l.j + 1).some(w => Edit.kept(X.segs, w)));
  const words = at => { const I = X.words.flatMap((w, i) => at && w.s === at.s && w.b > at.a + .02 && w.a < at.b - .02 ? [i] : []); return I.length ? [I[0], I.at(-1)] : null };
  const say = l => X.words.slice(l.i, l.j + 1).filter(w => Edit.kept(X.segs, w)).map(w => w.w).join(' ');
  // So sieht der Schnitt mit diesem Anfang aus. Der offene Schnitt wird dabei nicht angefasst
  function over(v) { const t = { ...X, ord: X.ord ? plain(X.ord) : null }, r = words(v.at); if (r) Edit.shift(t, r[0], r[1], 0); return { ord: t.ord || null, E: { ...X.E, hook: !!v.t.trim(), hookText: v.t } } }
  function envOf(v) { const old = { ord: X.ord, E: X.E }; try { Object.assign(X, over(v)); return env() } finally { Object.assign(X, old) } }

  const put = f => { const p = here(); p.anf = list(p); f(p.anf); save('posts', p) };
  // Feste Kennungen: Öffnen zwei Geräte das Fenster, entstehen trotzdem nur zwei Anfänge
  const seed = () => { if (!list(here()).length) put(a => a.push({ id: 'a', t: X.E.hook ? X.E.hookText : '' }, { id: 'b', t: here().hook && here().hook !== X.E.hookText ? here().hook.slice(0, 90) : '' })) };
  const result = (p, x, i) => `<div class="anfn"><label class="f">Aufrufe<input type="number" min="0" inputmode="numeric" data-anf="n" data-id="${x.id}" value="${x.n || ''}"></label><label class="f">Sehdauer, Sek.<input type="number" min="0" step="0.1" inputmode="decimal" data-anf="sec" data-id="${x.id}" value="${x.sec || ''}"></label></div>`;
  const verdict = p => { const b = Starts.best(list(p)); if (!b) return '<p class="small sub">Trag bei mindestens zwei Anfängen dieselbe Zahl ein, dann siehst du, welcher vorn liegt.</p>'; const i = list(p).findIndex(x => x.id === b.id), x = list(p)[i], known = (projOf(p)?.learn || []).some(l => l.anf === p.id);
    return `<div class="line"><p><b>${L[i]} liegt vorn</b>${b.f > 1.01 ? `: ${nf((b.f - 1) * 100)} % ${b.by === 'sec' ? 'länger angesehen' : 'mehr Aufrufe'} als der nächste` : ', aber nur hauchdünn'}. ${b.sure ? '' : `Das kann noch Zufall sein${b.f >= 1.15 ? `. Verlässlicher wird es ab etwa ${Starts.MANY} Aufrufen pro Fassung` : ''}.`}</p>${b.sure && x.t ? known ? '<span class="small sub">Gemerkt</span>' : `<button data-a="anflearn" data-id="${p.id}">Merken</button>` : ''}</div>` };
  // Unter „Ergebnis“, sobald es Fassungen gibt
  const card = p => list(p).length < 2 || !p.anfs ? '' : `<section class="stack"><h2>Welcher Anfang lief besser?</h2><div class="list">${list(p).map((x, i) => `<div class="item"><div><b>${L[i]}</b> ${esc(x.t || 'Ohne Text im Bild')}</div>${result(p, x, i)}</div>`).join('')}</div><div id="anfv">${verdict(p)}</div></section>`;

  function open() {
    if (!X.srcs.length || !pl().length) return; const p = here(); seed(); const A = list(p), S_ = lines();
    sheet('Anfänge testen', `<div class="stack"><p class="lead">Dasselbe Video, andere erste Sekunden. ContentOS speichert jede Fassung als eigene Datei, und du siehst, wo die Leute dranbleiben.</p>
      <div class="anfs">${A.map((x, i) => `<div class="panel"><div class="head"><h3>${L[i]}</h3>${A.length > 2 ? `<button class="icon quiet" data-a="anfdel" data-id="${x.id}" aria-label="Anfang ${L[i]} entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button>` : ''}</div><canvas data-anfc="${x.id}" width="270" height="${Math.round(270 * FMX[X.E.format][1] / FMX[X.E.format][0])}" role="img" aria-label="So fängt Fassung ${L[i]} an"></canvas>
        <label class="f">Text im Bild<textarea rows="2" maxlength="90" data-anf="t" data-id="${x.id}" placeholder="Leer: kein Text">${esc(x.t)}</textarea></label>
        ${S_.length > 1 ? `<label class="f">Beginnt mit<select data-anf="at" data-id="${x.id}"><option value="">Wie im Schnitt</option>${S_.map(l => { const w = X.words, r = words(x.at); return `<option value="${l.i},${l.j}"${r && r[0] === l.i ? ' selected' : ''}>${esc(say(l).slice(0, 70))}</option>` }).join('')}</select></label>` : ''}
        <button data-a="anfuse" data-id="${x.id}">In den Schnitt übernehmen</button></div>`).join('')}</div>
      <p class="small sub">Bei Instagram geht das mit Test-Reels: Beim Teilen „Test“ einschalten, dann sehen das Reel zuerst nur Leute, die dir nicht folgen. Dafür braucht dein Konto genug Follower. Poste alle Fassungen mit demselben Text und warte mindestens einen Tag. Die Zahlen trägst du unter „Ergebnis“ ein.</p>
      <div class="sfoot"><div class="row">${A.length < MAX ? '<button data-a="anfadd">Noch ein Anfang</button>' : ''}${X.words.length || p.hook ? '<button class="ai" data-a="anfask">Claude schlägt Anfänge vor</button>' : ''}</div><button class="pri" data-a="anfsave">Alle ${A.length} speichern</button></div></div>`, '', 'wide');
    draw();
  }
  let turn = 0;
  // Kleine Vorschau: das Bild kurz nach Beginn, mit Text und Untertitel
  async function draw() {
    const my = ++turn; pause(); await Motion.fonts(mp());
    for (const x of list(here())) {
      const E = envOf(x), P = Edit.plan(X.segs, E.ord), t = Math.min(.8, Cut.total(P) / 2), p = P[Cut.at(P, t)]; if (!p) continue;
      await Cut.seek(X.srcs[p.s].video, Math.min(p.b - .01, p.a + t - p.at)); if (my !== turn) return; const c = $(`[data-anfc="${x.id}"]`); if (!c) return; Cut.frame(c.getContext('2d'), c.width, c.height, E, t, P, X.srcs[p.s].video, Covers.pic(E, t));
    }
  }
  async function propose(btn) {
    const p = here(), W = lines();
    const r = await ask(btn, 'Claude überlegt', sig => sample.json(`Für ein kurzes Social-Media-Video sollen verschiedene Anfänge gegeneinander getestet werden. Der Rest des Videos bleibt gleich.\n\n${ctx()}\nPost: ${p.title}\nErster Satz im Skript: ${p.hook || '-'}\n\nGesprochene Sätze:\n${W.map((l, i) => `${i}: ${say(l)}`).join('\n') || '-'}\n\nSchlag 3 deutlich verschiedene Anfänge vor, zum Beispiel eine Frage, eine überraschende Aussage, das Ergebnis zuerst. "text" steht in den ersten Sekunden im Bild, höchstens 7 Wörter, und verspricht nur, was das Video hält. "satz" ist die Nummer des Satzes, mit dem das Video beginnen soll, oder null, wenn der Anfang bleibt. Der Satz muss ganz vorn allein verständlich sein.\n\nAntworte nur mit JSON: {"anfaenge":[{"text":"...","satz":null}]}`, { signal: sig, cache: false }));
    const N = (Array.isArray(r?.anfaenge) ? r.anfaenge : []).filter(x => typeof x?.text === 'string' && x.text.trim()).slice(0, MAX - 1); if (!r || X.id !== p.id) return; if (!N.length) return toast('Claude hatte diesmal keinen passenden Vorschlag.');
    const old = plain(p); put(a => a.splice(1, a.length, ...N.map(x => { const l = Number.isInteger(x.satz) ? W[x.satz] : null; return { id: uid(), t: x.text.trim().slice(0, 90), ...(l ? { at: spot(l.i, l.j) } : {}) } })));
    if (DG.open) open(); toast(`${N.length} ${N.length === 1 ? 'Anfang' : 'Anfänge'} von Claude`, 'Rückgängig', backTo('posts', old, () => $('.anfs') && open()));
  }
  const spot = (i, j) => ({ s: X.words[i].s, a: +X.words[i].a.toFixed(2), b: +X.words[j].b.toFixed(2) });

  let t = 0;
  document.addEventListener('input', e => {
    const k = e.target.dataset?.anf; if (!k) return; const el = e.target, p = k === 't' || k === 'at' ? here() : cur(), x = list(p).find(x => x.id === el.dataset.id); if (!x) return;
    if (k === 't') x.t = el.value; else if (k === 'at') { const [i, j] = el.value.split(',').map(Number); if (el.value) x.at = spot(i, j); else delete x.at } else if (+el.value > 0) x[k] = +el.value; else delete x[k];
    save('posts', p); clearTimeout(t); t = setTimeout(() => k === 't' || k === 'at' ? draw() : $('#anfv') && ($('#anfv').innerHTML = verdict(p)), 250);
  });
  Object.assign(MORE.click, {
    anfopen: open, anfask: (_, b) => propose(b), anfadd: () => { put(a => a.push({ id: uid(), t: '' })); open() }, anfdel: id => { put(a => a.splice(a.findIndex(x => x.id === id), 1)); open() },
    anfuse: id => { const v = list(here()).find(x => x.id === id); DG.close(); change(() => Object.assign(X, over(v))); X.env = null; X.t = 0; edDraw(); toast('Dein Video fängt jetzt so an', 'Rückgängig', cutBack()) },
    anfsave: async () => { const p = here(); DG.close(); const n = await edRender(list(p).map((x, i) => ({ f: X.E.format, n: L[i], env: () => envOf(x) }))); if (n) { p.anfs = Date.now(); save('posts', p) } },
    anflearn: pid => { const p = S.posts[pid], q = projOf(p), old = plain(q), b = Starts.best(list(p)), x = list(p).find(x => x.id === b?.id); if (!x) return; const R = list(p).filter(y => y !== x && y.t).map(y => `„${y.t}“`); (q.learn ??= []).push({ d: iso(new Date), t: `Als Anfang lief „${x.t}“ besser${R.length ? ` als ${R.join(' und ')}` : ''}, bei gleichem Video (${b.by === 'sec' ? 'Sehdauer' : 'Aufrufe'} plus ${nf((b.f - 1) * 100)} %)`, post: pid, anf: pid }); save('projects', q); $('#anfv').innerHTML = verdict(p); toast('Gemerkt. Claude berücksichtigt das ab jetzt.', 'Rückgängig', backTo('projects', old, render)) }
  });
  return { card, envOf };
})();
