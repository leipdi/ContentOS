// Browsertests: bedient ContentOS wie ein Mensch und prüft die wichtigsten Wege.
// Kamera und Mikrofon sind nachgestellt: Chrome zeigt ein Testbild und spielt Töne mit Pausen als „Stimme“ ab.
// Läuft auf GitHub (.github/workflows/browser.yml). Auf dem eigenen Computer einmalig: npm i --no-save playwright-core@1.56
// Danach: npm run test:browser
import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { fakeSupabase } from './falsches-supabase.js';
import { fakeTikTok } from './falsches-tiktok.js';
import { fakeYouTube } from './falsches-youtube.js';
import { fakeClips } from './falsche-clips.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-')), data = path.join(work, 'daten'), tone = path.join(work, 'stimme.wav');
let port, server, browser, page, errors = [];

/* ---------- Hilfen ---------- */
const read = async (col, id) => { const r = await fetch(`http://localhost:${port}/api/db/${col}${id ? '/' + id : ''}`, { headers: { 'X-ContentOS': '1' } }); return r.json() };
const posts = async () => Object.values(await read('posts'));
const post = async title => (await posts()).find(p => p.title === title);
// So ändert auch Claude Desktop einen Post
const claude = async (name, args) => { const r = await fetch(`http://localhost:${port}/mcp`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const { result } = await r.json(); assert.ok(!result.isError, result.content[0].text); return JSON.parse(result.content[0].text) };
// Wartet, bis etwas stimmt, statt fest zu schlafen. Nach der Zeit schlägt der Test mit dem letzten Wert fehl
async function until(what, get, right, ms = 8000) {
  const end = Date.now() + ms; let v;
  do { v = await get(); if (right(v)) return v; await new Promise(r => setTimeout(r, 100)) } while (Date.now() < end);
  assert.fail(`${what}. Zuletzt: ${JSON.stringify(v)?.slice(0, 400)}`);
}
const stage = name => page.click(`[data-a="stage"][data-id="${name}"]:visible >> nth=0`);
const free = () => new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) }) });
let tiktok, youtube, clips;
// Erst die nachgestellten Dienste, dann den freien Port suchen. Andersherum nimmt sich manchmal einer davon genau diesen Port
const fakes = async () => { tiktok ??= await fakeTikTok(); youtube ??= await fakeYouTube(); clips ??= await fakeClips() };
const start = async () => { server = await launch(data, port, { CONTENTOS_TIKTOK: tiktok.url, CONTENTOS_YOUTUBE: youtube.url, CONTENTOS_CLIPS: clips.url }) };
const launch = async (data, port, env) => {
  const server = spawn(process.execPath, ['src/server.js'], { cwd: root, env: { ...process.env, CONTENTOS_DATA: data, CONTENTOS_KONTO: path.join(work, 'konto'), CONTENTOS_PORT: String(port), CONTENTOS_NEU: 'aus', CONTENTOS_CLAUDE: path.join(root, 'test', 'falsches-claude.js'), ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', c => no(Error('Server beendet: ' + c))) });
  return server;
};
const visit = async (context, hash = '') => {
  const p = await context.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message)); await p.goto(`http://localhost:${port}/${hash}`); return p;
};
// Vier Töne von je einer Sekunde, dazwischen je eine Sekunde Stille. Chrome wiederholt die Datei von selbst
function voice(file) {
  const rate = 48000, n = rate * 8, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i / rate; if (t % 2 < 1) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * t) * 12000 * (.7 + .3 * Math.sin(2 * Math.PI * 5 * t))), 44 + i * 2) }
  fs.writeFileSync(file, b);
}

// ZIP-Datei wie von YouTube Studio, mit gepackten Einträgen
function zipOf(files) {
  const out = [], dir = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(text), z = zlib.deflateRawSync(raw), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(z.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    out.push(l, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat([...out, d, e]);
}

before(async () => {
  voice(tone);
  await fakes();
  port = await free();
  await start();
  // Rechner ohne Grafikkarte, wie bei GitHub unter Linux: Chrome rechnet WebGL dort nur mit diesem Schalter selbst
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${tone}`] });
  page = await visit(await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE', acceptDownloads: true }));
});
after(async () => { await browser?.close(); tiktok?.close(); youtube?.close(); clips?.close(); if (server?.exitCode === null) { const end = new Promise(r => server.once('exit', r)); server.kill(); await end } fs.rmSync(work, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) });
// Bei einem Fehler hilft ein Bild. GitHub hebt den Ordner auf
afterEach(async t => { const e = errors; errors = []; if (!t.passed && process.env.CONTENTOS_BILDER) { fs.mkdirSync(process.env.CONTENTOS_BILDER, { recursive: true }); await page?.screenshot({ path: path.join(process.env.CONTENTOS_BILDER, t.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png') }).catch(() => {}) } assert.deepEqual(e, [], 'Fehler in der Seite') });

/* ---------- Wege ---------- */
const next = () => page.click('.setin footer .pri');
test('Erster Start: fünf Fragen, Neuladen verliert nichts, am Ende steht der erste Post im Plan', async () => {
  await next(); assert.equal(await page.locator('#wz-name').count(), 1, 'Ohne Namen darf es nicht weitergehen');
  await page.fill('#wz-name', 'Testprojekt'); await page.click('[data-a="wztpl"][data-id="person"]'); await next();
  await page.fill('[data-wp="0.n"]', 'Mein Thema'); await page.reload(); assert.equal(await page.inputValue('[data-wp="0.n"]'), 'Mein Thema'); await next();
  await page.uncheck('[data-wd="4"]'); await page.check('[data-wd="5"]'); await page.uncheck('[data-wc="tiktok"]'); assert.match(await page.textContent('#wzr'), /2 Posts pro Woche: Dienstag und Freitag um 18:00/); await next();
  await page.click('[data-a="wzcol"] >> nth=1'); await next();
  assert.deepEqual(await read('projects'), {}, 'Vor dem Abschluss darf nichts gespeichert sein');
  await page.click('[data-a="wzidea"] >> nth=0'); await page.fill('#wz-idea', 'Mein Startpost'); await next();
  const [p] = await until('Projekt nicht gespeichert', async () => Object.values(await read('projects')), all => all.length === 1);
  assert.equal(p.name, 'Testprojekt'); assert.equal(p.pillars[0].n, 'Mein Thema'); assert.deepEqual([p.days, p.goal, p.channels, p.colors], [[2, 5], 2, ['instagram'], 'own']);
  const q = await until('Post nicht gespeichert', () => post('Mein Startpost'), Boolean); assert.ok([2, 5].includes(new Date(q.date + 'T12:00').getDay()), q.date); assert.equal(q.project, p.id);
  assert.equal(await page.textContent('.focus h2'), 'Mein Startpost');
  await page.click('.firsts .now button'); await page.waitForSelector('#p-hook');
});

test('Idee festhalten, öffnen, Skript schreiben', async () => {
  await page.click('#quickbtn'); await page.fill('#qd', 'Mein erster Post'); await page.click('#dlg form button.pri');
  const { id } = await until('Idee nicht gespeichert', () => post('Mein erster Post'), Boolean);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('skript');
  await page.fill('#p-hook', 'Das glaubt dir keiner'); await page.selectOption('#p-format', 'drei'); await page.fill('#b-1', 'Punkt eins');
  const p = await until('Skript nicht gespeichert', () => read('posts', id), p => p.beats?.[1]?.x === 'Punkt eins'); assert.equal(p.hook, 'Das glaubt dir keiner'); assert.equal(p.beats[0].x, 'Das glaubt dir keiner');
  await page.reload(); assert.equal(await page.inputValue('#p-hook'), 'Das glaubt dir keiner');
});

test('Lücken: leeres Feld antippen, Antwort wird zur Idee mit Thema und Format', async () => {
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#ideen`); await page.click('[data-a="itab"][data-id="luecken"]'); await page.click('.gaps [data-id="mythos|Mein Thema"]');
  assert.match(await page.textContent('#dlg form'), /Irrtum über „Mein Thema“/); await page.fill('#gapt', 'Viel hilft viel'); await page.click('#dlg form .pri');
  const p = await until('Idee nicht angelegt', () => post('Viel hilft viel'), Boolean); assert.deepEqual([p.format, p.pillar, p.status, p.beats.length], ['mythos', 'Mein Thema', 'idee', 5]);
  await page.waitForSelector('.gaps [data-id="mythos|Mein Thema"]:has-text("1")');
  const { id } = await post('Mein erster Post'); await page.goto(`http://localhost:${port}/#p-${id}`);
});

test('Gleichzeitig mit Claude: beide Änderungen bleiben, Konflikte werden gemeldet', async () => {
  const { id } = await post('Mein erster Post'); await stage('posten');
  await page.fill('#p-title', 'Neuer Titel'); await claude('update_post', { id, caption: 'Text von Claude' });
  const p = await until('Titel nicht gespeichert', () => read('posts', id), p => p.title === 'Neuer Titel'); assert.equal(p.caption, 'Text von Claude');
  await until('Text von Claude nicht im Feld', () => page.inputValue('#p-caption'), v => v === 'Text von Claude');
  // Zwei Abschnitte desselben Skripts
  await stage('skript'); const beats = (await read('posts', id)).beats.map(b => ({ name: b.k, text: b.x })); beats[2].text = 'Abschnitt von Claude'; await page.fill('#b-1', 'Abschnitt von mir'); await claude('update_post', { id, beats });
  await until('Skript nicht zusammengeführt', () => read('posts', id), p => p.beats[1].x === 'Abschnitt von mir' && p.beats[2].x === 'Abschnitt von Claude'); await until('Abschnitt von Claude nicht im Feld', () => page.inputValue('#b-2'), v => v === 'Abschnitt von Claude'); await stage('posten');
  await page.fill('#p-caption', 'Meine Fassung'); await claude('update_post', { id, caption: 'Andere Fassung' });
  await page.click('#toast button:has-text("Andere nehmen")');
  await until('Andere Fassung nicht übernommen', () => read('posts', id), p => p.caption === 'Andere Fassung');
  // Claude schreibt dasselbe Feld, während die Antwort auf das eigene Speichern noch unterwegs ist: Das Neuere gilt, auch auf dem Bildschirm
  let einmal = true; const weg = `**/api/db/posts/${id}`; await page.route(weg, async r => { if (r.request().method() !== 'PATCH' || !einmal) return r.continue(); einmal = false; const a = await r.fetch(); await claude('update_post', { id, caption: 'Danach von Claude' }); await new Promise(k => setTimeout(k, 900)); await r.fulfill({ response: a }) });
  await page.fill('#p-caption', 'Kurz davor von mir'); await until('Neueres geht verloren', () => page.evaluate(id => S.posts[id].caption, id), v => v === 'Danach von Claude'); assert.equal((await read('posts', id)).caption, 'Danach von Claude'); await page.unroute(weg);
});

test('Zurückgenommen, während noch gespeichert wird: Das Zurücknehmen gilt', async () => {
  const { id } = await post('Neuer Titel'), was = (await read('posts', id)).tags;
  // Die Antwort des Servers kommt einmal vor, einmal nach der Meldung über den neuen Stand
  for (const wait of [0, 900]) {
    await page.route('**/api/db/posts/**', async r => { const x = await r.fetch(); await new Promise(k => setTimeout(k, wait)); await r.fulfill({ response: x }) });
    await page.evaluate(id => { const p = S.posts[id]; p.tags = '#kurz'; save('posts', p); flush('posts/' + id) }, id);
    await until('Nicht angekommen', () => read('posts', id), p => p.tags === '#kurz'); if (wait) await page.waitForTimeout(300);
    await page.evaluate(([id, v]) => { const p = S.posts[id]; if (v === undefined) delete p.tags; else p.tags = v; save('posts', p) }, [id, was]);
    await until('Zurückgenommenes kommt wieder', () => read('posts', id), p => p.tags === was); await page.waitForTimeout(1200); assert.equal(await page.evaluate(id => S.posts[id].tags, id), was); await page.unroute('**/api/db/posts/**');
  }
});

test('Skript-Check: Hinweis antippen markiert die Stelle, Überschreiben räumt ihn weg', async () => {
  await stage('skript'); await page.fill('#b-1', 'Das ist eigentlich ganz leicht und klappt bei jedem Brett sofort'); await page.click('#skc [data-a="skgo"]:has-text("eigentlich")');
  await page.keyboard.type('wirklich'); assert.match(await page.inputValue('#b-1'), /^Das ist wirklich ganz/); await page.waitForSelector('#skc p:has-text("Nichts aufgefallen")');
});

test('Tippen und sofort schließen: nichts geht verloren', async () => {
  const { id } = await post('Neuer Titel'), second = await visit(page.context(), '#p-' + id);
  await second.fill('#p-title', 'Kurz vor Schluss'); await second.close();
  const third = await visit(page.context()); await until('Letzte Änderung fehlt', () => read('posts', id), p => p.title === 'Kurz vor Schluss'); await third.close();
});

test('Löschen und zurückholen', async () => {
  await page.goto(`http://localhost:${port}/#ideen`); await page.click('#quickbtn'); await page.fill('#qd', 'Kann weg'); await page.click('#dlg form button.pri');
  const { id } = await until('Idee nicht gespeichert', () => post('Kann weg'), Boolean);
  await page.goto(`http://localhost:${port}/#p-${id}`); await page.click('.sthead details.menu summary'); await page.click('[data-a="delpost"]');
  await until('Post nicht gelöscht', () => post('Kann weg'), p => !p);
  await page.click('#toast button:has-text("Rückgängig")'); await until('Post nicht zurück', () => post('Kann weg'), Boolean);
});

test('Meldungen überleben, dass ihr Fenster neu gefüllt wird', async () => {
  await page.evaluate(() => { sheet('Eins', ''); toast('Erste'); DG.innerHTML = ''; toast('Zweite') }); await page.waitForSelector('#toast:has-text("Zweite")'); await page.evaluate(() => { sheet('Zwei', ''); DG.close(); toast('Dritte') }); await page.waitForSelector('body > #toast:has-text("Dritte")');
});

test('Papierkorb: Gelöschtes Tage später wiederfinden, über die Einstellungen', async () => {
  const id = await page.evaluate(() => { const p = newPost({ title: 'Verschollen' }); save('posts', p); return p.id }); await until('Post fehlt', () => post('Verschollen'), Boolean); await page.evaluate(id => del('posts', id), id); await until('Post nicht gelöscht', () => post('Verschollen'), p => !p);
  await page.goto(`http://localhost:${port}/#mehr-sicherung`); await page.reload(); await page.click('[data-a="bin"]'); await page.click('#binl .item:has-text("Verschollen") button'); await until('Post nicht zurück', () => post('Verschollen'), Boolean); await page.waitForFunction(id => S.posts[id], id);
  assert.equal(await page.locator('#binl .item:has-text("Verschollen")').count(), 0); await page.click('#toast button:has-text("Öffnen")'); await page.waitForFunction(id => S.view === 'post' && S.id === id && !DG.open, id); await page.evaluate(id => del('posts', id), id);
});

test('Suche: der passende Titel steht vor Treffern im Skript', async () => {
  const ids = await page.evaluate(() => [...Array(15)].map((_, i) => newPost({ title: i ? 'Anderes ' + i : 'Warum die Laterne flackert', created: i, beats: [{ k: 'Teil', s: 5, h: '', x: i ? 'Hier geht es um die Laterne.' : '' }] })).map(p => (save('posts', p), p.id)));
  await page.keyboard.press('Control+k'); await page.fill('#cmdq', 'laterne'); assert.match(await page.textContent('#cmdl button >> nth=0'), /Warum die Laterne flackert/); assert.match(await page.textContent('#cmdl'), /Noch 4 weitere/); await page.keyboard.press('Enter'); await page.waitForFunction(id => S.id === id, ids[0]);
  await page.goto(`http://localhost:${port}/#heute`); await page.evaluate(L => L.forEach(id => del('posts', id)), ids);
});

test('Erinnerung: meldet sich einmal zur geplanten Zeit, im Hintergrund als Mitteilung, abschaltbar', async () => {
  await page.goto(`http://localhost:${port}/#heute`); await page.waitForSelector('.today-v');
  const id = await page.evaluate(() => { window.echt = Notification; window.gemeldet = []; const p = newPost({ title: 'Jetzt dran', status: 'bereit', date: iso(new Date), time: '00:00' }); save('posts', p); ls.set('erinnern', false); remind(); return p.id }); assert.equal(await page.locator('#toast:has-text("Jetzt dran")').count(), 0);
  await page.evaluate(() => { ls.set('erinnern', true); document.hasFocus = () => true; remind() }); await page.waitForSelector('#toast:has-text("Zeit zum Posten: „Jetzt dran“")'); await page.evaluate(() => { $('#toast').replaceChildren(); remind() }); assert.equal(await page.locator('#toast:has-text("Jetzt dran")').count(), 0);
  await page.evaluate(() => { document.hasFocus = () => false; window.Notification = class { static permission = 'granted'; constructor(t, o) { gemeldet.push([t, o.body]); window.letzte = this } close() {} }; ls.set('erinnert', []); remind() }); assert.deepEqual(await page.evaluate(() => gemeldet), [['Zeit zum Posten', '„Jetzt dran“, geplant für 00:00 Uhr']]);
  await page.evaluate(() => letzte.onclick()); await page.waitForFunction(id => S.view === 'post' && S.id === id, id); await page.evaluate(id => { window.Notification = echt; delete document.hasFocus; go('heute'); del('posts', id) }, id);
});

test('Neue Version: Hinweis mit Link, einmal pro Version, abschaltbar', async () => {
  await page.route('**/api/neues', r => r.fulfill({ json: { neu: '99.0.0', url: 'https://github.com/leipdi/ContentOS/releases/tag/v99.0.0' } })); await page.goto(`http://localhost:${port}/#heute`); await page.waitForSelector('.today-v');
  await page.evaluate(() => LOCAL.lookNews()); await page.click('#toast button:has-text("Ansehen")'); assert.equal(await page.getAttribute('.sbox a.btn', 'href'), 'https://github.com/leipdi/ContentOS/releases/tag/v99.0.0'); await page.evaluate(() => { $('#toast').replaceChildren(); return LOCAL.lookNews() }); assert.equal(await page.locator('#toast:has-text("99.0.0")').count(), 0);
  await page.uncheck('#j-news'); await page.waitForSelector('.sbox a.btn', { state: 'detached' }); await page.unroute('**/api/neues'); await page.check('#j-news'); await page.waitForTimeout(200);
});

test('Zahlen aus einer Datei: ZIP von YouTube zuordnen, übernehmen, zurücknehmen', async () => {
  const { id } = await post('Kann weg'); await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#zahlen`); await page.click('[data-a="import"] >> nth=0');
  const csv = 'Content,Video title,Video publish time,Views,Average view duration\nTotal,,,1500,0:00:20\nabc,Kann weg,"Sep 3, 2026","1,200",0:00:21\nxyz,Altes Video,"Aug 1, 2026",300,0:00:12\n';
  await page.setInputFiles('#imfile', { name: 'Export.zip', mimeType: 'application/zip', buffer: zipOf({ 'Totals.csv': 'Date,Views\n2026-09-01,5\n', 'Table data.csv': csv }) });
  await page.waitForSelector('.imrow >> nth=1'); assert.equal(await page.inputValue('#imch'), 'youtube'); assert.equal(await page.inputValue('[data-impick="0"]'), id); assert.equal(await page.inputValue('[data-impick="1"]'), 'neu');
  await page.click('[data-a="imapply"]');
  const p = await until('Zahlen nicht eingetragen', () => read('posts', id), p => p.metrics?.youtube); assert.deepEqual([p.metrics.youtube, p.status, p.date, p.ext.youtube], [{ views: 1200, watch: 21 }, 'live', '2026-09-03', 'abc']);
  await until('Altes Video nicht angelegt', () => post('Altes Video'), q => q?.metrics.youtube.views === 300);
  await page.click('#toast button:has-text("Rückgängig")'); await until('Nicht zurückgenommen', async () => [(await read('posts', id)).status, await post('Altes Video')], ([s, q]) => s === 'idee' && !q);
});

let blitz;
test('Blitz: Karte ziehen und aufnehmen', async () => {
  await page.goto(`http://localhost:${port}/#blitz`);
  await page.fill('#bz-t', 'Mein Blitz'); await page.click('.bzown button');
  blitz = (await until('Blitz-Post nicht angelegt', () => post('Mein Blitz'), Boolean)).id;
  await page.click('[data-a="cam"]'); await page.waitForSelector('#camctl:not([hidden])');
  await page.click('#recb'); await page.waitForSelector('#cam.on'); await page.waitForTimeout(8500); await page.click('#recb');
  await page.waitForSelector('#takes .has'); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 });
  const p = await until('Schnitt nicht gespeichert', () => read('posts', blitz), p => p.edit?.segs?.length);
  const all = p.edit.durs[0], kept = p.edit.segs.filter(s => s.on).reduce((a, s) => a + s.b - s.a, 0);
  assert.ok(all > 7.5 && all < 12, `Aufnahme dauert ${all} s`); assert.ok(p.edit.segs.filter(s => !s.on).length >= 3 && kept < all * .8 && kept > all * .4, `Pausen nicht entfernt: ${kept} von ${all} s`);
});

const folder = id => path.join(data, 'aufnahmen', id), stock = id => { try { return JSON.parse(fs.readFileSync(path.join(folder(id), 'liste.json'), 'utf8')) } catch { return {} } };
test('Aufnahme liegt als Datei im Ordner. Bricht eine ab, ist sie bis dahin gerettet', async () => {
  const L = await until('Keine Datei', () => stock(blitz), l => l.takes?.[0]); assert.equal(fs.statSync(path.join(folder(blitz), L.takes[0].file)).size, L.takes[0].size); assert.equal(await page.evaluate(id => box.get(id), blitz), undefined); assert.ok(!L.offen);
  const { id } = (await claude('create_posts', { posts: [{ title: 'Abgebrochen', beats: [{ name: 'Hook', text: 'Eins' }, { name: 'Ende', text: 'Zwei' }] }] })) && await until('Post fehlt', () => post('Abgebrochen'), Boolean);
  const film = async () => { await page.click('[data-a="cam"]'); await page.waitForSelector('#camctl:not([hidden])'); await page.click('#recb'); await page.waitForSelector('#cam.on'); await page.waitForTimeout(3500) };
  let asked = 0; const yes = d => { asked++; d.accept() }; page.on('dialog', yes);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('aufnahme'); await film(); await page.reload(); page.off('dialog', yes); assert.equal(asked, 1, 'Vor dem Schließen wurde nicht gefragt');
  await stage('aufnahme'); await page.waitForSelector('#toast:has-text("gerettet")'); const a = await until('Nicht gerettet', () => stock(id), l => l.takes?.[0]); assert.ok(a.takes[0].len > 2, JSON.stringify(a)); assert.ok(!a.offen);
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); assert.ok(await page.evaluate(() => X.srcs[0].dur) > 2);
  // Verwerfen und zurückholen, dann den Post löschen und zurückholen
  await stage('aufnahme'); await page.click('[data-a="deltake"]'); await until('Nicht verworfen', () => stock(id), l => !Object.keys(l.takes).length); await page.click('#toast button:has-text("Rückgängig")'); await until('Nicht zurück', () => stock(id), l => l.takes?.[0]?.file === a.takes[0].file);
  await page.evaluate(id => A.delpost(id), id); await until('Aufnahme bleibt liegen', () => fs.existsSync(folder(id)), x => !x); await page.click('#toast button:has-text("Rückgängig")'); await until('Aufnahme nicht zurück', () => stock(id), l => l.takes?.[0]);
  await page.evaluate(id => del('posts', id), id); await until('Post noch da', () => post('Abgebrochen'), p => !p);
  await page.goto(`http://localhost:${port}/#mehr-sicherung`); await page.waitForSelector('#platz:has-text("im Papierkorb")'); await page.click('#platzweg'); await page.click('#platzweg'); await page.waitForSelector('#platz:not(:has-text("Dazu"))'); assert.ok(!fs.readdirSync(path.join(data, 'papierkorb')).some(f => /_medien/.test(f))); assert.ok(stock(blitz).takes[0]);
});

test('Einen Teil neu drehen: der übrige Schnitt bleibt', async () => {
  const back = page.url(); await claude('create_posts', { posts: [{ title: 'Nachgedreht', beats: [{ name: 'Hook', text: 'Das ist der Anfang vom Video' }, { name: 'Ende', text: 'Und hier kommt der Schluss dazu' }] }] }); const { id } = await until('Post fehlt', () => post('Nachgedreht'), Boolean);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('aufnahme'); await page.click('[data-a="cam"]'); await page.waitForSelector('#camctl:not([hidden])');
  const film = async i => { await page.click(`[data-a="beat"][data-id="${i}"]`); await page.click('#recb'); await page.waitForSelector('#cam.on'); await page.waitForTimeout(3200); await page.click('#recb'); await page.waitForSelector(`#takes [data-id="${i}"].has`); await until('Aufnahme nicht abgelegt', () => page.evaluate(() => Medien.busy()), b => !b) }; await film(0); await film(1);
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.evaluate(() => { change(() => { X.words.find(w => w.s === 0).k = 1; X.ov = [0, 1].map(s => ({ id: 'g' + s, tpl: 'hook', s, t: .5, d: 1, mode: 'ueber', v: { text: 'Teil ' + s, mark: '' } })) }); edDraw() }); await until('Schnitt nicht gespeichert', () => read('posts', id), p => p.edit?.ov?.length === 2);
  await stage('aufnahme'); await page.click('[data-a="cam"]'); await page.waitForSelector('#camctl:not([hidden])'); await film(1); await stage('schnitt'); await page.waitForSelector('#toast:has-text("Der übrige Schnitt ist geblieben")', { timeout: 30000 });
  const { edit } = await until('Schnitt nicht übernommen', () => read('posts', id), p => p.edit.ov.length === 1); assert.equal(edit.ov[0].id, 'g0'); assert.ok(edit.words.find(w => w.k)?.s === 0); assert.ok(edit.words.some(w => w.s === 1) && edit.segs.some(g => g.s === 1 && g.on));
  // Versehentlich „Überall gepostet“ und ein anderer Aufbau lassen sich zurücknehmen
  await stage('posten'); await page.click('[data-a="allposted"]'); await until('Nicht gepostet', () => read('posts', id), p => p.status === 'live'); await page.click('#toast button:has-text("Rückgängig")'); await until('Nicht zurückgenommen', () => read('posts', id), p => p.status !== 'live' && !p.posted);
  await stage('skript'); await page.selectOption('#p-format', 'drei'); await until('Aufbau nicht gewechselt', () => read('posts', id), p => p.beats.length === 5); await page.click('#toast button:has-text("Rückgängig")'); await until('Aufbau nicht zurück', () => read('posts', id), p => p.beats.length === 2 && p.beats[1].x.startsWith('Und hier'));
  await page.evaluate(id => { go('heute'); del('posts', id) }, id); await page.goto(back);
});

test('Aufnahme: Handyvideo gleich hier importieren, danach geht es im Schnitt weiter', async () => {
  const back = page.url(), id = await page.evaluate(() => { const p = newPost({ title: 'Mit dem Handy', hook: 'Ein Satz' }); save('posts', p); return p.id }); await until('Post fehlt', () => post('Mit dem Handy'), Boolean); const film = await clip('#00a000', 2000);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('aufnahme'); await page.waitForSelector('#vdrop:visible'); await page.setInputFiles('#vfile', file('Handy', film)); await page.waitForSelector('#ev', { timeout: 30000 });
  const p = await until('Schnitt nicht gespeichert', () => read('posts', id), p => p.edit?.files?.length === 1); assert.equal(p.edit.files[0][0], 'Handy.webm'); assert.equal(p.status, 'dreh');
  // Ist schon ein Video da, würde ein zweites den Schnitt ersetzen. Deshalb geht es dann nur noch über „Medien“
  await stage('aufnahme'); await page.waitForSelector('#vmehr:visible'); assert.equal(await page.isVisible('#vdrop'), false);
  await page.click('[data-a="cam"]'); await page.waitForSelector('#toast:has-text("importiertes Video")'); assert.equal(await page.isVisible('#camctl'), false);
  // Wird ein anderes Video erst fertig, während dieser Schnitt offen ist, gehört der Schnitt weiter zum richtigen Post
  await stage('schnitt'); await page.waitForSelector('#ev'); const zwei = await page.evaluate(() => { const p = newPost({ title: 'Lädt noch' }); save('posts', p); window.load0 = Cut.load; Cut.load = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return load0(...a) }; openPost(p.id, 'schnitt'); return p.id });
  await page.waitForSelector('#vdrop:visible'); await page.setInputFiles('#vfile', file('Zwei', film)); await page.evaluate(id => openPost(id, 'schnitt'), id); await until('Zweites Video nicht gespeichert', () => read('posts', zwei), p => p.edit?.files?.length === 1, 20000);
  await page.evaluate(() => { Cut.load = load0 }); assert.equal(await page.evaluate(id => S.id === id && (X.id === id || !document.querySelector('#ev')), id), true); await page.evaluate(id => { go('heute'); del('posts', id) }, zwei);
  await page.evaluate(id => { go('heute'); del('posts', id) }, id); await page.goto(back);
});

test('Aufnahme mit der Leertaste, Uhr, ansehen, einzeln verwerfen. Musik ist nach dem Neuladen noch da', async () => {
  const back = page.url(); await claude('create_posts', { posts: [{ title: 'Mit Musik', beats: [{ name: 'Hook', text: 'Kurz und gut', seconds: 2 }, { name: 'Ende', text: 'Danke' }] }] }); const { id } = await until('Post fehlt', () => post('Mit Musik'), Boolean), takes = () => Object.keys(stock(id).takes || {}).join();
  const cut = async () => { await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }) }, tune = { name: 'Ruhig.wav', mimeType: 'audio/wav', buffer: fs.readFileSync(tone) }, undo = () => page.click('#toast button:has-text("Rückgängig")');
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('aufnahme'); await page.click('[data-a="cam"]'); await page.waitForSelector('#camctl:not([hidden])');
  // Noch einmal drücken bricht das Herunterzählen ab
  await page.keyboard.press('Space'); await page.waitForSelector('#count:not([hidden])'); await page.keyboard.press('Space'); await page.waitForSelector('#count', { state: 'hidden' }); await page.waitForTimeout(900); assert.ok(!await page.$('#cam.on'));
  // Zwei Mikrofone zur Auswahl, der Pegel schlägt aus
  await page.waitForSelector('[data-dev="mic"]'); await page.waitForFunction(() => R.loud > .05);
  for (const i of [0, 1]) { await page.keyboard.press('Space'); await page.waitForSelector('#cam.on'); if (!i) { await page.waitForSelector('#rect.over'); assert.match(await page.textContent('#rect'), /^0:0\d von 0:02$/) } else await page.waitForTimeout(1500); await page.keyboard.press('Space'); await page.waitForSelector(`#takes [data-id="${i}"].has`) }
  await until('Nicht abgelegt', takes, t => t === '0,1');
  await page.click('[data-a="seetake"][data-id="0"]'); await page.waitForFunction(() => document.querySelector('#seev')?.currentTime > .1); await page.click('dialog [data-a="closedlg"].pri');
  await page.click('[data-a="deltake"][data-id="0"]'); await until('Nicht verworfen', takes, t => t === '1'); await undo(); await until('Nicht zurück', takes, t => t === '0,1');
  // Alle Teile fertig: Das nächste Skript steht bereit, die Kamera bleibt an
  await claude('create_posts', { posts: [{ title: 'Gleich danach', beats: [{ name: 'Hook', text: 'Weiter geht es' }] }] }); await page.waitForFunction(() => Object.values(S.posts).some(p => p.title === 'Gleich danach')); await page.evaluate(() => { const p = Object.values(S.posts).find(p => p.title === 'Gleich danach'); p.status = 'skript'; p.date = '2000-01-01'; save('posts', p); drawTakes(cur()) });
  await page.click('#nextshoot button'); await page.waitForFunction(() => cur()?.title === 'Gleich danach' && !document.querySelector('#camctl')?.hidden && R.stream?.active); await until('Nicht als gedreht gemerkt', () => read('posts', id), p => p.status === 'dreh'); await page.evaluate(id => { const x = S.id; openPost(id, 'aufnahme'); del('posts', x) }, id); await page.waitForFunction(id => S.id === id && document.querySelector('#takes .has'), id);
  await cut(); await page.click('[data-a="et"][data-id="ton"]'); await page.setInputFiles('#mfile', tune); await until('Musik nicht gemerkt', () => read('posts', id), p => p.edit?.mus?.name === 'Ruhig.wav');
  await page.reload(); await cut(); await page.waitForFunction(() => X.music?.buf?.duration > 1); await page.click('[data-a="et"][data-id="ton"]'); await page.click('[data-a="nomusic"]'); await until('Musik noch da', () => read('posts', id), p => !p.edit.mus); await undo(); await until('Musik nicht zurück', () => read('posts', id), p => p.edit.mus); await page.waitForFunction(() => X.music?.buf);
  // In einem anderen Post steht sie zum Antippen bereit
  assert.equal(await page.evaluate(id => { const was = S.id; S.id = 'x'; const n = Musik.old(0); S.id = was; return n?.p === id && n.name }, id), 'Ruhig.wav');
  // Dasselbe im Video ohne Kamera
  await page.evaluate(() => FA.fopen()); await page.click('.film [data-a="ftab"][data-id="ton"]'); await page.setInputFiles('#fmusic', tune); await until('Musik im Video ohne Kamera nicht gemerkt', () => read('posts', id), p => p.film?.mus); await page.reload(); await stage('schnitt'); await page.waitForFunction(() => F.music?.buf);
  const { edit, film } = await read('posts', id); assert.ok(stock(id).zusatz[edit.mus.f] && stock(id).zusatz[film.mus.f]);
  await page.evaluate(id => { go('heute'); del('posts', id) }, id); await page.goto(back);
});

test('Teleprompter: zählt herunter, läuft im Sprechtempo, hält am Ende an', async () => {
  const st = () => page.evaluate(() => ({ y: TP.y, end: tpEnd(), on: TP.raf > 0, wpm: tpWpm() })), back = page.url(); await page.goto(`http://localhost:${port}/#p-${blitz}`); await stage('aufnahme'); await page.click('[data-a="prompter"]'); const a = await st();
  await page.keyboard.press('Space'); await page.waitForSelector('#tpc:not([hidden])'); await until('Läuft nicht', st, s => s.on && s.y > 5); await page.keyboard.press('ArrowRight'); assert.equal((await st()).wpm, a.wpm + 10); await page.keyboard.press('Space'); assert.ok(!(await st()).on);
  await page.evaluate(() => { TD.querySelector('.txt').scrollTop = tpEnd() - 30 }); await page.waitForTimeout(150); await page.keyboard.press('Space'); await until('Hält am Ende nicht an', st, s => !s.on && s.y >= s.end); await page.click('[data-a="tpclose"]'); await page.goto(back);
});

test('Alte Aufnahmen aus dem Browser ziehen in den Ordner um, unbekannte bleiben liegen', async () => {
  const id = await page.evaluate(async () => { const p = newPost({ title: 'Von früher' }); save('posts', p); await box.set(p.id, { 1: { blob: new Blob(['alt'], { type: 'video/webm' }), len: 4 } }); await box.set('v-' + p.id, { blob: new Blob(['stimme'], { type: 'audio/webm' }) }); await box.set('out', { id: p.id, blob: new Blob(['fertig'], { type: 'video/mp4' }), name: 'Alt.mp4' }); await box.set('fremd', { 0: { blob: new Blob(['x']) } }); return p.id });
  await until('Post fehlt', () => post('Von früher'), Boolean); await page.reload(); const l = await until('Nicht umgezogen', () => stock(id), l => l.takes && l.stimme && l.fertig); assert.equal(fs.readFileSync(path.join(folder(id), l.takes[1].file), 'utf8'), 'alt'); assert.equal(l.fertig.name, 'Alt.mp4');
  await until('Reste im Browser', () => page.evaluate(() => box.keys()), k => !k.includes(id) && !k.includes('out') && !k.includes('v-' + id)); assert.ok(await page.evaluate(() => box.get('fremd'))); assert.equal(await page.evaluate(async id => (await idb.get(id))[1].blob.text(), id), 'alt');
  // Das fertige Video steht bei jedem Post, nicht nur beim letzten
  const two = await page.evaluate(async id => { const p = newPost({ title: 'Zweites Video' }); save('posts', p); await Medien.setOut(p.id, new Blob(['zwei'], { type: 'video/mp4' }), 'Zwei.mp4'); return p.id }, id);
  for (const [x, text] of [[id, 'fertig'], [two, 'zwei'], [id, 'fertig']]) { await page.goto(`http://localhost:${port}/#p-${x}`); await stage('posten'); await page.waitForSelector('#pv', { state: 'attached' }); assert.equal(await page.evaluate(() => OUT.blob.text()), text) }
  await page.evaluate(L => { box.del('fremd'); L.forEach(id => del('posts', id)) }, [id, two]); await page.goto(`http://localhost:${port}/#p-${blitz}`); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 });
});

test('Schneiden: Wort löschen, Rückgängig, Schnitt übersteht das Neuladen', async () => {
  const edit = async () => (await read('posts', blitz)).edit, len = e => e.segs.filter(s => s.on).reduce((a, s) => a + s.b - s.a, 0);
  await page.click('[data-a="et"][data-id="unter"]'); await page.click('summary:has-text("Text")'); await page.fill('#captext', 'Heute zeige ich dir ganz kurz mein Beispiel aus der Werkstatt'); await page.click('[data-a="realign"]');
  const a = await until('Text nicht ausgerichtet', edit, e => e.words.length === 11), full = len(a); await page.click('[data-a="et"][data-id="text"]');
  await page.click('#tx [data-w="4"]'); await page.keyboard.press('Backspace');
  await until('Wort nicht entfernt', edit, e => len(e) < full - .05); assert.match(await page.getAttribute('#tx [data-w="4"]', 'class'), /off/);
  await page.keyboard.press('Control+z'); await until('Rückgängig wirkt nicht', edit, e => Math.abs(len(e) - full) < .01);
  await page.click('#tx [data-w="4"]'); await page.keyboard.press('Backspace'); const cut = len(await until('Wort nicht entfernt', edit, e => len(e) < full - .05));
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#tx [data-w="4"].off', { timeout: 30000 }); assert.ok(Math.abs(len(await edit()) - cut) < .01);
});

test('Claude schneidet mit: Änderung erscheint im offenen Schnitt', async () => {
  // Auch dann, wenn die App den Post gerade selbst speichern wollte, ohne dass sich etwas geändert hat
  await page.evaluate(() => save('posts', S.posts[X.id])); await claude('edit_video', { id: blitz, remove: [[8, 8]], strong: [6] });
  await page.waitForSelector('#tx [data-w="8"].off'); await page.waitForSelector('#tx [data-w="6"].k');
});

test('Fassungen: Stand merken, weiterschneiden, nach dem Neuladen zurückholen', async () => {
  const words = () => page.evaluate(() => X.segs.filter(g => g.on).length + '/' + X.E.style + '/' + X.ov.length), open = async () => { await page.click('.ed .menu.up summary'); await page.click('[data-a="fsopen"]') };
  await page.waitForSelector('#ev'); const was = await words(); await open(); await page.fill('[data-s="fassung"] input', 'Erste Fassung'); await page.click('[data-s="fassung"] button'); await page.waitForSelector('dialog .item:has-text("Erste Fassung")'); await page.click('[data-s="fassung"] button'); await page.waitForSelector('#toast:has-text("schon gemerkt")'); await page.keyboard.press('Escape');
  await page.evaluate(() => { change(() => { X.ov = []; X.E.style = 'anders'; X.segs.forEach((g, i) => g.on = i === 1) }); edDraw() }); const id = await page.evaluate(() => X.id); await until('Nicht gespeichert', () => read('posts', id), p => p.edit.E.style === 'anders' && p.cutv?.length === 1);
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); const now = await words(); assert.notEqual(now, was); await open(); await page.click('[data-a="fsback"]'); await page.waitForSelector('#toast:has-text("ist wieder da")'); assert.equal(await words(), was);
  await page.click('#toast button'); assert.equal(await words(), now); await open(); await page.click('[data-a="fsback"]'); assert.equal(await words(), was); await open(); await page.click('[data-a="fsdel"]'); await until('Nicht entfernt', () => read('posts', id), p => !p.cutv); await page.keyboard.press('Escape');
});

test('Rauschen entfernen: wirkt beim Abspielen und im fertigen Ton, Rückgängig, Claude stellt es ein', async () => {
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); const id = await page.evaluate(() => X.id);
  // Der nachgestellte Ton hat völlig stille Pausen, deshalb kommt hier Rauschen dazu
  await page.evaluate(() => { const s = X.srcs[0], a = s.audio, b = new AudioBuffer({ length: a.length, sampleRate: a.sampleRate, numberOfChannels: 2 }); for (const c of [0, 1]) { const x = a.getChannelData(Math.min(c, a.numberOfChannels - 1)), y = b.getChannelData(c); for (let i = 0; i < y.length; i++) y[i] = x[i] + (Math.random() - .5) * .02 } window.WAS = a; s.audio = b });
  const pauses = () => page.evaluate(() => { const L = Cut.mix(X.srcs, [{ s: 0, a: 0, b: X.srcs[0].dur, at: 0, len: X.srcs[0].dur }], { ...env(), level: false, sfx: false, gfx: [], snd: [], bro: [], speed: 1 }, X.srcs[0].dur)[0], E = []; for (let i = 0; i + 2400 < L.length; i += 2400) { let q = 0; for (let k = i; k < i + 2400; k++) q += L[k] ** 2; E.push(10 * Math.log10(q / 2400 + 1e-12)) } return E.sort((a, b) => a - b)[E.length * .15 | 0] });
  const was = await pauses(); await page.click('[data-a="et"][data-id="ton"]'); await page.click('[data-a="clean2"][data-id="2"]'); await page.waitForSelector('#ep:has-text("Dezibel leiser")', { timeout: 30000 }); assert.ok(await pauses() < was - 6, 'Pausen sind nicht leiser');
  // Beim Abspielen läuft das Video stumm und daneben der saubere Ton
  await page.evaluate(() => { X.t = 0; return playIt() }); await until('Sauberer Ton läuft nicht', () => page.evaluate(() => X.play && X.av?.muted && X.srcs[0].clean.els?.some(a => !a.paused && a.currentTime > .1)), Boolean); await page.evaluate(() => pause()); assert.ok(await page.evaluate(() => X.srcs[0].clean.els.every(a => a.paused)));
  await page.click('[data-a="undo"]'); assert.ok(Math.abs(await pauses() - was) < .5); // Erst wenn nichts mehr aussteht: Auf der Festplatte kann noch der Stand von vor dem Entrauschen liegen, und bei gleichzeitigen Änderungen gilt die eigene
  await until('Rückgängig nicht gespeichert', () => page.evaluate(() => dirty.size), n => !n); assert.ok(!(await read('posts', id)).edit.E.clean);
  if (await page.evaluate(() => X.words.length)) { await claude('edit_video', { id, denoise: 'leicht' }); await until('Claude hat es nicht eingestellt', () => page.evaluate(() => X.E.clean === 1 && X.srcs[0].clean?.k === 1), Boolean, 20000) }
  await page.evaluate(() => { X.srcs[0].audio = WAS; change(() => X.E.clean = 0); Stimme.free(X.srcs[0]); EA.et('text') }); await until('Noch eingeschaltet', () => read('posts', id), p => !p.edit.E.clean);
});

test('Anfänge testen: Text und Satz wählen, Claude schlägt vor, jede Fassung wird eine Datei, Zahlen zeigen den besseren', async () => {
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts }), d = Math.min(2, X.srcs[0].dur), t = 'Hallo ihr alle zusammen. Heute geht es endlich los.'.split(' '); X.words = t.map((w, i) => ({ w, s: 0, a: d * i / t.length, b: d * (i + .9) / t.length })); X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; keepEdit(); edDraw(); return old });
  const cut = () => page.evaluate(() => JSON.stringify([X.ord, X.E, X.segs])), was = await cut(), anf = async () => (await read('posts', id)).anf || [];
  await page.evaluate(() => MORE.click.anfopen()); assert.equal(await page.locator('.anfs canvas').count(), 2);
  await page.fill('[data-anf="t"] >> nth=0', 'Erster Text'); await page.selectOption('[data-anf="at"] >> nth=1', { index: 2 }); await until('Anfang nicht gespeichert', anf, a => a[0]?.t === 'Erster Text' && a[1]?.at?.a > .5);
  // Die zweite Fassung beginnt mit dem zweiten Satz, der offene Schnitt bleibt
  assert.deepEqual(await page.evaluate(() => { const A = S.posts[X.id].anf; return A.map(v => { const E = Anf.envOf(v); return [E.hook && E.hookText, Edit.plan(X.segs, E.ord)[0].a > .5] }) }), [['Erster Text', false], [await page.evaluate(() => { const t = S.posts[X.id].anf[1].t; return !!t && t }), true]]); assert.equal(await cut(), was);
  // Claude: leere Vorschläge fallen weg, ein unbekannter Satz lässt den Anfang, wie er ist
  await page.click('[data-a="anfask"]'); await until('Vorschläge fehlen', anf, a => a.length === 3 && a[1].t === 'Kennst du das?' && a[1].at && !a[2].at); await page.click('[data-a="anfdel"] >> nth=2'); await until('Nicht entfernt', anf, a => a.length === 2);
  const files = [], got = d => files.push(d.suggestedFilename()); page.on('download', got); await page.click('[data-a="anfsave"]'); await page.waitForSelector('#toast:has-text("2 Fassungen gespeichert")', { timeout: 60000 }); page.off('download', got); assert.equal(files.length, 2); assert.match(files[0], /Anfang-A/); assert.match(files[1], /Anfang-B/); assert.equal(await cut(), was);
  // Das Fenster ist noch offen, der Schnitt dahinter schon zu: Speichern klappt trotzdem und bleibt nicht hängen
  await page.evaluate(() => { document.querySelector('#toast').textContent = ''; MORE.click.anfopen(); S.stage = 'posten'; render() }); await page.click('[data-a="anfsave"]'); await page.waitForSelector('#toast:has-text("2 Fassungen gespeichert")', { timeout: 60000 }); assert.equal(await page.evaluate(() => X.busy), null);
  await stage('ergebnis'); for (const [i, n, s] of [[0, 300, 3], [1, 280, 5]]) { await page.fill(`[data-anf="n"] >> nth=${i}`, String(n)); await page.fill(`[data-anf="sec"] >> nth=${i}`, String(s)) }
  await page.waitForSelector('#anfv:has-text("B liegt vorn")'); await page.click('[data-a="anflearn"]'); await until('Erkenntnis fehlt', async () => Object.values(await read('projects')).flatMap(p => p.learn || []), L => L.some(l => /„Kennst du das\?“ besser als „Erster Text“/.test(l.t))); await page.click('#toast button');
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.evaluate(() => MORE.click.anfopen()); await page.click('[data-a="anfuse"] >> nth=1'); assert.ok(await page.evaluate(() => pl()[0].a > .5 && X.E.hookText === 'Kennst du das?')); await page.click('#toast button');
  await page.evaluate(o => { Object.assign(X, o); X.ord = null; keepEdit(); const p = S.posts[X.id]; delete p.anf; delete p.anfs; save('posts', p); edDraw() }, keep); await until('Nicht aufgeräumt', anf, a => !a.length);
});

test('Untertitel: als Datei speichern, Claude übersetzt, prüfen, im Bild zeigen, nach dem Kürzen fehlt nur das Neue', async () => {
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts }), d = Math.min(2, X.srcs[0].dur), t = 'Hallo ihr alle zusammen. Heute geht es endlich los.'.split(' '); X.words = t.map((w, i) => ({ w, s: 0, a: d * i / t.length, b: d * (i + .9) / t.length })); X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; keepEdit(); edDraw(); return old });
  const file = async sel => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); return [d.suggestedFilename(), fs.readFileSync(await d.path(), 'utf8')] };
  await page.click('[data-a="et"][data-id="unter"]'); if (!await page.isVisible('[data-a="subsave"][data-id=""]')) await page.click('[data-fold="sprachen"] summary'); let [n, t] = await file('[data-a="subsave"][data-id=""]'); assert.match(n, /Untertitel\.srt$/); assert.match(t, /^1\n00:00:00,000 --> .*\nHallo ihr alle zusammen\.\n\n2\n/);
  await page.selectOption('#sublang', 'es'); await page.click('[data-a="subtr"][data-id=""]'); await until('Übersetzung fehlt', () => read('posts', id), p => p.subs?.es?.['Heute geht es endlich los.'] === 'EN Heute geht es endlich los.');
  await page.click('[data-a="subedit"][data-id="es"]'); await page.fill('[data-sub="es"] >> nth=0', 'Hola a todos.'); await page.click('[data-a="closedlg"]'); [n, t] = await file('[data-a="subsave"][data-id="es"]'); assert.match(n, /_es\.srt$/); assert.match(t, /Hola a todos\.\n\n2\n.*\nEN Heute/);
  // Im Bild: Der dunkle Kasten der Übersetzung verändert das Bild
  const shot = () => page.evaluate(async () => { await seekTo(.4); const c = document.querySelector('#ev'); return c.toDataURL() }), was = await shot(); await page.selectOption('#subshow', 'es'); assert.equal(await page.evaluate(() => env().subs[0].t), 'Hola a todos.'); assert.notEqual(await shot(), was);
  await page.evaluate(() => { change(() => Edit.setWords(X, 4, 4, false)); edDraw() }); await page.waitForSelector('#ep:has-text("Eine Zeile fehlt")'); assert.equal(await page.evaluate(() => env().subs.length), 1); await page.click('[data-a="subtr"][data-id="es"]'); await until('Nicht nachgeholt', () => page.evaluate(() => env().subs.length), v => v === 2); assert.equal(await page.evaluate(() => env().subs[0].t), 'Hola a todos.', 'Geprüftes bleibt');
  await page.evaluate(o => { Object.assign(X, o); X.E.lang = ''; keepEdit(); const p = S.posts[X.id]; delete p.subs; save('posts', p); EA.et('text') }, keep); await until('Nicht aufgeräumt', () => read('posts', id), p => !p.subs && !p.edit.E.lang);
});

test('Bildschirm aufnehmen: läuft mit der Kamera mit, macht jeden Schnitt mit, lässt sich teilen, geht auch ohne Kamera', async () => {
  const vorher = await page.evaluate(() => X.id), neu = async t => { await page.click('#quickbtn'); await page.fill('#qd', t); await page.click('#dlg form button.pri'); const { id } = await until('Idee nicht gespeichert', () => post(t), Boolean); await page.goto(`http://localhost:${port}/#p-${id}`); await stage('aufnahme'); return id };
  const dreh = async () => { await page.click('#recb'); await page.waitForSelector('.cam.on'); await page.waitForTimeout(3500); await page.click('#recb'); await page.waitForSelector('.tk .has') };
  const id = await neu('Am Bildschirm zeigen'), liste = () => JSON.parse(fs.readFileSync(path.join(data, 'aufnahmen', id, 'liste.json'), 'utf8'));
  await page.click('[data-a="cam"]'); await page.click('#scrb:has-text("Bildschirm dazu")'); await page.waitForSelector('#scrv:not([hidden])'); await dreh();
  const L = await until('Bildschirm nicht abgelegt', async () => fs.existsSync(path.join(data, 'aufnahmen', id, 'liste.json')) ? liste() : {}, l => l.takes?.[0]?.schirm); assert.ok(L.zusatz[L.takes[0].schirm.file].size > 1000);
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); let e = (await until('Bildschirm liegt nicht im Schnitt', () => read('posts', id), p => p.edit?.br?.length === 1)).edit; assert.deepEqual([e.br[0].mit, e.br[0].how, e.br[0].t], [true, 'halb', 0]);
  // Beide Aufnahmen dauern gleich lang, sonst läuft das Bild der Stimme davon
  await page.waitForFunction(() => Covers.placed(pl()).length); const [film, scr] = await page.evaluate(() => [X.srcs[0].dur, X.bm.get(X.br[0].f).dur]); assert.ok(Math.abs(film - scr) < .35, `${film} ${scr}`);
  // Mitten heraus geschnitten: Der Bildschirm springt an derselben Stelle weiter
  const c = await page.evaluate(() => { const d = X.srcs[0].dur; X.cuts = []; X.segs = [{ s: 0, a: 0, b: 1, on: true }, { s: 0, a: 1, b: 2, on: false }, { s: 0, a: 2, b: d, on: true }]; X.env = null; keepEdit(); edDraw(); return Covers.placed(pl()).map(o => [o.at, o.a]) }); assert.deepEqual(c, [[0, 0], [1, 2]]);
  await page.click('[data-a="et"][data-id="clips"]'); await page.click('[data-a="brsel"]'); await page.evaluate(() => seekTo(.6)); await page.click('[data-a="brsplit"]'); await page.click('[data-a="brdel"]');
  e = (await until('Teilen nicht gespeichert', () => read('posts', id), p => p.edit.br?.length === 1 && p.edit.br[0].d < 1)).edit; assert.ok(Math.abs(e.br[0].d - .6) < .05); await page.click('#toast button'); await until('Nicht zurückgeholt', () => read('posts', id), p => p.edit.br?.length === 2);
  const r = await page.evaluate(async () => { await Covers.ready(); const r = await Cut.render(X.srcs, X.segs, env(), { W: 270, H: 480 }); return [r.dur, Cut.total(pl())] }); assert.ok(Math.abs(r[0] - r[1]) < 1.2, String(r));
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.br.length === 2 && Covers.placed(pl()).length);
  // Ohne Kamera: der Bildschirm ist selbst das Video und bleibt ganz zu sehen
  const b = await neu('Nur der Bildschirm'); await page.click('[data-a="scronly"]'); await page.waitForSelector('#camctl:not([hidden])'); assert.equal(await page.isVisible('#scrb'), false); await dreh(); await until('Nicht gemerkt', () => read('posts', b), p => p.schirm === true);
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); const q = (await until('Schnitt fehlt', () => read('posts', b), p => p.edit)).edit; assert.deepEqual([q.E.fit, q.br], ['fit', undefined]);
  await page.goto(`http://localhost:${port}/#p-${vorher}`); await stage('schnitt'); await page.waitForFunction(id => X.id === id && X.srcs.length, vorher, { timeout: 30000 });
});
test('Letzter Blick: das fertige Video wird geprüft, eine spätere Änderung fällt auf', async () => {
  const id = await page.evaluate(() => X.id), n = (await read('posts', id)).saved || 0, [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('#rb')]); await d.path();
  await until('Nicht gespeichert', () => read('posts', id), p => p.saved === n + 1 && p.outh); await page.evaluate(() => document.querySelector('dialog[open]')?.close()); await stage('posten'); await page.waitForSelector('#vchk li:not(.sub)', { timeout: 30000 }); const t = await page.textContent('#vchk'); assert.ok(!/neuer|schwarz|keinen Ton/.test(t), t);
  await page.reload(); await stage('posten'); await page.waitForSelector('#vchk li:not(.sub)', { timeout: 30000 }); assert.ok(!/neuer/.test(await page.textContent('#vchk')));
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(id => X.id === id && X.srcs.length, id); const was = await page.evaluate(() => { const w = X.E.grade; EA.grade(w === 'kino' ? 'klar' : 'kino'); return w });
  await stage('posten'); await page.waitForSelector('#vchk li:has-text("neuer als dieses Video")', { timeout: 30000 });
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.evaluate(w => EA.grade(w), was);
});
test('Kapitel: Claude teilt das Gesprochene ein, Titel ändern, Zeiten ziehen nach dem Schnitt mit', async () => {
  const vorher = await page.evaluate(() => X.id), id = await page.evaluate(() => { const T = ['Erster Satz hier.', 'Zweiter Satz hier.', 'Dritter Satz hier.'], words = T.flatMap((t, k) => t.split(' ').map((w, i) => ({ w, s: 0, a: k * 30 + i, b: k * 30 + i + .8 }))), p = { ...newPost({ title: 'Langes Video' }), channels: ['instagram', 'youtube'], caption: 'Darum geht es.' }; p.edit = { files: [], durs: [90], segs: [{ s: 0, a: 0, b: 90, on: true }], cuts: [], words, ov: [], E: {}, heard: true, rev: 'x' }; save('posts', p); return p.id });
  await until('Post fehlt', () => post('Langes Video'), Boolean); await page.goto(`http://localhost:${port}/#p-${id}`); await stage('posten'); assert.equal(await page.locator('[data-a="kap"]').count(), 0, 'nur bei YouTube'); await page.click('[data-a="capc"][data-id="youtube"]'); await page.click('[data-a="kap"]');
  await until('Keine Kapitel', () => read('posts', id), p => p.caps?.youtube?.text === 'Darum geht es.\n\n0:00 Worum es geht\n0:30 Der erste Schritt\n1:00 Das Ergebnis' && p.caption === 'Darum geht es.');
  await page.fill('#p-caption', (await page.inputValue('#p-caption')).replace('Das Ergebnis', 'Was dabei herauskam')); await until('Titel nicht gespeichert', () => read('posts', id), p => /1:00 Was dabei/.test(p.caps.youtube.text));
  await page.evaluate(id => { const p = S.posts[id]; p.edit = { ...p.edit, segs: [{ s: 0, a: 0, b: 10, on: true }, { s: 0, a: 10, b: 20, on: false }, { s: 0, a: 20, b: 90, on: true }], rev: 'y' }; save('posts', p); redraw() }, id);
  await until('Zeiten nicht nachgezogen', () => read('posts', id), p => /0:20 Der erste Schritt\n0:50 Was dabei herauskam$/.test(p.caps.youtube.text)); assert.match(await page.inputValue('#p-caption'), /0:50 Was dabei/);
  // Auch die Beschreibung entsteht aus dem Gesprochenen
  assert.equal(await page.evaluate(() => Kapitel.content(cur())), 'Erster Satz hier. Zweiter Satz hier. Dritter Satz hier.');
  await page.evaluate(id => del('posts', id), id); await page.goto(`http://localhost:${port}/#p-${vorher}`); await stage('schnitt'); await page.waitForFunction(id => X.id === id && X.srcs.length, vorher, { timeout: 30000 });
});

test('Anlässe: eigener Termin steht im Plan, wird zum Post, Feiertage lassen sich abschalten', async () => {
  const d = await page.evaluate(() => { S.month = 0; S.all = false; S.planMode = 'monat'; go('plan', true); return iso(new Date) }), pid = await page.evaluate(() => S.pid);
  await page.click('[data-a="anlass"]'); assert.ok(await page.locator('#dlg .item, dialog[open] .item').count() >= 8, 'Feiertage fehlen'); await page.fill('#anl-n', 'Sommerfest'); await page.fill('[data-s="anlass"] [name="d"]', d); await page.check('[data-s="anlass"] [name="y"]'); await page.click('[data-s="anlass"] .pri');
  await until('Anlass fehlt', () => read('projects', pid), p => p.events?.[0]?.n === 'Sommerfest' && p.events[0].y === true); assert.equal(await page.locator(`.dc[data-date="${d}"] .anl.eigen`).textContent(), 'Sommerfest');
  assert.ok(await page.locator(`.dc[data-date="${d}"] .anl.eigen`).evaluate(e => e.offsetHeight < 40), 'Name bricht um');
  await page.uncheck('#anl-on'); await until('Schalter ohne Wirkung', () => read('projects', pid), p => p.noDays === true); assert.equal(await page.locator('dialog[open] .item').count(), 1);
  await page.click(`[data-a="anlnew"][data-id="${d}|Sommerfest"]`); const q = await until('Post fehlt', () => post('Sommerfest'), Boolean); assert.equal(q.date, d);
  await page.evaluate(id => { del('posts', id); const p = P(); delete p.noDays; go('plan', true); MORE.click.anlass() }, q.id); await page.click('[data-a="anldel"]'); await until('Anlass noch da', () => read('projects', pid), p => !p.events?.length && !p.noDays); await page.keyboard.press('Escape');
});
test('Datei kurz gesperrt: eine Änderung von Claude kommt trotzdem an', async () => {
  const id = await page.evaluate(() => { const p = newPost({ title: 'Kurz gesperrt' }); save('posts', p); return p.id }); await until('Post fehlt', () => read('posts', id).catch(() => null), Boolean); await until('Speichert noch', () => page.evaluate(() => dirty.size), n => !n);
  const url = `**/api/db/posts/${id}`; let n = 0; await page.route(url, r => r.request().method() === 'GET' && n++ < 2 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"upstream_error"}' }) : r.continue());
  await claude('update_post', { id, title: 'Doch angekommen' }); await until('Änderung verloren', () => page.evaluate(id => S.posts[id]?.title, id), t => t === 'Doch angekommen'); /* Manchmal kommt die Änderung schon über die ganze Liste */ assert.ok(n > 0); await page.unroute(url); await page.evaluate(id => del('posts', id), id);
});

test('Kooperation: anlegen, Post zuordnen, „Werbung“ steht im Text und im Video', async () => {
  const pixel = () => page.evaluate(() => { const c = document.createElement('canvas'); c.width = 270; c.height = 480; Cut.frame(c.getContext('2d'), 270, 480, env(), 1, pl(), null); return [...c.getContext('2d').getImageData(0, 40, 90, 30).data].filter(v => v > 200).length });
  const ohne = await pixel(); await page.goto(`http://localhost:${port}/#plan`); await page.click('[data-a="deal"]'); await page.fill('#deal-n', 'Leimfabrik'); await page.click('#dealf .pri'); await page.waitForSelector('#dlg .item:has-text("Leimfabrik")'); await page.click('[data-a="closedlg"]');
  await page.goto(`http://localhost:${port}/#p-${blitz}`); await page.click('.sthead details.menu summary'); await page.selectOption('#p-deal', { label: 'Leimfabrik' }); await page.keyboard.press('Escape'); await stage('posten');
  await page.fill('#p-caption', 'Mein Test'); await page.click('[data-a="admark"]'); await until('Text nicht gekennzeichnet', () => read('posts', blitz), p => p.caption === 'Werbung | Mein Test' && p.deal); await page.waitForSelector('.adn:has-text("Als Werbung gekennzeichnet")');
  await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length); assert.ok(await pixel() > ohne + 50, 'Kennzeichnung fehlt im Bild');
});

test('Grafik im Vorschaubild verschieben, Größe ändern, zurücksetzen', async () => {
  const ov = async () => (await read('posts', blitz)).edit.ov.at(-1);
  await page.click('[data-a="et"][data-id="grafik"]'); await page.click('[data-a="ovadd"][data-id="zeigen"]'); await page.waitForSelector('.ovpos'); await until('Grafik nicht gespeichert', ov, o => o?.tpl === 'zeigen');
  const b = await page.locator('#ev').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + b.width * .1, y + b.height * .05, { steps: 4 }); await page.mouse.move(x + b.width * .2, y + b.height * .1, { steps: 4 }); await page.mouse.up();
  let o = await until('Platz nicht gespeichert', ov, o => o.x); assert.ok(Math.abs(o.x - .2) < .02 && Math.abs(o.y - .1) < .02, JSON.stringify(o)); assert.equal(await page.evaluate(() => X.play), false, 'Ziehen darf nicht abspielen');
  await page.locator('[data-ovs="gr"]').fill('1.4'); await until('Größe nicht gespeichert', ov, o => o.gr === 1.4);
  await page.click('[data-a="ovpos"]'); await until('Platz nicht zurückgesetzt', ov, o => o.x == null && o.gr == null); await page.keyboard.press('Control+z'); await until('Rückgängig wirkt nicht', ov, o => o.gr === 1.4); await page.click('[data-a="ovdel"]'); await until('Grafik nicht entfernt', async () => (await read('posts', blitz)).edit.ov.length, n => n === 0);
});

test('Ton: ein leiser und ein lauter Clip kommen gleich laut heraus, ohne zu übersteuern', async () => {
  const r = await page.evaluate(() => {
    const clip = v => { const b = new AudioBuffer({ length: 48000 * 6, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = i / 48000 % 1 < .7 ? Math.sin(i * .03) * v : 0; return { audio: b, dur: 6 } };
    const L = Cut.plan([{ s: 0, a: 0, b: 6, on: true }, { s: 1, a: 0, b: 6, on: true }]), M = Cut.mix([clip(.04), clip(.6)], L, { gfx: [], sfx: false }, 12), n = 48000 * 6;
    return { a: Cut.lufs(M.map(c => c.slice(0, n))), b: Cut.lufs(M.map(c => c.slice(n))), top: M[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0) };
  });
  assert.ok(Math.abs(r.a - r.b) < 1 && Math.abs(r.a + 14) < 1.5 && r.top < .95, JSON.stringify(r));
});

test('Eigene Clips: Bild und Video über die Stimme legen, sehen, speichern, nach dem Neuladen wieder da', async () => {
  const id = await page.evaluate(() => X.id), T = await page.evaluate(() => Cut.total(pl())), was = (await read('posts', id)).edit.br; assert.equal(was, undefined);
  const dir = path.join(data, 'aufnahmen', id), film = path.join(dir, Object.values(JSON.parse(fs.readFileSync(path.join(dir, 'liste.json'), 'utf8')).takes)[0].file), rot = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#ff0000'; x.fillRect(0, 0, 90, 160); return c.toDataURL('image/png').split(',')[1] }), 'base64');
  const pick = async files => { const [f] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a="bradd"]')]); await f.setFiles(files) };
  await page.click('[data-a="et"][data-id="clips"]'); await page.evaluate(() => { pause(); return seekTo(0) }); await pick([{ name: 'Rot.png', mimeType: 'image/png', buffer: rot }]); await page.waitForSelector('[data-br="d"]'); await page.fill('[data-br="d"]', '1');
  let e = (await until('Bild nicht gespeichert', () => read('posts', id), p => p.edit.br?.[0]?.d === 1)).edit; assert.deepEqual([e.br[0].kind, e.br[0].how, e.br[0].name], ['bild', 'voll', 'Rot.png']);
  // Rot im Bild, solange es läuft, danach wieder die Aufnahme
  const red = t => page.evaluate(async t => { await seekTo(t); const c = document.querySelector('#ev'), [r, g] = c.getContext('2d').getImageData(c.width / 2, c.height * .3, 1, 1).data; return r > 180 && g < 60 }, t); assert.ok(await red(.5), 'Bild ist nicht zu sehen'); assert.ok(!await red(1.4), 'Bild bleibt stehen');
  // Lücken unter 0,2 Sekunden schließt ContentOS absichtlich. 1,3 liegt sicher darüber, 1,2 hing an der Rundung
  await page.click('[data-a="brsel"][data-id=""]'); await page.evaluate(() => seekTo(1.3)); await pick(film); await page.waitForSelector('[data-a="brhow"][data-id="halb"]'); await page.click('[data-a="brhow"][data-id="halb"]');
  e = (await until('Video nicht gespeichert', () => read('posts', id), p => p.edit.br?.length === 2 && p.edit.br[1].how === 'halb')).edit; assert.ok(fs.existsSync(path.join(dir, e.br[1].f)));
  // Claude darf Vorhandenes anpassen, sofort sichtbar
  if (e.words.length) { await claude('edit_video', { id, clips: [{ id: e.br[1].id, start: .5 }] }); await until('Claude hat den Clip nicht geändert', () => page.evaluate(() => X.br[1]?.a), a => a === .5) }
  // Beide Wege des Speicherns zeigen das Bild
  for (const slow of [false, true]) { const r = await page.evaluate(async slow => { await Covers.ready(); const r = await Cut.render(X.srcs, X.segs, env(), { W: 270, H: 480, slow }), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(r.blob); await new Promise(k => v.onloadeddata = k); const at = async t => { await Cut.seek(v, t); const c = document.createElement('canvas'); c.width = 270; c.height = 480; const x = c.getContext('2d'); x.drawImage(v, 0, 0); const [q, g] = x.getImageData(135, 144, 1, 1).data; return q > 180 && g < 70 }; return { dur: r.dur, an: await at(.5), aus: await at(1.1) } }, slow); assert.ok(r.an && !r.aus && Math.abs(r.dur - T) < 1.2, JSON.stringify({ slow, T, ...r })) }
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && X.br.length === 2 && Covers.placed(pl()).length === 2, null, { timeout: 15000 });
  // Herausnehmen und zurückholen
  await page.click('[data-a="et"][data-id="clips"]'); await page.click(`[data-a="brdel"][data-id="${e.br[0].id}"]`); assert.equal(await page.evaluate(() => X.br.length), 1); await page.click('#toast button'); assert.equal(await page.evaluate(() => X.br.length), 2);
  await page.evaluate(() => { for (const b of [...X.br]) EA.brdel(b.id); EA.et('text') }); await until('Clips nicht entfernt', () => read('posts', id), p => !p.edit.br);
});

test('Reihenfolge: Satz an den Anfang, Zeile tauschen, gespeichert, nach dem Neuladen und mit Claude noch da, zurücksetzen', async () => {
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts }), d = X.srcs[0].dur, t = 'Hallo zusammen. Heute geht es los. Das ist der Trick.'.split(' '); X.words = t.map((w, i) => ({ w, s: 0, a: d * i / t.length, b: d * (i + .9) / t.length })); X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; keepEdit(); EA.et('text'); edDraw(); return old });
  const lines = () => page.$$eval('#tx p', L => L.map(l => l.querySelector('[data-w]').dataset.w)), mark = async (a, b) => { await page.click(`#tx [data-w="${a}"]`); await page.click(`#tx [data-w="${b}"]`, { modifiers: ['Shift'] }) }; assert.deepEqual(await lines(), ['0', '2', '6']);
  await mark(6, 9); await page.click('[data-a="wfirst"]'); assert.deepEqual(await lines(), ['6', '0', '2']); const len = await page.evaluate(() => Cut.total(pl()));
  await mark(6, 9); await page.click('[data-a="wmove"][data-id="1"]'); assert.deepEqual(await lines(), ['0', '6', '2']); await page.click('#toast button'); assert.deepEqual(await lines(), ['6', '0', '2']);
  await until('Reihenfolge nicht gespeichert', () => read('posts', id), p => p.edit.ord?.length > 1);
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && X.ord?.length); assert.deepEqual(await lines(), ['6', '0', '2']);
  await until('Seite noch nicht bereit', () => page.evaluate(() => !X.busy && X.rev === S.posts[X.id].edit.rev && !dirty.size), Boolean); await claude('edit_video', { id, move: [{ from: 2, to: 5, before: 6 }] }); await until('Claude hat nichts verschoben', lines, l => l.join() === '2,6,0');
  assert.ok(Math.abs(await page.evaluate(() => Cut.total(pl())) - len) < .1); await page.click('[data-a="ordreset"]'); assert.deepEqual(await lines(), ['0', '2', '6']);
  await page.evaluate(o => { Object.assign(X, o); keepEdit(); edDraw() }, keep); await until('Reihenfolge noch da', () => read('posts', id), p => !p.edit.ord);
});

test('Gesicht im Bild halten: Quervideo, Angebot annehmen, das Gesicht steht in der Mitte, auch gespeichert und nach dem Neuladen', async () => {
  const back = page.url(); await page.click('#quickbtn'); await page.fill('#qd', 'Quer gefilmt'); await page.click('#dlg form button.pri'); const { id } = await until('Idee nicht gespeichert', () => post('Quer gefilmt'), Boolean);
  // Ein gemaltes Gesicht, das von links nach rechts wandert
  const film = Buffer.from(await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'), t0 = performance.now(), T = 4000;
    const draw = () => { const x = 640 * (performance.now() - t0 < T / 2 ? .25 : .75), k = .7, e = (dx, dy, a, b, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x + dx * k, 170 + dy * k, a * k, b * k, 0, 0, 7); g.fill() };
      g.filter = 'none'; g.fillStyle = '#8a9099'; g.fillRect(0, 0, 640, 360); g.filter = 'blur(2px)'; e(0, -14, 66, 88, '#3a2a22'); e(0, 4, 56, 76, '#d9ae92'); for (const s of [-1, 1]) { e(s * 24, -22, 17, 5, '#4a3428'); e(s * 24, -8, 14, 8, '#5a4034') } e(0, 20, 11, 6, '#a87860'); e(0, 12, 6, 20, '#e8c4aa'); e(0, 42, 24, 7, '#8a4a44') };
    draw(); const iv = setInterval(draw, 33), a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.connect(d); o.start(); const r = new MediaRecorder(new MediaStream([...c.captureStream(30).getTracks(), ...d.stream.getTracks()]), { mimeType: 'video/webm' }), L = []; r.ondataavailable = e => L.push(e.data);
    r.start(); await new Promise(k => setTimeout(k, T)); await new Promise(k => { r.onstop = k; r.stop() }); clearInterval(iv); a.close(); return [...new Uint8Array(await new Blob(L).arrayBuffer())];
  }));
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('schnitt'); await page.setInputFiles('#vfile', { name: 'quer.webm', mimeType: 'video/webm', buffer: film }); await page.waitForSelector('#ev', { timeout: 30000 });
  // Dasselbe Video direkt importieren, über den Knopf und ins Fenster gezogen: jedes Mal ein eigener Post im Schnitt
  for (const [name, way] of [['Mein Import', async f => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('#vidbtn')]); await c.setFiles(f) }], ['Gezogen', f => page.evaluate(([n, b]) => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(b)], n, { type: 'video/webm' })); document.querySelector('#view').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d })) }, [f.name, [...f.buffer]])]]) {
    await page.goto(`http://localhost:${port}/#heute`); await page.waitForFunction(() => S.view === 'heute'); await way({ name: name + '.webm', mimeType: 'video/webm', buffer: film }); const q = await until('Import ohne Schnitt', () => post(name), p => p?.edit?.segs?.length, 30000); await page.waitForSelector('#ev', { timeout: 30000 });
    assert.deepEqual([q.status, await page.evaluate(() => S.id)], ['dreh', q.id]); assert.equal((await posts()).filter(p => p.title === name).length, 1); assert.ok((await fetch(`http://localhost:${port}/api/db/posts/${q.id}`, { method: 'DELETE', headers: { 'X-ContentOS': '1' } })).ok);
  }
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('schnitt'); await page.setInputFiles('#vfile', { name: 'quer.webm', mimeType: 'video/webm', buffer: film }); await page.waitForFunction(id => X.id === id, id); await page.waitForSelector('#ev', { timeout: 30000 });
  await page.click('[data-a="facefind"]'); await page.waitForFunction(() => X.face && X.E.follow, null, { timeout: 60000 });
  const spots = () => page.evaluate(async () => { pause(); const o = [], T = Cut.total(pl()); for (const t of [T * .2, T * .85]) { await seekTo(t); const c = document.querySelector('#ev'), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; await Cut.frame(k.getContext('2d'), k.width, k.height, { ...env(), cap: false, bar: false }, t, pl(), X.srcs[0].video); const F = await Gesicht.look({ src: k, w: k.width, h: k.height }); o.push(F.sort((a, b) => b.q - a.q)[0]?.x ?? -1) } return o });
  for (const x of await spots()) assert.ok(x > .35 && x < .65, `Gesicht steht bei ${x}`);
  await until('Gesicht nicht gespeichert', () => read('posts', id), p => p.edit?.face?.[0]?.length > 9 && p.edit.E.follow);
  await page.click('[data-a="et"][data-id="bild"]'); assert.equal(await page.locator('[data-e="fx"]').count(), 0); await page.click('[data-face]'); assert.ok((await spots()).some(x => x < .35 || x > .65)); await page.click('[data-face]'); await page.waitForFunction(() => X.E.follow);
  await page.goto(back); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(id => X.id !== id, id);
  // In einer Aufnahme ohne Gesicht bleibt alles, wie es war
  await page.click('[data-a="et"][data-id="bild"]'); await page.click('[data-face]'); await page.waitForSelector('#toast:has-text("kein Gesicht")', { timeout: 60000 }); await page.waitForSelector('[data-face]'); assert.deepEqual(await page.evaluate(() => [!!X.E.follow, !!X.face]), [false, false]); await page.click('[data-a="et"][data-id="text"]');
});

// Einfarbiges Video mit Ton, als Datei zum Auswählen
const clip = (color, ms) => page.evaluate(async ([color, T]) => {
  const c = document.createElement('canvas'); c.width = 180; c.height = 320; const g = c.getContext('2d'), draw = () => { g.fillStyle = color; g.fillRect(0, 0, 180, 320); g.fillStyle = '#fff'; g.fillRect(performance.now() / 9 % 160, 20, 20, 20) }; draw();
  const iv = setInterval(draw, 33), a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.connect(d); o.start(); const r = new MediaRecorder(new MediaStream([...c.captureStream(30).getTracks(), ...d.stream.getTracks()]), { mimeType: 'video/webm' }), L = []; r.ondataavailable = e => L.push(e.data);
  r.start(); await new Promise(k => setTimeout(k, T)); await new Promise(k => { r.onstop = k; r.stop() }); clearInterval(iv); a.close(); return [...new Uint8Array(await new Blob(L).arrayBuffer())];
}, [color, ms]), file = (name, b) => ({ name: name + '.webm', mimeType: 'video/webm', buffer: Buffer.from(b) });
test('Medien: eigener Bereich Schnitt, mehrere Videos importieren, in die Zeitleiste ziehen, Geräusche als Blöcke, Claude setzt Videos ein, alles übersteht das Neuladen', async () => {
  const back = page.url(), open = await page.locator('#ev').count();
  const [rot, gruen, blau] = await Promise.all([clip('#c00000', 3000), clip('#00a000', 2000), clip('#0000c0', 2400)]);
  // Der Schnitt hat einen eigenen Bereich in der Leiste. Von dort geöffnet, fehlen die Arbeitsschritte
  await page.click('#rail [data-id="schnitt"]'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#view [data-a="vidnew"]')]); await fc.setFiles(file('Rot', rot)); const { id } = await until('Import ohne Schnitt', () => post('Rot'), p => p?.edit?.segs?.length, 30000); await page.waitForSelector('#ev', { timeout: 30000 });
  assert.equal(await page.locator('.pages').count(), 0); assert.match(page.url(), /#s-/); assert.equal(await page.locator('#rail [aria-current]').getAttribute('data-id'), 'schnitt');
  const edit = async () => (await read('posts', id)).edit, order = () => page.evaluate(() => pl().map(p => p.s).filter((s, i, L) => !i || L[i - 1] !== s).join()), saved = f => until('Nicht gespeichert', edit, f);
  // Zwei Videos nachlegen: Sie liegen in der Ablage, das Video bleibt gleich lang
  await page.evaluate(() => { change(() => { X.words = [{ w: 'Eins', s: 0, a: .2, b: .8 }, { w: 'zwei.', s: 0, a: 1.6, b: 2.2 }]; X.heard = true; X.cuts = [{ s: 0, a: 0, b: 1e5, on: true }]; recut() }); EA.split(); EA.et('medien') }); const full = await page.evaluate(() => Cut.total(pl()));
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a="medadd"]')]); await fc2.setFiles([file('Grün', gruen), file('Blau', blau)]); let e = await saved(e => e.files.length === 3 && e.pool?.length === 2); assert.deepEqual([e.pool, e.more.length], [[1, 2], 2]); assert.ok(Math.abs(await page.evaluate(() => Cut.total(pl())) - full) < .01);
  // Grün mitten ins Video ziehen, Blau über die Stimme
  await page.evaluate(() => { change(() => { const g = X.segs[0]; X.segs.splice(0, 1, { ...g, b: 1.2 }, { ...g, a: 1.2 }) }); edDraw() }); const at = async t => page.evaluate(t => toTape(0, t) / srcTotal() * TL.W - TL.x, t), box = await page.locator('#wc').boundingBox();
  await page.locator('[data-zug="med:1"]').dragTo(page.locator('#wc'), { targetPosition: { x: await at(1.25), y: box.height / 2 + 10 } }); await until('Grün liegt nicht in der Mitte', order, o => o === '0,1,0'); await saved(e => e.pool?.join() === '2' && e.ord?.length > 2);
  await page.locator('[data-zug="med:2"]').dragTo(page.locator('#wc'), { targetPosition: { x: await at(.3), y: 10 } }); e = await saved(e => e.br?.length === 1); assert.equal(e.br[0].f, e.more[1].f, 'Die Datei soll nicht doppelt liegen'); assert.deepEqual(e.pool, [2]);
  // Rückgängig nimmt beides zurück und verliert die importierten Videos nicht
  await page.evaluate(() => { EA.undo(); EA.undo(); EA.undo(); EA.undo(); EA.undo(); EA.undo() }); assert.deepEqual(await page.evaluate(() => [X.pool, X.srcs.length]), [[1, 2], 3]); await page.evaluate(() => { while (X.redo.length) EA.redo() }); assert.equal(await order(), '0,1,0');
  // Geräusch aus der Liste an eine Stelle ziehen, kürzen, verschieben. Die Vorschau und das fertige Video rechnen gleich
  await page.click('[data-a="et"][data-id="ton"]'); await page.selectOption('[data-sgroup]', 'Lustig'); await page.locator('[data-zug="snd:kratzer"]').scrollIntoViewIfNeeded(); const want = await page.evaluate(() => toSrc(1) / srcTotal() * TL.W - TL.x); await page.locator('[data-zug="snd:kratzer"]').dragTo(page.locator('#wc'), { targetPosition: { x: want, y: 60 } });
  await saved(e => e.snd?.length === 1); const snd = () => page.evaluate(() => { const q = Tonspur.spans()[0], k = TL.W / srcTotal(); return { at: q.at, x0: q.g0 * k - TL.x, x1: q.g1 * k - TL.x, y: wb() + GL / 2, a: q.o.a || 0, d: q.o.d ?? null, len: Sfx.len(q.o.k) } }); let q = await until('Klang nicht geladen', snd, q => q.len > .1); assert.ok(Math.abs(q.at - 1) < .05, String(q.at));
  const pull = async (x, y, dx) => { const b = await page.locator('#wc').boundingBox(); await page.mouse.move(b.x + x, b.y + y); await page.mouse.down(); await page.mouse.move(b.x + x + dx / 2, b.y + y, { steps: 3 }); await page.mouse.move(b.x + x + dx, b.y + y, { steps: 3 }); await page.mouse.up() };
  await pull(q.x1 - 1, q.y, -(q.x1 - q.x0) / 3); let n = await snd(); assert.ok(n.d < q.len * .8 && Math.abs(n.at - q.at) < .01, JSON.stringify(n)); await pull(n.x0 + 1, n.y, (n.x1 - n.x0) / 4); const m = await snd(); assert.ok(m.a > .02 && m.at > n.at && Math.abs(m.at + m.d - n.at - n.d) < .03, JSON.stringify([n, m])); await pull((m.x0 + m.x1) / 2, m.y, 60); q = await snd(); assert.ok(q.at > m.at + .05 && q.d === m.d && q.a === m.a, JSON.stringify([m, q]));
  await page.fill('[data-sn="v"]', '0.5'); await saved(e => e.snd[0].v === .5 && e.snd[0].a > 0 && e.snd[0].d > 0); const pk = await page.evaluate(async () => { await Sfx.ready(env().snd); const M = v => { const T = Sfx.track(env().snd.map(o => ({ ...o, v })), 12, 1)[0], i = T.findIndex(x => x), z = T.findLastIndex(x => x); return [i / 48000, z / 48000, T.reduce((a, x) => Math.max(a, Math.abs(x)), 0)] }; return [M(1), M(.5)] }); assert.ok(Math.abs(pk[0][0] - q.at) < .03 && Math.abs(pk[0][1] - q.at - q.d) < .03 && Math.abs(pk[1][2] - pk[0][2] / 2) < .001, JSON.stringify([pk, q]));
  await page.click('[data-a="sndup"]'); await saved(e => e.snd.length === 2); await page.focus('#wc'); await page.keyboard.press('Delete'); await saved(e => e.snd.length === 1); await page.click('[data-a="undo"]'); await saved(e => e.snd.length === 2);
  // Claude sieht alle Videos, setzt Blau ans Ende und kürzt ein Geräusch
  const seen = await claude('get_edit', { id }); assert.deepEqual(seen.medien.map(m => [m.nr, m.name, m.im_video]), [[1, 'Rot.webm', true], [2, 'Grün.webm', true], [3, 'Blau.webm', false]]); await until('Seite noch nicht bereit', () => page.evaluate(() => X.rev === S.posts[X.id].edit.rev && !dirty.size), Boolean);
  await claude('edit_video', { id, media: [{ nr: 3, to: 'video', start: .5, end: 1.5 }], sounds: [{ id: seen.geraeusche[0].id, volume: 150 }, { id: seen.geraeusche[1].id, remove: true }] }); await until('Claude hat Blau nicht eingesetzt', order, o => o === '0,1,0,2'); assert.ok(Math.abs(await page.evaluate(() => pl().at(-1).len) - 1) < .01); assert.deepEqual(await page.evaluate(() => X.snd.map(o => o.v)), [1.5]);
  // Nach dem Neuladen sind alle Videos wieder da. Herausnehmen legt eins zurück, Entfernen löscht es aus der Ablage
  await page.reload(); await page.waitForSelector('#vdrop', { timeout: 15000 }); await page.setInputFiles('#vfile', file('Rot', rot)); await page.waitForFunction(() => X.srcs.length === 3, null, { timeout: 30000 }); await page.waitForSelector('#ev'); assert.equal(await order(), '0,1,0,2'); await page.click('[data-a="et"][data-id="medien"]');
  const color = await page.evaluate(async () => { const c = document.querySelector('#ev'); X.br = []; X.E.cap = false; X.E.hook = false; await seekTo(Cut.total(pl()) - .3); return [...c.getContext('2d').getImageData(c.width / 2, c.height * .8, 1, 1).data] }); assert.ok(color[2] > 100 && color[0] < 80, String(color));
  if (process.env.CONTENTOS_BILDER) await page.screenshot({ path: path.join(process.env.CONTENTOS_BILDER, 'medien.png') });
  await page.click('[data-a="medout"][data-id="2"]'); await saved(e => e.pool?.join() === '2'); assert.equal(await order(), '0,1,0'); await page.click('[data-a="meddel"][data-id="2"]'); await saved(e => e.files.length === 2 && e.more.length === 1); assert.equal(await order(), '0,1,0');
  await page.click('[data-a="back"]'); await page.waitForSelector(`.cuts [data-id="${id}"]`); await page.click(`.cuts [data-id="${id}"]`); await page.click('.sthead [data-a="open"]'); await page.waitForSelector('.pages');
  assert.ok((await fetch(`http://localhost:${port}/api/db/posts/${id}`, { method: 'DELETE', headers: { 'X-ContentOS': '1' } })).ok); await page.goto(back); if (open) { await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(id => X.id && X.id !== id, id) }
});

test('Medien: falsches Video, zweites Fenster, doppelte und fehlende Dateien kosten keinen Schnitt, neue Videos werden angehört', async () => {
  const back = page.url(), open = await page.locator('#ev').count(), [rot, gruen, blau] = await Promise.all([clip('#c00000', 2500), clip('#00a000', 1500), clip('#0000c0', 1900)]), G = file('Grün', gruen);
  await page.click('#rail [data-id="schnitt"]'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#view [data-a="vidnew"]')]); await fc.setFiles(file('Rot2', rot)); const { id } = await until('Import ohne Schnitt', () => post('Rot2'), p => p?.edit?.segs?.length, 30000); await page.waitForSelector('#ev', { timeout: 30000 });
  const edit = async () => (await read('posts', id)).edit, order = (p = page) => p.evaluate(() => pl().map(p => p.s).filter((s, i, L) => !i || L[i - 1] !== s).join()), saved = f => until('Nicht gespeichert', edit, f), words = () => page.evaluate(() => X.words.map(w => w.w + w.s).join());
  const add = async (L, p = page) => { const n = await p.evaluate(() => { EA.et('medien'); return X.srcs.length }), [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-a="medadd"]')]); await fc.setFiles(L); await p.waitForFunction(n => X.srcs.length === n, n + L.length, { timeout: 20000 }) };
  const again = async (L, p = page) => { await p.goto('about:blank'); await p.goto(`http://localhost:${port}/#s-${id}`); await p.waitForSelector('#vdrop'); await p.setInputFiles('#vfile', L) }, ready = (n, p = page) => p.waitForFunction(n => X.srcs.length === n && document.querySelector('#ev'), n, { timeout: 30000 });
  // Ist der übrige Text erkannt, hört die Erkennung in jedes neue Video hinein, auch in dieselbe Datei ein zweites Mal
  await page.evaluate(() => { change(() => { X.words = [{ w: 'Eins', s: 0, a: .2, b: .8 }]; X.heard = true; X.cuts = [{ s: 0, a: 0, b: 1e5, on: true }]; recut() }); window.old = [Ears.hear, ls.get('ears', 0)]; ls.set('ears', 1); Ears.hear = async L => L.flatMap((s, i) => s.audio ? [{ w: 'Neu', s: i, a: .2, b: .6 }] : []) });
  await add([G]); await until('Grün nicht angehört', words, w => w === 'Eins0,Neu1'); await add([G]); await until('Zweites Grün nicht angehört', words, w => w === 'Eins0,Neu1,Neu2'); await page.evaluate(() => { Ears.hear = old[0]; ls.set('ears', old[1]) });
  // Die erste der beiden gleichen Dateien geht, die zweite bleibt im Video
  await page.click('[data-a="medin"][data-id="2"]'); await saved(e => e.pool?.join() === '1'); await page.click('[data-a="meddel"][data-id="1"]'); await saved(e => e.files.length === 2 && !e.pool?.length); await ready(2); assert.equal(await order(), '0,1'); assert.equal(await words(), 'Eins0,Neu1');
  // Rückgängig stellt auch die Reihenfolge wieder her
  await page.click('[data-a="et"][data-id="medien"]'); await page.evaluate(() => { EA.medin('1'); EA.srcmove('1,-1') }); assert.equal(await order(), '1,0'); await page.evaluate(() => EA.undo()); assert.equal(await order(), '0,1');
  // Falsches Video gewählt: Der Schnitt lässt sich zurückholen, die Größe der Bilder stimmt
  await page.evaluate(() => { X.t = .5; EA.medover('0') }); const own = path.join(data, 'aufnahmen', id, (await saved(e => e.words.length === 2 && !e.ord && e.br?.length)).br[0].f); await again(file('Falsch', blau)); await page.waitForSelector('#toast button'); assert.match(await page.textContent('#toast'), /anderes Video/); await page.evaluate(() => Covers.ready()); assert.ok(fs.existsSync(own), 'Der Clip muss für Rückgängig bleiben'); await page.click('#toast button'); await saved(e => e.words.length === 2 && e.segs.some(g => g.s === 1 && g.on));
  await again(file('Rot2', rot)); await ready(2); assert.equal(await order(), '0,1'); assert.deepEqual(await page.evaluate(() => X.srcs.map(s => [s.w, s.h])), [[180, 320], [180, 320]]);
  // Ein zweites Fenster importiert: Das erste hält an und lädt auf Knopfdruck, danach geht in beiden nichts verloren
  const ctx = await browser.newContext({ locale: 'de-DE' }), p2 = await visit(ctx); await again(file('Rot2', rot), p2); await ready(2, p2); await add([file('Blau', blau)], p2); await p2.click('[data-a="medin"][data-id="2"]'); await saved(e => e.files.length === 3 && !e.pool); const { rev } = await edit(); await page.click('#reopen button'); await ready(3); assert.equal(await order(), '0,1,2'); assert.equal((await edit()).rev, rev, 'Laden allein darf nichts speichern');
  await page.evaluate(() => EA.ovadd('hook')); await saved(e => e.files.length === 3 && e.more.length === 2 && e.ov.length === 1); await ctx.close();
  // Eine Datei fehlt auf diesem Gerät: ohne sie öffnen ändert erst einmal nichts, alle auswählen bringt sie unter ihrem Namen zurück
  const e = await edit(), gone = path.join(data, 'aufnahmen', id, e.more[0].f); fs.rmSync(gone); await again(file('Rot2', rot)); await page.click('#edmsg button'); await ready(2); assert.equal(await order(), '0,1'); assert.deepEqual((await edit()).files, e.files);
  await page.click('#toast button'); await page.waitForSelector('#vdrop'); await page.setInputFiles('#vfile', [file('Rot2', rot), G, file('Blau', blau)]); await ready(3); assert.equal(await order(), '0,1,2'); assert.ok(fs.existsSync(gone)); assert.deepEqual((await edit()).more, e.more);
  // Eine Fassung, deren Datei hier fehlt, kommt ohne sie zurück, der Stand davor bleibt erreichbar. Danach passen auch die Nummern beim Entfernen
  await page.evaluate(() => { Fassungen.keep('Alt'); EA.medout('1'); EA.meddel('1') }); await saved(e => e.files.length === 2 && e.more.length === 1); fs.rmSync(gone); await page.evaluate(() => MORE.click.fsback(S.posts[X.id].cutv.find(v => v.n === 'Alt').id)); await page.waitForSelector('#toast:has-text("wieder da")'); await saved(e => e.files.length === 2 && e.more[0].name === 'Blau.webm'); assert.equal(await order(), '0,1');
  await page.evaluate(() => { EA.medout('1'); EA.meddel('1') }); await saved(e => e.files.length === 1 && !e.more); assert.equal(await order(), '0');
  assert.ok((await fetch(`http://localhost:${port}/api/db/posts/${id}`, { method: 'DELETE', headers: { 'X-ContentOS': '1' } })).ok); await page.goto(back); if (open) { await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(id => X.id && X.id !== id, id) }
});

test('Schnittvorlage: Beispielvideo messen, Claude verfeinert, merken, anwenden, Rückgängig, auch Claude Desktop kennt sie, entfernen', async () => {
  // Ein gemaltes Beispiel: jede Sekunde springt das Bild näher heran oder zurück, darunter wechseln Untertitel
  const film = Buffer.from(await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 270; c.height = 480; const g = c.getContext('2d'), t0 = performance.now();
    const draw = () => { const t = (performance.now() - t0) / 1e3, z = (t | 0) % 2 ? 1.16 : 1; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#5b7488'; g.fillRect(0, 0, 270, 480); g.translate(135, 240); g.scale(z, z); g.translate(-135, -240); for (let i = 0; i < 24; i++) { g.fillStyle = `hsl(${i * 47} 45% ${30 + i * 13 % 40}%)`; g.beginPath(); g.arc(20 + i * 83 % 240, 40 + i * 61 % 400, 16 + i % 5 * 6, 0, 7); g.fill() }
      g.setTransform(1, 0, 0, 1, 0, 0); g.font = '900 25px sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = '#000'; g.fillStyle = '#fff'; const s = ['SO SIEHT', 'DAS HIER', 'WIRKLICH', 'GUT AUS'][(t / .5 | 0) % 4]; g.strokeText(s, 135, 330); g.fillText(s, 135, 330) };
    draw(); const iv = setInterval(draw, 33), r = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm', videoBitsPerSecond: 4e6 }), L = []; r.ondataavailable = e => L.push(e.data); r.start(); await new Promise(k => setTimeout(k, 6000)); await new Promise(k => { r.onstop = k; r.stop() }); clearInterval(iv); return [...new Uint8Array(await new Blob(L).arrayBuffer())];
  }));
  const [id, pid, was] = await page.evaluate(() => [X.id, S.posts[X.id].project, plain(X.E)]); await page.click('[data-a="et"][data-id="look"]'); await page.setInputFiles('#vbfile', { name: 'vorbild.webm', mimeType: 'video/webm', buffer: film }); await page.waitForSelector('#vb-name', { timeout: 60000 });
  assert.match(await page.textContent('#dlg .list'), /Alle (0,9|1|1,0|1,1|1,2)\d* Sekunden wechselt das Bild.*springt das Bild näher heran.*Untertitel stehen unten/s);
  // Claude sieht nur Messwerte. Unsinniges in der Antwort zählt nicht
  await page.evaluate(() => { window.alt = sample; sample = { ...sample, json: async q => { window.frage = String(q); return { name: 'Schnell nah', kurz: 'Für kurze Tipps', einstellungen: { capStyle: 'karaoke', beat: 900, quatsch: 1 }, regeln: 'Der erste Satz ist eine Frage.' } } } }); await page.click('[data-a="vbclaude"]'); await until('Claude hat nichts verfeinert', () => page.inputValue('#vb-name'), v => v === 'Schnell nah'); assert.match(await page.evaluate(() => { sample = alt; return frage }), /"zooms":\d/);
  await page.click('[data-s="vbsave"] .pri'); const [l] = (await until('Vorlage nicht gespeichert', () => read('projects', pid), p => p.looks?.length === 1)).looks; assert.deepEqual([l.name, l.E.capStyle, l.E.beat, l.E.quatsch, l.rules], ['Schnell nah', 'karaoke', 12, undefined, 'Der erste Satz ist eine Frage.']);
  await until('Vorlage nicht angewendet', () => read('posts', id), p => p.edit.E.style === l.id && p.edit.E.capStyle === 'karaoke'); await page.waitForSelector('[data-a="vbuse"][aria-pressed="true"]');
  if (await page.evaluate(() => X.words.length)) { const e = await claude('get_edit', { id }); assert.match(e.stile[l.id], /erste Satz ist eine Frage/); await claude('edit_video', { id, style: 'ruhig' }); await until('Claude hat den Look nicht gewechselt', () => page.evaluate(() => X.E.style), s => s === 'ruhig'); await claude('edit_video', { id, style: l.id }); await until('Claude hat die Vorlage nicht genommen', () => page.evaluate(() => X.E.style), s => s === l.id) }
  await page.click('[data-a="vbdel"]'); await until('Vorlage noch da', () => read('projects', pid), p => !p.looks.length); await page.click('#toast button'); await until('Vorlage nicht zurück', () => read('projects', pid), p => p.looks.length === 1); await page.click('[data-a="vbdel"]');
  await page.evaluate(E => { change(() => { X.E = E; recut() }); EA.et('text'); edDraw() }, was);
});

test('Geräusche und Ideen: Claude schlägt vor, Geräusch ist zu hören, Clip aus der Idee, Farben angleichen, alles übersteht das Neuladen', async () => {
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts, E: X.E, br: X.br }), d = X.srcs[0].dur, t = 'Hallo zusammen. Heute geht es los. Das ist der Trick.'.split(' '); X.words = t.map((w, i) => ({ w, s: 0, a: d * i / t.length, b: d * (i + .9) / t.length })); X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; keepEdit(); EA.et('clips'); edDraw(); return old });
  await page.evaluate(() => { window.alt = sample; sample = { ...sample, json: async q => { window.frage = String(q); return { sounds: [{ at: 2, k: 'bumm' }, { at: 99, k: 'ding' }], ideas: [{ at: 6, to: 8, text: 'Hand zeigt den Trick', q: 'hand trick' }] } } } }); await page.click('[data-a="hvor"]'); await page.waitForSelector('[data-a="hiadd"]');
  assert.match(await page.evaluate(() => { sample = alt; return frage }), /Heute\[2\]/); let e = (await until('Vorschläge nicht gespeichert', () => read('posts', id), p => p.edit.snd?.length === 1 && p.edit.idea?.length === 1)).edit; assert.deepEqual([e.snd[0].k, e.idea[0].text], ['bumm', 'Hand zeigt den Trick']);
  // Das Geräusch liegt im fertigen Ton, genau an seiner Stelle
  const loud = await page.evaluate(() => { const L = pl(), n = { audio: new AudioBuffer({ length: 48000 * 9, numberOfChannels: 1, sampleRate: 48000 }), dur: 9 }, M = Cut.mix([n], L, { ...env(), gfx: [], level: false }, Cut.total(L))[0], at = env().snd[0].at, pk = (a, b) => { let m = 0; for (let i = a * 48000 | 0; i < b * 48000; i++) m = Math.max(m, Math.abs(M[i] || 0)); return m }; return [pk(0, at - .05), pk(at, at + .4)] }); assert.ok(loud[0] < .001 && loud[1] > .1, String(loud));
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; c.getContext('2d').fillRect(0, 0, 90, 160); return c.toDataURL('image/png').split(',')[1] }), 'base64'), [f] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-a="hiadd"]')]); await f.setFiles([{ name: 'Trick.png', mimeType: 'image/png', buffer: png }]);
  e = (await until('Clip aus der Idee fehlt', () => read('posts', id), p => p.edit.br?.length === 1 && !p.edit.idea)).edit; assert.ok(Math.abs(e.br[0].t - e.words[6].a) < .1 && e.br[0].d > 1.5);
  await page.click('[data-a="brsel"][data-id=""]').catch(() => {}); await page.click('[data-a="et"][data-id="ton"]'); await page.click('[data-a="hsadd"][data-id="ding"]'); await page.click(`[data-a="hsdel"][data-id="${e.snd[0].id}"]`); await until('Geräusche stimmen nicht', () => read('posts', id), p => p.edit.snd?.map(o => o.k).join() === 'ding');
  // Bibliothek: Gruppe wählen, anhören, einfügen. Der Klang aus der Datei liegt im Ton, alle Dateien sind lesbar
  await page.selectOption('[data-sgroup]', 'Lustig'); await page.click('[data-a="hsplay"][data-id="kratzer"]'); await page.click('[data-a="hsadd"][data-id="kratzer"]'); await until('Geräusch aus der Bibliothek fehlt', () => read('posts', id), p => p.edit.snd?.some(o => o.k === 'kratzer'));
  const lib = await page.evaluate(async () => { const all = Object.keys(SOUNDS); await Sfx.ready(all.map(snd => ({ snd }))); const M = Sfx.track([{ at: 1, dur: 1, snd: 'kratzer', solo: true, spec: {} }], 3)[0], pk = (a, b) => M.slice(a * 48000, b * 48000).reduce((m, v) => Math.max(m, Math.abs(v)), 0); return { fehlt: all.filter(k => !(Sfx.get(k)?.length > 3000)), vor: pk(0, .99), da: pk(1, 1.8) } });
  assert.deepEqual(lib.fehlt, []); assert.ok(lib.vor === 0 && lib.da > .1, JSON.stringify(lib)); await page.click(`[data-a="hsdel"][data-id="${(await read('posts', id)).edit.snd.find(o => o.k === 'kratzer').id}"]`); await until('Geräusch nicht entfernt', () => read('posts', id), p => p.edit.snd?.length === 1);
  await page.click('[data-a="et"][data-id="bild"]'); await page.click('[data-tune]'); await until('Farben nicht gemessen', () => read('posts', id), p => p.edit.E.tune && p.edit.col?.[0]?.b > 0, 20000);
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && X.snd.length === 1 && X.col); await page.click('[data-a="et"][data-id="bild"]'); assert.ok(await page.isChecked('[data-tune]')); await page.click('[data-tune]'); await until('Farben nicht aus', () => read('posts', id), p => !p.edit.E.tune);
  await page.evaluate(o => { change(() => { Object.assign(X, o); X.snd = []; X.idea = []; X.col = null }); EA.et('text'); edDraw() }, keep); await until('Nicht aufgeräumt', () => read('posts', id), p => !p.edit.snd && !p.edit.br && !p.edit.col);
});

test('Keyframes, Kürzen am Zeiger und Farbregler: wirken im Bild und überstehen das Neuladen', async () => {
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts, E: X.E, br: X.br, ov: X.ov }), d = X.srcs[0].dur; X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; X.br = []; X.ov = []; Object.assign(X.E, { cap: false, hook: false, zoom: false, push: false, hit: false, fit: 'fill', follow: false }); keepEdit(); edDraw(); return old });
  const at = t => page.evaluate(t => seekTo(t), t), set = (sel, v) => page.evaluate(([s, v]) => { const i = document.querySelector(s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) }, [sel, v]), dur = await page.evaluate(() => X.srcs[0].dur);
  await at(.2); await page.click('.trans [data-a="kfset"]'); await until('Kein Keyframe', () => read('posts', id), p => p.edit.kf?.length === 1); await at(1); await set('[data-kf="z"]', 2); const { edit } = await until('Regler setzt keinen Keyframe', () => read('posts', id), p => p.edit.kf?.length === 2); assert.deepEqual(edit.kf.map(k => k.z), [1, 2]);
  await at(.6); assert.ok(Math.abs(Number(await page.inputValue('[data-kf="z"]')) - 1.5) < .05, 'dazwischen die Hälfte');
  // Dieselbe Stelle der Aufnahme sieht mit und ohne Keyframes und mit Wärme anders aus
  const diff = (a, b) => page.evaluate(([a, b]) => { const m = document.createElement('canvas'), k = m.getContext('2d'); m.width = 90; m.height = 160; for (let i = 0; i < 36; i++) { k.fillStyle = `hsl(${i * 70} 60% ${30 + i}%)`; k.fillRect(i % 6 * 15, (i / 6 | 0) * 27, 15, 27) } const px = o => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const g = c.getContext('2d'); Cut.frame(g, 90, 160, { ...env(), ...o }, X.t, pl(), { src: m, w: 90, h: 160, rot: 0 }); return g.getImageData(0, 0, 90, 160).data }, x = px(a), y = px(b); let n = 0; for (let i = 0; i < x.length; i++) n += Math.abs(x[i] - y[i]); return n / x.length }, [a, b]);
  await at(1); assert.ok(await diff({}, { keys: [] }) > 1, 'Zoom zu sehen'); assert.ok(await diff({}, { warm: .5 }) > 1, 'Wärme zu sehen'); assert.ok(await diff({}, { hell: .3 }) > 1, 'Helligkeit zu sehen'); assert.equal(await diff({}, {}), 0);
  // Raute in der Zeitleiste ziehen, dann zurücknehmen
  const box = await page.locator('#wc').boundingBox(), y = box.y + box.height - 11, x = await page.evaluate(() => toTape(0, 1) / srcTotal() * TL.W - TL.x); await page.mouse.move(box.x + x, y); await page.mouse.down(); await page.mouse.move(box.x + x + 30, y, { steps: 4 }); await page.mouse.up();
  await until('Raute nicht verschoben', () => read('posts', id), p => p.edit.kf[1].t > 1.01); await page.evaluate(() => EA.undo()); await until('Nicht zurückgenommen', () => read('posts', id), p => p.edit.kf[1].t === edit.kf[1].t);
  await page.click('[data-fold="farbe"] summary'); await set('[data-e="warm"]', .3); await until('Wärme nicht gespeichert', () => read('posts', id), p => p.edit.E.warm === .3);
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && X.kf.length === 2 && X.E.warm === .3);
  await at(1); await page.click('[data-a="trimv"]'); await until('Davor nicht weg', () => read('posts', id), p => Math.abs(p.edit.segs.filter(g => g.on).reduce((n, g) => n + g.b - g.a, 0) - (dur - 1)) < .05);
  await page.click('[data-a="et"][data-id="bild"]'); await page.click('[data-a="kfdel"]'); await page.evaluate(o => { change(() => Object.assign(X, o)); EA.et('text'); edDraw() }, keep); await until('Nicht aufgeräumt', () => read('posts', id), p => !p.edit.kf);
});

test('Farbräder, Kurven, Farbdatei, Keyframes an Grafiken, Umsortieren mit der Maus und Schnittpaket', async () => {
  assert.ok(await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')), 'Chrome hat hier kein WebGL, ohne das färbt ContentOS nicht');
  const id = await page.evaluate(() => X.id), keep = await page.evaluate(() => { const old = plain({ words: X.words, segs: X.segs, cuts: X.cuts, E: X.E, br: X.br, ov: X.ov, ord: X.ord }), d = X.srcs[0].dur; X.segs = [{ s: 0, a: 0, b: 1, on: true }, { s: 0, a: 1, b: d, on: true }]; X.cuts = []; X.br = []; X.ov = []; X.kf = []; X.ord = null; Object.assign(X.E, { cap: false, hook: false, zoom: false, push: false, hit: false, fit: 'fill', follow: false, tune: false, grade: 'natur' }); keepEdit(); EA.et('bild'); edDraw(); return old });
  const mean = o => page.evaluate(o => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const g = c.getContext('2d'), E = { ...env(), ...o }; Cut.frame(g, 90, 160, E, X.t, pl(), X.srcs[0].video); const p = g.getImageData(0, 0, 90, 160).data, s = [0, 0, 0]; p.forEach((v, i) => { if (i % 4 < 3) s[i % 4] += v / 14400 }); return s }, o || {});
  await page.evaluate(() => seekTo(.5)); const plain0 = await mean(); await page.click('[data-fold="raeder"] summary'); await page.locator('[data-rad="m"]').scrollIntoViewIfNeeded(); let r = await page.locator('[data-rad="m"]').boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + r.width * .95, r.y + r.height / 2, { steps: 4 }); await page.mouse.up();
  await until('Farbrad nicht gespeichert', () => read('posts', id), p => p.edit.E.rad?.m.x > .8); const red = await mean(); assert.ok(red[0] - red[2] > plain0[0] - plain0[2] + 8, `Mitten röter: ${plain0} → ${red}`);
  await page.focus('[data-rad="m"]'); const t0 = await page.evaluate(() => X.t); await page.keyboard.press('ArrowUp'); await until('Pfeiltaste bewegt den Punkt nicht', () => read('posts', id), p => p.edit.E.rad.m.y > .02); assert.equal(await page.evaluate(() => X.t), t0, 'der Zeiger bleibt stehen'); await page.click('[data-a="radreset"]'); await until('Räder nicht zurück', () => read('posts', id), p => !p.edit.E.rad);
  await page.click('[data-fold="kurven"] summary'); await page.locator('.kurve').scrollIntoViewIfNeeded(); r = await page.locator('.kurve').boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + r.width / 2, r.y + r.height * .25, { steps: 4 }); await page.mouse.up();
  await until('Kurve nicht gespeichert', () => read('posts', id), p => p.edit.E.kurve?.w.length === 3 && p.edit.E.kurve.w[1][1] > .7); const lit = await mean(); assert.ok(lit[1] > plain0[1] + 8, 'heller'); await page.click('[data-a="kurvereset"]');
  // Farbdatei, die Rot und Blau tauscht
  const cube = 'LUT_3D_SIZE 2\n' + [0, 1].flatMap(b => [0, 1].flatMap(g => [0, 1].map(r => `${b} ${g} ${r}`))).join('\n'); await page.click('[data-fold="lut"] summary'); await page.setInputFiles('#lutfile', { name: 'kaputt.cube', mimeType: '', buffer: Buffer.from('nix') }); await page.waitForSelector('#toast:has-text("keine lesbare Farbdatei")');
  await page.setInputFiles('#lutfile', { name: 'Tausch.cube', mimeType: '', buffer: Buffer.from(cube) }); const lut = (await until('Farbdatei nicht gespeichert', () => read('posts', id), p => p.edit.E.lut?.name === 'Tausch.cube')).edit.E.lut; const sw = await mean(); assert.ok(Math.abs(sw[0] - plain0[2]) < 3 && Math.abs(sw[2] - plain0[0]) < 3, `getauscht: ${plain0} → ${sw}`);
  // Grafik blendet über Keyframes ein, das Teil wandert, ihre Punkte stehen im Bedienfeld
  await page.evaluate(() => seekTo(2)); await page.evaluate(() => addOv('zahl', here())); await page.waitForSelector('#ikb'); await page.evaluate(() => { const o = X.ov[0], a = Cut.place(X.ov, pl())[0].at; return seekTo(a + .5) }); await page.click('.trans [data-a="kfset"]'); await until('Kein Keyframe an der Grafik', () => read('posts', id), p => p.edit.ov[0]?.kf?.length === 1 && !p.edit.kf);
  await page.evaluate(() => { const i = document.querySelector('[data-ik="o"]'); i.value = 0; i.dispatchEvent(new Event('input', { bubbles: true })) }); const gone = await mean(), bare = await mean({ gfx: [] }); assert.deepEqual(gone, bare, 'unsichtbar'); await page.evaluate(() => { const a = Cut.place(X.ov, pl())[0].at; return seekTo(a + 1.5) });
  await page.evaluate(() => { const i = document.querySelector('[data-ik="o"]'); i.value = 1; i.dispatchEvent(new Event('input', { bubbles: true })) }); await until('Zweiter Keyframe fehlt', () => read('posts', id), p => p.edit.ov[0]?.kf?.length === 2); assert.notDeepEqual(await mean(), await mean({ gfx: [] })); await until('Punkte fehlen', () => page.locator('[data-a="ikgo"]').count(), n => n === 2);
  // Ton: Keyframe auf stumm
  const quiet = await page.evaluate(() => { const L = pl(), n = { audio: new AudioBuffer({ length: 48000 * 9, numberOfChannels: 1, sampleRate: 48000 }), dur: 9 }; n.audio.getChannelData(0).fill(.3); const M = Cut.mix([n], L, { ...env(), gfx: [], snd: [], level: false, keys: Edit.keys([{ s: 0, t: .5, z: 1, x: .5, y: .5, v: 1 }, { s: 0, t: 1.5, z: 1, x: .5, y: .5, v: 0 }], L) }, Cut.total(L))[0]; return [M[4800 * 3], M[43200], M[96000]] }); assert.ok(Math.abs(quiet[0] - .3) < .01 && Math.abs(quiet[1] - .194) < .01 && quiet[2] === 0, String(quiet));
  // Ein weißer Clip mit halber Deckkraft liegt halb durchsichtig über der Aufnahme
  const mixd = await page.evaluate(() => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 90; c.height = 160; g.fillStyle = '#fff'; g.fillRect(0, 0, 90, 160); const m = { img: { src: c, w: 90, h: 160, rot: 0 } }, px = o => { const v = document.createElement('canvas'); v.width = 90; v.height = 160; const q = v.getContext('2d'), b = { how: 'voll', kind: 'bild', d: 9, kf: [{ t: 0, z: 1, fx: .5, fy: .5, o }] }; Cut.frame(q, 90, 160, { ...env(), gfx: [], lut: null, bro: o == null ? [] : [{ b, at: 0, dur: 9, m }] }, X.t, pl(), X.srcs[0].video, m.img); return q.getImageData(5, 5, 1, 1).data[0] }; return [px(null), px(.5), px(1), px(0)] });
  assert.ok(Math.abs(mixd[1] - (mixd[0] + 255) / 2) < 3 && mixd[2] === 255 && mixd[3] === mixd[0], String(mixd));
  // „Claude schneiden lassen“ setzt Kamerafahrten, zu starker Zoom wird begrenzt
  await page.evaluate(async () => { const d = X.srcs[0].dur, words = X.words, alt = sample, n = X.hist.length; X.words = [0, 1, 2, 3].map(i => ({ w: 'wort', s: 0, a: d * i / 4, b: d * (i + .8) / 4 })); sample = { ...sample, json: async () => ({ remove: [], strong: [], graphics: [], hook: '', keys: [{ at: 0, z: 1 }, { at: 2, z: 9 }], warum: 'Test' }) }; try { await claudeCut(document.querySelector('#rb')) } finally { sample = alt } window.fahrt = X.kf.map(k => k.z); while (X.hist.length > n) EA.undo(); X.words = words; keepEdit() }); assert.deepEqual(await page.evaluate(() => [fahrt, X.kf]), [[1, 1.4], []]);
  // Das zweite Stück in der Zeitleiste vor das erste ziehen
  const box = await page.locator('#wc').boundingBox(), y = box.y + box.height / 2 + 10, x = t => page.evaluate(t => toTape(0, t) / srcTotal() * TL.W - TL.x, t); await page.mouse.move(box.x + await x(3), y); await page.mouse.down(); await page.mouse.move(box.x + 4, y, { steps: 6 }); await page.mouse.up();
  await until('Stück nicht verschoben', () => read('posts', id), p => p.edit.ord?.[0].t === 1 && p.edit.ord[1].t === 0); assert.deepEqual(await page.evaluate(() => pl().map(p => p.a)), [1, 0]);
  await page.evaluate(() => seekTo(.2)); await page.focus('#wc'); await page.keyboard.press('Alt+ArrowRight'); await until('Alt und Pfeil verschiebt nicht', () => read('posts', id), p => !p.edit.ord);
  // Den Zeiger am Griff oben mit der Maus ziehen: er folgt der Maus, verschiebt aber kein Stück
  await page.evaluate(() => seekTo(.2)); const hb = await page.locator('#wc').boundingBox(), hx = t => page.evaluate(t => toTape(0, t) / srcTotal() * TL.W - TL.x, t), h0 = await hx(.2); await page.mouse.move(hb.x + h0, hb.y + 6); await page.mouse.down(); await page.mouse.move(hb.x + await hx(3), hb.y + 6, { steps: 8 }); await page.mouse.up();
  await until('Zeiger folgt der Maus nicht', () => page.evaluate(() => X.t), t => Math.abs(t - 3) < .05); await page.waitForTimeout(400); assert.ok(!(await read('posts', id)).edit.ord, 'Das Ziehen am Zeiger hat ein Stück verschoben');
  // Tasten im Schnitt: Alt+Ziffer wechselt das Werkzeug und nicht den Bereich, Pfeil hoch und runter springen von Schnitt zu Schnitt, Pos1, Ende und Zoom
  const tabKeys = await page.evaluate(() => X.tab); await page.evaluate(() => seekTo(.2)); await page.focus('#wc'); await page.keyboard.press('Alt+Digit3'); assert.deepEqual(await page.evaluate(() => [X.tab, S.view, S.stage]), ['look', 'post', 'schnitt'], 'Alt+3 soll Look öffnen und im Schnitt bleiben');
  await page.keyboard.press('Alt+Digit1'); assert.equal(await page.evaluate(() => X.tab), 'text'); await page.focus('#wc');
  await until('Zeiger steht nicht am Anfang', () => page.evaluate(() => X.t), t => Math.abs(t - .2) < .05); const next = await page.evaluate(() => pl().map(q => q.at).find(t => t > X.t + .02)); await page.keyboard.press('ArrowDown'); await until(`Pfeil runter springt nicht zum nächsten Schnitt (Ziel ${next})`, () => page.evaluate(() => X.t), t => Math.abs(t - next) < .02);
  await page.keyboard.press('ArrowUp'); await until('Pfeil hoch springt nicht zum vorigen Schnitt', () => page.evaluate(() => X.t), t => t < next - .02);
  await page.keyboard.press('End'); await until('Ende springt nicht ans Ende', () => page.evaluate(() => X.t > Cut.total(pl()) - .1), v => v); await page.keyboard.press('Home'); await until('Pos1 springt nicht an den Anfang', () => page.evaluate(() => X.t), t => t === 0);
  await page.keyboard.press('='); await page.keyboard.press('='); assert.ok(await page.evaluate(() => X.zoom > 2), 'Zoom mit + geht nicht'); await page.keyboard.press('0'); assert.ok(await page.evaluate(() => Math.abs(X.zoom - 1) < 1e-9), 'Null zeigt nicht alles');
  await page.click(`[data-a="et"][data-id="${tabKeys}"]`);
  // Nur mit SHOT=Pfad: Bilder der Oberfläche zum Ansehen, ändert nichts
  if (process.env.SHOT) {
    const t0 = await page.evaluate(() => X.tab), vp = page.viewportSize(), snap = async n => { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT}-${n}.png` }) };
    for (const t of ['look', 'text', 'bild']) { await page.click(`[data-a="et"][data-id="${t}"]`); await snap(t); if (t === 'bild') { await page.evaluate(() => document.querySelector('canvas[data-gt]')?.scrollIntoView({ block: 'center' })); await snap('farben') } }
    await page.evaluate(() => seekTo(.2)); const sb = await page.locator('#wc').boundingBox(), sx = t => page.evaluate(t => toTape(0, t) / srcTotal() * TL.W - TL.x, t); await page.mouse.move(sb.x + await sx(.2), sb.y + 6); await page.mouse.down(); await page.mouse.move(sb.x + await sx(3), sb.y + 6, { steps: 8 }); await snap('ziehen'); await page.mouse.up();
    await page.setViewportSize({ width: 390, height: 844 }); for (const t of ['text', 'bild']) { await page.click(`[data-a="et"][data-id="${t}"]`); await snap('handy-' + t) } await page.setViewportSize(vp);
    const th0 = await page.evaluate(() => document.documentElement.dataset.theme || ''); await page.evaluate(() => { document.documentElement.dataset.theme = 'light' }); for (const t of ['look', 'bild']) { await page.click(`[data-a="et"][data-id="${t}"]`); await snap('hell-' + t) } await page.evaluate(t => { t ? document.documentElement.dataset.theme = t : delete document.documentElement.dataset.theme }, th0);
    await page.click(`[data-a="et"][data-id="${t0}"]`)
  }
  // Schnittpaket: Keyframes, Farben und gültiges XML
  await page.evaluate(() => { change(() => X.kf = [{ s: 0, t: 0, z: 1, x: .5, y: .5 }, { s: 0, t: .8, z: 2, x: 0, y: .5, v: .5, o: .5 }]); edDraw() }); const pack = await page.evaluate(() => { const E = env(), t = Cut.fcpxml(X.srcs, X.segs, 'A & B', E, FMX[X.E.format]), d = new DOMParser().parseFromString(t, 'text/xml'), c = Edit.cube(Cut.colorFile(E, 0, 'x')), q = [1, 0, 0], at = r => [...c.d.slice(r * 3, r * 3 + 3)]; return { err: d.querySelector('parsererror')?.textContent, scale: [...d.querySelectorAll('asset-clip:first-child param[name=scale] keyframe')].map(k => +k.getAttribute('value').split(' ')[0]), tags: [...d.querySelector('asset-clip').children].map(e => e.tagName), w: d.querySelector('#r1').getAttribute('width'), red: at(32), none: Cut.colorFile({ ...E, lut: null }, 0, 'x') } });
  assert.equal(pack.err, undefined); assert.equal(pack.w, '1080'); assert.deepEqual(pack.tags, ['adjust-transform', 'adjust-blend', 'adjust-volume']); assert.ok(Math.abs(pack.scale[1] / pack.scale[0] - 2) < .01, String(pack.scale)); assert.ok(pack.red[2] > .97 && pack.red[0] < .03, 'Rot wird Blau: ' + pack.red); assert.equal(pack.none, null);
  // Der fertige Film trägt dieselben Farben
  const film = await page.evaluate(async () => { change(() => { X.kf = []; X.ov = [] }); const r = await Cut.render(X.srcs, [{ s: 0, a: 0, b: .6, on: true }], { ...env(), ord: null }, { W: 270, H: 480 }), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(r.blob); await new Promise(r => v.onloadeddata = r); await Cut.seek(v, .3); await Cut.seek(X.srcs[0].video, .3); const px = (m, o) => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const g = c.getContext('2d'); o ? Cut.frame(g, 90, 160, o, .3, [{ s: 0, a: 0, b: 1, at: 0, len: 1 }], m) : g.drawImage(m, 0, 0, 90, 160); const d = g.getImageData(0, 0, 90, 160).data, s = [0, 0, 0]; d.forEach((q, i) => { if (i % 4 < 3) s[i % 4] += q / 14400 }); return s }; return [px(v), px(X.srcs[0].video, env())] }); assert.ok(film[0].every((v, i) => Math.abs(v - film[1][i]) < 8), 'Vorschau und Film gleich: ' + film.join(' | '));
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && X.E.lut && Farbe.on(X.E)); assert.ok(fs.existsSync(path.join(data, 'aufnahmen', id, lut.f)), 'Farbdatei wurde weggeräumt');
  await page.evaluate(o => { change(() => Object.assign(X, o, { kf: [] })); EA.et('text'); edDraw() }, keep); await until('Nicht aufgeräumt', () => read('posts', id), p => !p.edit.E.lut && !p.edit.kf);
});

test('Freie Clips: Schlüssel eintragen, suchen, einen nehmen, Herkunft steht dabei, auch nach dem Neuladen', async () => {
  const id = await page.evaluate(() => X.id), dir = path.join(data, 'aufnahmen', id); clips.film = fs.readFileSync(path.join(dir, Object.values(JSON.parse(fs.readFileSync(path.join(dir, 'liste.json'), 'utf8')).takes)[0].file));
  await page.evaluate(() => { pause(); return seekTo(1) }); await page.click('[data-a="et"][data-id="clips"]'); await page.click('[data-a="fcopen"]'); await page.fill('form[data-von="pexels"] [name="key"]', 'falsch'); await page.click('form[data-von="pexels"] .pri'); await page.waitForSelector('#toast:has-text("nicht angenommen")');
  await page.fill('form[data-von="pexels"] [name="key"]', clips.pexels); await page.click('form[data-von="pexels"] .pri'); await page.fill('#fcq', 'Hände schreiben'); await page.keyboard.press('Enter'); await until('Keine Vorschaubilder', () => page.evaluate(() => [...document.querySelectorAll('.fcg img')].filter(i => i.naturalWidth).length), n => n === 18);
  assert.equal(await page.textContent('.fcg figcaption >> nth=0'), 'Ana <b>'); assert.ok(!(await page.content()).includes(clips.pexels)); await page.click('[data-a="fcmore"]'); await until('Zweite Seite fehlt', () => page.locator('.fcg figure').count(), n => n === 20);
  await page.click('[data-a="fctake"][data-id="3"]'); const [b] = (await until('Clip nicht übernommen', () => read('posts', id), p => p.edit.br?.length === 1)).edit.br; assert.deepEqual([b.kind, b.q.site, b.q.by, b.name], ['video', 'Pexels', 'Ana <b>', 'Hände schreiben']); assert.ok(fs.statSync(path.join(dir, b.f)).size === clips.film.length);
  await page.waitForSelector('.ep a[href="https://www.pexels.com/video/3/"], #ep a[href="https://www.pexels.com/video/3/"]'); await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); await page.waitForFunction(() => X.srcs.length && Covers.placed(pl()).length === 1, null, { timeout: 15000 });
  await page.evaluate(() => { for (const b of [...X.br]) EA.brdel(b.id); EA.et('text') }); await until('Clip nicht entfernt', () => read('posts', id), p => !p.edit.br);
});

test('Aus lang wird kurz: Stellen vorschlagen, anlegen, Aufnahme kommt vom Original, auch nach dem Neuladen', async () => {
  // Acht Sekunden Testaufnahme sind kein langes Video. Deshalb hier mit kleineren Grenzen und eigenem Text
  await page.evaluate(() => { X.heard = true; const d = X.srcs[0].dur, t = 'Warum hält das nicht? Weil es trocken ist. Der Trick ist ganz einfach. Nimm weniger davon.'.split(' '); X.words = t.map((w, i) => ({ w, s: 0, a: d * i / t.length, b: d * (i + .9) / t.length })); X.segs = [{ s: 0, a: 0, b: d, on: true }]; X.cuts = []; keepEdit(); MORE.click.clips(); X.clips.list = withTitles([{ i: 0, j: 7 }, { i: 8, j: 12 }]); clipSheet() });
  await page.click('[data-a="clipedge"][data-id="1,b,1"]'); assert.match(await page.textContent('.clipc:nth-of-type(2) blockquote'), /einfach\. Nimm weniger davon\.$/); await page.uncheck('#clip-on-0'); await page.fill('#clip-t-1', 'Der kurze Trick'); await page.click('[data-a="clipgo"]');
  const p = await until('Kurzes Video nicht angelegt', () => post('Der kurze Trick'), Boolean), len = e => e.segs.filter(s => s.on).reduce((a, s) => a + s.b - s.a, 0); assert.equal(p.edit.from, blitz); assert.ok(len(p.edit) < p.edit.durs[0] * .7);
  await page.click('[data-a="clipopen"]'); await page.waitForFunction(id => X.id === id && document.querySelector('#ev'), p.id, { timeout: 30000 }); await page.click('[data-a="et"][data-id="text"]'); assert.equal(await page.locator('#tx [data-w="0"].off').count(), 1);
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#ev', { timeout: 30000 }); assert.deepEqual(await page.evaluate(() => [X.id, X.srcs.length]), [p.id, 1]);
  await until('Schnitt verändert', () => read('posts', p.id), q => q.edit.from === blitz && Math.abs(len(q.edit) - len(p.edit)) < .01);
  await page.goto(`http://localhost:${port}/#p-${blitz}`); await stage('schnitt'); await page.waitForFunction(id => X.id === id && document.querySelector('#ev'), blitz, { timeout: 30000 });
  // Wird das Original neu gedreht, behält das kurze Video die alte Aufnahme
  const alt = await page.evaluate(async ([from, id]) => { await loadTakes(S.posts[from]); const n = Object.values(R.takes)[0].blob.size; passTakes(from); R.takes[7] = { blob: new Blob(['neu']) }; await new Promise(r => setTimeout(r, 300)); const t = await idb.get(id); delete R.takes[7]; return [Object.keys(t).length, Object.values(t)[0].blob.size === n] }, [blitz, p.id]);
  assert.deepEqual(alt, [1, true]); await until('Kurzes Video hängt noch am Original', () => read('posts', p.id), q => !q.edit.from);
});

test('Suche springt zu jeder Funktion im Schnitt und klappt den Bereich auf', async () => {
  await page.keyboard.press('Control+k'); await page.fill('#cmdq', 'endkarte'); await page.keyboard.press('Enter'); await page.waitForSelector('.found [data-e="end"]'); assert.equal(await page.evaluate(() => X.tab), 'grafik');
  // Auch aus einem anderen Schritt: Der Schnitt geht von selbst auf
  await stage('posten'); await page.keyboard.press('Control+k'); await page.fill('#cmdq', 'endkarte'); await page.keyboard.press('Enter'); await page.waitForSelector('.found [data-e="end"]', { timeout: 30000 });
  // Kein Ziel darf ins Leere zeigen, sonst findet man etwas, das es nicht gibt
  assert.deepEqual(await page.evaluate(() => edFind().filter(f => { $$('.found').forEach(e => e.classList.remove('found')); f.f(); const ok = $('.found') || DG.open; if (DG.open) DG.close(); return !ok }).map(f => f.t)), []);
  await page.evaluate(() => { for (const k of ['pausen', 'wort', 'rand', 'clips']) X['f_' + k] = false; EA.et('text') });
});

test('Schreibweise merken: ein Wort berichtigen, überall übernehmen, wieder entfernen', async () => {
  await page.evaluate(() => { change(() => { X.words[1].w = 'Leimkraft,'; X.words[4].w = 'leimkraft.' }); edDraw() });
  await page.dblclick('#tx [data-w="1"]'); await page.fill('.wed', 'LeimKraft,'); await page.keyboard.press('Enter'); await page.click('#toast button:has-text("Immer so schreiben")');
  assert.deepEqual(await page.evaluate(() => [X.words[1].w, X.words[4].w]), ['LeimKraft,', 'LeimKraft.']);
  const pid = await page.evaluate(() => S.posts[X.id].project); await until('Schreibweise nicht gespeichert', () => read('projects', pid), p => p.spell?.length === 1 && p.spell[0][1] === 'LeimKraft');
  await page.click('[data-a="et"][data-id="unter"]'); await page.click('summary:has-text("Schreibweisen (1)")'); await page.click('[data-a="spelldel"]'); await until('Schreibweise noch da', () => read('projects', pid), p => !p.spell.length); await page.click('[data-a="et"][data-id="text"]');
});

test('Video speichern: Datei mit Bild und Ton in der richtigen Länge', async () => {
  const want = await page.evaluate(() => totalAll() / spd());
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#rb')]);
  assert.match(file.suggestedFilename(), /\.mp4$/); const raw = fs.readFileSync(await file.path()); if (process.env.SHOT) fs.writeFileSync(process.env.SHOT + '-video.mp4', raw);
  // Das fertige Video mit frischen Augen ansehen: Länge, Größe, ist das Bild nicht schwarz, ist etwas zu hören?
  const got = await page.evaluate(async ([b64, want]) => {
    const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([u], { type: 'video/mp4' }));
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(Error('Video nicht abspielbar')) }); await Cut.seek(v, 1);
    const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 90, 160); const px = x.getImageData(0, 0, 90, 160).data; let light = 0; for (let i = 0; i < px.length; i += 4) light += px[i] + px[i + 1] + px[i + 2];
    const a = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(u.buffer.slice(0))).getChannelData(0); let loud = 0; for (const y of a) loud = Math.max(loud, Math.abs(y));
    // Beim Öffnen wird nur die Tonspur gelesen. Es muss genau dasselbe herauskommen wie aus der ganzen Datei
    const f = new File([u], 'x.mp4'), only = await Demux.sound(f), b = (await Cut.sound(f)).getChannelData(0), same = !!only && only.size < f.size && b.length === a.length && b.every((y, i) => y === a[i]);
    // Nach dem Springen steht sofort das richtige Bild da, nicht noch das alte
    const look = () => { x.drawImage(v, 0, 0, 90, 160); return x.getImageData(0, 0, 90, 160).data }; let old = 0; for (const t of [.3, want * .7, .6, want * .4]) { await Cut.seek(v, t); const p = look(); await new Promise(r => setTimeout(r, 250)); const q = look(); let d = 0; for (let i = 0; i < p.length; i++) d += Math.abs(p[i] - q[i]); if (d / p.length > 1) old++ }
    return { dur: v.duration, w: v.videoWidth, h: v.videoHeight, light: light / (px.length / 4 * 3), loud, same, fps: await Demux.fps(f), old };
  }, [raw.toString('base64'), want]);
  assert.ok(got.same, 'Tonspur allein klingt anders'); assert.equal(Math.round(got.fps), 30); assert.equal(got.old, 0, 'Altes Bild nach dem Springen');
  assert.ok(Math.abs(got.dur - want) < .2, `${got.dur} s statt ${want} s`); assert.deepEqual([got.w, got.h], [1080, 1920]); assert.ok(got.light > 10, 'Bild ist schwarz'); assert.ok(got.loud > .05, 'kein Ton');
});

test('Speichern in Echtzeit: Spulen und Pause in der Vorschau halten das Video nicht an', async () => {
  const off = await page.evaluate(async () => {
    const make = async slow => { const r = await Cut.render(X.srcs, X.segs, env(), { W: 270, H: 480, slow }), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(r.blob); await new Promise(k => v.onloadeddata = k); return v };
    const look = async (v, t) => { await Cut.seek(v, t); await new Promise(k => setTimeout(k, 150)); const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 90, 160); return x.getImageData(0, 0, 90, 160).data };
    const diff = (a, b) => a.reduce((n, y, i) => n + Math.abs(y - b[i]), 0) / a.length, want = await make(false), id = setInterval(() => { pause(); seekTo(.1) }, 200); let got; try { got = await make(true) } finally { clearInterval(id) }
    const T = want.duration, out = []; for (const q of [.3, .5, .7, .9]) { const one = async () => diff(await look(want, T * q), await look(got, T * q)); let d = await one(); if (d > 3) { await look(want, 0); await look(got, 0); d = Math.min(d, await one()) } out.push(d) } return { out, moves: diff(await look(want, T * .1), await look(want, T * .7)) };
  });
  // Im Ersatzweg (Aufnahme beim Abspielen) gibt ein kurzes Stocken einer Stelle mehrmals dasselbe Bild. Ein Ausreißer von vier Punkten ist deshalb erlaubt, steht der Export, weichen alle ab
  assert.ok(off.out.filter(d => d < off.moves / 2).length >= 3, JSON.stringify(off));
});

test('Grafiken: jede Vorlage zeichnet in jedem Format, mit Beispiel, leer und mit zu viel Text', async () => {
  const bad = await page.evaluate(async () => {
    const P = { main: '#1d2b53', accent: '#ffd166', font: 'Schibsted Grotesk', own: true, logo: null, pic: () => null }, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), out = [];
    for (const [k, G] of Object.entries(GFX)) for (const [W, H] of Object.values(Motion.FORMATS)) for (const kind of ['beispiel', 'leer', 'viel']) {
      const v = Object.fromEntries(G.fields.map(([f, , ty, d]) => [f, ty.startsWith('select') ? d : kind === 'leer' ? '' : kind === 'viel' ? Array(12).fill('Donaudampfschifffahrt 123.456').join('\n') : d])); c.width = W / 8; c.height = H / 8;
      try { for (const t of [0, .4, G.dur * .66, G.dur - .01]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); Motion.draw(x, c.width, c.height, t, { ...v, tpl: k, dur: G.dur, bg: 'none' }, P); if (kind === 'beispiel' && t > 1 && t < G.dur - .1 && !x.getImageData(0, 0, c.width, c.height).data.some(a => a)) out.push(`${k}: Bild ist leer`) } } catch (e) { out.push(`${k} (${kind}): ${e.message}`) }
    }
    // Lange Texte dürfen nirgends seitlich aus dem Bild laufen. Nur das Laufband soll das
    const W0 = 'Geschäftsführerin für Öffentlichkeitsarbeit in Süddeutschland', real = x.fillText.bind(x); let who = '';
    x.fillText = (s, a, b) => { const m = x.measureText(s), T = x.getTransform(), l = T.transformPoint({ x: a - m.actualBoundingBoxLeft, y: b }).x, r = T.transformPoint({ x: a + m.actualBoundingBoxRight, y: b }).x; if (String(s).trim() && (l < -c.width * .01 || r > c.width * 1.01)) out.push(`${who}: „${s}“ ragt hinaus`); real(s, a, b) };
    for (const [k, G] of Object.entries(GFX)) if (k !== 'laufband') for (const [fm, [W, H]] of Object.entries(Motion.FORMATS)) { c.width = W / 4; c.height = H / 4; who = k + ' ' + fm; const v = Object.fromEntries(G.fields.map(([f, , ty, d]) => [f, ty.startsWith('select') ? d : ty === 'image' ? '' : f === 'num' ? '1.234.567' : ty === 'textarea' && f !== 'text' ? [W0 + ' 1250', 'Aufmerksamkeitsspanne 900', 'Ton 80'].join('\n') : W0])); Motion.draw(x, c.width, c.height, G.dur - .01, { ...v, tpl: k, dur: G.dur, bg: 'main', stay: true }, P) }
    return [...new Set(out)];
  });
  assert.deepEqual(bad, []);
});

test('Übergänge: wirken nur am Wechsel zwischen zwei Clips, davor und danach bleibt das Bild unberührt', async () => {
  const bad = await page.evaluate(() => {
    const mk = col => { const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 90, 160); x.fillStyle = '#222'; x.fillRect(30, 40, 20, 60); return { src: c, w: 90, h: 160, rot: 0 } };
    const V = [mk('#558866'), mk('#aa6644')], L = [{ s: 0, a: 0, b: 1, len: 1, at: 0 }, { s: 0, a: 2, b: 3, len: 1, at: 1 }, { s: 1, a: 0, b: 1, len: 1, at: 2 }], c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), out = []; c.width = 90; c.height = 160;
    const shot = (turn, t) => { Cut.frame(x, 90, 160, { P: mp(), turn, fit: 'fill' }, t, L, V[t < 2 ? 0 : 1]); return x.getImageData(0, 0, 90, 160).data.join() };
    for (const k of Object.keys(TURNS)) { for (const t of [.5, .99, 1.01, 1.5, 2.5]) if (shot(k, t) !== shot('hart', t)) out.push(`${k} ändert das Bild bei ${t}`); if (k !== 'hart') for (const t of [1.95, 2.05]) if (shot(k, t) === shot('hart', t)) out.push(`${k} fehlt bei ${t}`); if (Cut.turns({ turn: k }, L).length !== (['hart', 'blende', 'unscharf', 'licht'].includes(k) ? 0 : 1)) out.push(`${k}: falsche Geräusche`) }
    return out;
  });
  assert.deepEqual(bad, []);
});

test('Video aus Grafiken: aus dem Skript bauen, ändern, Claude baut um, speichern', async () => {
  const f = async () => (await read('posts', film)).film; let film;
  await claude('create_posts', { posts: [{ title: 'Ohne Kamera', beats: [{ name: 'Hook', text: 'Das geht ohne Kamera' }, { name: 'Erstens', text: 'Kein Licht nötig.' }, { name: 'Ende', text: 'Probierst du es aus?' }] }] });
  await page.evaluate(() => document.querySelector('dialog[open]')?.close());
  film = (await until('Post fehlt', () => post('Ohne Kamera'), Boolean)).id; await page.goto(`http://localhost:${port}/#p-${film}`); await stage('schnitt'); await page.click('[data-a="fopen"]');
  await until('Film nicht gebaut', f, x => x?.scenes.length === 4); assert.equal(await page.locator('#fstrip [data-id]').count(), 4);
  await page.fill('#fv-text', 'Ganz ohne Kamera'); await until('Text nicht gespeichert', f, x => x.scenes[0].v.text === 'Ganz ohne Kamera');
  await page.click('#fstrip [data-id] >> nth=1'); await page.click('[data-a="fmove"][data-id="1"]'); await until('Szene nicht verschoben', f, x => x.scenes[2].tpl === 'punkt'); await page.click('[data-a="fundo"]'); await until('Rückgängig wirkt nicht', f, x => x.scenes[1].tpl === 'punkt');
  await page.click('.fplus'); await page.click('[data-a="fnew"][data-id="symbol"]'); await until('Szene fehlt', f, x => x.scenes.length === 5 && x.scenes[2].tpl === 'symbol');
  // Vorlage mit zwei Bildern: jedes landet in seinem Feld
  await page.selectOption('[data-fs="tpl"]', 'schieber'); const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); return c.toDataURL('image/png').split(',')[1] });
  for (const k of ['src', 'src2']) { await page.setInputFiles(`#fv-${k}`, { name: k + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await until('Bild fehlt: ' + k, f, x => x.scenes[2].v[k]) } await page.click('[data-a="fundo"]'); await page.click('[data-a="fundo"]'); await page.click('[data-a="fundo"]'); await until('Rückgängig bei Bildern', f, x => x.scenes[2].tpl === 'symbol');
  // Stimme aus drei Tönen mit Pausen: Danach beginnt jede Szene mit ihrem Satz
  await page.evaluate(() => { const r = 48000, b = new AudioBuffer({ length: r * 9, sampleRate: r }), d = b.getChannelData(0); for (const [a, e] of [[.3, 1.5], [3, 4.2], [6, 7.8]]) for (let i = a * r; i < e * r; i++) d[i] = Math.sin(i * .06) * .3; for (let i = 0; i < d.length; i++) d[i] += (Math.random() - .5) * .001; F.voice = { buf: b } });
  await page.click('[data-a="ftab"][data-id="ton"]'); await page.click('[data-a="ffit"]'); await until('Szenen folgen der Stimme nicht', f, x => { const at = x.scenes.reduce((a, s) => [...a, a.at(-1) + s.d], [0]); return x.scenes.length === 5 && Math.abs(at[1] - 2.8) < .4 && at[3] > 5 && at[3] < 6.5 });
  await page.evaluate(() => { F.voice = null }); await page.click('[data-a="ftab"][data-id="szene"]');
  await claude('graphics_video', { id: film, trans: 'wischen', scenes: [{ tpl: 'plakat', v: { text: 'Hallo' }, d: 1.5 }, { tpl: 'liste', v: { text: 'Zwei', items: 'Eins\nZwei' }, d: 1.5, bg: 'accent' }] });
  await until('Änderung von Claude nicht zu sehen', () => page.locator('#fstrip [data-id]').count(), n => n === 2); await page.waitForSelector('#toast:has-text("Claude hat das Video geändert")');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#frb')]); assert.match(file.suggestedFilename(), /\.mp4$/); const raw = fs.readFileSync(await file.path());
  const got = await page.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.src = URL.createObjectURL(new Blob([u], { type: 'video/mp4' })); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(Error('Video nicht abspielbar')) }); return [v.duration, v.videoWidth, (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(u.buffer)).getChannelData(0).some(x => Math.abs(x) > .02)] }, raw.toString('base64'));
  assert.ok(Math.abs(got[0] - 3.2) < .15, `${got[0]} s statt 3,2 s`); assert.deepEqual(got.slice(1), [1080, true]); await until('Stand nicht gesetzt', () => read('posts', film), p => p.saved === 1);
});

test('Rückgängig trifft nur den richtigen Post und lässt spätere Änderungen stehen', async () => {
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#heute`); await page.waitForSelector('#view .wrap');
  // Zwei Posts mit je einer Aufnahme
  const [a, b] = await page.evaluate(async () => { const L = []; for (const n of [1, 2]) { const p = newPost({ title: 'Zurück ' + n, status: 'dreh', beats: [{ k: 'Hook', s: 3, x: 'Eins' }, { k: 'Ende', s: 3, x: 'Zwei' }] }); save('posts', p); await idb.set(p.id, { 0: { blob: new Blob(['x'.repeat(n)]), len: 1 } }); L.push(p.id) } return L });
  for (const id of [a, b]) await until('Post fehlt', () => read('posts', id), Boolean);
  const open = async (id, s) => { await page.evaluate(([id, s]) => openPost(id, s), [id, s]); await page.waitForFunction(([id, s]) => S.id === id && S.stage === s, [id, s]) };
  const takes = id => page.evaluate(async id => Object.entries(await idb.get(id) || {}).map(([k, t]) => k + ':' + t.blob.size).join(), id), undo = () => page.keyboard.press('Control+z'), says = t => page.waitForSelector(`#toast:has-text("${t}")`);
  // Aufnahmen verwerfen, Post wechseln, Strg+Z
  await open(a, 'aufnahme'); await page.waitForFunction(id => R.pid === id && R.takes[0], a); await page.evaluate(() => A.deltakes()); await until('Aufnahme nicht verworfen', () => takes(a), x => !x);
  await open(b, 'posten'); await page.evaluate(() => loadTakes(cur())); await undo(); await until('Aufnahme nicht zurück', () => takes(a), x => x === '0:1'); assert.equal(await takes(b), '0:2'); assert.equal(await page.evaluate(() => R.takes[0].blob.size), 2);
  // Inzwischen neu aufgenommen: das Neue bleibt
  await open(a, 'aufnahme'); await page.waitForFunction(id => R.pid === id && R.takes[0], a); await page.evaluate(() => A.deltakes()); await until('Aufnahme nicht verworfen', () => takes(a), x => !x);
  await page.evaluate(async id => { R.takes = { 0: { blob: new Blob(['neu']), len: 1 } }; await idb.set(id, R.takes) }, a); await undo(); await says('neu aufgenommen'); assert.equal(await takes(a), '0:3');
  // Film in einem Post bauen, zum anderen wechseln, Strg+Z
  await page.evaluate(async ids => { for (const id of ids) { const p = S.posts[id]; p.film = { on: true, format: '9:16', scenes: [{ id: 'f' + id, tpl: 'plakat', d: 2, v: { text: id } }] }; save('posts', p) } }, [a, b]); await until('Film fehlt', () => read('posts', b), p => !!p.film);
  await open(a, 'schnitt'); await page.waitForSelector('#fstrip'); await page.evaluate(() => FA.fauto()); await open(b, 'posten'); await undo(); await says('an derselben Stelle'); assert.equal((await read('posts', b)).film.scenes[0].id, 'f' + b);
  await open(b, 'schnitt'); await page.waitForSelector('#fstrip'); await page.evaluate(() => UNDO?.fn()); assert.equal((await read('posts', b)).film.scenes[0].id, 'f' + b);
  // Teil entfernen, danach weiterschreiben: das Geschriebene bleibt
  await open(b, 'skript'); await page.evaluate(() => TA.beatdel(1)); await until('Teil noch da', () => read('posts', b), p => p.beats.length === 1); await page.evaluate(() => { cur().beats[0].x = 'Später'; up() }); await undo(); await says('weitergearbeitet'); assert.equal(await page.evaluate(() => cur().beats[0].x), 'Später');
  // Ein ganzer Eintrag dreht nur zurück, was die Änderung selbst betraf
  await page.evaluate(id => { const p = S.posts[id], old = plain(p); p.caption = 'Von Claude'; save('posts', p); toast('Texte geschrieben', 'Rückgängig', backTo('posts', old, redraw)); p.title = 'Neuer Titel'; save('posts', p) }, b);
  await undo(); const p = await until('Text nicht zurückgenommen', () => read('posts', b), p => p.title === 'Neuer Titel' && !p.caption); assert.equal(p.title, 'Neuer Titel');
  // Serie entfernen, Claude ändert die Zielgruppe, Strg+Z
  const pid = await page.evaluate(() => { P().series = [{ id: 'weg', n: 'Weg', d: 1 }, ...(P().series || [])]; save('projects', P()); return S.pid }); await until('Serie fehlt', () => read('projects', pid), p => p.series?.[0]?.id === 'weg');
  await page.evaluate(() => { A.serdel(0); DG.close() }); await until('Serie noch da', () => read('projects', pid), p => p.series?.[0]?.id !== 'weg');
  await claude('save_project', { project: pid, audience: 'Neue Leute' }); await page.waitForFunction(() => P().audience === 'Neue Leute'); await undo(); const q = await until('Serie nicht zurück', () => read('projects', pid), p => p.series?.some(s => s.id === 'weg')); assert.equal(q.audience, 'Neue Leute');
  await page.evaluate(ids => { P().series = P().series.filter(s => s.id !== 'weg'); save('projects', P()); ids.forEach(id => del('posts', id)) }, [a, b]);
});

test('Karussell als Video speichern', async () => {
  await claude('create_posts', { posts: [{ title: 'Zum Wischen', format: 'karussell', beats: [{ name: 'Titelfolie', text: 'Drei Dinge' }, { name: 'Punkt 1', text: 'Erstens Licht' }, { name: 'Ende', text: 'Merk es dir' }] }] });
  const id = (await until('Post fehlt', () => post('Zum Wischen'), Boolean)).id; await page.goto(`http://localhost:${port}/#p-${id}`); await stage('folien');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#kv')]); assert.match(file.suggestedFilename(), /\.mp4$/); const raw = fs.readFileSync(await file.path());
  const got = await page.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.src = URL.createObjectURL(new Blob([u], { type: 'video/mp4' })); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(Error('Video nicht abspielbar')) }); return [v.duration, v.videoWidth, v.videoHeight] }, raw.toString('base64'));
  assert.ok(Math.abs(got[0] - 6.6) < .15, `${got[0]} s statt 6,6 s`); assert.deepEqual(got.slice(1), [1080, 1350]); await page.waitForSelector('#kv:has-text("Als Video speichern")');
});

test('Aus dem Video ein Karussell: Folien aus dem Gesprochenen, eigener Post, Rückgängig', async () => {
  const vorher = await page.evaluate(() => X.id), id = await page.evaluate(() => { const words = 'Erster Satz. rausgeschnitten Zweiter Satz.'.split(' ').map((w, i) => ({ w, s: 0, a: i, b: i + .8 })), p = newPost({ title: 'Quelle fürs Karussell', channels: ['instagram', 'youtube'], status: 'live', date: iso(new Date) }); p.edit = { files: [], durs: [9], segs: [{ s: 0, a: 0, b: 1.9, on: true }, { s: 0, a: 1.9, b: 2.9, on: false }, { s: 0, a: 2.9, b: 9, on: true }], cuts: [], words, ov: [], E: {}, heard: true, rev: 'x' }; save('posts', p); return p.id });
  await until('Post fehlt', () => post('Quelle fürs Karussell'), Boolean); await page.goto(`http://localhost:${port}/#p-${id}`); await stage('ergebnis'); await page.click('[data-a="folien"]');
  const q = await until('Karussell fehlt', () => post('Vom Video zum Wischen'), Boolean); assert.deepEqual(q.beats.map(b => b.x), ['Das macht jeder falsch', 'Aus dem Gesprochenen', 'Speicher es dir']); assert.equal(q.format, 'karussell'); assert.deepEqual(q.channels, ['instagram'], 'YouTube kann keine Karussells'); assert.equal(q.caption, 'Kurz erklärt.'); await page.waitForSelector('#kv');
  await page.click('#toast button:has-text("Rückgängig")'); await until('Karussell noch da', () => post('Vom Video zum Wischen'), x => !x); assert.equal((await read('posts', id)).status, 'live');
  await page.evaluate(id => del('posts', id), id); if (vorher) { await page.goto(`http://localhost:${port}/#p-${vorher}`); await stage('schnitt').catch(() => {}) }
});

test('Muster: klarer Unterschied lässt sich als Erkenntnis merken', async () => {
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#zahlen`); await page.waitForSelector('#numf');
  const made = await page.evaluate(() => { const ids = []; for (let i = 0; i < 14; i++) { const p = newPost({ title: 'Muster ' + i, hook: i % 2 ? 'Warum hält das nicht?' : 'So mache ich das in meiner Werkstatt immer', status: 'live', date: iso(add(new Date(), -5 - i)), metrics: { instagram: { views: (i % 2 ? 4000 : 900) + i * 10 } } }); save('posts', p); ids.push(p.id) } render(); return ids });
  await page.click('[data-a="patlearn"][data-id="frage"]'); await until('Erkenntnis nicht gemerkt', async () => Object.values(await read('projects')).flatMap(p => p.learn || []), L => L.some(l => /Frage als erster Satz bringt bei mir mehr/.test(l.t)));
  await page.click('#toast button:has-text("Rückgängig")'); await until('Erkenntnis nicht zurückgenommen', async () => Object.values(await read('projects')).flatMap(p => p.learn || []), L => !L.length);
  await page.evaluate(ids => Promise.all(ids.map(id => del('posts', id))), made); await until('Testposts nicht entfernt', posts, L => !L.some(p => p.title.startsWith('Muster')));
});

test('Mediakit: ausfüllen und als PDF speichern', async () => {
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#zahlen`); await page.fill('#n-followers', '1234'); await page.click('#numf .pri'); await page.click('[data-a="kit"]'); await page.fill('#kit-mail', 'post@example.org');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#kitf .pri')]); assert.match(file.suggestedFilename(), /Mediakit\.pdf$/); const raw = fs.readFileSync(await file.path()); assert.equal(raw.subarray(0, 5).toString(), '%PDF-'); assert.ok(raw.length > 20000);
  await until('Angaben nicht gespeichert', async () => Object.values(await read('projects')), L => L.some(p => p.kit?.mail === 'post@example.org')); await page.click('[data-a="closedlg"]');
});

test('Weiteres Projekt: abbrechen lässt alles, wie es war, Claude füllt aus und schlägt den ersten Post vor', async () => {
  const add = async () => { await page.click('#switch summary'); await page.click('[data-a="newproj"]') };
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#heute`); await add(); await page.fill('#wz-name', 'Doch nicht'); await page.click('[data-a="wzx"]'); await page.waitForSelector('.today-v'); assert.equal(Object.keys(await read('projects')).length, 1);
  await add(); assert.equal(await page.inputValue('#wz-name'), ''); await page.fill('#wz-desc', 'Ich zeige meine Werkstatt auf YouTube'); await page.click('[data-a="wzai"]');
  await page.waitForSelector('.wzt'); assert.equal(await page.inputValue('[data-wp="0.n"]'), 'Werkstatt'); for (let i = 0; i < 3; i++) await next();
  await page.click('[data-a="wzsug"]'); await page.click('[data-a="wzidea"]:has-text("Erste Idee 2")'); await next();
  const q = await until('Post nicht gespeichert', () => post('Erste Idee 2'), Boolean), p = await read('projects', q.project);
  assert.deepEqual([p.name, p.channels, p.days, p.goal, p.font], ['Von Claude', ['youtube'], [3], 1, 'Anton']); assert.equal(q.hook, 'Schau dir das an'); assert.equal(q.pillar, 'Fragen'); assert.equal(q.beats[0].x, q.hook);
});

test('Aus Kommentaren werden Ideen: einfügen, anlegen, Kommentar steht im Post', async () => {
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#ideen`); await page.click('[data-a="asks"]');
  await page.fill('#akt', '@anna\nvor 2 Tagen\nWie lange muss das trocknen?\nAntworten\n@ben\nToll gemacht!'); await page.click('[data-a="askmake"]:has-text("1 Idee anlegen")');
  const p = await until('Idee nicht angelegt', () => post('Wie lange muss das trocknen?'), Boolean); assert.deepEqual([p.format, p.ask.by, p.beats[0].x, p.status], ['antwort', '@anna', p.title, 'idee']);
  await page.click(`#ideas [data-id="${p.id}"]`); assert.match(await page.textContent('.askc'), /@anna.*trocknen/s);
});

test('Menü zu einem Post: Termin und Arbeitsstand ändern, alles lässt sich zurücknehmen', async () => {
  const idea = 'Post aus dem Menü'; await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#ideen`); await page.waitForSelector('.ideas,.idea,#view .wrap');
  await page.keyboard.press('n'); await page.fill('#qd', idea); await page.keyboard.press('Control+Enter'); const { id } = await until('Idee nicht gespeichert', () => post(idea), Boolean);
  const row = `.idea[data-post="${id}"]`, now = () => read('posts', id);
  await page.click(`${row} .dots`); await page.click('#pmenu [data-m="free"]'); const { date } = await until('Kein Termin gesetzt', now, p => !!p.date);
  await page.keyboard.press('Control+z'); await until('Strg+Z wirkt nicht', now, p => !p.date);
  await page.click(`${row} .dots`); await page.click('#pmenu [data-m="free"]'); await until('Kein Termin gesetzt', now, p => !!p.date); await page.click('#toast button'); await until('Rückgängig wirkt nicht', now, p => !p.date);
  await page.click(row, { button: 'right' }); await page.focus('#pmenu [data-k="skript"]'); await page.keyboard.press('Enter'); await until('Arbeitsstand nicht geändert', now, p => p.status === 'skript');
  await page.click('[data-a="nav"][data-id="plan"]'); await page.click('[data-a="pm"][data-id="monat"]');
  await page.dragAndDrop(`.tray [data-post="${id}"]`, '.dc.today'); await until('Ziehen auf einen Tag plant nicht ein', now, p => p.date && p.date !== date);
  await page.click(`.dc [data-post="${id}"]`, { button: 'right' }); await page.keyboard.press('Escape'); assert.ok(await page.isHidden('#pmenu'));
  await page.click(`.dc [data-post="${id}"]`, { button: 'right' }); await page.click('#pmenu [data-m="del"]'); await until('Post nicht gelöscht', posts, all => !all.some(p => p.id === id));
});

test('Skript: Teile umsortieren und entfernen, die Aufnahme wandert mit', async () => {
  const id = await page.evaluate(() => { const p = newPost({ title: 'Teile ordnen', format: 'drei', beats: mkBeats(fmtOf('drei')) }); p.beats.forEach((b, i) => b.x = 'Text ' + i); save('posts', p); return p.id });
  const text = async () => (await read('posts', id)).beats?.map(b => b.x.at(-1)).join(''); await until('Post nicht gespeichert', text, t => t === '01234');
  await page.evaluate(id => idb.set(id, { 1: { blob: new Blob(['a']), len: 1 } }), id); const takes = () => page.evaluate(async id => Object.keys(await idb.get(id)).join(), id);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('skript'); await page.hover('.beat:has(#b-1)'); await page.click('[data-a="beatdown"][data-id="1"]');
  await until('Reihenfolge nicht geändert', text, t => t === '02134'); await until('Aufnahme nicht mitgewandert', takes, k => k === '2');
  await page.hover('.beat:has(#b-2)'); await page.click('[data-a="beatdel"][data-id="2"]'); await until('Teil nicht entfernt', text, t => t === '0234'); await until('Aufnahme bleibt übrig', takes, k => k === '');
  await page.click('#toast button'); await until('Rückgängig wirkt nicht', text, t => t === '02134'); await until('Aufnahme kommt nicht zurück', takes, k => k === '2');
  assert.equal(await page.textContent('#sav'), 'Gespeichert');
});

test('Skript: Teil einfügen und Aufbau wechseln nehmen Texte und Aufnahmen mit, auch zurück', async () => {
  const id = await page.evaluate(() => { const p = newPost({ title: 'Aufbau wechseln', format: 'drei', beats: ['Anfang', '', 'Mitte', '', 'Schluss'].map((x, i) => ({ k: 'T' + i, s: 5, h: '', x })) }); save('posts', p); return p.id });
  const text = async () => (await read('posts', id)).beats?.map(b => b.x).join('|'), takes = () => page.evaluate(async id => Object.entries(await idb.get(id) || {}).map(([i, t]) => i + ':' + t.len).join(), id);
  await until('Post nicht gespeichert', text, t => t === 'Anfang||Mitte||Schluss'); await page.evaluate(id => idb.set(id, { 2: { blob: new Blob(['a']), len: 2 }, 4: { blob: new Blob(['bb']), len: 4 } }), id);
  await page.goto(`http://localhost:${port}/#p-${id}`); await stage('skript'); await page.click('[data-a="addbeat"]');
  await until('Teil fehlt', text, t => t === 'Anfang||Mitte|||Schluss'); await until('Aufnahme nicht mitgerückt', takes, k => k === '2:2,5:4');
  await page.selectOption('#p-format', 'mythos'); await until('Texte nicht in der neuen Gliederung', text, t => t?.startsWith('Anfang|Mitte|Schluss')); await until('Aufnahmen nicht bei ihren Texten', takes, k => k === '1:2,2:4');
  await page.click('#toast button:has-text("Rückgängig")'); await until('Aufbau nicht zurück', () => read('posts', id), p => p.format === 'drei' && p.beats.length === 6); await until('Aufnahmen nicht zurück', takes, k => k === '2:2,5:4');
  await page.evaluate(id => { go('heute'); del('posts', id) }, id);
});

test('Leerer Post bleibt eine Idee. „Abgedreht“ und eigene Schritte gehen auch bei geändertem Ablauf', async () => {
  const pid = await page.evaluate(() => S.pid), status = id => async () => (await read('posts', id)).status;
  const [a, b] = await page.evaluate(() => ['', 'Ein Satz'].map(hook => { const p = newPost({ title: 'Stand ' + hook, hook }); save('posts', p); return p.id })); await until('Post fehlt', status(b), Boolean);
  for (const id of [a, b]) { await page.goto(`http://localhost:${port}/#p-${id}`); await stage('skript'); await page.click('[data-done="skript"]'); await page.waitForSelector('#takes') }
  await until('Skript nicht fertig', status(b), s => s === 'skript'); assert.equal(await page.evaluate(id => S.posts[id].status, a), 'idee');
  await page.evaluate(id => { P().flow = [['idee', 'Idee'], ['skript', 'Skript'], ['xprobe', 'Freigabe'], ['live', 'Live']]; save('projects', P()); A.shot(id) }, b); await until('Nicht abgedreht', status(b), s => s === 'xprobe');
  await page.evaluate(() => A.flowdel(2)); await until('Post hängt am entfernten Schritt', status(b), s => s === 'skript'); await page.click('#toast button:has-text("Rückgängig")'); await until('Post nicht zurück', status(b), s => s === 'xprobe'); await until('Schritt nicht zurück', () => read('projects', pid), p => p.flow?.length === 4);
  await page.evaluate(([a, b]) => { delete P().flow; save('projects', P()); go('heute'); del('posts', a); del('posts', b) }, [a, b]); await until('Ablauf nicht zurück', () => read('projects', pid), p => !p.flow);
});

test('Anderes Video: Schnitt und Aufnahmen kommen mit Rückgängig zurück', async () => {
  const id = await page.evaluate(async () => { const p = newPost({ title: 'Versehen', edit: { segs: [], words: [], files: [], rev: 1 } }); save('posts', p); await idb.set(p.id, { 0: { blob: new Blob(['a']), len: 1 } }); go('heute'); S.id = p.id; return p.id }); await until('Post fehlt', () => read('posts', id), p => p.edit);
  const takes = () => page.evaluate(async id => Object.keys(await idb.get(id) || {}).length, id); await page.evaluate(() => EA.newvid()); await until('Schnitt noch da', () => read('posts', id), p => !p.edit); assert.equal(await takes(), 0);
  await page.click('#toast button:has-text("Rückgängig")'); await until('Schnitt nicht zurück', () => read('posts', id), p => p.edit); await until('Aufnahme nicht zurück', takes, n => n === 1); await page.evaluate(id => del('posts', id), id);
});

test('Einstellungen: ein Bereich zur Zeit, alles gilt sofort, dunkel bleibt nach dem Neuladen', async () => {
  const pid = await page.evaluate(() => S.pid), proj = () => read('projects', pid);
  await page.goto(`http://localhost:${port}/#mehr-allgemein`); await page.check('[data-mode="dark"]'); await page.reload(); await page.waitForSelector('.modes');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark'); await page.check('[data-mode=""]'); assert.equal(await page.getAttribute('html', 'data-theme'), null);
  await page.uncheck('#mod-motion'); await page.waitForSelector('#rail [data-id="motion"]', { state: 'detached' }); await page.check('#mod-motion'); await page.waitForSelector('#rail [data-id="motion"]');
  await page.click('#setn button:has-text("Kanäle")'); await page.waitForSelector('#setn button[aria-current]:has-text("Kanäle")'); assert.equal(await page.locator('.modes').count(), 0);
  await page.check('#uc-linkedin'); await until('Kanal nicht eingeschaltet', proj, p => p.channels.includes('linkedin')); await page.uncheck('#uc-linkedin'); await until('Kanal nicht ausgeschaltet', proj, p => !p.channels.includes('linkedin'));
  // Namen ändern und gleich auf den nächsten Knopf: Beides muss ankommen
  await page.click('#setn button:has-text("Ablauf")'); await page.fill('#fl-1', 'Text fertig'); await page.click('[data-a="flowadd"]'); await until('Schritte nicht gespeichert', proj, p => p.flow?.[1][1] === 'Text fertig' && p.flow.length === 7);
  await page.click('[data-a="flowreset"]'); await until('Standard nicht zurück', proj, p => !p.flow);
  await page.goBack(); await page.waitForSelector('#setn button[aria-current]:has-text("Kanäle")');
  // Schmal: erst die Liste, dann der Bereich, und wieder zurück
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(`http://localhost:${port}/#mehr`); await page.click('#setn button:has-text("Sicherung")'); await page.waitForSelector('[data-a="backup"]:visible'); assert.ok(await page.isHidden('#setn')); await page.click('.setback'); await page.waitForSelector('#setn:visible'); await page.setViewportSize({ width: 1440, height: 900 });
});

test('Zweite Kopie: Ordner angeben, sichern, auf einem leeren Computer zurückholen', async () => {
  const ziel = path.join(work, 'platte'), key = `http://localhost:${port}/#mehr-sicherung`; fs.mkdirSync(ziel);
  const id = await page.evaluate(async () => { const p = newPost({ title: 'Extern gesichert' }); save('posts', p); await idb.set(p.id, { 0: { blob: new Blob(['film'], { type: 'video/mp4' }), len: 2 } }); return p.id }); await until('Post fehlt', () => post('Extern gesichert'), Boolean);
  await page.goto(key); await page.click('#kopie [data-a="kpset"]'); await page.fill('#kp-ort', path.join(work, 'gibtesnicht')); await page.click('#dlg form button'); await page.waitForSelector('#toast .bad:has-text("gibt es nicht")'); await page.fill('#kp-ort', ziel); await page.click('#dlg form button');
  await page.waitForSelector('#kopie:has-text("Zuletzt heute")'); const box = path.join(ziel, 'ContentOS-Sicherung', fs.readdirSync(path.join(ziel, 'ContentOS-Sicherung'))[0]); assert.ok(fs.readdirSync(path.join(box, 'aufnahmen', id)).some(f => f.endsWith('.mp4')));
  const p2 = await free(), leer = await launch(path.join(work, 'neu'), p2, { CONTENTOS_KONTO: path.join(work, 'konto-neu') }), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  try {
    const q = await ctx.newPage(); q.setDefaultTimeout(15000); q.on('pageerror', e => errors.push(e.message)); await q.goto(`http://localhost:${p2}/`); await q.click('.setin footer [data-a="kpback"]'); await q.waitForSelector('#kp-such'); await q.fill('#kp-such', ziel); await q.click('#dlg form button'); await q.click('#dlg [data-a="kptake"]');
    await q.waitForSelector('.today-v'); await q.waitForFunction(id => S.posts[id], id); assert.equal(await q.evaluate(async id => (await idb.get(id))[0].blob.text(), id), 'film');
  } finally { await ctx.close(); leer.kill() }
  await page.click('#kopie [data-a="kpoff"]'); await page.waitForSelector('#kopie [data-a="kpset"]:has-text("Einrichten")'); assert.ok(fs.existsSync(path.join(box, 'kopie.json'))); await page.evaluate(id => del('posts', id), id);
});

test('Rot: Fehler und überfällige Posts sind als Warnung zu erkennen', async () => {
  await page.goto(`http://localhost:${port}/#mehr-sicherung`); await page.setInputFiles('#restore', { name: 'falsch.json', mimeType: 'application/json', buffer: Buffer.from('{}') }); await page.waitForSelector('#toast .bad:has-text("keine ContentOS-Sicherung")');
  assert.deepEqual(await page.evaluate(() => { const t = iso(add(new Date(), -1)); return [late({ date: t, status: 'skript' }), late({ date: t, status: 'live' }), late({ date: iso(new Date()), status: 'skript' }), late({ date: null, status: 'idee' })] }), [true, false, false, false]);
  // Im Monat ist „Überfällig“ ganz zu lesen, auch mit vielen Kanälen
  const id = await page.evaluate(() => { const p = newPost({ title: 'Zu spät', status: 'skript', date: iso(add(new Date, -1)), channels: ['instagram', 'tiktok', 'youtube'] }); save('posts', p); S.planMode = 'monat'; S.month = new Date().getDate() === 1 ? -1 : 0; go('plan', true); return p.id });
  await page.waitForSelector(`[data-post="${id}"] .late`); assert.ok(await page.evaluate(id => { const e = $(`.dc [data-post="${id}"] .late`), r = e.parentElement; return e.scrollWidth <= e.clientWidth && r.scrollWidth <= r.clientWidth }, id)); await page.evaluate(id => { S.month = 0; del('posts', id) }, id);
  // Wer schon beim Posten ist, braucht den Knopf dorthin nicht. Kleine Unterschiede bekommen keine Zahl
  assert.deepEqual(await page.evaluate(() => { const p = { id: 'x' }, was = [S.view, S.id, S.stage]; [S.view, S.id, S.stage] = ['post', 'x', 'posten']; const a = toPost(p).length; S.stage = 'schnitt'; const b = toPost(p)[0]; [S.view, S.id, S.stage] = was; return [a, b, asUsual(.3), asUsual(1.1), asUsual(2.5)] }), [0, 'Weiter zum Posten', 'Weniger Aufrufe als sonst', 'Etwa so viele Aufrufe wie sonst', '2,5-mal so viele Aufrufe wie dein mittlerer Post']);
});

test('Aus Versehen geschlossen: Getipptes lässt sich zurückholen', async () => {
  await page.goto(`http://localhost:${port}/#ideen`); await page.click('#quickbtn'); await page.fill('#qd', 'Fast verloren'); await page.keyboard.press('Escape');
  await page.click('#toast button:has-text("Wieder öffnen")'); assert.equal(await page.inputValue('#qd'), 'Fast verloren'); await page.click('#dlg form button.pri');
  const { id } = await until('Idee nicht gespeichert', () => post('Fast verloren'), Boolean); assert.ok(id);
  await page.click('#quickbtn'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#toast button:has-text("Wieder öffnen")').count(), 0);
});

test('Claude-Leiste: das Gespräch bleibt nach dem Neuladen, „Neu anfangen“ leert es', async () => {
  await page.goto(`http://localhost:${port}/#heute`); await page.waitForSelector('.today-v'); await page.evaluate(() => { BOT.L = [{ me: 1, t: 'Frage' }, { t: 'Antwort' }]; keepBot() });
  await page.reload(); await page.waitForSelector('.today-v'); await page.evaluate(() => botToggle(true)); assert.match(await page.textContent('#botl'), /Frage.*Antwort/s);
  await page.click('[data-a="botnew"]'); assert.doesNotMatch(await page.textContent('#botl'), /Antwort/); await page.reload(); await page.waitForSelector('.today-v'); assert.equal(await page.evaluate(() => BOT.L.length), 0);
});

test('Schmale Leiste und Pfeiltasten', async () => {
  const wide = () => page.evaluate(() => document.querySelector('#side').offsetWidth); await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`http://localhost:${port}/#plan`); await page.click('[data-a="pm"][data-id="monat"]'); const full = await wide(), month = () => page.textContent('#view .head h2');
  const now = await month(); await page.keyboard.press('ArrowRight'); assert.notEqual(await month(), now); await page.keyboard.press('ArrowLeft'); assert.equal(await month(), now);
  await page.keyboard.press('Control+b'); assert.ok(await wide() < 80); await page.reload(); await page.waitForSelector('#slimbtn'); assert.ok(await wide() < 80);
  await page.click('#slimbtn'); assert.equal(await wide(), full);
});

test('Claude ist da, aber nicht angemeldet: Anleitung statt Fehlermeldung, nach dem Anmelden geht es weiter', async () => {
  const reset = async login => { const end = new Promise(r => server.once('exit', r)); server.kill(); await end; process.env.FAKE_LOGIN = login; await start() };
  await reset('0'); await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr-claude`); await page.click('.sets [data-a="lsetup"]');
  assert.match(await page.textContent('#dlg .lead'), /fehlt nur noch die Anmeldung/); await page.click('[data-a="lcheck"]'); await page.waitForSelector('#dlg .note');
  await reset('1'); await page.click('[data-a="lcheck"]'); await page.waitForSelector('#dlg h1:has-text("Claude ist bereit")');
});

test('Konto: auf zwei Geräten anmelden, Inhalte erscheinen, dasselbe Feld geändert führt zu einer Frage', async t => {
  const S = await fakeSupabase(), port2 = await free(), other = await launch(path.join(work, 'geraet2'), port2), ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'de-DE' });
  t.after(async () => { await ctx.close(); const end = new Promise(r => other.once('exit', r)); other.kill(); await end; S.close() }); S.user('ich@test.de', 'geheim');
  const { gespeichert } = await claude('save_project', { name: 'Unterwegs' }), [{ id }] = (await claude('create_posts', { project: gespeichert, posts: [{ title: 'Auf zwei Geräten' }] })).angelegt;
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr-konto`); await page.click('#kontop [data-a="klogin"]');
  await page.fill('#ko-url', S.url); await page.fill('#ko-key', 'sb_secret_nein'); await page.fill('#ko-mail', 'ich@test.de'); await page.fill('#ko-pw', 'geheim'); await page.click('#dlg button.pri.big'); await page.waitForSelector('#ko-msg:has-text("geheime Schlüssel")');
  await page.fill('#ko-key', S.key); await page.click('#dlg button.pri.big'); await page.waitForSelector('#dlg h1:has-text("Abgleich starten")'); assert.equal(S.data.size, 0, 'Vor dem Start darf nichts hochgeladen sein'); await page.click('[data-a="kstart"]');
  await page.waitForSelector('#kontobtn.ok'); const mine = await posts(); assert.equal([...S.data.values()].filter(r => r.col === 'posts').length, mine.length);
  await page.click('#kontop [data-a="kcode"]'); const code = await page.textContent('#dlg .cmdbox code'); await page.click('#dlg [data-a="closedlg"]');
  // Passwort ändern: falsches altes wird erklärt, danach gilt das neue
  await page.click('#kontop [data-a="ksicher"]'); await page.fill('#dlg [name="old"]', 'falsch'); await page.fill('#dlg [name="next"]', 'geheim und länger'); await page.click('#dlg button.pri.big'); await page.waitForSelector('#ko-pm:has-text("bisherige Passwort")'); if (process.env.CONTENTOS_BILDER) await page.screenshot({ path: process.env.CONTENTOS_BILDER + '/konto-sicherheit.png' });
  await page.fill('#dlg [name="old"]', 'geheim'); await page.click('#dlg button.pri.big'); await page.waitForSelector('#dlg', { state: 'hidden' });
  // Zweites Gerät: frisch installiert, Code einfügen, Passwort eingeben
  const two = await ctx.newPage(); two.setDefaultTimeout(15000); two.on('pageerror', e => errors.push(e.message)); await two.goto(`http://localhost:${port2}/`); await two.click('.setin [data-a="konto"]');
  await two.fill('#ko-url', code); assert.equal(await two.inputValue('#ko-mail'), 'ich@test.de'); await two.fill('#ko-pw', 'geheim und länger'); await two.click('#dlg button.pri.big'); await two.click('[data-a="kstart"]'); await two.waitForSelector('.today-v');
  const read2 = async id => (await fetch(`http://localhost:${port2}/api/db/posts/${id}`, { headers: { 'X-ContentOS': '1' } })).json(); assert.equal((await read2(id)).title, 'Auf zwei Geräten');
  // Beide ändern den Titel, bevor sie sich abgleichen. meet: nicht auf den nächsten Takt warten
  const meet = async () => { for (const p of [port, port2, port]) await fetch(`http://localhost:${p}/api/konto/jetzt`, { method: 'POST', headers: { 'X-ContentOS': '1' }, body: '{}' }) };
  await until('Zweites Gerät nicht fertig', () => two.getAttribute('#kontobtn', 'class'), c => c === 'ok'); await until('Alles hochgeladen', () => page.getAttribute('#kontobtn', 'class'), c => c === 'ok');
  await two.goto(`http://localhost:${port2}/#p-${id}`); await two.click('[data-a="stage"][data-id="posten"]:visible >> nth=0'); await two.fill('#p-title', 'Vom zweiten Gerät'); await until('Titel nicht gespeichert', () => read2(id), p => p.title === 'Vom zweiten Gerät');
  await claude('update_post', { id, title: 'Vom ersten Gerät', caption: 'Nebenbei' }); await meet(); await until('Frage erscheint nicht', async () => [await page.getAttribute('#kontobtn', 'class'), await two.getAttribute('#kontobtn', 'class')], l => l.includes('warn'), 40000);
  const asks = (await page.getAttribute('#kontobtn', 'class')) === 'warn' ? page : two; await asks.click('#kontobtn'); await asks.waitForSelector('.kstreit'); assert.match(await asks.textContent('.kstreit'), /Vom ersten Gerät/); await asks.click('.kstreit .kduo > div:has-text("Vom zweiten Gerät") button'); await until('Frage noch offen', () => asks.locator('#kontobtn.warn').count(), c => !c); await meet();
  for (const f of [() => read('posts', id), () => read2(id)]) { const p = await until('Wahl nicht übernommen', f, p => p.title === 'Vom zweiten Gerät' && p.caption === 'Nebenbei', 40000); assert.ok(p) }
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr-konto`); await page.click('[data-a="kaus"]'); await page.click('[data-a="kaus"]'); await page.waitForSelector('#kontop [data-a="ksetup"]'); assert.equal((await posts()).length, mine.length);
});

test('TikTok: einrichten, anmelden, Videos zuordnen, Dashboard umschalten, Entwurf schicken', async () => {
  const { gespeichert } = await claude('save_project', { name: 'Tanzschule' }), [{ id }] = (await claude('create_posts', { project: gespeichert, posts: [{ title: 'Drei Schritte für den Anfang' }] })).angelegt, day = n => Math.floor(Date.now() / 1000) - n * 86400;
  tiktok.videos = [{ id: '7500000000000000001', create_time: day(2), title: '', video_description: 'Drei Schritte für den Anfang #tanzen', view_count: 1200, like_count: 90, comment_count: 4, share_count: 12 }, { id: '7500000000000000002', create_time: day(9), title: '', video_description: 'Schuhe kaufen', view_count: 300, like_count: 9, comment_count: 0, share_count: 1 }]; tiktok.followers = 480;
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr-kanaele`); await page.waitForSelector('#ttp [data-a]'); await page.evaluate(id => { S.pid = id; render() }, gespeichert); await page.click('#ttp [data-a="ttsetup"]');
  // Erst ein falsches Secret: Die Meldung nennt den Text von TikTok und führt zurück zu den Feldern
  await page.fill('#tt-key', tiktok.key); await page.fill('#tt-secret', '••••••••••••'); await page.click('[data-s="ttkeys"] button.pri'); await page.waitForSelector('#tt-msg:has-text("nur Platzhalter")'); await page.fill('#tt-secret', 'falschfalschfalsch'); await page.click('[data-s="ttkeys"] button.pri');
  const [no] = await Promise.all([page.context().waitForEvent('page'), page.click('#tt-go')]); await no.waitForSelector('h1:has-text("nicht geklappt")'); await no.close(); await page.waitForSelector('#tt-msg:has-text("TikTok meldet: „invalid_client")'); await page.click('#tt-keys');
  await page.fill('#tt-key', tiktok.key); await page.fill('#tt-secret', tiktok.secret); await page.click('[data-s="ttkeys"] button.pri');
  // Den Link in einem ganz anderen Browser öffnen: ContentOS geht trotzdem hier weiter
  await page.evaluate(() => { navigator.clipboard.writeText = async t => { window.kopiert = t } }); await page.click('[data-a="ttcopy"]'); const link = await page.waitForFunction(() => window.kopiert).then(h => h.jsonValue()), other = await browser.newContext(), popup = await other.newPage(); await popup.goto(link); await popup.waitForSelector('h1:has-text("TikTok ist verbunden")'); await other.close();
  // Zahlen kommen gleich nach dem Anmelden: ein Video gehört zu einem Post, das andere wird angelegt
  await page.waitForSelector('.imrow >> nth=1'); assert.equal(await page.inputValue('[data-impick="0"]'), id); await page.click('[data-a="imapply"]');
  await until('TikTok-Zahlen fehlen', () => read('posts', id), p => p.metrics?.tiktok?.views === 1200 && p.ext.tiktok === '7500000000000000001'); await until('Follower fehlen', () => read('stats'), s => Object.values(s).some(x => x.project === gespeichert && x.followers === 480));
  await page.evaluate(() => go('zahlen')); await page.click('[data-a="dashch"][data-id="tiktok"] >> nth=0'); await page.waitForSelector('.kpis:has-text("480")'); await page.evaluate(() => { P().channels = ['instagram']; render() }); await page.waitForSelector('#fc circle', { state: 'attached' }); await page.click('[data-a="dashdays"][data-id="90"]'); assert.equal(await page.locator('.cols > div').count(), 14);
  // Beim zweiten Holen ist alles zugeordnet, die Zahlen ändern sich ohne Nachfrage
  tiktok.videos[0].view_count = 1500; await page.click('.head [data-a="ttget"]'); await until('Neue Zahlen fehlen', () => read('posts', id), p => p.metrics.tiktok.views === 1500); assert.equal(await page.locator('#dlg[open]').count(), 0);
  await page.evaluate(id => { setOut(id, new Blob([new Uint8Array(5000)], { type: 'video/mp4' }), 'video.mp4'); openPost(id, 'posten') }, id); await page.click('[data-a="ttdraft"]'); await page.waitForSelector('#toast:has-text("Entwurf ist da")'); assert.equal(tiktok.uploads.at(-1).size, 5000);
  await page.evaluate(() => { dashSet({ ch: '', days: 30 }) });
});

test('YouTube: einrichten, Zahlen mit Sehdauer, hochladen und planen, trennen', async () => {
  const { gespeichert } = await claude('save_project', { name: 'Backstube' }), morgen = new Date(Date.now() + 864e5), ymd = new Date(morgen - morgen.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const [{ id }] = (await claude('create_posts', { project: gespeichert, posts: [{ title: 'Brot ohne Kneten', caption: 'So einfach geht Brot.' }] })).angelegt, ago = n => new Date(Date.now() - n * 864e5).toISOString();
  youtube.followers = 730; youtube.videos = [['a', 'Brot ohne Kneten', 4000, 31, 82, 2], ['b', 'Sauerteig ansetzen', 1500, 22, 61, 5], ['c', 'Brötchen über Nacht', 900, 95, 104, 9]].map(([id, title, views, watch, kept, n]) => ({ id, title, views, watch, kept, minutes: Math.round(views * watch / 60), likes: 40, comments: 3, shares: 5, publishedAt: ago(n) }));
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr-kanaele`); await page.waitForSelector('#ytp [data-a]'); await page.evaluate(id => { S.pid = id; render() }, gespeichert); await page.click('#ytp [data-a="ytsetup"]');
  await page.fill('#yt-key', 'falsch'); await page.fill('#yt-secret', youtube.secret); await page.click('[form="yt-form"]'); await page.waitForSelector('#yt-msg:has-text("Client-ID ist unvollständig")'); await page.fill('#yt-key', youtube.key); await page.click('[form="yt-form"]');
  const [win] = await Promise.all([page.context().waitForEvent('page'), page.click('#yt-go')]); await win.waitForSelector('h1:has-text("YouTube ist verbunden")'); await win.close();
  await page.waitForSelector('.imrow >> nth=2'); await page.click('[data-a="imapply"]'); await until('YouTube-Zahlen fehlen', () => read('posts', id), p => p.metrics?.youtube?.watch === 31 && p.metrics.youtube.kept === 82 && p.ext.youtube === 'a');
  await page.evaluate(() => go('zahlen')); await page.click('[data-a="dashch"][data-id="youtube"] >> nth=0'); await page.waitForSelector('.kpis:has-text("730")'); await page.waitForSelector('.kpis.watch:has-text("vom Video angesehen")'); await page.waitForSelector('h2:has-text("Am längsten angesehen")');
  // Hochladen: Vorgabe ist privat, die Angabe zu Kindern ist Pflicht, der Fortschritt steht beim Post
  const neu = (await claude('create_posts', { project: gespeichert, posts: [{ title: 'Pizzateig', caption: 'Drei Zutaten #pizza', channels: ['youtube'], date: ymd, time: '18:00' }] })).angelegt[0].id; await page.waitForFunction(id => S.posts[id], neu);
  await page.evaluate(id => { setOut(id, new Blob([new Uint8Array(9e6)], { type: 'video/mp4' }), 'video.mp4'); openPost(id, 'posten') }, neu); await page.click('[data-a="ytup"]'); assert.equal(await page.inputValue('#yt-title'), 'Pizzateig'); assert.equal(await page.isChecked('[name="see"][value="private"]'), true); assert.equal(await page.textContent('#yt-send'), 'Privat hochladen');
  await page.click('#yt-send'); assert.equal(youtube.uploads.length, 0, 'ohne Angabe zu Kindern geht nichts los'); await page.check('#yt-kids-nein'); await page.check('[name="see"][value="plan"]'); assert.equal(await page.textContent('#yt-send'), 'Hochladen und Veröffentlichung planen'); await page.fill('#yt-title', 'Pizzateig in fünf Minuten'); await page.click('#yt-send');
  await page.waitForSelector('#yt-job:has-text("Geplant, wird am")'); const u = youtube.uploads.at(-1); assert.equal(u.size, 9e6); assert.deepEqual([u.meta.snippet.title, u.meta.snippet.tags, u.meta.status.privacyStatus, new Date(u.meta.status.publishAt).getTime()], ['Pizzateig in fünf Minuten', ['pizza'], 'private', new Date(`${ymd}T18:00`).getTime()]);
  await until('Der Post merkt sich das Video nicht', () => read('posts', neu), p => p.hoch?.youtube?.id === u.id && p.caps?.youtube?.title === 'Pizzateig in fünf Minuten' && !p.posted?.youtube);
  // Inzwischen veröffentlicht: Beim nächsten Holen gilt der Post als gepostet
  youtube.videos.push({ id: u.id, title: 'Pizzateig in fünf Minuten', views: 12, publishedAt: new Date().toISOString() }); await page.evaluate(() => { dashSet({ ch: 'youtube' }); go('zahlen') }); await page.click('.head [data-a="ytget"]'); await until('Der Post gilt nicht als gepostet', () => read('posts', neu), p => p.status === 'live' && p.posted.youtube && p.metrics.youtube.views === 12);
  // Trennen löscht die Zahlen auf Wunsch, mit Rückweg
  await page.evaluate(() => goSet('kanaele')); await page.click('#ytp [data-a="ytleave"]'); await page.click('[data-s="ytleave"] button.pri'); await until('Zahlen sind noch da', () => read('posts', id), p => !p.metrics?.youtube); await page.click('#toast button'); await until('Zahlen kamen nicht zurück', () => read('posts', id), p => p.metrics?.youtube?.views === 4000);
  await page.evaluate(() => { dashSet({ ch: '', days: 30 }) });
});

test('Logos: jede Plattform hat eins, volle Karten zählen den Rest, eigene Kanäle behalten ihr Kürzel', async () => {
  const r = await page.evaluate(() => {
    const old = CH; CH = { ...CH, eigen: { k: 'eigen', n: 'Mastodon', s: 'MA' } }; const el = h => { const d = document.createElement('div'); d.innerHTML = h; return [...d.children].map(a => [a.getAttribute('aria-label'), a.querySelector('svg') ? 'Logo' : a.textContent]) };
    try { return { ohne: Object.keys(CATALOG).filter(k => !LOGO[k] && !CHSIGN[k]), drei: el(chs({ channels: ['instagram', 'eigen', 'x'] })), vier: el(chs({ channels: ['instagram', 'tiktok', 'youtube', 'eigen'] })) } } finally { CH = old }
  });
  assert.deepEqual(r.ohne, []); assert.deepEqual(r.drei, [['Instagram', 'Logo'], ['Mastodon', 'MA'], ['X', 'Logo']]);
  assert.deepEqual(r.vier, [['Instagram', 'Logo'], ['TikTok', 'Logo'], ['YouTube, Mastodon', '+2']]);
});

test('Handy: per QR-Bild anmelden, Idee ohne Internet festhalten, Text kopieren und abhaken, am Computer kommt es an', async t => {
  // Die Handyseite liegt sonst im Netz. Hier liefert sie ein kleiner Server aus, der auch Supabase durchreicht, denn die Nachbildung kennt keine fremden Seiten
  const S = await fakeSupabase(), dir = path.join(work, 'handy'), port2 = await free(), web = await free(), TYPE = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
  execFileSync(process.execPath, ['handy/bauen.mjs', dir]); const site = http.createServer(async (q, s) => {
    const p = q.url.split('?')[0]; if (/^\/(auth|rest)\//.test(p)) { const b = []; for await (const d of q) b.push(d); const { host, connection, 'content-length': _, ...headers } = q.headers; try { const r = await fetch(S.url + q.url, { method: q.method, headers, body: b.length ? Buffer.concat(b) : undefined }); s.writeHead(r.status, { 'Content-Type': 'application/json' }); return s.end(r.status === 204 ? '' : await r.text()) } catch { return s.destroy() } }
    try { const f = p === '/' ? 'index.html' : path.basename(p); const d = fs.readFileSync(path.join(dir, f)); s.writeHead(200, { 'Content-Type': TYPE[f.split('.').pop()] || 'text/html; charset=utf-8' }); s.end(d) } catch { s.writeHead(404); s.end() }
  }); await new Promise(r => site.listen(web, '127.0.0.1', r));
  const home = `http://localhost:${web}/`, pc = await launch(path.join(work, 'pc'), port2, { CONTENTOS_HANDY: home }), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', permissions: ['clipboard-read', 'clipboard-write'] });
  t.after(async () => { await ctx.close(); const end = new Promise(r => pc.once('exit', r)); pc.kill(); await end; site.closeAllConnections(); site.close(); S.close() }); S.user('ich@test.de', 'geheim');
  const api = async (p, body, method = body ? 'POST' : 'GET') => fetch(`http://localhost:${port2}/api/${p}`, { method, headers: { 'X-ContentOS': '1' }, body: body && JSON.stringify(body) }).then(r => r.status === 204 ? null : r.json()), heute = new Date().toLocaleDateString('sv');
  await api('konto/anmelden', { url: S.url, key: S.key, email: 'ich@test.de', password: 'geheim' }); await api('konto/beginnen', {});
  await api('db/projects/pr', { name: 'Mobil', main: '#0f4c43', accent: '#ff9a62', channels: ['instagram', 'youtube'], order: 0 }, 'PUT'); await api('db/posts/po', { project: 'pr', title: 'Heute dran', status: 'bereit', date: heute, time: '18:00', channels: ['instagram', 'youtube'], caption: 'Für alle', tags: '#eins', caps: { youtube: { title: 'Titel YT', text: 'Nur YT' } }, beats: [{ k: 'Hook', s: 3, x: '<b>Los</b>' }], edit: { segs: [] } }, 'PUT'); await api('konto/jetzt', {});
  const desk = await ctx.newPage(); desk.on('pageerror', e => errors.push(e.message)); await desk.goto(`http://localhost:${port2}/#mehr-konto`); await desk.click('#kontop [data-a="kcode"]'); await desk.waitForSelector('#dlg svg.qr'); if (process.env.CONTENTOS_BILDER) await desk.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-qr.png' }); const code = await desk.textContent('#dlg .cmdbox code'); await desk.close();
  // Die Testadresse von Supabase ist hier die Seite selbst
  const [, key, mail] = JSON.parse(Buffer.from(code.slice(10), 'base64url')), hash = 'contentos-' + Buffer.from(JSON.stringify([home.slice(0, -1), key, mail])).toString('base64url');
  const h = await ctx.newPage(); h.setDefaultTimeout(10000); h.on('pageerror', e => errors.push(e.message)); h.on('console', m => { if (/Content Security/.test(m.text())) errors.push(m.text()) }); await h.goto(home + '#' + hash); assert.equal(new URL(h.url()).hash, '', 'Der Code darf nicht im Verlauf bleiben');
  assert.equal(await h.inputValue('#mail'), 'ich@test.de'); await h.fill('#pw', 'falsch'); await h.click('#login .pri'); await h.waitForSelector('#msg:has-text("stimmt nicht")'); await h.fill('#pw', 'geheim'); await h.click('#login .pri');
  await h.waitForSelector('.stage:has-text("Heute dran")'); assert.equal(await h.evaluate(() => getComputedStyle(document.querySelector('.stage')).backgroundColor), 'rgb(15, 76, 67)', 'Der nächste Post trägt die Projektfarbe'); assert.ok(await h.evaluate(() => document.fonts.load('16px "Mona Sans"').then(l => l.length)), 'Schrift fehlt'); assert.ok(!(await h.evaluate(() => JSON.stringify(localStorage))).includes('geheim'), 'Passwort darf nicht gespeichert werden'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-plan.png' });
  await h.click('.stage button'); assert.equal(await h.textContent('.text >> nth=0'), '<b>Los</b>'); await h.click('.karte:has-text("YouTube") [data-a="copy"]'); assert.equal((await h.evaluate(() => navigator.clipboard.readText())).replaceAll('\r', ''), 'Nur YT\n\n#eins'); await h.click('[data-a="copytitle"]'); assert.equal(await h.evaluate(() => navigator.clipboard.readText()), 'Titel YT'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-post.png', fullPage: true });
  await api('db/posts/po', { set: { caption: 'Am Computer geändert' }, from: { caption: 'Für alle' }, drop: [] }, 'PATCH'); await api('konto/jetzt', {});
  await h.check('[data-post="instagram"]'); await h.check('[data-post="youtube"]'); await h.click('[data-a="back"]'); await h.waitForSelector('.leer');
  // Ohne Internet: die Seite geht trotzdem auf, die Idee wartet und kommt später an
  await h.evaluate(() => navigator.serviceWorker.ready); await ctx.setOffline(true); S.down = 'weg'; await h.reload(); await h.click('nav [data-id="ideen"]'); await h.fill('#text', 'Unterwegs eingefallen\nMit zweiter Zeile'); await h.click('#idee .pri'); await h.waitForSelector('.row:has-text("Unterwegs eingefallen")'); await h.waitForSelector('#info:has-text("Eine Änderung wartet")'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-ideen.png' });
  S.down = null; await ctx.setOffline(false); await until('Idee nicht übertragen', () => h.locator('#info').isHidden(), x => x); await api('konto/jetzt', {});
  const L = await until('Am Computer fehlt etwas', async () => Object.values(await api('db/posts')), l => l.some(p => p.title === 'Unterwegs eingefallen') && l.some(p => p.status === 'live')), po = L.find(p => p.title === 'Heute dran'), idee = L.find(p => p.title === 'Unterwegs eingefallen');
  assert.deepEqual([po.posted, po.date, po.caption], [{ instagram: true, youtube: true }, heute, 'Am Computer geändert']); assert.ok(po.edit, 'Der Schnitt muss erhalten bleiben'); assert.deepEqual([idee.project, idee.status, idee.beats[0].x], ['pr', 'idee', 'Unterwegs eingefallen\nMit zweiter Zeile']);
  await h.click('#aus'); await h.click('#aus'); await h.waitForSelector('#login'); assert.equal(await h.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('handy.') && k !== 'handy.projekt').length), 0);
});
