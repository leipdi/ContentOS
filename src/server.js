// Lokaler Server: liefert die Oberfläche, speichert Dateien, ruft Claude Code auf und bietet MCP über HTTP an.
// Er hört nur auf diesen Computer (127.0.0.1). Fremde Webseiten im Browser werden über Host-, Origin- und Kopfzeilen-Prüfung abgewiesen.
import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Store, DataError, uid } from './store.js';
import { ask, agent, sweep, version, loggedIn, recheck, ClaudeError } from './claude.js';
import { handle, VERSION } from './mcp.js';
import { connect, config } from './connect.js';
import { Sync } from './sync.js';
import { CloudError } from './cloud.js';
import { typeOf } from './medien.js';
import { trashList, takeBack } from './papierkorb.js';
import { news } from './neues.js';
import { Kopie } from './kopie.js';
import { TikTok, TikTokError } from './tiktok.js';
import { YouTube, YouTubeError } from './youtube.js';
import { Clips, ClipError } from './clips.js';
import { Readable } from 'node:stream';

const APP = fileURLToPath(new URL('../app/', import.meta.url));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.flac': 'audio/flac' };
const IMG = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg' };
const body = (req, max) => new Promise((ok, no) => { const b = []; let n = 0; req.on('data', d => { n += d.length; if (n > max) { no(new DataError('too_large', 'Zu groß')); req.destroy() } else b.push(d) }); req.on('end', () => ok(Buffer.concat(b))); req.on('error', no) });

export function createServer({ store = new Store(), port = 0, sync = new Sync(store), tiktok = new TikTok(store.dir), youtube = new YouTube(store.dir), kopie = new Kopie(store), clips = new Clips(store.dir) } = {}) {
  const clients = new Set(), tell = o => clients.forEach(r => r.write(`data: ${JSON.stringify(o)}\n\n`));
  const stopWatch = store.watch((c, ids) => { tell({ c, ids }); sync.touch(c, ids); kopie.touch() });
  youtube.on = post => tell({ youtube: post });
  // Der Server trägt das fertige Hochladen selbst ein. So steht es beim Post, auch wenn das Fenster inzwischen zu ist
  youtube.done = async (id, hoch) => {
    if (await store.get('posts', id)) await store.change('posts', id, p => {
      const n = { ...p, hoch: { ...p.hoch, youtube: hoch }, ext: { ...p.ext, youtube: hoch.id } }; if (hoch.privacy !== 'public') return n; n.posted = { ...p.posted, youtube: true };
      if (n.status !== 'live' && n.channels?.length && n.channels.every(c => n.posted[c])) { const d = new Date(), t = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); n.status = 'live'; if (!n.date || n.date > t) n.date = t } return n;
    });
  };
  kopie.on = () => tell({ kopie: true });
  sync.on = o => tell(o.images ? { bilder: true } : { konto: o }); sync.busy = () => clients.size > 0;
  let probe = null;
  const beat = setInterval(() => clients.forEach(r => r.write(': \n\n')), 25000); beat.unref();
  const send = (res, code, o) => { if (o === undefined) { res.writeHead(code); return res.end() } res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)) };
  const srv = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
    // Damit die Spracherkennung ohne Grafikkarte mehrere Prozessorkerne nutzen darf
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    try {
      const p = srv.address().port, hosts = [`localhost:${p}`, `127.0.0.1:${p}`]; if (!hosts.includes(req.headers.host)) return send(res, 403, { code: 'forbidden' });
      const o = req.headers.origin; if (o && !hosts.some(h => o === 'http://' + h)) return send(res, 403, { code: 'forbidden' });
      const url = new URL(req.url, 'http://x'), seg = url.pathname.split('/').filter(Boolean).map(decodeURIComponent), M = req.method;

      if (seg[0] === 'mcp') { if (M !== 'POST') return send(res, 405, { code: 'method' }); const m = JSON.parse((await body(req, 4e6)).toString()), r = await handle(m, store); return r ? send(res, r.error?.code === -32022 ? 400 : r.error?.code === -32601 && m.params?._meta?.['io.modelcontextprotocol/protocolVersion'] ? 404 : 200, r) : send(res, 202) }
      if (seg[0] === '_blob' && M === 'GET') { const f = seg[1] || ''; if (!/^[\w-]+\.(png|jpg|webp|svg)$/.test(f)) return send(res, 404, {}); const d = await fs.readFile(path.join(store.dir, 'assets', f)); res.writeHead(200, { 'Content-Type': TYPE[path.extname(f)], 'Cache-Control': 'max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" }); return res.end(d) }
      // Hierher schickt TikTok den Browser nach der Anmeldung zurück. Gültig nur mit der Kennung, die ContentOS kurz vorher vergeben hat
      if (seg[0] === 'tiktok' && M === 'GET') return await welcome(res, 'TikTok', tiktok, TikTokError, url, () => tell({ tiktok: true }));
      // Google nennt für Programme auf dem Computer die Adresse ohne Pfad. Eine Rückkehr erkennt man an Kennung und Antwort
      if (!seg.length && M === 'GET' && url.searchParams.has('state') && (url.searchParams.has('code') || url.searchParams.has('error'))) return await welcome(res, 'YouTube', youtube, YouTubeError, url, () => tell({ youtube: true }));
      if (seg[0] === 'api') {
        if (seg[1] === 'events' && M === 'GET') { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(': ok\n\n'); clients.add(res); return req.on('close', () => clients.delete(res)) }
        if (req.headers['x-contentos'] !== '1') return send(res, 403, { code: 'forbidden' });
        if (seg[1] === 'db') { const [, , c, id] = seg; if (M === 'GET') { if (!id) return send(res, 200, await store.all(c)); const d = await store.get(c, id); return d ? send(res, 200, d) : send(res, 404, { code: 'not_found' }) } if (M === 'PUT') { await store.set(c, id, JSON.parse((await body(req, 1.2e6)).toString())); return send(res, 204) } if (M === 'PATCH') { const q = JSON.parse((await body(req, 4e6)).toString()); return send(res, 200, await store.merge(c, id, q, { create: !!q.create, gentle: !!q.gentle })) } if (M === 'DELETE') { await store.del(c, id); return send(res, 204) } }
        if (seg[1] === 'claude' && M === 'POST') { const q = JSON.parse((await body(req, 3e7)).toString()), ac = new AbortController(); res.on('close', () => { if (!res.writableEnded) ac.abort() }); return send(res, 200, await ask({ prompt: q.prompt, images: q.images, web: !!q.web, signal: ac.signal })) }
        // Assistent: eine Zeile JSON pro Schritt, damit die Oberfläche zeigen kann, was gerade passiert
        if (seg[1] === 'agent' && M === 'POST') { const q = JSON.parse((await body(req, 1e6)).toString()), ac = new AbortController(); res.on('close', () => { if (!res.writableEnded) ac.abort() }); res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' }); const line = o => res.write(JSON.stringify(o) + '\n');
          try { line({ type: 'done', ...await agent({ prompt: q.prompt, history: q.history, context: q.context, dir: store.dir, signal: ac.signal, on: line }) }) } catch (e) { line({ type: 'error', code: e instanceof ClaudeError ? e.code : 'upstream_error', changes: e.changes || [] }) } return res.end() }
        if (seg[1] === 'assets' && M === 'POST') { const ext = IMG[(req.headers['content-type'] || '').split(';')[0]]; if (!ext) return send(res, 415, { code: 'unsupported_type' }); const f = uid() + ext; await fs.writeFile(path.join(store.dir, 'assets', f), await body(req, 5e6)); return send(res, 200, { id: f, url: '/_blob/' + f }) }
        if (seg[1] === 'medien') { if (M === 'PUT') kopie.touch(true); return await medien(store.medien, req, res, url, seg, send) }
        if (seg[1] === 'kopie') return send(res, 200, await kopieApi(kopie, M, seg[2], url, M === 'POST' ? JSON.parse((await body(req, 1e4)).toString() || '{}') : null));
        if (seg[1] === 'papierkorb' && M === 'GET') return send(res, 200, await trashList(store));
        if (seg[1] === 'papierkorb' && M === 'POST') { const q = JSON.parse((await body(req, 1e4)).toString()); return send(res, 200, await takeBack(store, q.file, q.into)) }
        if (seg[1] === 'neues' && M === 'GET') return send(res, 200, await news(VERSION));
        if (seg[1] === 'status') { const { claude, login } = await (probe ??= (async () => { recheck(); const claude = await version(); return { claude, login: claude ? await loggedIn() : null } })().finally(() => probe = null)); return send(res, 200, { version: VERSION, claude, login, data: store.dir, broken: await store.broken(), mcp: `http://localhost:${p}/mcp`, config: config() }) }
        if (seg[1] === 'history' && M === 'GET') return send(res, 200, await store.history());
        if (seg[1] === 'history' && seg[2] === 'restore' && M === 'POST') { await store.restore(JSON.parse((await body(req, 1e4)).toString()).file); return send(res, 204) }
        if (seg[1] === 'konto') return send(res, 200, await konto(sync, M, seg[2], M === 'POST' ? JSON.parse((await body(req, 1e5)).toString() || '{}') : null));
        if (seg[1] === 'tiktok') return send(res, 200, await tiktokApi(tiktok, req, url, p));
        if (seg[1] === 'youtube') return send(res, 200, await youtubeApi(youtube, req, url, p));
        if (seg[1] === 'clips') return await clipsApi(clips, req, res, url, seg[2], send);
        if (seg[1] === 'connect' && M === 'POST') return send(res, 200, { lines: await connect() });
        return send(res, 404, { code: 'not_found' });
      }
      if (M !== 'GET') return send(res, 405, { code: 'method' });
      const f = path.join(APP, seg.length ? seg.join('/') : 'index.html'); if (!f.startsWith(APP) || !TYPE[path.extname(f)]) return send(res, 404, {});
      let d = await fs.readFile(f); if (f.endsWith('index.html')) d = Buffer.from(String(d).replace('<script src="main.js">', '<script src="local.js"></script>\n<script src="qr.js"></script>\n<script src="konto.js"></script>\n<script src="tiktok.js"></script>\n<script src="youtube.js"></script>\n<script src="main.js">').replace('</head>', '<link rel="stylesheet" href="konto.css">\n</head>'));
      res.writeHead(200, { 'Content-Type': TYPE[path.extname(f)], 'Cache-Control': 'no-cache' }); res.end(d);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof ClaudeError) return send(res, e.code === 'rate_limited' ? 429 : 502, { code: e.code, message: e.message });
      if (e instanceof ClipError) return send(res, 400, { code: e.code });
      if (e instanceof TikTokError) return send(res, 400, { code: 'tiktok_' + e.code, said: e.said });
      if (e instanceof YouTubeError) return send(res, 400, { code: 'youtube_' + e.code, said: e.said });
      if (e instanceof CloudError) return send(res, 400, { code: 'konto_' + e.code });
      if (e instanceof DataError || e instanceof SyntaxError || e instanceof URIError) return send(res, e.code === 'not_found' ? 404 : 400, { code: e.code || 'invalid_argument', message: e.message });
      if (e.code === 'ENOENT') return send(res, 404, { code: 'not_found' });
      if (e.code === 'ENOSPC') return send(res, 507, { code: 'voll' });
      if (e.code === 'ERR_STREAM_PREMATURE_CLOSE' || e.code === 'ECONNRESET') return res.destroy();
      console.error(e); send(res, 500, { code: 'unavailable', message: e.message });
    }
  });
  srv.on('close', () => { stopWatch(); clearInterval(beat); sync.stop(); kopie.end() });
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(port, '127.0.0.1', () => { sync.start(); kopie.start(); ok(srv) }) });
}

// Die Handyseite liegt öffentlich im Netz, ohne Inhalte. Nur anbieten, wenn es sie dort wirklich gibt. Eine eigene Kopie: CONTENTOS_HANDY setzen
async function handyseite() {
  const url = process.env.CONTENTOS_HANDY || 'https://leipdi.github.io/ContentOS/';
  return fetch(url, { signal: AbortSignal.timeout(4000) }).then(async r => r.ok && (await r.text()).includes('<title>ContentOS am Handy') ? url : '').catch(() => '');
}

// Konto und Abgleich. Ausweise und Schlüssel bleiben im Server, die Oberfläche bekommt nur den Stand
async function konto(sync, M, what, q) {
  if (M === 'GET' && !what) return sync.status();
  if (M === 'GET' && what === 'streit') return sync.disputes();
  if (M === 'GET' && what === 'code') { const a = await sync.cloud.account(); return { code: a ? 'contentos-' + Buffer.from(JSON.stringify([a.url, a.key, a.email])).toString('base64url') : '' } }
  if (M === 'GET' && what === 'handy') return { url: await handyseite() };
  if (M === 'GET' && what === 'einrichtung') return { sql: await fs.readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8') };
  if (M === 'POST' && what === 'anmelden') return sync.login(q);
  if (M === 'POST' && what === 'beginnen') return sync.begin();
  if (M === 'POST' && what === 'jetzt') { sync.tries = 0; sync.scan = true; return sync.run() }
  if (M === 'POST' && what === 'abmelden') return sync.logout();
  if (M === 'POST' && what === 'andere') { await sync.cloud.others(); return sync.status() }
  if (M === 'POST' && what === 'passwort') { await sync.alone(() => sync.cloud.password(q.old, q.next)); return sync.status() }
  if (M === 'POST' && what === 'streit') return sync.decide(q);
  throw new DataError('not_found', 'Unbekannt');
}

// Zweite Kopie auf einer anderen Festplatte oder in einem Cloud-Ordner
async function kopieApi(k, M, what, url, q) {
  if (M === 'GET' && !what) return k.status();
  if (M === 'GET' && what === 'orte') return k.offer();
  if (M === 'GET' && what === 'suchen') return k.search(url.searchParams.get('ort') || '');
  if (M === 'POST' && what === 'waehlen') return k.choose(q.ort);
  if (M === 'POST' && what === 'jetzt') { k.run().catch(() => {}); return k.status() }
  if (M === 'POST' && what === 'aus') return k.off();
  if (M === 'POST' && what === 'zurueck') return k.back(q.ort, q.id);
  throw new DataError('not_found', 'Unbekannt');
}

// Freie Clips: suchen, Vorschaubild und Datei durchreichen. Fremde Bilder lädt die Oberfläche nie selbst, das verbieten ihre Schutzköpfe
async function clipsApi(c, req, res, url, what, send) {
  const M = req.method, P = url.searchParams, von = P.get('von');
  if (M === 'GET' && !what) return send(res, 200, await c.status());
  if (M === 'POST' && what === 'schluessel') { const q = JSON.parse((await body(req, 1e4)).toString()); return send(res, 200, await c.setKey(q.von, q.schluessel)) }
  if (M === 'GET' && what === 'suche') return send(res, 200, await c.search(von, { text: P.get('text'), page: P.get('seite'), shape: P.get('form'), lang: P.get('sprache') }));
  if (M === 'GET' && (what === 'bild' || what === 'datei')) { const f = await c.load(von, P.get('id'), what); res.writeHead(200, { 'Content-Type': f.type, ...(f.size ? { 'Content-Length': f.size } : {}), 'Cache-Control': 'no-store' }); return Readable.fromWeb(f.body).on('error', () => res.destroy()).pipe(res) }
  throw new DataError('not_found', 'Unbekannt');
}

// Aufnahmen und fertige Videos. Sie werden durchgereicht, nie ganz in den Speicher geladen
async function medien(m, req, res, url, [, , id, file], send) {
  const M = req.method, at = url.searchParams.get('at'), teil = url.searchParams.get('teil');
  if (!id) { if (M === 'GET') return send(res, 200, await m.space()); if (M === 'DELETE') { await m.empty(); return send(res, 204) } }
  else if (!file) { if (M === 'GET') return send(res, 200, await m.get(id)); if (M === 'PUT') return send(res, 200, await m.set(id, JSON.parse((await body(req, 1e5)).toString()))); if (M === 'POST') return send(res, 200, await m.add(id, req, req.headers['content-type'], teil === null ? undefined : clampTeil(teil), url.searchParams.get('als'))) }
  else { const f = m.at(id, file); if (M === 'POST') return send(res, 200, await m.grow(id, file, Number(at), req)); if (M === 'GET') { const { size } = await fs.stat(f); res.writeHead(200, { 'Content-Type': typeOf(file), 'Content-Length': size, 'Cache-Control': 'no-store' }); return createReadStream(f).on('error', () => res.destroy()).pipe(res) } }
  send(res, 405, { code: 'method' });
}
const clampTeil = t => { if (!/^\d{1,3}$/.test(t)) throw new DataError('invalid_argument', 'Ungültiger Teil'); return Number(t) };

// Seite nach der Anmeldung bei TikTok oder Google
async function welcome(res, name, k, Err, url, tell) {
  let ok = true; try { await k.finish(url.searchParams) } catch (e) { if (!(e instanceof Err)) throw e; ok = false; k.problem = e } tell(); res.writeHead(200, { 'Content-Type': TYPE['.html'], 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><html lang="de"><meta name="viewport" content="width=device-width"><title>${name}</title><body style="font:18px system-ui;max-width:32em;margin:18vh auto;padding:0 20px"><h1>${ok ? name + ' ist verbunden' : 'Das hat nicht geklappt'}</h1><p>${ok ? 'Du kannst dieses Fenster schließen und in ContentOS weitermachen.' : 'Schließ dieses Fenster. In ContentOS steht, woran es lag.'}</p>`);
}

// TikTok. App-Schlüssel und Ausweise bleiben im Server
async function tiktokApi(tiktok, req, url, port) {
  const what = url.pathname.split('/')[3] || '', M = req.method, project = url.searchParams.get('project') || '';
  if (!project) throw new DataError('invalid_argument', 'Projekt fehlt');
  if (M === 'GET' && !what) return tiktok.status(project);
  if (M === 'POST' && what === 'entwurf') return tiktok.draft(project, req, { size: Number(req.headers['content-length']), type: req.headers['content-type'] });
  if (M !== 'POST') throw new DataError('not_found', 'Unbekannt');
  const q = JSON.parse((await body(req, 1e4)).toString() || '{}');
  if (what === 'einrichten') { await tiktok.setApp(q.key, q.secret); return tiktok.status(project) }
  if (what === 'beginnen') return { url: await tiktok.begin(project, `http://localhost:${port}/tiktok/`) };
  if (what === 'zahlen') return tiktok.numbers(project);
  if (what === 'stand') return tiktok.progress(project, q.id);
  if (what === 'trennen') { await tiktok.leave(project); return tiktok.status(project) }
  throw new DataError('not_found', 'Unbekannt');
}

// YouTube. Schlüssel und Ausweise bleiben im Server
async function youtubeApi(yt, req, url, port) {
  const what = url.pathname.split('/')[3] || '', M = req.method, project = url.searchParams.get('project') || '';
  if (!project) throw new DataError('invalid_argument', 'Projekt fehlt');
  if (M === 'GET' && !what) return yt.status(project);
  if (M === 'POST' && what === 'hochladen') return yt.upload(project, url.searchParams.get('karte'), req, { size: Number(req.headers['content-length']), type: req.headers['content-type'] });
  if (M !== 'POST') throw new DataError('not_found', 'Unbekannt');
  const q = JSON.parse((await body(req, 1e5)).toString() || '{}');
  if (what === 'einrichten') { await yt.setApp(project, q.key, q.secret); return yt.status(project) }
  if (what === 'beginnen') return { url: await yt.begin(project, `http://127.0.0.1:${port}`) };
  if (what === 'zahlen') return yt.numbers(project);
  if (what === 'vorbereiten') return yt.prepare(project, q.post, q);
  if (what === 'trennen') { await yt.leave(project); return yt.status(project) }
  throw new DataError('not_found', 'Unbekannt');
}

// Unter Windows und auf dem Mac als eigenes Fenster ohne Browserleiste (Edge oder Chrome), sonst im normalen Browser
const open = u => {
  const go = (c, a) => spawn(c, a, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
  if (process.platform === 'darwin') { const b = ['Google Chrome', 'Microsoft Edge'].find(n => existsSync(`/Applications/${n}.app`)); return b ? go('open', ['-na', b, '--args', '--app=' + u]) : go('open', [u]) } if (process.platform !== 'win32') return go('xdg-open', [u]);
  const E = process.env, app = [[E['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'], [E.ProgramFiles, 'Microsoft/Edge/Application/msedge.exe'], [E.ProgramFiles, 'Google/Chrome/Application/chrome.exe'], [E.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe']].filter(x => x[0]).map(x => path.join(...x)).find(existsSync);
  app ? go(app, ['--app=' + u]) : go('cmd', ['/c', 'start', '', u]);
};
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const port = Number(process.env.CONTENTOS_PORT) || 4870, url = `http://localhost:${port}`, op = process.argv.includes('--open');
  try {
    const store = new Store(); await store.daily(); await sweep(); setInterval(() => store.daily().catch(() => {}), 36e5).unref(); await createServer({ store, port });
    console.log(`\n  ContentOS läuft: ${url}\n  Deine Inhalte:   ${store.dir}\n\n  Lass dieses Fenster offen. Zum Beenden schließen oder Strg+C drücken.\n`); if (op) open(url);
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    const mine = await fetch(url).then(r => r.text()).then(t => t.includes('<title>ContentOS')).catch(() => false);
    if (mine) { console.log('ContentOS läuft schon. Ich öffne es im Browser.'); if (op) open(url) } else { console.error(`Port ${port} ist belegt. Setze CONTENTOS_PORT auf eine andere Zahl.`); process.exitCode = 1 }
  }
}
