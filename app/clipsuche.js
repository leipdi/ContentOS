// Freie Clips von Pexels oder Pixabay suchen und über die Stimme legen. Die Anfragen stellt der Server (src/clips.js) mit dem eigenen Schlüssel.
const Clipsuche = (() => {
  const SITES = { pexels: ['Pexels', 'https://www.pexels.com', 'https://www.pexels.com/api/'], pixabay: ['Pixabay', 'https://pixabay.com', 'https://pixabay.com/api/docs/'] };
  const SAY = { clips_schluessel: 'Dieser Schlüssel wird nicht angenommen. Kopier ihn noch einmal vollständig.', clips_netz: 'Der Anbieter antwortet gerade nicht. Bist du online?', clips_zuviel: 'Das waren sehr viele Suchen. Warte ein paar Minuten.', clips_neu: 'Diese Suche ist zu alt. Such bitte noch einmal.', clips_leer: 'Gib ein, was zu sehen sein soll.', offline: 'ContentOS läuft gerade nicht.' };
  let F = null, urls = [];
  const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`, box = () => $('#fcbox'), free = () => { urls.forEach(URL.revokeObjectURL); urls = [] };
  const call = (p, o) => LOCAL.api('clips' + p, o), fail = e => { console.warn(e); oops(SAY[e?.code] || 'Das hat nicht geklappt. Versuch es noch einmal.') };

  // to: Stelle im Video, q: Suchwörter, en: die Wörter sind englisch (Vorschlag von Claude)
  async function open(to, q = '', en = false) {
    pause(); F = { to, q, en, id: X.id, page: 1, list: [], more: false }; sheet('Freie Clips suchen', '<div id="fcbox"><p class="sub">Einen Moment …</p></div>');
    try { F.keys = await call('') } catch (e) { return fail(e) } const last = ls.get('clipsite', 'pexels'); F.von = F.keys[last] ? last : Object.keys(SITES).find(k => F.keys[k]) || ''; draw(); if (F.von && q) search();
  }
  const setup = () => `<p>Beide Anbieter sind kostenlos, auch für Werbung, und du musst niemanden im Post nennen. Du brauchst nur einmal einen eigenen Schlüssel.</p>
    ${Object.entries(SITES).filter(([k]) => !F.keys[k]).map(([k, [n, , api]]) => `<form data-s="fckey" data-von="${k}" class="panel"><h3>${n}</h3><p class="small">${k === 'pexels' ? `Öffne ${link(api, 'die Seite für den Schlüssel')}, melde dich kostenlos an und kopier den „API Key“.` : `Melde dich bei Pixabay an und öffne ${link(api, 'diese Seite')}. Dein Schlüssel steht dort grün unterlegt bei „key“.`}</p><label class="f">Schlüssel<input name="key" type="password" required autocomplete="off" spellcheck="false"></label><div><button class="pri">Prüfen und merken</button></div></form>`).join('')}
    <p class="small sub">Der Schlüssel bleibt auf diesem Computer. An den Anbieter gehen nur deine Suchwörter, nie dein Video.</p>`;
  function draw() {
    const b = box(); if (!b) return; free(); if (!F.von) return void (b.innerHTML = setup()); const [n, home] = SITES[F.von], both = Object.keys(SITES).filter(k => F.keys[k]);
    b.innerHTML = `<form data-s="fcfind" class="stack"><label class="f">Was soll zu sehen sein?<input name="q" id="fcq" required maxlength="100" value="${esc(F.q)}" placeholder="zum Beispiel: Hände schreiben"></label><div class="row"><button class="pri">Suchen</button>${both.length > 1 ? `<div class="seg">${both.map(k => `<button type="button" data-a="fcsite" data-id="${k}" aria-pressed="${k === F.von}">${SITES[k][0]}</button>`).join('')}</div>` : ''}<span class="small sub">Videos von ${link(home, n)}</span></div></form>
    <p id="fcmsg" class="small" role="status"></p><div class="fcg">${F.list.map(v => `<figure><button data-a="fctake" data-id="${esc(v.id)}" aria-label="Clip von ${esc(v.by)} nehmen, ${Math.round(v.dur)} Sekunden"><img data-fc="${esc(v.id)}" alt=""><span class="num">${mm(v.dur)}</span></button><figcaption>${link(v.page, v.by || n)}</figcaption></figure>`).join('')}</div>${F.more ? '<div><button data-a="fcmore">Mehr zeigen</button></div>' : ''}
    <p class="small sub">Du darfst die Clips kostenlos nutzen, auch in Werbung. Zeig erkennbare Personen aber nicht so, als würden sie dich oder ein Produkt empfehlen.</p>
    ${fold('fckeys', 'Zugang', `<div class="row">${Object.keys(SITES).map(k => F.keys[k] ? `<button data-a="fcforget" data-id="${k}">Schlüssel von ${SITES[k][0]} vergessen</button>` : `<button data-a="fcsetup">${SITES[k][0]} dazunehmen</button>`).join('')}</div>`)}`;
    const von = F.von; for (const i of $$('[data-fc]', b)) blob(`/bild?von=${von}&id=${encodeURIComponent(i.dataset.fc)}`).then(x => { if (!i.isConnected) return; const u = URL.createObjectURL(x); urls.push(u); i.src = u }).catch(() => i.closest('figure')?.remove());
  }
  const blob = async p => { const r = await fetch('/api/clips' + p, { headers: { 'X-ContentOS': '1' } }); if (!r.ok) throw await r.json().catch(() => ({})); return r.blob() };
  const say = t => { const m = $('#fcmsg'); if (m) m.textContent = t };
  async function search(more) {
    const f = F; f.page = more ? f.page + 1 : 1; say('Suche …'); const [w, h] = FMX[X.E.format], shape = w < h ? 'portrait' : w > h ? 'landscape' : 'square';
    try { const r = await call('/suche?' + new URLSearchParams({ von: f.von, text: f.q, seite: f.page, form: shape, sprache: f.en ? 'en' : 'de' })); if (F !== f) return; f.list = more ? [...f.list, ...r.list.filter(v => !f.list.some(o => o.id === v.id))] : r.list; f.more = r.more; draw(); if (!f.list.length) say('Dazu gibt es nichts. Versuch es mit einem einfacheren Wort.') } catch (e) { say(''); fail(e) }
  }
  async function take(id) {
    const f = F, v = f.list.find(v => v.id === id); if (!v || f.busy) return; f.busy = true; say('Hole den Clip …');
    try { const b = await blob(`/datei?von=${f.von}&id=${encodeURIComponent(id)}`); if (F !== f || X.id !== f.id || !DG.open) return; const n = `${f.q || 'Clip'}`.slice(0, 60); DG.close(); await Covers.take(f.to, new File([b], n, { type: 'video/mp4' }), { site: SITES[f.von][0], by: v.by, byUrl: v.byUrl, page: v.page }) } catch (e) { say(''); fail(e) } finally { f.busy = false }
  }
  MORE.submit.fcfind = f => { const q = f.elements.q.value.trim(); if (q !== F.q) F.en = false; F.q = q; search() };
  MORE.submit.fckey = async (f, b) => { b.disabled = true; try { F.keys = await call('/schluessel', { method: 'POST', body: JSON.stringify({ von: f.dataset.von, schluessel: f.elements.key.value }) }); site(f.dataset.von) } catch (e) { fail(e) } finally { b.disabled = false } };
  const site = k => { F.von = k; ls.set('clipsite', k); F.list = []; F.more = false; draw(); if (F.q) search() };
  Object.assign(EA, {
    fcopen: () => open({ ...here() }), fcidea: id => { const o = X.idea.find(o => o.id === id); if (o) open({ s: o.s, t: o.t, d: o.d, idea: o.id }, o.q || o.text, !!o.q) },
    fcsite: site, fcmore: () => search(true), fctake: take, fcsetup: () => { const v = F.von; F.von = ''; draw(); F.von = v },
    fcforget: async k => { try { F.keys = await call('/schluessel', { method: 'POST', body: JSON.stringify({ von: k, schluessel: '' }) }); F.von = Object.keys(SITES).find(s => F.keys[s]) || ''; F.list = []; draw(); toast('Schlüssel vergessen') } catch (e) { fail(e) } }
  });
  return { open };
})();
