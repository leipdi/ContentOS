// Texte aus dem, was im Video wirklich gesagt wird, und Kapitel für YouTube.
// Kapitel stehen als normale Zeilen im Text und lassen sich dort ändern. post.kap merkt die Stellen im Original, damit die Zeiten nach einem neuen Schnitt wieder stimmen.
const Kapitel = (() => {
  const cut = p => p.edit?.heard && p.edit.words?.length ? p.edit : null;
  // Grundlage für Beschreibungen: das Gesprochene, sonst das Skript
  const content = p => cut(p) ? Edit.said(p.edit).map(l => l.text).join(' ').slice(0, 8000) : (p.beats || []).map(b => b.x).filter(Boolean).join(' ').slice(0, 2000);
  const many = p => (p.channels || []).filter(c => CH[c]).length > 1;
  const text = p => many(p) ? p.caps?.youtube?.text || '' : p.caption || '';
  const put = (p, t) => { if (many(p)) { (p.caps ??= {}).youtube = { ...p.caps?.youtube, text: t }; if (!t && !p.caps.youtube.title) delete p.caps.youtube } else p.caption = t };
  const long = p => { const e = cut(p); return !!e && Edit.length(e.segs) / (e.E?.speed || 1) >= 60 };
  // Zeiten nachziehen, Titel bleiben, wie sie im Text stehen. false: Es gibt inzwischen weniger Stellen als Kapitel im Text
  function fresh(p) {
    const T = Edit.chapterLines(text(p)); if (!p.kap || !T.length || !cut(p) || T.length !== p.kap.length) return true;
    const L = Edit.chapters(p.edit, p.kap.map((m, i) => ({ ...m, n: T[i] }))); if (L.length !== T.length) return false;
    const t = Edit.chapterText(text(p), L); if (t !== text(p)) { put(p, t); save('posts', p) } return true;
  }
  const panel = (p, k) => {
    if (!long(p) || !(k === 'youtube' || !k && !many(p) && p.channels?.[0] === 'youtube')) return '';
    const has = Edit.chapterLines(text(p)).length, ok = fresh(p);
    return `<div class="row nowrap"><button class="ai" data-a="kap">${has ? 'Kapitel neu vorschlagen' : 'Kapitel vorschlagen'}</button><span class="small sub">${!ok ? 'Seit dem letzten Schnitt passen die Kapitel nicht mehr. Lass sie neu vorschlagen.' : has ? 'Die Zeiten richten sich nach deinem Schnitt.' : 'Claude teilt dein Video ein, die Zeiten stehen dann unter dem Text.'}</span></div>`;
  };
  async function make(_, btn) {
    const p = cur(), id = p.id, e = cut(p); if (!e) return; const L = Edit.said(e);
    const r = await ask(btn, 'Claude teilt ein', sig => sample.json(`${RULE}\n\nTeile dieses Video in Kapitel für YouTube ein. Titel des Videos: ${p.title}\nDie Zeilen mit Nummer sind das Gesprochene:\n${L.map((l, i) => `${i}: ${l.text}`).join('\n')}\n\nEin Kapitel beginnt, wo ein neuer Gedanke beginnt, und dauert mindestens 10 Sekunden, das sind etwa 25 Wörter. Mindestens 3, höchstens 12 Kapitel, das erste beginnt bei Zeile 0. Titel höchstens 6 Wörter, konkret und so, wie jemand danach suchen würde. Nichts versprechen, was nicht gesagt wird.\nAntworte nur mit JSON: {"kapitel":[{"zeile":0,"titel":"..."}]}`, { signal: sig, cache: false }));
    const q = S.posts[id]; if (!r || !q || !cut(q)) return;
    const C = Edit.chapters(q.edit, (Array.isArray(r.kapitel) ? r.kapitel : []).flatMap(x => L[x?.zeile] ? [{ s: L[x.zeile].s, t: L[x.zeile].t, n: x.titel }] : []));
    if (!C.length) return toast('Daraus werden keine Kapitel: YouTube will mindestens drei zu je 10 Sekunden.');
    const old = plain(q); q.kap = C.map(c => ({ s: c.m.s, t: c.m.t, n: c.n })); put(q, Edit.chapterText(text(q) || q.caption, C)); save('posts', q); if (S.id === id) redraw(); toast(`${C.length} Kapitel stehen im Text`, 'Rückgängig', backTo('posts', old, redraw));
  }
  MORE.click.kap = make;
  // Schreibt Claude die Texte neu, bleiben die Kapitel stehen
  const lines = p => { const T = Edit.chapterLines(text(p)); return cut(p) && p.kap && T.length === p.kap.length ? Edit.chapters(p.edit, p.kap.map((m, i) => ({ ...m, n: T[i] }))) : [] };
  return { content, panel, fresh, lines };
})();
