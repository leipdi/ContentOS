// Der Papierkorb zum Ansehen und Zurückholen. Gelöschtes liegt dort 30 Tage als <Zeit>_<Bereich>_<Kennung>.json (siehe store.js).
// Ersetzte Fassungen (.fassung.json) und Aufnahmen gehören nicht in die Liste. Aufnahmen kommen mit ihrem Post von selbst zurück
import fs from 'node:fs/promises';
import path from 'node:path';
import { DataError } from './store.js';

const COLS = ['projects', 'posts', 'formats', 'inspo', 'stats'], NAME = new RegExp(`^(\\d+)_(${COLS.join('|')})_(.+)\\.json$`);
// Wer ein Projekt löscht, löscht seine Inhalte im selben Zug mit. Sie gehören dann zusammen
const TOGETHER = 2 * 60000;

async function read(store) {
  const dir = path.join(store.dir, 'papierkorb'), last = new Map(), names = await fs.readdir(dir), films = new Set(names.map(f => f.match(/^\d+_medien_(.+)$/)?.[1]).filter(Boolean));
  for (const file of names) {
    const m = !file.endsWith('.fassung.json') && file.match(NAME); if (!m) continue;
    const at = Number(m[1]), key = `${m[2]}/${m[3]}`; if (!last.has(key) || last.get(key).at < at) last.set(key, { file, at, col: m[2], id: m[3] });
  }
  const have = {}; for (const c of COLS) have[c] = new Set((await fs.readdir(path.join(store.dir, c))).map(f => f.slice(0, -5)));
  const out = [];
  for (const e of last.values()) {
    if (have[e.col].has(e.id)) continue;
    try { e.doc = JSON.parse(await fs.readFile(path.join(dir, e.file), 'utf8')) } catch { continue }
    e.film = e.col === 'posts' && films.has(e.id); out.push(e);
  }
  const projects = new Map(out.filter(e => e.col === 'projects').map(e => [e.id, e]));
  for (const e of out) { const p = e.col !== 'projects' && projects.get(e.doc.project); if (p && Math.abs(p.at - e.at) < TOGETHER) e.of = p }
  return { out, projects, have };
}

export async function trashList(store) {
  const { out, have } = await read(store);
  return out.filter(e => !e.of).sort((a, b) => b.at - a.at).map(({ file, at, col, id, doc, film }) => ({ file, at, col, id, film, title: String(doc.title || doc.name || doc.t || ''), project: have.projects.has(doc.project) ? doc.project : '', channel: doc.channel || '', date: doc.date || '',
    ...(col === 'projects' ? { posts: out.filter(e => e.of?.id === id && e.col === 'posts').length } : {}) }));
}

// Holt einen Eintrag zurück, ein Projekt mit allem, was mit ihm gelöscht wurde. into: Projekt für Einträge, deren eigenes es nirgends mehr gibt
export async function takeBack(store, file, into) {
  const { out, projects, have } = await read(store), e = out.find(x => x.file === file); if (!e) throw new DataError('not_found', 'Das liegt nicht mehr im Papierkorb');
  const todo = [e], own = e.doc.project; let doc = e.doc;
  if (e.col === 'projects') todo.push(...out.filter(x => x.of === e));
  else if (!have.projects.has(own)) { if (projects.has(own)) todo.unshift(projects.get(own)); else if (have.projects.has(into)) doc = e.doc = { ...doc, project: into }; else throw new DataError('invalid_argument', 'Das Projekt dazu gibt es nicht mehr') }
  // Was inzwischen wieder da ist, bleibt unberührt
  for (const x of todo) await store.change(x.col, x.id, cur => cur || x.doc);
  return { col: e.col, id: e.id, project: e.col === 'projects' ? e.id : doc.project };
}
