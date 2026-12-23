// Prüft die fertig gebaute Desktop-App: starten, speichern, Rechte, Videoformate, MCP und zweiter Start.
// Läuft bei GitHub unter Windows und auf Macs (siehe .github/workflows/desktop.yml). Aufruf: node test/desktop.mjs <Pfad zur App>
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { _electron } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const exe = path.resolve(process.argv[2]), D = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-')), data = path.join(D, 'daten'), here = path.dirname(fileURLToPath(import.meta.url)), PORT = '4902';
const env = { ...process.env, CONTENTOS_DATA: data, CONTENTOS_PORT: PORT, CONTENTOS_CLAUDE: path.join(here, 'falsches-claude.js'), CONTENTOS_DESKTOP: D, CONTENTOS_NEU: 'aus', CONTENTOS_KONTO: path.join(D, 'konto'), FAKE_LOG: path.join(D, 'log') }, args = [`--user-data-dir=${path.join(D, 'profil')}`, '--use-fake-device-for-media-stream', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FEHL', n, x) };
const start = async () => { const a = await _electron.launch({ executablePath: exe, args, env, timeout: 20000 }), p = await a.firstWindow(); p.on('pageerror', e => ok('Fehler in der Seite', false, e.message)); await p.waitForFunction(() => typeof S !== 'undefined' && S.ready); return { a, p } };
let a, p;
try {
  ({ a, p } = await start()); ok('Fenster zeigt ContentOS', await p.title() === 'ContentOS', p.url());
  ok('Seite kommt nicht an Node heran', await p.evaluate(() => typeof require === 'undefined' && typeof process === 'undefined')); ok('Spracherkennung darf mehrere Kerne nutzen', await p.evaluate(() => crossOriginIsolated));
  await p.evaluate(() => { save('projects', { ...blank(TPL_PROJ[0]), id: 'test', name: 'Test' }); setPid('test') }); await p.waitForTimeout(1500); ok('Projekt liegt als Datei im Datenordner', fs.existsSync(path.join(data, 'projects', 'test.json')));
  await p.evaluate(() => idb.set('probe', new Blob(['hallo']))); await p.evaluate(() => idb.set('aufnahme', { 0: { blob: new Blob(['film'], { type: 'video/mp4' }), len: 1 } })); ok('Aufnahme liegt als Datei im Datenordner', fs.readdirSync(path.join(data, 'aufnahmen', 'aufnahme')).some(f => f.endsWith('.mp4')));

  const k = await p.evaluate(async () => ({ h264: (await VideoEncoder.isConfigSupported({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 8e6, framerate: 30 })).supported, h264lesen: (await VideoDecoder.isConfigSupported({ codec: 'avc1.640028' })).supported, aac: (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported, hevc: (await VideoDecoder.isConfigSupported({ codec: 'hvc1.1.6.L120.90', codedWidth: 1920, codedHeight: 1080 })).supported, webgpu: !!navigator.gpu }));
  ok('Video speichern als H.264', k.h264 && k.h264lesen, JSON.stringify(k)); if (process.platform !== 'linux') ok('Ton speichern als AAC', k.aac);
  ok('Kamera und Mikrofon erlaubt', await p.evaluate(async () => { try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); s.getTracks().forEach(t => t.stop()); return true } catch (e) { return e.name } }) === true);
  // Der Mac verlangt dafür eine Freigabe in den Systemeinstellungen, die es auf GitHub nicht gibt
  if (process.platform === 'win32') { const r = await p.evaluate(async () => { try { const s = await navigator.mediaDevices.getDisplayMedia({ video: true }), n = s.getVideoTracks().length; s.getTracks().forEach(t => t.stop()); return n } catch (e) { return e.name + ': ' + e.message } }); ok('Bildschirm lässt sich aufnehmen', r === 1, r) }
  ok('Standort bleibt gesperrt', await p.evaluate(() => new Promise(r => navigator.geolocation.getCurrentPosition(() => r(0), e => r(e.code)))) === 1);
  await p.bringToFront(); ok('Kopieren geht', await p.evaluate(() => navigator.clipboard.writeText('x').then(() => true, e => e.message)) === true);
  ok('Mikrofon-Knöpfe fürs Diktat sind weg', await p.evaluate(() => document.body.classList.contains('nomic')));

  await a.evaluate(({ shell }) => { globalThis.links = []; shell.openExternal = async u => { links.push(u) } }); await p.evaluate(() => { window.open('https://example.com/a', '_blank', 'noopener'); window.open('file:///etc/passwd'); location.href = 'https://example.com/b' }); await p.waitForTimeout(700);
  const l = await a.evaluate(() => links); ok('Fremde Seiten gehen in den normalen Browser', l.join() === 'https://example.com/a,https://example.com/b' && p.url().includes('localhost') && a.windows().length === 1, l.join(' '));
  ok('Mitteilungen sind erlaubt', await p.evaluate(() => Notification.permission) === 'granted'); const one = f => a.evaluate(({ BrowserWindow }, f) => { const w = BrowserWindow.getAllWindows()[0]; if (f) w.hide(); return w.isVisible() }, f); await one(true); await p.evaluate(() => toFront()); await p.waitForTimeout(500); ok('Klick auf eine Erinnerung holt das Fenster nach vorn', await one(false) && a.windows().length === 1);
  const dl = path.join(D, 'dl'); fs.mkdirSync(dl); await a.evaluate(({ app }, d) => app.setPath('downloads', d), dl); for (let i = 0; i < 2; i++) { await p.evaluate(() => saveFile('probe.mp4', new Blob(['video']))); await p.waitForTimeout(900) } ok('Speichern ohne Nachfrage, nichts wird überschrieben', fs.readdirSync(dl).sort().join() === 'probe (1).mp4,probe.mp4', fs.readdirSync(dl).join());

  const st = await p.evaluate(() => fetch('/api/status', { headers: { 'X-ContentOS': '1' } }).then(r => r.json())), e = st.config.mcpServers.contentos; ok('MCP-Eintrag startet die App als Node', e.env.ELECTRON_RUN_AS_NODE === '1' && fs.existsSync(e.args[0]), e.command);
  const o = await new Promise(r => { const c = spawn(e.command, e.args, { env: { ...process.env, ...e.env } }); let t = ''; c.stdout.on('data', d => t += d); c.on('close', () => r(t)); c.stdin.end('{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"overview"}}\n'); setTimeout(() => c.kill(), 15000) }); ok('MCP antwortet über die installierte App', o.includes('Test'), o.slice(0, 120));
  ok('Claude-Knopf ruft Claude Code auf', await p.evaluate(() => fetch('/api/claude', { method: 'POST', headers: { 'X-ContentOS': '1' }, body: '{"prompt":"hallo"}' }).then(r => r.json()).then(r => r.text)) === 'Antwort mit Umlauten: äöüß');

  const code = await new Promise(r => { const c = spawn(exe, args, { env, stdio: 'ignore' }); c.on('close', r); setTimeout(() => { c.kill(); r('hängt') }, 20000) }); ok('Zweiter Start holt nur das Fenster nach vorn', code === 0 && a.windows().length === 1, code);
  if (process.env.BILD) console.log('Größe', await p.evaluate(() => [innerWidth, innerHeight, document.body.offsetHeight].join(' '))), await p.screenshot({ path: process.env.BILD });
  // Sofort nach einer Änderung schließen: sie muss trotzdem in der Datei ankommen
  const zu = a.waitForEvent('close'); await p.evaluate(() => { save('projects', { ...S.projects.test, tone: 'kurz vor Schluss' }) }); await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await zu;
  ok('Letzte Änderung übersteht das Schließen', JSON.parse(fs.readFileSync(path.join(data, 'projects', 'test.json'))).tone === 'kurz vor Schluss');
  ({ a, p } = await start()); ok('Aufnahmen und Projekt sind nach dem Neustart noch da', await p.evaluate(async () => (await (await idb.get('probe')).text()) === 'hallo' && (await (await idb.get('aufnahme'))[0].blob.text()) === 'film' && S.projects.test.name === 'Test')); await a.close(); a = null;

  ok('Anschluss ist nach dem Beenden wieder frei', await new Promise(r => { const s = http.createServer().once('error', () => r(false)).listen(+PORT, '127.0.0.1', () => s.close(() => r(true))) }));
} catch (e) { ok('Ablauf', false, e.stack) } finally { await a?.close().catch(() => {}) } process.exit(bad ? 1 : 0);
