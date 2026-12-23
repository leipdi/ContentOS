// Papierkorb, Suche, Erinnerung und Hinweis auf neue Versionen
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
import { createServer } from '../src/server.js'; import { Store } from '../src/store.js'; import { trashList, takeBack } from '../src/papierkorb.js'; import { newer, news } from '../src/neues.js';
const app = f => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../app', f), 'utf8'), J = x => JSON.parse(JSON.stringify(x));
const Suche = vm.runInNewContext(app('suche.js') + ';Suche'), Remind = vm.runInNewContext(app('erinnern.js').split('/* ---------- Oberfläche')[0] + ';Remind');
const store = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })); return new Store(dir) };

test('Papierkorb: Post, Projekt mit allem, was dazugehört, und Post ohne Projekt kommen zurück', async t => {
  const s = store(t); await s.set('projects', 'p', { name: 'P' }); await s.set('projects', 'q', { name: 'Q' }); for (const id of ['a', 'b', 'c']) await s.set('posts', id, { title: id.toUpperCase(), project: 'p' }); await s.set('stats', 'z', { project: 'p', channel: 'tiktok', date: '2026-01-01', followers: 5 });
  await s.del('posts', 'a'); let l = await trashList(s); assert.deepEqual(l.map(e => [e.id, e.title, e.project]), [['a', 'A', 'p']]);
  assert.deepEqual(await takeBack(s, l[0].file), { col: 'posts', id: 'a', project: 'p' }); assert.equal((await s.get('posts', 'a')).title, 'A'); assert.deepEqual(await trashList(s), []); await assert.rejects(takeBack(s, l[0].file), { code: 'not_found' });
  // Älter gelöschtes steht für sich, der Rest gehört zum Projekt
  await s.del('posts', 'c'); const bin = path.join(s.dir, 'papierkorb'), f = fs.readdirSync(bin).find(f => /_posts_c\.json$/.test(f)); fs.renameSync(path.join(bin, f), path.join(bin, `${Date.now() - 864e5}_posts_c.json`));
  for (const [c, id] of [['projects', 'p'], ['posts', 'a'], ['posts', 'b'], ['stats', 'z']]) await s.del(c, id);
  l = await trashList(s); assert.deepEqual(l.map(e => [e.id, e.posts]), [['p', 2], ['c', undefined]]);
  await takeBack(s, l[1].file); assert.equal((await s.get('projects', 'p')).name, 'P'); assert.ok(await s.get('posts', 'c')); assert.equal(await s.get('posts', 'a'), null, 'Nur der Post und sein Projekt');
  await s.del('projects', 'p'); await takeBack(s, (await trashList(s)).find(e => e.id === 'p').file); for (const id of ['a', 'b', 'c']) assert.ok(await s.get('posts', id), id); assert.equal((await s.get('stats', 'z')).followers, 5);
  await s.set('posts', 'd', { title: 'D', project: 'weg' }); await s.del('posts', 'd'); const [d] = await trashList(s); await assert.rejects(takeBack(s, d.file)); await takeBack(s, d.file, 'q'); assert.equal((await s.get('posts', 'd')).project, 'q');
});

test('Papierkorb über den Server: Aufnahmen kommen mit, fremde Dateinamen nicht', async t => {
  const s = store(t), srv = await createServer({ store: s }), base = `http://localhost:${srv.address().port}/api/`, H = { 'X-ContentOS': '1' }; t.after(() => { srv.closeAllConnections(); srv.close() });
  await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { title: 'A', project: 'p' }); const { file } = await (await fetch(base + 'medien/a', { method: 'POST', headers: { ...H, 'Content-Type': 'video/mp4' }, body: 'film' })).json(); await fetch(base + 'medien/a', { method: 'PUT', headers: H, body: JSON.stringify({ takes: { 0: { file } } }) });
  await s.del('posts', 'a'); const [e] = await (await fetch(base + 'papierkorb', { headers: H })).json(); assert.equal(e.film, true); assert.equal((await fetch(base + 'papierkorb')).status, 403);
  const back = file => fetch(base + 'papierkorb', { method: 'POST', headers: H, body: JSON.stringify({ file }) }); assert.equal((await back('../config/main.json')).status, 404); assert.equal((await back(e.file)).status, 200); assert.ok(fs.existsSync(path.join(s.dir, 'aufnahmen', 'a', file)));
});

test('Suche: Titel vor Skript, auch bei vielen Posts, Wörter in beliebiger Reihenfolge', () => {
  const list = [...Array.from({ length: 800 }, (_, i) => ({ t: 'Post ' + i, y: 'Speicher dir das für das nächste Regal.' })), { t: 'Das Bücherregal' }, { t: 'Warum dein Regal wackelt' }, { t: 'Regal bauen' }, { t: 'Anderes', x: 'Ein Regal' }];
  assert.deepEqual(J(Suche.find(list, 'regal').slice(0, 5).map(c => c.t)), ['Regal bauen', 'Warum dein Regal wackelt', 'Das Bücherregal', 'Anderes', 'Post 0']);
  assert.deepEqual(J(Suche.find(list, ' wackelt  regal ').map(c => c.t)), ['Warum dein Regal wackelt']); assert.equal(Suche.find(list, 'gibt es nicht').length, 0); assert.equal(Suche.find(list, ' ').length, list.length);
});

test('Erinnerung: nur heute, nur Fälliges, jeder Termin einmal', () => {
  const T = '2026-05-04', p = (id, o) => ({ id, date: T, time: '18:00', status: 'bereit', ...o }), L = [p('a'), p('b', { time: '09:00' }), p('c', { status: 'live' }), p('d', { time: '20:00' }), p('e', { date: '2026-05-03' }), p('f', { time: '' }), p('g', { date: null })], ids = (seen, c) => J(Remind.due(L, seen, T, c).map(x => x.id));
  assert.deepEqual(ids([], '17:59'), ['b']); assert.deepEqual(ids([], '18:00'), ['b', 'a', 'f']); assert.deepEqual(ids([Remind.key(L[0]), Remind.key(L[1])], '18:00'), ['f']);
  const plan = { hoch: { youtube: { plan: 1 } } }; assert.deepEqual(J(Remind.due([p('x', { channels: ['youtube'], ...plan }), p('y', { channels: ['youtube', 'instagram'], ...plan }), p('z', { channels: ['youtube', 'instagram'], posted: { instagram: true }, ...plan })], [], T, '18:00').map(x => x.id)), ['y'], 'YouTube veröffentlicht selbst');
  L[0].time = '18:30'; assert.deepEqual(ids([Remind.key(p('a'))], '18:30'), ['b', 'f', 'a'], 'Neu geplant heißt neu erinnern');
});

test('Neue Version: vergleicht Zahlen, wartet auf den Installer, schweigt ohne Internet', async t => {
  assert.ok(newer('v5.10.0', '5.9.3') && newer('6.0.0', '5.9.9')); assert.ok(!newer('5.1.0', '5.1.0') && !newer('5.0.9', '5.1.0') && !newer('quatsch', '5.1.0') && !newer('9.9.9-<b>', '5.1.0'));
  let a = { tag_name: 'v9.0.0', assets: [] }; const srv = http.createServer((q, r) => a ? r.end(JSON.stringify(a)) : r.writeHead(500).end()).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r)); const old = process.env.CONTENTOS_NEU; process.env.CONTENTOS_NEU = `http://127.0.0.1:${srv.address().port}/`;
  t.after(() => { srv.close(); old === undefined ? delete process.env.CONTENTOS_NEU : process.env.CONTENTOS_NEU = old });
  assert.equal((await news('5.1.0', 'win32')).neu, ''); a.assets = [{ name: 'ContentOS-Setup.exe' }]; assert.equal((await news('5.1.0', 'darwin')).neu, ''); a = null; assert.equal((await news('5.1.0', 'win32')).neu, '');
  a = { tag_name: 'v9.0.0', assets: [{ name: 'ContentOS-Setup.exe' }] }; assert.deepEqual(await news('5.1.0', 'win32'), { neu: '9.0.0', url: 'https://github.com/leipdi/ContentOS/releases/tag/v9.0.0' }); assert.equal((await news('9.0.0', 'win32')).neu, '');
});
