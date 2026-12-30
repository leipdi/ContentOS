import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-'));
const LOG = path.join(await tmp(), 'log'); process.env.CONTENTOS_CLAUDE = path.join(here, 'falsches-claude.js'); process.env.FAKE_LOG = LOG; process.env.CONTENTOS_DESKTOP = await tmp(); process.env.ANTHROPIC_API_KEY = 'soll-nicht-ankommen';
const { Store } = await import('../src/store.js'), { Merge, Days, Edit } = await import('../src/shared.js'), { sweep } = await import('../src/claude.js'), { createServer } = await import('../src/server.js'), { handle, TOOLS } = await import('../src/mcp.js'), { ask, agent } = await import('../src/claude.js');
const Import = vm.runInNewContext(await fs.readFile(path.join(here, '../app/import.js'), 'utf8') + ';Import');
const Asks = vm.runInNewContext((await fs.readFile(path.join(here, '../app/kommentare.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Asks');
const Gaps = vm.runInNewContext((await fs.readFile(path.join(here, '../app/luecken.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Gaps');
const Check = vm.runInNewContext((await fs.readFile(path.join(here, '../app/skriptcheck.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Check');
const Deals = vm.runInNewContext((await fs.readFile(path.join(here, '../app/kooperationen.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Deals');
const Patterns = vm.runInNewContext((await fs.readFile(path.join(here, '../app/muster.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Patterns');
const Kit = vm.runInNewContext((await fs.readFile(path.join(here, '../app/mediakit.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Kit', { TextEncoder, Uint8Array });
const Klar = new Function(await fs.readFile(path.join(here, '../app/stimme.js'), 'utf8').then(t => t.split('/* ---------- Im Schnitt')[0]) + ';return Klar')();
const Blick = vm.runInNewContext(await fs.readFile(path.join(here, '../app/blick.js'), 'utf8') + ';Blick');
const Starts = vm.runInNewContext((await fs.readFile(path.join(here, '../app/anfaenge.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Starts');
const log = async () => (await fs.readFile(LOG, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(JSON.parse);
const call = async (s, name, args = {}) => { const r = (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, s)).result; return r.isError ? { fehler: r.content[0].text } : JSON.parse(r.content[0].text) };
const raw = (port, o) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, ...o }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => ok({ code: x.statusCode, body: b, headers: x.headers })) }); r.on('error', no); r.end(o.data) });

test('Speicher: schreiben, lesen, Papierkorb, kaputte Dateien, gleichzeitige Zugriffe', async () => {
  const s = new Store(await tmp()); await s.set('posts', 'a', { title: 'Ä' }); assert.deepEqual(await s.get('posts', 'a'), { title: 'Ä', id: 'a', v: 1 });
  for (const id of ['../x', 'a/b', '.', 'con', 'NUL.txt', '', 'a:b']) await assert.rejects(s.set('posts', id, {}), { code: 'invalid_argument' }); await assert.rejects(s.all('../posts'), { code: 'invalid_argument' });
  await fs.writeFile(path.join(s.dir, 'posts', 'kaputt.json'), '{"halb'); assert.deepEqual(Object.keys(await s.all('posts')), ['a']);
  await Promise.all([...Array(40)].map((_, i) => s.set('posts', 'a', { n: i, text: 'x'.repeat(5000) }))); assert.equal((await s.get('posts', 'a')).text.length, 5000); assert.ok(!(await fs.readdir(path.join(s.dir, 'posts'))).some(f => f.endsWith('.tmp')));
  await s.del('posts', 'a'); await s.del('posts', 'a'); assert.equal(await s.get('posts', 'a'), null); assert.equal((await fs.readdir(path.join(s.dir, 'papierkorb'))).length, 1);
});
test('Zusammenführen: nur geänderte Felder, Konflikte werden gemeldet', () => {
  const J = x => JSON.parse(JSON.stringify(x)), alt = { id: 'a', v: 1, title: 'Alt', caption: '', date: '2026-01-01' };
  const c = J(Merge.diff(alt, { id: 'a', v: 1, title: 'Neu', caption: '' }));
  assert.deepEqual(c, { set: { title: 'Neu' }, drop: ['date'], from: { title: 'Alt', date: '2026-01-01' } });
  assert.deepEqual(J(Merge.apply({ ...alt, v: 2, caption: 'von Claude' }, c)), { doc: { id: 'a', v: 2, title: 'Neu', caption: 'von Claude' }, conflicts: [] });
  const streit = { ...alt, title: 'Claude' };
  assert.deepEqual(J(Merge.apply(streit, c)).conflicts, [{ field: 'title', other: 'Claude' }]); assert.equal(Merge.apply(streit, c).doc.title, 'Neu'); assert.equal(Merge.apply(streit, c, true).doc.title, 'Claude');
  assert.equal(Merge.apply({ ...alt, title: 'Neu' }, c).conflicts.length, 0, 'zweimal dieselbe Änderung ist kein Konflikt');
  const B = (a, b) => ({ beats: [{ k: 'Hook', x: a }, { k: 'Ende', x: b }] }), skript = J(Merge.apply(B('von Claude', ''), J(Merge.diff(B('', ''), B('', 'von mir'))))); assert.deepEqual(skript, { doc: B('von Claude', 'von mir'), conflicts: [] }, 'zwei Abschnitte desselben Skripts sind kein Konflikt');
  const tippt = B('', 'von mir und mehr'); assert.deepEqual(J(Merge.adopt(tippt, [B('', 'von mir')], B('von Claude', 'von mir'))), ['beats']); assert.deepEqual(J(tippt), B('von Claude', 'von mir und mehr'));
  const offen = { ...alt, title: 'getippt' }; assert.deepEqual(J(Merge.adopt(offen, [alt], { ...alt, v: 5, title: 'X', caption: 'Y' })), ['caption']); assert.deepEqual(offen, { ...alt, v: 5, title: 'getippt', caption: 'Y' });
});
test('Zahlen aus Dateien: Exporte lesen, Spalten erkennen, Posts zuordnen', () => {
  const J = x => JSON.parse(JSON.stringify(x)), today = new Date(2026, 11, 20), lies = (text, ch) => { const t = Import.table(text); return J(Import.entries(t, Import.columns(t.head), ch || Import.channel(t.head, t.rows), today)) };
  assert.deepEqual(['1.234', '1,234', '1.234.567', '12,5 %', '1.2K', '3,4 Tsd.', '0:01:05', '', '--', 'n/a', '1,234.5'].map(Import.number), [1234, 1234, 1234567, 12.5, 1200, 3400, 65, null, null, null, 1234.5]);
  const tag = (v, o) => { const w = Import.when(v, { today, ...o }); return w && `${w.date} ${w.time}`.trim() };
  assert.deepEqual(['2026-09-03 18:05', '03.09.2026', '09/03/2026 6:05 PM', 'Sep 3, 2026', '3. März 2026', 'December 24', 'Quatsch', '31.02.2026'].map(v => tag(v)), ['2026-09-03 18:05', '2026-09-03', '2026-09-03 18:05', '2026-09-03', '2026-03-03', '2025-12-24', null, null]);
  assert.equal(tag('03/09/2026', { dayFirst: true }), '2026-09-03');
  // Meta: kalifornische Zeit, Zeilenumbruch in der Caption, Zeitraum-Spalte „Date“ ist nicht das Datum des Posts
  const [ig] = lies('\uFEFF"Post ID","Account username","Description","Duration (sec)","Publish time","Permalink","Post type","Date","Views","Reach","Likes","Shares","Follows","Comments","Saves"\n"178","ich","Das macht jeder falsch,\n""wirklich"" #tipp","31","09/03/2026 10:30","https://www.instagram.com/reel/AbC/","IG reel","Lifetime","12,345","9000","300","41","5","12","77"\n');
  assert.deepEqual([ig.ext, ig.title, ig.m], ['178', 'Das macht jeder falsch,', { views: 12345, reach: 9000, likes: 300, comments: 12, shares: 41, saves: 77 }]);
  assert.equal(new Date(`${ig.date}T${ig.time}`).toISOString(), '2026-09-03T17:30:00.000Z');
  // TikTok: „Time“ ist der Zeitpunkt des Downloads. YouTube: Summenzeile fällt weg, ein Video ohne Aufrufe bleibt
  assert.deepEqual(lies('Time,Video title,Video link,Post time,Total likes,Total comments,Total shares,Total views\n2026-12-20,Mein Clip,https://www.tiktok.com/@ich/video/99?x=1,2026-12-01,5,1,0,800'), [{ ext: '99', title: 'Mein Clip', text: 'Mein Clip', date: '2026-12-01', time: '', m: { views: 800, likes: 5, comments: 1, shares: 0 } }]);
  assert.deepEqual(lies('Inhalte;Videotitel;Veröffentlichungszeitpunkt des Videos;Aufrufe;Durchschnittliche Wiedergabedauer\nGesamt;;;1.500;0:00:20\nabc;Kurz;03.09.2026;1.500;0:00:21\ndef;Neu;04.09.2026;0;').map(e => [e.ext, e.date, e.m]), [['def', '2026-09-04', { views: 0 }], ['abc', '2026-09-03', { views: 1500, watch: 21 }]]);
  assert.equal(lies('Video title,Video views,Average watch time\nA,900,12.345')[0].m.watch, 12.3);
  // Zuordnen: bekannte Kennung vor Text und Datum, Unsicheres markiert, kein Post doppelt
  const posts = [{ id: 'a', title: 'Alt', ext: { tiktok: '1' }, date: '2026-01-01', channels: ['tiktok'] }, { id: 'b', title: 'Drei Fehler beim Schleifen', status: 'bereit', date: '2026-05-04', channels: ['tiktok'] }, { id: 'c', title: 'Ganz anders', status: 'live', date: '2026-06-01', channels: ['tiktok'] }];
  const e = (ext, title, date) => ({ ext, title, text: title, date, m: { views: 1 } });
  assert.deepEqual(J(Import.match([e('1', 'x', '2026-12-01'), e('2', 'Diese drei Fehler beim Schleifen macht jeder', '2026-05-05'), e('3', 'Drei Fehler beim Schleifen', '2026-05-05'), e('4', 'Etwas Neues hier', '2026-06-01'), e('5', 'Unbekannt', '2026-08-01')], posts, 'tiktok')).map(x => [x.post, x.sure]), [['a', true], [null, true], ['b', true], [null, false], [null, true]]);
});
test('Schreibweisen: berichtigte Wörter gelten auch beim nächsten Mal', async () => {
  const { Edit } = await import('../src/shared.js'), W = 'Die Holzleimer. sagen, (holzleimer) und Holz'.split(' ').map(w => ({ w }));
  assert.equal(Edit.spell(W, [['Holzleimer', 'HolzLeimer GmbH']]), 2); assert.equal(W.map(w => w.w).join(' '), 'Die HolzLeimer GmbH. sagen, (HolzLeimer GmbH) und Holz');
  assert.deepEqual([Edit.spellRule('Lein.', 'Leim.'), Edit.spellRule('Leim', 'Leim,'), Edit.spellRule('Leim', '…')].map(x => JSON.stringify(x)), ['["Lein","Leim"]', 'null', 'null']); assert.equal(Edit.spell(W, undefined), 0);
});
test('Speicher: gleichzeitige Änderungen aus zwei Prozessen gehen nicht verloren', async () => {
  const dir = await tmp(), s = new Store(dir); await s.set('posts', 'a', { n: 0, title: 'Alt' });
  const code = `import { Store } from ${JSON.stringify(new URL('../src/store.js', import.meta.url).href)}; const s = new Store(${JSON.stringify(dir)}); for (let i = 0; i < 25; i++) await s.change('posts', 'a', d => ({ ...d, n: d.n + 1 }))`;
  await Promise.all([1, 2].map(() => new Promise((ok, no) => spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'inherit' }).on('close', c => c ? no(Error('Prozess ' + c)) : ok()))));
  const d = await s.get('posts', 'a'); assert.equal(d.n, 50); assert.equal(d.v, 51); assert.deepEqual(await fs.readdir(path.join(dir, '.sperren')), []);
  // Eine Sperre aus einem abgestürzten Programm darf nicht ewig blockieren
  const l = path.join(dir, '.sperren', 'posts_a'); await fs.writeFile(l, ''); await fs.utimes(l, new Date(Date.now() - 60000), new Date(Date.now() - 60000)); await s.set('posts', 'a', { title: 'geht' });
});
test('Speicher: Teiländerung, ersetzte Fassung im Papierkorb', async () => {
  const s = new Store(await tmp()); await s.set('posts', 'a', { project: 'p', title: 'Alt', caption: '' }); await call(s, 'update_post', { id: 'a', caption: 'von Claude' });
  let r = await s.merge('posts', 'a', { set: { title: 'Neu' }, drop: [], from: { title: 'Alt' } }); assert.equal(r.doc.title, 'Neu'); assert.equal(r.doc.caption, 'von Claude'); assert.equal(r.conflicts.length, 0); assert.equal(r.doc.v, 3);
  r = await s.merge('posts', 'a', { set: { caption: 'von mir' }, drop: [], from: { caption: '' } }); assert.deepEqual(r.conflicts, [{ field: 'caption', other: 'von Claude' }]); assert.equal(r.doc.caption, 'von mir');
  const [t] = await fs.readdir(path.join(s.dir, 'papierkorb')); assert.equal(JSON.parse(await fs.readFile(path.join(s.dir, 'papierkorb', t), 'utf8')).caption, 'von Claude');
  await assert.rejects(s.merge('posts', 'weg', { set: {}, drop: [], from: {} }), { code: 'not_found' }); assert.equal((await s.merge('posts', 'neu', { set: { title: 'N' }, drop: [], from: {} }, { create: true })).doc.v, 1); await assert.rejects(s.merge('posts', 'a', { set: [] }), { code: 'invalid_argument' });
});
test('Kommentare: aufräumen, Fragen finden, gleiche zusammenfassen', () => {
  const lies = t => JSON.parse(JSON.stringify(Asks.parse(t))).map(x => [x.t, x.by, x.kind, x.n]);
  // So sieht es aus, wenn man bei YouTube und Instagram alles markiert und kopiert
  assert.deepEqual(lies('@holz-fan\nvor 2 Tagen (bearbeitet)\nWelches Öl nimmst du für den Tisch?\n12\nAntworten\n1 Antwort\nmax.muster\n3 Std.\nRichtig stark!\n5 „Gefällt mir“-Angaben\nAntworten\nWeitere Antworten ansehen (2)\nlisa_baut\n1 Wo.\nWelches Öl ist das auf dem Tisch\nAntworten'), [['Welches Öl nimmst du für den Tisch?', '@holz-fan', 'frage', 2], ['Richtig stark!', 'max.muster', '', 1]]);
  assert.deepEqual(['Mach mal ein Video über Leim', 'Teil 2 bitte', 'Wie cool ist das denn!', 'Was kostet das', 'Was kostet das ungefähr', 'echt?', 'Super erklärt, danke', 'How long does it dry?'].map(t => Asks.kind(t)), ['wunsch', 'wunsch', '', '', 'frage', '', '', 'frage']);
  assert.deepEqual(lies('@anna: Geht das auch mit Buche?\nGeht das auch mit Eiche?').map(x => [x[1], x[3]]), [['@anna', 1], ['', 1]], 'verschiedene Fragen bleiben getrennt'); assert.deepEqual(lies('\n 12 \nAntworten'), []);
});
test('Sicherung: Bilder sind dabei, beschädigte Dateien werden genannt', async () => {
  const s = new Store(await tmp()), bild = path.join(s.dir, 'assets', 'logo.png'); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', {}); await fs.writeFile(bild, 'bild'); await fs.writeFile(path.join(s.dir, 'posts', 'b.json'), '{"halb');
  await s.daily(); const [h] = await s.history(); assert.equal(h.fehlt, 1); assert.deepEqual(await s.broken(), ['posts/b.json']); await fs.rm(bild); await s.restore(h.file); assert.equal(await fs.readFile(bild, 'utf8'), 'bild'); assert.equal(await fs.readFile(path.join(s.dir, 'posts', 'b.json'), 'utf8'), '{"halb', 'die beschädigte Datei bleibt liegen');
});
test('Claude: der Arbeitsordner verschwindet nach dem Auftrag', async () => {
  const mine = async () => (await fs.readdir(os.tmpdir())).filter(f => /^contentos-\w{6}$/.test(f)).sort(), vorher = await mine(), s = new Store(await tmp());
  await ask({ prompt: 'x' }); await agent({ prompt: 'Hallo', dir: s.dir }); await assert.rejects(ask({ prompt: 'LIMIT' })); assert.deepEqual(await mine(), vorher);
  const t = await tmp(), alt = path.join(t, 'contentos-Ab12Cd'), video = path.join(t, 'contentos-tiktok-Ab12Cd'), neu = path.join(t, 'contentos-Ef34Gh'), fremd = path.join(t, 'contentos-projekt'); for (const d of [alt, video, neu, fremd]) await fs.mkdir(d); const z = new Date(Date.now() - 864e5); await fs.utimes(alt, z, z); await fs.utimes(video, z, z); await fs.utimes(fremd, z, z);
  await sweep(t); assert.deepEqual((await fs.readdir(t)).sort(), ['contentos-Ef34Gh', 'contentos-projekt']);
});
test('Verlauf: Tagesstand und Zurückholen', async () => {
  const s = new Store(await tmp()); await s.daily(); assert.equal((await s.history()).length, 0); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { title: 'alt' }); await s.daily(); await s.set('posts', 'a', { title: 'neu' }); await s.set('posts', 'b', {});
  const [h] = await s.history(); await s.restore(h.file); assert.equal((await s.get('posts', 'a')).title, 'alt'); assert.equal(await s.get('posts', 'b'), null); assert.equal((await s.history()).length, 2); await assert.rejects(s.restore('../posts/a.json'));
});
test('Lücken: Raster, Vorschlag und alte Posts', () => {
  const J = x => JSON.parse(JSON.stringify(x)), p = (id, pillar, format, views, date = '2026-01-01', o) => ({ id, pillar, format, views, date, live: true, ...o });
  const L = [p('a', 'X', 'test', 4000), p('b', 'X', 'test', 2000), p('c', 'X', 'drei', 1000), p('d', 'Y', 'drei', 1000, '2026-11-01'), { id: 'e', pillar: 'Y', format: 'drei', views: 0 }];
  const g = J(Gaps.grid(L, ['X', 'Y', 'Z'], ['test', 'drei'])); assert.deepEqual(g.rows[0], { f: 'test', n: 2, x: 2, cells: [{ t: 'X', n: 2, x: 2 }, { t: 'Y', n: 0, x: null }, { t: 'Z', n: 0, x: null }] }); assert.equal(g.rows[1].cells[1].n, 2);
  assert.deepEqual(g.tip, { f: 'test', x: 2, t: 'Z' }, 'das Thema mit den wenigsten Posts'); assert.equal(Gaps.grid(L.slice(0, 3), ['X', 'Y'], ['test']).tip, null, 'zu wenige Zahlen für einen Vorschlag');
  assert.deepEqual(J(Gaps.again(L, '2026-12-01')).map(x => x.id), ['a']); assert.deepEqual(J(Gaps.again([...L, { id: 'f', again: 'a' }], '2026-12-01')), [], 'nur einmal anbieten'); assert.deepEqual(J(Gaps.again(L, '2026-02-01')), []);
});
test('Server: Schutz vor fremden Seiten, Dateien, Ereignisse', async t => {
  const s = new Store(await tmp()), srv = await createServer({ store: s }), p = srv.address().port, host = `localhost:${p}`, H = { host, 'x-contentos': '1' }; t.after(() => { srv.closeAllConnections(); srv.close() });
  assert.equal(srv.address().address, '127.0.0.1');
  assert.equal((await raw(p, { path: '/', headers: { host: 'boese.example' } })).code, 403); assert.equal((await raw(p, { path: '/api/db/posts', headers: { host } })).code, 403); assert.equal((await raw(p, { path: '/api/db/posts', headers: { ...H, origin: 'https://boese.example' } })).code, 403); assert.equal((await raw(p, { method: 'POST', path: '/mcp', headers: { host, origin: 'null' }, data: '{}' })).code, 403);
  for (const u of ['/../package.json', '/%2e%2e/package.json', '/..%2fsrc%2fserver.js', '/_blob/..%2f..%2fx.png']) assert.equal((await raw(p, { path: u, headers: H })).code, 404, u);
  const i = await raw(p, { path: '/', headers: { host } }); assert.match(i.body, /local\.js/);
  const ev = new Promise(ok => http.get({ host: '127.0.0.1', port: p, path: '/api/events', headers: { host } }, r => r.on('data', d => /"c":"posts","ids":\[/.test(d) && (ok(true), r.destroy())))); await new Promise(r => setTimeout(r, 100));
  assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x-1', headers: H, data: '{"title":"T"}' })).code, 204); assert.equal(await ev, true); assert.equal(JSON.parse((await raw(p, { path: '/api/db/posts', headers: H })).body)['x-1'].title, 'T');
  const m = await raw(p, { method: 'PATCH', path: '/api/db/posts/x-1', headers: H, data: '{"set":{"caption":"C"},"drop":[],"from":{}}' }); assert.equal(m.code, 200); assert.equal(JSON.parse(m.body).doc.title, 'T'); assert.equal((await raw(p, { method: 'PATCH', path: '/api/db/posts/fehlt', headers: H, data: '{"set":{},"drop":[],"from":{}}' })).code, 404);
  assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x', headers: H, data: '[1]' })).code, 400); assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x', headers: H, data: '{' })).code, 400);
  const a = JSON.parse((await raw(p, { method: 'POST', path: '/api/assets', headers: { ...H, 'content-type': 'image/svg+xml' }, data: '<svg xmlns="http://www.w3.org/2000/svg"/>' })).body), b = await raw(p, { path: '/_blob/' + a.id, headers: { host } }); assert.equal(b.code, 200); assert.match(b.headers['content-security-policy'], /default-src 'none'/); assert.equal((await raw(p, { method: 'POST', path: '/api/assets', headers: { ...H, 'content-type': 'text/html' }, data: 'x' })).code, 415);
  const c = await raw(p, { method: 'POST', path: '/api/claude', headers: H, data: JSON.stringify({ prompt: 'ANMELDEFEHLER' }) }); assert.equal(c.code, 502); assert.equal(JSON.parse(c.body).code, 'claude_login'); assert.equal((await raw(p, { method: 'POST', path: '/api/claude', headers: H, data: '{"prompt":"LIMIT"}' })).code, 429);
});
test('Claude Code: Aufruf ohne Werkzeuge, ohne API-Schlüssel, abbrechbar', async () => {
  assert.equal((await ask({ prompt: 'hallo "; rm -rf / & %PATH%', images: [{ type: 'image/png', data: 'aGk=' }] })).text, 'Antwort mit Umlauten: äöüß'); let l = (await log()).at(-1); assert.equal(l.t, 'hallo "; rm -rf / & %PATH%'); assert.equal(l.images, 1); assert.equal(l.key, false); assert.equal(l.a[l.a.indexOf('--tools') + 1], ''); assert.ok(l.a.includes('--strict-mcp-config') && l.a.includes('--safe-mode') && !l.a.includes('--allowedTools'));
  await ask({ prompt: 'x', web: true }); l = (await log()).at(-1); assert.equal(l.a[l.a.indexOf('--tools') + 1], 'WebSearch'); await assert.rejects(ask({ prompt: ' ' }), { code: 'invalid_request' }); await assert.rejects(ask({ prompt: 'x', images: [{ type: 'image/svg+xml', data: '' }] }), { code: 'image_rejected' });
  const ac = new AbortController(); setTimeout(() => ac.abort(), 300); await assert.rejects(ask({ prompt: 'LANGSAM', signal: ac.signal }), { code: 'cancelled' }); await assert.rejects(ask({ prompt: 'LANGSAM', timeout: 300 }), { code: 'timeout' });
});
test('Assistent: nur ContentOS-Werkzeuge, Schritte, Stand davor für Rückgängig', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P', days: [1], channels: ['instagram'] }); const steps = [], r = await agent({ prompt: 'Plane die Woche', history: [{ me: true, t: 'Hallo' }], context: 'Seite: Heute', dir: s.dir, on: x => steps.push(x) });
  const l = (await log()).at(-1); assert.ok(!l.a.includes('--safe-mode')); assert.equal(l.a[l.a.indexOf('--tools') + 1], ''); assert.equal(l.a[l.a.indexOf('--allowedTools') + 1], 'mcp__contentos'); assert.ok(l.a.includes('--strict-mcp-config')); assert.match(l.t, /Person: Hallo/); assert.equal(l.key, false);
  assert.deepEqual(steps.map(x => x.name), ['overview', 'create_posts', 'update_post']); assert.equal(steps[1].n, 2); assert.equal(r.changes.length, 2); assert.ok(r.changes.every(c => c.c === 'posts' && c.before === null)); assert.equal((await s.list('posts')).length, 2); assert.match(r.text, /\(post:/);
});
test('MCP: Serien und Texte pro Kanal', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P', channels: ['instagram', 'youtube'] }); await call(s, 'save_project', { project: 'p', series: [{ name: 'Platz-Check', day: 4, format: 'test' }] });
  assert.equal((await call(s, 'get_project', {})).serien[0].tag, 'Donnerstag'); const id = (await call(s, 'create_posts', { posts: [{ title: 'Folge 1', series: 'platz-check', captions: [{ channel: 'youtube', title: 'T', text: 'Lang' }] }] })).angelegt[0].id, p = await s.get('posts', id);
  assert.equal(p.serie, (await s.get('projects', 'p')).series[0].id); assert.deepEqual(p.caps, { youtube: { title: 'T', text: 'Lang' } }); assert.match((await call(s, 'update_post', { id, series: 'Gibtsnicht' })).fehler, /Vorhanden: Platz-Check/); await call(s, 'update_post', { id, captions: [{ channel: 'youtube' }] }); assert.deepEqual((await s.get('posts', id)).caps, {});
});
test('MCP: ganzer Ablauf von Projekt bis Auswertung', async () => {
  const s = new Store(await tmp()); assert.match((await call(s, 'list_formats')).formate[0].id, /mythos/); assert.match((await call(s, 'get_project')).fehler, /noch kein Projekt/); assert.match((await call(s, 'save_project', {})).fehler, /Namen/);
  await call(s, 'save_project', { name: 'Werkstatt', goal: 2, days: [1, 4], channels: ['instagram'], pillars: [{ name: 'Holz' }, { name: 'Alltag' }] }); assert.match((await call(s, 'save_project', { name: 'x', channels: ['myspace'] })).fehler, /Unbekannter Kanal/);
  const r = await call(s, 'create_posts', { posts: [{ title: 'Eins', format: 'drei', hook: 'Drei Dinge', date: 'next' }, { title: 'Zwei', date: 'next', pillar: 'alltag', beats: [{ name: 'Hook', text: 'Los' }, { name: 'Ende', text: 'Fertig' }] }] }); const [a, b] = r.angelegt; assert.notEqual(a.datum, b.datum); for (const x of [a, b]) assert.ok(['Montag', 'Donnerstag'].includes(x.tag)); assert.equal(b.status, 'skript'); assert.equal(b.thema, 'Alltag'); assert.equal(b.hook, 'Los'); assert.equal((await s.get('posts', a.id)).beats[0].x, 'Drei Dinge'); assert.equal((await s.get('posts', a.id)).beats.length, 5);
  assert.match((await call(s, 'create_posts', { posts: [{ title: 'ok' }, { title: 'x', pillar: 'Nix' }] })).fehler, /gibt es in Werkstatt nicht/); assert.equal((await call(s, 'list_posts')).anzahl, 2, 'bei Fehlern wird nichts halb angelegt');
  for (const x of [{ date: '2026-02-30' }, { date: 'morgen' }, { time: '25:00' }, { status: 'fertig' }, { quatsch: 1 }, { beats: [{ name: 'x' }] }]) assert.ok((await call(s, 'update_post', { id: a.id, ...x })).fehler, JSON.stringify(x));
  const u = (await call(s, 'update_post', { id: a.id, status: 'live' })).gespeichert; assert.equal(u.titel, 'Eins'); assert.equal(u.skript.length, 5); const o = await call(s, 'overview'); assert.equal(o.projekte[0].diese_woche_gepostet, 1);
  await call(s, 'log_results', { post: a.id, channel: 'instagram', views: 900, followers: 120 }); assert.equal((await call(s, 'results')).posts[0].zahlen.instagram.views, 900); assert.equal((await call(s, 'results')).follower[0].follower, 120); await call(s, 'add_learning', { text: 'Zahlen im Hook helfen' }); const g = await call(s, 'get_project'); assert.equal(g.erkenntnisse[0].t, 'Zahlen im Hook helfen'); assert.equal(g.staerkste_posts[0].aufrufe, 900);
  await Promise.all([...Array(20)].map((_, i) => call(s, 'add_learning', { text: 'n' + i }))); assert.equal((await s.list('projects'))[0].learn.length, 21, 'gleichzeitige Änderungen gehen nicht verloren');
  await call(s, 'save_project', { name: 'Zweites' }); assert.match((await call(s, 'results')).fehler, /Welches Projekt/); assert.match((await call(s, 'add_inspiration', { project: 'Zweites', idea: 'x', url: 'javascript:alert(1)' })).fehler, /ungültig/); assert.ok(!TOOLS.some(t => /delete|publish/.test(t.name)));
});
test('MCP: eine Notiz im ersten Abschnitt überlebt einen neuen Hook, leere Namen und Erkenntnisse gibt es nicht', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { project: 'p', hook: '', beats: [{ k: 'Notiz', x: 'Meine Notiz' }] }); await s.set('posts', 'b', { project: 'p', hook: 'Alt', beats: [{ k: 'Hook', x: 'Alt' }] });
  for (const id of ['a', 'b']) await call(s, 'update_post', { id, hook: 'Neu' }); assert.deepEqual([(await s.get('posts', 'a')).hook, (await s.get('posts', 'a')).beats[0].x, (await s.get('posts', 'b')).beats[0].x], ['Neu', 'Meine Notiz', 'Neu']);
  assert.match((await call(s, 'save_project', { project: 'p', name: ' ' })).fehler, /leer/); assert.match((await call(s, 'add_learning', { text: ' ' })).fehler, /leer/); assert.equal((await s.get('projects', 'p')).name, 'P');
});
test('Skript-Check: Hinweise mit Stelle im Text, eigenes Tempo', () => {
  const lies = (x, o) => JSON.parse(JSON.stringify(Check.script([{ x, s: 0, ...o }]))).map(f => [x.slice(f.from, f.to), f.t.split(/[.:]/)[0]]);
  assert.deepEqual(lies('Das ist eigentlich gut. Aufgrund der Übergröße passt es [Maß].'), [['eigentlich', '„eigentlich“ kannst du meistens streichen'], ['Aufgrund', '„Aufgrund“ sagt kaum jemand'], ['[Maß]', 'Hier fehlt noch etwas']]);
  assert.deepEqual(lies('Kurz. ' + 'wort '.repeat(19).trim() + '. Ende.'), [['wort '.repeat(19).trim(), '19 Wörter in einem Satz']]);
  assert.deepEqual(lies('Das kostet 1.500 Euro, z. B. im Laden, und hält zehn Jahre. ' + 'Drei kurze Wörter. '.repeat(8)), []); assert.deepEqual(lies('Soweit, sowieso, mannhaft'), [], 'nur ganze Wörter');
  assert.deepEqual(lies('Man nimmt Leim, dann wartet man.').map(x => x[0]), ['Man']); assert.equal(lies('wort '.repeat(17), { s: 3 })[0][1], 'Dauert etwa 7 statt 3 Sekunden');
  // 40 Wörter zu 0,2 s mit 0,05 s Abstand und einer langen Pause, die nicht zählt
  const words = [...Array(40)].map((_, i) => ({ s: 0, a: i * .25 + (i > 20 ? 3 : 0), b: i * .25 + .2 + (i > 20 ? 3 : 0) })); assert.ok(Math.abs(Check.pace([{ words }]).v - 4) < .15); assert.ok(Math.abs(Check.pace([{ words, speed: 1.2 }]).v - 4.9) < .15); assert.equal(Check.pace([{ words: words.slice(0, 9) }]).v, 2.5); assert.equal(Check.pace([]).videos, 0);
});
test('Schnitt: Regeln für Wörter, Aussetzer und Grafiken', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), W = t => { let x = 0; return t.split(' ').map(w => ({ w, s: 0, a: x, b: +((x += .4) - .05).toFixed(2) })) }, id = () => 'g', mk = t => { const words = W(t); return { words, segs: [{ s: 0, a: 0, b: words.at(-1).b + 1, on: true }], cuts: [], ov: [], E: {} } };
  const e = mk('Ich habe, äh, ich habe 30 Tage lang getestet. Erstens: Fang einfach an. Das ist ein Unterschied und das ist gut.');
  assert.deepEqual(J(Edit.fillers(e.words)), [[2, 2]]); assert.deepEqual(J(Edit.repeats(e.words)), [[0, 2]]); assert.deepEqual(J(Edit.repeats(W('Nein, nein, das geht so nicht. Ich gehe heute und morgen.'))), []);
  const l0 = Edit.length(e.segs); Edit.setWords(e, 0, 2, false); assert.ok(Edit.length(e.segs) < l0 - 1); assert.equal(Edit.kept(e.segs, e.words[1]), false); assert.equal(Edit.kept(e.segs, e.words[3]), true);
  Edit.setWords(e, 0, 2, true); assert.equal(e.segs.filter(g => g.on).length, 1, 'nach dem Zurückholen wieder ein Stück'); assert.ok([0, 1, 2].every(i => Edit.kept(e.segs, e.words[i])));
  const r = Edit.direct(e, { remove: [[0, 2], [90, 95]], strong: [5], style: 'kino', graphics: [{ at: 5, tpl: 'zahl', v: { num: '30', unit: 'Tage' } }, { at: 6, tpl: 'hook', v: {} }, { at: 1, tpl: 'zahl', v: {} }, { at: 9, tpl: 'bild', v: {} }, { at: 9, tpl: 'gibtsnicht', v: {} }] }, { GFX, STYLES, id });
  assert.equal(r.edit.ov.length, 1); assert.equal(r.log.length, 5); assert.equal(r.edit.E.capStyle, 'fein'); assert.equal(e.ov.length, 0, 'Original bleibt unberührt'); assert.match(Edit.transcript(r.edit), /~Ich\[0\] habe,\[1\] äh,\[2\]~ ich\[3\]/);
  assert.equal(Edit.direct(e, { turn: 'schwenk' }, { GFX, STYLES, id }).edit.E.turn, 'schwenk'); const bad = Edit.direct(e, { turn: 'salto' }, { GFX, STYLES, id }); assert.ok(!bad.edit.E?.turn); assert.match(bad.log[0], /salto/);
  // Zu kurz zum Lesen wird länger, dicht aufeinander wird die frühere Grafik kürzer statt die zweite zu verlieren
  const W2 = Array.from({ length: 20 }, (_, i) => ({ w: 'Wort', s: 0, a: i, b: i + .8 })), e2 = { words: W2, segs: [{ s: 0, a: 0, b: 20, on: true }], ov: [], cuts: [], E: {} }, h = (at, d, text) => ({ at, d, tpl: 'hook', v: { text } });
  assert.deepEqual(J(Edit.direct(e2, { graphics: [h(1, 5, 'Eins'), h(4, 3, 'Zwei')] }, { GFX, STYLES, id }).edit.ov.map(o => [o.t, o.d])), [[.9, 2.9], [3.9, 3]]); assert.ok(Edit.direct(e2, { graphics: [h(1, 1, 'Das hier sind ganz schön viele Wörter für eine Sekunde')] }, { GFX, STYLES, id }).edit.ov[0].d > 3);
  const all = Edit.direct(e, { remove: [[0, e.words.length - 1]] }, { GFX, STYLES, id }); assert.ok(all.edit.segs.some(g => g.on), 'nie alles löschen');
});
// Gesprochener Text mit Zeiten: jedes Wort 0,4 Sekunden, nach „/“ zwei Sekunden Pause
const spoken = t => { let at = 0; const out = []; for (const w of t.split(/\s+/)) { if (w === '/') { at += 2; continue } out.push({ w, s: 0, a: +at.toFixed(2), b: +(at + .35).toFixed(2) }); at += .4 } return out };
const fill = n => Array.from({ length: n }, (_, i) => `Der Leim braucht hier etwas Ruhe${i % 2 ? '' : ' und Druck'}.`).join(' ');
test('Kurze Videos aus einem langen: ganze Sätze, keine losen Anfänge, eigener Schnitt', async () => {
  const words = spoken(`Hallo zusammen. / Warum hält Leim manchmal nicht? ${fill(9)} / Und das war es dazu. ${fill(3)} / Der größte Fehler ist zu viel Leim. ${fill(10)} Deshalb nimm immer weniger. / Tschüss.`), len = words.at(-1).b + 1, segs = [{ s: 0, a: 0, b: len, on: true }], ed = { files: [['x.mp4', 1]], durs: [len], segs, cuts: [], words, ov: [{ id: 'g', tpl: 'hook', s: 0, t: words[4].a, d: 2, v: {} }], E: { hook: true, hookText: 'Alt' }, heard: true, rev: '1' };
  const L = Edit.clips(words, segs), say = c => words.slice(c.i, c.j + 1).map(w => w.w).join(' '); assert.equal(L.length, 2);
  assert.match(say(L[0]), /^Warum hält .*\.$/); assert.equal(L[0].why, 'Beginnt mit einer Frage'); assert.match(say(L[1]), /^Der größte Fehler .* Deshalb nimm immer weniger\.$/);
  for (const c of L) { const { sec } = Edit.clipInfo(words, segs, c); assert.ok(sec >= 20 && sec <= 60, String(sec)) }
  const U = Edit.units(words, segs); assert.equal(Edit.moveClip(U, words, { i: 0, j: 1 }, 'a', -1), null); assert.equal(Edit.moveClip(U, words, { i: 0, j: 1 }, 'a', 1), null); assert.deepEqual({ ...Edit.moveClip(U, words, L[0], 'a', 1) }, { i: U[2].i, j: L[0].j });
  let n = 0; const e = Edit.clip(ed, L[0].i, L[0].j, { id: () => 'n' + n++, from: 'lang', hook: 'Neu' }), on = e.segs.filter(g => g.on);
  assert.equal(on.length, 1); assert.ok(on[0].a <= words[L[0].i].a && on[0].b >= words[L[0].j].b && on[0].b <= words[L[0].j + 1].a); assert.deepEqual([e.from, e.E.hook, e.E.hookText, e.ov.length, ed.segs.length], ['lang', false, 'Neu', 1, 1]);
  // Pausen neu berechnen darf den Rest des Videos nicht zurückholen
  assert.equal(Edit.applyCuts(segs, e.cuts).filter(g => g.on).length, 1);
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'lang', { project: 'p', title: 'Lang', channels: ['youtube'], deal: 'x', edit: ed });
  const r = await call(s, 'make_clips', { id: 'lang', clips: [{ from: L[0].i, to: L[0].j, title: 'Leim hält nicht' }] }), p = await s.get('posts', r.angelegt[0].id); assert.deepEqual([p.title, p.status, p.hook, p.edit.from, p.channels[0], p.deal], ['Leim hält nicht', 'dreh', 'Warum hält Leim manchmal nicht?', 'lang', 'youtube', 'x']);
  assert.match((await call(s, 'make_clips', { id: 'lang', clips: [{ from: 5, to: 9999, title: 'X' }] })).fehler, /gibt es nicht/); assert.equal((await s.list('posts')).length, 2);
});
test('MCP: Schnitt lesen und ändern', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'leer', { project: 'p', title: 'L' }); assert.match((await call(s, 'get_edit', { id: 'leer' })).fehler, /noch keinen Schnitt/);
  const words = 'Das dauert nur fünf Minuten am Tag.'.split(' ').map((w, i) => ({ w, s: 0, a: i, b: i + .8 })); await s.set('posts', 'a', { project: 'p', title: 'A', edit: { files: [['x.mp4', 1]], segs: [{ s: 0, a: 0, b: 8, on: true }], cuts: [], ov: [], words, E: {}, heard: true, rev: '1' } });
  const g = await call(s, 'get_edit', { id: 'a' }); assert.match(g.transkript, /fünf\[3\]/); assert.ok(g.vorlagen.some(x => x.startsWith('zahl')) && !g.vorlagen.some(x => x.startsWith('bild')));
  const r = await call(s, 'edit_video', { id: 'a', remove: [[5, 6]], strong: [4], fix: [{ i: 3, w: '5' }], graphics: [{ at: 3, tpl: 'zahl', mode: 'voll', v: { num: '5', unit: 'Minuten' } }] }); assert.ok(r.gespeichert.laenge_sekunden < 7); assert.equal(r.gespeichert.grafiken[0].felder.num, '5');
  const e = (await s.get('posts', 'a')).edit; assert.notEqual(e.rev, '1'); assert.equal(e.words[3].w, '5'); assert.equal(e.words[4].k, 1); assert.match((await call(s, 'edit_video', { id: 'a', graphics: [{ at: 3, tpl: 'zahl', v: { num: 5 } }] })).fehler, /string erwartet/);
  assert.ok(!JSON.stringify((await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, s)).result).includes('"free"'));
});
test('Kooperationen: Kennzeichnung in Text und Video, Fristen, Geld', () => {
  const J = x => JSON.parse(JSON.stringify(x)), pr = { deals: [{ id: 'a', role: 'haupt', state: 'zugesagt', due: '2026-06-05', fee: 300 }, { id: 'b', role: 'neben', state: 'geliefert', fee: 150 }, { id: 'c', state: 'zugesagt', due: '2026-07-30' }] };
  assert.equal(Deals.label({}, pr), null); assert.deepEqual(['a', 'b', 'weg'].map(deal => J(Deals.label({ deal }, pr)).sec), [null, 5, null]);
  assert.deepEqual(['Werbung | Neu', '✨ Anzeige: Neu', 'WERBUNG', 'Neu, Werbung', '#werbung Neu', 'Werbungen', 'ad Neu', ''].map(Deals.marked), [true, true, true, false, false, false, false, false]);
  const p = { deal: 'a', caption: 'Neu', caps: { tiktok: { text: 'Kurz' }, youtube: { title: 'Nur Titel' }, x: { text: 'Anzeige Kurz' } } }; assert.deepEqual(J(Deals.missing(p)), ['', 'tiktok']);
  Deals.mark(p); assert.deepEqual([p.caption, p.caps.tiktok.text, p.caps.x.text, J(p.caps.youtube)], ['Werbung | Neu', 'Werbung | Kurz', 'Anzeige Kurz', { title: 'Nur Titel' }]); assert.deepEqual(J(Deals.missing(p)), []); assert.deepEqual(J(Deals.missing({ caption: 'Neu' })), []);
  assert.deepEqual(J(Deals.open(pr.deals, '2026-06-01')).map(d => d.id), ['a']); assert.deepEqual(J(Deals.order([...pr.deals, { id: 'x', state: 'fertig' }, { id: 'y', state: 'offen' }])).map(d => d.id), ['a', 'c', 'b', 'y', 'x']); assert.deepEqual(J(Deals.money(pr.deals)), { open: 150, soon: 300, paid: 0 });
});
test('Wort nach einer Pause löschen: vom Vorlauf bleibt kein einzelnes Bild stehen', async () => {
  const { Edit } = await import('../src/shared.js'), w = (t, a, b) => ({ w: t, s: 0, a, b });
  const e = { words: [w('Fertig.', 0, 1), w('Dreh', 2, 2.3), w('dich,', 2.3, 2.6), w('dreh', 2.65, 2.9), w('dich', 2.9, 3.2)], segs: [{ s: 0, a: 0, b: 1.14, on: true }, { s: 0, a: 1.14, b: 1.88, on: false }, { s: 0, a: 1.88, b: 3.4, on: true }], cuts: [] };
  Edit.setWords(e, 1, 2, false); const on = e.segs.filter(g => g.on); assert.equal(on.length, 2, JSON.stringify(on)); assert.equal(on[0].b, 1.14); assert.ok(on[1].a > 2.55 && on[1].a <= 2.65);
  Edit.setWords(e, 1, 2, true); assert.ok(e.words.every(x => Edit.kept(e.segs, x)));
});
test('Video aus Grafiken: ein Hook aus zwei Sätzen steht nicht doppelt da', async () => {
  const { Film, GFX } = await import('../src/shared.js'); let n = 0; const id = () => 'h' + n++, hook = 'Dein Video ist zu dunkel. Und das liegt nicht am Handy.', texts = p => [...Film.auto(p, GFX, id).map(s => s.v.text)];
  assert.deepEqual(texts({ hook, beats: [{ x: hook }, { x: 'Dreh dich zum Fenster.' }] }), ['Dein Video ist zu dunkel.', 'Und das liegt nicht am Handy', 'Dreh dich zum Fenster']);
  assert.deepEqual(texts({ hook, beats: [{ x: hook + ' Das Licht fehlt.' }] }), ['Dein Video ist zu dunkel.', 'Und das liegt nicht am Handy', 'Das Licht fehlt']);
  assert.deepEqual(texts({ hook: 'Licht', beats: [{ x: 'Lichter an.' }] }), ['Licht', 'Lichter an']);
  assert.equal(Film.auto({ hook: 'Test', beats: [{ x: 'Kosten: 5 Euro.' }] }, GFX, id)[1].v.text, 'Kosten');
});
test('Video aus Grafiken: aus dem Skript bauen, prüfen, an die Stimme anpassen', async () => {
  const { Film, GFX } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)); let n = 0; const id = () => 's' + n++;
  const p = { hook: 'Drei Fehler beim Filmen', beats: [{ k: 'Hook', x: 'Drei Fehler beim Filmen.' }, { k: 'Erstens', x: 'Zu wenig Licht. Ein Mikrofon für 30 Euro reicht.' }, { k: 'Zweitens', x: 'Schlechter Ton.' }, { k: 'Drittens', x: 'Zu langes Intro. Die meisten entscheiden in den ersten drei Sekunden, ob sie bleiben, und wenn du dann noch erklärst, wer du bist, sind sie weg.' }, { k: 'Frage', x: 'Was machst du? [Name einsetzen]' }] };
  const S = Film.auto(p, GFX, id, { text: 'Folge für mehr', sub: '@x' }); assert.deepEqual(J(S.map(s => s.tpl)), ['hook', 'punkt', 'zahl', 'punkt', 'punkt', 'hook', 'hook', 'hook', 'liste', 'ende']); assert.deepEqual(J([S[2].v.num, S[2].v.unit]), ['30', 'Euro']); assert.equal(S[8].v.items.split('\n').length, 3); assert.ok(!JSON.stringify(S).includes('[Name')); assert.equal(new Set(S.map(s => s.id)).size, S.length);
  const say = (t, d) => ({ tpl: 'hook', v: { text: t }, d }), mute = d => ({ tpl: 'ende', v: { text: 'Folge' }, d }), at = L => J(Film.plan(L).map(x => +x.at.toFixed(1))), T = [0.5, 1, 4.12, 4.6, 9.12].map(a => ({ a, b: a + .4 }));
  assert.deepEqual(at(Film.sync([say('Eins zwei', 2), say('Drei vier', 2), say('fünf', 2), mute(3)], T)), [0, 4, 9, 10]); assert.deepEqual(at(Film.sync([mute(1), say('Eins zwei', 3), mute(1), say('Drei vier fünf', 2)], T)), [0, 1, 3, 4]); assert.equal(Film.sync([say('Eins', 2)], T), null); assert.equal(Film.sync([mute(2)], []), null);
  const form = s => { const g = Film.shape(s); return g && [g.tpl, ...Object.values(g.v)] };
  assert.deepEqual(J([form('7 von 10 Menschen schauen ohne Ton.'), form('Meine Aufrufe stiegen von 120 auf 1.500 Aufrufe.'), form('Du brauchst nur drei Dinge: ein Stativ, ein Mikrofon und gutes Licht.'), form('Nicht die Kamera entscheidet, sondern das Licht.'), form('„Fertig ist besser als perfekt.“')]), [['anteil', '7', '10', 'Menschen schauen ohne Ton'], ['balken', 'Aufrufe', 'Vorher 120\nNachher 1.500', ''], ['liste', 'Du brauchst nur drei Dinge', 'Ein Stativ\nEin Mikrofon\nGutes Licht'], ['mythos', 'Die Kamera entscheidet', 'Das Licht'], ['zitat', 'Fertig ist besser als perfekt.', '']]);
  const F2 = Film.auto({ hook: 'Test', beats: [{ x: 'Test. Du brauchst drei Dinge: Licht, Ton und Ruhe. 7 von 10 schauen ohne Ton.' }] }, GFX, id); assert.deepEqual(J(F2.map(s => s.tpl)), ['hook', 'liste', 'anteil']); assert.equal(F2[2].v.of, '10'); assert.equal(Film.spoken(F2[1]), 'Du brauchst drei Dinge: Licht, Ton und Ruhe.');
  for (const s of ['Ich war von Anfang an dabei.', 'Merk dir: Ton schlägt Bild, immer und überall in jedem einzelnen Video.', 'Nicht schlecht, oder?', 'Es sind 3 von 2 Seiten.', 'Um 10:30 Uhr, 11 Uhr und 12 Uhr.', 'Geöffnet von 9 bis 12.']) assert.equal(Film.shape(s), null, s);
  assert.ok(S.every(s => s.d >= 2 && s.d <= 9)); assert.ok(Math.abs(Film.total(Film.fit(S, 20)) - 20) < .2); assert.ok(Film.fit(S, 1).every(s => s.d >= 1)); assert.deepEqual(J(Film.auto({}, GFX, id)), []);
  const L = Film.plan(S); assert.equal(Film.at(L, 0), 0); assert.equal(Film.at(L, L[3].at + .01), 3); assert.equal(Film.at(L, 999), S.length - 1);
  const r = Film.direct({ scenes: S, feel: 'weich' }, { format: '3:2', scenes: [{ tpl: 'quatsch', v: {} }, { tpl: 'symbol', v: { form: 'Einhorn', text: 'T' }, d: 99, bg: 'rot' }, { tpl: 'bild', v: {} }] }, { GFX, id }); assert.equal(r.log.length, 3); assert.equal(r.film.feel, 'weich'); assert.deepEqual(J([r.film.scenes.length, r.film.scenes[0].v.form, r.film.scenes[0].d, r.film.scenes[0].bg]), [1, 'Idee', 15, 'main']);
  assert.equal(Film.direct({ scenes: S }, { scenes: [{ tpl: 'quatsch' }] }, { GFX, id }).film.scenes.length, S.length, 'ein leerer Auftrag löscht nichts');
});
test('MCP: Video aus Grafiken lesen und bauen', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { project: 'p', title: 'A', beats: [{ k: 'Hook', x: 'Los geht es' }] });
  const g = await call(s, 'graphics_video', { id: 'a' }); assert.deepEqual(g.szenen, []); assert.ok(g.vorlagen.some(x => x.startsWith('plakat'))); assert.match((await call(s, 'graphics_video', { id: 'a', scenes: [{ tpl: 'nix', v: {} }] })).fehler, /gibt es nicht/);
  const r = await call(s, 'graphics_video', { id: 'a', feel: 'knall', scenes: [{ tpl: 'plakat', v: { text: 'Los\ngeht\nes' }, d: 2.5 }, { tpl: 'ende', v: { text: 'Bis bald' }, bg: 'accent' }] }); assert.equal(r.gespeichert.laenge_sekunden, 5.4); const f = (await s.get('posts', 'a')).film; assert.equal(f.on, true); assert.equal(f.feel, 'knall'); assert.equal(f.scenes[1].bg, 'accent');
  await call(s, 'graphics_video', { id: 'a', trans: 'kreis' }); assert.equal((await s.get('posts', 'a')).film.scenes.length, 2); assert.match((await call(s, 'graphics_video', { id: 'a', scenes: [{ tpl: 'plakat', v: { text: 3 } }] })).fehler, /string erwartet/);
});

test('Muster: echter Unterschied, Zufall und zu wenige Posts werden auseinandergehalten', () => {
  const mk = (n, base, o) => Array.from({ length: n }, (_, i) => ({ views: base + i * 37, hook: 'Das hier ist ein ganz normaler Satz mit Text', time: '12:00', wd: 2, kar: false, serie: false, sec: 40, ...o })), get = (L, id) => Patterns.find(L).find(r => r.id === id);
  const L = [...mk(8, 3000, { hook: 'Warum hält das eigentlich nicht so richtig gut?' }), ...mk(8, 1000)], q = get(L, 'frage'); assert.deepEqual([q.level, q.yes, q.no], ['klar', 8, 8]); assert.ok(q.f > 2 && q.p < .01);
  // Gleich gute Gruppen, eine mit einem Ausreißer: kein Muster
  const M = [...mk(8, 1000, { time: '18:00' }), ...mk(8, 1010)]; M[0].views = 90000; assert.notEqual(get(M, 'abend').level, 'klar'); assert.equal(get(M, 'abend').level, 'egal');
  const few = get([...mk(2, 9000, { sec: 15 }), ...mk(9, 1000)], 'kurz'); assert.deepEqual([few.level, few.miss, few.need], ['wenig', 'yes', 3]);
  assert.equal(get(L, 'kar'), undefined); assert.equal(Patterns.find(mk(3, 100)).length, 0); assert.equal(get(L, 'frage').p, q.p);
  // Reiner Zufall: über viele Durchläufe darf „klar“ nur selten herauskommen
  let s = 11, wrong = 0, all = 0; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) for (const r of Patterns.find(Array.from({ length: 24 }, () => ({ views: Math.round(Math.exp(6 + rnd() * 3)), hook: ['Warum?', 'Nie 3 Dinge', 'Ein ganz normaler Satz mit sehr viel mehr Text'][Math.floor(rnd() * 3)], time: rnd() < .5 ? '09:00' : '19:00', wd: Math.floor(rnd() * 7), sec: 10 + rnd() * 50, kar: rnd() < .4, serie: rnd() < .4 })))) { all++; if (r.level === 'klar') wrong++ }
  assert.ok(wrong / all < .04, `${wrong} von ${all} falsch`);
});

test('Mediakit: mittlere Werte pro Kanal, gültiges PDF', () => {
  const m = (views, likes) => ({ instagram: { views, likes } }), L = [m(100, 10), m(300, 30), m(90000, 90), { tiktok: { views: 50 } }].map(metrics => ({ status: 'live', date: '2026-06-01', metrics })); L.push({ status: 'live', date: '2026-01-01', metrics: m(5, 5) }, { status: 'idee', date: '2026-06-01', metrics: m(7, 7) });
  const R = Kit.channels(L, [{ channel: 'instagram', date: '2026-05-02', followers: 900 }, { channel: 'instagram', date: '2026-05-01', followers: 800 }], ['instagram', 'tiktok', 'youtube'], '2026-05-01');
  assert.deepEqual(R.map(r => [r.channel, r.followers, r.posts, r.views, r.rate]), [['instagram', 900, 3, 300, 10], ['tiktok', null, 1, 50, null]]);
  const jpg = new Uint8Array([255, 216, 1, 2, 3, 255, 217]), pdf = Buffer.from(Kit.pdf(jpg, 10, 20, 'Mediakit Öl')), txt = pdf.toString('latin1'); assert.match(txt, /^%PDF-1\.4/); assert.match(txt, /%%EOF\n$/); assert.ok(txt.includes('004D') && txt.includes('00D6'));
  // Jede Adresse im Verzeichnis muss genau auf ihr Objekt zeigen, sonst meldet das PDF-Programm einen Fehler
  const x = +txt.match(/startxref\n(\d+)/)[1]; assert.equal(txt.slice(x, x + 4), 'xref'); [...txt.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].forEach((r, i) => assert.ok(txt.slice(+r[1]).startsWith(`${i + 1} 0 obj`)));
  const at = txt.indexOf('stream\n') + 7; assert.deepEqual([...pdf.subarray(at, at + jpg.length)], [...jpg]);
});
test('MCP: alte und neue Protokollfassung', async () => {
  const s = new Store(await tmp()), M = 'io.modelcontextprotocol/protocolVersion', r = (method, params, id = 1) => handle({ jsonrpc: '2.0', id, method, params }, s);
  assert.equal((await r('initialize', { protocolVersion: '2024-11-05' })).result.protocolVersion, '2024-11-05'); assert.equal((await r('initialize', { protocolVersion: '1999' })).result.protocolVersion, '2025-11-25'); assert.equal((await r('tools/list')).result.resultType, undefined);
  const d = await r('server/discover', { _meta: { [M]: '2026-07-28' } }); assert.deepEqual(d.result.supportedVersions, ['2026-07-28']); assert.equal(d.result.resultType, 'complete'); const l = await r('tools/list', { _meta: { [M]: '2026-07-28' } }); assert.equal(l.result.cacheScope, 'private'); assert.ok(l.result.tools.every(t => t.inputSchema.type === 'object' && !t.run)); assert.equal((await r('tools/list', { _meta: { [M]: '2030-01-01' } })).error.code, -32022); assert.equal((await r('x')).error.code, -32601); assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, s), null); assert.equal((await handle(null, s)).error.code, -32600);
});
test('MCP über stdio als eigener Prozess', async () => {
  const p = spawn(process.execPath, [path.join(here, '../src/mcp.js')], { env: { ...process.env, CONTENTOS_DATA: await tmp() } }); let o = ''; p.stdout.on('data', d => o += d); p.stdin.write('kein json\n{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n'); p.stdin.end('{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"overview"}}\n'); await new Promise(r => p.on('close', r)); const L = o.trim().split('\n').map(JSON.parse); assert.equal(L.length, 3); assert.equal(L[0].error.code, -32700);
});
test('Verbinden: vorhandene Einträge bleiben, kaputte Datei bleibt unberührt', async () => {
  const { connect } = await import('../src/connect.js'), f = path.join(process.env.CONTENTOS_DESKTOP, 'claude_desktop_config.json'); await fs.writeFile(f, '\uFEFF{"theme":"dark","mcpServers":{"anderes":{"command":"x"}}}'); const r = await connect(); assert.match(r.join(), /Bei Claude Desktop eingetragen/); const c = JSON.parse(await fs.readFile(f, 'utf8')); assert.equal(c.theme, 'dark'); assert.deepEqual(Object.keys(c.mcpServers), ['anderes', 'contentos']); assert.ok((await fs.readFile(f + '.vor-contentos', 'utf8')).includes('anderes')); assert.ok((await log()).some(l => Array.isArray(l) && l[1] === 'add'));
  await fs.writeFile(f, '{kaputt'); assert.match((await connect()).join(), /beschädigt/); assert.equal(await fs.readFile(f, 'utf8'), '{kaputt');
});
test('Windows: Claude Code als .cmd, Sonderzeichen kommen heil an', { skip: process.platform !== 'win32' }, async () => {
  const d = await tmp(), f = path.join(d, 'mit leer zeichen.cmd'); await fs.writeFile(f, `@echo off\r\n"${process.execPath}" "${path.join(here, 'falsches-claude.js')}" %*\r\n`); const p = spawn(process.execPath, ['--input-type=module', '-e', `import { ask } from ${JSON.stringify(new URL('../src/claude.js', import.meta.url).href)}; console.log((await ask({ prompt: 'äöü " & %PATH% ^' })).text)`], { env: { ...process.env, CONTENTOS_CLAUDE: f } }); let o = ''; p.stdout.on('data', x => o += x); p.stderr.on('data', x => o += x); await new Promise(r => p.on('close', r));
  assert.match(o, /äöüß/); const l = (await log()).at(-1); assert.equal(l.t, 'äöü " & %PATH% ^'); assert.equal(l.a[l.a.indexOf('--tools') + 1], ''); assert.match(l.a[l.a.indexOf('--system-prompt') + 1], /^Du bist .*an dich\.$/);
});

test('Eigene Clips: liegen über der Stimme, rücken auf Schnitte, überlappen nicht, Claude verschiebt nur vorhandene', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x));
  const W = 'eins zwei drei vier fünf sechs sieben acht'.split(' ').map((w, i) => ({ w, s: 0, a: i, b: i + .8 })), segs = [{ s: 0, a: 0, b: 3, on: true }, { s: 0, a: 3, b: 5, on: false }, { s: 0, a: 5, b: 8, on: true }], pl = Edit.plan(segs);
  const v = { id: 'a', kind: 'video', f: 'x.mp4', name: 'Hof', s: 0, t: 1, d: 2.9, a: 0, len: 10, how: 'voll' }, at = L => J(Edit.cover(L, pl).map(o => [o.b.id, +o.at.toFixed(2), +o.dur.toFixed(2)]));
  assert.deepEqual(at([v]), [['a', 1, 2.9]], 'läuft über den Schnitt hinweg'); assert.deepEqual(at([{ ...v, d: 1.9 }]), [['a', 1, 2]], 'endet genau auf dem Schnitt'); assert.deepEqual(at([{ ...v, t: 5.1, d: 1 }]), [['a', 3, 1.1]]);
  assert.deepEqual(at([v, { ...v, id: 'b', t: 2, d: 2 }]), [['a', 1, 1], ['b', 2, 2]]); assert.deepEqual(at([{ ...v, a: 9 }]), [['a', 1, 1]], 'nie länger als die Datei'); assert.deepEqual(at([{ ...v, t: 3.5 }]), [['a', 3, 3]], 'weggeschnitten: nächster Moment');
  const e = { segs, cuts: [], words: W, ov: [], br: [v], E: {} }, go = clips => Edit.direct(e, { clips }, { GFX, STYLES, id: () => 'n' });
  let r = go([{ id: 'a', at: 5, to: 6, start: 2, how: 'halb' }]).edit.br[0]; assert.ok(Math.abs(r.t - 4.95) < .01 && Math.abs(r.d - 1.88) < .15 && r.a === 2 && r.how === 'halb', JSON.stringify(r)); assert.equal(e.br[0].t, 1, 'Original bleibt unberührt');
  assert.equal(go([{ id: 'a', remove: true }]).edit.br.length, 0); assert.equal(go([{ id: 'fremd' }, { id: 'a', at: 3 }, { id: 'a', how: 'quer' }]).log.length, 3);
  const k = Edit.clip(e, 0, 2, { id: () => 'n', from: 'lang', hook: '' }); assert.deepEqual([k.br.length, k.br[0].p], [1, 'lang']);
});

test('Gesicht im Bild halten: ruhig in der Mitte, weiche Fahrt bei Bewegung, Sprung beim Schnitt, einzelne Fehlgriffe zählen nicht', async () => {
  const { Edit } = await import('../src/shared.js'), path = f => Array.from({ length: 41 }, (_, i) => [i / 4, f(i / 4), .4]).flat(), at = (K, t) => Edit.aim(K, t)[0];
  assert.equal(Edit.follow(path(t => .5 + Math.sin(t * 9) * .03), 0, 10).length, 1, 'kleines Wackeln bewegt nichts');
  assert.equal(Edit.follow(path(t => t === 5 ? .95 : .5), 0, 10).length, 1, 'ein Ausreißer bewegt nichts');
  const K = Edit.follow(path(t => t < 5 ? .3 : .7), 0, 10); assert.equal(at(K, 4), .3); assert.equal(at(K, 6), .7); assert.ok(at(K, 5) > .3 && at(K, 5) < .7);
  for (let t = 0, l = .3; t < 10; t += 1 / 30) { const x = at(K, t); assert.ok(x >= l - 1e-9 && x - l < .05, 'keine Sprünge im Stück'); l = x }
  assert.equal(at(Edit.follow(path(t => t < 5 ? .3 : .7), 7, 9), 7), .7, 'ein neues Stück beginnt gleich richtig'); assert.equal(at(Edit.follow([], 0, 1), .5), .5);
});

test('Schnittvorlage: Tempo, Zoom, Untertitel und Rand werden richtig gemessen, eigene Vorlagen bleiben in sinnvollen Grenzen', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), V = new Function(await fs.readFile(new URL('../app/vorbild.js', import.meta.url), 'utf8') + ';return Vorbild')(), J = x => JSON.parse(JSON.stringify(x)), w = 108, h = 192;
  // Ein gemaltes Video: weiche Flecken als Person, alle 2 Sekunden ein Zoomsprung, alle 0,8 Sekunden neue Untertitel, einmal 2 Sekunden ein anderes Bild
  const F = Array.from({ length: 120 }, (_, i) => { const f = new Uint8Array(w * h), z = (i / 20 | 0) % 2 ? 1.14 : 1, other = i >= 60 && i < 80, c = i / 8 | 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = w / 2 + (x - w / 2) / z, Y = h / 2 + (y - h / 2) / z; f[y * w + x] = other ? 60 + 90 * (Math.sin(y / 5) > 0) : 110 + 60 * Math.sin(X / 9) * Math.cos(Y / 13) + 20 * Math.sin(Y / 31) } for (let y = 126; y < 134; y++) for (let x = 24; x < 84; x++) f[y * w + x] = (x * 7 + c * 13 + (y >> 2) * 5) % 11 < 5 ? 250 : 20; return f });
  const m = V.measure({ F, w, h, fps: 10, gaps: [.2, .25, .3] }), E = V.look(m); assert.equal(m.cuts, 5); assert.ok(Math.abs(m.shot - 2) < .05 && m.first === 2, JSON.stringify(m)); assert.ok(m.zooms >= 3 && Math.abs(m.zoom - 1.13) < .04, JSON.stringify(m)); assert.equal(m.other, 1); assert.ok(Math.abs(m.text.y - .677) < .03 && Math.abs(m.text.perSec - 1.25) < .35, JSON.stringify(m.text));
  assert.ok(E.zoom && E.beat === 2 && E.cap && E.turn === 'hart' && E.pause >= .2 && E.pause <= .3); assert.deepEqual(J(Edit.lookE(E)), J(E), 'alles, was gemessen wird, kennt auch der Schnitt'); assert.ok(V.say(m, E).every(t => /\.$/.test(t)));
  const still = V.measure({ F: F.slice(0, 20), w, h, fps: 10 }); assert.equal(still.cuts, 0); assert.match(V.say(still)[0], /ohne Schnitt/);
  const rim = F.map(f => { const o = new Uint8Array(w * h).fill(30); for (let y = 40; y < 150; y++) for (let x = 0; x < w; x++) o[y * w + x] = f[y * w + x]; return o }), A = V.area(rim, w, h); assert.ok(Math.abs(A[1] - 40 / h) < .03 && Math.abs(A[3] - 110 / h) < .05, String(A)); assert.deepEqual(V.area(F, w, h), [0, 0, 1, 1]);
  // Tempo: Sprünge am Satzanfang, nie dichter als gewünscht
  const words = Array.from({ length: 24 }, (_, i) => ({ w: i % 6 === 5 ? 'Ende.' : 'wort', s: 0, a: i * .5, b: i * .5 + .4 })), B = Edit.beats(words, [{ s: 0, a: 0, b: 12, at: 0, len: 12 }], 3); assert.deepEqual(J(B), [3, 6, 9]); assert.equal(Edit.beats(words, [{ s: 0, a: 0, b: 12, at: 0, len: 12 }], 0).length, 0); assert.equal(Edit.beats(words, [{ s: 0, a: 0, b: 2, at: 0, len: 2 }], 1.5).length, 0);
  assert.deepEqual(J(Edit.lookE({ beat: 99, capMax: 0, zoom: 'ja', turn: 'x', grade: 'sw', fremd: 1 })), { beat: 12, capMax: 1, grade: 'sw' });
  const all = Edit.styles(STYLES, [{ id: 'v-1', name: 'Schnell', rules: 'Kurz.', E: { beat: 2, zoom: true } }]), r = Edit.direct({ words, segs: [{ s: 0, a: 0, b: 12, on: true }], E: { bar: true } }, { style: 'v-1' }, { GFX, STYLES: all, id: () => 'n' }); assert.deepEqual([r.log.length, r.edit.E.beat, r.edit.E.style], [0, 2, 'v-1']); assert.equal(Edit.direct(r.edit, { style: 'ruhig' }, { GFX, STYLES: all, id: () => 'n' }).edit.E.beat, 0);
});

test('Keyframes, Kürzen am Zeiger und Farbregler', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), seg = (a, b, on = true, s = 0) => ({ s, a, b, on });
  const segs = [seg(0, 4), seg(4, 6, false), seg(6, 10), seg(0, 5, true, 1)], kf = [{ s: 0, t: 8, z: 2, x: 1, y: .5 }, { s: 0, t: 2, z: 1, x: 0, y: .5 }], K = Edit.keys(kf, Edit.plan(segs));
  assert.deepEqual(J(K).map(k => k.at), [2, 6], 'Zeiten im geschnittenen Video'); const z = (t, s = 0) => Edit.keyAt(K, s, t)?.z;
  assert.deepEqual([z(0), z(2), z(4), z(6), z(7)], [1, 1, 1.5, 2, 2]); assert.ok(z(3) > 1 && z(3) < 1.5); assert.equal(Edit.keyAt(K, 1, 9), null, 'andere Aufnahme bleibt unberührt'); assert.equal(Edit.keyAt([], 0, 1), null);
  assert.equal(Edit.keys([{ s: 0, t: 9.5, z: 2 }], Edit.plan([seg(0, 9), seg(9, 10, false)])).length, 0, 'rausgeschnitten');
  // Kürzen: davor und danach, jeweils nur bis zum nächsten Schnitt
  const len = e => Edit.length(e.segs), a = { segs, cuts: [] }, b = { segs, cuts: [] }; assert.equal(Edit.trim(a, 5, -1), 4); assert.equal(len(a), 12); assert.deepEqual(J(a.cuts), [{ s: 0, a: 6, b: 7, on: false }]);
  assert.equal(Edit.trim(b, 5, 1), 5); assert.equal(len(b), 10); assert.equal(Edit.trim({ segs, cuts: [] }, 4, -1), false, 'direkt am Schnitt'); assert.equal(Edit.trim({ segs: [], cuts: [] }, 0, 1), false);
  // Dasselbe über Claude, Unsinniges wird begrenzt oder übersprungen
  const words = [0, 1, 2].map(i => ({ w: 'w', s: 0, a: i, b: i + .8 })), r = Edit.direct({ words, segs: [seg(0, 2), seg(2, 3, false)], E: {} }, { keys: [{ at: 1, z: 9 }, { at: 0, z: 1, x: 0 }, { at: 2, z: 2 }], color: { hell: 10, warm: -99 } }, { GFX, STYLES, id: () => 'n' });
  assert.deepEqual(J(r.edit.kf), [{ s: 0, t: 0, z: 1, x: 0, y: .5 }, { s: 0, t: 1, z: 3, x: .5, y: .5 }]); assert.equal(r.log.length, 1); assert.deepEqual([r.edit.E.hell, r.edit.E.warm], [.1, -.5]); assert.equal(Edit.direct(r.edit, { clearKeys: true }, { GFX, STYLES }).edit.kf, undefined);
  assert.deepEqual(J(Edit.rebase({ files: [['a', 1], ['b', 2]], segs: [], words: [], kf: [{ s: 1, t: 1, z: 2, x: .5, y: .5 }] }, [2]).ed.kf).map(k => k.s), [0], 'zieht mit der Aufnahme um');
});

test('Keyframes an Grafiken und Clips, Stücke umsortieren, Farbräder, Kurven und Farbdatei', async () => {
  const { Edit } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), seg = (a, b, on = true, s = 0) => ({ s, a, b, on });
  const g = { tpl: 'zahl', x: .2, d: 4 }; assert.deepEqual(J(Edit.itemAt(g, 1)), { x: .2, y: 0, gr: 1, o: 1 }); Edit.setKey(g, 0, { o: 0 }); Edit.setKey(g, 2, { o: 1, x: 0 }); Edit.setKey(g, 2.01, { gr: 2 });
  assert.equal(g.kf.length, 2, 'dieselbe Stelle ergibt keinen zweiten'); const m = Edit.itemAt(g, 1); assert.ok(Math.abs(m.o - .5) < 1e-9 && Math.abs(m.x - .1) < 1e-9 && Math.abs(m.gr - 1.5) < 1e-9);
  // Ein mitgelaufener Clip behält seine Fahrt, auch wenn er geteilt oder die Aufnahme geschnitten wird
  const b = { mit: true, t: 1, d: 8, a: 2 }; Edit.setKey(b, 0, { z: 1 }); Edit.setKey(b, 8, { z: 3 }); const p = Edit.part(b, 5, 9); assert.equal(Edit.itemAt(p, 0).z, Edit.itemAt(b, 4).z); assert.equal(Edit.since({ b, at: 3, a: 6 }, 4), 5);
  const k = Edit.keyAt([{ s: 0, at: 0, z: 1, x: .5, y: .5 }, { s: 0, at: 2, z: 1, x: .5, y: .5, v: 0, o: .5 }], 0, 1); assert.deepEqual([k.v, k.o], [.5, .75]);
  const order = e => J(Edit.plan(e.segs, e.ord)).map(p => [p.s, p.a]), e = { segs: [seg(0, 2), seg(2, 3, false), seg(3, 6), seg(6, 9), seg(0, 4, true, 1)] };
  assert.ok(Edit.reorder(e, 3, 0)); assert.deepEqual(order(e), [[0, 6], [0, 0], [0, 3], [1, 0]]); assert.equal(Edit.length(e.segs), 12, 'nichts geht verloren');
  assert.ok(Edit.reorder(e, 0, Edit.pieces(e.segs, e.ord).length)); assert.deepEqual(order(e), [[0, 0], [0, 3], [1, 0], [0, 6]]); const f = { segs: e.segs }; assert.equal(Edit.reorder(f, 0, 1), false); assert.equal(Edit.reorder(f, 1, 0), false, 'Rausgeschnittenes bleibt liegen'); assert.equal(f.ord, undefined);
  // Farben: ohne Einstellung bleibt alles, wie es ist
  const at = (px, N, r, g, b) => [...px.slice(4 * (r + N * (g + N * b)), 4 * (r + N * (g + N * b)) + 3)]; assert.equal(Edit.graded({}), false); assert.deepEqual(at(Edit.bake({}, null, 3), 3, 1, 2, 0), [128, 255, 0]);
  const c = Edit.curve([[0, 0], [.5, .8], [1, 1]]); assert.equal(c(.5), .8); let last = -1; for (let x = 0; x <= 1; x += .01) { assert.ok(c(x) >= last && c(x) <= 1); last = c(x) }
  const w = at(Edit.bake({ rad: { t: { x: 1, y: 0, l: 0 } } }, null, 5), 5, 1, 1, 1), h = at(Edit.bake({ rad: { t: { x: 1, y: 0, l: 0 } } }, null, 5), 5, 4, 4, 4); assert.ok(w[0] > 64 && w[2] < 64, 'Tiefen werden rot'); assert.deepEqual(h, [255, 255, 255], 'Weiß bleibt');
  const swap = Edit.cube('# Test\nTITLE "x"\nLUT_3D_SIZE 2\n' + [0, 1].flatMap(b => [0, 1].flatMap(g => [0, 1].map(r => `${b} ${g} ${r}`))).join('\r\n')); assert.ok(Edit.graded({}, swap)); assert.deepEqual(at(Edit.bake({}, swap, 3), 3, 2, 1, 0), [0, 128, 255]); assert.deepEqual(at(Edit.bake({ lutk: 0 }, swap, 3), 3, 2, 1, 0), [255, 128, 0]);
  const px = Edit.bake({}, swap, 9), back = Edit.cube(Edit.cubeText(px, 9, 'a"b')); assert.deepEqual(J(Edit.bake({}, back, 9)), J(px), 'geschrieben und wieder gelesen');
  for (const t of ['', 'LUT_3D_SIZE 2\n0 0 0', 'LUT_3D_SIZE 999', '<html>']) assert.throws(() => Edit.cube(t)); assert.throws(() => Edit.cube('LUT_1D_SIZE 2\n0 0 0\n1 1 1'), x => x.code === '1d');
  const { usesOf } = await import('../src/medien.js'); assert.deepEqual(usesOf({ edit: { E: { lut: { f: 'a.bin', p: 'p-1' } } } }), ['p-1'], 'Farbdatei eines anderen Posts bleibt liegen');
});

test('Geräusche: jede Datei liegt bei und ist genannt, der Treffer sitzt auch nach einer Pause und bei anderem Tempo', async () => {
  const { Edit, SOUNDS } = await import('../src/shared.js'), dir = new URL('../app/geraeusche/', import.meta.url), files = readdirSync(dir).filter(f => f.endsWith('.flac')).map(f => f.slice(0, -5)).sort(), credit = readFileSync(new URL('LIZENZ.txt', dir), 'utf8');
  assert.deepEqual(files, Object.keys(SOUNDS).filter(k => SOUNDS[k][2]).sort());
  for (const k of files) { const d = readFileSync(new URL(k + '.flac', dir)); assert.ok(d.length > 1000 && d.toString('latin1', 0, 4) === 'fLaC', k); assert.ok(credit.includes(` ${k}.flac: `), k) }
  // Das Wort beginnt bei 10, davor sind drei Sekunden rausgeschnitten: Es läuft bei 7, das Geräusch zwei Sekunden früher
  const L = Edit.plan([{ s: 0, a: 0, b: 7, on: true }, { s: 0, a: 7, b: 10, on: false }, { s: 0, a: 10, b: 15, on: true }]), o = { s: 0, t: 8 }, near = (a, b) => assert.ok(Math.abs(a - b) < .001, `${a} statt ${b}`);
  near(Edit.soundAt(o, L, 2), 5); near(Edit.soundAt(o, L, 2, 1.5), 4); near(Edit.soundAt({ s: 0, t: 3 }, L), 3); near(Edit.soundAt({ s: 0, t: 14 }, L, 2), 11);
});

test('Ablage: importierte Videos einsetzen, verschieben, herausnehmen, ältere Stände kennen sie nicht, Geräusche kürzen', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), w = (s, a) => ({ w: 'wort', s, a, b: a + .8 }), off = (s, b) => ({ s, a: 0, b, on: false }); let n = 0; const id = () => 'n' + n++;
  const ed = () => ({ files: [['a', 1], ['b', 2], ['c', 3]], durs: [10, 4, 6], more: [{ f: 'b.mp4', z: 2, name: 'b' }, { f: 'c.mp4', z: 3, name: 'c' }], pool: [1, 2], words: [w(0, 1), w(0, 6), w(1, 1), w(1, 3)], segs: [{ s: 0, a: 0, b: 10, on: true }, off(1, 4), off(2, 6)], cuts: [], snd: [{ id: 'x', s: 0, t: 1, k: 'bumm' }], E: {} });
  const play = e => J(Edit.plan(e.segs, e.ord)).map(p => [p.s, p.a, p.b]), go = (e, d) => Edit.direct(e, d, { GFX, STYLES, id });
  let e = ed(); Edit.insert(e, 1, 4, { s: 0, t: 5 }); assert.deepEqual(play(e), [[0, 0, 5], [1, 0, 4], [0, 5, 10]]); assert.deepEqual(J(e.pool), [2]); Edit.insert(e, 1, 4, null); assert.deepEqual(play(e), [[0, 0, 10], [1, 0, 4]]);
  // Zurück in die Ablage, das letzte bleibt drin. Wer es wieder einsetzt, bekommt es ganz
  assert.ok(Edit.takeOut(e, 1, 4)); assert.deepEqual([play(e), J(e.pool), e.ord], [[[0, 0, 10]], [2, 1], undefined]); assert.equal(Edit.takeOut(e, 0, 10), false);
  const old = { segs: [{ s: 0, a: 0, b: 10, on: true }] }; Edit.fill(old, [10, 4]); assert.deepEqual([J(old.pool), Edit.idle(old, 1)], [[1], true]);
  // Claude: Ausschnitt vor ein Wort, einzelne Sätze aus der Ablage, Clip über der Stimme, Unmögliches wird gemeldet
  let r = go(ed(), { media: [{ nr: 3, to: 'video', before: 1, start: 1, end: 3 }] }); assert.deepEqual([play(r.edit).map(p => p[0]), play(r.edit)[1], J(r.log)], [[0, 2, 0], [2, 1, 3], []]);
  r = go(ed(), { restore: [[2, 2]] }); assert.deepEqual(play(r.edit).map(p => p[0]), [0, 1]); assert.equal(Edit.idle(r.edit, 1), false);
  r = go(ed(), { media: [{ nr: 2, to: 'darueber', at: 1 }, { nr: 1, to: 'darueber', at: 1 }, { nr: 9, to: 'video' }, { nr: 1, to: 'ablage' }] }); assert.deepEqual([J(r.edit.br).map(b => [b.f, b.s, b.d]), r.log.length], [[['b.mp4', 0, 4]], 3]);
  // Fällt eine Aufnahme weg, ziehen die Nummern mit. Kurze Videos wissen, wo die Dateien liegen
  assert.deepEqual(J(Edit.rebase(ed(), [1, 3]).ed.pool), [1]); assert.deepEqual(J(Edit.clip(ed(), 0, 0, { id, from: 'P' }).more.map(m => m.p)), ['P', 'P']);
  // Dieselbe Datei zweimal importiert: Der Name entscheidet, nicht die Größe
  const two = { ...ed(), files: [['a', 1], ['b', 7], ['b', 7]], more: [{ f: 'b1', z: 7 }, { f: 'b2', z: 7 }], pool: [1], segs: [{ s: 0, a: 0, b: 10, on: true }, off(1, 4), { s: 2, a: 0, b: 6, on: true }] };
  r = Edit.rebase(two, [1, 7], [undefined, 'b2']); assert.deepEqual([play(r.ed).map(p => p[0]), J(r.ed.pool), J(r.gone)], [[0, 1], [], [1]]); assert.deepEqual(J(Edit.rebase(ed(), [9, 2, 3], [undefined, 'b.mp4', 'c.mp4']).gone), [0]);
  const late = { segs: [{ s: 0, a: 0, b: 10, on: true }, { s: 2, a: 0, b: 6, on: true }] }; Edit.fill(late, [10, 4, 6]); assert.deepEqual(late.segs.map(g => g.s), [0, 1, 2]);
  r = go(ed(), { media: [{ nr: 3, to: 'video', before: 2 }, { nr: 2, to: 'video' }, { nr: 2, to: 'video', start: 1, end: 2 }], sounds: [{ at: 1, k: 'constructor' }] }); assert.deepEqual([play(r.edit).map(p => p[0]), r.log.length], [[0, 1], 3]);
  const lead = o => o.k === 'steigen' ? 1.98 : 0; assert.equal(Edit.clip({ ...ed(), snd: [{ id: 'q', s: 0, t: 6 - 1.98, k: 'steigen' }] }, 1, 1, { id, from: 'P', lead }).snd.length, 1);
  r = go(ed(), { sounds: [{ id: 'x', start: .2, seconds: .5, volume: 900 }] }); assert.deepEqual(J(r.edit.snd[0]), { id: 'x', s: 0, t: 1, k: 'bumm', a: .2, d: .5, v: 2 }); assert.ok(Math.abs(Edit.soundAt(r.edit.snd[0], Edit.plan(r.edit.segs), 0, 1.5) - 1.3) < .001); assert.equal(go(r.edit, { sounds: [{ id: 'x', remove: true }] }).edit.snd, undefined);
});

test('Geräusche, Ideen für Clips und automatische Farben', async () => {
  const { Edit, GFX, STYLES, SOUNDS } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)); let n = 0; const id = () => 'n' + n++, words = Array.from({ length: 20 }, (_, i) => ({ w: i % 5 === 4 ? 'Ende.' : 'wort', s: 0, a: i, b: i + .8, ...(i % 4 === 1 ? { k: 1 } : {}) }));
  const ed = { words, segs: [{ s: 0, a: 0, b: 15, on: true }, { s: 0, a: 15, b: 20, on: false }], E: {} }, go = (e, d) => Edit.direct(e, d, { GFX, STYLES, id });
  let r = go(ed, { sounds: [{ at: 3, k: 'plopp' }, { at: 3, k: 'ding' }, { at: 17, k: 'ding' }, { at: 5, k: 'quak' }, { at: 6, k: 'anlauf' }], ideas: [{ at: 7, to: 9, text: 'Hand schreibt', q: 'writing' }, { at: 8, to: 10, text: 'liegt darauf' }, { at: 18, to: 19, text: 'raus' }, { at: 2, to: 1, text: 'falsch herum' }] });
  assert.deepEqual(J(r.edit.snd).map(o => [o.k, o.t]), [['plopp', 2.97], ['anlauf', 4.85]]); assert.deepEqual(J(r.edit.idea).map(o => [o.text, o.t, o.d, o.q]), [['Hand schreibt', 6.95, 2.9, 'writing']]); assert.equal(r.log.length, 6);
  r = go(r.edit, { sounds: [{ at: 10, k: 'bumm' }], clearSounds: true, ideas: [] }); assert.deepEqual([J(r.edit.snd).map(o => o.k), r.edit.idea], [['bumm'], undefined]); assert.equal(go(r.edit, { clearSounds: true }).edit.snd, undefined);
  const A = J(Edit.autoSounds(ed)); assert.deepEqual(A.map(x => x.at), [1, 5, 9, 13]); assert.equal(A[0].k, 'bumm'); assert.ok(A.every(x => SOUNDS[x.k])); assert.deepEqual(J(Edit.autoSounds({ ...ed, ov: [{ s: 0, t: 5, d: 2, snd: 'ding' }] })).map(x => x.at), [1, 9, 13]);
  // Ein dunkles, blaues und ein helles Bild kommen sich näher, ein gutes bleibt fast, wie es ist
  const dark = J(Edit.tune({ lo: .02, hi: .5, mid: .2, sat: .2, rgb: [.15, .2, .3] })), light = J(Edit.tune({ lo: .3, hi: 1, mid: .75, sat: .3, rgb: [.75, .74, .73] })), good = J(Edit.tune({ lo: .05, hi: .92, mid: .46, sat: .34, rgb: [.5, .46, .43] }));
  assert.ok(dark.b > 1.2 && dark.rgb[2] < dark.rgb[0]); assert.ok(light.b < .92 && !light.rgb); assert.ok(Math.abs(good.b - 1) < .02 && good.c < 1.03 && Math.abs(good.s - 1) < .02 && !good.rgb);
  const k = Edit.clip({ ...ed, snd: [{ id: 'a', s: 0, t: 1, k: 'ding' }, { id: 'b', s: 0, t: 9, k: 'ding' }] }, 0, 4, { id, from: 'x' }); assert.equal(k.snd.length, 1);
});

test('Freie Clips: Schlüssel prüfen und verbergen, Suche merken, passende Größe, nur Dateien des Anbieters', async () => {
  const { Clips } = await import('../src/clips.js'), { fakeClips } = await import('./falsche-clips.js'), T = await fakeClips(Buffer.from('ein Film')), dir = await tmp(), old = [process.env.CONTENTOS_KONTO, process.env.CONTENTOS_CLIPS]; process.env.CONTENTOS_KONTO = path.join(dir, 'konto'); process.env.CONTENTOS_CLIPS = T.url;
  const code = async p => { try { await p } catch (e) { return e.code } return 'ging' }, text = async r => Buffer.from(await new Response(r.body).arrayBuffer()).toString();
  try {
    const c = new Clips(dir); assert.deepEqual(await c.status(), { pexels: false, pixabay: false }); assert.equal(await code(c.search('pexels', { text: 'haus' })), 'clips_schluessel');
    assert.equal(await code(c.setKey('pexels', 'kurz')), 'clips_schluessel'); assert.equal(await code(c.setKey('pexels', 'B'.repeat(56))), 'clips_schluessel'); assert.equal(await code(c.setKey('constructor', T.pexels)), 'clips_anbieter'); assert.deepEqual(await c.status(), { pexels: false, pixabay: false });
    assert.deepEqual(await c.setKey('pexels', ` ${T.pexels}\n`), { pexels: true, pixabay: false }); T.log.length = 0;
    const r = await c.search('pexels', { text: 'Haus', shape: 'portrait', lang: 'de' }); assert.equal(r.list.length, 18); assert.ok(r.more); assert.ok(!JSON.stringify(r).includes(T.url) && !JSON.stringify(r).includes(T.pexels)); assert.deepEqual([T.log[0].q.orientation, T.log[0].q.locale], ['portrait', 'de-DE']);
    await new Clips(dir).search('pexels', { text: 'haus ', shape: 'portrait', lang: 'de' }); assert.equal(T.log.length, 1, 'dieselbe Suche fragt 24 Stunden lang nicht noch einmal'); assert.equal((await c.search('pexels', { text: 'haus', page: 2, shape: 'portrait' })).more, false);
    assert.equal(await text(await c.load('pexels', '3', 'datei')), 'ein Film'); assert.equal((await c.load('pexels', '3', 'bild')).type, 'image/png'); assert.equal(await code(c.load('pexels', '999', 'datei')), 'clips_neu'); assert.equal(await code(c.load('pixabay', '3', 'datei')), 'clips_neu');
    const fremd = await fakeClips(); T.dreh = fremd.url + '/film.mp4'; assert.equal(await code(c.load('pexels', '3', 'datei')), 'clips_fremd'); T.dreh = ''; fremd.close();
    await c.setKey('pixabay', T.pixabay); const [b] = (await c.search('pixabay', { text: 'see' })).list; assert.deepEqual([b.by, b.w, b.page], ['Ben', 1920, 'https://pixabay.com/videos/id-9/']);
    T.status = 429; assert.equal(await code(c.search('pexels', { text: 'neu' })), 'clips_zuviel'); T.status = 500; assert.equal(await code(c.search('pexels', { text: 'neu' })), 'clips_netz'); T.close(); assert.equal(await code(c.search('pexels', { text: 'neu' })), 'clips_netz');
    assert.deepEqual(await c.setKey('pexels', ''), { pexels: false, pixabay: true }); delete process.env.CONTENTOS_CLIPS; assert.equal(await code(new Clips(dir).load('pixabay', '9', 'datei')), 'clips_fremd', 'ohne Test nur https beim Anbieter');
  } finally { T.close(); for (const [k, v] of [['CONTENTOS_KONTO', old[0]], ['CONTENTOS_CLIPS', old[1]]]) if (v === undefined) delete process.env[k]; else process.env[k] = v }
});

test('Reihenfolge: Sätze nach vorn, Zeilen tauschen, Clips tauschen, Kürzungen und Untertitel wandern mit', async () => {
  const { Edit, GFX, STYLES } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), txt = 'Hallo zusammen. Heute geht es los. Der Trick ist einfach. Danke dir.'.split(' ');
  const words = txt.map((w, i) => ({ w, s: 0, a: i, b: i + .8 })), ed = () => ({ words, segs: [{ s: 0, a: 0, b: 12.5, on: true }], cuts: [], ov: [], E: {} });
  const say = e => Edit.playLines(e).map(l => e.words.slice(l.i, l.j + 1).filter(w => Edit.kept(e.segs, w)).map(w => w.w).join(' ')), at = (e, i) => +Edit.spot({ s: words[i].s, t: words[i].a }, Edit.plan(e.segs, e.ord)).toFixed(1);
  const e = ed(); assert.ok(Edit.shift(e, 6, 9, 0)); assert.deepEqual(J(say(e)), ['Der Trick ist einfach.', 'Hallo zusammen.', 'Heute geht es los.', 'Danke dir.']); assert.ok(at(e, 6) < .2 && at(e, 0) > 3.9); assert.ok(Math.abs(Edit.plan(e.segs, e.ord).reduce((n, p) => n + p.len, 0) - 12.5) < .01, 'nichts geht verloren');
  assert.equal(Edit.shift(e, 6, 9, -1), false); assert.ok(Edit.shift(e, 6, 9, 1)); assert.deepEqual(J(say(e)).slice(0, 2), ['Hallo zusammen.', 'Der Trick ist einfach.']); assert.ok(Edit.shift(e, 6, 9, 1)); assert.equal(e.ord, undefined, 'zurück am alten Platz ist es wieder die Aufnahme');
  // Kürzen nach dem Verschieben trifft weiter die richtigen Wörter
  Edit.shift(e, 6, 9, 0); Edit.setWords(e, 7, 7, false); assert.equal(say(e)[0], 'Der ist einfach.'); assert.ok(Edit.shift(e, 10, 11, 0)); assert.equal(say(e)[0], 'Danke dir.'); assert.equal(Edit.shift(e, 6, 9, 1) && say(e)[1], 'Hallo zusammen.');
  // Claude, auch mit unsinnigem Ziel
  const r = Edit.direct(ed(), { move: [{ from: 6, to: 9, before: 0 }, { from: 2, to: 5, before: 3 }, { from: 0, to: 1, before: 99 }] }, { GFX, STYLES, id: () => 'n' }); assert.equal(say(r.edit)[0], 'Der Trick ist einfach.'); assert.equal(r.log.length, 2); assert.match(Edit.transcript(r.edit), /^6\.0s: Der\[6\]/); assert.equal(Edit.clip(r.edit, 2, 5, { id: () => 'n', from: 'x' }).ord, undefined);
  // Gespeicherte Zeiten sind gerundet, daraus dürfen keine Splitter entstehen
  const g = ed(); g.words.forEach((w, i) => { w.a = i * 1.0123; w.b = w.a + .8 }); Edit.shift(g, 6, 9, 0); g.words.forEach(w => { w.a = +w.a.toFixed(2); w.b = +w.b.toFixed(2) }); assert.ok(Edit.move(g, 2, 5, 6)); assert.deepEqual(J(say(g)), ['Heute geht es los.', 'Der Trick ist einfach.', 'Hallo zusammen.', 'Danke dir.']); assert.ok(Edit.plan(g.segs, g.ord).every(p => p.len > .1));
  // Zwei Clips
  const z = { words: [], segs: [{ s: 0, a: 0, b: 4, on: true }, { s: 1, a: 0, b: 3, on: true }, { s: 2, a: 0, b: 2, on: true }] }; assert.ok(Edit.shiftSource(z, 2, -1)); assert.deepEqual(J(Edit.sources(z)), [0, 2, 1]); assert.ok(Edit.shiftSource(z, 0, 1)); assert.deepEqual(J(Edit.sources(z)), [2, 0, 1]); assert.equal(Edit.shiftSource(z, 1, 1), false); assert.deepEqual(J(Edit.plan(z.segs, z.ord).map(p => [p.s, p.at])), [[2, 0], [0, 2], [1, 6]]);
});

test('Teil neu gedreht: der übrige Schnitt bleibt, auch wenn Aufnahmen dazukommen oder die Plätze tauschen', async () => {
  const { Edit } = await import('../src/shared.js'), J = x => JSON.parse(JSON.stringify(x)), w = (s, t) => ({ w: t, s, a: 1, b: 2 }), g = (s, on = true) => ({ s, a: 0, b: 4, on });
  const ed = { files: [['Teil 1', 100], ['Teil 2', 200], ['Teil 3', 300]], segs: [g(0), g(1), g(2, false)], words: [w(0, 'eins'), w(1, 'zwei'), w(2, 'drei')], cuts: [{ s: 2, a: 0, b: 4, on: false }], ov: [{ id: 'a', s: 1, t: 1 }, { id: 'b', s: 2, t: 1 }], br: [{ id: 'c', s: 0, t: 1 }], ord: [{ s: 1, t: 0 }, { s: 0, t: 0 }, { s: 1, t: 2 }, { s: 2, t: 0 }], face: { 0: [0, .5, .5], 1: [0, .1, .1] }, col: [{ b: 1 }, { b: 2 }, { b: 3 }], E: { style: 'kino' } };
  // Teil 2 noch einmal aufgenommen: nur dort ist etwas neu, sein Platz in der Reihenfolge bleibt
  let r = J(Edit.rebase(ed, [100, 999, 300])); assert.deepEqual(r.fresh, [1]); assert.deepEqual(r.ed.words.map(x => x.w), ['eins', 'drei']); assert.deepEqual(r.ed.ov.map(o => o.id), ['b']); assert.equal(r.ed.br.length, 1); assert.deepEqual(r.ed.cuts, ed.cuts); assert.deepEqual(r.ed.ord, [{ s: 1, t: 0 }, { s: 0, t: 0 }, { s: 2, t: 0 }]); assert.deepEqual(r.ed.face, { 0: [0, .5, .5] }); assert.equal(r.ed.col, null); assert.equal(r.ed.E.style, 'kino');
  // Ein Teil kommt vorn dazu, die anderen rücken weiter
  r = J(Edit.rebase({ ...ed, ord: undefined }, [50, 100, 200, 300])); assert.deepEqual(r.fresh, [0]); assert.deepEqual(r.ed.words.map(x => [x.w, x.s]), [['eins', 1], ['zwei', 2], ['drei', 3]]); assert.equal(r.ed.ov.length, 2);
  // Skriptteile getauscht
  r = J(Edit.rebase({ ...ed, ord: undefined }, [100, 300, 200])); assert.deepEqual(r.fresh, []); assert.deepEqual(r.ed.words.map(x => x.w), ['eins', 'drei', 'zwei']); assert.deepEqual(r.ed.col, [{ b: 1 }, { b: 3 }, { b: 2 }]);
  assert.equal(Edit.rebase(ed, [1, 2]), null, 'ganz andere Videos'); assert.equal(ed.words.length, 3, 'Original bleibt unberührt');
});

test('Rauschen entfernen: Pausen werden leiser, die Stimme bleibt, sauberer Ton bleibt unberührt', async () => {
  const rate = 48000, n = rate * 6; let s = 1; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647 - .5, talk = t => t % 2 > .4 && t % 2 < 1.6;
  const voice = new Float32Array(n), noisy = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / rate; let v = 0; if (talk(t)) for (let h = 1; h < 12; h++) v += Math.sin(2 * Math.PI * 140 * h * t) / h; voice[i] = v * .1 * (.6 + .4 * Math.sin(2 * Math.PI * 4 * t)); noisy[i] = voice[i] + rnd() * .02 + .004 * Math.sin(2 * Math.PI * 50 * t) }
  const db = (a, f) => { let q = 0, c = 0; for (let i = 0; i < n; i++) if (f(i / rate)) { q += a[i] * a[i]; c++ } return 10 * Math.log10(q / c + 1e-15) }, rest = t => t % 2 > 1.75 || t % 2 < .25;
  const [a, b] = [1, 2].map(k => Klar.clean(noisy, rate, k)), was = db(noisy, rest);
  assert.ok(was - db(a.out, rest) > 8, 'leicht wirkt'); assert.ok(db(a.out, rest) - db(b.out, rest) > 2, 'stark wirkt mehr'); assert.ok(b.db >= 8);
  for (const r of [a, b]) { assert.equal(r.out.length, n); assert.ok(Math.abs(db(r.out, talk) - db(voice, talk)) < 1, 'Stimme ist gleich laut'); const rest_ = r.out.map((v, i) => v - voice[i]); assert.ok(db(rest_, talk) < db(voice, talk) - 15, 'Stimme klingt gleich') }
  assert.deepEqual(Klar.clean(voice, rate, 2).out, voice, 'ohne Rauschen passiert nichts'); assert.equal(Klar.clean(new Float32Array(100), rate, 2).out.length, 100); assert.equal(Klar.clean(new Float32Array(rate * 2), rate, 2).db, 0);
  // Claude stellt es ein, die Schnittregeln prüfen den Wert
  const { GFX, STYLES } = await import('../src/shared.js'), ed = { words: [], segs: [{ s: 0, a: 0, b: 4, on: true }], cuts: [], ov: [], E: {} }, set = v => Edit.direct(ed, { denoise: v }, { GFX, STYLES, id: () => 'n' }); assert.equal(set('stark').edit.E.clean, 2); assert.equal(set('aus').edit.E.clean, 0); assert.equal(set('viel').edit.E.clean, undefined); assert.equal(set('viel').log.length, 1);
});

test('Anfänge testen: vorn liegt nur, was vergleichbar ist, und sicher erst mit genug Aufrufen', () => {
  assert.equal(Starts.best([]), null); assert.equal(Starts.best([{ id: 'a', n: 500 }]), null); assert.equal(Starts.best([{ id: 'a', n: 500 }, { id: 'b', sec: 4 }]), null, 'verschiedene Zahlen lassen sich nicht vergleichen');
  const r = Starts.best([{ id: 'a', n: 900, sec: 3 }, { id: 'b', n: 300, sec: 6 }]); assert.deepEqual([r.id, r.by, r.f, r.sure], ['b', 'sec', 2, true], 'Sehdauer geht vor');
  assert.equal(Starts.best([{ id: 'a', n: 90, sec: 3 }, { id: 'b', n: 30, sec: 6 }]).sure, false); assert.equal(Starts.best([{ id: 'a', n: 1000 }, { id: 'b', n: 1050 }]).sure, false); assert.equal(Starts.best([{ id: 'a', n: 1000 }, { id: 'b', n: 2000 }]).by, 'n');
});

test('Untertitel als Datei: ganze Sätze, Tempo, Übersetzung passt auch nach dem Umstellen, Claude übersetzt', async () => {
  const J = x => JSON.parse(JSON.stringify(x)), txt = 'Hallo zusammen. Du brauchst keine teure Kamera, sondern gutes Licht am Fenster und ein Handy, das ruhig auf einem Stativ steht. Danke dir.'.split(' ');
  const words = txt.map((w, i) => ({ w, s: 0, a: i * .4, b: i * .4 + .35 })), ed = () => ({ words, segs: [{ s: 0, a: 0, b: 10, on: true }], cuts: [], ov: [], E: {} }), B = Edit.subs(ed());
  assert.equal(B[0].t, 'Hallo zusammen.'); assert.ok(B.length >= 4 && B.every((b, i) => b.t.length <= 74 && b.b > b.a && (!i || b.a >= B[i - 1].b - 1e-6)), JSON.stringify(B)); assert.equal(B.map(b => b.t).join(' '), txt.join(' ')); assert.match(B[1].t, /,$/, 'getrennt am Komma');
  assert.match(Edit.srt(B, 2), /^1\n00:00:00,000 --> 00:00:00,[45]\d\d\nHallo zusammen\.\n\n2\n/); assert.ok(Edit.srt(B).split('\n').every(l => l.length <= 46)); assert.equal(Edit.srt([{ t: 'x', a: 3599.9996, b: 3661 }]).split('\n')[1], '01:00:00,000 --> 01:01:01,000');
  const e = ed(), d = { 'Danke dir.': 'Thank you.' }; Edit.shift(e, txt.length - 2, txt.length - 1, 0); assert.equal(Edit.subs(e)[0].t, 'Danke dir.'); assert.match(Edit.srt(Edit.subs(e), 1, d), /^1\n00:00:00,0\d\d.*\nThank you\.\n$/, 'nur Übersetztes');
  Edit.setWords(e, 0, 1, false); assert.ok(!Edit.subs(e).some(b => /Hallo/.test(b.t))); assert.deepEqual(J(Edit.subs({ words: [], segs: [] })), []);
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { project: 'p', title: 'A', edit: { ...ed(), files: [], heard: true } }); await s.set('posts', 'b', { project: 'p', title: 'B' });
  const r = await call(s, 'subtitles', { id: 'a', lang: 'en' }); assert.equal(r.zeilen[0].text, 'Hallo zusammen.'); const t = await call(s, 'subtitles', { id: 'a', lang: 'en', lines: [{ nr: 0, text: 'Hi everyone.' }], show: true }); assert.equal(t.zeilen[0].uebersetzung, 'Hi everyone.'); assert.equal(t.im_bild, true);
  const p = await s.get('posts', 'a'); assert.deepEqual([p.subs.en['Hallo zusammen.'], p.edit.E.lang, /^mcp-/.test(p.edit.rev)], ['Hi everyone.', 'en', true]); assert.match((await call(s, 'subtitles', { id: 'a', lang: 'en', lines: [{ nr: 99, text: 'x' }] })).fehler, /gibt es nicht/); assert.match((await call(s, 'subtitles', { id: 'b', lang: 'en' })).fehler, /keinen Schnitt/);
});
test('Bildschirm läuft mit: Schnitte gelten auch dort, andere Clips liegen darüber, Claude kürzt ihn nur', () => {
  const J = x => JSON.parse(JSON.stringify(x)), m = { id: 'm', kind: 'video', f: 's.webm', name: 'Bildschirm', s: 0, t: 0, d: 10, a: 0, len: 9.8, how: 'halb', mit: true }, seg = (a, b, on = true) => ({ s: 0, a, b, on }), go = (L, S, ord) => J(Edit.cover(L, Edit.plan(S, ord)).map(o => [o.b.id, o.at, o.dur, o.a]));
  assert.deepEqual(go([m], [seg(0, 2), seg(2, 5, false), seg(5, 10)]), [['m', 0, 2, 0], ['m', 2, 5, 5]]);
  assert.deepEqual(go([m], [seg(0, 4), seg(4, 10)]), [['m', 0, 10, 0]], 'ohne Lücke ein Stück');
  const k = { id: 'k', kind: 'bild', src: 'x', s: 0, t: 3, d: 2, how: 'voll' }; assert.deepEqual(go([m, k], [seg(0, 10)]).map(o => o.slice(0, 3)), [['m', 0, 3], ['k', 3, 2], ['m', 5, 5]]); assert.deepEqual(go([k], [seg(0, 10)]), [['k', 3, 2, null]]);
  assert.deepEqual(go([{ ...m, len: 6 }], [seg(0, 10)]), [['m', 0, 6, 0]], 'endet er deutlich früher, bist wieder du zu sehen');
  assert.deepEqual(J(Edit.part(m, 4, 7)), { ...m, t: 4, d: 3, a: 4 });
  const words = 'eins zwei drei vier fünf'.split(' ').map((w, i) => ({ w, s: 0, a: i * 2, b: i * 2 + 1.5 })), e = { words, segs: [seg(0, 10)], cuts: [], ov: [], br: [m], E: {} }, D = { GFX: [], STYLES: {}, id: () => 'n' };
  let r = Edit.direct(e, { clips: [{ id: 'm', at: 1, to: 2, how: 'ganz' }] }, D); assert.deepEqual(J(r.edit.br[0]), { ...m, t: 1.95, d: 3.6, a: 1.95, how: 'ganz' });
  r = Edit.direct(e, { clips: [{ id: 'm', start: 4 }] }, D); assert.equal(r.edit.br[0].a, 0); assert.equal(r.log.length, 1);
  assert.equal(Edit.clip({ ...e, heard: true }, 2, 3, { id: () => 'n', from: 'lang', hook: '' }).br.length, 1, 'kommt mit in kurze Videos');
});
test('Letzter Blick: meldet Stille, leisen Ton, Schwarzbild, Überlänge und einen neueren Schnitt, sonst nichts', () => {
  const ton = (...L) => L.flatMap(([sec, v]) => Array(sec * 100).fill(v)), go = o => Blick.judge({ w: 1080, h: 1920, dur: 20, db: ton([20, -18]), lufs: -14, ...o }).map(x => [x.t, x.at]), J = x => JSON.parse(JSON.stringify(x));
  assert.equal(go({}).length, 0); assert.equal(go({ db: ton([5, -18], [1, -80], [14, -18]) }).length, 0, 'normale Pause'); assert.equal(go({ db: ton([19, -18], [1, -80]) }).length, 0, 'Ausklang');
  assert.deepEqual(J(go({ db: ton([1.5, -80], [18.5, -18]) }).map(x => [/1,5 Sekunden/.test(x[0]), x[1]])), [[true, 0]]); assert.deepEqual(J(go({ db: ton([6, -18], [3, -80], [11, -18]) }).map(x => [/3 Sekunden/.test(x[0]), x[1]])), [[true, 6]]);
  assert.match(go({ db: false })[0][0], /keinen Ton/); assert.equal(go({ db: ton([20, -90]), lufs: -Infinity }).length, 1); assert.match(go({ db: ton([20, -34]), lufs: -30 })[0][0], /leise/); assert.equal(go({ db: null }).length, 0, 'nicht gemessen');
  assert.equal(go({ dark: [.05] })[0][1], .05); assert.match(go({ stale: true })[0][0], /neuer/);
  assert.match(go({ dur: 200, db: null, channels: ['youtube'] })[0][0], /Short/); assert.equal(go({ dur: 200, db: null, channels: ['tiktok'] }).length, 0); assert.equal(go({ dur: 200, db: null, w: 1920, h: 1080, channels: ['youtube'] }).length, 0);
  assert.equal(Blick.mark({ a: 1, rev: 'x' }), Blick.mark({ a: 1, rev: 'y' })); assert.notEqual(Blick.mark({ a: 1 }), Blick.mark({ a: 2 }));
});
test('Kapitel: Regeln von YouTube, Zeiten folgen Schnitt und Tempo, Text wird ersetzt statt verdoppelt, auch über MCP', async () => {
  const J = x => JSON.parse(JSON.stringify(x)), T = ['Erster Satz hier.', 'Zweiter Satz hier.', 'Dritter Satz hier.', 'Vierter Satz hier.'], words = T.flatMap((t, k) => t.split(' ').map((w, i) => ({ w, s: 0, a: k * 20 + i, b: k * 20 + i + .8 }))), seg = (a, b, on = true) => ({ s: 0, a, b, on });
  const e = { words, segs: [seg(0, 80)], cuts: [], ov: [], heard: true, E: {} }, m = [0, 1, 2, 3].map(k => ({ s: 0, t: k * 20, n: 'K' + k })), go = (x, L = m) => J(Edit.chapters({ ...e, ...x }, L).map(c => [c.t, c.n]));
  assert.deepEqual(J(Edit.said(e).map(l => l.text)), T); assert.deepEqual(go({}), [[0, 'K0'], [20, 'K1'], [40, 'K2'], [60, 'K3']]);
  assert.deepEqual(go({ segs: [seg(0, 5), seg(5, 15, false), seg(15, 80)] }), [[0, 'K0'], [10, 'K1'], [30, 'K2'], [50, 'K3']]); assert.deepEqual(go({ E: { speed: 1.25 } }).map(x => x[0]), [0, 16, 32, 48]);
  assert.deepEqual(go({ segs: [seg(0, 30)] }), [], 'zu wenige'); assert.deepEqual(go({}, m.slice(0, 2)), []); assert.equal(go({}, [...m, { s: 0, t: 63, n: 'zu nah' }]).length, 4); assert.equal(go({}, m.map(x => ({ ...x, t: x.t + 3 })))[0][0], 0, 'das erste immer bei 0:00');
  const L = Edit.chapters(e, m), t = Edit.chapterText('Hallo\n\n#eins', L); assert.equal(t, 'Hallo\n\n#eins\n\n0:00 K0\n0:20 K1\n0:40 K2\n1:00 K3'); assert.equal(Edit.chapterText(t, L), t); assert.deepEqual(J(Edit.chapterLines(t)), ['K0', 'K1', 'K2', 'K3']); assert.equal(Edit.chapterText(t, []), 'Hallo\n\n#eins'); assert.match(Edit.chapterText('', [{ t: 0, n: 'A' }, { t: 3725, n: 'B' }]), /1:02:05 B/); assert.equal(Edit.chapterLines('Um 0:00 geht es los').length, 0);
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { project: 'p', title: 'T', caption: 'Mein Text', channels: ['youtube', 'tiktok'], edit: e });
  assert.equal((await call(s, 'chapters', { id: 'a' })).zeilen.length, 4); const r = await call(s, 'chapters', { id: 'a', chapters: [0, 1, 2].map(line => ({ line, title: 'T' + line })) }); assert.match(r.text, /^Mein Text\n\n0:00 T0\n0:20 T1/);
  const p = await s.get('posts', 'a'); assert.equal(p.caption, 'Mein Text', 'die anderen Kanäle bleiben ohne Kapitel'); assert.equal(p.caps.youtube.text, r.text); assert.equal(p.kap.length, 3); assert.match((await call(s, 'chapters', { id: 'a', chapters: [{ line: 0, title: 'x' }] })).fehler, /mindestens drei/); assert.match((await call(s, 'chapters', { id: 'a', chapters: [{ line: 9, title: 'x' }] })).fehler, /gibt es nicht/);
});

test('Anlässe: Feiertage stimmen in jedem Jahr, eigene Termine einmalig und jährlich, auch über MCP', async () => {
  const on = (y, n, pr = {}) => Days.between(pr, y + '-01-01', y + '-12-31').filter(x => x.n === n).map(x => x.d).join();
  for (const [y, d] of [[2024, '03-31'], [2025, '04-20'], [2026, '04-05'], [2027, '03-28'], [2038, '04-25']]) assert.equal(on(y, 'Ostersonntag'), `${y}-${d}`);
  assert.equal(on(2026, 'Karfreitag'), '2026-04-03'); assert.equal(on(2026, 'Pfingstmontag'), '2026-05-25'); assert.equal(on(2026, 'Christi Himmelfahrt, Vatertag'), '2026-05-14'); assert.equal(on(2026, 'Rosenmontag'), '2026-02-16'); assert.equal(on(2026, 'Muttertag'), '2026-05-10'); assert.equal(on(2027, 'Muttertag'), '2027-05-09');
  assert.equal(on(2026, 'Black Friday'), '2026-11-27'); assert.equal(on(2024, 'Black Friday'), '2024-11-29'); assert.equal(on(2026, '1. Advent'), '2026-11-29'); assert.equal(on(2022, '4. Advent'), '2022-12-18'); assert.equal(on(2023, '4. Advent'), '2023-12-24'); assert.equal(on(2026, 'Sommerzeit beginnt'), '2026-03-29'); assert.equal(on(2026, 'Sommerzeit endet'), '2026-10-25');
  const pr = { noDays: true, events: [{ id: 'a', n: 'Fest', d: '2025-07-01', y: true }, { id: 'b', n: 'Start', d: '2026-02-03' }, { id: 'c', n: 'Schalttag', d: '2024-02-29', y: true }, { id: 'd', n: 'Kaputt', d: '2026-02-31' }] }, all = (a, b) => Days.between(pr, a, b).map(x => x.d + ' ' + x.n).join();
  assert.equal(all('2026-01-01', '2026-12-31'), '2026-02-03 Start,2026-02-28 Schalttag,2026-07-01 Fest'); assert.equal(all('2028-02-01', '2028-03-01'), '2028-02-29 Schalttag'); assert.equal(on(2024, 'Fest', pr), '', 'nicht vor dem ersten Mal'); assert.equal(Days.between({}, '2026-12-24', '2027-01-01').map(x => x.n).join(), 'Heiligabend,1. Weihnachtstag,2. Weihnachtstag,Silvester,Neujahr');
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await call(s, 'save_project', { project: 'p', events: [{ name: 'Fest', date: '2020-01-01', yearly: true }] }); const g = await call(s, 'get_project', {}); assert.deepEqual(g.eigene_anlaesse, [{ name: 'Fest', datum: '2020-01-01', jaehrlich: true }]); assert.ok(g.naechste_anlaesse.length);
  assert.match((await call(s, 'save_project', { project: 'p', events: [{ name: 'x', date: '2026-02-31' }] })).fehler, /kein Datum/);
});
