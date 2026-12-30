/* ---------- Fassungen im Schnitt ----------
   Ein Stand des Schnitts zum Zurückholen, auch Tage später. Er ist wie der Schnitt nur Text und Zahlen und steht in post.cutv.
   Bevor Claude schneidet, merkt sich ContentOS den Stand davor von selbst (auto, davon gibt es immer nur einen). */
const Fassungen = (() => {
  const MAX = 5, here = () => S.posts[X.id], list = p => [...(p?.cutv || [])].sort((a, b) => b.at - a.at);
  const core = e => JSON.stringify({ ...e, rev: 0 }), secs_ = e => Edit.length(e.segs) / (e.E?.speed || 1);
  const when = at => { const d = new Date(at), k = iso(d); return `${k === iso(new Date) ? 'heute' : fmtD(d, { day: 'numeric', month: 'short' })}, ${p2(d.getHours())}:${p2(d.getMinutes())}` };
  function keep(name, auto) {
    const p = here(); if (!p?.edit || list(p).some(v => core(v.edit) === core(p.edit))) return false;
    const v = { id: uid(), n: name, at: Date.now(), ...(auto ? { auto: 1 } : {}), edit: plain(p.edit) }, own = list(p).filter(x => !x.auto), old = list(p).find(x => x.auto);
    p.cutv = auto ? [...own, v] : [...own, v, ...(old ? [old] : [])]; save('posts', p); return true;
  }
  function open() {
    const L = list(here());
    sheet('Fassungen', `<div class="stack"><p class="lead">Merk dir den Stand, bevor du etwas ausprobierst. Du holst ihn jederzeit zurück, auch nach dem Schließen.</p>
      <form class="row" data-s="fassung"><input name="n" maxlength="60" aria-label="Name der Fassung" placeholder="z. B. Kurze Version"><button class="pri">Diesen Stand merken</button></form>
      ${L.length ? `<div class="list">${L.map(v => `<div class="item"><div><b>${esc(v.n)}</b><p class="meta">${when(v.at)}, ${secs(secs_(v.edit))}${v.edit.ov?.length ? `, ${v.edit.ov.length} ${v.edit.ov.length === 1 ? 'Grafik' : 'Grafiken'}` : ''}</p></div><div class="row nowrap"><button data-a="fsback" data-id="${v.id}">Zurückholen</button><button class="icon quiet" data-a="fsdel" data-id="${v.id}" aria-label="${esc(v.n)} entfernen" title="Entfernen">${icon('M6 6l12 12M18 6L6 18', 18)}</button></div></div>`).join('')}</div>` : '<p class="sub">Noch keine Fassung gemerkt.</p>'}</div>`);
  }
  async function back(id) {
    const p = here(), v = p?.cutv?.find(x => x.id === id); if (!v) return; const e = plain(v.edit), sizes = X.srcs.map(s => s.size), same = e.files.length === sizes.length && e.files.every((f, i) => f[1] === sizes[i]);
    if (!same && !Edit.rebase(e, sizes, X.srcs.map(s => s.f))) return oops('Diese Fassung gehört zu einem anderen Video. Öffne zuerst das passende.');
    DG.close(); pause(); const said = `„${v.n}“ ist wieder da`;
    if (same) { change(() => adopt(e)); X.selW = X.selO = X.selB = X.env = null; edDraw(); return toast(said, 'Rückgängig', cutBack()) }
    // Seitdem wurde ein Teil neu gedreht: Was zu den heutigen Aufnahmen passt, kommt zurück
    const old = plain(p.edit), load = async x => { p.edit = x; await edLoad(p, X.srcs.map(s => [s, s.name]), X.texts, null, true); keepEdit() };
    await load(e); toast(said + ', soweit sie zu deinen Aufnahmen passt', 'Rückgängig', () => X.id === p.id && $('#ev') ? load(old) : GONE);
  }
  function drop(id) { const p = here(), old = plain(p); p.cutv = p.cutv.filter(v => v.id !== id); if (!p.cutv.length) delete p.cutv; save('posts', p); open(); toast('Fassung entfernt', 'Rückgängig', backTo('posts', old, () => DG.open && $('[data-s=fassung]') && open())) }
  Object.assign(MORE.click, { fsopen: () => { pause(); open() }, fsback: back, fsdel: drop });
  MORE.submit.fassung = f => { const p = here(); if (list(p).filter(v => !v.auto).length >= MAX) return oops(`Mehr als ${MAX} Fassungen gehen nicht. Entfern zuerst eine.`); keep(f.elements.n.value.trim() || `Stand von ${when(Date.now()).split(', ')[1]} Uhr`) ? (open(), toast('Gemerkt')) : toast('Diesen Stand hast du schon gemerkt') };
  return { keep, open };
})();
