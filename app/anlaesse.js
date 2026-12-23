// Anlässe: Feiertage, bekannte Tage und eigene Termine im Plan. Gerechnet wird in shared.js (Days), eigene Termine stehen in project.events.
const Anlass = (() => {
  // Beschriftung eines Tages im Monat, bei „Alle Projekte“ mit den Terminen aller
  const marks = (prs, a, b) => { const M = {}; for (const pr of prs) for (const x of Days.between(pr, a, b)) { const L = M[x.d] ??= []; if (!L.some(y => y.n === x.n)) L.push(x) } return M };
  const html = L => (L || []).map(x => `<span class="anl${x.own ? ' eigen' : ''}" title="${esc(x.n)}">${esc(x.n)}</span>`).join('');
  const away = d => { const n = Math.round((day(d) - day(iso(new Date))) / 864e5); return n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 14 ? `in ${n} Tagen` : `in ${Math.round(n / 7)} Wochen` };
  // Für Claude: was in zwei Monaten ansteht. Näher als drei Tage lohnt sich kein neues Video mehr
  const hint = () => { const n = new Date, L = Days.between(P(), iso(add(n, 3)), iso(add(n, 56))); return L.length ? `\nAnlässe der nächsten Wochen: ${L.map(x => `${x.n} (${fmtD(day(x.d), { day: 'numeric', month: 'long' })})`).join(', ')}. Nutze einen davon nur, wenn er wirklich zum Projekt passt.` : '' };
  let all = false;
  function show() {
    const p = P(), n = new Date, L = Days.between(p, iso(n), iso(add(n, 364))), ps = posts();
    sheet('Anlässe', `<p class="lead">Was ansteht, damit du rechtzeitig drehst. Im Plan stehen die Tage im Kalender.</p>
    <div class="list">${L.slice(0, all ? 99 : 8).map(x => { const q = ps.filter(y => y.date === x.d).length; return `<div class="item"><div><b>${esc(x.n)}</b><p class="meta">${esc([fmtD(day(x.d), { weekday: 'short', day: 'numeric', month: 'long' }), away(x.d), q ? `${q} ${q === 1 ? 'Post' : 'Posts'} geplant` : ''].filter(Boolean).join(', '))}</p></div><div class="row nowrap"><button data-a="anlnew" data-id="${esc(x.d + '|' + x.n)}">Post anlegen</button>${sample ? `<button class="ai" data-a="anlidee" data-id="${esc(x.n)}">Ideen</button>` : ''}${x.own ? `<button class="icon quiet" data-a="anldel" data-id="${esc(x.own)}" aria-label="${esc(x.n)} entfernen" title="Entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button>` : ''}</div></div>` }).join('') || '<p class="empty">Nichts eingetragen.</p>'}</div>
    ${L.length > 8 && !all ? '<div><button class="quiet" data-a="anlall">Das ganze Jahr zeigen</button></div>' : ''}
    <form data-s="anlass" class="panel"><h3>Eigener Anlass</h3><div class="g2"><label class="f">Was?<input name="n" id="anl-n" required maxlength="60" placeholder="z. B. Sommerfest, neuer Kurs"></label><label class="f">Wann?<input type="date" name="d" required></label></div><label class="row nowrap ck"><input type="checkbox" name="y"> Jedes Jahr</label><div><button class="pri">Eintragen</button></div></form>
    <label class="row nowrap ck"><input type="checkbox" id="anl-on"${p.noDays ? '' : ' checked'}> Feiertage und bekannte Tage zeigen</label>
    <p class="small sub">Es sind die Feiertage, die in ganz Deutschland gelten. Feiertage einzelner Bundesländer trägst du als eigenen Anlass ein.</p>`);
    DG._r = true;
    $('#anl-on').onchange = e => { const q = P(); if (e.target.checked) delete q.noDays; else q.noDays = true; save('projects', q); render(); show() };
  }
  Object.assign(MORE.click, {
    anlass: () => { all = false; show() }, anlall: () => { all = true; show() },
    anlnew: id => { const i = id.indexOf('|'); DG.close(); create({ title: id.slice(i + 1), date: id.slice(0, i) }) },
    anlidee: n => { S.genOpt = { ...S.genOpt, hint: n }; S.ideaTab = 'sammlung'; DG.close(); go('ideen', true); $('#g-hint')?.scrollIntoView({ block: 'center' }) },
    anldel: id => { const p = P(), old = plain(p); p.events = p.events.filter(x => x.id !== id); save('projects', p); render(); show(); toast('Anlass entfernt', 'Rückgängig', backTo('projects', old, () => { render(); if (DG.open) show() })) }
  });
  MORE.submit.anlass = f => { const p = P(), n = f.elements.n.value.trim(), d = f.elements.d.value; if (!n || !Days.valid(d)) return; (p.events ??= []).push({ id: uid(), n, d, ...(f.elements.y.checked ? { y: true } : {}) }); save('projects', p); render(); show(); toast('Steht jetzt im Plan') };
  return { marks, html, hint };
})();
