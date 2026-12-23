// TikTok und Dashboards: läuft bei npm test mit, gegen ein nachgestelltes TikTok
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createHash, randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { fakeTikTok } from './falsches-tiktok.js';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-'));
process.env.CONTENTOS_KONTO = await tmp();
const { TikTok, parts } = await import('../src/tiktok.js'), { Store } = await import('../src/store.js'), { createServer } = await import('../src/server.js');
const Dash = vm.runInNewContext((await fs.readFile(path.join(here, '../app/dashboard.js'), 'utf8')).split('/* ---------- Oberfläche')[0] + ';Dash'), J = x => JSON.parse(JSON.stringify(x));

// Verbunden über den echten Weg: Schlüssel eintragen, bei TikTok anmelden, zurück zu ContentOS
async function pair(t) {
  const T = await fakeTikTok(); process.env.CONTENTOS_TIKTOK = T.url; const store = new Store(await tmp()), tiktok = new TikTok(store.dir), srv = await createServer({ store, tiktok }), base = `http://localhost:${srv.address().port}`;
  t.after(() => { srv.closeAllConnections(); srv.close(); T.close(); delete process.env.CONTENTOS_TIKTOK });
  const api = async (p, body, o = {}) => { const r = await fetch(`${base}/api/tiktok${p}?project=${o.project || 'a'}`, { headers: { 'X-ContentOS': '1', ...o.headers }, ...(body ? { method: 'POST', body: o.raw ? body : JSON.stringify(body) } : {}) }); return r.json() };
  const login = async project => (await fetch((await api('/beginnen', {}, { project })).url)).text(); return { T, tiktok, base, api, login };
}

test('TikTok: einrichten, anmelden, Schlüssel bleiben im Server', async t => {
  const { T, tiktok, base, api, login } = await pair(t);
  assert.equal((await api('')).state, 'aus'); assert.equal((await api('/beginnen', {})).code, 'tiktok_no_app'); assert.equal((await api('/einrichten', { key: 'kurz', secret: '' })).code, 'tiktok_key_format');
  assert.equal((await api('/einrichten', { key: T.key, secret: 'falschfalschfalsch' })).state, 'bereit'); assert.match(await login(), /nicht geklappt/); assert.equal((await api('')).problem, 'bad_app');
  await api('/einrichten', { key: ` ${T.key} `, secret: T.secret }); T.deny = true; await login(); assert.equal((await api('')).problem, 'denied'); T.deny = false;
  assert.match(await login(), /ist verbunden/); const s = await api(''); assert.deepEqual(s, { state: 'verbunden', name: 'Testkonto', also: [], numbers: true, drafts: true, problem: '', said: '' });
  assert.doesNotMatch(JSON.stringify(s), /act\.|rft\.|geheim/); assert.ok(!tiktok.file.startsWith(tiktok.dir || '\0')); if (process.platform !== 'win32') assert.equal((await fs.stat(tiktok.file)).mode & 0o777, 0o600);
  // Eine fremde Rückkehr ohne unsere Kennung ändert nichts, eine benutzte gilt nicht noch einmal
  assert.match(await (await fetch(base + '/tiktok/?code=x&state=y')).text(), /nicht geklappt/); assert.equal((await api('')).state, 'verbunden');
  assert.equal((await fetch(`${base}/api/tiktok?project=a`)).status, 403, 'ohne Kopfzeile kein Zugriff');
  assert.equal((await api('/trennen', {})).state, 'bereit');
});
test('TikTok: Meldungen trennen Format und Antwort von TikTok und verraten keine Schlüssel', async t => {
  const { T, api, login } = await pair(t), set = async (key, secret) => { const r = await api('/einrichten', { key, secret }); return r.code || r.state };
  assert.deepEqual([await set('kurz', T.secret), await set(T.key, ''), await set(T.key, 'gehéimgehéim'), await set(T.key, '••••••••••••'), await set(T.key, '************'), await set(T.key, T.key)], ['tiktok_key_format', 'tiktok_secret_format', 'tiktok_secret_format', 'tiktok_masked', 'tiktok_masked', 'tiktok_same_keys']); assert.deepEqual(T.log, [], 'dafür wird TikTok nicht gefragt');
  assert.equal(await set(T.key, 'mit-Strich.und~Punkt'), 'bereit', 'ungewohnte Zeichen entscheidet TikTok'); T.leak = true; await login(); let s = await api('');
  assert.equal(s.problem, 'bad_app'); assert.match(s.said, /^invalid_client: Client key or secret is incorrect/); assert.doesNotMatch(s.said, /testschluessel1|mit-Strich/); assert.equal((await api('')).said, '', 'nur einmal melden');
  // „client“ im Text allein heißt nicht, dass die Schlüssel falsch sind
  assert.equal(await set(`\u200b${T.key}\n`, ` ${T.secret}\u00a0`), 'bereit'); T.reject = { error: 'invalid_grant', error_description: 'Code was issued to another client.' }; await login(); s = await api(''); assert.deepEqual([s.problem, s.said], ['exchange', 'invalid_grant: Code was issued to another client.']);
  T.reject = 'leer'; await login(); assert.equal((await api('')).said, 'Antwort 200 ohne Begründung');
  T.reject = null; assert.match(await login(), /ist verbunden/);
});
test('TikTok: Zahlen über mehrere Seiten, Ausweis wird erneuert, abgelaufene Anmeldung wird gemeldet', async t => {
  const { T, api, login } = await pair(t); await api('/einrichten', { key: T.key, secret: T.secret }); await login();
  T.videos = [...Array(45)].map((_, i) => ({ id: '75000000000000000' + (10 + i), create_time: 1.79e9 - i * 86400, title: '', video_description: 'Video ' + i, view_count: i, like_count: 0, comment_count: 1, share_count: 2 }));
  const d = await api('/zahlen', {}); assert.equal(d.followers, 100); assert.equal(d.videos.length, 45); assert.deepEqual(d.videos[1], { id: '7500000000000000011', at: (1.79e9 - 86400) * 1000, title: '', text: 'Video 1', url: '', views: 1, likes: 0, comments: 1, shares: 2 });
  T.expire(); T.log = []; const [x, y] = await Promise.all([api('/zahlen', {}), api('/zahlen', {})]); assert.equal(x.videos.length + y.videos.length, 90); assert.equal(T.log.filter(l => l.includes('/token/')).length, 1, 'nur einmal erneuern');
  T.forget(); assert.equal((await api('/zahlen', {})).code, 'tiktok_signed_out'); assert.equal((await api('')).state, 'anmelden');
});
test('TikTok: Entwurf kommt vollständig an, auch in Teilen, Grenzen werden erklärt', async t => {
  const { T, tiktok, api, login } = await pair(t); await api('/einrichten', { key: T.key, secret: T.secret }); await login();
  const md5 = b => createHash('md5').update(b).digest('hex'), small = randomBytes(3e5), big = Buffer.alloc(70 * 1048576 + 7, 'ab');
  const { id } = await api('/entwurf', small, { raw: true, headers: { 'Content-Type': 'video/mp4' } }); assert.ok(id); assert.deepEqual(T.uploads[0], { size: 3e5, parts: 1, type: 'video/mp4', hash: md5(small) }); assert.equal((await api('/stand', { id })).state, 'da');
  await tiktok.draft('a', Readable.from([big]), { size: big.length, type: 'video/webm;codecs=vp9' }); assert.deepEqual(T.uploads[1], { size: big.length, parts: 2, type: 'video/webm', hash: md5(big) });
  await assert.rejects(tiktok.draft('a', Readable.from([small]), { size: 5, type: 'video/mp4' }), { code: 'empty' }); await assert.rejects(tiktok.draft('a', Readable.from([small]), { size: 3e5, type: 'image/png' }), { code: 'format' });
  T.pending = 5; assert.equal((await api('/entwurf', small, { raw: true, headers: { 'Content-Type': 'video/mp4' } })).code, 'tiktok_full'); T.status = 'FAILED'; assert.equal((await api('/stand', { id })).state, 'fehler');
  assert.ok(!(await fs.readdir(os.tmpdir())).some(f => f.startsWith('contentos-tiktok-')), 'keine Reste');
  for (const n of [1, 5e6, 64 * 1048576, 64 * 1048576 + 1, 1e9]) { const p = parts(n); assert.equal(p.count, Math.floor(n / p.chunk)); assert.equal(p.list.at(-1)[1], n); assert.ok(p.list.every(([a, b]) => b - a <= 64 * 1048576)) }
});
test('TikTok: zwei Konten in zwei Projekten kommen sich nicht in die Quere', async t => {
  const { T, tiktok, api, login } = await pair(t), b = { project: 'b' }, v = (id, view_count) => ({ id, create_time: 1.79e9, video_description: 'V' + id, view_count });
  T.accounts = { Eins: { followers: 11, videos: [v('1', 5)] }, Zwei: { followers: 22, videos: [v('2', 6), v('3', 7)] } };
  await api('/einrichten', { key: T.key, secret: T.secret }); T.me = 'Eins'; await login('a'); assert.equal((await api('', null, b)).state, 'bereit', 'das zweite Projekt braucht keine neuen Schlüssel');
  // Im Browser ist noch das erste Konto angemeldet: wird gemeldet. Danach umgemeldet und neu verbunden
  await login('b'); assert.deepEqual((await api('', null, b)).also, ['a']); T.me = 'Zwei'; await login('b'); assert.deepEqual([(await api('', null, b)).name, (await api('', null, b)).also, (await api('')).name], ['Zwei', [], 'Eins']);
  const both = async () => { const [x, y] = await Promise.all([api('/zahlen', {}), api('/zahlen', {}, b)]); assert.deepEqual([x.name, x.followers, x.videos.map(v => v.id), y.name, y.followers, y.videos.map(v => v.id)], ['Eins', 11, ['1'], 'Zwei', 22, ['2', '3']]) };
  await both(); T.expire(); await both(); // beide Ausweise gleichzeitig erneuern
  for (const p of ['a', 'b']) await tiktok.draft(p, Readable.from([Buffer.alloc(10)]), { size: 10, type: 'video/mp4' }); assert.deepEqual(T.uploads.map(u => u.me), ['Eins', 'Zwei']);
  await api('/einrichten', { key: T.key, secret: T.secret }); await both(); await api('/trennen', {}); assert.equal((await api('')).state, 'bereit'); assert.equal((await api('/zahlen', {}, b)).followers, 22);
});
test('TikTok: dasselbe Konto an zwei Projekten, eins trennen lässt das andere verbunden', async t => {
  const { T, api, login } = await pair(t), b = { project: 'b' }; await api('/einrichten', { key: T.key, secret: T.secret }); await login('a'); await login('b');
  assert.equal((await api('/trennen', {})).state, 'bereit'); assert.equal((await api('/zahlen', {}, b)).followers, 100); assert.ok(!T.log.some(l => l.includes('/revoke/')));
  await api('/trennen', {}, b); assert.ok(T.log.some(l => l.includes('/revoke/')), 'das letzte Projekt meldet auch bei TikTok ab');
});
test('Dashboard: Kennzahlen pro Kanal und zusammen', () => {
  const P = [{ date: '2026-12-20', channels: ['tiktok', 'instagram'], metrics: { tiktok: { views: 100, likes: 10 }, instagram: { views: 300, shares: 3 } } }, { date: '2026-12-01', channels: ['tiktok'], metrics: { tiktok: { views: 50 } } }, { date: '2026-10-28', channels: ['tiktok'], metrics: { tiktok: { views: 40 } } }, { date: '2026-12-21', channels: ['tiktok'], metrics: {} }];
  const R = Dash.range(P, '2026-12-23', 30); assert.equal(R.from, '2026-11-24'); assert.equal(R.now.length, 3); assert.equal(R.before.length, 1);
  assert.deepEqual(J(Dash.sum(R.now, 'tiktok')), { posts: 3, known: 2, views: 150, mid: 75, react: 10 / 150 * 100, shares: null }); assert.equal(Dash.sum(R.now, '').views, 450); assert.equal(Dash.sum(R.now, 'instagram').shares, 1); assert.equal(Dash.sum([], 'tiktok').react, null);
  const st = [['2026-11-01', 10], ['2026-11-20', 12], ['2026-12-10', 20]].map(([date, followers]) => ({ channel: 'tiktok', date, followers })); assert.deepEqual(J(Dash.followers(st, 'tiktok', R.from)), { now: 20, date: '2026-12-10', diff: 8, since: '2026-11-20' });
  assert.equal(Dash.followers(st.slice(-1), 'tiktok', R.from).diff, null); assert.equal(Dash.followers(st, 'youtube', R.from), null); assert.equal(Dash.followers(st, 'tiktok', '').diff, 10);
  const S = [{ metrics: { youtube: { views: 900, watch: 20, kept: 50, minutes: 300 } } }, { metrics: { youtube: { views: 100, watch: 40, kept: 100, minutes: 60 }, tiktok: { views: 5e4, watch: 3 } } }, { metrics: { youtube: { views: 70 } } }]; assert.deepEqual(J(Dash.watch(S, 'youtube')), { sec: 22, kept: 55, min: 360 }); assert.deepEqual(J(Dash.watch([], 'youtube')), { sec: null, kept: null, min: null });
  const W = Dash.steps(P, 'tiktok', '2026-12-23', 30); assert.equal(W.length, 6); assert.deepEqual(J(W.at(-1)), { key: '2026-12-21', views: 0, posts: 1 }); assert.deepEqual(J(W.at(-2)), { key: '2026-12-14', views: 100, posts: 1 });
  const M = Dash.steps(P, '', '2026-12-23', 0); assert.equal(M.length, 12); assert.deepEqual(J(M.slice(-3).map(x => x.views)), [40, 0, 450]);
});
