// Browsertests: bedient ContentOS wie ein Mensch und prüft die wichtigsten Wege.
// Kamera und Mikrofon sind nachgestellt: Chrome zeigt ein Testbild und spielt Töne mit Pausen als „Stimme“ ab.
// Läuft auf GitHub (.github/workflows/browser.yml). Auf dem eigenen Computer einmalig: npm i --no-save playwright-core@1.56
// Danach: npm run test:browser
import test, { before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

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
const start = async () => {
  server = spawn(process.execPath, ['src/server.js'], { cwd: root, env: { ...process.env, CONTENTOS_DATA: data, CONTENTOS_PORT: String(port), CONTENTOS_CLAUDE: path.join(root, 'test', 'falsches-claude.js') }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', c => no(Error('Server beendet: ' + c))) });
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
  port = await new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) }) });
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

test('Grafik im Vorschaubild verschieben, Größe ändern, zurücksetzen', async () => {
  const ov = async () => (await read('posts', blitz)).edit.ov.at(-1);
  await page.click('[data-a="et"][data-id="grafik"]'); await page.click('[data-a="ovadd"][data-id="zeigen"]'); await page.waitForSelector('.ovpos'); await until('Grafik nicht gespeichert', ov, o => o?.tpl === 'zeigen');
  const b = await page.locator('#ev').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + b.width * .1, y + b.height * .05, { steps: 4 }); await page.mouse.move(x + b.width * .2, y + b.height * .1, { steps: 4 }); await page.mouse.up();
  let o = await until('Platz nicht gespeichert', ov, o => o.x); assert.ok(Math.abs(o.x - .2) < .02 && Math.abs(o.y - .1) < .02, JSON.stringify(o)); assert.equal(await page.evaluate(() => X.play), false, 'Ziehen darf nicht abspielen');
  await page.locator('[data-ovs="gr"]').fill('1.4'); await until('Größe nicht gespeichert', ov, o => o.gr === 1.4);
  await page.click('[data-a="ovpos"]'); await until('Platz nicht zurückgesetzt', ov, o => o.x == null && o.gr == null); await page.keyboard.press('Control+z'); await until('Rückgängig wirkt nicht', ov, o => o.gr === 1.4); await page.click('[data-a="ovdel"]'); await until('Grafik nicht entfernt', async () => (await read('posts', blitz)).edit.ov.length, n => n === 0);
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
    for (const k of Object.keys(TURNS)) { for (const t of [.5, .99, 1.01, 1.5, 2.5]) if (shot(k, t) !== shot('hart', t)) out.push(`${k} ändert das Bild bei ${t}`); if (k !== 'hart') for (const t of [1.95, 2.05]) if (shot(k, t) === shot('hart', t)) out.push(`${k} fehlt bei ${t}`); if (Cut.turns({ turn: k }, L).length !== (k === 'hart' || k === 'blende' ? 0 : 1)) out.push(`${k}: falsche Geräusche`) }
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

test('Karussell als Video speichern', async () => {
  await claude('create_posts', { posts: [{ title: 'Zum Wischen', format: 'karussell', beats: [{ name: 'Titelfolie', text: 'Drei Dinge' }, { name: 'Punkt 1', text: 'Erstens Licht' }, { name: 'Ende', text: 'Merk es dir' }] }] });
  const id = (await until('Post fehlt', () => post('Zum Wischen'), Boolean)).id; await page.goto(`http://localhost:${port}/#p-${id}`); await stage('folien');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#kv')]); assert.match(file.suggestedFilename(), /\.mp4$/); const raw = fs.readFileSync(await file.path());
  const got = await page.evaluate(async b64 => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = document.createElement('video'); v.src = URL.createObjectURL(new Blob([u], { type: 'video/mp4' })); await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(Error('Video nicht abspielbar')) }); return [v.duration, v.videoWidth, v.videoHeight] }, raw.toString('base64'));
  assert.ok(Math.abs(got[0] - 6.6) < .15, `${got[0]} s statt 6,6 s`); assert.deepEqual(got.slice(1), [1080, 1350]); await page.waitForSelector('#kv:has-text("Als Video speichern")');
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
