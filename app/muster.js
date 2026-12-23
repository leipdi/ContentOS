// Muster: vergleicht deine geposteten Posts miteinander und sagt, was bei dir einen Unterschied macht.
// Mit wenigen Posts sieht vieles nach einem Muster aus, das keins ist. Deshalb prüft jede Zeile, wie oft der Zufall allein so etwas hinbekäme.
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Patterns = (() => {
  const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0 };
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean);
  // Jede Eigenschaft teilt die Posts in zwei Gruppen. null: für diesen Post nicht bekannt.
  // [Kennung, Name, Gegenstück, Prüfung(Post), Satz für die Erkenntnisse]
  const TRAITS = [
    ['frage', 'Erster Satz ist eine Frage', 'ohne Frage', p => p.hook ? /\?/.test(p.hook) : null, 'eine Frage als erster Satz'],
    ['zahl', 'Zahl im ersten Satz', 'ohne Zahl', p => p.hook ? /\d/.test(p.hook) : null, 'eine Zahl im ersten Satz'],
    ['nein', 'Erster Satz warnt oder widerspricht', 'ohne Warnung', p => p.hook ? /\b(nie|niemals|nicht|kein\p{L}*|falsch|fehler|stopp|hör\p{L}* auf|vergiss)(?!\p{L})/iu.test(p.hook) : null, 'eine Warnung oder ein Widerspruch im ersten Satz'],
    ['knapp', 'Erster Satz bis 7 Wörter', 'mit längerem', p => p.hook ? words(p.hook).length <= 7 : null, 'ein kurzer erster Satz bis 7 Wörter'],
    ['kurz', 'Video unter 30 Sekunden', 'mit längerem', p => p.sec ? p.sec < 30 : null, 'ein Video unter 30 Sekunden'],
    ['abend', 'Ab 17 Uhr gepostet', 'früher am Tag', p => /^\d\d:/.test(p.time || '') ? +p.time.slice(0, 2) >= 17 : null, 'Posten ab 17 Uhr'],
    ['ende', 'Am Wochenende gepostet', 'unter der Woche', p => p.wd == null ? null : p.wd === 0 || p.wd === 6, 'Posten am Wochenende'],
    ['kar', 'Karussell', 'als Video', p => p.kar ?? null, 'ein Karussell'],
    ['serie', 'Teil einer Serie', 'als Einzelstück', p => p.serie ?? null, 'ein Post aus einer Serie']
  ];
  // Wie oft entsteht ein mindestens so großer Unterschied, wenn man die Posts beliebig auf beide Gruppen verteilt?
  // Gerechnet wird mit Rängen, damit ein einzelner Ausreißer nicht alles entscheidet. Fester Startwert: gleiches Ergebnis bei gleichen Zahlen
  function chance(a, b, rounds = 2000) {
    const all = [...a, ...b], sorted = [...all].sort((x, y) => x - y), rank = all.map(v => (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2), n = a.length, mean = rank.reduce((x, y) => x + y, 0) / all.length * n;
    const real = Math.abs(rank.slice(0, n).reduce((x, y) => x + y, 0) - mean) - 1e-9;
    let seed = 7, hit = 0; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, R = [...rank];
    for (let r = 0; r < rounds; r++) { let sum = 0; for (let i = 0; i < n; i++) { const j = i + Math.floor(rnd() * (R.length - i)); [R[i], R[j]] = [R[j], R[i]]; sum += R[i] } if (Math.abs(sum - mean) >= real) hit++ }
    return (hit + 1) / (rounds + 1);
  }
  const MIN = 3, SURE = 5;
  // posts: [{views, hook, sec, time, wd, kar, serie}]. Deutlich ist strenger als üblich, weil hier viele Vergleiche auf einmal laufen
  function find(posts) {
    const L = posts.filter(p => p.views > 0), out = [];
    for (const [id, name, other, test, say] of TRAITS) {
      const yes = [], no = []; for (const p of L) { const v = test(p); if (v === true) yes.push(p.views); else if (v === false) no.push(p.views) }
      if (!yes.length || yes.length + no.length < 6) continue;
      const small = Math.min(yes.length, no.length), miss = yes.length < no.length ? 'yes' : 'no'; if (!no.length) continue;
      const f = mid(yes) / (mid(no) || 1), p = small >= MIN ? chance(yes, no) : 1;
      out.push({ id, name, other, say, yes: yes.length, no: no.length, f, p, level: small < MIN ? 'wenig' : small >= SURE && p < .02 && (f >= 1.2 || f <= .83) ? 'klar' : small >= SURE && p > .3 ? 'egal' : 'offen', need: Math.max(0, SURE - small), miss });
    }
    const order = { klar: 0, offen: 1, egal: 2, wenig: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level] || a.p - b.p);
  }
  return { find, chance, TRAITS };
})();

/* ---------- Oberfläche ---------- */
// Ganz frische Posts sammeln noch Aufrufe und würden alles verzerren
const ripe = () => { const end = iso(add(new Date, -3)); return live().filter(p => p.date <= end && sumM(p, 'views')) };
const traitsOf = p => ({ views: sumM(p, 'views'), hook: p.hook || '', sec: p.edit?.segs ? Edit.length(p.edit.segs) / (p.edit.E?.speed || 1) : null, time: p.time, wd: day(p.date).getDay(), kar: fmtOf(p.format) ? isKar(p) : null, serie: !!p.serie });
const factorTxt = f => f >= 1 ? `${nf(f, 1)}-mal so viele Aufrufe` : `${nf((1 - f) * 100)} % weniger Aufrufe`;
const learnTxt = r => `${r.say[0].toUpperCase() + r.say.slice(1)} bringt bei mir ${r.f >= 1 ? 'mehr' : 'weniger'} Aufrufe (${r.yes} gegen ${r.no} Posts verglichen)`;

function patternView() {
  const L = ripe(); if (L.length < 6) return L.length ? `<section class="pat"><h2>Was bei dir den Unterschied macht</h2><p class="sub">Dafür braucht es mindestens sechs Posts mit Zahlen, die älter als drei Tage sind. Du hast ${nf(L.length)}.</p></section>` : '';
  const R = Patterns.find(L.map(traitsOf)), clear = R.filter(r => r.level === 'klar'), rest = R.filter(r => r.level !== 'klar'), known = r => (P().learn || []).some(l => l.pat === r.id);
  const N = { offen: r => `Könnte Zufall sein${r.need ? `. ${r.need === 1 ? 'Ein Post fehlt' : `${r.need} Posts fehlen`} für einen fairen Vergleich` : ''}`, egal: () => 'Macht bei dir bisher keinen erkennbaren Unterschied', wenig: r => `Zu wenige Posts ${r.miss === 'yes' ? 'mit' : 'ohne'}, probier es aus` };
  const row = r => `<div class="item"><div><b>${esc(r.name)}</b><p class="meta">${r.level === 'klar' || r.level === 'offen' ? `${factorTxt(r.f)}. ` : ''}${r.level === 'klar' ? '' : N[r.level](r) + '. '}${r.yes} ${r.yes === 1 ? 'Post' : 'Posts'} so, ${r.no} ${esc(r.other)}.</p></div>${r.level === 'klar' ? known(r) ? '<span class="small sub">Gemerkt</span>' : `<button data-a="patlearn" data-id="${r.id}">Merken</button>` : ''}</div>`;
  return `<section class="pat"><h2>Was bei dir den Unterschied macht</h2>${clear.length ? `<div class="list">${clear.map(row).join('')}</div>` : `<p class="sub">${L.length < 30 ? 'Noch nichts Eindeutiges. Das ist normal: Unterschiede zeigen sich meist erst nach zwanzig oder dreißig Posts.' : 'Keiner der geprüften Punkte macht bei dir einen klaren Unterschied. Du kannst Länge, Uhrzeit und Anfang also frei wählen.'}</p>`}
  ${rest.length ? `<details><summary>Was noch offen ist (${rest.length})</summary><div class="list">${rest.map(row).join('')}</div></details>` : ''}
  <p class="small sub">Verglichen werden mittlere Aufrufe von ${nf(L.length)} Posts, die älter als drei Tage sind. Oben steht nur, was der Zufall in weniger als 2 von 100 Fällen so ergibt. Es kann trotzdem einen anderen Grund haben, zum Beispiel das Thema.</p></section>`;
}
MORE.click.patlearn = id => { const r = Patterns.find(ripe().map(traitsOf)).find(x => x.id === id), p = P(); if (!r) return; const l = { d: iso(new Date), t: learnTxt(r), pat: id }; (p.learn ??= []).push(l); save('projects', p); render(); toast('Gemerkt. Claude berücksichtigt das ab jetzt.', 'Rückgängig', () => { p.learn.splice(p.learn.indexOf(l), 1); save('projects', p); render() }) };
