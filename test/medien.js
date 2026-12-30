// Aufnahmen und fertige Videos als Dateien: ablegen, verwerfen, zurückholen, aufräumen, und zwar über den echten Server
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createServer } from '../src/server.js'; import { Store } from '../src/store.js'; import { usesOf } from '../src/medien.js';

const setup = async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-')), store = new Store(dir), srv = await createServer({ store }), base = `http://localhost:${srv.address().port}/api/medien`;
  t.after(() => { srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) });
  const call = async (method, p = '', body, h = {}) => { const r = await fetch(base + p, { method, body: body && !(body instanceof Blob) ? JSON.stringify(body) : body, headers: { 'X-ContentOS': '1', ...h } }); return { code: r.status, d: r.status === 204 ? null : await r.json().catch(() => null) } };
  const up = async (id, text, q = '', type = 'video/mp4') => (await call('POST', `/${id}${q}`, new Blob([text]), { 'Content-Type': type })).d.file;
  const has = (id, f) => fs.existsSync(path.join(dir, 'aufnahmen', id, f)), bin = () => fs.readdirSync(path.join(dir, 'papierkorb')).filter(f => f.includes('_medien'));
  return { dir, store, base, call, up, has, bin };
};

test('Aufnahmen: ablegen, laden, verwerfen, zurückholen', async t => {
  const { base, call, up, has, bin } = await setup(t), a = await up('p1', 'eins'), b = await up('p1', 'zwei', '', 'video/webm;codecs=vp9'); assert.match(b, /\.webm$/);
  assert.deepEqual((await call('PUT', '/p1', { takes: { 0: { file: a, len: 2 }, 1: { file: b } } })).d.takes, { 0: { file: a, size: 4, len: 2 }, 1: { file: b, size: 4 } });
  const r = await fetch(`${base}/p1/${a}`, { headers: { 'X-ContentOS': '1' } }); assert.equal(r.headers.get('content-type'), 'video/mp4'); assert.equal(await r.text(), 'eins');
  await call('PUT', '/p1', { takes: { 0: { file: b } } }); assert.ok(!has('p1', a)); assert.equal(bin().length, 1);
  await call('PUT', '/p1', { takes: { 0: { file: a }, 1: { file: b } } }); assert.ok(has('p1', a)); assert.equal(bin().length, 0);
  assert.deepEqual((await call('PUT', '/p1', { takes: { 0: { file: 'gibtesnicht.mp4' } } })).d.code, 'fehlt'); assert.ok(has('p1', a) && has('p1', b), 'Ein Fehler darf nichts wegräumen');
  // Fertiges Video und Stimme lassen die Aufnahmen in Ruhe
  const f = await up('p1', 'fertig'), g = await up('p1', 'fertiger'); await call('PUT', '/p1', { fertig: { file: f, name: 'Mein Video.mp4' } }); const l = (await call('PUT', '/p1', { fertig: { file: g, name: 'Mein Video.mp4' } })).d; assert.equal(Object.keys(l.takes).length, 2); assert.ok(!has('p1', f) && has('p1', g));
});

test('Fehlende Datei kommt unter ihrem alten Namen zurück, Vorhandenes bleibt', async t => {
  const { base, call, up } = await setup(t), f = await up('p1', 'neu', '?als=alt1.mp4'); assert.equal(f, 'alt1.mp4');
  assert.equal((await call('POST', '/p1?als=alt1.mp4', new Blob(['anders']))).code, 400); assert.equal(await (await fetch(`${base}/p1/${f}`, { headers: { 'X-ContentOS': '1' } })).text(), 'neu');
  assert.equal((await call('POST', '/p1?als=' + encodeURIComponent('../x.mp4'), new Blob(['x']))).code, 400);
});

test('Laufende Aufnahme: wächst Stück für Stück, Lücken fallen auf, der Rest bleibt', async t => {
  const { call, up, has } = await setup(t), f = await up('p1', '', '?teil=2'), grow = (at, x) => call('POST', `/p1/${f}?at=${at}`, new Blob([x]));
  assert.ok(!(await call('GET', '/p1')).d.offen, 'Leer ist noch keine Aufnahme'); assert.equal((await grow(0, 'abc')).d.size, 3); assert.equal((await grow(3, 'def')).d.size, 6); assert.equal((await grow(3, 'xyz')).code, 400);
  const o = (await call('GET', '/p1')).d.offen; assert.equal(o.teil, 2); assert.ok(o.ruht >= 0 && o.len > 0);
  await call('PUT', '/p1', { takes: { 2: { file: f, len: o.len } } }); assert.ok(!(await call('GET', '/p1')).d.offen); assert.ok(has('p1', f));
});

test('Post löschen nimmt die Aufnahmen mit, kurze Videos behalten sie', async t => {
  const { store, call, up, has, bin } = await setup(t), f = await up('lang', 'x'); await call('PUT', '/lang', { takes: { 0: { file: f } } });
  await store.set('posts', 'lang', { title: 'Lang' }); await store.set('posts', 'kurz', { title: 'Kurz', edit: { from: 'lang' } });
  await store.del('posts', 'lang'); assert.ok(has('lang', f), 'Das kurze Video braucht sie noch'); await store.del('posts', 'kurz'); assert.ok(!has('lang', f)); assert.equal(bin().length, 1);
  await store.set('posts', 'kurz', { title: 'Kurz', edit: { from: 'lang' } }); assert.ok(has('lang', f)); assert.equal(bin().length, 0);
  // Ein Eintrag, dessen Datei nur fehlt, gilt nicht als gelöscht
  await store.set('posts', 'lang', { title: 'Lang' }); fs.rmSync(store.file('posts', 'lang')); fs.rmSync(store.file('posts', 'kurz')); await store.daily(); assert.ok(has('lang', f));
});

test('Eigene Clips im Schnitt: einzeln dazu und weg, bleiben für kurze Videos liegen', async t => {
  const { store, call, up, has, bin } = await setup(t), take = await up('p', 'take'), a = await up('p', 'hof', '', 'video/quicktime'), b = await up('p', 'baum'); assert.match(a, /\.mov$/);
  await call('PUT', '/p', { takes: { 0: { file: take } } }); await call('PUT', '/p', { zusatz: { [a]: { name: 'Hof.mov', len: 3 } } }); let l = (await call('PUT', '/p', { zusatz: { [b]: { name: 'Baum.mp4' } } })).d;
  assert.deepEqual(Object.keys(l.zusatz), [a, b]); assert.equal(l.zusatz[a].name, 'Hof.mov'); assert.ok(l.takes[0]); await call('PUT', '/p', { zusatz: { [b]: null } }); assert.ok(has('p', a) && !has('p', b)); assert.equal(bin().length, 1);
  const m = await up('p', 'musik', '', 'audio/mpeg'); assert.match(m, /\.mp3$/); await call('PUT', '/p', { zusatz: { [m]: { name: 'Ruhig.mp3' } } }); await call('PUT', '/p', { zusatz: { [m]: null } });
  await call('PUT', '/p', { zusatz: { [b]: { name: 'Baum.mp4' } } }); assert.ok(has('p', b), 'Rückgängig holt die Datei zurück'); assert.equal((await call('PUT', '/p', { zusatz: { '../x.mp4': {} } })).code, 400);
  await store.set('posts', 'p', { title: 'Lang' }); await store.set('posts', 'k', { title: 'Kurz', edit: { br: [{ id: '1', f: a, p: 'p' }] } }); await store.del('posts', 'p'); assert.ok(has('p', a)); await store.del('posts', 'k'); assert.ok(!has('p', a));
});

test('Papierkorb: Platz zählen, leeren, nach 30 Tagen von selbst', async t => {
  const { dir, store, call, up, bin } = await setup(t), f = await up('a', '12345'); await call('PUT', '/a', { takes: { 0: { file: f } } }); await store.set('posts', 'a', { title: 'A' }); await store.del('posts', 'a');
  let s = (await call('GET')).d; assert.deepEqual([s.posts, s.belegt], [0, 0]); assert.ok(s.papierkorb >= 5); assert.equal((await call('DELETE')).code, 204); assert.equal(bin().length, 0); assert.equal(fs.readdirSync(path.join(dir, 'papierkorb')).length, 1, 'Der gelöschte Post selbst bleibt');
  const old = path.join(dir, 'papierkorb', `${Date.now() - 31 * 864e5}_medien_b`); fs.mkdirSync(old); fs.writeFileSync(path.join(old, 'x.mp4'), 'x'); await store.daily(); assert.ok(!fs.existsSync(old));
});

test('Aufnahmen: fremde Seiten und krumme Pfade kommen nicht durch', async t => {
  const { base, call } = await setup(t); assert.equal((await fetch(base)).status, 403); assert.equal((await fetch(base, { headers: { 'X-ContentOS': '1', Origin: 'https://example.com' } })).status, 403);
  for (const p of ['/..%2Fposts', '/a/..%2F..%2Fconfig.json', '/a/liste.json', '/a?teil=x']) assert.equal((await call('POST', p, new Blob(['x']))).code, 400, p);
});

test('Musik und Clips aus Fassungen zählen als benutzt', () => {
  assert.deepEqual(usesOf({ edit: { from: 'a', br: [{ p: 'b' }], mus: { p: 'c' } }, film: { mus: { p: 'd' } }, cutv: [{ edit: { br: [{ p: 'e' }], mus: { p: 'f' } } }] }).sort(), ['a', 'b', 'c', 'd', 'e', 'f']); assert.deepEqual(usesOf(null), []);
});
