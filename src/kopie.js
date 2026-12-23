// Zweite Kopie: legt Inhalte, Bilder, Aufnahmen und fertige Videos in einen Ordner, den der Nutzer wählt.
// Gedacht für eine externe Festplatte oder einen Ordner, den OneDrive, iCloud, Dropbox oder Google Drive hochladen. So überstehen sie eine kaputte Festplatte.
//
//   <Ordner>/ContentOS-Sicherung/<Computer-Kennung>/kopie.json   Merkzettel: von welchem Computer, wann zuletzt
//                                                 /staende/      ein Stand pro Tag, 30 Tage lang
//                                                 /bilder/       Bilder
//                                                 /aufnahmen/    wie im Datenordner
//
// Grundregel: Hier verschwindet nichts sofort. Was es im Datenordner nicht mehr gibt, bleibt in der Kopie noch 30 Tage.
import fs from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { COLS, DataError, okId, retry, write } from './store.js';
import { usesOf } from './medien.js';
import { privateFile, readPrivate, writePrivate } from './cloud.js';

const BOX = 'ContentOS-Sicherung', KEEP = 30, DAY = 864e5, SPARE = 200e6, PIC = /^[\w-]+\.(png|jpg|webp|svg)$/, FILM = /^[a-z0-9]+\.(mp4|mov|webm|m4a|ogg|mp3|wav|flac|aac|bin)$/;
const day = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` };
const json = async f => { try { return JSON.parse(await fs.readFile(f, 'utf8')) } catch { return null } };
const list = d => fs.readdir(d).catch(() => []), isDir = p => { try { return statSync(p).isDirectory() } catch { return false } };
// Ein getrenntes Netzlaufwerk antwortet unter Windows oft erst nach vielen Sekunden. So lange wartet niemand
const there = p => Promise.race([fs.stat(p).then(s => s.isDirectory(), () => false), new Promise(r => setTimeout(r, 1500, false).unref())]), first = async L => { for (const p of L) if (await there(p)) return p };
const inside = (a, b) => { const r = path.relative(a, b); return !r || (!r.startsWith('..') && !path.isAbsolute(r)) };
// Fehler beim Schreiben in Worte fassen, die die Oberfläche versteht
const why = e => e.code === 'ENOSPC' || e.code === 'EDQUOT' || e.code === 'voll' ? 'voll' : ['EACCES', 'EPERM', 'EROFS'].includes(e.code) ? 'rechte' : e.code === 'weg' ? 'weg' : 'fehler';

// Ordner, die sich anbieten: Cloud-Ordner und angeschlossene Laufwerke
export async function places(home = os.homedir(), platform = process.platform, env = process.env) {
  const out = [], add = async (name, p, cloud) => { if (p && await there(p) && !out.some(o => o.path === p)) out.push({ name, path: p, cloud: !!cloud }) };
  if (platform === 'win32') {
    await add('OneDrive', env.OneDriveConsumer || env.OneDrive, true); await add('OneDrive (Arbeit)', env.OneDriveCommercial, true); await add('iCloud Drive', path.join(home, 'iCloudDrive'), true); await add('Dropbox', path.join(home, 'Dropbox'), true);
    const own = path.parse(home).root.toUpperCase(); const drives = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => `${c}:\\`).filter(d => d !== own), on = await Promise.all(drives.map(there));
    for (const drive of drives.filter((_, i) => on[i])) { const g = await first(['Meine Ablage', 'My Drive'].map(n => path.join(drive, n))); g ? await add('Google Drive', g, true) : await add(`Laufwerk ${drive[0]}:`, drive) }
  } else {
    if (platform === 'darwin') {
      await add('iCloud Drive', path.join(home, 'Library/Mobile Documents/com~apple~CloudDocs'), true);
      const cs = path.join(home, 'Library/CloudStorage'); for (const d of await list(cs)) { const p = path.join(cs, d), n = d.replace(/-.*/, '').replace('GoogleDrive', 'Google Drive'); if (/^(OneDrive|GoogleDrive|Dropbox)/.test(d)) await add(n, await first(['Meine Ablage', 'My Drive'].map(x => path.join(p, x))) || p, true) }
      for (const v of await list('/Volumes')) { const p = path.join('/Volumes', v); try { if (statSync(p).dev !== statSync('/').dev) await add(v, p) } catch {} }
    } else for (const base of [`/media/${env.USER || ''}`, `/run/media/${env.USER || ''}`]) for (const v of await list(base)) await add(v, path.join(base, v));
    await add('Dropbox', path.join(home, 'Dropbox'), true);
  }
  return out;
}

export class Kopie {
  constructor(store, { host = os.hostname(), wait = 120000, keep = KEEP * DAY } = {}) {
    Object.assign(this, { store, wait, keep, host: String(host).slice(0, 60) }); this.file = privateFile('kopie', store.dir);
    this.running = null; this.stop = false; this.on = () => {}; this.step = null; this.timer = null;
  }
  conf() { return readPrivate(this.file) }
  // Nach einer Aufnahme bald kopieren, nach Text erst später, sonst lädt ein Cloud-Ordner beim Schreiben ständig hoch
  touch(soon) { const ms = soon ? this.wait : this.wait * 8, at = Date.now() + ms; if (this.stop || (this.timer && this.due <= at)) return; clearTimeout(this.timer); this.due = at; this.timer = setTimeout(() => { this.timer = null; this.run().catch(() => {}) }, ms); this.timer.unref() }
  // Den Fortschritt höchstens zweimal pro Sekunde melden
  tell() { if (Date.now() - (this.told || 0) > 500) { this.told = Date.now(); this.on() } }
  start() { this.first = setTimeout(() => this.run().catch(() => {}), Math.min(this.wait, 30000)); this.first.unref(); this.hour = setInterval(() => this.run().catch(() => {}), 36e5); this.hour.unref() }
  end() { this.stop = true; clearTimeout(this.first); clearTimeout(this.timer); clearInterval(this.hour) }

  async status() {
    const c = await this.conf(); if (!c?.ort) return { an: false };
    return { an: true, ort: c.ort, zuletzt: c.zuletzt || 0, seit: c.seit, menge: c.menge || 0, problem: c.problem || '', braucht: c.braucht || 0, laeuft: !!this.running, schritt: this.step };
  }
  // Was kommt zusammen, und wie viel Platz ist dort? Vor dem Einschalten anzeigen
  async offer() { const need = await this.size(), out = []; for (const o of await places()) out.push({ ...o, frei: await this.room(o.path), kopien: (await this.found(o.path)).length, gleich: this.same(o.path) }); return { menge: need, orte: out } }
  async size() { return (await this.store.medien.sizes(this.store.medien.dir)) + (await this.store.medien.sizes(path.join(this.store.dir, 'assets'))) }
  async room(p) { try { const s = await fs.statfs(p); return s.bavail * s.bsize } catch { return null } }
  same(p) { try { return statSync(p).dev === statSync(this.store.dir).dev } catch { return false } }
  check(ort) {
    const p = typeof ort === 'string' && ort.trim(); if (!p || !path.isAbsolute(p)) throw new DataError('kopie_pfad', 'Kein vollständiger Pfad'); if (!isDir(p)) throw new DataError('kopie_fehlt', 'Den Ordner gibt es nicht');
    const full = path.resolve(p); if (inside(this.store.dir, full)) throw new DataError('kopie_innen', 'Der Ordner liegt im Datenordner'); return full;
  }
  async choose(ort) {
    const full = this.check(ort), old = await this.conf(); await this.pause();
    // Dieselbe Kennung wie vorher, damit eine alte Kopie von diesem Computer weiterläuft
    const id = old?.id || `${this.host.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'Computer'}-${randomBytes(2).toString('hex')}`, box = path.join(full, BOX, id);
    try { await fs.mkdir(box, { recursive: true }); if (!await json(path.join(box, 'kopie.json'))) await write(path.join(box, 'kopie.json'), JSON.stringify({ contentos: 1, id, computer: this.host, zuletzt: 0 })) } catch (e) { throw new DataError('kopie_' + why(e), e.message) }
    await writePrivate(this.file, { id, ort: full, seit: Date.now() }); this.stop = false; this.run().catch(() => {}); return this.status();
  }
  // Ausschalten: Die Kopie selbst bleibt liegen. Die Kennung auch, falls man sie wieder einschaltet
  async off() { await this.pause(); const c = await this.conf(); if (c) await writePrivate(this.file, { id: c.id }); this.stop = false; return this.status() }
  async pause() { this.stop = true; await this.running?.catch(() => {}); clearTimeout(this.timer); this.timer = null; this.stop = false }

  run() { return this.running ||= this.once().finally(() => { this.running = null; this.step = null; this.on() }) }
  async once() {
    const c = await this.conf(); if (!c?.ort || this.stop) return; const box = path.join(c.ort, BOX, c.id);
    try {
      // Fehlt der Merkzettel, ist die Festplatte nicht angeschlossen. Dann nichts anlegen, sonst landet die Kopie am falschen Ort
      const mark = await json(path.join(box, 'kopie.json')); if (mark?.id !== c.id) throw Object.assign(Error('Ordner nicht da'), { code: 'weg' });
      this.step = { fertig: 0, von: 0 }; this.on();
      const done = await this.copy(box, mark); if (!done) return;
      const now = Date.now(); await write(path.join(box, 'kopie.json'), JSON.stringify({ ...mark, computer: this.host, zuletzt: now }));
      Object.assign(c, { zuletzt: now, menge: done.menge }); delete c.problem; delete c.braucht;
    } catch (e) { if (why(e) === 'fehler') console.error(`Zweite Kopie: ${e.message}`); c.problem = why(e); c.braucht = e.braucht || 0 }
    // Wurde inzwischen ein anderer Ordner gewählt, gilt der
    const now = await this.conf(); if (now?.ort === c.ort) await writePrivate(this.file, c);
  }
  async copy(box, mark) {
    const s = this.store, d = n => path.join(box, n); for (const n of ['staende', 'bilder', 'aufnahmen']) await fs.mkdir(d(n), { recursive: true });
    // 1. Texte, Schnitte und Zahlen. Ein leerer Datenordner überschreibt nie einen guten Stand
    const dump = await s.dump(); if (dump.projects.length || dump.posts.length) await write(d(`staende/${day()}.json`), JSON.stringify(dump));
    const old = (await list(d('staende'))).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort(); for (const f of old.slice(0, Math.max(0, old.length - KEEP))) await fs.rm(d('staende/' + f), { force: true });
    // 2. Was fehlt dort? Dateien ändern sich nie, deshalb genügt der Vergleich der Größe
    const jobs = [], want = new Set(), plan = async (rel, from) => {
      const st = await fs.stat(from).catch(() => null); if (!st?.isFile()) return; want.add(rel); const to = d(rel), have = await fs.stat(to).catch(() => null);
      // iCloud lagert Dateien auf älteren Macs aus und lässt nur „.name.icloud“ liegen
      if (have?.size === st.size || (!have && existsSync(path.join(path.dirname(to), `.${path.basename(to)}.icloud`)))) return; jobs.push({ from, to, size: st.size, more: st.size - (have?.size || 0) });
    };
    for (const f of await list(path.join(s.dir, 'assets'))) if (PIC.test(f)) await plan('bilder/' + f, path.join(s.dir, 'assets', f));
    const lists = []; let menge = 0;
    for (const id of await list(s.medien.dir)) {
      if (!okId(id)) continue; const from = path.join(s.medien.dir, id), L = await json(path.join(from, 'liste.json')); if (!L) continue; const live = L.offen?.file; delete L.offen;
      for (const f of await list(from)) if (FILM.test(f) && f !== live) await plan(`aufnahmen/${id}/${f}`, path.join(from, f));
      want.add(`aufnahmen/${id}/liste.json`); lists.push([d(`aufnahmen/${id}`), JSON.stringify(L, null, 1)]);
    }
    const need = jobs.reduce((n, j) => n + j.more, 0), free = await this.room(box);
    // Lieber gar nicht erst anfangen, als die Festplatte randvoll zu schreiben
    if (free !== null && need > 0 && need + Math.min(SPARE, free * .02) > free) throw Object.assign(Error('Zu wenig Platz'), { code: 'voll', braucht: need - free });
    this.step = { fertig: 0, von: jobs.reduce((n, j) => n + j.size, 0) };
    for (const j of jobs) {
      if (this.stop) return null; await fs.mkdir(path.dirname(j.to), { recursive: true }); const tmp = j.to + '.teil';
      try { await fs.copyFile(j.from, tmp); if ((await fs.stat(tmp)).size !== j.size) throw Error('Unvollständig kopiert: ' + path.basename(j.to)); await retry(() => fs.rename(tmp, j.to)) }
      // Zwischendurch verworfen: kommt beim nächsten Mal dran
      catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); if (e.code === 'ENOENT' && !existsSync(j.from)) continue; throw e }
      this.step.fertig += j.size; this.tell();
    }
    for (const [dir, text] of lists) { const f = path.join(dir, 'liste.json'); if (await fs.readFile(f, 'utf8').catch(() => '') !== text) { await fs.mkdir(dir, { recursive: true }); await write(f, text) } }
    // 3. Was es hier nicht mehr gibt: merken, seit wann, und erst nach 30 Tagen entfernen
    const gone = {}, was = mark.weg || {}, now = Date.now(), look = async (rel, ok) => { for (const f of await list(d(rel))) { const r = `${rel}/${f}`; if (f.endsWith('.teil')) { await fs.rm(d(r), { force: true }); continue } if (!ok.test(f)) continue; const st = await fs.stat(d(r)).catch(() => null); if (want.has(r)) { menge += st?.size || 0; continue } gone[r] = was[r] || now } };
    await look('bilder', PIC); for (const id of await list(d('aufnahmen'))) if (okId(id)) { await look('aufnahmen/' + id, FILM); if (!want.has(`aufnahmen/${id}/liste.json`) && existsSync(d(`aufnahmen/${id}/liste.json`))) gone[`aufnahmen/${id}/liste.json`] = was[`aufnahmen/${id}/liste.json`] || now }
    for (const [r, t] of Object.entries(gone)) if (now - t >= this.keep) { await fs.rm(d(r), { force: true }); delete gone[r]; if (r.startsWith('aufnahmen/')) await fs.rmdir(path.dirname(d(r))).catch(() => {}) }
    mark.weg = gone; return { menge };
  }

  /* ---- Zurückholen, zum Beispiel auf einem neuen Computer ---- */
  async found(ort) {
    const out = []; for (const id of await list(path.join(ort, BOX))) { const box = path.join(ort, BOX, id), m = okId(id) && await json(path.join(box, 'kopie.json')); if (!m?.contentos) continue; const last = (await list(path.join(box, 'staende'))).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().at(-1); if (last) out.push({ id, ort, computer: String(m.computer || id), zuletzt: Number(m.zuletzt) || 0, stand: last }) }
    return out.sort((a, b) => b.zuletzt - a.zuletzt);
  }
  async search(ort) { const all = []; for (const p of ort ? [this.check(ort)] : (await places()).map(o => o.path)) all.push(...await this.found(p)); return all }
  // Ergänzt, was hier fehlt. Vorhandenes bleibt, wie es ist
  async back(ort, id) {
    const f = (await this.found(this.check(ort))).find(k => k.id === id); if (!f) throw new DataError('not_found', 'Diese Kopie gibt es nicht'); const box = path.join(f.ort, BOX, id), s = this.store, d = await json(path.join(box, 'staende', f.stand)); if (!d?.contentos) throw new DataError('kopie_kaputt', 'Der Stand lässt sich nicht lesen');
    let neu = 0, videos = 0, fehlt = 0; const take = async (from, to) => { const tmp = to + '.tmp'; try { await fs.copyFile(from, tmp); await retry(() => fs.rename(tmp, to)); return true } catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); if (e.code === 'ENOSPC') throw e; fehlt++; return false } };
    for (const n of await list(path.join(box, 'bilder'))) if (PIC.test(n) && !existsSync(path.join(s.dir, 'assets', n))) await take(path.join(box, 'bilder', n), path.join(s.dir, 'assets', n));
    // Aufnahmen vor den Posts, damit sie beim Erscheinen schon da sind. Die Liste kommt zuletzt, erst dann gilt eine Aufnahme als vollständig
    const need = new Set(d.posts.flatMap(p => [p.id, ...usesOf(p)]).filter(okId));
    for (const p of need) {
      const from = path.join(box, 'aufnahmen', p), to = path.join(s.medien.dir, p), L = await json(path.join(from, 'liste.json')); if (!L || existsSync(path.join(to, 'liste.json'))) continue;
      await fs.mkdir(to, { recursive: true }); const good = async x => x && FILM.test(x.file || '') && (existsSync(path.join(to, x.file)) || await take(path.join(from, x.file), path.join(to, x.file))), out = {};
      for (const [k, x] of Object.entries(L.takes || {})) if (await good(x)) { (out.takes ??= {})[k] = x; videos++ } for (const k of ['stimme', 'fertig']) if (await good(L[k])) { out[k] = L[k]; if (k === 'fertig') videos++ }
      for (const [k, x] of Object.entries(L.zusatz || {})) if (await good(x)) (out.zusatz ??= {})[k] = x;
      if (Object.keys(out).length) await write(path.join(to, 'liste.json'), JSON.stringify(out, null, 1));
    }
    for (const c of COLS) for (const x of d[c] || []) if (okId(x?.id)) if (!await s.get(c, x.id).catch(() => true)) { await s.change(c, x.id, cur => cur || x); neu++ }
    return { neu, videos, fehlt };
  }
}
