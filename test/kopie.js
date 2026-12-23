// Zweite Kopie: sichern, Lücken und Störungen, nichts verschwindet sofort, zurückholen
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { Readable } from 'node:stream';
import { Store } from '../src/store.js'; import { Kopie, places } from '../src/kopie.js'; import { createServer } from '../src/server.js';

const setup = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cos-')), old = process.env.CONTENTOS_KONTO; process.env.CONTENTOS_KONTO = path.join(root, 'konto'); const all = [];
  t.after(() => { all.forEach(k => k.end()); old === undefined ? delete process.env.CONTENTOS_KONTO : process.env.CONTENTOS_KONTO = old; fs.rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) });
  const pc = (name, o) => { const store = new Store(path.join(root, name)), kopie = new Kopie(store, { host: name, ...o }); all.push(kopie); return { store, kopie } }, platte = path.join(root, 'platte'); fs.mkdirSync(platte);
  return { root, pc, platte };
};
const film = async (s, id, text, k = 0) => { const { file } = await s.medien.add(id, Readable.from([text]), 'video/mp4'), L = await s.medien.read(id); await s.medien.set(id, { takes: { ...L.takes, [k]: { file, len: 1 } } }); return file };
const on = async (k, ort) => { await k.choose(ort); await k.run(); return k.status() }, boxOf = ort => path.join(ort, 'ContentOS-Sicherung', fs.readdirSync(path.join(ort, 'ContentOS-Sicherung'))[0]);

test('Zweite Kopie: alles kommt an, auf einem neuen Computer ist es wieder da, Vorhandenes bleibt', async t => {
  const { pc, platte } = setup(t), { store: s, kopie: k } = pc('Alter PC'); await s.set('projects', 'p', { name: 'P' }); await s.set('posts', 'a', { title: 'A', project: 'p' }); await s.set('posts', 'b', { title: 'B', project: 'p', edit: { from: 'a' } }); fs.writeFileSync(path.join(s.dir, 'assets', 'logo.png'), 'bild');
  const f = await film(s, 'a', 'aufnahme'), g = await s.medien.add('a', Readable.from(['fertig']), 'video/mp4'); await s.medien.set('a', { fertig: { file: g.file, name: 'V.mp4' } });
  const st = await on(k, platte); assert.equal(st.problem, ''); assert.ok(st.zuletzt); assert.equal(st.menge, 18); const box = boxOf(platte); assert.equal(fs.readFileSync(path.join(box, 'aufnahmen/a', f), 'utf8'), 'aufnahme');
  // Beim zweiten Mal wird nichts noch einmal kopiert
  const at = fs.statSync(path.join(box, 'aufnahmen/a', f)).ino; await k.run(); assert.equal(fs.statSync(path.join(box, 'aufnahmen/a', f)).ino, at);
  const { store: n, kopie: kn } = pc('Neuer PC'); await n.set('posts', 'b', { title: 'Hier neuer', project: 'p' }); const v = (await n.get('posts', 'b')).v, [found] = await kn.search(platte); assert.equal(found.computer, 'Alter PC');
  assert.deepEqual(await kn.back(platte, found.id), { neu: 2, videos: 2, fehlt: 0 }); assert.equal((await n.get('posts', 'a')).title, 'A'); assert.deepEqual([(await n.get('posts', 'b')).title, (await n.get('posts', 'b')).v], ['Hier neuer', v]); assert.equal(fs.readFileSync(path.join(n.dir, 'assets', 'logo.png'), 'utf8'), 'bild'); const L = await n.medien.get('a'); assert.equal(fs.readFileSync(n.medien.at('a', L.takes[0].file), 'utf8'), 'aufnahme'); assert.equal(L.fertig.name, 'V.mp4');
  assert.deepEqual(await kn.back(platte, found.id), { neu: 0, videos: 0, fehlt: 0 }); await assert.rejects(kn.back(platte, '../..'), { code: 'not_found' });
  // Beide Computer dürfen denselben Ordner nehmen
  await on(kn, platte); assert.equal((await kn.search(platte)).length, 2);
});

test('Zweite Kopie: Festplatte weg, Datenordner leer, falsche Ordner', async t => {
  const { root, pc, platte } = setup(t), { store: s, kopie: k } = pc('PC'); await s.set('projects', 'p', { name: 'P' }); await film(s, 'a', 'x'); await s.set('posts', 'a', { title: 'A', project: 'p' }); await on(k, platte);
  fs.renameSync(platte, platte + '-ab'); await k.run(); assert.equal((await k.status()).problem, 'weg'); assert.ok(!fs.existsSync(platte), 'Nichts am falschen Ort anlegen'); fs.mkdirSync(platte); await k.run(); assert.deepEqual(fs.readdirSync(platte), []); fs.rmdirSync(platte); fs.renameSync(platte + '-ab', platte); await k.run(); assert.equal((await k.status()).problem, '');
  const box = boxOf(platte), [stand] = fs.readdirSync(path.join(box, 'staende')); fs.rmSync(path.join(s.dir, 'posts'), { recursive: true }); fs.rmSync(path.join(s.dir, 'projects'), { recursive: true }); fs.rmSync(s.medien.dir, { recursive: true }); for (const d of ['posts', 'projects', 'aufnahmen']) fs.mkdirSync(path.join(s.dir, d));
  await k.run(); assert.equal(JSON.parse(fs.readFileSync(path.join(box, 'staende', stand))).posts.length, 1, 'Leer überschreibt nichts'); assert.equal(fs.readdirSync(path.join(box, 'aufnahmen/a')).length, 2); assert.equal((await k.back(platte, (await k.found(platte))[0].id)).videos, 1);
  await assert.rejects(k.choose('irgendwo'), { code: 'kopie_pfad' }); await assert.rejects(k.choose(path.join(root, 'nein')), { code: 'kopie_fehlt' }); await assert.rejects(k.choose(path.join(s.dir, 'assets')), { code: 'kopie_innen' }); assert.equal((await k.off()).an, false); assert.ok(fs.existsSync(path.join(box, 'kopie.json')));
});

test('Zweite Kopie: Verworfenes bleibt 30 Tage, laufende Aufnahmen und Reste bleiben draußen', async t => {
  const { pc, platte } = setup(t), { store: s, kopie: k } = pc('PC'); await s.set('posts', 'a', { title: 'A' }); const f = await film(s, 'a', 'eins'), l = await s.medien.add('a', Readable.from(['läuft']), 'video/mp4', 3); await on(k, platte); const box = boxOf(platte), has = f => fs.existsSync(path.join(box, 'aufnahmen/a', f)); assert.ok(has(f) && !has(l.file)); assert.ok(!('offen' in JSON.parse(fs.readFileSync(path.join(box, 'aufnahmen/a/liste.json')))));
  fs.writeFileSync(path.join(box, 'aufnahmen/a', f + '.teil'), 'x'); await s.del('posts', 'a'); await k.run(); assert.ok(has(f)); assert.ok(!has(f + '.teil')); const mark = path.join(box, 'kopie.json'), m = JSON.parse(fs.readFileSync(mark)); assert.equal(Object.keys(m.weg).length, 2);
  for (const r in m.weg) m.weg[r] -= 31 * 864e5; fs.writeFileSync(mark, JSON.stringify(m)); await k.run(); assert.ok(!fs.existsSync(path.join(box, 'aufnahmen/a')));
});

test('Zweite Kopie: zu wenig Platz wird vorher erkannt, Texte sind trotzdem gesichert', async t => {
  const { pc, platte } = setup(t), { store: s, kopie: k } = pc('PC'); await s.set('posts', 'a', { title: 'A' }); await film(s, 'a', 'x'.repeat(5000)); k.room = async () => 1000; const st = await on(k, platte); assert.equal(st.problem, 'voll'); assert.equal(st.braucht, 4000); const box = boxOf(platte); assert.equal(fs.readdirSync(path.join(box, 'staende')).length, 1); assert.equal(fs.readdirSync(path.join(box, 'aufnahmen')).length, 0); delete k.room; await k.run(); assert.equal((await k.status()).problem, '');
});

test('Zweite Kopie: Cloud-Ordner finden, Schutz vor fremden Seiten', async t => {
  const { root, pc } = setup(t), home = path.join(root, 'heim'); for (const d of ['Library/Mobile Documents/com~apple~CloudDocs', 'Library/CloudStorage/OneDrive-Persönlich', 'Library/CloudStorage/GoogleDrive-ich/Meine Ablage', 'Dropbox', 'eins']) fs.mkdirSync(path.join(home, d), { recursive: true });
  const mac = (await places(home, 'darwin', {})).filter(o => o.cloud); assert.deepEqual(mac.map(o => o.name).sort(), ['Dropbox', 'Google Drive', 'OneDrive', 'iCloud Drive']); assert.match(mac.find(o => o.name === 'Google Drive').path, /Meine Ablage$/); assert.ok((await places(home, 'win32', { OneDrive: path.join(home, 'eins') })).some(o => o.name === 'OneDrive' && o.cloud));
  const { store, kopie } = pc('PC'), srv = await createServer({ store, kopie }), base = `http://localhost:${srv.address().port}/api/kopie`; t.after(() => { srv.closeAllConnections(); srv.close() }); assert.equal((await fetch(base)).status, 403); assert.deepEqual(await (await fetch(base, { headers: { 'X-ContentOS': '1' } })).json(), { an: false });
});
