// Papierkorb: zeigt, was in den letzten 30 Tagen gelöscht wurde, und holt es zurück. Endgültig gelöscht wird hier nichts.
const BIN = { L: [], q: '' }, BINK = { projects: 'Projekt', posts: 'Post', formats: 'Format', inspo: 'Beispiel', stats: 'Follower-Zahl' };
const binName = e => e.title || (e.col === 'stats' ? `${CH[e.channel]?.n || e.channel}, ${e.date ? fmtD(day(e.date), { day: 'numeric', month: 'long' }) : ''}` : 'Ohne Titel');
const binDays = at => { const n = Math.max(0, Math.ceil(30 - (Date.now() - at) / 864e5)); return n > 1 ? `noch ${n} Tage` : 'nur noch heute' };

function binRows() {
  const L = BIN.L.filter(e => !BIN.q || `${binName(e)} ${BINK[e.col]}`.toLowerCase().includes(BIN.q.toLowerCase()));
  return L.slice(0, 200).map(e => `<div class="item"><div><b>${esc(binName(e))}</b><p class="meta">${[BINK[e.col] + (e.col === 'projects' && e.posts ? ` mit ${e.posts} ${e.posts === 1 ? 'Post' : 'Posts'}` : ''), e.film ? 'mit Aufnahmen' : '', S.projects[e.project]?.name || '', 'gelöscht am ' + fmtD(new Date(e.at), { day: 'numeric', month: 'long' }), binDays(e.at)].filter(Boolean).map(esc).join(', ')}</p></div><button data-a="binback" data-id="${esc(e.file)}">Zurückholen</button></div>`).join('') || '<p class="sub">Nichts gefunden.</p>';
}
async function binSheet() {
  try { BIN.L = await LOCAL.api('papierkorb') } catch { return oops('Der Papierkorb lässt sich gerade nicht öffnen. Versuch es noch einmal.') }
  BIN.q = '';
  sheet('Papierkorb', BIN.L.length ? `<p class="lead">Gelöschtes bleibt hier 30 Tage und verschwindet dann von selbst.</p>${BIN.L.length > 8 ? '<input id="binq" type="search" aria-label="Im Papierkorb suchen" placeholder="Im Papierkorb suchen">' : ''}<div class="list" id="binl">${binRows()}</div>` : '<p class="lead">Der Papierkorb ist leer. Löschst du etwas, liegt es hier noch 30 Tage.</p>');
}
document.addEventListener('input', e => { if (e.target.id === 'binq') { BIN.q = e.target.value.trim(); $('#binl').innerHTML = binRows() } });
Object.assign(MORE.click, {
  bin: () => binSheet(),
  binback: async (file, b) => {
    const e = BIN.L.find(x => x.file === file); if (!e) return; b.disabled = true;
    try {
      const r = await LOCAL.api('papierkorb', { method: 'POST', body: JSON.stringify({ file, into: S.pid }) });
      if (DG.open) await binSheet();
      const open = { posts: () => S.posts[r.id] && openPost(r.id), projects: () => { if (S.projects[r.id]) { DG.close(); setPid(r.id); go('heute', true) } } }[r.col];
      toast(`„${binName(e)}“ ist wieder da.`, open ? 'Öffnen' : '', open);
    } catch (x) { b.disabled = false; oops(x?.code === 'not_found' ? 'Das liegt nicht mehr im Papierkorb.' : 'Zurückholen hat nicht geklappt. Versuch es noch einmal.') }
  }
});
