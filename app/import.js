// Zahlen aus Dateien: liest die CSV-Exporte von Instagram, Facebook, TikTok und YouTube und findet die passenden Posts.
// Nur Rechenregeln, keine Browser-Funktionen, damit test/test.js sie prüfen kann. Die Oberfläche dazu steht in importui.js.
const Import = (() => {
  // Welche Überschrift bedeutet was? Die Plattformen ändern die Namen ab und zu, deshalb lässt sich die Zuordnung in der Oberfläche korrigieren
  const FIELDS = {
    id: [/^(post|video|beitrags?|publicerings)[ -]?id$/, /^(content|inhalte?|video)$/],
    title: [/^(video ?title|videotitel|titel|title)$/],
    text: [/^(description|beschreibung|caption|bildunterschrift|beskrivning)$/],
    link: [/perma ?link|permalänk/, /^(video|post) ?link$/, /^(link|url)$/],
    time: [/publish(ed)? time|post(ed)? time|publiceringstid/, /veröffentlich/, /^(gepostet|erstellt) am$/],
    views: [/^(total |video )?views$/, /^(video)?aufrufe( insgesamt| gesamt)?$/, /^visningar$/],
    reach: [/^(reach|reichweite|räckvidd)$/, /^erreichte konten$/, /^accounts reached$/],
    likes: [/^(total )?likes?( insgesamt)?$/, /^gefällt mir/, /^mag ich/, /^(reactions|reaktionen|gilla markeringar)$/],
    comments: [/^(total )?comments?( added)?$/, /^kommentar(e|er)?( insgesamt)?$/],
    shares: [/^(total )?shares?$/, /^(mal )?geteilt/, /^geteilte inhalte/, /^delningar$/],
    saves: [/^(total )?(saves?|saved)$/, /^(mal )?gespeichert/, /^(favorites|favoriten)$/],
    watch: [/^average (view duration|watch time)/, /^durchschnittliche (wiedergabe|video)/]
  };
  const NUMBERS = ['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'watch'];
  const MONTHS = ['jan', 'feb', 'mär|mar|mrz', 'apr', 'mai|may', 'jun', 'jul', 'aug', 'sep', 'okt|oct', 'nov', 'dez|dec'].map(m => RegExp('^(' + m + ')'));
  const two = n => String(n).padStart(2, '0');
  const clean = h => String(h || '').replace(/^\uFEFF/, '').toLowerCase().replace(/[„“”"'‘’]/g, '').replace(/[-_\s]+/g, ' ').trim();

  // CSV zerlegen: Komma, Semikolon oder Tabulator, auch mit Zeilenumbrüchen in Anführungszeichen
  function table(text) {
    text = String(text).replace(/^\uFEFF/, '').replace(/^sep=.\r?\n/i, '');
    const line = text.slice(0, (text + '\n').indexOf('\n')), count = c => line.split(c).length;
    const cut = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
    const rows = []; let row = [], cell = '', quoted = false;
    const endCell = () => { row.push(cell); cell = '' }, endRow = () => { endCell(); if (row.some(x => x.trim())) rows.push(row); row = [] };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++ } else quoted = false }
      else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
      else if (c === cut) endCell();
      else if (c === '\n') endRow();
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) endRow();
    return { head: rows[0] || [], rows: rows.slice(1) };
  }

  // Überschriften den Feldern zuordnen: { views: 4, title: 1, … }
  function columns(head) {
    const names = head.map(clean), map = {}, used = new Set();
    for (const [field, tests] of Object.entries(FIELDS)) for (const t of tests) {
      const i = names.findIndex((n, k) => !used.has(k) && t.test(n));
      if (i >= 0) { map[field] = i; used.add(i); break }
    }
    return map;
  }

  // "1.234", "1,234", "1.2K", "3,4 Tsd." und Zeiten wie "0:01:05"
  function number(v) {
    let s = String(v ?? '').trim().toLowerCase().replace(/[\s\u00a0\u202f']/g, '');
    if (!/\d/.test(s) || s.startsWith('-')) return null;
    if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((a, x) => a * 60 + Number(x), 0);
    const f = /mio|m$/.test(s) ? 1e6 : /tsd|k$/.test(s) ? 1e3 : 1;
    s = s.replace(/[^\d.,]/g, '').replace(/[.,]$/, '');
    if (f === 1 && /^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
    else { const at = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')); if (at >= 0) s = s.slice(0, at).replace(/[.,]/g, '') + '.' + s.slice(at + 1) }
    const n = parseFloat(s) * f;
    return isFinite(n) ? Math.round(n * 10) / 10 : null;
  }

  // Mittlere Sehdauer: Hier ist „12.345“ keine Zwölftausend, sondern gut zwölf Sekunden
  const seconds = v => { const s = String(v ?? '').trim(); return /^\d+[.,]\d+$/.test(s) ? Math.round(parseFloat(s.replace(',', '.')) * 10) / 10 : number(v) };

  // Meta schreibt Zeiten in kalifornischer Zeit. Umrechnen, sonst landet ein Post vom Vormittag am Tag davor
  function fromPacific(y, m, d, h, min) {
    const utc = Date.UTC(y, m - 1, d, h, min), seen = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(utc).reduce((o, p) => ({ ...o, [p.type]: Number(p.value) }), {});
    return new Date(utc + utc - Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute));
  }
  // Datum aus vielen Schreibweisen. dayFirst: 03/09 ist der 3. September. Ergebnis { date: "JJJJ-MM-TT", time: "HH:MM" oder "" }
  function when(v, { dayFirst = false, pacific = false, today = new Date() } = {}) {
    const s = String(v || '').trim().toLowerCase(); let y, m, d, x;
    if ((x = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [y, m, d] = x.slice(1).map(Number);
    else if ((x = s.match(/(\d{1,2})([./-])(\d{1,2})[./-](\d{4}|\d{2})\b/))) { [d, m] = x[2] === '.' || dayFirst ? [+x[1], +x[3]] : [+x[3], +x[1]]; y = +x[4] < 100 ? 2000 + +x[4] : +x[4] }
    else {
      const w = (s.match(/\p{L}+/gu) || []).map(t => MONTHS.findIndex(r => r.test(t))).find(i => i >= 0); if (w === undefined) return null;
      m = w + 1; y = Number(s.match(/\b(\d{4})\b/)?.[1]) || 0; d = Number(s.match(/(?:^|[^\d:])(\d{1,2})(?![\d:])/)?.[1]);
      // TikTok lässt das Jahr manchmal weg. Gemeint ist dann das letzte Mal, dass dieser Tag war
      if (!y) { y = today.getFullYear(); if (new Date(y, m - 1, d) > today) y-- }
    }
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate())) return null;
    const t = s.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/); let h = t ? Number(t[1]) : 0; if (t?.[3]) h = h % 12 + (t[3] === 'pm' ? 12 : 0);
    if (pacific && t) { const l = fromPacific(y, m, d, h, +t[2]); return { date: `${l.getFullYear()}-${two(l.getMonth() + 1)}-${two(l.getDate())}`, time: `${two(l.getHours())}:${two(l.getMinutes())}` } }
    return { date: `${y}-${two(m)}-${two(d)}`, time: t ? `${two(h)}:${t[2]}` : '' };
  }

  // Von welcher Plattform stammt die Datei? Links sind der sicherste Hinweis, danach die Überschriften
  function channel(head, rows) {
    const some = rows.slice(0, 20).flat().join(' ').toLowerCase(), names = head.map(clean).join('|');
    for (const c of ['instagram', 'tiktok', 'facebook', 'youtube']) if (some.includes(c + '.com/')) return c;
    if (/page id|seiten id|sid id/.test(names)) return 'facebook';
    if (/account username|nutzername|konto/.test(names)) return 'instagram';
    if (/video publish time|videotitel|click through rate|klickrate|watch time/.test(names)) return 'youtube';
    return /post time|total views/.test(names) ? 'tiktok' : '';
  }

  // Aus der Tabelle werden Einträge: { ext, title, text, date, time, m: { views, … } }
  function entries({ head, rows }, map, ch, today) {
    const at = (r, f) => map[f] === undefined ? '' : String(r[map[f]] ?? '').trim();
    const slash = rows.map(r => at(r, 'time').match(/^(\d{1,2})\/(\d{1,2})\//)).filter(Boolean), dayFirst = slash.some(x => +x[1] > 12);
    const out = new Map();
    rows.forEach((r, i) => {
      const link = at(r, 'link'), id = at(r, 'id'); if (/^(total|gesamt|insgesamt|summe)$/i.test(id || r[0]?.trim())) return;
      const m = {}; for (const k of NUMBERS) { const n = map[k] === undefined ? null : (k === 'watch' ? seconds : number)(r[map[k]]); if (n !== null) m[k] = n } if (!Object.keys(m).length) return;
      const text = at(r, 'text'), title = at(r, 'title') || text, t = when(at(r, 'time'), { dayFirst, pacific: ch === 'instagram' || ch === 'facebook', today });
      const ext = (id || link.split(/[?#]/)[0].split('/').filter(Boolean).at(-1) || '').slice(0, 120); if (!ext && !title && !t) return;
      const e = { ext, title: title.split('\n')[0].trim(), text: text || title, date: t?.date || '', time: t?.time || '', m }, key = ext || 'zeile' + i, old = out.get(key);
      if (!old || (m.views || 0) >= (old.m.views || 0)) out.set(key, e);
    });
    return [...out.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  // Jeder Text wird mit vielen anderen verglichen. Einmal zerlegen reicht, sonst dauert es bei einem Jahr Inhalt Sekunden
  let known = new Map();
  const words = t => { const k = String(t || ''); if (!known.has(k)) known.set(k, split(k)); return known.get(k) };
  const split = t => new Set(String(t || '').toLowerCase().replace(/#\S+/g, ' ').match(/[\p{L}\p{N}]{3,}/gu) || []);
  // Anteil gemeinsamer Wörter, gemessen am kürzeren Text: ein Titel steckt oft in einer langen Caption
  const alike = (a, b) => { const x = words(a), y = words(b), n = Math.min(x.size, y.size); if (!n) return 0; let same = 0; for (const w of x) if (y.has(w)) same++; return same / n * (n < 2 ? .5 : 1) * (.9 + .1 * same / Math.max(x.size, y.size)) };
  const apart = (a, b) => a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : 99;

  // Passende Posts suchen. Jeder Post bekommt höchstens eine Zeile. sure: false heißt, bitte ansehen
  function match(list, posts, ch) {
    known = new Map();
    const out = list.map(e => ({ ...e, post: null, sure: true, near: [] })), taken = new Set();
    for (const e of out) { const p = e.ext && posts.find(p => String(p.ext?.[ch] ?? '') === e.ext); if (p) { e.post = p.id; taken.add(p.id) } }
    const pairs = [];
    for (const e of out) {
      if (e.post) continue;
      const near = [];
      for (const p of posts) {
        if (taken.has(p.id) || p.ext?.[ch]) continue;
        const same = Math.max(...[p.title, p.hook, p.caps?.[ch]?.title, p.caps?.[ch]?.text, p.caption].map(t => Math.max(alike(e.title, t), alike(e.text, t)))), days = apart(e.date, p.date);
        const score = same + (days <= 1 ? .5 : days <= 3 ? .2 : 0) + (p.channels?.includes(ch) ? .1 : 0);
        if (score >= .55) near.push({ id: p.id, score });
        if (same >= .75 && days <= 14 || same >= .5 && days <= 1) pairs.push({ e, p, score, sure: true });
        else if (same >= .75) pairs.push({ e, p, score, sure: false });
        // Nur derselbe Tag, aber ein anderer Text: nicht zuordnen, nur zum Ansehen anbieten
        else if (days <= 1 && p.status === 'live' && p.channels?.includes(ch)) e.sure = false;
      }
      e.near = near.sort((a, b) => b.score - a.score).slice(0, 6).map(x => x.id);
    }
    for (const x of pairs.sort((a, b) => b.sure - a.sure || b.score - a.score)) if (!x.e.post && !taken.has(x.p.id)) { x.e.post = x.p.id; x.e.sure = x.sure; taken.add(x.p.id) }
    // Ist der einzige Kandidat vom selben Tag schon sicher vergeben, gibt es nichts mehr zu klären
    for (const e of out) { e.near = e.near.filter(id => id === e.post || !taken.has(id)); if (!e.post && !e.near.length) e.sure = true }
    known = new Map();
    return out;
  }

  return { FIELDS: Object.keys(FIELDS), NUMBERS, table, columns, number, when, channel, entries, match };
})();
