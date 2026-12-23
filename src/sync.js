// Abgleich zwischen Geräten über das eigene Supabase-Projekt.
//
// Für jeden Eintrag gibt es drei Fassungen: was hier liegt, was im Konto liegt und den letzten gemeinsamen Stand.
// Der gemeinsame Stand liegt im Datenordner unter .abgleich. Erst durch ihn ist klar, wer was geändert hat.
// Grundregeln: Im Zweifel bleibt etwas erhalten statt gelöscht. Haben zwei Geräte dasselbe Feld geändert, entscheidet der Mensch.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { COLS, DataError, write } from './store.js';
import { Merge } from './shared.js';
import { Cloud, CloudError, hash } from './cloud.js';

const IMAGE = /^[\w-]{1,120}\.(png|jpg|webp|svg)$/, PAGE = 500;
// Kennung und Versionsnummer gehören jedem Gerät selbst
const clean = d => { if (!d) return null; const { id, v, ...rest } = d; return rest };
const parts = k => [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)];
const pick = (o, k, from) => { if (from && from[k] !== undefined) o[k] = from[k]; else delete o[k] };
const images = d => [...new Set([...JSON.stringify(d || '').matchAll(/"([^"\\]{1,130}\.(?:png|jpg|webp|svg))"/g)].map(m => m[1]).filter(n => IMAGE.test(n)))];
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_konto-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` };

export class Sync {
  constructor(store, { cloud = new Cloud(store.dir), device = os.hostname(), wait = 2500 } = {}) {
    Object.assign(this, { store, cloud, device: String(device).slice(0, 80), wait, on: () => {}, busy: () => false });
    this.state = 'aus'; this.problem = null; this.last = null; this.first = null; this.account = null;
    this.dirty = new Set(); this.scan = true; this.conflicts = new Map(); this.stuck = new Map(); this.missing = new Set(); this.tries = 0;
  }

  /* ---- Gemerktes im Datenordner ---- */
  dir() { return path.join(this.store.dir, '.abgleich', hash(this.account.url + ' ' + this.account.uid)) }
  async read(f, other) { try { return JSON.parse(await fs.readFile(path.join(this.dir(), f), 'utf8')) } catch { return other } }
  async keep() { await write(path.join(this.dir(), 'stand.json'), JSON.stringify({ ...this.mark, images: [...this.sent], missed: [...this.missed] })) }
  async known(col, id) { return this.read(`${col}_${id}.json`, null) }
  async learn(col, id, rec) { await write(path.join(this.dir(), `${col}_${id}.json`), JSON.stringify(rec)) }
  async open(a) {
    this.account = a; await fs.mkdir(this.dir(), { recursive: true });
    const m = await this.read('stand.json', {}); this.sent = new Set(m.images || []); this.missed = new Set(m.missed || []);
    this.mark = { email: a.email, cursor: Number(m.cursor) || 0, epoch: m.epoch || null, started: !!m.started };
    this.scan = true; this.conflicts.clear(); this.stuck.clear();
  }
  // Die Datenbank wurde neu angelegt oder geleert: ohne gemeinsamen Stand weitermachen, dann wird nichts gelöscht
  async reset() {
    for (const f of await fs.readdir(this.dir())) if (f !== 'stand.json') await fs.rm(path.join(this.dir(), f), { force: true });
    Object.assign(this.mark, { cursor: 0, epoch: null }); this.sent.clear(); this.missed.clear(); this.conflicts.clear(); this.scan = true; await this.keep();
  }

  /* ---- Ein Eintrag: drei Fassungen zusammenführen ---- */
  // row: Fassung aus dem Konto, falls gerade geholt. Liefert, was hochzuladen ist, oder null
  async settle(col, id, row) {
    const key = `${col}/${id}`, job = await this.store.lock(col, id, async () => {
      const rec = await this.known(col, id), raw = await this.store.get(col, id), here = clean(raw), was = rec?.doc ?? null, rev = row ? row.rev : rec?.rev ?? 0, there = row ? row.doc : rec ? rec.there ?? rec.doc : null, by = (row ? row.device : rec?.by) || '';
      const put = d => this.store.put(col, id, d, raw), up = doc => ({ col, id, rev, doc }), done = d => this.learn(col, id, { rev, doc: d });
      if (!row && !raw && !was) return null;
      this.conflicts.delete(key);
      if (!raw) {
        // Hier gelöscht und dort seitdem unverändert: weitergeben. Fehlt nur die Datei, kommt sie zurück. Wurde dort weitergearbeitet, auch
        if (there && was && Merge.like(there, was) && await this.store.dropped(col, id)) { if (row) await done(there); return up(null) }
        if (there) await put(there);
        await done(there); return null;
      }
      if (!there) {
        // Dort gelöscht, hier seitdem unverändert: auch hier in den Papierkorb. Wurde hier weitergearbeitet, bleibt der Eintrag und kommt zurück
        if (was && Merge.like(here, was)) { await this.store.drop(col, id); await done(null); return null }
        if (rev) await done(null); return up(here);
      }
      const { doc, conflicts } = Merge.three(was || {}, here, there);
      if (!Merge.like(doc, here)) await put(doc);
      const base = { ...there }, out = { ...doc };
      for (const c of conflicts) { pick(base, c.field, was); pick(out, c.field, there) }
      if (conflicts.length) this.conflicts.set(key, { col, id, rev, by, fields: conflicts });
      if (row || !Merge.like(base, was)) await this.learn(col, id, { rev, doc: base, ...(conflicts.length ? { there, by } : {}) });
      return Merge.like(out, there) ? null : { ...up(out), held: conflicts.map(c => c.field) };
    });
    return job;
  }
  // Nach dem Hochladen gilt das Hochgeladene als gemeinsamer Stand
  async agreed(job, rev) {
    await this.store.lock(job.col, job.id, async () => {
      const rec = await this.known(job.col, job.id), base = job.doc && { ...job.doc }; for (const f of job.held || []) pick(base, f, rec?.doc);
      await this.learn(job.col, job.id, { rev, doc: base, ...(job.held?.length ? { there: job.doc, by: rec?.by } : {}) });
    });
    const c = this.conflicts.get(`${job.col}/${job.id}`); if (c) c.rev = rev;
    this.stuck.delete(`${job.col}/${job.id}`);
  }
  async fetch(col, ids) { return (await this.cloud.docs(col, ids)).map(r => { const doc = r.doc === null ? null : JSON.parse(r.doc); if (doc !== null && (typeof doc !== 'object' || Array.isArray(doc))) throw new DataError('invalid_argument', 'Ungültiger Eintrag im Konto'); return { ...r, doc } }) }
  async push(job) {
    for (let i = 0; job && i < 6; i++) {
      const text = job.doc && JSON.stringify(job.doc); let rev;
      if (job.rev) rev = (await this.cloud.update(job.col, job.id, job.rev, { doc: text, device: this.device }))?.rev;
      else rev = (await this.cloud.insert([{ col: job.col, id: job.id, doc: text, device: this.device }]))[0]?.rev;
      if (rev) { await this.agreed(job, rev); return true }
      // Ein anderes Gerät war schneller: dessen Fassung holen und neu zusammenführen
      const [row] = await this.fetch(job.col, [job.id]);
      if (!row) await this.store.lock(job.col, job.id, () => fs.rm(path.join(this.dir(), `${job.col}_${job.id}.json`), { force: true }));
      job = await this.settle(job.col, job.id, row);
    }
    if (job) throw new CloudError('busy'); return false;
  }

  /* ---- Eine Runde: holen, dann hochladen ---- */
  async pull() {
    const st = await this.cloud.state(), m = this.mark;
    if ((m.epoch && st?.epoch !== m.epoch) || m.cursor > (st?.seq ?? 0)) { await this.reset() }
    const get = async rows => {
      for (const col of COLS) {
        const ids = []; for (const r of rows) if (r.col === col && (r.rev === undefined || (await this.known(col, r.id))?.rev !== r.rev)) ids.push(r.id);
        for (let i = 0; i < ids.length; i += 25) {
          const some = ids.slice(i, i + 25); let got; try { got = await this.fetch(col, some) } catch (e) { if (!(e instanceof SyntaxError || e instanceof DataError)) throw e; got = []; for (const id of some) try { got.push(...await this.fetch(col, [id])) } catch (x) { if (x instanceof CloudError) throw x; this.missed.add(`${col}/${id}`) } }
          for (const id of some) if (!got.some(r => r.id === id)) this.missed.add(`${col}/${id}`);
          for (const row of got) await this.one(col, row.id, () => this.settle(col, row.id, row));
        }
      }
    };
    if (this.missed.size && this.scan) await get([...this.missed].map(k => { const [col, id] = parts(k); return { col, id } }));
    while (st && st.seq > m.cursor) {
      const rows = await this.cloud.since(m.cursor, PAGE); await get(rows);
      // Erst weiterzählen, wenn alles davor verarbeitet ist. Leer heißt: dazwischen liegen nur übersprungene Nummern
      m.cursor = rows.length ? rows.at(-1).seq : st.seq; m.epoch = st.epoch; await this.keep();
    }
    if (st && !m.epoch) { m.epoch = st.epoch; await this.keep() }
  }
  // Ein einzelner Eintrag, der sich nicht lesen oder schreiben lässt, hält die anderen nicht auf
  async one(col, id, fn) {
    const k = `${col}/${id}`; this.seen.add(k);
    try { const job = await fn(); this.missed.delete(k); if (job) this.jobs.set(k, job); else this.jobs.delete(k) }
    catch (e) { if (e instanceof CloudError) throw e; if (['ENOSPC', 'EROFS'].includes(e.code)) throw e; this.missed.add(k); console.error(`Abgleich übersprungen: ${k} (${e.message})`) }
  }
  async round() {
    this.jobs = new Map(); this.seen = new Set(); let all = false, keys = new Set();
    try {
      await this.pull(); all = this.scan; keys = new Set(this.dirty); this.scan = false; this.dirty.clear();
      if (all) { const bad = []; for (const col of COLS) for (const id of Object.keys(await this.store.all(col, bad))) keys.add(`${col}/${id}`); for (const f of await fs.readdir(this.dir())) { const m = f.match(/^([a-z]+)_(.+)\.json$/); if (m && COLS.includes(m[1])) keys.add(`${m[1]}/${m[2]}`) } for (const f of bad) keys.delete(f.slice(0, -5)) }
      for (const k of keys) { const [col, id] = parts(k); if (!this.missed.has(k)) await this.one(col, id, () => this.settle(col, id)) }
      await this.pictures();
      // Neues im Paket, sonst dauert die erste Anmeldung mit vielen Posts sehr lange
      let pack = [], size = 0; const flush = async () => {
        if (!pack.length) return; const L = pack; pack = []; size = 0; let ok;
        try { ok = await this.cloud.insert(L.map(j => ({ col: j.col, id: j.id, doc: JSON.stringify(j.doc), device: this.device }))) } catch (e) { if (e.code !== 'refused') throw e; ok = [] }
        for (const j of L) { const r = ok.find(r => r.col === j.col && r.id === j.id); if (r) await this.agreed(j, r.rev); else await this.send(j) }
      };
      for (const j of this.jobs.values()) if (!j.rev && j.doc) { pack.push(j); size += JSON.stringify(j.doc).length; if (pack.length >= 100 || size > 1e6) await flush() } else await this.send(j);
      await flush(); await this.pictures(); if (all) await this.orphans();
    } catch (e) { for (const k of [...keys, ...this.jobs.keys()]) this.dirty.add(k); if (all) this.scan = true; throw e }
  }
  async send(j) { const k = `${j.col}/${j.id}`; try { await this.push(j) } catch (e) { if (!['refused'].includes(e.code)) throw e; this.stuck.set(k, e.message) } }
  // Ein Gerät löscht ein Projekt, während ein anderes dort einen Post schreibt: der Post bliebe übrig und wäre nirgends zu sehen.
  // Dann kommt das Projekt aus dem Papierkorb zurück. Die Minute Abstand lässt dem Löschen von Projekt und Posts Zeit
  async orphans(age = 60000) {
    const have = new Set(Object.keys(await this.store.all('projects'))), lost = new Set((await this.store.list('posts')).map(p => p.project).filter(p => typeof p === 'string' && p && !have.has(p)));
    for (const id of lost) try {
      const t = await this.store.trash('projects', id); if (!t || Date.now() - t.at < age) continue; const old = JSON.parse(await fs.readFile(t.file, 'utf8'));
      await this.store.change('projects', id, cur => cur || old); this.dirty.add(`projects/${id}`);
    } catch (e) { console.error(`Projekt nicht zurückgeholt: ${id} (${e.message})`) }
  }
  // Bilder, die in Einträgen vorkommen: fehlende holen, neue hochladen
  async pictures() {
    const need = new Set(this.missing), dir = path.join(this.store.dir, 'assets'); for (const k of this.seen) { const [c, id] = parts(k); for (const n of images(await this.store.get(c, id).catch(() => null))) need.add(n) }
    this.seen.clear(); const have = new Set(await fs.readdir(dir)); let news = false, sent = false;
    for (const n of need) {
      if (have.has(n)) { this.missing.delete(n); if (this.sent.has(n)) continue; try { await this.cloud.putImage(n, await fs.readFile(path.join(dir, n))) } catch (e) { if (e.code !== 'refused') throw e; this.stuck.set(n, e.message); continue } this.sent.add(n); sent = true }
      else { const d = await this.cloud.getImage(n); if (!d) { this.missing.add(n); continue } const tmp = path.join(dir, n + '.tmp'); await fs.writeFile(tmp, d); await fs.rename(tmp, path.join(dir, n)); this.sent.add(n); this.missing.delete(n); news = sent = true }
    }
    if (sent) await this.keep(); if (news) this.on({ images: true });
  }

  /* ---- Takt ---- */
  start() { this.running = true; this.restart(); return this }
  async restart() { try { const a = await this.cloud.account(); if (!a) return this.show('aus'); await this.open(a); if (!a.refresh) return this.show('anmelden'); if (!this.mark.started) { await this.look(); return this.show('bereit') } } catch (e) { this.problem = e.code || e.message; return this.show('fehler') } return this.run() }
  stop() { this.running = false; clearTimeout(this.timer) }
  touch(col, ids) { if (!this.account) return; if (ids) ids.forEach(i => this.dirty.add(`${col}/${i}`)); else this.scan = true; if (this.live() && !this.tries) this.plan(this.wait) }
  live() { return this.running && this.mark?.started && !['aus', 'anmelden', 'bereit'].includes(this.state) }
  plan(ms) { const at = Date.now() + ms; if (this.timer && this.due <= at && this.due > Date.now()) return; clearTimeout(this.timer); this.due = at; this.timer = setTimeout(() => { this.timer = null; this.run() }, ms); this.timer.unref?.() }
  show(state) { this.state = state; this.on(this.status()) }
  // Nie zwei Runden gleichzeitig. Wer währenddessen ruft, bekommt danach eine eigene
  run() { return this.alone(() => this.go()) }
  alone(fn) { const p = (this.turn || Promise.resolve()).then(fn); this.turn = p.catch(() => {}); return p }
  async go() {
    if (!this.account || !this.mark?.started) return this.status();
    clearTimeout(this.timer); this.timer = null; if (!this.fullAt || Date.now() - this.fullAt > 6e5) { this.scan = true; this.fullAt = Date.now() }
    if (!this.last && this.state !== 'wartet') this.show('laeuft');
    try { await this.round(); this.tries = 0; this.problem = null; this.last = Date.now(); this.show('aktuell') }
    catch (e) {
      this.tries++; this.problem = e instanceof CloudError ? e.code : 'fehler'; if (!(e instanceof CloudError)) console.error('Abgleich:', e);
      this.show(e.code === 'signed_out' ? 'anmelden' : ['offline', 'unavailable', 'busy', 'paused'].includes(e.code) ? 'wartet' : 'fehler');
    }
    if (this.running && this.state !== 'anmelden') this.plan(this.tries ? Math.min(300, 15 * 2 ** (this.tries - 1)) * 1000 : this.dirty.size || this.scan ? this.wait : this.busy() ? 20000 : 120000);
    return this.status();
  }

  /* ---- Für die Oberfläche ---- */
  status() { const a = this.account; return { state: this.state, email: a?.email || '', url: a?.url || '', problem: this.problem, last: this.last, waiting: this.dirty.size, conflicts: this.conflicts.size, stuck: this.stuck.size + (this.missed?.size || 0), first: this.first } }
  async login(d) {
    const s = await this.cloud.login(d);
    await this.alone(async () => { await this.cloud.save(s); this.tries = 0; this.problem = null; this.last = null; await this.open(s) });
    if (this.mark.started) { this.run(); return this.show('laeuft') ?? this.status() }
    await this.look(); this.show('bereit'); return this.status();
  }
  // Vor dem ersten Abgleich: was liegt hier, was liegt im Konto, und gehört dieser Ordner schon zu einem anderen Konto?
  async look() {
    const mine = {}; for (const c of ['projects', 'posts']) mine[c] = (await this.store.list(c)).length;
    const root = path.join(this.store.dir, '.abgleich'); let other = ''; for (const d of await fs.readdir(root)) if (path.join(root, d) !== this.dir()) try { const m = JSON.parse(await fs.readFile(path.join(root, d, 'stand.json'), 'utf8')); if (m.started) other = m.email } catch {}
    let there = null; try { const rows = await this.cloud.call('/rest/v1/entries?select=col&deleted_at=is.null&col=in.(projects,posts)&limit=1000'); there = { projects: rows.filter(r => r.col === 'projects').length, posts: rows.filter(r => r.col === 'posts').length } } catch {}
    this.first = { mine, there, other };
  }
  async begin() { if (!this.account) throw new CloudError('signed_out'); await this.store.snapshot(stamp()); this.mark.started = true; this.first = null; await this.keep(); return this.run() }
  async logout() { await this.cloud.logout(); await this.alone(async () => { this.account = null; clearTimeout(this.timer); this.timer = null }); this.conflicts.clear(); this.stuck.clear(); this.dirty.clear(); this.first = null; this.problem = null; this.show('aus'); return this.status() }
  async disputes() { const out = []; for (const c of this.conflicts.values()) { const d = await this.store.get(c.col, c.id).catch(() => null); if (d) out.push({ ...c, title: d.title || d.name || '', project: d.project || '' }) } return out }
  // choice: „hier“ behält die Fassung dieses Geräts, „dort“ nimmt die andere. Die unterlegene landet im Papierkorb
  async decide({ col, id, rev, field, choice }) {
    if (!['hier', 'dort'].includes(choice) || !this.account) throw new DataError('invalid_argument', 'Ungültige Wahl');
    await this.store.lock(col, id, async () => {
      const rec = await this.known(col, id), raw = await this.store.get(col, id);
      if (!raw || !rec?.there || rec.rev !== rev) throw new DataError('changed', 'Inzwischen hat sich etwas geändert');
      const open = this.conflicts.get(`${col}/${id}`)?.fields.map(f => f.field) || [], list = field ? open.filter(f => f === field) : open; if (!list.length) throw new DataError('changed', 'Inzwischen hat sich etwas geändert');
      await write(path.join(this.store.dir, 'papierkorb', `${Date.now()}_${col}_${id}.fassung.json`), JSON.stringify(choice === 'hier' ? { ...rec.there, id } : raw, null, 1));
      if (choice === 'dort') { const next = { ...raw }; for (const f of list) pick(next, f, rec.there); await this.store.put(col, id, next, raw) }
      for (const f of list) pick(rec.doc, f, rec.there);
      if (list.length === open.length) { delete rec.there; delete rec.by; this.conflicts.delete(`${col}/${id}`) } else this.conflicts.get(`${col}/${id}`).fields = this.conflicts.get(`${col}/${id}`).fields.filter(f => !list.includes(f.field));
      await this.learn(col, id, rec);
    });
    this.touch(col, [id]); this.on(this.status()); return this.status();
  }
}
