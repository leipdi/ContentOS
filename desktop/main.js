// Desktop-App: startet den Server aus src/ und zeigt die Oberfläche in einem eigenen Fenster.
// Hier steht nur, was ein Fenster braucht. Alles andere bleibt in app/ und src/ und läuft auch ohne diese Hülle.
import { app, BrowserWindow, Menu, Notification, desktopCapturer, dialog, session, shell, systemPreferences } from 'electron';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { Store } from '../src/store.js';
import { sweep } from '../src/claude.js';

const mac = process.platform === 'darwin', ID = 'de.contentos.app', port = Number(process.env.CONTENTOS_PORT) || 4870, url = `http://localhost:${port}`;
const ours = u => { try { return new URL(u).origin === url } catch { return false } };
let win, store, bye;
// Der Mac gibt Apps, die nicht aus dem Terminal starten, nur die Systemordner mit. Claude Code und Node liegen oft bei Homebrew
if (mac) process.env.PATH = [process.env.PATH, '/opt/homebrew/bin', '/usr/local/bin'].filter(Boolean).join(':');

// Aus dem Download heraus gestartet, liegt die App auf dem Mac an wechselnden Orten, und die Verbindung zu Claude zeigt danach ins Leere
function settle() {
  if (!mac || !app.isPackaged || app.isInApplicationsFolder()) return false;
  const go = dialog.showMessageBoxSync({ type: 'question', message: 'ContentOS in den Ordner „Programme“ legen?', detail: 'Dort findest du es wieder, und die Verbindung zu Claude bleibt bestehen.', buttons: ['In „Programme“ legen', 'Später'], defaultId: 0, cancelId: 1 });
  try { return go === 0 && app.moveToApplicationsFolder() } catch (e) { console.error(e); return false }
}

// Aufnahmen und gemerkte Videos hängen an der Adresse, deshalb immer derselbe Port. Läuft ContentOS dort schon, zeigen wir es einfach an
async function serve() {
  store = new Store(); await store.daily(); await sweep(); setInterval(() => store.daily().catch(() => {}), 36e5).unref();
  try { await createServer({ store, port }) } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    const mine = await fetch(url, { signal: AbortSignal.timeout(5000) }).then(r => r.text()).then(t => t.includes('<title>ContentOS')).catch(() => false);
    if (!mine) throw new Error(`Ein anderes Programm benutzt gerade den Anschluss ${port}. Beende es oder starte den Computer neu.`);
  }
}

function rights() {
  const s = session.defaultSession, ok = new Set(['media', 'fileSystem', 'clipboard-sanitized-write', 'fullscreen', 'persistent-storage', 'notifications', 'display-capture']);
  s.setPermissionRequestHandler(async (_, what, done, d) => {
    if (!ok.has(what) || !ours(d.requestingUrl)) return done(false);
    // Der Mac fragt für Kamera und Mikrofon selbst noch einmal nach. Mit der nachgestellten Kamera der Tests nicht nötig
    if (mac && what === 'media' && !app.commandLine.hasSwitch('use-fake-device-for-media-stream')) for (const t of d.mediaTypes || []) if (!await systemPreferences.askForMediaAccess(t === 'video' ? 'camera' : 'microphone').catch(() => false)) return done(false);
    done(true);
  });
  s.setPermissionCheckHandler((_, what, origin) => ok.has(what) && ours(origin));
  // Bildschirm aufnehmen. Neuere Macs zeigen ihre eigene Auswahl, sonst fragen wir bei mehreren Bildschirmen, welcher gemeint ist
  s.setDisplayMediaRequestHandler(async (r, done) => {
    const none = () => { try { done(null) } catch {} };
    if (!ours(r.securityOrigin || r.frame?.url)) return none();
    const L = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }).catch(() => []); if (!L.length) return none();
    const n = L.length < 2 ? 0 : (await dialog.showMessageBox(win, { type: 'question', message: 'Welchen Bildschirm aufnehmen?', buttons: [...L.map((_, i) => `Bildschirm ${i + 1}`), 'Abbrechen'], cancelId: L.length })).response;
    if (L[n]) done({ video: L[n] }); else none();
  }, { useSystemPicker: true });
  // Fertige Videos landen ohne Nachfrage in den Downloads, wie im Browser
  s.on('will-download', (_, item) => {
    const { name, ext } = path.parse(item.getFilename()), dir = app.getPath('downloads'); let f = path.join(dir, name + ext);
    for (let i = 1; existsSync(f); i++) f = path.join(dir, `${name} (${i})${ext}`);
    item.setSavePath(f);
    item.once('done', (_, state) => { if (!Notification.isSupported()) return; const n = new Notification(state === 'completed' ? { title: 'In Downloads gespeichert', body: path.basename(f) } : { title: 'Speichern hat nicht geklappt', body: path.basename(f) }); if (state === 'completed') n.on('click', () => shell.showItemInFolder(f)); n.show() });
  });
}

// Erscheint unter Windows mit der Alt-Taste, auf dem Mac steht es oben am Bildschirm
const menu = () => Menu.buildFromTemplate([
  ...(mac ? [{ role: 'appMenu' }] : []),
  { label: 'Datei', submenu: [{ label: 'Meine Inhalte öffnen', click: () => shell.openPath(store.dir) }, { type: 'separator' }, mac ? { role: 'close', label: 'Fenster schließen' } : { role: 'quit', label: 'Beenden' }] },
  { label: 'Bearbeiten', submenu: [{ role: 'undo', label: 'Rückgängig' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' }, { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
  { label: 'Ansicht', submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'zoomIn', label: 'Größer' }, { role: 'zoomOut', label: 'Kleiner' }, { role: 'resetZoom', label: 'Normale Größe' }, { role: 'togglefullscreen', label: 'Vollbild' }, { type: 'separator' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' }] }
]);

function show() {
  const f = path.join(app.getPath('userData'), 'fenster.json'); let b = {}; try { b = JSON.parse(readFileSync(f, 'utf8')) } catch {}
  win = new BrowserWindow({ width: b.width || 1440, height: b.height || 900, minWidth: 380, minHeight: 500, backgroundColor: '#ffffff', autoHideMenuBar: true, show: false, title: 'ContentOS',
    // backgroundThrottling aus: ein Export läuft weiter, wenn das Fenster verkleinert ist
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  if (b.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => { try { writeFileSync(f, JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized() })) } catch {} });
  win.on('closed', () => { win = null });
  // Läuft noch eine Aufnahme oder ein Export, hält die Oberfläche das Fenster fest. Im Browser fragt dann der Browser nach, hier wir
  win.webContents.on('will-prevent-unload', e => { if (dialog.showMessageBoxSync(win, { type: 'warning', message: 'ContentOS arbeitet noch', detail: 'Gerade wird aufgenommen oder ein Video gespeichert. Wenn du jetzt schließt, bricht das ab.', buttons: ['Weiterarbeiten', 'Trotzdem schließen'], defaultId: 0, cancelId: 0 }) === 1) e.preventDefault() });
  // Fremde Seiten öffnen sich im normalen Browser, nie in der App
  const out = u => { if (/^https:\/\//.test(u)) shell.openExternal(u) };
  // Eine eigene Adresse in einem neuen Fenster heißt: Jemand hat auf eine Erinnerung geklickt, das Fenster soll nach vorn
  win.webContents.setWindowOpenHandler(({ url: u }) => { if (ours(u)) { if (win.isMinimized()) win.restore(); win.show(); win.focus() } else out(u); return { action: 'deny' } });
  win.webContents.on('will-navigate', (e, u) => { if (!ours(u)) { e.preventDefault(); out(u) } });
  win.loadURL(url);
}

app.setAppUserModelId(ID);
if (!app.requestSingleInstanceLock()) app.quit(); else {
  const front = () => { if (!win) { if (bye) { clearTimeout(bye); bye = null; show() } return } if (win.isMinimized()) win.restore(); win.focus() };
  app.on('second-instance', front); app.on('activate', front);
  // Beim Schließen schickt die Oberfläche ihre letzten Änderungen ab. Der Server bleibt deshalb noch einen Moment. Wer in dieser Zeit neu startet, bekommt das Fenster zurück
  app.on('will-quit', e => { e.preventDefault(); bye ||= setTimeout(() => app.exit(), 1500) });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => { if (settle()) return; await serve(); rights(); Menu.setApplicationMenu(menu()); show() })
    .catch(e => { console.error(e); dialog.showErrorBox('ContentOS konnte nicht starten', e.message); app.exit(1) });
}
