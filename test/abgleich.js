// Abgleich zwischen Geräten. Zwei Geräte sind hier zwei Datenordner, das Konto ist eine Nachbildung (falsches-supabase.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fakeSupabase } from './falsches-supabase.js';
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-')); process.env.CONTENTOS_KONTO = await tmp();
const { Store } = await import('../src/store.js'), { Sync } = await import('../src/sync.js'), { Cloud, address, publicKey } = await import('../src/cloud.js'), { Merge } = await import('../src/shared.js');
const J = x => JSON.parse(JSON.stringify(x)), clean = ({ id, v, ...r }) => r;

const setup = async t => { const S = await fakeSupabase(); S.user('ich@test.de', 'geheim'); S.user('fremd@test.de', 'geheim'); t.after(S.close); return S };
// Ein Gerät ohne eigenen Takt: jede Runde wird im Test von Hand ausgelöst
const device = async (S, email = 'ich@test.de', { begin = true, dir } = {}) => {
  const store = new Store(dir || await tmp()), sync = new Sync(store, { device: 'Test' }); await sync.login({ url: S.url, key: S.key, email, password: 'geheim' }); if (begin) await sync.begin();
  const go = async (state = 'aktuell') => { sync.scan = true; const r = await sync.run(); assert.equal(r.state, state, r.problem); return r };
  const change = (id, o) => store.change('posts', id, d => ({ ...d, ...o }));
  return { store, sync, go, change, get: id => store.get('posts', id), trash: async () => (await fs.readdir(path.join(store.dir, 'papierkorb'))).length };
};
const pair = async t => { const S = await setup(t), a = await device(S), b = await device(S); return { S, a, b, both: async () => { await a.go(); await b.go(); await a.go() } } };

test('Abgleich: ein Post erscheint auf dem anderen Gerät, Änderungen an verschiedenen Feldern bleiben beide', async t => {
  const { S, a, b, both } = await pair(t);
  await a.store.set('projects', 'p', { name: 'P' }); await a.store.set('posts', 'x', { project: 'p', title: 'Eins', caption: '', beats: [{ k: 'Hook', x: '' }, { k: 'Ende', x: '' }] });
  await both(); assert.equal((await b.get('x')).title, 'Eins'); assert.deepEqual(clean(await b.get('x')), clean(await a.get('x')));
  await a.change('x', { title: 'Neu' }); await b.change('x', { caption: 'Text' }); await both(); for (const d of [a, b]) { const p = await d.get('x'); assert.equal(p.title, 'Neu'); assert.equal(p.caption, 'Text') }
  // Zwei Abschnitte desselben Skripts
  await a.change('x', { beats: [{ k: 'Hook', x: 'Los' }, { k: 'Ende', x: '' }] }); await b.change('x', { beats: [{ k: 'Hook', x: '' }, { k: 'Ende', x: 'Tschüss' }] }); await both();
  for (const d of [a, b]) assert.deepEqual((await d.get('x')).beats.map(x => x.x), ['Los', 'Tschüss']); assert.equal(a.sync.conflicts.size + b.sync.conflicts.size, 0);
  // Ohne Änderung wird nichts übertragen und nichts neu geschrieben
  const v = (await a.get('x')).v, n = S.log.length; await a.go(); assert.deepEqual(S.log.slice(n), ['GET /rest/v1/sync_state']); assert.equal((await a.get('x')).v, v);
});
test('Abgleich: dasselbe Feld auf zwei Geräten geändert, der Mensch entscheidet', async t => {
  const { S, a, b, both } = await pair(t); await a.store.set('posts', 'x', { title: 'Alt', caption: '' }); await both();
  for (const choice of ['hier', 'dort']) {
    await a.change('x', { title: 'A ' + choice }); await a.go(); await b.change('x', { title: 'B ' + choice, caption: 'nebenbei ' + choice }); const r = await b.go(); assert.equal(r.conflicts, 1);
    assert.equal((await b.get('x')).title, 'B ' + choice, 'hier bleibt meine Fassung'); assert.equal(JSON.parse(S.entry('ich@test.de', 'posts', 'x').doc).title, 'A ' + choice, 'im Konto bleibt die andere'); assert.equal(JSON.parse(S.entry('ich@test.de', 'posts', 'x').doc).caption, 'nebenbei ' + choice, 'der Rest geht weiter');
    // Die Frage übersteht einen Neustart
    const neu = new Sync(b.store); await neu.restart(); const [c] = await neu.disputes(); neu.stop(); assert.deepEqual(J(c.fields), [{ field: 'title', here: 'B ' + choice, there: 'A ' + choice }]);
    await assert.rejects(b.sync.decide({ ...c, rev: c.rev - 1, field: 'title', choice }), { code: 'changed' });
    const [d] = await b.sync.disputes(), vorher = await b.trash(); await b.sync.decide({ ...d, field: 'title', choice }); await b.go(); await a.go(); const want = (choice === 'hier' ? 'B ' : 'A ') + choice;
    for (const x of [a, b]) assert.equal((await x.get('x')).title, want); assert.equal(b.sync.conflicts.size, 0); assert.equal(await b.trash(), vorher + 1, 'die andere Fassung liegt im Papierkorb');
  }
});
test('Abgleich: Löschen wird übertragen, Weiterarbeiten schlägt Löschen, fehlende Dateien kommen zurück', async t => {
  const { S, a, b, both } = await pair(t); for (const id of ['x', 'y', 'z']) await a.store.set('posts', id, { title: id }); await both();
  await a.store.del('posts', 'x'); await both(); assert.equal(await b.get('x'), null); assert.equal(await b.trash(), 1, 'auch auf dem anderen Gerät im Papierkorb'); assert.equal(S.entry('ich@test.de', 'posts', 'x').doc, null);
  await a.store.del('posts', 'y'); await b.change('y', { title: 'weiter' }); await both(); await b.go(); assert.equal((await a.get('y')).title, 'weiter'); assert.equal((await b.get('y')).title, 'weiter');
  await b.store.del('posts', 'y'); await a.change('y', { title: 'noch weiter' }); await a.go(); await b.go(); assert.equal((await b.get('y')).title, 'noch weiter');
  // Jemand räumt den Ordner von Hand auf: das ist kein Löschen in ContentOS
  await fs.rm(path.join(a.store.dir, 'posts', 'z.json')); await both(); assert.equal((await a.get('z')).title, 'z'); assert.equal((await b.get('z')).title, 'z');
  // Rückgängig nach dem Löschen
  const alt = await a.get('z'); await a.store.del('posts', 'z'); await both(); await a.store.set('posts', 'z', alt); await both(); assert.equal((await b.get('z')).title, 'z');
  // Fehlt danach nur die Datei, zählt das frühere Löschen nicht mehr. Auch eine Kopie nach einem Streit ist kein Löschen
  await fs.rm(path.join(a.store.dir, 'posts', 'z.json')); await both(); for (const d of [a, b]) assert.equal((await d.get('z')).title, 'z');
  await a.store.merge('posts', 'z', { set: { title: 'zz' }, from: { title: 'etwas anderes' }, drop: [] }); assert.equal(await a.store.dropped('posts', 'z'), false); await both();
  await fs.rm(path.join(a.store.dir, 'posts', 'z.json')); await both(); for (const d of [a, b]) assert.equal((await d.get('z')).title, 'zz');
});
test('Abgleich: ohne Internet wird gesammelt und später nachgeholt', async t => {
  const { S, a, b } = await pair(t); await a.store.set('posts', 'x', { title: 'Alt' }); await a.go(); await b.go();
  for (const [down, problem] of [['weg', 'offline'], [540, 'paused'], [503, 'unavailable']]) { S.down = down; await a.change('x', { title: 'Offline ' + down }); assert.equal((await a.go('wartet')).problem, problem) }
  S.down = null; await a.go(); await b.go(); assert.equal((await b.get('x')).title, 'Offline 503');
  // Die Antwort geht unterwegs verloren, die Änderung ist aber angekommen
  await a.change('x', { title: 'Halb' }); let once = true; const url = S.url; S.before = async (req, u, raw) => { if (req.method === 'PATCH' && once) { once = false; const headers = { apikey: S.key, authorization: req.headers.authorization, 'content-type': 'application/json' }; await fetch(url + req.url, { method: 'PATCH', headers, body: raw }); return 'abbrechen' } };
  await a.go('wartet'); S.before = null; await a.go(); assert.equal(a.sync.conflicts.size, 0); await b.go(); assert.equal((await b.get('x')).title, 'Halb');
});
test('Abgleich: beide schreiben im selben Moment, keiner überschreibt den anderen', async t => {
  const { S, a, b } = await pair(t); await a.store.set('posts', 'x', { title: 'Alt', caption: '', n: 0 }); await a.go(); await b.go();
  await a.change('x', { title: 'A' }); let once = true; S.before = async req => { if (req.method === 'PATCH' && once) { once = false; await b.change('x', { caption: 'B' }); await b.go() } };
  await a.go(); S.before = null; await b.go(); for (const d of [a, b]) assert.deepEqual(clean(await d.get('x')), { title: 'A', caption: 'B', n: 0 });
  await Promise.all([1, 2, 3, 4].map(i => (i % 2 ? a : b).store.set('posts', 'neu' + i, { title: 'N' + i }))); await Promise.all([a.go(), b.go()]); await a.go(); await b.go(); assert.deepEqual(Object.keys(await a.store.all('posts')).sort(), Object.keys(await b.store.all('posts')).sort());
});
test('Abgleich: erste Anmeldung mit Inhalten auf beiden Seiten, vorher Sicherung und Zustimmung', async t => {
  const S = await setup(t), a = await device(S); await a.store.set('projects', 'p', { name: 'P' }); for (let i = 0; i < 230; i++) await a.store.set('posts', 'a' + i, { title: 'A' + i }); await a.store.set('posts', 'gleich', { title: 'Alt', caption: 'nur dort', order: 1 }); await a.go();
  const b = await device(S, undefined, { begin: false }); await b.store.set('projects', 'q', { name: 'Q' }); await b.store.set('posts', 'b', { title: 'B' }); await b.store.set('posts', 'gleich', { title: 'Neu', caption: '', order: 2 });
  assert.equal(b.sync.state, 'bereit'); await b.sync.run(); assert.equal(await b.get('a1'), null, 'ohne Zustimmung passiert nichts'); await b.sync.look(); assert.deepEqual(b.sync.first, { mine: { projects: 1, posts: 2 }, there: { projects: 1, posts: 231 }, other: '' });
  await b.sync.begin(); assert.match((await b.store.history())[0].label, /vor dem Verbinden/); await a.go(); assert.equal((await a.store.list('posts')).length, 232); assert.equal((await b.store.list('posts')).length, 232);
  assert.deepEqual(J((await b.sync.disputes()).map(c => c.fields)), [[{ field: 'title', here: 'Neu', there: 'Alt' }]]); assert.equal((await b.get('gleich')).caption, 'nur dort');
});
test('Abgleich: zweites Konto sieht nichts, fremder Ordner wird gemeldet, Abmelden lässt alles liegen', async t => {
  const { S, a } = await pair(t); await a.store.set('posts', 'x', { title: 'Privat' }); await a.go(); const f = await device(S, 'fremd@test.de'); await f.go(); assert.deepEqual(await f.store.all('posts'), {});
  await a.sync.logout(); assert.equal(a.sync.state, 'aus'); assert.equal((await a.get('x')).title, 'Privat'); assert.equal(await a.sync.cloud.account(), null); await a.change('x', { title: 'danach' }); a.sync.touch('posts', ['x']); await a.sync.run(); assert.equal(JSON.parse(S.entry('ich@test.de', 'posts', 'x').doc).title, 'Privat');
  await a.sync.login({ url: S.url, key: S.key, email: 'fremd@test.de', password: 'geheim' }); assert.equal(a.sync.state, 'bereit'); assert.equal(a.sync.first.other, 'ich@test.de'); assert.equal(S.entry('fremd@test.de', 'posts', 'x'), undefined);
  // Zurück ins eigene Konto: es geht dort weiter, wo es aufgehört hat
  await a.sync.logout(); await a.sync.login({ url: S.url, key: S.key, email: 'ich@test.de', password: 'geheim' }); await a.go(); assert.equal(JSON.parse(S.entry('ich@test.de', 'posts', 'x').doc).title, 'danach');
});
test('Abgleich: Datenbank geleert oder neu angelegt, hier geht nichts verloren', async t => {
  const { S, a, b, both } = await pair(t); for (const id of ['x', 'y']) await a.store.set('posts', id, { title: id }); await both();
  S.wipe(); await a.go(); await b.go(); assert.equal(Object.keys(await a.store.all('posts')).length, 2); assert.equal(Object.keys(await b.store.all('posts')).length, 2); assert.equal(S.data.size, 2);
  S.max = 3; S.wipe(); for (let i = 0; i < 9; i++) await a.store.set('posts', 'n' + i, { title: 'n' }); await a.go(); await b.go(); assert.equal(Object.keys(await b.store.all('posts')).length, 11);
});
test('Abgleich: Bilder wandern mit, kaputte und zu große Einträge halten nichts auf', async t => {
  const { S, a, b } = await pair(t); const err = console.error; console.error = () => {}; t.after(() => { console.error = err });
  await fs.writeFile(path.join(a.store.dir, 'assets', 'logo-1.png'), 'bild'); await fs.writeFile(path.join(a.store.dir, 'assets', 'unbenutzt.png'), 'x'); await a.store.set('projects', 'p', { name: 'P', logo: 'logo-1.png' }); await a.go(); await b.go();
  assert.equal(await fs.readFile(path.join(b.store.dir, 'assets', 'logo-1.png'), 'utf8'), 'bild'); assert.equal(S.files.size, 1);
  S.size = 2000; await a.store.set('posts', 'dick', { t: 'x'.repeat(3000) }); await a.store.set('posts', 'normal', { title: 'ok' }); assert.equal((await a.go()).stuck, 1); await b.go(); assert.equal((await b.get('normal')).title, 'ok'); S.size = 0; assert.equal((await a.go()).stuck, 0); await b.go(); assert.ok(await b.get('dick'));
  // Eine beschädigte Datei hier wird weder überschrieben noch als gelöscht gemeldet
  await fs.writeFile(path.join(b.store.dir, 'posts', 'normal.json'), '{"halb'); await a.change('normal', { title: 'neu' }); await a.go(); assert.equal((await b.go()).stuck, 1); assert.equal(await fs.readFile(path.join(b.store.dir, 'posts', 'normal.json'), 'utf8'), '{"halb'); assert.equal(JSON.parse(S.entry('ich@test.de', 'posts', 'normal').doc).title, 'neu');
  await fs.rm(path.join(b.store.dir, 'posts', 'normal.json')); await b.go(); assert.equal((await b.get('normal')).title, 'neu');
  S.entry('ich@test.de', 'posts', 'normal').doc = '{kaputt'; Object.assign(S.entry('ich@test.de', 'posts', 'normal'), { rev: 99, seq: ++[...S.counters.values()][0].seq }); await a.change('dick', { t: 'klein' }); await a.go(); await b.go(); assert.equal((await b.get('dick')).t, 'klein'); assert.equal((await b.get('normal')).title, 'neu');
});
test('Abgleich: Projekt gelöscht, während woanders ein Post darin entsteht', async t => {
  const { a, b, both } = await pair(t); await a.store.set('projects', 'p', { name: 'P' }); await a.store.set('posts', 'x', { project: 'p', title: 'X' }); await both();
  await b.store.set('posts', 'neu', { project: 'p', title: 'Neu' }); await a.store.del('projects', 'p'); await a.store.del('posts', 'x'); await a.go(); await b.go(); assert.equal(await b.store.get('projects', 'p'), null);
  await b.sync.orphans(); assert.equal(await b.store.get('projects', 'p'), null, 'nicht mitten im Löschen'); await b.sync.orphans(-1); await b.go(); await a.go();
  for (const d of [a, b]) { assert.equal((await d.store.get('projects', 'p')).name, 'P'); assert.deepEqual(Object.keys(await d.store.all('posts')), ['neu']) }
});
test('Konto: Schlüssel bleiben geheim, abgelaufene Anmeldung, falsche Eingaben', async t => {
  const { S, a } = await pair(t); assert.equal(address(' https://abcdefghijklmnopqrst.supabase.co/rest/v1/ '), 'https://abcdefghijklmnopqrst.supabase.co'); assert.equal(address('https://supabase.com/dashboard/project/abcdefghijklmnopqrst/settings/api'), 'https://abcdefghijklmnopqrst.supabase.co'); assert.equal(address('abcdefghijklmnopqrst'), 'https://abcdefghijklmnopqrst.supabase.co');
  for (const u of ['', 'http://boese.example', 'https://supabase.com', 'https://a:b@x.supabase.co', 'file:///etc']) assert.throws(() => address(u), { code: 'bad_url' }, u);
  const jwt = role => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`; assert.equal(publicKey(jwt('anon')), jwt('anon')); for (const k of ['sb_secret_abc', jwt('service_role')]) assert.throws(() => publicKey(k), { code: 'secret_key' }); assert.throws(() => publicKey('quatsch'), { code: 'bad_key' });
  const at = { url: S.url, key: S.key, email: 'ich@test.de' }; await assert.rejects(new Cloud('x').login({ ...at, password: 'falsch' }), { code: 'wrong_login' }); await assert.rejects(new Cloud('x').login({ ...at, key: 'sb_publishable_falsch', password: 'geheim' }), { code: 'bad_key' }); S.schema = false; await assert.rejects(new Cloud('x').login({ ...at, password: 'geheim' }), { code: 'no_schema' }); S.schema = true;
  // Der Ausweis läuft ab und wird still erneuert, auch wenn viele Anfragen gleichzeitig kommen
  S.expire(); await Promise.all([1, 2, 3, 4].map(() => a.sync.cloud.state())); await a.go();
  const acc = await a.sync.cloud.account(); assert.ok(!JSON.stringify(acc).includes('geheim'), 'das Passwort wird nicht gespeichert'); assert.ok(!a.sync.cloud.file.startsWith(a.store.dir)); if (process.platform !== 'win32') assert.equal((await fs.stat(a.sync.cloud.file)).mode & 0o777, 0o600);
  const all = await fs.readdir(a.store.dir, { recursive: true, withFileTypes: true }); for (const f of all) if (f.isFile()) assert.ok(!(await fs.readFile(path.join(f.parentPath || f.path, f.name), 'utf8')).includes(acc.refresh), f.name); assert.ok(!JSON.stringify(a.sync.status()).includes(acc.access));
  await a.sync.cloud.save({ ...acc, refresh: 'alt', until: 0 }); assert.equal((await a.go('anmelden')).problem, 'signed_out');
});
test('Zusammenführen: drei Fassungen', () => {
  const three = (w, h, t) => J(Merge.three(w, h, t)), L = x => ({ learn: x });
  assert.deepEqual(three(L([1]), L([1, 2]), L([1, 3])), { doc: L([1, 3, 2]), conflicts: [] }); assert.equal(three({ beats: [] }, { beats: [{ k: 'a', x: '1' }] }, { beats: [{ k: 'b', x: '2' }] }).conflicts.length, 1, 'zwei Skripte werden nicht aneinandergehängt');
  assert.deepEqual(three({ shots: [{ t: 'a', d: false }, { t: 'b', d: false }] }, { shots: [{ t: 'a', d: true }, { t: 'b', d: false }] }, { shots: [{ t: 'b', d: false }, { t: 'c', d: false }] }).conflicts.length, 1, 'abgehakt gegen entfernt');
  assert.deepEqual(three({ shots: [{ t: 'a', d: false }, { t: 'b', d: false }] }, { shots: [{ t: 'a', d: true }, { t: 'b', d: false }] }, { shots: [{ t: 'a', d: false }, { t: 'c', d: false }] }).doc, { shots: [{ t: 'a', d: true }, { t: 'c', d: false }] }); assert.deepEqual(three(L([1, 2]), L([2, 3]), L([1, 2, 4])).doc, L([2, 4, 3])); assert.equal(three(L([1, 2]), L([2, 1]), L([1, 2, 4])).conflicts.length, 1);
  assert.deepEqual(three({ metrics: { ig: { views: 1 } } }, { metrics: { ig: { views: 2 } } }, { metrics: { ig: { views: 1 }, yt: { views: 5 } } }).doc, { metrics: { yt: { views: 5 }, ig: { views: 2 } } });
  assert.deepEqual(three({ followers: 9, metrics: { tiktok: { views: 10, likes: 3 } } }, { followers: 12, metrics: { tiktok: { views: 20, likes: 5 } } }, { followers: 11, metrics: { tiktok: { views: 25, likes: 4 }, yt: { views: 1 } } }), { doc: { followers: 12, metrics: { tiktok: { views: 25, likes: 5 }, yt: { views: 1 } } }, conflicts: [] }, 'zwei Geräte holen Zahlen: keine Nachfrage');
  assert.deepEqual(three({ metrics: { yt: { views: 90 } } }, { metrics: { yt: { views: 9 } } }, { metrics: { yt: { views: 90 } } }).doc, { metrics: { yt: { views: 9 } } }, 'eine Korrektur nach unten gilt weiter'); assert.deepEqual(three({ metrics: {} }, { metrics: { yt: { views: 'x' } } }, { metrics: { yt: { views: 1 } } }).conflicts.length, 1);
  assert.equal(three({ edit: { a: 1, b: 1 } }, { edit: { a: 2, b: 1 } }, { edit: { a: 1, b: 2 } }).conflicts.length, 1, 'Schnitte werden nie gemischt'); assert.deepEqual(three({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 }), { doc: { b: 2 }, conflicts: [] });
  assert.deepEqual(three({ x: { a: 1, b: 2 } }, { x: { b: 2, a: 1 } }, { x: { a: 1, b: 2 } }).conflicts, [], 'andere Reihenfolge ist keine Änderung'); assert.deepEqual(three({}, { days: [1] }, { days: [2] }).conflicts.length, 1);
});
// Drei Geräte, zufällige Änderungen, Löschungen und Verbindungsabbrüche. Am Ende muss überall dasselbe stehen
test('Abgleich: Zufallstest mit drei Geräten und schlechter Verbindung', async t => {
  const S = await setup(t), D = [await device(S), await device(S), await device(S)], seed = Number(process.env.CONTENTOS_ZUFALL) || 7; let z = seed; const rnd = n => { z = (z * 1103515245 + 12345) & 0x7fffffff; return (z >> 8) % n }, F = ['title', 'caption', 'hook']; let n = 0;
  S.before = async () => { const r = rnd(100); if (S.bad && r < 12) return 'abbrechen' };
  const settle = async () => { S.bad = false; for (let i = 0; i < 4; i++) for (const d of D) await d.go() };
  for (let step = 0; step < 260; step++) {
    S.bad = true; const d = D[rnd(3)], id = 'p' + rnd(6), cur = await d.get(id), what = rnd(10), text = `<${n++}>`;
    if (what < 5) { const f = F[rnd(3)]; await d.store.change('posts', id, x => ({ ...x, [f]: text })) }
    else if (what === 5 && cur) await d.store.del('posts', id);
    else { d.sync.scan = rnd(2) === 0; await d.sync.run() }
    if (step % 65 === 64) { await settle(); for (const x of D) for (const c of await x.sync.disputes()) if (rnd(2)) await x.sync.decide({ ...c, choice: rnd(2) ? 'hier' : 'dort' }).catch(e => assert.equal(e.code, 'changed')); }
  }
  for (let i = 0; i < 12; i++) { await settle(); let open = 0; for (const x of D) for (const c of await x.sync.disputes()) { open++; await x.sync.decide({ ...c, choice: rnd(2) ? 'hier' : 'dort' }).catch(e => assert.equal(e.code, 'changed')); await settle() } if (!open) break }
  const [a, b, c] = await Promise.all(D.map(async d => Object.fromEntries(Object.entries(await d.store.all('posts')).sort().map(([k, x]) => [k, F.map(f => x[f] || '')])))); assert.deepEqual(a, b, 'Startzahl ' + seed); assert.deepEqual(b, c, 'Startzahl ' + seed);
  assert.deepEqual(Object.fromEntries([...S.data.values()].filter(r => r.doc).map(r => [r.id, F.map(f => JSON.parse(r.doc)[f] || '')]).sort()), a, 'Startzahl ' + seed); for (const d of D) assert.equal(d.sync.conflicts.size, 0);
});

test('Passwort ändern und andere Geräte abmelden: dieses Gerät läuft weiter, das andere muss sich neu anmelden', async t => {
  const { S, a, b } = await pair(t); const no = (p, code) => assert.rejects(p, e => e.code === code);
  await no(a.sync.cloud.password('falsch', 'ein langes neues'), 'wrong_login'); await no(a.sync.cloud.password('geheim', 'kurz'), 'weak_password'); await a.go(); await b.go();
  await a.sync.cloud.password('geheim', 'ein langes neues'); await no(a.sync.cloud.password('ein langes neues', 'ein langes neues'), 'same_password'); S.expire(); await a.go(); await b.go('anmelden');
  await b.sync.login({ url: S.url, key: S.key, email: 'ich@test.de', password: 'ein langes neues' }); await b.go(); await a.sync.cloud.others(); S.expire(); await a.go(); await b.go('anmelden');
});

/* ---------- Handyseite ---------- */
const lade = (...files) => { const c = vm.createContext({ TextEncoder, TextDecoder, atob, btoa, setTimeout }); for (const f of files) vm.runInContext(readFileSync(new URL(f, import.meta.url), 'utf8'), c); return c };
test('Handy: ändert nur, was angetippt wurde, verliert nichts bei Störungen und legt Gelöschtes nicht wieder an', async t => {
  const { Handy } = lade('../app/merge.js', '../handy/daten.js'), S = await fakeSupabase(), id = S.user('h@test.de', 'geheim'); t.after(() => S.close());
  const M = new Map(), storage = { getItem: k => M.get(k) ?? null, setItem: (k, v) => M.set(k, v), removeItem: k => M.delete(k) }, neu = () => new Handy({ fetch, storage }), H = neu();
  const rest = (p, method, body) => H.call('/rest/v1/entries' + p, { method, body, headers: { Prefer: 'return=representation' } }), doc = x => JSON.parse(S.entry('h@test.de', 'posts', x).doc), pc = (x, d) => rest(`?col=eq.posts&id=eq.${x}&select=rev`, 'PATCH', { doc: d && JSON.stringify(d), device: 'PC' });
  await assert.rejects(H.login({ url: S.url, key: S.key, email: 'h@test.de', password: 'falsch' }), e => e.code === 'login'); await H.login({ url: S.url, key: S.key, email: 'h@test.de', password: 'geheim' });
  assert.deepEqual({ ...Handy.code('x#' + H.code()) }, { url: S.url, key: S.key, email: 'h@test.de' }); assert.equal(Handy.code('contentos-kaputt'), null);
  await rest('', 'POST', ['a', 'b', 'c'].map(x => ({ col: 'posts', id: x, doc: JSON.stringify({ title: x, caption: 'alt', edit: { segs: [1] } }), device: 'PC' }))); S.max = 2; await H.sync(); S.max = 1000;
  assert.equal(H.problem, ''); assert.equal(H.all('posts').length, 3); assert.equal(H.get('posts', 'a').edit, undefined);
  // Der Computer ändert den Text, das Handy kennt noch den alten Stand und setzt nur den Haken. Dabei kommt eine Änderung genau dazwischen
  await pc('a', { title: 'a', caption: 'neu', edit: { segs: [2] } }); let once = true; S.before = async req => { if (req.method === 'PATCH' && once) { once = false; const r = S.entry('h@test.de', 'posts', 'a'); r.rev++; r.doc = JSON.stringify({ ...JSON.parse(r.doc), tags: '#x' }) } };
  H.change('posts', 'a', { ...H.get('posts', 'a'), posted: { x: true } }); await H.running; S.before = null; assert.deepEqual(doc('a'), { title: 'a', caption: 'neu', edit: { segs: [2] }, tags: '#x', posted: { x: true } });
  // Ohne Verbindung sammeln, auch in zwei Tabs, und nach einem Neustart übertragen
  S.down = 'weg'; H.change('posts', 'n1', { title: 'Idee 1' }); await H.running; const tab = neu(); tab.change('posts', 'n2', { title: 'Idee 2' }); await tab.running; H.change('posts', 'b', { ...H.get('posts', 'b'), status: 'live' }); await H.running;
  assert.equal(H.problem, 'offline'); assert.equal(H.get('posts', 'n1').title, 'Idee 1'); S.down = null; const spaeter = neu(); assert.equal(spaeter.offen.length, 3); await spaeter.sync(); assert.equal(spaeter.problem, ''); assert.deepEqual([doc('n1').title, doc('n2').title, doc('b').status, doc('b').edit.segs[0]], ['Idee 1', 'Idee 2', 'live', 1]); assert.equal(neu().offen.length, 0);
  // Das Internet kommt zurück, während noch ein Versuch scheitert: gleich noch einmal, nicht erst nach einer Minute
  let weg = true; const W = new Handy({ storage, fetch: async (...x) => { if (!weg) return fetch(...x); weg = false; await null; W.sync(); throw Error('weg') } }); W.change('posts', 'n3', { title: 'Idee 3' }); await W.running; assert.equal(W.problem, ''); assert.equal(doc('n3').title, 'Idee 3');
  // Am Computer gelöscht: der Haken vom Handy holt den Post nicht zurück
  await H.sync(); await pc('c', null); H.change('posts', 'c', { ...H.get('posts', 'c'), status: 'live' }); await H.running; assert.equal(S.entry('h@test.de', 'posts', 'c').doc, null); assert.equal(H.get('posts', 'c'), null); assert.equal(H.offen.length, 0);
  // Ausweis abgelaufen: erneuern und weitermachen. Neu angelegte Datenbank: alles neu holen
  S.expire(); await H.sync(); assert.equal(H.problem, ''); S.wipe(); await rest('', 'POST', [{ col: 'posts', id: 'z', doc: '{"title":"z"}', device: 'PC' }]); await H.sync(); assert.deepEqual([...H.all('posts')].map(p => p.id), ['z']);
  await H.logout(); assert.equal(M.size, 0); assert.ok(id);
});
test('QR-Bild: bleibt genau so, wie es zwei fremde Lesegeräte erkannt haben', () => {
  const { QR } = lade('../app/qr.js');
  for (const [n, size, sum] of [[17, 21, '8061f4a9b52670e0'], [150, 45, '0dfd91dcbcd764e4'], [400, 69, 'e860630cf593c9c5']]) { const m = QR.make('https://a.de/#'.padEnd(n, 'aZ-_9xQ7')); assert.equal(m.length, size); assert.equal(createHash('sha256').update(m.map(r => r.map(Number).join('')).join('\n')).digest('hex').slice(0, 16), sum) }
  assert.throws(() => QR.make('x'.repeat(859)));
});
