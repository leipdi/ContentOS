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
const { Store } = await import('../src/store.js'), { Merge } = await import('../src/shared.js'), { sweep } = await import('../src/claude.js'), { createServer } = await import('../src/server.js'), { handle, TOOLS } = await import('../src/mcp.js'), { ask, agent } = await import('../src/claude.js');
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
  const offen = { ...alt, title: 'getippt' }; assert.deepEqual(J(Merge.adopt(offen, [alt], { ...alt, v: 5, title: 'X', caption: 'Y' })), ['caption']); assert.deepEqual(offen, { ...alt, v: 5, title: 'getippt', caption: 'Y' });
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
test('Sicherung: Bilder sind dabei, beschädigte Dateien werden genannt', async () => {
  const s = new Store(await tmp()), bild = path.join(s.dir, 'assets', 'logo.png'); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', {}); await fs.writeFile(bild, 'bild'); await fs.writeFile(path.join(s.dir, 'posts', 'b.json'), '{"halb');
  await s.daily(); const [h] = await s.history(); assert.equal(h.fehlt, 1); assert.deepEqual(await s.broken(), ['posts/b.json']); await fs.rm(bild); await s.restore(h.file); assert.equal(await fs.readFile(bild, 'utf8'), 'bild'); assert.equal(await fs.readFile(path.join(s.dir, 'posts', 'b.json'), 'utf8'), '{"halb', 'die beschädigte Datei bleibt liegen');
});
test('Claude: der Arbeitsordner verschwindet nach dem Auftrag', async () => {
  const mine = async () => (await fs.readdir(os.tmpdir())).filter(f => /^contentos-\w{6}$/.test(f)).sort(), vorher = await mine(), s = new Store(await tmp());
  await ask({ prompt: 'x' }); await agent({ prompt: 'Hallo', dir: s.dir }); await assert.rejects(ask({ prompt: 'LIMIT' })); assert.deepEqual(await mine(), vorher);
  const t = await tmp(), alt = path.join(t, 'contentos-Ab12Cd'), neu = path.join(t, 'contentos-Ef34Gh'), fremd = path.join(t, 'contentos-projekt'); for (const d of [alt, neu, fremd]) await fs.mkdir(d); const z = new Date(Date.now() - 864e5); await fs.utimes(alt, z, z); await fs.utimes(fremd, z, z);
  await sweep(t); assert.deepEqual((await fs.readdir(t)).sort(), ['contentos-Ef34Gh', 'contentos-projekt']);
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
test('MCP: Schnitt lesen und ändern', async () => {
  const s = new Store(await tmp()); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'leer', { project: 'p', title: 'L' }); assert.match((await call(s, 'get_edit', { id: 'leer' })).fehler, /noch keinen Schnitt/);
  const words = 'Das dauert nur fünf Minuten am Tag.'.split(' ').map((w, i) => ({ w, s: 0, a: i, b: i + .8 })); await s.set('posts', 'a', { project: 'p', title: 'A', edit: { files: [['x.mp4', 1]], segs: [{ s: 0, a: 0, b: 8, on: true }], cuts: [], ov: [], words, E: {}, heard: true, rev: '1' } });
  const g = await call(s, 'get_edit', { id: 'a' }); assert.match(g.transkript, /fünf\[3\]/); assert.ok(g.vorlagen.some(x => x.startsWith('zahl')) && !g.vorlagen.some(x => x.startsWith('bild')));
  const r = await call(s, 'edit_video', { id: 'a', remove: [[5, 6]], strong: [4], fix: [{ i: 3, w: '5' }], graphics: [{ at: 3, tpl: 'zahl', mode: 'voll', v: { num: '5', unit: 'Minuten' } }] }); assert.ok(r.gespeichert.laenge_sekunden < 7); assert.equal(r.gespeichert.grafiken[0].felder.num, '5');
  const e = (await s.get('posts', 'a')).edit; assert.notEqual(e.rev, '1'); assert.equal(e.words[3].w, '5'); assert.equal(e.words[4].k, 1); assert.match((await call(s, 'edit_video', { id: 'a', graphics: [{ at: 3, tpl: 'zahl', v: { num: 5 } }] })).fehler, /string erwartet/);
  assert.ok(!JSON.stringify((await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, s)).result).includes('"free"'));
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
