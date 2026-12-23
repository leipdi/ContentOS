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
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { fakeSupabase } from './falsches-supabase.js';
import { execFileSync } from 'node:child_process';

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
const start = async () => { server = await launch(data, port) };
const launch = async (data, port, env) => {
  const server = spawn(process.execPath, ['src/server.js'], { cwd: root, env: { ...process.env, CONTENTOS_DATA: data, CONTENTOS_KONTO: path.join(work, 'konto'), CONTENTOS_PORT: String(port), CONTENTOS_CLAUDE: path.join(root, 'test', 'falsches-claude.js'), ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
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

before(async () => {
  voice(tone);
  port = await free();
  await start();
  browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${tone}`] });
  page = await visit(await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE', acceptDownloads: true }));
});
after(async () => { await browser?.close(); if (server?.exitCode === null) { const end = new Promise(r => server.once('exit', r)); server.kill(); await end } fs.rmSync(work, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) });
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

test('Schneiden: Wort löschen, Rückgängig, Schnitt übersteht das Neuladen', async () => {
  const edit = async () => (await read('posts', blitz)).edit, len = e => e.segs.filter(s => s.on).reduce((a, s) => a + s.b - s.a, 0);
  await page.click('[data-a="et"][data-id="text"]'); await page.click('summary:has-text("Text")'); await page.fill('#captext', 'Heute zeige ich dir ganz kurz mein Beispiel aus der Werkstatt'); await page.click('[data-a="realign"]');
  const a = await until('Text nicht ausgerichtet', edit, e => e.words.length === 11), full = len(a);
  await page.click('#tx [data-w="4"]'); await page.keyboard.press('Backspace');
  await until('Wort nicht entfernt', edit, e => len(e) < full - .05); assert.match(await page.getAttribute('#tx [data-w="4"]', 'class'), /off/);
  await page.keyboard.press('Control+z'); await until('Rückgängig wirkt nicht', edit, e => Math.abs(len(e) - full) < .01);
  await page.click('#tx [data-w="4"]'); await page.keyboard.press('Backspace'); const cut = len(await until('Wort nicht entfernt', edit, e => len(e) < full - .05));
  await page.reload(); await stage('schnitt'); await page.waitForSelector('#tx [data-w="4"].off', { timeout: 30000 }); assert.ok(Math.abs(len(await edit()) - cut) < .01);
});

test('Claude schneidet mit: Änderung erscheint im offenen Schnitt', async () => {
  await claude('edit_video', { id: blitz, remove: [[8, 8]], strong: [6] });
  await page.waitForSelector('#tx [data-w="8"].off'); await page.waitForSelector('#tx [data-w="6"].k');
});

test('Video speichern: Datei mit Bild und Ton in der richtigen Länge', async () => {
  const want = await page.evaluate(() => totalAll() / spd());
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#rb')]);
  assert.match(file.suggestedFilename(), /\.mp4$/); const raw = fs.readFileSync(await file.path());
  // Das fertige Video mit frischen Augen ansehen: Länge, Größe, ist das Bild nicht schwarz, ist etwas zu hören?
  const got = await page.evaluate(async b64 => {
    const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([u], { type: 'video/mp4' }));
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(Error('Video nicht abspielbar')) }); const s = new Promise(r => v.onseeked = r); v.currentTime = 1; await s;
    const c = document.createElement('canvas'); c.width = 90; c.height = 160; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 90, 160); const px = x.getImageData(0, 0, 90, 160).data; let light = 0; for (let i = 0; i < px.length; i += 4) light += px[i] + px[i + 1] + px[i + 2];
    const a = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(u.buffer.slice(0))).getChannelData(0); let loud = 0; for (const y of a) loud = Math.max(loud, Math.abs(y));
    return { dur: v.duration, w: v.videoWidth, h: v.videoHeight, light: light / (px.length / 4 * 3), loud };
  }, raw.toString('base64'));
  assert.ok(Math.abs(got.dur - want) < .2, `${got.dur} s statt ${want} s`); assert.deepEqual([got.w, got.h], [1080, 1920]); assert.ok(got.light > 10, 'Bild ist schwarz'); assert.ok(got.loud > .05, 'kein Ton');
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

test('Claude ist da, aber nicht angemeldet: Anleitung statt Fehlermeldung, nach dem Anmelden geht es weiter', async () => {
  const reset = async login => { const end = new Promise(r => server.once('exit', r)); server.kill(); await end; process.env.FAKE_LOGIN = login; await start() };
  await reset('0'); await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr`); await page.click('.sets [data-a="lsetup"]');
  assert.match(await page.textContent('#dlg .lead'), /fehlt nur noch die Anmeldung/); await page.click('[data-a="lcheck"]'); await page.waitForSelector('#dlg .note');
  await reset('1'); await page.click('[data-a="lcheck"]'); await page.waitForSelector('#dlg h1:has-text("Claude ist bereit")');
});

test('Konto: auf zwei Geräten anmelden, Inhalte erscheinen, dasselbe Feld geändert führt zu einer Frage', async t => {
  const S = await fakeSupabase(), port2 = await free(), other = await launch(path.join(work, 'geraet2'), port2), ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'de-DE' });
  t.after(async () => { await ctx.close(); const end = new Promise(r => other.once('exit', r)); other.kill(); await end; S.close() }); S.user('ich@test.de', 'geheim');
  const { gespeichert } = await claude('save_project', { name: 'Unterwegs' }), [{ id }] = (await claude('create_posts', { project: gespeichert, posts: [{ title: 'Auf zwei Geräten' }] })).angelegt;
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr`); await page.click('#kontop [data-a="klogin"]');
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
  await page.goto('about:blank'); await page.goto(`http://localhost:${port}/#mehr`); await page.click('[data-a="kaus"]'); await page.click('[data-a="kaus"]'); await page.waitForSelector('#kontop [data-a="ksetup"]'); assert.equal((await posts()).length, mine.length);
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
  await api('db/projects/pr', { name: 'Mobil', channels: ['instagram', 'youtube'], order: 0 }, 'PUT'); await api('db/posts/po', { project: 'pr', title: 'Heute dran', status: 'bereit', date: heute, time: '18:00', channels: ['instagram', 'youtube'], caption: 'Für alle', tags: '#eins', caps: { youtube: { title: 'Titel YT', text: 'Nur YT' } }, beats: [{ k: 'Hook', s: 3, x: '<b>Los</b>' }], edit: { segs: [] } }, 'PUT'); await api('konto/jetzt', {});
  const desk = await ctx.newPage(); desk.on('pageerror', e => errors.push(e.message)); await desk.goto(`http://localhost:${port2}/#mehr`); await desk.click('#kontop [data-a="kcode"]'); await desk.waitForSelector('#dlg svg.qr'); if (process.env.CONTENTOS_BILDER) await desk.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-qr.png' }); const code = await desk.textContent('#dlg .cmdbox code'); await desk.close();
  // Die Testadresse von Supabase ist hier die Seite selbst
  const [, key, mail] = JSON.parse(Buffer.from(code.slice(10), 'base64url')), hash = 'contentos-' + Buffer.from(JSON.stringify([home.slice(0, -1), key, mail])).toString('base64url');
  const h = await ctx.newPage(); h.setDefaultTimeout(10000); h.on('pageerror', e => errors.push(e.message)); h.on('console', m => { if (/Content Security/.test(m.text())) errors.push(m.text()) }); await h.goto(home + '#' + hash); assert.equal(new URL(h.url()).hash, '', 'Der Code darf nicht im Verlauf bleiben');
  assert.equal(await h.inputValue('#mail'), 'ich@test.de'); await h.fill('#pw', 'falsch'); await h.click('#login .pri'); await h.waitForSelector('#msg:has-text("stimmt nicht")'); await h.fill('#pw', 'geheim'); await h.click('#login .pri');
  await h.waitForSelector('.row:has-text("Heute dran")'); assert.ok(!(await h.evaluate(() => JSON.stringify(localStorage))).includes('geheim'), 'Passwort darf nicht gespeichert werden'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-plan.png' });
  await h.click('.row'); assert.equal(await h.textContent('.text >> nth=0'), '<b>Los</b>'); await h.click('.karte:has-text("YouTube") [data-a="copy"]'); assert.equal((await h.evaluate(() => navigator.clipboard.readText())).replaceAll('\r', ''), 'Nur YT\n\n#eins'); await h.click('[data-a="copytitle"]'); assert.equal(await h.evaluate(() => navigator.clipboard.readText()), 'Titel YT'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-post.png', fullPage: true });
  await api('db/posts/po', { set: { caption: 'Am Computer geändert' }, from: { caption: 'Für alle' }, drop: [] }, 'PATCH'); await api('konto/jetzt', {});
  await h.check('[data-post="instagram"]'); await h.check('[data-post="youtube"]'); await h.click('[data-a="back"]'); await h.waitForSelector('.leer');
  // Ohne Internet: die Seite geht trotzdem auf, die Idee wartet und kommt später an
  await h.evaluate(() => navigator.serviceWorker.ready); await ctx.setOffline(true); S.down = 'weg'; await h.reload(); await h.click('nav [data-id="ideen"]'); await h.fill('#text', 'Unterwegs eingefallen\nMit zweiter Zeile'); await h.click('#idee .pri'); await h.waitForSelector('.row:has-text("Unterwegs eingefallen")'); await h.waitForSelector('#info:has-text("Eine Änderung wartet")'); if (process.env.CONTENTOS_BILDER) await h.screenshot({ path: process.env.CONTENTOS_BILDER + '/handy-ideen.png' });
  S.down = null; await ctx.setOffline(false); await until('Idee nicht übertragen', () => h.locator('#info').isHidden(), x => x); await api('konto/jetzt', {});
  const L = await until('Am Computer fehlt etwas', async () => Object.values(await api('db/posts')), l => l.some(p => p.title === 'Unterwegs eingefallen') && l.some(p => p.status === 'live')), po = L.find(p => p.title === 'Heute dran'), idee = L.find(p => p.title === 'Unterwegs eingefallen');
  assert.deepEqual([po.posted, po.date, po.caption], [{ instagram: true, youtube: true }, heute, 'Am Computer geändert']); assert.ok(po.edit, 'Der Schnitt muss erhalten bleiben'); assert.deepEqual([idee.project, idee.status, idee.beats[0].x], ['pr', 'idee', 'Unterwegs eingefallen\nMit zweiter Zeile']);
  await h.click('#aus'); await h.click('#aus'); await h.waitForSelector('#login'); assert.equal(await h.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('handy.') && k !== 'handy.projekt').length), 0);
});
