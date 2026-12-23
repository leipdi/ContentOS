// Aus einem Video wird ein Karussell: Claude schreibt aus dem Gesprochenen, sonst aus dem Skript, fertige Folien. Es entsteht ein eigener Post, das Video bleibt, wie es ist.
const Folien = (() => {
  const SKIP = ['youtube', 'podcast'];
  // Gesprochenes in der Reihenfolge des fertigen Videos, ohne herausgeschnittene Wörter
  const words = p => { const e = p.edit; return (e?.heard && e.words?.length ? Edit.playLines(e).map(l => e.words.slice(l.i, l.j + 1).filter(w => Edit.kept(e.segs, w)).map(w => w.w).join(' ')) : (p.beats || []).map(b => b.x || '')).filter(Boolean).join('\n').slice(0, 8000) };
  const can = p => !!sample && !isKar(p) && !!words(p);
  // Aus der Antwort werden zwischen 3 und 10 Folien, die erste und letzte haben im Bild ein eigenes Aussehen
  const slides = r => { const L = (Array.isArray(r?.folien) ? r.folien : []).map(x => String(x ?? '').trim()).filter(Boolean).slice(0, 10); return L.length < 3 ? null : L.map((x, i) => ({ k: i ? i === L.length - 1 ? 'Letzte Folie' : `Punkt ${i}` : 'Titelfolie', s: 0, h: '', x })) };
  async function make(p, btn) {
    const src = plain(p);
    const r = await ask(btn, 'Claude schreibt Folien', sig => sample.json(`${RULE}\n\n${ctx()}\n\nMach aus diesem Video ein Karussell zum Durchwischen. Titel: ${src.title}\nInhalt${src.edit?.heard ? ' (wörtlich aus dem Video)' : ''}:\n${words(src)}\n\n5 bis 8 Folien. Folie 1: ein Satz mit höchstens 10 Wörtern, der zum Wischen bringt. Danach ein Gedanke pro Folie, höchstens 20 Wörter, zum Lesen geschrieben und ohne das Video verständlich. Verweise wie „hier siehst du“ weglassen. Letzte Folie: eine Bitte, höchstens 10 Wörter. Nur Aussagen verwenden, die im Video vorkommen.\n"text" steht unter dem Beitrag, 2 bis 4 Sätze, ohne Hashtags.\nAntworte nur mit JSON: {"titel":"höchstens 60 Zeichen","folien":["..."],"text":"..."}`, { signal: sig, cache: false }));
    if (!r) return; const B = slides(r); if (!B) return oops('Daraus sind keine Folien geworden. Versuch es noch einmal.');
    const ch = (src.channels || []).filter(c => !SKIP.includes(c)), q = newPost({ project: src.project, title: String(r.titel || src.title).slice(0, 90), pillar: src.pillar, format: 'karussell', status: flow().some(f => f[0] === 'skript') ? 'skript' : 'idee', hook: B[0].x, beats: B, caption: String(r.text || ''), ...(ch.length ? { channels: ch } : {}), ...(src.deal ? { deal: src.deal } : {}) });
    save('posts', q); openPost(q.id, 'folien'); toast(`Karussell mit ${B.length} Folien angelegt`, 'Rückgängig', () => { del('posts', q.id); openPost(src.id) });
  }
  MORE.click.folien = (_, btn) => make(cur(), btn);
  return { can, make, slides };
})();
