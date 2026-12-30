// Aufnahmen und fertige Videos als Dateien: aufnahmen/<Post>/ mit einer Liste (liste.json), was wozu gehört.
// Dateien ändern sich nach dem Aufnehmen nie. Was die Liste nicht mehr nennt, wandert in den Papierkorb und kommt bei „Rückgängig“ von dort zurück.
import fs from 'node:fs/promises';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { randomBytes } from 'node:crypto';
import { DataError, okId, retry, write } from './store.js';

const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/x-m4v': 'mp4', 'video/webm': 'webm', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/aac': 'aac', 'audio/x-m4a': 'm4a' }, TYPE = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4a: 'audio/mp4', ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', aac: 'audio/aac', bin: 'application/octet-stream' };
const FILE = /^[a-z0-9]+\.(mp4|mov|webm|m4a|ogg|mp3|wav|flac|aac|bin)$/, DAY = 864e5;
const bad = m => { throw new DataError('invalid_argument', m) };
const plainType = t => String(t || '').split(';')[0].trim();
export const typeOf = f => TYPE[f.split('.').at(-1)];

// Alle Dateien einer Liste. zusatz sind eigene Clips, die im Schnitt über der Stimme liegen, und Musik
const files = l => [...Object.values(l.takes || {}), ...Object.values(l.zusatz || {}), l.stimme, l.fertig, l.offen].filter(Boolean).map(x => x.file);
// Aus welchen anderen Posts ein Post Dateien benutzt
export const usesOf = p => [p?.edit?.from, p?.film?.mus?.p, ...[p?.edit, ...(p?.cutv || []).map(v => v.edit)].flatMap(e => [e?.mus?.p, e?.E?.lut?.p, ...[...(e?.br || []), ...(e?.more || [])].map(b => b.p)])].filter(Boolean);

export class Medien {
  constructor(dir) { this.dir = path.join(dir, 'aufnahmen'); this.bin = path.join(dir, 'papierkorb'); this.posts = path.join(dir, 'posts'); this.turns = new Map(); mkdirSync(this.dir, { recursive: true }) }
  at(id, file) { if (!okId(id)) bad('Ungültige Kennung'); if (file !== undefined && !FILE.test(file)) bad('Ungültiger Dateiname'); return path.join(this.dir, id, file || '') }
  // Änderungen an der Liste eines Posts laufen nacheinander
  turn(id, fn) { const p = (this.turns.get(id) || Promise.resolve()).then(fn, fn), q = p.catch(() => {}).then(() => { if (this.turns.get(id) === q) this.turns.delete(id) }); this.turns.set(id, q); return p }
  async read(id) { try { return JSON.parse(await fs.readFile(path.join(this.at(id), 'liste.json'), 'utf8')) } catch (e) { if (e.code === 'ENOENT') return {}; throw e } }
  async save(id, list) { await fs.mkdir(this.at(id), { recursive: true }); await write(path.join(this.at(id), 'liste.json'), JSON.stringify(list, null, 1)) }

  // Stand für die Oberfläche. ruht: so lange kam bei einer laufenden Aufnahme nichts mehr an
  async get(id) {
    const L = await this.read(id), st = L.offen && await fs.stat(this.at(id, L.offen.file)).catch(() => null);
    if (L.offen) { if (st?.size) Object.assign(L.offen, { ruht: Date.now() - st.mtimeMs, len: Math.max(.5, (st.mtimeMs - L.offen.seit) / 1000) }); else delete L.offen }
    return L;
  }
  // Neue Datei. Mit teil wird daraus eine laufende Aufnahme, die Stück für Stück wächst
  // als: fester Name für eine Datei, die auf diesem Gerät fehlt. Vorhandenes wird nie überschrieben
  async add(id, req, type, teil, als) {
    const file = als || Date.now().toString(36) + randomBytes(4).toString('hex') + '.' + (EXT[plainType(type)] || 'bin'), f = this.at(id, file); await fs.mkdir(this.at(id), { recursive: true });
    try { await pipeline(req, createWriteStream(f, { flags: 'wx' })) } catch (e) { if (e.code === 'EEXIST') bad('Die Datei gibt es schon'); await fs.rm(f, { force: true }).catch(() => {}); throw e }
    if (teil !== undefined) await this.turn(id, async () => { const L = await this.read(id), old = L.offen; L.offen = { file, teil, seit: Date.now() }; await this.save(id, L); if (old) await this.away(id, old.file) });
    return { file, size: (await fs.stat(f)).size };
  }
  // Nächstes Stück einer laufenden Aufnahme. at muss zur Länge passen, damit nichts doppelt oder in falscher Reihenfolge ankommt
  async grow(id, file, at, req) {
    const f = this.at(id, file), st = await fs.stat(f); if (st.size !== at) bad('Falsche Stelle');
    await pipeline(req, createWriteStream(f, { flags: 'a' })); return { size: (await fs.stat(f)).size };
  }
  // Setzt, was zu einem Post gehört: takes, stimme, fertig, zusatz. Nur die genannten Angaben ändern sich
  async set(id, q) {
    const one = async x => { if (!x || typeof x !== 'object') bad('Ungültige Angabe'); await this.back(id, x.file); const st = await fs.stat(this.at(id, x.file)).catch(() => null); if (!st) throw new DataError('fehlt', x.file); return { file: x.file, size: st.size, ...(x.len > 0 ? { len: Number(x.len) } : {}), ...(x.name ? { name: String(x.name).slice(0, 200) } : {}) } };
    return this.turn(id, async () => {
      const L = await this.read(id), next = { ...L };
      if ('takes' in q) { next.takes = {}; for (const [k, x] of Object.entries(q.takes || {})) { if (!/^\d{1,3}$/.test(k)) bad('Ungültiger Teil'); next.takes[k] = await one(x);
        // Lief der Bildschirm mit, liegt er bei den Clips. Fehlt er, gilt die Aufnahme trotzdem
        if (x.schirm && FILE.test(x.schirm.file)) try { const f = await one({ ...x.schirm, name: 'Bildschirm' }); next.zusatz = { ...next.zusatz, [f.file]: f }; next.takes[k].schirm = { file: f.file, len: f.len } } catch (e) { if (e.code !== 'fehlt') throw e } } delete next.offen }
      for (const k of ['stimme', 'fertig']) if (k in q) { if (q[k]) next[k] = await one(q[k]); else delete next[k] }
      // Zusätzliche Clips kommen einzeln dazu oder gehen einzeln weg
      if ('zusatz' in q) { next.zusatz = { ...next.zusatz }; for (const [k, x] of Object.entries(q.zusatz || {})) { if (!FILE.test(k)) bad('Ungültiger Dateiname'); if (x) next.zusatz[k] = await one({ ...x, file: k }); else delete next.zusatz[k] } }
      const keep = new Set(files(next)); if (!keep.size && !files(L).length) return next;
      await this.save(id, next);
      // Ein ersetztes fertiges Video liegt noch in den Downloads und lässt sich neu speichern. Alles andere kommt in den Papierkorb
      for (const f of new Set(files(L))) if (!keep.has(f)) { if (f === L.fertig?.file) await fs.rm(this.at(id, f), { force: true }).catch(() => {}); else await this.away(id, f) }
      return next;
    });
  }
  async away(id, file) { await retry(() => fs.rename(this.at(id, file), path.join(this.bin, `${Date.now()}_medien-datei_${id}_${file}`))).catch(e => { if (e.code !== 'ENOENT') console.error(`Nicht in den Papierkorb verschoben: ${file} (${e.code})`) }) }
  async found(name) { return (await fs.readdir(this.bin)).filter(f => /^\d+_/.test(f) && f.slice(f.indexOf('_') + 1) === name).sort().at(-1) }
  async back(id, file) { const to = this.at(id, file); if (existsSync(to)) return; const f = await this.found(`medien-datei_${id}_${file}`); if (f) { await fs.mkdir(this.at(id), { recursive: true }); await retry(() => fs.rename(path.join(this.bin, f), to)) } }

  /* ---- Der Post wurde gelöscht oder ist wieder da ---- */
  // Kurze Videos nutzen die Aufnahme ihres Originals (edit.from) und dessen Clips (edit.br). Beides bleibt, bis auch das letzte davon gelöscht ist
  async dropped(id, uses = []) {
    for (const x of new Set([id, ...uses])) {
      if (!x || !okId(x) || !existsSync(this.at(x)) || existsSync(path.join(this.posts, x + '.json')) || await this.used(x)) continue;
      await retry(() => fs.rename(this.at(x), path.join(this.bin, `${Date.now()}_medien_${x}`))).catch(e => { if (e.code !== 'ENOENT') console.error(`Aufnahmen bleiben liegen: ${x} (${e.code})`) });
    }
  }
  async restored(id, uses = []) { for (const x of new Set([id, ...uses])) { if (!x || !okId(x) || existsSync(this.at(x))) continue; const f = await this.found('medien_' + x); if (f) await retry(() => fs.rename(path.join(this.bin, f), this.at(x))).catch(e => console.error(`Aufnahmen nicht zurückgeholt: ${x} (${e.code})`)) } }
  // Im Zweifel gilt eine Aufnahme als gebraucht
  async used(id) { for (const f of await fs.readdir(this.posts)) if (f.endsWith('.json')) try { const t = await fs.readFile(path.join(this.posts, f), 'utf8'); if (t.includes(`"${id}"`) && usesOf(JSON.parse(t)).includes(id)) return true } catch (e) { if (e.code !== 'ENOENT') return true } return false }

  /* ---- Platz ---- */
  async sizes(dir) { let n = 0; for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) n += e.isDirectory() ? await this.sizes(path.join(dir, e.name)) : (await fs.stat(path.join(dir, e.name)).catch(() => null))?.size || 0; return n }
  async trashed() { return (await fs.readdir(this.bin)).filter(f => /^\d+_medien(-datei)?_/.test(f)) }
  async space() {
    let posts = 0, weg = 0; for (const id of await fs.readdir(this.dir)) if (okId(id) && (await fs.readdir(this.at(id)).catch(() => [])).some(f => FILE.test(f))) posts++;
    for (const f of await this.trashed()) { const p = path.join(this.bin, f), st = await fs.stat(p).catch(() => null); weg += st?.isDirectory() ? await this.sizes(p) : st?.size || 0 }
    return { ordner: this.dir, posts, belegt: await this.sizes(this.dir), papierkorb: weg };
  }
  async empty() { for (const f of await this.trashed()) await retry(() => fs.rm(path.join(this.bin, f), { recursive: true, force: true })) }
  // Reste abgebrochener Übertragungen, die in keiner Liste stehen
  async tidy() {
    for (const id of await fs.readdir(this.dir)) { if (!okId(id)) continue; const L = await this.read(id).catch(() => null); if (!L) continue; const keep = new Set(files(L));
      for (const f of await fs.readdir(this.at(id)).catch(() => [])) if (FILE.test(f) && !keep.has(f) && Date.now() - ((await fs.stat(this.at(id, f)).catch(() => null))?.mtimeMs ?? Date.now()) > 2 * DAY) await this.away(id, f) }
  }
}
