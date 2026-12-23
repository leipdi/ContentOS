// YouTube: läuft bei npm test mit, gegen ein nachgestelltes YouTube
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { fakeYouTube } from './falsches-youtube.js';
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-'));
process.env.CONTENTOS_KONTO = await tmp();
const { YouTube, details } = await import('../src/youtube.js'), { Store } = await import('../src/store.js'), { createServer } = await import('../src/server.js');

// Verbunden über den echten Weg: Schlüssel eintragen, bei Google anmelden, zurück zu ContentOS
async function pair(t, ready) {
  const Y = await fakeYouTube(); process.env.CONTENTOS_YOUTUBE = Y.url; const store = new Store(await tmp()), youtube = new YouTube(store.dir); youtube.wait = 1; const srv = await createServer({ store, youtube }), port = srv.address().port, base = `http://localhost:${port}`;
  t.after(() => { srv.closeAllConnections(); srv.close(); Y.close(); delete process.env.CONTENTOS_YOUTUBE });
  const api = async (p, body, o = {}) => { const r = await fetch(`${base}/api/youtube${p}${p.includes('?') ? '&' : '?'}project=${o.project || 'a'}`, { headers: { 'X-ContentOS': '1', ...o.headers }, ...(body ? { method: 'POST', body: o.raw ? body : JSON.stringify(body) } : {}) }); return r.json() };
  const login = async project => (await fetch((await api('/beginnen', {}, { project })).url)).text(); if (ready) { await api('/einrichten', { key: Y.key, secret: Y.secret }); assert.match(await login(), /ist verbunden/) }
  const put = async (post, video, q = {}) => { const k = await api('/vorbereiten', { post, title: 'Titel', kids: false, ...q }); if (k.code) return k; const r = await api('/hochladen?karte=' + k.karte, video, { raw: true, headers: { 'Content-Type': 'video/mp4' } }); await youtube.jobs.get(post)?.run; return r };
  return { Y, store, youtube, base, port, api, login, put };
}
const md5 = b => createHash('md5').update(b).digest('hex'), MB = 1048576, video = (id, o) => ({ id, title: 'Video ' + id, publishedAt: '2026-12-01T17:00:00Z', views: 10, ...o });

test('YouTube: einrichten, anmelden, Schlüssel bleiben im Server', async t => {
  const { Y, youtube, base, api, login } = await pair(t), set = async (key, secret) => { const r = await api('/einrichten', { key, secret }); return r.code || r.state };
  assert.equal((await api('')).state, 'aus'); assert.equal((await api('/beginnen', {})).code, 'youtube_no_app');
  assert.deepEqual([await set('kurz', Y.secret), await set(Y.key, ''), await set(Y.key, '••••••••••••'), await set(Y.key, Y.key)], ['youtube_key_format', 'youtube_secret_format', 'youtube_masked', 'youtube_same_keys']); assert.deepEqual(Y.log, [], 'dafür wird Google nicht gefragt');
  assert.equal(await set(Y.key, 'GOCSPX-falschfalsch'), 'bereit'); assert.match(await login(), /nicht geklappt/); let s = await api(''); assert.equal(s.problem, 'bad_app'); assert.match(s.said, /^invalid_client/); assert.equal((await api('')).problem, '', 'nur einmal melden');
  await set(` ${Y.key}\n`, Y.secret); Y.deny = true; await login(); assert.equal((await api('')).problem, 'denied'); Y.deny = false; Y.noChannel = true; await login(); s = await api(''); assert.deepEqual([s.problem, s.state], ['no_channel', 'bereit']); Y.noChannel = false;
  // Schnittstelle noch nicht eingeschaltet: Die Meldung kommt, die Anmeldung bleibt
  Y.off = 'accessNotConfigured'; await login(); s = await api(''); assert.deepEqual([s.problem, s.state], ['api_off', 'verbunden']); assert.doesNotMatch(s.said, /</); Y.off = '';
  assert.match(await login(), /ist verbunden/); s = await api(''); assert.deepEqual(s, { state: 'verbunden', name: 'Testkanal', also: [], numbers: true, watch: true, upload: true, jobs: {}, problem: '', said: '' });
  assert.doesNotMatch(JSON.stringify(s), /ya29|1\/\/|GOCSPX/); if (process.platform !== 'win32') assert.equal((await fs.stat(youtube.file)).mode & 0o777, 0o600);
  assert.match(await (await fetch(base + '/?code=x&state=y')).text(), /nicht geklappt/); assert.equal((await api('')).state, 'verbunden'); assert.match(await (await fetch(base + '/')).text(), /youtube\.js/, 'die Startseite bleibt die Startseite');
  assert.equal((await fetch(`${base}/api/youtube?project=a`)).status, 403, 'ohne Kopfzeile kein Zugriff'); assert.equal((await api('/trennen', {})).state, 'bereit'); assert.ok(Y.log.includes('POST /revoke'));
});
test('YouTube: Zahlen mit Sehdauer über mehrere Seiten, privat bleibt draußen erkennbar', async t => {
  const { Y, api } = await pair(t, true); let d = await api('/zahlen', {}); assert.deepEqual([d.followers, d.videos, d.late], [100, [], null], 'Kanal ohne Videos');
  Y.videos = [...Array(120)].map((_, i) => video('v' + i, { views: i, likes: 1, comments: 2, ...(i > 2 ? { watch: 21.44, kept: 61.27, minutes: 40, shares: 3 } : {}), ...(i === 119 ? { privacy: 'private' } : {}), ...(i === 118 ? { live: 'upcoming' } : {}) }));
  d = await api('/zahlen', {}); assert.equal(d.videos.length, 119); assert.deepEqual(d.videos[5], { id: 'v5', at: Date.parse('2026-12-01T17:00:00Z'), title: 'Video v5', text: '', privacy: 'public', views: 5, likes: 1, comments: 2, watch: 21.4, kept: 61.3, minutes: 40, shares: 3 });
  assert.equal(d.videos[0].watch, undefined, 'YouTube hat die Sehdauer noch nicht'); assert.equal(d.videos.at(-1).privacy, 'private'); Y.hidden = true; Y.watchOff = true; d = await api('/zahlen', {}); assert.equal(d.followers, null); assert.equal(d.late.code, 'api_off'); assert.equal(d.videos[5].views, 5, 'ohne Sehdauer kommen die übrigen Zahlen trotzdem');
});
test('YouTube: Ausweis wird erneuert, abgelaufene Anmeldung und fehlende Rechte werden gemeldet', async t => {
  const { Y, api, login, put } = await pair(t, true); Y.videos = [video('x')]; Y.expire(); Y.log = [];
  await Promise.all([api('/zahlen', {}), api('/zahlen', {})]); assert.equal(Y.log.filter(l => l === 'POST /token').length, 1, 'nur einmal erneuern'); assert.equal((await api('/zahlen', {})).videos.length, 1, 'der alte refresh_token gilt weiter');
  Y.off = 'quotaExceeded'; assert.equal((await api('/zahlen', {})).code, 'youtube_quota'); Y.off = ''; Y.forget(); assert.equal((await api('/zahlen', {})).code, 'youtube_signed_out'); assert.equal((await api('')).state, 'anmelden'); assert.equal((await put('p', Buffer.alloc(5))).code, 'youtube_signed_out');
  Y.scopes = 'https://www.googleapis.com/auth/youtube.readonly'; await login(); const s = await api(''); assert.deepEqual([s.numbers, s.watch, s.upload], [true, false, false]); assert.equal((await put('p', Buffer.alloc(5))).code, 'youtube_scope');
});
test('YouTube: Hochladen ist ohne Auswahl privat, der Post merkt sich das Video', async t => {
  const { Y, store, youtube, api, put } = await pair(t, true), small = randomBytes(3e5); await store.set('posts', 'p', { id: 'p', project: 'a', title: 'T', ext: { tiktok: '7' } });
  await put('p', small, { text: 'Text', tags: ['#eins', 'zwei', 'eins'] }); assert.deepEqual(Y.uploads[0], { id: 'vid00000001', me: 'Testkanal', size: 3e5, parts: 1, type: 'video/mp4', hash: md5(small), meta: { snippet: { title: 'Titel', description: 'Text', tags: ['eins', 'zwei'] }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: false } } });
  const p = await store.get('posts', 'p'); assert.deepEqual(p.ext, { tiktok: '7', youtube: 'vid00000001' }); assert.equal(p.hoch.youtube.privacy, 'private'); assert.equal(p.posted, undefined, 'privat ist nicht gepostet'); assert.equal((await api('')).jobs.p.state, 'fertig');
  await put('p', small, { privacy: 'public', ad: true }); assert.equal(Y.uploads[1].meta.status.privacyStatus, 'public'); assert.equal(Y.uploads[1].meta.paidProductPlacementDetails.hasPaidProductPlacement, true); assert.equal((await store.get('posts', 'p')).posted.youtube, true);
  const at = new Date(Date.now() + 864e5).toISOString(); await put('p', small, { at }); assert.deepEqual([Y.uploads[2].meta.status.privacyStatus, Y.uploads[2].meta.status.publishAt], ['private', at]); assert.equal((await store.get('posts', 'p')).hoch.youtube.plan, Date.parse(at));
  Y.status = { uploadStatus: 'rejected', rejectionReason: 'duplicate' }; await put('q', small); assert.deepEqual([(await api('')).jobs.q.state, (await api('')).jobs.q.error], ['abgelehnt', 'duplicate']); assert.equal(await store.get('posts', 'q'), null, 'ein gelöschter Post wird nicht neu angelegt');
  assert.ok(!(await fs.readdir(os.tmpdir())).some(f => f.startsWith('contentos-youtube-')), 'keine Reste'); assert.equal((await put('p', Buffer.alloc(0))).code, 'youtube_empty'); assert.equal(youtube.running('p'), false);
});
test('YouTube: große Videos in Teilen, Störungen führen nie zu einem zweiten Video', async t => {
  const { Y, api, put, youtube } = await pair(t, true), big = Buffer.alloc(20 * MB + 7, 'abc'); await put('a', big); assert.deepEqual([Y.uploads[0].parts, Y.uploads[0].hash], [3, md5(big)]);
  Y.drop = 2; await put('b', big); assert.equal(Y.uploads[1].hash, md5(big), 'geht dort weiter, wo YouTube aufgehört hat'); Y.lose = true; await put('c', big); assert.equal(Y.uploads.length, 3); assert.equal((await api('')).jobs.c.state, 'fertig', 'verlorene Antwort wird nachgefragt');
  const slow = youtube.access; let n = 0; youtube.access = function (...a) { if (++n === 3) Y.expire(); return slow.apply(this, a) }; await put('d', big); youtube.access = slow; assert.equal(Y.uploads[3].hash, md5(big), 'abgelaufener Ausweis mittendrin');
  Y.refuse = [400, 'uploadLimitExceeded']; await put('e', big); assert.equal((await api('')).jobs.e.error, 'limit'); assert.equal(Y.uploads.length, 4);
});
test('YouTube: Angaben werden vor dem Hochladen geprüft', () => {
  const q = { title: 'T', kids: false }, code = o => { try { details({ ...q, ...o }); return 'ok' } catch (e) { return e.code } }, now = Date.now();
  assert.deepEqual([code({}), code({ title: '' }), code({ title: 'x'.repeat(101) }), code({ title: 'a<b' }), code({ text: 'x'.repeat(5001) }), code({ kids: undefined }), code({ at: new Date(now - 1e6).toISOString() }), code({ at: 'quatsch' }), code({ at: new Date(now + 1e7).toISOString(), privacy: 'public' }), code({ at: new Date(now + 1e7).toISOString() })], ['ok', 'title', 'title', 'title', 'text', 'kids', 'past', 'past', 'past', 'ok']);
  assert.equal(details({ ...q, privacy: 'quatsch' }).privacy, 'private'); assert.ok(details({ ...q, tags: Array(200).fill(0).map((_, i) => 'wort' + i) }).body.snippet.tags.join(',').length <= 500);
});
test('YouTube: zwei Projekte mit eigenen Schlüsseln, Trennen lässt das andere in Ruhe', async t => {
  const { Y, api, login } = await pair(t, true), b = { project: 'b' }, first = [Y.key, Y.secret]; assert.equal((await api('', null, b)).state, 'bereit', 'dieselben Schlüssel gelten erst einmal auch hier'); await login('b'); assert.deepEqual((await api('', null, b)).also, ['a']);
  await api('/trennen', {}, b); assert.ok(!Y.log.includes('POST /revoke')); assert.equal((await api('/zahlen', {})).followers, 100);
  Y.key = '456-def.apps.googleusercontent.com'; Y.secret = 'GOCSPX-anderesgeheim'; Y.me = 'Zweiter'; await api('/einrichten', { key: Y.key, secret: Y.secret }, b); assert.match(await login('b'), /ist verbunden/); assert.deepEqual([(await api('', null, b)).name, (await api('')).name, (await api('')).state], ['Zweiter', 'Testkanal', 'verbunden']);
  [Y.key, Y.secret] = first; assert.match(await login('a'), /ist verbunden/, 'das erste Projekt behält seine Schlüssel');
});
