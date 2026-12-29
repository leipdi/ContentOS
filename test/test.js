import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = () => fs.mkdtemp(path.join(os.tmpdir(), 'cos-'));
const LOG = path.join(await tmp(), 'log'); process.env.CONTENTOS_CLAUDE = path.join(here, 'falsches-claude.js'); process.env.FAKE_LOG = LOG; process.env.CONTENTOS_DESKTOP = await tmp(); process.env.ANTHROPIC_API_KEY = 'soll-nicht-ankommen';
const { Store } = await import('../src/store.js'), { createServer } = await import('../src/server.js'), { handle, TOOLS } = await import('../src/mcp.js'), { ask } = await import('../src/claude.js');
const log = async () => (await fs.readFile(LOG, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(JSON.parse);
const call = async (s, name, args = {}) => { const r = (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, s)).result; return r.isError ? { fehler: r.content[0].text } : JSON.parse(r.content[0].text) };
const raw = (port, o) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, ...o }, x => { let b = ''; x.on('data', d => b += d); x.on('end', () => ok({ code: x.statusCode, body: b, headers: x.headers })) }); r.on('error', no); r.end(o.data) });

test('Speicher: schreiben, lesen, Papierkorb, kaputte Dateien, gleichzeitige Zugriffe', async () => {
  const s = new Store(await tmp()); await s.set('posts', 'a', { title: 'Ä' }); assert.deepEqual(await s.get('posts', 'a'), { title: 'Ä', id: 'a' });
  for (const id of ['../x', 'a/b', '.', 'con', 'NUL.txt', '', 'a:b']) await assert.rejects(s.set('posts', id, {}), { code: 'invalid_argument' }); await assert.rejects(s.all('../posts'), { code: 'invalid_argument' });
  await fs.writeFile(path.join(s.dir, 'posts', 'kaputt.json'), '{"halb'); assert.deepEqual(Object.keys(await s.all('posts')), ['a']);
  await Promise.all([...Array(40)].map((_, i) => s.set('posts', 'a', { n: i, text: 'x'.repeat(5000) }))); assert.equal((await s.get('posts', 'a')).text.length, 5000); assert.ok(!(await fs.readdir(path.join(s.dir, 'posts'))).some(f => f.endsWith('.tmp')));
  await s.del('posts', 'a'); await s.del('posts', 'a'); assert.equal(await s.get('posts', 'a'), null); assert.equal((await fs.readdir(path.join(s.dir, 'papierkorb'))).length, 1);
});
test('Speicher: gleichzeitige Änderungen am selben Post, unlesbare Dateien werden genannt', async () => {
  const s = new Store(await tmp()), base = { id: 'a', title: 'T', hook: 'alt', caption: '', edit: 1 }; await s.set('posts', 'a', { ...base, caption: 'von Claude', date: '2027-01-01', edit: undefined });
  await s.merge('posts', 'a', base, { ...base, hook: 'neu getippt' }); assert.deepEqual(await s.get('posts', 'a'), { id: 'a', title: 'T', hook: 'neu getippt', caption: 'von Claude', date: '2027-01-01' });
  assert.deepEqual(await s.merge('posts', 'a', { id: 'a', caption: 'x' }, { id: 'a', caption: 'meins' }), { caption: 'von Claude' }); assert.equal((await s.get('posts', 'a')).caption, 'meins', 'eigene Eingabe gewinnt'); await s.merge('posts', 'neu', { x: 1 }, { x: 2 }); assert.equal((await s.get('posts', 'neu')).x, 2);
  await fs.writeFile(path.join(s.dir, 'posts', 'kaputt.json'), '{'); assert.deepEqual(await s.broken(), ['posts/kaputt.json']);
});
test('Verlauf: Tagesstand und Zurückholen', async () => {
  const s = new Store(await tmp()); await s.daily(); assert.equal((await s.history()).length, 0); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { title: 'alt' }); await s.daily(); await s.set('posts', 'a', { title: 'neu' }); await s.set('posts', 'b', {});
  const [h] = await s.history(); await s.restore(h.file); assert.equal((await s.get('posts', 'a')).title, 'alt'); assert.equal(await s.get('posts', 'b'), null); assert.equal((await s.history()).length, 2); await assert.rejects(s.restore('../posts/a.json'));
});
test('Server: Schutz vor fremden Seiten, Dateien, Ereignisse', async t => {
  const s = new Store(await tmp()), srv = await createServer({ store: s }), p = srv.address().port, host = `localhost:${p}`, H = { host, 'x-contentos': '1' }; t.after(() => { srv.closeAllConnections(); srv.close() });
  assert.equal(srv.address().address, '127.0.0.1');
  assert.equal((await raw(p, { path: '/', headers: { host: 'boese.example' } })).code, 403); assert.equal((await raw(p, { path: '/api/db/posts', headers: { host } })).code, 403); assert.equal((await raw(p, { path: '/api/db/posts', headers: { ...H, origin: 'https://boese.example' } })).code, 403); assert.equal((await raw(p, { method: 'POST', path: '/mcp', headers: { host, origin: 'null' }, data: '{}' })).code, 403);
  for (const u of ['/../package.json', '/%2e%2e/package.json', '/..%2fsrc%2fserver.js', '/_blob/..%2f..%2fx.png']) assert.equal((await raw(p, { path: u, headers: H })).code, 404, u);
  const i = await raw(p, { path: '/', headers: { host } }); assert.match(i.body, /local\.js/);
  assert.doesNotMatch(i.body, /<(link|script)[^>]+https?:/, 'die Oberfläche lädt nichts aus dem Netz'); const css = await raw(p, { path: '/fonts/fonts.css', headers: { host } }), woff = [...css.body.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]); assert.equal(woff.length, 10); for (const u of woff) { const r = await raw(p, { path: '/fonts/' + u, headers: { host } }); assert.equal(r.code, 200, u); assert.equal(r.headers['content-type'], 'font/woff2') }
  const ev = new Promise(ok => http.get({ host: '127.0.0.1', port: p, path: '/api/events', headers: { host } }, r => r.on('data', d => /data: "posts"/.test(d) && (ok(true), r.destroy())))); await new Promise(r => setTimeout(r, 100));
  assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x-1', headers: H, data: '{"title":"T"}' })).code, 204); assert.equal(await ev, true); assert.equal(JSON.parse((await raw(p, { path: '/api/db/posts', headers: H })).body)['x-1'].title, 'T');
  assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x', headers: H, data: '[1]' })).code, 400); assert.equal((await raw(p, { method: 'PUT', path: '/api/db/posts/x', headers: H, data: '{' })).code, 400);
  const a = JSON.parse((await raw(p, { method: 'POST', path: '/api/assets', headers: { ...H, 'content-type': 'image/svg+xml' }, data: '<svg xmlns="http://www.w3.org/2000/svg"/>' })).body), b = await raw(p, { path: '/_blob/' + a.id, headers: { host } }); assert.equal(b.code, 200); assert.match(b.headers['content-security-policy'], /default-src 'none'/); assert.equal((await raw(p, { method: 'POST', path: '/api/assets', headers: { ...H, 'content-type': 'text/html' }, data: 'x' })).code, 415);
  const c = await raw(p, { method: 'POST', path: '/api/claude', headers: H, data: JSON.stringify({ prompt: 'ANMELDEFEHLER' }) }); assert.equal(c.code, 502); assert.equal(JSON.parse(c.body).code, 'claude_login'); assert.equal((await raw(p, { method: 'POST', path: '/api/claude', headers: H, data: '{"prompt":"LIMIT"}' })).code, 429);
});
test('Claude Code: Aufruf ohne Werkzeuge, ohne API-Schlüssel, abbrechbar', async () => {
  assert.equal((await ask({ prompt: 'hallo "; rm -rf / & %PATH%', images: [{ type: 'image/png', data: 'aGk=' }] })).text, 'Antwort mit Umlauten: äöüß'); let l = (await log()).at(-1); assert.equal(l.t, 'hallo "; rm -rf / & %PATH%'); assert.equal(l.images, 1); assert.equal(l.key, false); assert.equal(l.a[l.a.indexOf('--tools') + 1], ''); assert.ok(l.a.includes('--strict-mcp-config') && l.a.includes('--safe-mode') && !l.a.includes('--allowedTools'));
  await ask({ prompt: 'x', web: true }); l = (await log()).at(-1); assert.equal(l.a[l.a.indexOf('--tools') + 1], 'WebSearch'); await assert.rejects(ask({ prompt: ' ' }), { code: 'invalid_request' }); await assert.rejects(ask({ prompt: 'x', images: [{ type: 'image/svg+xml', data: '' }] }), { code: 'image_rejected' });
  const ac = new AbortController(); setTimeout(() => ac.abort(), 300); await assert.rejects(ask({ prompt: 'LANGSAM', signal: ac.signal }), { code: 'cancelled' }); await assert.rejects(ask({ prompt: 'LANGSAM', timeout: 300 }), { code: 'timeout' });
});
test('MCP: ganzer Ablauf von Projekt bis Auswertung', async () => {
  const s = new Store(await tmp()); assert.match((await call(s, 'list_formats')).formate[0].id, /mythos/); assert.match((await call(s, 'get_project')).fehler, /noch kein Projekt/); assert.match((await call(s, 'save_project', {})).fehler, /Namen/);
  await call(s, 'save_project', { name: 'Werkstatt', goal: 2, days: [1, 4], channels: ['instagram'], pillars: [{ name: 'Holz' }, { name: 'Alltag' }] }); assert.match((await call(s, 'save_project', { name: 'x', channels: ['myspace'] })).fehler, /Unbekannter Kanal/);
  const r = await call(s, 'create_posts', { posts: [{ title: 'Eins', format: 'drei', hook: 'Drei Dinge', date: 'next' }, { title: 'Zwei', date: 'next', pillar: 'alltag', beats: [{ name: 'Hook', text: 'Los' }, { name: 'Ende', text: 'Fertig' }] }] }); const [a, b] = r.angelegt; assert.notEqual(a.datum, b.datum); for (const x of [a, b]) assert.ok(['Montag', 'Donnerstag'].includes(x.tag)); assert.equal(b.status, 'skript'); assert.equal(b.thema, 'Alltag'); assert.equal(b.hook, 'Los'); assert.equal((await s.get('posts', a.id)).beats[0].x, 'Drei Dinge'); assert.equal((await s.get('posts', a.id)).beats.length, 5);
  assert.match((await call(s, 'create_posts', { posts: [{ title: 'ok' }, { title: 'x', pillar: 'Nix' }] })).fehler, /gibt es in Werkstatt nicht/); assert.equal((await call(s, 'list_posts')).anzahl, 2, 'bei Fehlern wird nichts halb angelegt');
  for (const x of [{ date: '2026-02-30' }, { date: 'morgen' }, { time: '25:00' }, { status: 'fertig' }, { quatsch: 1 }, { beats: [{ name: 'x' }] }]) assert.ok((await call(s, 'update_post', { id: a.id, ...x })).fehler, JSON.stringify(x));
  const u = (await call(s, 'update_post', { id: a.id, status: 'live' })).gespeichert; assert.equal(u.titel, 'Eins'); assert.equal(u.skript.length, 5); const o = await call(s, 'overview'); assert.equal(o.projekte[0].diese_woche_gepostet, 1);
  await s.set('posts', 'n', { project: a.projekt, status: 'idee', hook: '', beats: [{ k: 'Notiz', x: 'lange Notiz' }] }); await call(s, 'update_post', { id: 'n', hook: 'Neu' }); const n = await s.get('posts', 'n'); assert.equal(n.hook, 'Neu'); assert.equal(n.beats[0].x, 'lange Notiz', 'Notiz bleibt beim Setzen des Hooks'); await s.del('posts', 'n');
  await call(s, 'log_results', { post: a.id, channel: 'instagram', views: 900, followers: 120 }); assert.equal((await call(s, 'results')).posts[0].zahlen.instagram.views, 900); assert.equal((await call(s, 'results')).follower[0].follower, 120); await call(s, 'add_learning', { text: 'Zahlen im Hook helfen' }); const g = await call(s, 'get_project'); assert.equal(g.erkenntnisse[0].t, 'Zahlen im Hook helfen'); assert.equal(g.staerkste_posts[0].aufrufe, 900);
  await Promise.all([...Array(20)].map((_, i) => call(s, 'add_learning', { text: 'n' + i }))); assert.equal((await s.list('projects'))[0].learn.length, 21, 'gleichzeitige Änderungen gehen nicht verloren');
  assert.match((await call(s, 'save_project', { project: 'Werkstatt', name: ' ' })).fehler, /leer/); assert.match((await call(s, 'add_learning', { text: ' ' })).fehler, /leer/); await call(s, 'save_project', { name: 'Zweites' }); assert.match((await call(s, 'results')).fehler, /Welches Projekt/); assert.match((await call(s, 'add_inspiration', { project: 'Zweites', idea: 'x', url: 'javascript:alert(1)' })).fehler, /ungültig/); assert.ok(!TOOLS.some(t => /delete|publish/.test(t.name)));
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
test('Animationen: jede Vorlage zeichnet, Vorschläge passen zum Post', async () => {
  const w = {}, code = await fs.readFile(path.join(here, '../app/motion.js'), 'utf8'); new Function('window', code)(w); const { TPL, CATS, FORMATS, draw, suggest } = w.Motion;
  const nums = [], c = new Proxy({ font: '10px x' }, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: String(s).length * parseFloat(o.font.match(/([\d.e-]+)px/)[1]) * .5 }) : (...a) => { nums.push(...a.filter(x => typeof x === 'number')) }, set: (o, k, v) => { o[k] = v; return true } }), P = { main: '#1b1b1e', accent: '#ffffff', font: 'x' };
  for (const [tpl, t] of Object.entries(TPL)) { assert.ok(CATS.some(x => x[0] === t.cat), tpl); for (const [W, H] of Object.values(FORMATS)) for (const bg of ['main', 'accent', 'green']) for (const leer of [false, true]) for (const dur of [2, t.dur]) for (const x of [0, .3, .6, .99]) { draw(c, W, H, x * dur, { tpl, dur, bg, ...Object.fromEntries(t.fields.map(f => [f[0], leer ? '' : f[3]])) }, P); assert.ok(nums.every(Number.isFinite), `${tpl} ${W}x${H} ${x} leer=${leer}`); nums.length = 0 } }
  const S = p => suggest(p).map(x => x.tpl), b = (...x) => x.map(v => ({ k: 'Teil', x: v }));
  assert.equal(S({ hook: 'Falsch gedacht', m: 'mythos', beats: b('Falsch gedacht', 'Weil alle es sagen', 'Es ist anders', 'Ende') })[0], 'mythos');
  assert.equal(suggest({ hook: '80 % brechen ab' }).find(x => x.tpl === 'ring').vals.num, '80'); assert.equal(suggest({ hook: 'Das kostet 1.200 Euro' }).find(x => x.tpl === 'zahl').vals.num, '1.200'); assert.ok(!S({ hook: 'Mein Plan für 2027' }).includes('zahl'));
  assert.ok(S({ title: 'Kaffee oder Tee?' }).includes('umfrage')); assert.ok(S({ title: 'Wie fange ich an?' }).includes('suche')); assert.equal(suggest({ title: 'Hallo #ki @wer' })[0].vals.text, 'Hallo'); assert.deepEqual(S({}), ['ende']);
  for (const x of suggest({ hook: '„Einfach machen, nicht reden“, sagt Oma. 3 Tage Licht statt Technik?', beats: b('a', 'b', 'c') })) for (const k of Object.keys(x.vals)) assert.ok(TPL[x.tpl].fields.some(f => f[0] === k), x.tpl + '.' + k);
});
