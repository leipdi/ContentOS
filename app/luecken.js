// Lücken finden: Themen und Formate gekreuzt. Zeigt, was du oft machst, was gut läuft und was du noch nie probiert hast.
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Gaps = (() => {
  const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0 };
  // posts: [{ id, pillar, format, date, live, views }]. Erst ab zwei Posts mit Zahlen gibt es einen Vergleich, erst ab vier insgesamt lohnt er sich
  const rate = (list, all) => { const v = list.filter(p => p.live && p.views).map(p => p.views); return v.length >= 2 && all.length >= 4 ? mid(v) / mid(all) : null };
  function grid(posts, pillars, formats) {
    const all = posts.filter(p => p.live && p.views).map(p => p.views);
    const rows = formats.map(f => { const L = posts.filter(p => p.format === f); return { f, n: L.length, x: rate(L, all), cells: pillars.map(t => { const c = L.filter(p => p.pillar === t); return { t, n: c.length, x: rate(c, all) } }) } });
    // Vorschlag: das Format, das am besten läuft, mit einem Thema, bei dem es noch fehlt. Bei mehreren das Thema mit den wenigsten Posts
    const count = t => posts.filter(p => p.pillar === t).length;
    const best = rows.filter(r => r.x >= 1.2 && r.cells.some(c => !c.n)).sort((a, b) => b.x - a.x)[0];
    const tip = best ? { f: best.f, x: best.x, t: best.cells.filter(c => !c.n).map(c => c.t).sort((a, b) => count(a) - count(b))[0] } : null;
    return { rows, tip };
  }
  // Lief deutlich besser als üblich und ist mindestens drei Monate her. "again" ist die Kennung des Posts, der schon einmal wieder aufgegriffen wurde
  function again(posts, today) {
    const all = posts.filter(p => p.live && p.views).map(p => p.views), m = mid(all), used = new Set(posts.map(p => p.again).filter(Boolean)); if (all.length < 4) return [];
    return posts.filter(p => p.live && p.date && p.views >= m * 1.5 && !used.has(p.id) && (Date.parse(today) - Date.parse(p.date)) / 864e5 >= 90).map(p => ({ id: p.id, x: p.views / m })).sort((a, b) => b.x - a.x).slice(0, 5);
  }
  return { grid, again };
})();

/* ---------- Oberfläche ---------- */
// Eine Frage pro Format. Wer sie beantwortet, hat die Idee
const GAPQ = {
  mythos: 'Welchen Irrtum über „{t}“ hörst du immer wieder?', drei: 'Welche drei Dinge würdest du jemandem raten, der mit „{t}“ anfängt?', build: 'Woran arbeitest du gerade, das zu „{t}“ passt?',
  tutorial: 'Was kannst du bei „{t}“ in drei Schritten zeigen?', test: 'Was könntest du zu „{t}“ testen und mit Punkten bewerten?', szene: 'Welche Situation bei „{t}“ kennt wirklich jeder?', pov: 'Welcher Ort oder Moment gehört für dich zu „{t}“?',
  serie: 'Was könntest du bei „{t}“ eine Woche lang ausprobieren?', karussell: 'Welche Liste zu „{t}“ würde jemand speichern?', lang: 'Welches Thema aus „{t}“ braucht mehr als eine Minute?', antwort: 'Welche Frage zu „{t}“ wird dir ständig gestellt?'
};
const gapPosts = () => posts().map(p => ({ id: p.id, pillar: p.pillar, format: p.format, date: p.date, live: p.status === 'live', views: sumM(p, 'views'), again: p.again }));

function gapView() {
  const T = (P().pillars || []).map(x => x.n), F = formats(), D = gapPosts(), { rows, tip } = Gaps.grid(D, T, F.map(f => f.id)), old = Gaps.again(D, iso(new Date));
  if (!T.length) return `<div class="empty"><p>Leg zuerst Themen für dein Projekt fest. Dann siehst du hier, welche Kombinationen noch fehlen.</p></div><div><button class="pri" data-a="editproj">Themen anlegen</button></div>`;
  const cell = (r, c) => `<td><button data-a="gap" data-id="${esc(r.f + '|' + c.t)}" class="${!c.n ? 'none' : c.x >= 1.2 ? 'good' : c.x !== null && c.x < .8 ? 'weak' : ''}" aria-label="${esc(`${fmtOf(r.f).name}, ${c.t}: ${c.n ? c.n + (c.n === 1 ? ' Post' : ' Posts') : 'noch nie'}${c.x ? `, ${nf(c.x, 1)}-mal so viele Aufrufe wie üblich` : ''}`)}">${c.n ? `<b class="num">${c.n}</b>${c.x ? `<small class="num">${nf(c.x, 1)}×</small>` : ''}` : '+'}</button></td>`;
  return `<p class="lead">Jedes Feld ist ein Format zu einem Thema. Die Zahl zeigt, wie viele Posts und Ideen du dazu hast. Bei + fehlt noch etwas: Tipp darauf.</p>
  ${tip ? `<section class="line"><div><h2>Probier das als Nächstes</h2><p class="sub">„${esc(fmtOf(tip.f).name)}“ bekam bei dir ${nf(tip.x, 1)}-mal so viele Aufrufe wie üblich. Mit „${esc(tip.t)}“ gibt es das noch nicht.</p></div><button class="pri" data-a="gap" data-id="${esc(tip.f + '|' + tip.t)}">Idee finden</button></section>` : ''}
  <div class="scroll"><table class="gaps"><thead><tr><th scope="col">Format</th>${T.map(t => `<th scope="col">${esc(t)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(fmtOf(r.f).name)}${r.x ? ` <span class="sub num">${nf(r.x, 1)}×</span>` : ''}</th>${r.cells.map(c => cell(r, c)).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="small sub">1,5× heißt: anderthalbmal so viele Aufrufe wie dein mittlerer Post. Das steht erst ab zwei Posts mit Zahlen da. Bei so wenigen kann es auch Zufall sein.</p>
  ${old.length ? `<section><h2>Lief gut und ist lange her</h2><p class="sub">Wer dir erst seitdem folgt, kennt es wahrscheinlich nicht. Erzähl es noch einmal, mit neuem Anfang.</p><div class="list">${old.map(o => { const p = S.posts[o.id]; return `<div class="item"><div><button class="t" data-a="open" data-id="${esc(p.id)}">${esc(p.title || 'Ohne Titel')}</button><p class="meta">${fmtD(day(p.date), { month: 'long', year: 'numeric' })}, ${nf(o.x, 1)}-mal so viele Aufrufe wie üblich</p></div><button data-a="again" data-id="${esc(p.id)}">Noch einmal aufgreifen</button></div>` }).join('')}</div></section>` : ''}`;
}

function gapSheet(key) {
  const at = key.indexOf('|'), f = fmtOf(key.slice(0, at)), t = key.slice(at + 1), L = posts().filter(p => p.format === f.id && p.pillar === t).sort((a, b) => sumM(b, 'views') - sumM(a, 'views') || byDate(b, a));
  sheet(`${f.name}: ${t}`, `<p class="lead">${esc(f.use || '')}</p>
  <form data-s="gap" data-f="${esc(f.id)}" data-t="${esc(t)}" class="panel"><label class="f">${esc((GAPQ[f.id] || 'Was fällt dir zu „{t}“ ein?').replace('{t}', t))}<textarea id="gapt" name="t" rows="2" required placeholder="Ein Satz reicht"></textarea></label><div class="row"><button class="pri">Idee anlegen</button><button type="button" class="ai" data-a="gapai" data-id="${esc(key)}">Claude fragen</button></div></form>
  ${L.length ? `<section><h2>Gibt es schon</h2><div class="list">${L.slice(0, 12).map(p => `<div class="item"><button class="t" data-a="open" data-id="${esc(p.id)}">${esc(p.title || 'Ohne Titel')}</button><span class="sub small">${sumM(p, 'views') ? `${short(sumM(p, 'views'))} Aufrufe` : esc(stN(p.status))}</span></div>`).join('')}</div></section>` : ''}`);
  $('#gapt').focus();
}

Object.assign(MORE.click, {
  gap: gapSheet,
  gapai: async (key, btn) => { const at = key.indexOf('|'), f = fmtOf(key.slice(0, at)), t = key.slice(at + 1), r = await ask(btn, 'Claude überlegt', sig => sample.json(`${RULE}\n\n${ctx()}\n\nSchlag 4 deutlich verschiedene Ideen für genau diese Kombination vor. Thema: ${t}. Format: ${f.name} (id ${f.id}): ${f.use || ''}\nJede Idee muss konkret sein: eine Situation, ein Ort oder ein Gegenstand.\nNicht wiederholen: ${posts().map(p => p.title).slice(-40).join('; ')}\nAntworte nur mit einem JSON-Array: [${IDEA}}]`, { signal: sig, cache: false })); if (Array.isArray(r)) { DG.close(); showGen(r.map(x => ({ ...x, format: f.id, thema: t }))) } },
  // Neuer Post aus einem alten: Skript bleibt als Vorlage, Termin, Zahlen und Schnitt nicht
  again: id => { const p = plain(S.posts[id]); for (const k of ['edit', 'ext', 'posted', 'entwurf', 'hoch', 'coverT', 'blitz', 'saved', 'serie', 'replied', 'deal', 'v']) delete p[k]; Object.assign(p, { id: uid(), again: id, status: 'idee', date: null, metrics: {}, created: Date.now(), shots: (p.shots || []).map(s => ({ ...s, d: false })) }); save('posts', p); openPost(p.id, 'skript'); toast('Neue Idee angelegt. Schreib zuerst einen anderen ersten Satz.') }
});
MORE.submit.gap = f => { const t = f.t.value.trim(), fm = fmtOf(f.dataset.f); if (!t) return; const p = newPost({ title: t.split('\n')[0].slice(0, 120), hook: '', pillar: f.dataset.t, format: fm.id, beats: mkBeats(fm) }); save('posts', p); DG.close(); render(); toast('Idee angelegt', 'Öffnen', () => openPost(p.id, 'skript')) };
