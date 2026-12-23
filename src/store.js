// Datenspeicher: eine JSON-Datei pro Eintrag, damit du sie lesen, sichern und mit anderen Programmen nutzen kannst.
// Oberfläche und MCP-Server laufen als getrennte Prozesse und arbeiten auf demselben Ordner. Deshalb wird nie zwischengespeichert.
import fs from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, readdirSync, watch } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes } from 'node:crypto';
import { Merge } from './shared.js';
import { Medien, usesOf } from './medien.js';

export const COLS = ['projects', 'posts', 'stats', 'formats', 'inspo', 'config'];
export const dataDir = () => path.resolve(process.env.CONTENTOS_DATA || path.join(os.homedir(), 'ContentOS-Daten'));
export const okId = id => typeof id === 'string' && /^[\w@+][\w.@+-]{0,149}$/.test(id) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
export const uid = () => Date.now().toString(36) + randomBytes(3).toString('hex');
export class DataError extends Error { constructor(code, msg) { super(msg); this.code = code } }

export class Store {
  constructor(dir = dataDir()) { this.dir = dir; this.log = process.env.CONTENTOS_LOG || ''; for (const c of [...COLS, 'assets', 'verlauf', 'verlauf/bilder', 'papierkorb', '.sperren']) mkdirSync(path.join(dir, c), { recursive: true }); this.medien = new Medien(dir) }
  file(col, id) {
    if (!COLS.includes(col)) throw new DataError('invalid_argument', `Unbekannter Bereich: ${col}`);
    if (!okId(id)) throw new DataError('invalid_argument', `Ungültige Kennung: ${id}`);
    return path.join(this.dir, col, id + '.json');
  }
  async get(col, id) { try { return JSON.parse(await retry(() => fs.readFile(this.file(col, id), 'utf8'))) } catch (e) { if (e.code === 'ENOENT') return null; throw e } }
  // broken sammelt auf Wunsch die Dateien, die sich nicht lesen lassen
  async all(col, broken) {
    if (!COLS.includes(col)) throw new DataError('invalid_argument', `Unbekannter Bereich: ${col}`);
    const names = (await fs.readdir(path.join(this.dir, col))).filter(f => f.endsWith('.json')), docs = new Array(names.length);
    const read = async (f, n) => {
      // Eine Datei, die gerade geschrieben wird oder von Hand kaputtging, darf den Rest nicht blockieren
      for (let i = 0; i < 3; i++) try { docs[n] = { ...JSON.parse(await fs.readFile(path.join(this.dir, col, f), 'utf8')), id: f.slice(0, -5) }; break } catch (e) { if (e.code === 'ENOENT') break; if (i === 2) { broken ? broken.push(`${col}/${f}`) : console.error(`Übersprungen, nicht lesbar: ${col}/${f}`) } else await wait(40) }
    };
    // Mehrere Dateien zugleich, aber nicht alle: Virenscanner und Netzlaufwerke brauchen pro Datei einen Moment
    let next = 0; await Promise.all(Array.from({ length: 16 }, async () => { while (next < names.length) { const n = next++; await read(names[n], n) } }));
    const out = {}; for (const d of docs) if (d) out[d.id] = d;
    return out;
  }
  async list(col) { return Object.values(await this.all(col)) }
  // Ganzen Eintrag ersetzen
  async set(col, id, doc) { return this.lock(col, id, async () => this.put(col, id, doc, await this.get(col, id).catch(() => null))) }
  // Lesen, ändern, schreiben in einem Zug. Solange wartet jeder andere Prozess, der denselben Eintrag schreiben will
  async change(col, id, fn) { return this.lock(col, id, async () => { const cur = await this.get(col, id); return this.put(col, id, await fn(cur ? structuredClone(cur) : null), cur) }) }
  // Nur geänderte Felder übernehmen (siehe app/merge.js). Was dabei ersetzt wird, obwohl es jemand anders gerade geschrieben hat, landet im Papierkorb
  async merge(col, id, c, { create = false, gentle = false } = {}) {
    for (const k of ['set', 'from']) if (!c?.[k] || typeof c[k] !== 'object' || Array.isArray(c[k])) throw new DataError('invalid_argument', 'Ungültige Änderung'); if (!Array.isArray(c.drop)) throw new DataError('invalid_argument', 'Ungültige Änderung');
    return this.lock(col, id, async () => {
      const cur = await this.get(col, id); if (!cur && !create) throw new DataError('not_found', 'Diesen Eintrag gibt es nicht mehr');
      const { doc, conflicts } = Merge.apply(cur || {}, c, gentle), out = Array.from(conflicts, x => ({ field: x.field, other: x.other }));
      if (cur && Merge.empty(Merge.diff(cur, doc))) return { doc: cur, conflicts: out };
      if (cur && out.length && !gentle) await write(path.join(this.dir, 'papierkorb', `${Date.now()}_${col}_${id}.fassung.json`), JSON.stringify(cur, null, 1));
      return { doc: await this.put(col, id, doc, cur), conflicts: out };
    });
  }
  // Schreibt und zählt die Versionsnummer v hoch. Nur innerhalb von lock aufrufen
  async put(col, id, doc, cur) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new DataError('invalid_argument', 'Ein Eintrag muss ein Objekt sein');
    const next = { ...doc, id, v: Math.max(Number(cur?.v) || 0, Number(doc.v) || 0) + 1 }, text = JSON.stringify(next, null, 1);
    if (text.length > 1024 * 1024) throw new DataError('invalid_argument', 'Der Eintrag ist zu groß');
    if (this.log) await this.note(col, id, cur, next);
    await write(this.file(col, id), text); if (!cur) { await this.undrop(col, id); if (col === 'posts') await this.medien.restored(id, usesOf(next)) } return next;
  }
  // Sperre pro Eintrag, gilt auch zwischen Oberfläche und MCP-Server. Eine liegengebliebene Sperre verfällt nach 10 Sekunden
  async lock(col, id, fn) {
    this.file(col, id); const f = path.join(this.dir, '.sperren', `${col}_${id}`.toLowerCase());
    for (let i = 0; ; i++) {
      try { await (await fs.open(f, 'wx')).close(); break } catch (e) {
        if (!['EEXIST', 'EPERM', 'EBUSY', 'EACCES'].includes(e.code) || i > 1500) throw e;
        const st = await fs.stat(f).catch(() => null); if (st && Date.now() - st.mtimeMs > 10000) await fs.rm(f, { force: true }).catch(() => {}); else await wait(5 + Math.random() * 10);
      }
    }
    try { return await fn() } finally { await retry(() => fs.rm(f, { force: true })).catch(() => {}) }
  }
  // Arbeitet Claude in der App, merkt sich das Protokoll den Stand davor. Daraus wird „Rückgängig“
  async note(c, id, before, after) { await fs.appendFile(this.log, JSON.stringify({ c, id, before: before || null, after }) + '\n') }
  // Gelöschtes landet im Papierkorb und wird nach 30 Tagen beim Start entfernt
  async del(col, id) {
    await this.lock(col, id, () => this.drop(col, id));
  }
  // Nur innerhalb von lock aufrufen
  async drop(col, id) { const was = col === 'posts' && await this.get(col, id).catch(() => null); try { await retry(() => fs.rename(this.file(col, id), path.join(this.dir, 'papierkorb', `${Date.now()}_${col}_${id}.json`))) } catch (e) { if (e.code !== 'ENOENT') throw e; return } if (col === 'posts') await this.medien.dropped(id, usesOf(was)) }
  // Hat jemand den Eintrag gelöscht, oder fehlt nur die Datei? Der Abgleich gibt nur echtes Löschen an andere Geräte weiter
  async dropped(col, id) { return !!await this.trash(col, id) }
  // Der Eintrag ist wieder da: das frühere Löschen gilt nicht mehr. Die Kopien bleiben als alte Fassungen liegen
  async undrop(col, id) { const dir = path.join(this.dir, 'papierkorb'), end = `_${col}_${id}`; for (const f of await fs.readdir(dir)) if (/^\d+_/.test(f) && f.slice(f.indexOf('_')) === end + '.json') await retry(() => fs.rename(path.join(dir, f), path.join(dir, f.slice(0, -5) + '.fassung.json'))).catch(() => {}) }
  // Die jüngste gelöschte Fassung aus dem Papierkorb
  async trash(col, id) { const f = (await fs.readdir(path.join(this.dir, 'papierkorb'))).filter(f => /^\d+_/.test(f) && f.slice(f.indexOf('_') + 1) === `${col}_${id}.json`).sort().at(-1); return f ? { at: Number(f.split('_')[0]), file: path.join(this.dir, 'papierkorb', f) } : null }
  async dump() { const d = { contentos: 2, am: new Date().toISOString() }; const broken = []; for (const c of COLS) d[c] = Object.values(await this.all(c, broken)); if (broken.length) d.fehlt = broken; return d }
  async broken() { return (await this.dump()).fehlt || [] }

  /* ---- Verlauf: täglicher Gesamtstand ---- */
  async snapshot(name = day()) {
    const d = await this.dump(); if (!d.projects.length && !d.posts.length) return null;
    const f = name + '.json'; await write(path.join(this.dir, 'verlauf', f), JSON.stringify(d)); await this.images('assets', 'verlauf/bilder'); return f;
  }
  // Bilder ändern sich nie, deshalb genügt eine Kopie für alle Tage
  async images(from, to) {
    const have = new Set(await fs.readdir(path.join(this.dir, to)));
    for (const f of await fs.readdir(path.join(this.dir, from))) if (/\.(png|jpg|webp|svg)$/.test(f) && !have.has(f)) await fs.copyFile(path.join(this.dir, from, f), path.join(this.dir, to, f)).catch(e => console.error(`Bild nicht gesichert: ${f} (${e.code})`));
  }
  async daily() {
    const files = (await fs.readdir(path.join(this.dir, 'verlauf'))).filter(f => f.endsWith('.json')).sort();
    if (!files.includes(day() + '.json')) await this.snapshot();
    for (const f of files.slice(0, Math.max(0, files.length - 30))) await fs.rm(path.join(this.dir, 'verlauf', f)).catch(() => {});
    const old = Date.now() - 30 * 864e5; for (const f of await fs.readdir(path.join(this.dir, 'papierkorb'))) if (Number(f.split('_')[0]) < old) await fs.rm(path.join(this.dir, 'papierkorb', f), { recursive: true }).catch(() => {});
    await this.medien.tidy();
  }
  async history() {
    const out = []; for (const f of (await fs.readdir(path.join(this.dir, 'verlauf'))).filter(f => f.endsWith('.json')).sort().reverse()) try { const d = JSON.parse(await fs.readFile(path.join(this.dir, 'verlauf', f), 'utf8')); out.push({ file: f, label: new Date(d.am).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) + (f.includes('_konto') ? ' (vor dem Verbinden mit dem Konto)' : f.includes('_') ? ' (vor dem Zurückholen)' : ''), posts: d.posts.length, fehlt: d.fehlt?.length || 0 }) } catch {}
    return out;
  }
  async restore(file) {
    if (!/^[\w-]+\.json$/.test(file)) throw new DataError('invalid_argument', 'Ungültiger Stand');
    const d = JSON.parse(await fs.readFile(path.join(this.dir, 'verlauf', file), 'utf8')); if (!d.contentos) throw new DataError('invalid_argument', 'Kein ContentOS-Stand');
    await this.snapshot(`${day()}_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}`);
    for (const c of COLS) { const keep = new Set((d[c] || []).map(x => x.id)); for (const id of Object.keys(await this.all(c))) if (!keep.has(id)) await this.del(c, id); for (const x of d[c] || []) await this.set(c, x.id, x) }
    await this.images('verlauf/bilder', 'assets');
  }

  /* ---- Änderungen melden, auch wenn ein anderer Prozess schreibt ---- */
  watch(cb) {
    const sig = {}, scan = c => { try { return readdirSync(path.join(this.dir, c)).length } catch { return -1 } }, timers = {}, fires = {}, ws = [];
    for (const c of COLS) {
      let ids = new Set(), all = false; const fire = f => { if (f) ids.add(String(f).slice(0, -5)); else all = true; clearTimeout(timers[c]); timers[c] = setTimeout(() => { const l = all || ids.size > 40 ? null : [...ids]; ids = new Set(); all = false; sig[c] = scan(c); cb(c, l) }, 60) };
      sig[c] = scan(c); fires[c] = fire;
      try { ws.push(watch(path.join(this.dir, c), (_, f) => { if (!f || String(f).endsWith('.json')) fire(f) })) } catch { /* Netzlaufwerke melden oft nichts, dann hilft die Zählung unten */ }
    }
    const iv = setInterval(() => { for (const c of COLS) { const n = scan(c); if (n !== sig[c]) { sig[c] = n; fires[c]() } } }, 3000); iv.unref();
    return () => { ws.forEach(w => w.close()); clearInterval(iv) };
  }
}
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
// Unter Windows sperren Virenscanner, Editoren oder Obsidian Dateien oft für einen Moment (EPERM, EBUSY). Dann kurz warten und noch einmal.
export async function retry(fn) { for (let i = 0; ; i++) try { return await fn() } catch (e) { if (i >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await wait(40 * 2 ** i) } }
export async function write(file, text) {
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`; await fs.writeFile(tmp, text);
  try { await retry(() => fs.rename(tmp, file)) } catch (e) { try { await fs.writeFile(file, text) } finally { await fs.rm(tmp, { force: true }).catch(() => {}) } }
}
