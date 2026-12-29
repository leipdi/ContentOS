// Datenspeicher: eine JSON-Datei pro Eintrag, damit du sie lesen, sichern und mit anderen Programmen nutzen kannst.
// Oberfläche und MCP-Server laufen als getrennte Prozesse und arbeiten auf demselben Ordner. Deshalb wird nie zwischengespeichert.
import fs from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, readdirSync, watch } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';

export const COLS = ['projects', 'posts', 'stats', 'formats', 'inspo', 'config'];
export const dataDir = () => path.resolve(process.env.CONTENTOS_DATA || path.join(os.homedir(), 'ContentOS-Daten'));
const okId = id => typeof id === 'string' && /^[\w@+][\w.@+-]{0,149}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
export const uid = () => Date.now().toString(36) + randomBytes(3).toString('hex');
export class DataError extends Error { constructor(code, msg) { super(msg); this.code = code } }

export class Store {
  constructor(dir = dataDir()) { this.dir = dir; this.bad = {}; for (const c of [...COLS, 'assets', 'verlauf', 'papierkorb']) mkdirSync(path.join(dir, c), { recursive: true }) }
  file(col, id) {
    if (!COLS.includes(col)) throw new DataError('invalid_argument', `Unbekannter Bereich: ${col}`);
    if (!okId(id)) throw new DataError('invalid_argument', `Ungültige Kennung: ${id}`);
    return path.join(this.dir, col, id + '.json');
  }
  async get(col, id) { try { return JSON.parse(await fs.readFile(this.file(col, id), 'utf8')) } catch (e) { if (e.code === 'ENOENT') return null; throw e } }
  async all(col) {
    if (!COLS.includes(col)) throw new DataError('invalid_argument', `Unbekannter Bereich: ${col}`);
    const out = {}, bad = [];
    for (const f of await fs.readdir(path.join(this.dir, col))) {
      if (!f.endsWith('.json')) continue;
      const id = f.slice(0, -5);
      // Eine Datei, die gerade geschrieben wird oder von Hand kaputtging, darf den Rest nicht blockieren
      for (let i = 0; i < 3; i++) try { out[id] = { ...JSON.parse(await fs.readFile(path.join(this.dir, col, f), 'utf8')), id }; break } catch (e) { if (e.code === 'ENOENT') break; if (i === 2) { bad.push(`${col}/${f}`); console.error(`Übersprungen, nicht lesbar: ${col}/${f}`) } else await wait(40) }
    }
    this.bad[col] = bad; return out;
  }
  async list(col) { return Object.values(await this.all(col)) }
  async broken() { for (const c of COLS) await this.all(c); return Object.values(this.bad).flat() }
  async set(col, id, doc) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new DataError('invalid_argument', 'Ein Eintrag muss ein Objekt sein');
    const text = JSON.stringify({ ...doc, id }, null, 1);
    if (text.length > 1024 * 1024) throw new DataError('invalid_argument', 'Der Eintrag ist zu groß');
    await write(this.file(col, id), text);
  }
  // Hat inzwischen jemand anderes (MCP, Editor) ein Feld geändert, das seit base hier niemand angefasst hat, bleibt dessen Fassung stehen.
  // Haben beide dasselbe Feld geändert, gilt doc. Die andere Fassung kommt zurück, damit sie nicht still verschwindet
  async merge(col, id, base, doc) {
    const now = await this.get(col, id).catch(() => null), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), other = {};
    if (now && base && doc) for (const k of new Set([...Object.keys(now), ...Object.keys(base)])) if (!same(now[k], base[k])) { if (!same(doc[k], base[k])) { if (!same(now[k], doc[k])) other[k] = now[k] ?? null } else if (k in now) doc[k] = now[k]; else delete doc[k] }
    await this.set(col, id, doc); return other;
  }
  // Gelöschtes landet im Papierkorb und wird nach 30 Tagen beim Start entfernt
  async del(col, id) {
    const f = this.file(col, id);
    try { await retry(() => fs.rename(f, path.join(this.dir, 'papierkorb', `${Date.now()}_${col}_${id}.json`))) } catch (e) { if (e.code !== 'ENOENT') throw e }
  }
  async dump() { const d = { contentos: 2, am: new Date().toISOString() }; for (const c of COLS) d[c] = await this.list(c); return d }

  /* ---- Verlauf: täglicher Gesamtstand ---- */
  async snapshot(name = day()) {
    const d = await this.dump(); if (!d.projects.length && !d.posts.length) return null;
    const f = name + '.json'; await write(path.join(this.dir, 'verlauf', f), JSON.stringify(d)); return f;
  }
  async daily() {
    const files = (await fs.readdir(path.join(this.dir, 'verlauf'))).filter(f => f.endsWith('.json')).sort();
    if (!files.includes(day() + '.json')) await this.snapshot();
    for (const f of files.slice(0, Math.max(0, files.length - 30))) await fs.rm(path.join(this.dir, 'verlauf', f)).catch(() => {});
    const old = Date.now() - 30 * 864e5; for (const f of await fs.readdir(path.join(this.dir, 'papierkorb'))) if (Number(f.split('_')[0]) < old) await fs.rm(path.join(this.dir, 'papierkorb', f)).catch(() => {});
  }
  async history() {
    const out = []; for (const f of (await fs.readdir(path.join(this.dir, 'verlauf'))).filter(f => f.endsWith('.json')).sort().reverse()) try { const d = JSON.parse(await fs.readFile(path.join(this.dir, 'verlauf', f), 'utf8')); out.push({ file: f, label: new Date(d.am).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + (f.includes('_') ? ' (vor dem Zurückholen)' : ''), posts: d.posts.length }) } catch {}
    return out;
  }
  async restore(file) {
    if (!/^[\w-]+\.json$/.test(file)) throw new DataError('invalid_argument', 'Ungültiger Stand');
    const d = JSON.parse(await fs.readFile(path.join(this.dir, 'verlauf', file), 'utf8')); if (!d.contentos) throw new DataError('invalid_argument', 'Kein ContentOS-Stand');
    await this.snapshot(`${day()}_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}`);
    for (const c of COLS) { const keep = new Set((d[c] || []).map(x => x.id)); for (const id of Object.keys(await this.all(c))) if (!keep.has(id)) await this.del(c, id); for (const x of d[c] || []) await this.set(c, x.id, x) }
  }

  /* ---- Änderungen melden, auch wenn ein anderer Prozess schreibt ---- */
  watch(cb) {
    const sig = {}, scan = c => { try { return readdirSync(path.join(this.dir, c)).length } catch { return -1 } }, timers = {}, ws = [];
    for (const c of COLS) {
      const fire = () => { clearTimeout(timers[c]); timers[c] = setTimeout(() => cb(c), 80) };
      sig[c] = scan(c);
      try { ws.push(watch(path.join(this.dir, c), (_, f) => { if (!f || String(f).endsWith('.json')) fire() })) } catch { /* Netzlaufwerke melden oft nichts, dann hilft die Zählung unten */ }
    }
    const iv = setInterval(() => { for (const c of COLS) { const n = scan(c); if (n !== sig[c]) { sig[c] = n; clearTimeout(timers[c]); timers[c] = setTimeout(() => cb(c), 80) } } }, 3000); iv.unref();
    return () => { ws.forEach(w => w.close()); clearInterval(iv) };
  }
}
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
// Unter Windows sperren Virenscanner, Editoren oder Obsidian Dateien oft für einen Moment (EPERM, EBUSY). Dann kurz warten und noch einmal.
async function retry(fn) { for (let i = 0; ; i++) try { return await fn() } catch (e) { if (i >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await wait(40 * 2 ** i) } }
async function write(file, text) {
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`; await fs.writeFile(tmp, text);
  try { await retry(() => fs.rename(tmp, file)) } catch (e) { try { await fs.writeFile(file, text) } finally { await fs.rm(tmp, { force: true }).catch(() => {}) } }
}
