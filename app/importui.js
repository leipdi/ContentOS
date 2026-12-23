// Zahlen aus Dateien einlesen: Datei wählen, Zuordnung prüfen, übernehmen. Die Regeln stehen in import.js.
// Nichts verlässt den Computer: Die Datei wird im Browser gelesen und nicht aufgehoben.
let IM = null;
const IMPORT_HELP = [
  ['Instagram und Facebook', ['instagram', 'facebook'], 'https://business.facebook.com/latest/insights/', 'Meta Business Suite', 'Insights, Inhalte, „Daten exportieren“. Zeitraum wählen und als CSV herunterladen.'],
  ['TikTok', ['tiktok'], 'https://www.tiktok.com/tiktokstudio/analytics', 'TikTok Studio', 'Analysen am Computer öffnen, Bereich Inhalte, „Daten herunterladen“, CSV.'],
  ['YouTube', ['youtube'], 'https://studio.youtube.com/', 'YouTube Studio', 'Analytics, „Erweiterter Modus“, oben rechts exportieren, CSV. Die ZIP-Datei kannst du direkt nehmen.']
];
const IMPORT_FIELD = { id: 'Kennung', title: 'Titel', text: 'Text', link: 'Link', time: 'Gepostet am', ...Object.fromEntries(MK) };

function importSheet() {
  IM = null;
  sheet('Zahlen aus einer Datei', `<p class="lead">Instagram, TikTok und YouTube geben dir deine Zahlen als Datei. ContentOS liest sie und trägt sie bei den passenden Posts ein.</p>
  <label class="drop" id="imdrop"><strong>Datei reinziehen oder auswählen</strong><span class="small sub">CSV oder ZIP. Die Datei bleibt auf deinem Computer.</span><input type="file" id="imfile" accept=".csv,.tsv,.txt,.zip,text/csv,application/zip"></label>
  <p id="immsg" role="status"></p>
  <section class="stack"><h2>So bekommst du die Datei</h2><div class="list">${IMPORT_HELP.map(([n, k, u, l, t]) => `<div class="item"><div><b class="chn">${k.map(c => logo(c)).join('')}${n}</b><p>${t}</p></div><a class="btn" href="${u}" target="_blank" rel="noopener">${l}</a></div>`).join('')}</div><p class="small sub">Die Plattformen benennen ihre Menüs ab und zu um. Such dann nach „Export“ oder „Herunterladen“.</p></section>`);
}

// Tabellen in einer ZIP-Datei: über das Inhaltsverzeichnis am Ende der Datei
async function unzipTables(buf) {
  const v = new DataView(buf), out = []; let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error('Keine ZIP-Datei');
  let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const packed = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), n = v.getUint16(at + 28, true), head = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, at + 46, n));
    if (/\.csv$/i.test(name) && full < 3e7) {
      const from = head + 30 + v.getUint16(head + 26, true) + v.getUint16(head + 28, true), raw = new Blob([new Uint8Array(buf, from, size)]);
      out.push(await new Response(packed ? raw.stream().pipeThrough(new DecompressionStream('deflate-raw')) : raw).arrayBuffer());
    }
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}
const decodeText = buf => { const b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)), wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : ''; if (wide) return new TextDecoder(wide).decode(buf); try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { return new TextDecoder('windows-1252').decode(buf) } };

async function importFile(file) {
  const msg = $('#immsg'), say = t => { if (msg) msg.textContent = t };
  if (/\.xlsx?$/i.test(file.name)) return say('Das ist eine Excel-Datei. Wähl beim Herunterladen CSV, oder speichere sie in Excel als CSV.');
  if (file.size > 3e7) return say('Diese Datei ist zu groß. Wähl beim Herunterladen einen kürzeren Zeitraum.');
  try {
    const buf = await file.arrayBuffer(), zipped = buf.byteLength > 22 && new DataView(buf).getUint32(0, true) === 0x04034b50;
    // YouTube legt mehrere Tabellen in die ZIP-Datei. Die richtige ist die, in der die meisten Spalten zu erkennen sind
    const all = (zipped ? await unzipTables(buf) : [buf]).map(b => { const t = Import.table(decodeText(b)), map = Import.columns(t.head); return { t, map, known: Object.keys(map).length } }).sort((a, b) => b.known - a.known || b.t.rows.length - a.t.rows.length);
    const best = all[0]; if (!best?.t.rows.length) return say('In dieser Datei steht keine Tabelle mit Zahlen.');
    const found = Import.channel(best.t.head, best.t.rows);
    IM = { t: best.t, map: best.map, ch: CH[found] ? found : (P().channels || []).find(c => CH[c]) || 'instagram', pick: {} };
    importMatch(); importReview();
  } catch { say('Diese Datei lässt sich nicht lesen. Lade sie noch einmal als CSV herunter.') }
}
function importMatch() { IM.list = Import.match(Import.entries(IM.t, IM.map, IM.ch), posts(), IM.ch); IM.pick = IM.list.map(e => e.post || 'neu') }

function importReview() {
  const { list, map, ch, t, from } = IM, n = list.filter(e => e.post).length, unsure = list.filter(e => !e.sure).length, none = !from && !Import.NUMBERS.some(k => map[k] !== undefined);
  const name = id => { const p = S.posts[id]; return `${p.title || 'Ohne Titel'}${p.date ? `, ${fmtD(day(p.date), { day: 'numeric', month: 'short' })}` : ''}` };
  const option = (v, text, i) => `<option value="${esc(v)}"${IM.pick[i] === v ? ' selected' : ''}>${esc(text)}</option>`;
  const row = (e, i) => `<div class="imrow${e.sure ? '' : ' ask'}"><div><b>${esc(e.title.slice(0, 90) || 'Ohne Titel')}</b><p class="meta">${[e.date ? fmtD(day(e.date), { day: 'numeric', month: 'short', year: 'numeric' }) : 'ohne Datum', ...Import.NUMBERS.filter(k => e.m[k] !== undefined).slice(0, 3).map(k => `${short(e.m[k])} ${IMPORT_FIELD[k]}`)].map(esc).join(', ')}</p></div>
   <select data-impick="${i}" aria-label="Zuordnung für ${esc(e.title.slice(0, 60) || 'Ohne Titel')}">${option('neu', 'Als neuen Post anlegen', i)}${[...new Set([e.post, ...e.near].filter(Boolean))].map(id => option(id, name(id), i)).join('')}${option('', 'Überspringen', i)}</select></div>`;
  sheet(from ? `Videos von ${from} zuordnen` : 'Zahlen prüfen', `${from ? '' : `<div class="g2"><label class="f">Kanal<select id="imch">${Object.values(CH).map(c => `<option value="${esc(c.k)}"${c.k === ch ? ' selected' : ''}>${esc(c.n)}</option>`).join('')}</select></label></div>`}
  ${none ? '<p class="note" role="status">Die Spalten sind nicht eindeutig. Sag unten, was wo steht.</p>' : `<p class="lead">${list.length} ${list.length === 1 ? 'Post' : 'Posts'} ${from ? `von ${from}` : 'in der Datei'}, ${n} davon ${n === 1 ? 'gehört' : 'gehören'} zu Posts, die du hier schon hast.${unsure ? ` ${unsure === 1 ? 'Eine Zeile ist' : unsure + ' Zeilen sind'} unklar und farbig markiert, sieh sie dir kurz an.` : ''}</p>`}
  ${from ? '' : `<details class="fold"${none ? ' open' : ''}><summary>Spalten der Datei</summary><div class="mx">${Import.FIELDS.map(f => `<label class="f">${esc(IMPORT_FIELD[f])}<select data-imcol="${f}"><option value="">Nicht dabei</option>${t.head.map((h, i) => `<option value="${i}"${map[f] === i ? ' selected' : ''}>${esc(h || 'Spalte ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</div></details>`}
  <div class="imlist">${list.map(row).join('')}</div>
  <div class="imgo"><button class="pri big" data-a="imapply"${list.length ? '' : ' disabled'}>Zahlen übernehmen</button>${from ? '' : '<button data-a="import">Andere Datei</button>'}</div>`);
}

function importApply() {
  const { list, pick, ch } = IM, before = [], fresh = []; let n = 0;
  // Zwei Zeilen auf denselben Post: die mit mehr Aufrufen zählt
  const best = {}; list.forEach((e, i) => { const id = pick[i]; if (S.posts[id] && (!(id in best) || (e.m.views || 0) > (list[best[id]].m.views || 0))) best[id] = i });
  list.forEach((e, i) => {
    const id = pick[i]; if (!id || id !== 'neu' && best[id] !== i) return;
    let p = S.posts[id];
    const old = p && plain(p);
    if (!p) { p = newPost({ title: e.title.slice(0, 120) || 'Ohne Titel', caption: e.text, status: 'live', date: e.date || iso(new Date), channels: [ch], pillar: '', ...(e.time ? { time: e.time } : {}) }); fresh.push(p.id) }
    if (e.ext) p.ext = { ...p.ext, [ch]: e.ext };
    p.metrics = { ...p.metrics, [ch]: { ...p.metrics?.[ch], ...e.m } };
    if (!p.channels?.includes(ch)) p.channels = [...(p.channels || []), ch];
    if (p.status !== 'live') { p.status = 'live'; if (e.date) p.date = e.date }
    save('posts', p); n++; if (old) before.push(backTo('posts', old));
  });
  // Was du hier entschieden hast, gilt nicht mehr als offen. Nur Übersprungenes bleibt
  if (IM.from) ls.set(`${ch}neu.${S.pid}`, pick.filter(id => !id).length);
  IM = null; DG.close(); render();
  toast(`Zahlen für ${n} ${n === 1 ? 'Post' : 'Posts'} übernommen${fresh.length ? `, ${fresh.length} neu angelegt` : ''}`, 'Rückgängig', () => { fresh.forEach(id => del('posts', id)); const no = before.reverse().map(f => f()).find(Boolean); render(); return no });
}

Object.assign(MORE.click, { import: importSheet, imapply: importApply });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'imfile' && t.files[0]) return importFile(t.files[0]);
  if (!IM) return;
  if (t.dataset.impick) IM.pick[t.dataset.impick] = t.value;
  const col = t.dataset.imcol;
  if (col || t.id === 'imch') { if (t.id === 'imch') IM.ch = t.value; else if (t.value === '') delete IM.map[col]; else IM.map[col] = +t.value; const y = DG.scrollTop, open = !!$('details[open]', DG); importMatch(); importReview(); if (open) $('details', DG).open = true; DG.scrollTop = y }
});
// Vor der allgemeinen Ablage in main.js, die in solche Felder nur Screenshots erwartet
document.addEventListener('drop', e => { if (!e.target.closest?.('#imdrop')) return; e.preventDefault(); e.stopImmediatePropagation(); noOver(); const f = e.dataTransfer?.files?.[0]; if (f) importFile(f) });
