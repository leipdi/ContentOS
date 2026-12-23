// Kooperationen: Absprachen, Fristen und Geld pro Projekt, dazu die Werbekennzeichnung in Text und Video.
// Die Regeln folgen dem Leitfaden der Medienanstalten, Stand Mai 2025: https://www.lfk.de/socialmedia
// Der obere Teil sind reine Regeln ohne Browser-Funktionen, damit test/test.js sie prüfen kann.
const Deals = (() => {
  const STATE = [['offen', 'Im Gespräch'], ['zugesagt', 'Zugesagt'], ['geliefert', 'Gepostet, Geld offen'], ['fertig', 'Erledigt']];
  const deal = (p, project) => (project?.deals || []).find(d => d.id === p?.deal);
  // Steht das Produkt im Mittelpunkt, bleibt „Werbung“ das ganze Video über stehen. Am Rand genügt ein Hinweis zu Beginn.
  // Wurde die Kooperation gelöscht, bleibt die strengere Kennzeichnung
  const label = (p, project) => !p?.deal ? null : deal(p, project)?.role === 'neben' ? { text: 'Enthält Produktplatzierung', sec: 5 } : { text: 'Werbung', sec: null };
  // Das erste Wort zählt: weiter hinten verschwindet es unter „mehr“, und „ad“ oder „sponsored by“ gelten als unklar
  const START = /^[^\p{L}\p{N}#@]*(werbung|anzeige)(?![\p{L}\p{N}])/iu;
  const marked = t => START.test(String(t || ''));
  // Alle Texte des Posts, die noch keine Kennzeichnung haben: "" steht für den allgemeinen Text
  const missing = p => !p?.deal ? [] : [...(marked(p.caption) ? [] : ['']), ...Object.entries(p.caps || {}).filter(([, c]) => c?.text && !marked(c.text)).map(([k]) => k)];
  const mark = p => { for (const k of missing(p)) if (k) p.caps = { ...p.caps, [k]: { ...p.caps[k], text: 'Werbung | ' + p.caps[k].text } }; else p.caption = 'Werbung | ' + (p.caption || ''); return p };
  const open = (list, today, days = 7) => (list || []).filter(d => d.state === 'zugesagt' && d.due && (Date.parse(d.due) - Date.parse(today)) / 864e5 <= days).sort((a, b) => a.due.localeCompare(b.due));
  // Oben steht, was als Nächstes zu tun ist: liefern, dann Geld eintreiben, dann Gespräche. Erledigtes ganz unten
  const RANK = ['zugesagt', 'geliefert', 'offen', 'fertig'], order = list => [...(list || [])].sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state) || (a.due || '9').localeCompare(b.due || '9'));
  const money = list => (list || []).reduce((o, d) => { const n = Number(d.fee) || 0; if (d.state === 'geliefert') o.open += n; if (d.state === 'zugesagt') o.soon += n; if (d.state === 'fertig') o.paid += n; return o }, { open: 0, soon: 0, paid: 0 });
  return { STATE, deal, label, marked, missing, mark, open, order, money };
})();

/* ---------- Oberfläche ---------- */
const euro = n => Number(n || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const AD_GUIDE = '<a href="https://www.lfk.de/socialmedia" target="_blank" rel="noopener">Leitfaden der Medienanstalten</a>';

function dealSheet(id) {
  const p = P(), L = Deals.order(p.deals), d = L.find(x => x.id === id), m = Deals.money(L), now = L.filter(x => x.state !== 'fertig'), done = L.filter(x => x.state === 'fertig'), today = iso(new Date);
  const item = x => { const q = posts().filter(y => y.deal === x.id).length; return `<div class="item"><div><button class="t" data-a="deal" data-id="${esc(x.id)}">${esc(x.n)}</button><p class="meta">${[Deals.STATE.find(s => s[0] === x.state)?.[1], x.due && x.state !== 'fertig' ? `${x.state === 'zugesagt' && x.due < today ? 'überfällig seit' : 'bis'} ${fmtD(day(x.due), { day: 'numeric', month: 'long' })}` : '', x.fee ? euro(x.fee) : '', q ? `${q} ${q === 1 ? 'Post' : 'Posts'}` : ''].filter(Boolean).map(esc).join(', ')}</p></div><button data-a="dealpost" data-id="${esc(x.id)}">Post anlegen</button></div>` };
  sheet('Kooperationen', `<p class="lead">Mit wem du was vereinbart hast, bis wann es fertig sein muss und ob das Geld da ist. Posts, die dazugehören, kennzeichnet ContentOS als Werbung.</p>
  ${m.open || m.soon ? `<div class="kpis two2"><div><b class="num">${euro(m.open)}</b>gepostet, noch nicht bezahlt</div><div><b class="num">${euro(m.soon)}</b>zugesagt</div></div>` : ''}
  ${L.length > 2 && !d ? '<div><button data-a="dealnew">Neue Kooperation</button></div>' : ''}
  ${now.length ? `<div class="list">${now.map(item).join('')}</div>` : ''}${done.length ? `<details><summary>Erledigt (${done.length})</summary><div class="list">${done.map(item).join('')}</div></details>` : ''}
  <form data-s="deal" data-id="${esc(d?.id || '')}" class="panel" id="dealf"><h2>${d ? esc(d.n) : 'Neue Kooperation'}</h2>
  <label class="f">Mit wem?<input name="n" id="deal-n" required maxlength="80" value="${esc(d?.n || '')}"></label>
  <label class="f">Was ist vereinbart?<textarea name="what" rows="2" placeholder="z. B. ein Reel und drei Storys, Freigabe vorher">${esc(d?.what || '')}</textarea></label>
  <div class="g2"><label class="f">Stand<select name="state">${Deals.STATE.map(([k, n]) => `<option value="${k}"${(d?.state || 'zugesagt') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label class="f">Fertig bis<input type="date" name="due" value="${esc(d?.due || '')}"></label><label class="f">Honorar in Euro<input name="fee" inputmode="decimal" value="${esc(d?.fee || '')}"></label></div>
  <label class="f">Welche Rolle spielt das Produkt?<select name="role"><option value="haupt">Es ist das Thema oder wird empfohlen</option><option value="neben"${d?.role === 'neben' ? ' selected' : ''}>Es kommt nur am Rand vor</option></select></label>
  <p class="small sub">Auch geschenkte Produkte, Reisen und Einladungen zählen als Gegenleistung. Rabattcodes und Kaufaufforderungen sind immer Werbung. Genaueres steht im ${AD_GUIDE}. ContentOS ersetzt keine Rechtsberatung.</p>
  <div class="row"><button class="pri">${d ? 'Speichern' : 'Anlegen'}</button>${d ? `<button type="button" data-a="deal">Neue Kooperation</button><button type="button" class="danger" data-a="dealdel" data-id="${esc(d.id)}">Entfernen</button>` : ''}</div></form>`);
  DG._r = true;
  if (d) $('#dealf').scrollIntoView({ block: 'nearest' });
}

// Startseite: Abgabe in den nächsten sieben Tagen oder überfällig
function dealHint() {
  const t = iso(new Date), d = Deals.open(P().deals, t)[0]; if (!d) return '';
  const q = posts().find(p => p.deal === d.id && p.status !== 'live');
  return `<section class="line"><div><h2>${d.due < t ? 'Überfällig' : d.due === t ? 'Heute fällig' : `Fällig am ${fmtD(day(d.due), { weekday: 'long', day: 'numeric', month: 'long' })}`}: ${esc(d.n)}</h2><p class="sub">${esc(d.what || 'Kooperation')}</p></div>${q ? `<button data-a="open" data-id="${esc(q.id)}">Post öffnen</button>` : `<button data-a="deal" data-id="${esc(d.id)}">Ansehen</button>`}</section>`;
}
// Auswahl unter „Details“ und Hinweis beim Posten
const dealField = p => projOf(p)?.deals?.length || p.deal ? `<label class="f">Kooperation<select id="p-deal" data-f="deal"><option value="">Keine</option>${(projOf(p).deals || []).map(d => `<option value="${esc(d.id)}"${d.id === p.deal ? ' selected' : ''}>${esc(d.n)}</option>`).join('')}${p.deal && !Deals.deal(p, projOf(p)) ? '<option value="' + esc(p.deal) + '" selected>Entfernte Kooperation</option>' : ''}</select></label>` : '';
function adNote(p) {
  if (!p.deal) return ''; const l = Deals.label(p, projOf(p)), miss = Deals.missing(p).length;
  return `<section class="panel adn"><h2>${miss ? 'Kennzeichne den Text als Werbung' : 'Als Werbung gekennzeichnet'}</h2><p class="small sub">${miss ? '„Werbung“ muss am Anfang stehen, sonst verschwindet es unter „mehr“.' : 'Der Text beginnt mit der Kennzeichnung.'} ${isKar(p) ? 'Setz den Hinweis auch auf die erste Folie.' : `Im Video steht „${l.text}“ ${l.sec ? `in den ersten ${l.sec} Sekunden` : 'die ganze Zeit'} oben links. Hast du es vorher schon gespeichert, speichere es noch einmal.`} Schalte beim Hochladen zusätzlich die bezahlte Partnerschaft der Plattform ein. Mehr im ${AD_GUIDE}.</p>${miss ? '<div><button class="pri" data-a="admark">„Werbung“ davorschreiben</button></div>' : ''}</section>`;
}

Object.assign(MORE.click, {
  deal: dealSheet, dealnew: () => { $('#dealf').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); $('#deal-n').focus({ preventScroll: true }) },
  dealdel: id => { const p = P(), i = p.deals.findIndex(d => d.id === id), [o] = p.deals.splice(i, 1); save('projects', p); dealSheet(); toast('Kooperation entfernt', 'Rückgängig', () => { p.deals.splice(i, 0, o); save('projects', p); if (DG.open) dealSheet(); else render() }) },
  dealpost: id => { const d = P().deals.find(x => x.id === id); DG._r = false; DG.close(); create({ deal: id, title: `${d.n}: `, ...(d.due && d.due > iso(new Date) ? { date: d.due } : {}) }) },
  admark: () => { const p = cur(), old = plain(p); Deals.mark(p); up(); redraw(); toast('„Werbung“ steht jetzt am Anfang', 'Rückgängig', () => { p.caption = old.caption; if (old.caps) p.caps = old.caps; else delete p.caps; up(); redraw() }) }
});
MORE.submit.deal = f => {
  const g = k => f.elements[k].value.trim(), p = P(), old = (p.deals || []).find(d => d.id === f.dataset.id), fee = numv(g('fee')), d = { ...old, id: old?.id || uid(), n: g('n'), what: g('what'), state: g('state'), due: g('due'), fee: fee || 0, role: g('role') };
  p.deals = old ? p.deals.map(x => x.id === d.id ? d : x) : [...(p.deals || []), d]; save('projects', p); dealSheet(); toast(old ? 'Gespeichert' : 'Kooperation angelegt');
};
document.addEventListener('change', e => { if (e.target.id === 'p-deal') setTimeout(() => S.stage === 'posten' && redraw()) });
