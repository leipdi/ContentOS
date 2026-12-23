/* ---------- Untertitel als Datei und in anderen Sprachen ----------
   YouTube, LinkedIn und Facebook nehmen Untertitel als Datei an, Instagram und TikTok nicht. Dort kommt die Übersetzung ins Bild.
   Die Regeln stehen in edit.js (subs, srt). Übersetzungen liegen in post.subs, geordnet nach Sprache und Wortlaut. */
const Sprachen = (() => {
  const L = Edit.LANGS, here = () => S.posts[X.id], blocks = () => Edit.subs(X), dict = k => here()?.subs?.[k] || {}, open = (k, B = blocks()) => B.filter(b => !dict(k)[b.t]);
  const inVideo = () => { const d = dict(X.E.lang); return blocks().flatMap(b => d[b.t] ? [{ ...b, t: d[b.t] }] : []) };
  const picked = () => L[ls.get('sublang', 'en')] ? ls.get('sublang', 'en') : 'en';
  const panel = () => {
    if (!X.words.length) return '<p class="small sub">Dafür muss zuerst die Sprache erkannt oder der Text eingetippt sein.</p>';
    const B = blocks(), H = Object.keys(L).filter(k => B.some(b => dict(k)[b.t])), rest = Object.keys(L).filter(k => !H.includes(k)), now = rest.includes(picked()) ? picked() : rest[0];
    return `<p class="small sub">Für YouTube, LinkedIn und Facebook lädst du die Datei beim Posten mit hoch. Instagram und TikTok nehmen keine Datei an, dort zeigst du die Übersetzung im Bild.</p>
      <div class="list"><div class="item"><b>Wie gesprochen</b><button data-a="subsave" data-id="">Datei speichern</button></div>${H.map(k => { const n = open(k, B).length; return `<div class="item"><div><b>${L[k]}</b>${n ? `<p class="meta">${n === 1 ? 'Eine Zeile fehlt' : `${n} Zeilen fehlen`}, seit sich der Text geändert hat</p>` : ''}</div><div class="row nowrap">${n ? `<button class="ai" data-a="subtr" data-id="${k}">Nachholen</button>` : ''}<button data-a="subedit" data-id="${k}">Prüfen</button><button data-a="subsave" data-id="${k}">Datei speichern</button></div></div>` }).join('')}</div>
      ${rest.length ? `<div class="row"><label class="f">Übersetzen in<select id="sublang">${rest.map(k => `<option value="${k}"${k === now ? ' selected' : ''}>${L[k]}</option>`).join('')}</select></label><button class="ai" data-a="subtr" data-id="">Claude übersetzt</button></div>` : ''}
      ${H.length ? `<label class="f">Übersetzung im Video zeigen<select id="subshow"><option value="">Nein</option>${H.map(k => `<option value="${k}"${X.E.lang === k ? ' selected' : ''}>${L[k]}</option>`).join('')}</select></label>${H.includes(X.E.lang) ? `<p class="small sub">${X.E.cap ? 'Sie steht unter deinen Untertiteln. Soll nur die Übersetzung zu sehen sein, nimm oben den Haken bei „Untertitel zeigen“ weg.' : 'Zu sehen ist nur die Übersetzung.'}</p>` : ''}` : ''}`;
  };
  async function translate(k, btn) {
    const p = here(), all = blocks(), T = open(k, all); if (!T.length) return; const old = plain(p), D = {};
    // Lange Videos in Stücken, damit keine Antwort abgeschnitten wird. Der ganze Text davor gibt den Zusammenhang
    const ok = await ask(btn, 'Claude übersetzt', async sig => {
      for (let i = 0; i < T.length; i += 60) {
        const part = T.slice(i, i + 60), r = await sample.json(`Übersetze die Untertitel eines kurzen Social-Media-Videos ins ${L[k]}e. Locker und gesprochen, so wie es jemand in dieser Sprache wirklich sagen würde, nicht Wort für Wort. Jede Zeile bleibt für sich und ist höchstens so lang wie das Original. Namen, Zahlen und Marken bleiben.${Object.values(projOf(p)?.spell || []).length ? ` Namen: ${projOf(p).spell.map(s => s[1]).join(', ')}.` : ''}\n\nThema: ${p.title}\nZusammenhang: ${all.map(b => b.t).join(' ').slice(0, 3000)}\n\nZeilen:\n${JSON.stringify(part.map(b => b.t))}\n\nAntworte nur mit JSON, genau ${part.length} Zeilen in derselben Reihenfolge: {"zeilen":["..."]}`, { signal: sig, cache: false });
        if (!Array.isArray(r?.zeilen) || r.zeilen.length !== part.length) throw { code: 'zeilen' }; part.forEach((b, j) => { const t = String(r.zeilen[j] ?? '').trim(); if (t) D[b.t] = t.slice(0, 300) });
      } return true;
    });
    if (!ok || !S.posts[p.id]) return; const q = S.posts[p.id]; (q.subs ??= {})[k] = { ...q.subs[k], ...D }; ls.set('sublang', k); save('posts', q); X.env = null; if (X.id === q.id && $('#ev')) edDraw();
    toast(`${L[k]}: ${Object.keys(D).length} Zeilen übersetzt. Lies sie einmal durch.`, 'Rückgängig', backTo('posts', old, () => { X.env = null; $('#ev') && edDraw() }));
  }
  function edit(k) {
    const B = blocks(), seen = new Set, U = B.filter(b => !seen.has(b.t) && seen.add(b.t)), d = dict(k);
    sheet(L[k], `<div class="stack"><p class="lead">Lies einmal drüber. Änderungen gelten sofort, im Bild und in der Datei.</p>${U.map((b, i) => `<label class="f"><span class="num sub">${mm(b.a / spd())}</span> ${esc(b.t)}<textarea rows="2" maxlength="300" data-sub="${k}" data-i="${i}">${esc(d[b.t] || '')}</textarea></label>`).join('')}</div>`); $$('[data-sub]').forEach((el, i) => el._t = U[i].t);
  }
  async function store(k) {
    const p = here(), B = blocks(), t = Edit.srt(B, spd(), k ? dict(k) : null); if (!t) return; const n = k ? open(k, B).length : 0;
    if (await saveFile(fileN(P().name, p.title, k || 'Untertitel') + '.srt', new TextEncoder().encode(t))) toast(n ? `Gespeichert, ${n === 1 ? 'eine Zeile fehlt' : `${n} Zeilen fehlen`} noch` : 'Untertitel gespeichert');
  }
  document.addEventListener('input', e => { const el = e.target; if (!el.dataset?.sub || !el._t) return; const p = here(), d = (p.subs ??= {})[el.dataset.sub] ??= {}; if (el.value.trim()) d[el._t] = el.value.trim(); else delete d[el._t]; save('posts', p); X.env = null; paint() });
  document.addEventListener('change', e => { if (e.target.id === 'sublang') ls.set('sublang', e.target.value); if (e.target.id === 'subshow') { change(() => X.E.lang = e.target.value); edDraw() } });
  Object.assign(EA, { subtr: (k, b) => translate(k || $('#sublang').value, b), subedit: k => { pause(); edit(k) }, subsave: k => store(k) });
  return { panel, inVideo };
})();
