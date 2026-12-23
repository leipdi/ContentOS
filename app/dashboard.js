// Zahlen: Dashboard über alle Kanäle und für jeden Kanal einzeln.
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Dash = (() => {
  const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0 };
  const two = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const back = (date, n) => { const [y, m, d] = date.split('-').map(Number); return iso(new Date(y, m - 1, d - n)) };
  // Eine Zahl eines Posts: auf einem Kanal oder über alle zusammen
  const num = (p, k, ch) => ch ? Number(p.metrics?.[ch]?.[k] || 0) : Object.values(p.metrics || {}).reduce((a, m) => a + Number(m?.[k] || 0), 0);
  const on = (p, ch) => !ch || !!p.metrics?.[ch] || !!p.channels?.includes(ch);
  // Kennzahlen einer Gruppe von Posts. Anteile nur aus Posts mit Aufrufen, sonst verfälschen fehlende Zahlen das Ergebnis
  function sum(posts, ch) {
    const L = posts.filter(p => on(p, ch)), M = L.filter(p => num(p, 'views', ch) > 0), all = k => M.reduce((a, p) => a + num(p, k, ch), 0), views = all('views');
    const react = ['likes', 'comments', 'shares', 'saves'].reduce((a, k) => a + all(k), 0);
    return { posts: L.length, known: M.length, views, mid: mid(M.map(p => num(p, 'views', ch))), react: views && react ? react / views * 100 : null, shares: views && all('shares') ? all('shares') / views * 100 : null };
  }
  // Sehdauer: Durchschnitte nach Aufrufen gewichtet, sonst zählt ein Video mit zehn Aufrufen so viel wie eins mit zehntausend
  function watch(posts, ch) {
    const mean = k => { let a = 0, n = 0; for (const p of posts) for (const [c, m] of Object.entries(p.metrics || {})) if ((!ch || c === ch) && Number(m?.[k]) > 0 && Number(m.views) > 0) { a += m[k] * m.views; n += Number(m.views) } return n ? a / n : null };
    return { sec: mean('watch'), kept: mean('kept'), min: posts.reduce((a, p) => a + num(p, 'minutes', ch), 0) || null };
  }
  // Follower heute und der Unterschied zum Stand am Anfang des Zeitraums. Fehlt der, zählt der früheste Eintrag danach
  function followers(stats, ch, from) {
    const L = stats.filter(s => s.channel === ch).sort((a, b) => a.date < b.date ? -1 : 1), last = L.at(-1); if (!last) return null;
    const first = L.filter(s => s.date <= from).at(-1) || L.find(s => s.date > from), diff = first && first !== last ? Number(last.followers || 0) - Number(first.followers || 0) : null;
    return { now: Number(last.followers || 0), date: last.date, diff, since: diff === null ? '' : first.date };
  }
  // Zeitraum: Posts darin, Posts im gleich langen Zeitraum davor. days 0 heißt alles
  function range(posts, today, days) {
    if (!days) return { from: '', now: posts, before: [] };
    const from = back(today, days - 1), old = back(from, days); return { from, now: posts.filter(p => p.date >= from && p.date <= today), before: posts.filter(p => p.date >= old && p.date < from) };
  }
  // Aufrufe nach Woche oder Monat, in dem die Posts erschienen sind. Leere Abschnitte bleiben stehen, damit Pausen sichtbar sind
  function steps(posts, ch, today, days) {
    const week = days > 0, key = date => { if (!week) return date.slice(0, 7); const [y, m, d] = date.split('-').map(Number); return back(date, (new Date(y, m - 1, d).getDay() + 6) % 7) };
    const out = [], n = week ? Math.ceil(days / 7) + 1 : 12, [y, m] = today.split('-').map(Number);
    for (let i = n - 1; i >= 0; i--) out.push({ key: week ? key(back(today, i * 7)) : iso(new Date(y, m - 1 - i, 1)).slice(0, 7), views: 0, posts: 0 });
    for (const p of posts) { if (!on(p, ch) || !p.date) continue; const s = out.find(x => x.key === key(p.date)); if (s) { s.posts++; s.views += num(p, 'views', ch) } }
    return out;
  }
  return { num, on, sum, watch, followers, range, steps, mid };
})();

/* ---------- Oberfläche ---------- */
S.dash = { ch: '', days: 30, ...ls.get('dash', {}) };
const DAYS = [[30, '30 Tage'], [90, '90 Tage'], [0, 'Alles']];
const plus = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n))}`, pct = n => n === null ? '–' : nf(n, 1) + ' %', hours = m => m >= 60 ? `${nf(m / 60, m < 600 ? 1 : 0)} Std.` : `${nf(m)} Min.`, dm = d => fmtD(day(d), { day: 'numeric', month: 'short' });

// Kanäle des Projekts, dazu solche, für die es schon Zahlen gibt
function dashChannels() { const seen = new Set(P().channels || []); for (const s of stats()) seen.add(s.channel); for (const p of live()) for (const c of Object.keys(p.metrics || {})) seen.add(c); return [...seen].filter(c => CH[c]) }

V.zahlen = () => {
  const cs = dashChannels(); if (S.dash.ch && !cs.includes(S.dash.ch)) S.dash.ch = '';
  const { ch, days } = S.dash, today = iso(new Date), st = stats().filter(s => !ch || s.channel === ch), L = live().filter(p => Dash.on(p, ch)), R = Dash.range(L, today, days), v = p => Dash.num(p, 'views', ch);
  const M = R.now.filter(p => v(p) > 0), all = L.filter(p => v(p) > 0), any = st.length || all.length, best = [...M].sort((a, b) => v(b) - v(a)), mAll = Dash.mid(all.map(v));
  const held = ch ? M.filter(p => Dash.num(p, 'kept', ch) > 0).sort((a, b) => Dash.num(b, 'kept', ch) - Dash.num(a, 'kept', ch)) : [];
  const lr = (P().learn || []).map((l, i) => [l, i]).reverse(), from = [['tiktok', window.TIKTOK], ['youtube', window.YOUTUBE]].filter(([c, x]) => x && (!ch || c === ch)).map(x => x[1]);
  const top = M.length >= 3 && mAll ? v(best[0]) / mAll : 0, head = top >= 1.2 ? `„${best[0].title}“ lief ${nf(top, 1)}\u2011mal so gut wie dein mittlerer Post` : 'Zahlen';
  const group = f => { const g = {}; for (const p of M) { const n = f(p); if (n) (g[n] ??= []).push(v(p)) } return Object.entries(g).map(([n, x]) => [`${n} (${x.length})`, Math.round(Dash.mid(x))]).sort((a, b) => b[1] - a[1]) };
  const bars = (rows, f, show = short, what = 'Aufrufe') => { const mx = Math.max(1, ...rows.map(x => x[1])); return `<div class="bars">${rows.map(([n, x, id]) => `<div class="bar" title="${esc(n)}: ${nf(x, 1)} ${what}"><span class="lb">${id ? `<button class="t" data-a="open" data-id="${esc(id)}" data-tab="ergebnis">${esc(n)}</button>` : esc(n)}</span><span class="tr"><i style="width:${(x / mx * 100).toFixed(1)}%"></i><span class="num">${show(x)}${f && mAll ? ` <span class="sub">${nf(x / mAll, 1)}×</span>` : ''}</span></span></div>`).join('')}</div>` };
  const seg = (a, list, cur, label) => `<div class="seg tabs" role="group" aria-label="${label}">${list.map(([k, n]) => `<button data-a="${a}" data-id="${esc(k)}" aria-pressed="${k === cur}">${a === 'dashch' && k ? logo(k) : ''}${esc(n)}</button>`).join('')}</div>`;
  return `<div class="wrap"><div class="head"><h1>${esc(head)}</h1><div class="row">${from.map(x => x.fetchButton()).join('')}<button data-a="import">Datei einlesen</button><button class="vid" data-a="sync">Von vidIQ holen</button>${all.length >= 3 ? '<button class="ai" data-a="analyse">Auswerten lassen</button>' : ''}${any ? '<button data-a="kit">Mediakit</button>' : ''}</div></div><p id="syncmsg" class="sub" role="status"></p>
  <div class="dashf">${cs.length > 1 ? seg('dashch', [['', 'Alle Kanäle'], ...cs.map(c => [c, CH[c].n])], ch, 'Kanal') : ''}${seg('dashdays', DAYS, days, 'Zeitraum')}</div>
  ${ch ? from.map(x => x.note()).join('') : ''}
  ${any ? dashKpis(cs, R, st) : `<div class="empty"><p>${ch ? `Noch keine Zahlen von ${esc(CH[ch].n)}.` : 'Noch keine Zahlen.'} Zieh unten einen Screenshot deiner Insights in das Feld, oder lies die Datei ein, die dir die Plattform zum Herunterladen gibt.</p><div class="row"><button class="pri" data-a="import">Datei einlesen</button></div></div>`}
  ${S.answer ? `<section class="panel"><div class="head"><h2>Auswertung</h2><button data-a="ansclear">Schließen</button></div><p class="answer">${esc(S.answer)}</p></section>` : ''}
  ${!ch && any && cs.length > 1 ? dashTable(cs, R, st) : ''}
  <div class="two${any ? '' : ' solo'}"><section class="stack gap">${all.length ? dashSteps(L, ch, today, days) : ''}
  ${st.length ? `<div><h2>Follower</h2>${ch ? '' : `<div class="legend">${cs.filter(c => st.some(s => s.channel === c)).map(c => `<span><i style="background:${CH[c].c}"></i>${esc(CH[c].n)}</span>`).join('')}</div>`}<div class="chart" id="fc"></div></div>` : ''}
  ${best.length ? `<div><h2>Meistgesehene Posts</h2>${bars(best.slice(0, 8).map(p => [p.title, v(p), p.id]), true)}<p class="small sub">Das × vergleicht mit deinem mittleren Post${ch ? ` auf ${esc(CH[ch].n)}` : ''}.</p></div>` : ''}
  ${held.length >= 3 ? `<div><h2>Am längsten angesehen</h2>${bars(held.slice(0, 5).map(p => [p.title, Dash.num(p, 'kept', ch), p.id]), false, x => nf(x) + ' %', 'Prozent gesehen')}<p class="small sub">So viel vom Video sehen Leute im Schnitt. Über 100 % heißt, dass viele es mehrmals ansehen.</p></div>` : ''}
  ${M.length >= 4 ? `<div class="g2 wide"><div><h3>Nach Thema</h3>${bars(group(p => p.pillar))}</div>${M.some(p => fmtOf(p.format)) ? `<div><h3>Nach Format</h3>${bars(group(p => fmtOf(p.format)?.name))}</div>` : ''}<div><h3>Nach Wochentag</h3>${bars(group(p => fmtD(day(p.date), { weekday: 'long' })))}</div></div><p class="small sub">Mittlere Aufrufe. In Klammern steht die Anzahl der Posts. Unter drei Posts ist es Zufall.</p>` : ''}${ch ? '' : patternView()}
  ${st.length ? `<details><summary>Alle Follower-Einträge</summary><div class="scroll"><table><thead><tr><th>Datum</th><th>Kanal</th><th class="n">Follower</th><th></th></tr></thead><tbody>${[...st].reverse().map(s => `<tr><td>${fmtD(day(s.date), { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${CH[s.channel] ? `<span class="chn">${chN(s.channel)}</span>` : ''}</td><td class="n">${nf(s.followers)}</td><td><button data-a="delstat" data-id="${esc(s.id)}">Löschen</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>
  <section class="stack gap">${numForm()}<div><h2>Erkenntnisse</h2><p class="small sub">Claude berücksichtigt sie bei allen Vorschlägen.</p><div class="list">${lr.map(([l, i]) => `<div class="item"><p>${esc(l.t)}</p><button class="icon quiet" data-a="dellearn" data-id="${i}" aria-label="Erkenntnis entfernen" title="Entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button></div>`).join('') || '<p class="empty">Noch keine. Du sammelst sie im Ergebnis eines Posts oder im Wochenrückblick.</p>'}</div></div></section></div></div>`;
};

function dashKpis(cs, R, st) {
  const { ch, days } = S.dash, F = (ch ? [ch] : cs).map(c => Dash.followers(st, c, R.from)).filter(Boolean), D = F.filter(f => f.diff !== null), a = Dash.sum(R.now, ch), b = Dash.sum(R.before, ch);
  const was = (now, old, f) => days ? old ? `davor ${f(old)}` : now ? 'davor keine Zahlen' : 'im Zeitraum' : 'insgesamt';
  const box = (n, label, sub) => `<div><b class="num">${n}</b>${label}<span class="sub small">${sub}</span></div>`;
  return `<div class="kpis">${box(F.length ? short(F.reduce((x, f) => x + f.now, 0)) : '–', ch ? 'Follower' : 'Follower gesamt', D.length ? `${plus(D.reduce((x, f) => x + f.diff, 0))} seit ${dm(D.map(f => f.since).sort()[0])}` : F.length ? 'erster Eintrag' : 'noch kein Eintrag')}
  ${box(a.known ? short(a.views) : '–', 'Aufrufe', was(a.views, b.views, short))}${box(a.known ? short(a.mid) : '–', 'Aufrufe pro Post, mittlerer Wert', `${nf(a.posts)} ${a.posts === 1 ? 'Post' : 'Posts'}${days ? `, davor ${nf(b.posts)}` : ''}`)}
  ${box(pct(a.react), 'Reaktionen pro Aufruf', b.react === null ? 'Likes, Kommentare, Geteilt, Gespeichert' : `davor ${pct(b.react)}`)}</div>${dashWatch(R, was, box)}`;
}
// Sehdauer steht nur bei einem einzelnen Kanal: Über Kanäle hinweg misst jede Plattform anders
function dashWatch(R, was, box) {
  const { ch } = S.dash; if (!ch) return ''; const a = Dash.watch(R.now, ch), b = Dash.watch(R.before, ch), old = (k, f) => was(a[k], b[k], f);
  const L = [a.sec && box(secs(a.sec), 'pro Aufruf angesehen', old('sec', secs)), a.kept && box(pct(a.kept), 'vom Video angesehen', old('kept', pct)), a.min && box(hours(a.min), 'Wiedergabe zusammen', old('min', hours))].filter(Boolean);
  return L.length ? `<div><div class="kpis watch" style="--n:${L.length}">${L.join('')}</div><p class="small sub">Durchschnitte über alle Videos im Zeitraum, von ContentOS nach Aufrufen gewichtet.</p></div>` : '';
}
function dashTable(cs, R, st) {
  const rows = cs.map(c => ({ c, f: Dash.followers(st, c, R.from), s: Dash.sum(R.now, c) }));
  return `<section><h2>Kanäle im Vergleich</h2><div class="scroll"><table class="dasht"><thead><tr><th>Kanal</th><th class="n">Follower</th><th class="n">Veränderung</th><th class="n">Posts</th><th class="n">Aufrufe</th><th class="n">pro Post</th><th class="n">Reaktionen</th><th class="n">Geteilt</th></tr></thead><tbody>${rows.map(({ c, f, s }) => `<tr><td><button class="t" data-a="dashch" data-id="${esc(c)}">${chN(c)}</button></td><td class="n">${f ? nf(f.now) : '–'}</td><td class="n">${f?.diff != null ? plus(f.diff) : '–'}</td><td class="n">${nf(s.posts)}</td><td class="n">${s.known ? short(s.views) : '–'}</td><td class="n">${s.known ? short(s.mid) : '–'}</td><td class="n">${pct(s.react)}</td><td class="n">${pct(s.shares)}</td></tr>`).join('')}</tbody></table></div><p class="small sub">Reaktionen und Geteilt stehen im Verhältnis zu den Aufrufen. Ein Strich heißt: dazu gibt es noch keine Zahlen.</p></section>`;
}
function dashSteps(L, ch, today, days) {
  const D = Dash.steps(L, ch, today, days), mx = Math.max(1, ...D.map(x => x.views)), name = k => days ? dm(k) : fmtD(day(k + '-01'), { month: 'short' });
  const full = x => `${days ? 'Woche ab ' + dm(x.key) : fmtD(day(x.key + '-01'), { month: 'long', year: 'numeric' })}: ${nf(x.views)} Aufrufe, ${x.posts} ${x.posts === 1 ? 'Post' : 'Posts'}`;
  return `<div><h2>Aufrufe pro ${days ? 'Woche' : 'Monat'}</h2><div class="cols${D.length > 8 ? ' many' : ''}" role="list" style="--n:${D.length}">${D.map(x => `<div role="listitem" tabindex="0" aria-label="${full(x)}" title="${full(x)}"><span class="num">${x.views ? short(x.views) : ''}</span><i style="height:${(x.views / mx * 150).toFixed(1)}px${ch ? `;background:${CH[ch].c}` : ''}"></i><small>${name(x.key)}</small></div>`).join('')}</div><p class="small sub">Aufrufe zählen ${days ? 'zu der Woche, in der' : 'zu dem Monat, in dem'} der Post erschienen ist.</p></div>`;
}
after.zahlen = () => { const el = $('#fc'); if (el) lineChart(el, stats().filter(s => !S.dash.ch || s.channel === S.dash.ch)); window.TIKTOK?.auto(); window.YOUTUBE?.auto() };
const dashSet = o => { Object.assign(S.dash, o); S.num = null; ls.set('dash', S.dash); render() };
Object.assign(MORE.click, { dashch: id => dashSet({ ch: id || '' }), dashdays: id => dashSet({ days: +id }) });
