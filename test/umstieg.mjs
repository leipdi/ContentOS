// Nur für den Test-Installer: prüft den Wechsel von der veröffentlichten Fassung zur neuen und zurück, mit den normalen Ordnern der App.
// Aufruf: node umstieg.mjs <App> <alt|neu|zurueck|wieder> <Ordner für Merkzettel>
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { _electron } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const [exe, phase, note] = process.argv.slice(2), data = process.env.CONTENTOS_DATA || path.join(os.homedir(), 'ContentOS-Daten'), port = process.env.CONTENTOS_PORT || 4870, memo = path.join(note, 'stand.json');
const args = [...(process.env.PROFIL ? [`--user-data-dir=${process.env.PROFIL}`] : []), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FEHL', `[${phase}]`, n, x) };
const same = (n, a, b) => { try { assert.deepEqual(a, b); ok(n, true) } catch (e) { ok(n, false, e.message.slice(0, 900)) } };
const COLS = ['projects', 'posts', 'stats', 'formats', 'inspo', 'config'];
const files = () => Object.fromEntries(COLS.flatMap(c => fs.existsSync(path.join(data, c)) ? fs.readdirSync(path.join(data, c)).filter(f => f.endsWith('.json')).map(f => [`${c}/${f.slice(0, -5)}`, JSON.parse(fs.readFileSync(path.join(data, c, f), 'utf8'))]) : []));
const assets = () => { const d = path.join(data, 'assets'); return fs.existsSync(d) ? fs.readdirSync(d).sort().map(f => [f, fs.statSync(path.join(d, f)).size]) : [] };
const read = (c, id) => JSON.parse(fs.readFileSync(path.join(data, c, id + '.json'), 'utf8'));
const until = async (what, f, t = 30000) => { const end = Date.now() + t; for (;;) { let v; try { v = await f() } catch {} if (v) return v; if (Date.now() > end) throw Error('Zu lange gewartet: ' + what); await new Promise(r => setTimeout(r, 100)) } };
const app = await _electron.launch({ executablePath: exe, args, env: { ...process.env, CONTENTOS_CLAUDE: 'gibt-es-nicht' }, timeout: 40000 }), p = await app.firstWindow();
p.on('pageerror', e => ok('Fehler in der Seite', false, e.message)); 
const views = async () => { for (const v of ['heute', 'ideen', 'plan', 'motion', 'zahlen', 'mehr']) { await p.evaluate(v => { location.hash = v }, v); await p.waitForTimeout(350); ok(`Bereich ${v} wird gezeigt`, await p.evaluate(() => (document.querySelector('main') || document.body).innerText.length > 40)) } };
const stage = async (id, s) => { await p.evaluate(([id, s]) => { S.stage = s; location.hash = 'p-' + id; if (S.view === 'post' && S.id === id) { S.stage = s; render() } }, [id, s]); await p.waitForTimeout(500); await p.evaluate(s => { if (S.stage !== s) { S.stage = s; render() } }, s) };
const stages = async id => { for (const s of ['skript', 'aufnahme', 'posten', 'ergebnis']) { await stage(id, s); await p.waitForTimeout(250); ok(`Post ${id}: ${s} wird gezeigt`, await p.evaluate(() => document.body.innerText.length > 80)) } };
const cutOpen = async id => { await stage(id, 'schnitt'); await until('Schnitt öffnet sich mit der gespeicherten Aufnahme', () => p.evaluate(id => X.id === id && X.srcs.length === 1 && !!document.querySelector('#ev'), id)); await p.waitForTimeout(500) };
const shot = n => p.screenshot({ path: path.join(note, n + '.png') });
const browser = () => p.evaluate(async () => ({ probe: await (await idb.get('probe'))?.text(), aufnahme: Object.values(await idb.get('p1') || {}).map(t => t.blob.size), merk: localStorage.getItem('cos.merk') }));
try {
  await p.waitForFunction(() => typeof S !== 'undefined' && S.ready, null, { timeout: 40000 }); const neu = await p.evaluate(() => typeof Film !== 'undefined');
  console.log('Adresse', p.url(), 'Profil', await app.evaluate(({ app }) => app.getPath('userData')), 'neue Fassung', neu, 'Einträge', Object.keys(files()).length); ok('Richtige Fassung gestartet', neu === ['neu', 'wieder'].includes(phase));
  if (phase === 'alt') {
    ok('Der Datenordner war vorher leer', !Object.keys(files()).some(k => k.startsWith('posts/')));
    await p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillText('ä', 90, 60);
      const png = await new Promise(r => c.toBlob(r, 'image/png')), up = await assets.upload(new File([png], 'logo.png', { type: 'image/png' }));
      save('projects', { ...blank(TPL_PROJ[0]), id: 'test', name: 'Testprojekt äöü', logo: up.id }); setPid('test');
      const day = '2026-12-28', mk = (id, o) => save('posts', { id, project: 'test', title: 'Post ' + id, status: 'dreh', pillar: '', format: '', channels: [], date: day, time: '18:00', hook: 'Der Anfang', beats: [{ k: 'Hook', s: 3, h: '', x: 'Hallo zusammen, das ist ein Test' }, { k: 'Kern', s: 8, h: 'ruhig', x: 'Hier steht der Kern.' }], shots: [{ t: 'Nahaufnahme', d: true }], caption: 'Text darunter', tags: '#test', metrics: {}, created: Date.now(), ...o });
      mk('p1'); mk('p2', { status: 'live', metrics: { reach: 1234, likes: 56 } }); mk('p3', { date: null, status: 'idee' });
      save('stats', { id: 's1', project: 'test', date: '2026-12-20', channel: 'instagram', followers: 1200 }); save('formats', { id: 'f1', project: 'test', name: 'Eigenes Format', use: 'Probe', m: 'x', b: [['Eins', 3, 'Hinweis']] }); save('inspo', { id: 'i1', project: 'test', t: 'Vorbild', url: 'https://example.com' });
      await idb.set('probe', new Blob(['hallo'])); ls.set('merk', { a: 1 });
      const st = c.captureStream(25), rec = new MediaRecorder(st, { mimeType: 'video/webm' }), parts = []; rec.ondataavailable = e => parts.push(e.data); rec.start(); const t0 = performance.now(); await new Promise(r => { const f = () => { const t = performance.now() - t0; x.fillStyle = `hsl(${t / 20},70%,50%)`; x.fillRect(0, 0, 320, 240); t < 6000 ? setTimeout(f, 40) : r() }; f() }); rec.stop(); await new Promise(r => rec.onstop = r);
      await idb.set('p1', { 0: { blob: new Blob(parts, { type: 'video/webm' }), len: 6 } });
    });
    await until('Posts gespeichert', () => ['p1', 'p2', 'p3'].every(i => read('posts', i).title)); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForFunction(() => typeof S !== 'undefined' && S.ready); await cutOpen('p1');
    await p.evaluate(() => { change(() => { X.words = ['Hallo', 'zusammen', 'das', 'ist', 'ein', 'Test'].map((w, i) => ({ w, s: 0, a: .5 + i * .6, b: .9 + i * .6 })); X.heard = true; X.segs = [{ s: 0, a: 0, b: 5, on: true }, { s: 0, a: 5, b: X.srcs[0].dur, on: false }]; X.ov = [{ ...Edit.graphic({ tpl: 'zahl', t: 1, v: { num: '42' } }, [], GFX, uid), s: 0, id: 'g1' }] }); X.E = { ...X.E, capStyle: 'box', cap: true }; keepEdit() });
    await until('Schnitt gespeichert', () => read('posts', 'p1').edit?.ov?.length === 1); await p.waitForTimeout(1500);
    fs.writeFileSync(memo, JSON.stringify({ files: files(), assets: assets(), browser: await browser() }));
  }
  if (phase === 'neu') {
    const m = JSON.parse(fs.readFileSync(memo)); same('Alle Einträge sind nach dem Start unverändert da', files(), m.files); same('Bilder sind da', assets(), m.assets); same('Aufnahmen und Merkliste im Fenster sind da', await browser(), m.browser);
    ok('Seite sieht das Projekt', await p.evaluate(() => S.projects.test?.name) === 'Testprojekt äöü'); await views(); await stages('p1'); await cutOpen('p1');
    same('Wörter und Grafik im Schnitt', await p.evaluate(() => [X.words.map(w => w.w).join(' '), X.ov.map(o => o.tpl + o.v.num), X.E.capStyle, X.segs.map(s => s.on)]), ['Hallo zusammen das ist ein Test', ['zahl42'], 'box', [true, false]]); await shot('1-neu-schnitt');
    await p.goto(p.url().split('#')[0]); await p.waitForFunction(() => typeof S !== 'undefined' && S.ready); await p.waitForTimeout(800); same('Nur ansehen ändert keinen Inhalt', Object.fromEntries(Object.entries(files()).map(([k, { v, edit, ...d }]) => [k, d])), Object.fromEntries(Object.entries(m.files).map(([k, { v, edit, ...d }]) => [k, d])));
    // Jetzt alles benutzen, was es in der alten Fassung nicht gibt
    await cutOpen('p1'); const n = await p.evaluate(async () => {
      const own = Object.keys(GFX).filter(k => !needsPic(GFX[k]) && k !== 'zahl'), neue = own.slice(-16);
      change(() => { X.ov.push({ ...Edit.graphic({ tpl: 'plakat', t: 3.2, d: 1.2 }, [], GFX, uid), s: 0, id: 'g2', x: .1, y: .2, gr: 1.4 }) }); X.E = { ...X.E, turn: Object.keys(TURNS).at(-1), feel: 'hand' }; keepEdit(); await new Promise(r => setTimeout(r, 1200));
      const pr = plain(S.projects.test); pr.spell = [['tesst', 'Test']]; pr.deals = [{ id: 'd1', n: 'Partner', state: 'zugesagt', due: '2027-01-05', fee: 100 }]; save('projects', pr);
      const q = plain(S.posts.p1); q.deal = 'd1'; q.ask = { t: 'Wie geht das?', by: 'jemand' }; save('posts', q);
      const f = plain(S.posts.p3); f.film = { on: true, ...Film.direct({}, { format: '9:16', feel: 'hand', trans: 'kreis', scenes: neue.map(tpl => ({ tpl, v: Object.fromEntries(GFX[tpl].fields.map(x => [x[0], x[3]])) })) }, { GFX, id: uid }).film }; f.status = 'schnitt'; save('posts', f);
      ls.set('mot', { tpl: 'plakat', feel: 'hand' }); return f.film.scenes.length });
    ok('Video aus Grafiken angelegt', n === 16, n + ' Szenen'); await until('Neue Inhalte gespeichert', () => read('posts', 'p3').film && read('posts', 'p1').deal && read('projects', 'test').deals && read('posts', 'p1').edit.ov.length === 2); await p.waitForTimeout(1500);
    await stage('p3', 'schnitt'); await p.waitForTimeout(1200); await shot('2-neu-video-aus-grafiken'); fs.writeFileSync(memo, JSON.stringify({ files: files(), assets: assets(), browser: await browser() }));
  }
  if (phase === 'zurueck') {
    const m = JSON.parse(fs.readFileSync(memo)); same('5.0.0 liest alle Einträge', files(), m.files); same('Bilder sind da', assets(), m.assets); same('Aufnahmen sind da', await browser(), m.browser); await views(); await stages('p1'); await stages('p3');
    await stage('p3', 'schnitt'); await p.waitForTimeout(600); await shot('3-alt-video-aus-grafiken'); await cutOpen('p1'); console.log('In 5.0.0 im Schnitt:', JSON.stringify(await p.evaluate(() => [X.ov.map(o => o.tpl), env().gfx.map(g => g.o.tpl), X.E.turn, X.E.feel]))); await shot('4-alt-schnitt');
    await p.evaluate(async () => { X.t = 3.4; paint(); X.selO = 'g2'; edDraw(); edPanel() }).catch(e => ok('Unbekannte Grafik in 5.0.0 antippen', false, e.message.split('\n')[0]));
    // In der alten Fassung weiterarbeiten: Neues darf dabei nicht verloren gehen
    await p.evaluate(() => { X.selO = null; X.E = { ...X.E, capStyle: 'mark' }; keepEdit() }); await until('Schnitt in 5.0.0 geändert', () => read('posts', 'p1').edit.E.capStyle === 'mark'); await p.evaluate(() => { for (const i of ['p1', 'p3']) save('posts', { ...S.posts[i], title: 'In 5.0.0 geändert' }); save('projects', { ...S.projects.test, tone: 'ruhig' }) });
    await until('Titel gespeichert', () => ['p1', 'p3'].every(i => read('posts', i).title === 'In 5.0.0 geändert') && read('projects', 'test').tone === 'ruhig');
    await p.waitForTimeout(800); const a = m.files, b = files(), P = 'posts/p1', Q = 'posts/p3', R = 'projects/test';
    same('Neue Angaben bleiben nach dem Arbeiten in 5.0.0 erhalten', [b[P].deal, b[P].ask, b[P].edit.ov, b[P].edit.E.turn, b[P].edit.E.feel, b[Q].film, b[R].deals, b[R].spell], [a[P].deal, a[P].ask, a[P].edit.ov, a[P].edit.E.turn, a[P].edit.E.feel, a[Q].film, a[R].deals, a[R].spell]);
    fs.writeFileSync(memo, JSON.stringify({ files: files(), assets: assets(), browser: await browser() }));
  }
  if (phase === 'wieder') {
    const m = JSON.parse(fs.readFileSync(memo)); same('Alles da nach erneutem Wechsel', files(), m.files); same('Aufnahmen sind da', await browser(), m.browser); await views(); await cutOpen('p1'); ok('Beide Grafiken wieder zu sehen', await p.evaluate(() => env().gfx.length) === 2); await stage('p3', 'schnitt'); await p.waitForTimeout(500); ok('Video aus Grafiken wieder da', await p.evaluate(() => S.posts.p3.film.scenes.length) === 16);
  }
} catch (e) { ok('Ablauf', false, e.stack); await shot('fehler-' + phase).catch(() => {}) } finally { await app.close().catch(() => {}) } process.exit(bad ? 1 : 0);
