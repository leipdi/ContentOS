// Aus Kommentaren werden Ideen: kopierte Kommentare aufräumen, Fragen und Wünsche herausfinden, gleiche zusammenfassen.
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Asks = (() => {
  // Beim Kopieren von einer Kommentarseite kommt alles Mögliche mit: Zeiten, Likes, Knöpfe
  const NOISE = [
    /^(vor )?\d+ ?(sek|min|std|h|t|d|w|wo|tag|woche|monat|mon|jahr|j|m|y|sec|hour|day|week|month|year)[a-zäöü]*\.?( ago)?( \((bearbeitet|edited)\))?$/i,
    /^(vor (einem|einer)|a|an|one) [a-zäöü]+( ago)?$/i, /^(gestern|heute|gerade eben|yesterday|just now)$/i, /^\d{1,2}[.-]\d{1,2}([.-]\d{2,4})?\.?$/,
    /^[\d.,]+ ?(k|tsd\.?|mio\.?)?$/i, /gefällt mir/i, /^[\d.,]* ?(mag ich|likes?|gefällt .*)$/i,
    /^((alle|weitere) )?(\d+ )?(weitere )?(antwort(en)?|repl(y|ies))( (ansehen|anzeigen|ausblenden))?( \(\d+\))?$/i, /^(view|hide|show) .*repl(y|ies).*$/i,
    /^(übersetzung anzeigen|see translation|übersetzen|translate( to .*)?|mehr( anzeigen)?|more|weiterlesen|read more|verifiziert|verified|ersteller(in)?|creator|autor(in)?|author|angepinnt.*|pinned.*|von .* angepinnt|teilen|share|melden|report|profilbild.*|.*profile picture)$/i
  ];
  const noise = l => NOISE.some(r => r.test(l)), name = l => /^@[\w.-]{2,40}$/.test(l) || /^[a-z0-9._]{3,30}$/.test(l) && /[a-z]/.test(l);
  const WISH = /\b(mach(t|st)?|zeig(t|st)?|bring(t|st)?|erklär(t|st)?|wünsch\w*|bitte|gern(e)?|please|make|show)\b.*\b(mal|video|teil|tutorial|anleitung|folge|reel|part)\b|\bteil (2|zwei)\b|\bpart 2\b/i;
  const ASK = /^(und |aber |hey |hi |hallo )?(wie|was|wer|wo|wann|warum|wieso|weshalb|welche\w*|womit|wofür|woher|wohin|kann(st)?|könnt\w*|gibt es|gibts|hast du|habt ihr|machst du|muss|darf|how|what|where|why|when|which|can|could|does|do you|is there)\b/i;
  const words = t => t.split(/\s+/).filter(w => /\p{L}/u.test(w));
  const kind = t => { const n = words(t).length; if (n < 2) return ''; if (/\?/.test(t) && n >= 3) return 'frage'; if (WISH.test(t)) return 'wunsch'; return ASK.test(t) && n >= 4 && !/!\s*$/.test(t) ? 'frage' : '' };

  // Wörter, die nichts über das Thema sagen. Ohne sie lässt sich erkennen, ob zwei Leute dasselbe fragen
  const SMALL = new Set('und oder aber der die das den dem des ein eine einen einem einer du ich ihr wir man es ist sind war hat hast habt haben wie was wer wo wann warum wieso welche welches welcher welchen kann kannst könnte könntest mal auch noch nur so für mit von bei auf aus zum zur im in an am bitte gerne gern video dein deine deinen dir dich mir mich sich nicht machst macht machen nimmst denn eigentlich hier da dann wenn als the and for you your how what which can does'.split(' '));
  const core = t => new Set((t.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter(w => !SMALL.has(w)).map(w => w.slice(0, 7)));
  const same = (a, b) => { const x = core(a), y = core(b), n = Math.min(x.size, y.size); if (!n) return a.toLowerCase() === b.toLowerCase(); let k = 0; for (const w of x) if (y.has(w)) k++; return k / n >= (n === 1 ? 1 : .6) };

  // Ergebnis: [{ t: Text, by: Name oder "", kind: "frage" | "wunsch" | "", n: wie oft gefragt }], das Häufigste zuerst
  function parse(text) {
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean), out = []; let by = '';
    lines.forEach((l, i) => {
      if (noise(l)) return;
      const next = lines.slice(i + 1).find(x => !noise(x));
      if (name(l) && (l[0] === '@' || next && !name(next))) { by = l; return }
      // „@name Text“ in einer Zeile
      const one = l.match(/^(@[\w.-]{2,40})[:\s]\s*(.+)$/), t = (one ? one[2] : l).slice(0, 500), k = kind(t), hit = k && out.find(o => o.kind && same(o.t, t));
      if (hit) hit.n++; else if (!out.some(o => o.t === t)) out.push({ t, by: one ? one[1] : by, kind: k, n: 1 });
      by = '';
    });
    return out.sort((a, b) => !!b.kind - !!a.kind || b.n - a.n);
  }
  return { parse, kind };
})();

/* ---------- Oberfläche ---------- */
let AK = null;
const askCard = p => p.ask?.t ? `<section class="askc"><p class="small sub">Antwort auf ${p.ask.by ? esc(p.ask.by) : 'einen Kommentar'}${S.posts[p.ask.from] ? ` unter <button class="t" data-a="open" data-id="${esc(p.ask.from)}" data-tab="ergebnis">${esc(S.posts[p.ask.from].title || 'Ohne Titel')}</button>` : ''}</p><p>„${esc(p.ask.t)}“</p></section>` : '';

function askSheet(from) {
  AK = { from: S.posts[from] ? from : '', list: [], off: new Set() };
  const p = S.posts[AK.from];
  sheet('Aus Kommentaren werden Ideen', `<p class="lead">Markier die Kommentare unter ${p ? `„${esc(p.title || 'Ohne Titel')}“` : 'einem Post'}, kopier sie und füg sie hier ein. ContentOS sucht die Fragen und Wünsche heraus.</p>
  <label class="f">Kommentare<textarea id="akt" rows="7" placeholder="Einfach alles einfügen. Namen, Zeiten und Likes werden aussortiert."></textarea></label><div id="akl" class="stack gap"></div>`);
  $('#akt').focus();
}
function askList() {
  const L = AK.list, hit = L.filter(x => x.kind), rest = L.filter(x => !x.kind), on = L.filter((x, i) => !AK.off.has(i)).length;
  const row = x => { const i = L.indexOf(x); return `<label class="item ck2"><span class="row nowrap"><input type="checkbox" data-ak="${i}"${AK.off.has(i) ? '' : ' checked'}><span><b>${esc(x.t)}</b><br><span class="sub small">${[x.n > 1 ? `${x.n}-mal gefragt` : '', x.by].filter(Boolean).map(esc).join(', ') || (x.kind === 'wunsch' ? 'Wunsch' : x.kind ? 'Frage' : 'Kommentar')}</span></span></span></label>` };
  $('#akl').innerHTML = !L.length ? '' : `<section><h2>${hit.length ? `${hit.length} ${hit.length === 1 ? 'Frage oder Wunsch' : 'Fragen und Wünsche'}` : 'Keine Fragen gefunden'}</h2>${hit.length ? `<div class="list">${hit.map(row).join('')}</div>` : '<p class="sub">Vielleicht steckt trotzdem eine Idee darin. Such dir unten etwas aus.</p>'}</section>
  ${rest.length ? `<details class="fold"${hit.length ? '' : ' open'}><summary>${rest.length} ${rest.length === 1 ? 'anderer Kommentar' : 'andere Kommentare'}</summary><div class="list">${rest.map(row).join('')}</div></details>` : ''}
  <button class="pri big" data-a="askmake"${on ? '' : ' disabled'}>${on ? `${on} ${on === 1 ? 'Idee' : 'Ideen'} anlegen` : 'Wähl etwas aus'}</button>`;
}
function askMake() {
  const f = fmtOf('antwort'), made = AK.list.filter((x, i) => !AK.off.has(i)).map((x, i) => {
    const hook = x.t.split(/\s+/).length <= 14 ? x.t : '', beats = mkBeats(f); beats[0].x = hook;
    const p = newPost({ title: x.t.length > 80 ? x.t.slice(0, 77).replace(/\s+\S*$/, '') + ' …' : x.t, hook, pillar: S.posts[AK.from]?.pillar || '', format: f.id, beats, ask: { t: x.t, by: x.by, from: AK.from, n: x.n }, created: Date.now() - i });
    save('posts', p); return p.id;
  });
  DG.close(); S.ideaTab = 'sammlung'; S.q = ''; S.fp = ''; go('ideen', true);
  toast(`${made.length} ${made.length === 1 ? 'Idee' : 'Ideen'} angelegt`, 'Rückgängig', () => { made.forEach(id => del('posts', id)); render() });
}

// Startseite: frisch gepostet, jetzt antworten. Verschwindet nach zwei Tagen von selbst
function replyHint() {
  const from = iso(add(new Date, -1)), p = live().filter(p => p.date >= from && !p.replied).sort((a, b) => byDate(b, a))[0]; if (!p) return '';
  return `<section class="line"><div><h2>Antworte auf Kommentare</h2><p class="sub">„${esc(p.title || 'Ohne Titel')}“ ist ${p.date === iso(new Date) ? 'heute' : 'gestern'} online gegangen. Posts, bei denen jemand antwortet, bekommen laut <a href="https://buffer.com/resources/replying-to-comments-boosts-engagement/" target="_blank" rel="noopener">Buffer</a> mehr Reaktionen.</p></div><div class="row nowrap"><button data-a="asks" data-id="${esc(p.id)}">Fragen einsammeln</button><button data-a="replied" data-id="${esc(p.id)}">Erledigt</button></div></section>`;
}

Object.assign(MORE.click, {
  asks: id => askSheet(id), askmake: askMake,
  replied: id => { const p = S.posts[id]; p.replied = true; save('posts', p); render(); toast('Gut gemacht', 'Rückgängig', () => { delete p.replied; save('posts', p); render() }) }
});
document.addEventListener('input', e => { if (e.target.id === 'akt') { AK.list = Asks.parse(e.target.value); AK.off = new Set(AK.list.flatMap((x, i) => x.kind ? [] : [i])); askList() } });
document.addEventListener('change', e => { const i = e.target.dataset.ak; if (i === undefined) return; e.target.checked ? AK.off.delete(+i) : AK.off.add(+i); const open = $('#akl details')?.open; askList(); if (open) $('#akl details').open = true; $(`[data-ak="${i}"]`)?.focus() });
