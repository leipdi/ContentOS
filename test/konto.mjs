// Prüft supabase/schema.sql und den Abgleich mit einem echten Supabase. Läuft auf GitHub (.github/workflows/konto.yml).
// Zum Selbermachen: ein Supabase zum Testen starten (npx supabase start), schema.sql einspielen, dann
// CONTENTOS_TEST_URL=http://127.0.0.1:54321 CONTENTOS_TEST_KEY=sb_publishable_… node --test test/konto.mjs
// Nie mit dem echten Konto benutzen: der Test legt Nutzer und Einträge an.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const url = process.env.CONTENTOS_TEST_URL, key = process.env.CONTENTOS_TEST_KEY, tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-'));
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(url || '')) throw Error('Dieser Test läuft nur mit einem Supabase auf dem eigenen Computer.');
process.env.CONTENTOS_KONTO = await tmp();
const { Store } = await import('../src/store.js'), { Sync } = await import('../src/sync.js'), { Cloud } = await import('../src/cloud.js');
const password = randomBytes(12).toString('hex'), mail = n => `${n}-${randomBytes(4).toString('hex')}@example.com`, me = mail('ich'), other = mail('fremd');
const http = async (p, { token, headers, ...o } = {}) => { const r = await fetch(url + p, { ...o, headers: { apikey: key, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(o.body && !headers ? { 'Content-Type': 'application/json' } : {}), ...headers } }), t = await r.text(); let d; try { d = JSON.parse(t) } catch { d = t } return { status: r.status, d } };
const device = async email => { const store = new Store(await tmp()), sync = new Sync(store, { device: 'Test' }); await sync.login({ url, key, email, password }); await sync.begin(); assert.equal(sync.state, 'aktuell', sync.problem); return { store, sync, go: async () => { sync.scan = true; const s = await sync.run(); assert.equal(s.state, 'aktuell', s.problem) } } };
let mine, foreign;
before(async () => { for (const email of [me, other]) { const r = await http('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }); assert.equal(r.status, 200, JSON.stringify(r.d)) } const c = new Cloud('test'); [mine, foreign] = await Promise.all([me, other].map(email => c.login({ url, key, email, password }))) });

test('Zugriffsregeln: nur eigene Einträge, keine gefälschten Nummern, kein endgültiges Löschen', async () => {
  const T = '/rest/v1/entries', row = { col: 'posts', id: 'r1', doc: '{"title":"geheim"}' }, post = (body, token) => http(T, { method: 'POST', body: JSON.stringify(body), token });
  assert.equal((await post(row, mine.access)).status, 201); assert.equal((await post(row, mine.access)).status, 409);
  assert.deepEqual((await http(T, { token: foreign.access })).d, []); assert.deepEqual((await http('/rest/v1/sync_state', { token: foreign.access })).d, []);
  for (const o of [{ method: 'GET' }, { method: 'POST', body: JSON.stringify(row) }]) assert.ok((await http(T, o)).status >= 400, 'ohne Anmeldung');
  assert.deepEqual((await http(T + '?id=eq.r1&select=id', { method: 'PATCH', token: foreign.access, body: '{"doc":"{}"}', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' } })).d, []);
  for (const x of [{ user_id: foreign.uid }, { rev: 5 }, { seq: 5 }, { deleted_at: null }]) { assert.equal((await post({ ...row, id: 'r2', ...x }, mine.access)).status, 403, JSON.stringify(x)); assert.equal((await http(T + '?id=eq.r1', { method: 'PATCH', token: mine.access, body: JSON.stringify(x) })).status, 403) }
  assert.equal((await http(T + '?id=eq.r1', { method: 'DELETE', token: mine.access })).status, 403); assert.equal((await http('/rest/v1/sync_state?seq=gte.0', { method: 'PATCH', token: mine.access, body: '{"seq":0}' })).status, 403);
  for (const x of [{ col: 'fremd' }, { id: '../x' }]) assert.equal((await post({ ...row, ...x }, mine.access)).status, 400);
});
test('Bilder: eigener Ordner, für andere unsichtbar, nicht überschreibbar', async () => {
  const O = '/storage/v1/object/', put = (dir, a, name = 'b.png') => http(`${O}contentos/${dir}/${name}`, { method: 'POST', token: a, body: 'bild', headers: { 'Content-Type': 'image/png' } });
  assert.equal((await put(mine.uid, mine.access)).status, 200); assert.ok((await put(mine.uid, mine.access)).status >= 400, 'überschreiben'); assert.ok((await put(mine.uid, foreign.access, 'c.png')).status >= 400, 'fremder Ordner');
  assert.equal((await http(`${O}authenticated/contentos/${mine.uid}/b.png`, { token: mine.access })).d, 'bild'); for (const p of [`${O}authenticated/contentos/${mine.uid}/b.png`, `${O}public/contentos/${mine.uid}/b.png`]) assert.ok((await http(p, { token: foreign.access })).status >= 400, p);
});
test('Abgleich mit zwei Geräten: anlegen, ändern, Streit, löschen, Bild, Sonderzeichen', async () => {
  const a = await device(me), b = await device(me), title = 'Ä 🙂 "x" \\ \u0000 \ud83d ende';
  await fs.writeFile(path.join(a.store.dir, 'assets', 'logo.png'), 'bild'); await a.store.set('projects', 'p', { name: 'P', logo: 'logo.png' }); for (let i = 0; i < 130; i++) await a.store.set('posts', 'm' + i, { title: 'M' + i }); await a.store.set('posts', 'x+1@a.b', { title, caption: '' });
  await a.go(); await b.go(); assert.equal((await b.store.get('posts', 'x+1@a.b')).title, title); assert.equal((await b.store.list('posts')).length, 132); assert.equal(await fs.readFile(path.join(b.store.dir, 'assets', 'logo.png'), 'utf8'), 'bild');
  await a.store.change('posts', 'm1', d => ({ ...d, title: 'A' })); await b.store.change('posts', 'm1', d => ({ ...d, title: 'B', caption: 'C' })); await a.go(); await b.go(); await a.go(); assert.equal((await a.store.get('posts', 'm1')).caption, 'C');
  const [c] = await b.sync.disputes(); assert.equal(c.fields[0].there, 'A'); await b.sync.decide({ ...c, choice: 'hier' }); await b.go(); await a.go(); assert.equal((await a.store.get('posts', 'm1')).title, 'B');
  await a.store.del('posts', 'm2'); await a.go(); await b.go(); assert.equal(await b.store.get('posts', 'm2'), null);
  // Beide gleichzeitig, viele Einträge
  await Promise.all([a, b].map((d, k) => Promise.all([...Array(20)].map((_, i) => d.store.change('posts', 'm' + (i + 10), x => ({ ...x, ['f' + k]: i }))))));
  const run = d => { d.sync.scan = true; return d.sync.run() }; await Promise.all([run(a), run(b)]); await a.go(); await b.go(); await a.go();
  for (const d of [a, b]) for (let i = 0; i < 20; i++) { const x = await d.store.get('posts', 'm' + (i + 10)); assert.deepEqual([x.f0, x.f1], [i, i]) }
  await a.sync.cloud.save({ ...await a.sync.cloud.account(), until: 0 }); await a.go(); await a.sync.logout(); await b.go();
});

test('Handyseite: das echte Supabase lässt Anfragen von einer fremden Webseite zu, und Idee und Haken kommen an', async () => {
  const c = vm.createContext({ TextEncoder, TextDecoder, atob, btoa, setTimeout }); for (const f of ['../app/merge.js', '../handy/daten.js']) vm.runInContext(readFileSync(new URL(f, import.meta.url), 'utf8'), c);
  // Macht nach, was ein Browser tut: vorher fragen, ob Methode und Köpfe erlaubt sind
  const Origin = 'https://beispiel.github.io', browser = async (u, o) => {
    const names = Object.keys(o.headers).map(x => x.toLowerCase()), pre = await fetch(u, { method: 'OPTIONS', headers: { Origin, 'Access-Control-Request-Method': o.method, 'Access-Control-Request-Headers': names.join(',') } }), h = x => (pre.headers.get(x) || '').toLowerCase();
    assert.ok(pre.ok && ['*', Origin].includes(h('access-control-allow-origin')), `${o.method} ${u}: ${pre.status}`); if (!['GET', 'POST'].includes(o.method)) assert.match(h('access-control-allow-methods'), new RegExp(o.method.toLowerCase()));
    for (const n of names) assert.ok(n !== 'authorization' && h('access-control-allow-headers') === '*' || h('access-control-allow-headers').split(/, */).includes(n), `Kopf ${n} nicht erlaubt: ${h('access-control-allow-headers')}`);
    const r = await fetch(u, { ...o, headers: { ...o.headers, Origin } }); assert.ok(['*', Origin].includes(r.headers.get('access-control-allow-origin'))); return r;
  };
  const M = new Map(), H = new c.Handy({ fetch: browser, storage: { getItem: k => M.get(k) ?? null, setItem: (k, v) => M.set(k, v), removeItem: k => M.delete(k) } }), a = await device(me);
  await a.store.set('posts', 'handy1', { title: 'Vom Computer', edit: { segs: [1] } }); a.sync.scan = true; await a.sync.run();
  await H.login({ url, key, email: me, password }); await H.sync(); assert.equal(H.problem, ''); assert.equal(H.get('posts', 'handy1').title, 'Vom Computer');
  H.change('posts', 'handy1', { ...H.get('posts', 'handy1'), status: 'live' }); H.change('posts', 'handy2', { title: 'Vom Handy' }); await H.running; assert.equal(H.problem, ''); assert.equal(H.offen.length, 0);
  await a.sync.run(); const p = await a.store.get('posts', 'handy1'); assert.deepEqual([p.status, p.edit.segs[0], (await a.store.get('posts', 'handy2')).title], ['live', 1, 'Vom Handy']);
});

test('Passwort ändern: altes gilt nicht mehr, dieses Gerät bleibt angemeldet, andere fliegen raus', async () => {
  const a = await device(other), b = await device(other), next = password + '-neu', no = (p, code) => assert.rejects(p, e => e.code === code), renew = async d => d.sync.cloud.renew(await d.sync.cloud.account());
  await no(a.sync.cloud.password('falsch-falsch', next), 'wrong_login'); await a.sync.cloud.password(password, next); await renew(a); await no(renew(b), 'signed_out');
  await no(a.sync.cloud.login({ url, key, email: other, password }), 'wrong_login'); await no(a.sync.cloud.password(next, next), 'same_password');
  const c = new Cloud('test-c'); await c.save(await c.login({ url, key, email: other, password: next })); await a.sync.cloud.others(); await no(c.renew(await c.account()), 'signed_out'); await renew(a);
});
