// Freie Clips suchen, bei Pexels oder Pixabay, mit dem eigenen kostenlosen Schlüssel der Person.
// Bedingungen, nachgelesen am 23.12.2026: Pexels verlangt einen sichtbaren Link zu Pexels und den Namen der Person, 200 Anfragen pro Stunde.
// Pixabay verlangt, dass Suchen 24 Stunden gemerkt werden und die Herkunft sichtbar ist, 100 Anfragen pro Minute. Beide verbieten massenhaftes Laden.
// Deshalb: nur auf Knopfdruck suchen, Ergebnisse merken, jeder Clip wird einzeln geholt und in den eigenen Ordner gelegt.
// Der Schlüssel liegt in ~/.contentos und geht nie an die Oberfläche.
import { privateFile, readPrivate, writePrivate } from './cloud.js';

const DAY = 864e5, KEEP = 60;
export class ClipError extends Error { constructor(code) { super(code); this.code = 'clips_' + code } }
const https = (u, hosts, test) => { let x; try { x = new URL(u) } catch { throw new ClipError('fremd') } if (test && x.origin === test) return x.href; if (x.protocol !== 'https:' || !hosts.some(h => x.hostname === h || x.hostname.endsWith('.' + h))) throw new ClipError('fremd'); return x.href };
// Die kleinste Datei, die für ein Video mit 1080 Punkten Breite reicht, sonst die größte
const best = L => { const s = L.map(f => ({ ...f, k: Math.min(f.w, f.h) })).sort((a, b) => a.k - b.k); return (s.find(f => f.k >= 1080) || s.at(-1))?.url };

const SITES = {
  pexels: {
    hosts: ['pexels.com'], api: 'https://api.pexels.com', key: /^[A-Za-z0-9]{30,80}$/,
    ask: (base, key, q) => [`${base}/v1/videos/search?` + new URLSearchParams({ query: q.text, per_page: 18, page: q.page, ...(q.shape ? { orientation: q.shape } : {}), ...(q.lang === 'de' ? { locale: 'de-DE' } : {}) }), { Authorization: key }],
    read: r => (r.videos || []).map(v => ({ id: String(v.id), w: v.width, h: v.height, dur: v.duration, by: v.user?.name || '', byUrl: v.user?.url || '', page: v.url, pic: v.image, file: best((v.video_files || []).filter(f => f.file_type === 'video/mp4' && f.link).map(f => ({ w: f.width, h: f.height, url: f.link }))) })), total: r => r.total_results || 0
  },
  pixabay: {
    hosts: ['pixabay.com', 'vimeocdn.com'], api: 'https://pixabay.com', key: /^\d{4,12}-[0-9a-f]{20,40}$/,
    ask: (base, key, q) => [`${base}/api/videos/?` + new URLSearchParams({ key, q: q.text, per_page: 18, page: q.page, safesearch: 'true', lang: q.lang === 'de' ? 'de' : 'en' }), {}],
    read: r => (r.hits || []).map(v => { const F = Object.values(v.videos || {}).filter(f => f?.url && f.width), m = F.find(f => f.thumbnail); return { id: String(v.id), w: F[0]?.width, h: F[0]?.height, dur: v.duration, by: v.user || '', byUrl: v.user_id ? `https://pixabay.com/users/${encodeURIComponent(v.user)}-${v.user_id}/` : '', page: v.pageURL, pic: (v.videos?.tiny?.thumbnail) || m?.thumbnail, file: best(F.map(f => ({ w: f.width, h: f.height, url: f.url }))) } }), total: r => r.totalHits || 0
  }
};

export class Clips {
  constructor(dataDir) { this.file = privateFile('clips', dataDir); this.found = privateFile('clips-suche', dataDir); this.test = process.env.CONTENTOS_CLIPS || ''; this.queue = Promise.resolve() }
  site(k) { if (!Object.hasOwn(SITES, k)) throw new ClipError('anbieter'); return SITES[k] }
  async status() { const a = await readPrivate(this.file) || {}; return { pexels: !!a.pexels, pixabay: !!a.pixabay } }
  change(file, f) { const run = this.queue.then(async () => { const a = await readPrivate(file) || {}; f(a); return writePrivate(file, a) }); this.queue = run.catch(() => {}); return run }

  // Erst eine Suche zur Probe, dann merken. Ein leerer Schlüssel vergisst ihn
  async setKey(k, key) {
    const s = this.site(k); key = String(key || '').trim(); if (key) { if (!s.key.test(key)) throw new ClipError('schluessel'); await this.fetch(k, key, { text: 'nature', page: 1 }) }
    await this.change(this.file, a => { if (key) a[k] = key; else delete a[k] }); return this.status();
  }
  async fetch(k, key, q) {
    const s = this.site(k), [url, headers] = s.ask(this.test ? `${this.test}/${k}` : s.api, key, q); let r;
    try { r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) }) } catch { throw new ClipError('netz') }
    if (r.status === 429) throw new ClipError('zuviel'); if (r.status === 401 || r.status === 403 || r.status === 400 && k === 'pixabay') throw new ClipError('schluessel'); if (!r.ok) throw new ClipError('netz');
    const d = await r.json().catch(() => { throw new ClipError('netz') }); return { list: s.read(d).filter(v => v.file && v.pic && v.id), total: s.total(d) };
  }
  async search(k, { text, page = 1, shape = '', lang = '' }) {
    this.site(k); text = String(text || '').trim().slice(0, 100); if (!text) throw new ClipError('leer'); page = Math.min(50, Math.max(1, Math.round(Number(page)) || 1)); if (!['portrait', 'landscape', 'square'].includes(shape)) shape = '';
    const key = (await readPrivate(this.file) || {})[k]; if (!key) throw new ClipError('schluessel'); const name = JSON.stringify([k, text.toLowerCase(), page, shape, lang === 'de']);
    let hit = (await readPrivate(this.found) || {})[name];
    if (!hit || Date.now() - hit.at > DAY) { hit = { at: Date.now(), ...await this.fetch(k, key, { text, page, shape, lang }) }; await this.change(this.found, a => { a[name] = hit; const L = Object.entries(a).filter(([, x]) => Date.now() - x.at <= DAY).sort((x, y) => y[1].at - x[1].at).slice(0, KEEP); for (const n of Object.keys(a)) if (!L.some(l => l[0] === n)) delete a[n] }) }
    return { total: hit.total, more: page * 18 < hit.total, list: hit.list.map(({ file, pic, ...v }) => v) };
  }
  // Bild oder Video zu einem Fund. Nur was eine Suche geliefert hat und nur von den Servern des Anbieters
  async load(k, id, what) {
    const s = this.site(k), all = await readPrivate(this.found) || {}; let v = null; for (const [n, x] of Object.entries(all)) if (JSON.parse(n)[0] === k) v = x.list.find(v => v.id === String(id)) || v; if (!v) throw new ClipError('neu');
    const r = await fetch(https(what === 'bild' ? v.pic : v.file, s.hosts, this.test), { signal: AbortSignal.timeout(what === 'bild' ? 20000 : 600000) }).catch(() => { throw new ClipError('netz') }); if (!r.ok || !r.body) throw new ClipError('netz');
    // Umleitungen dürfen nicht auf fremde Rechner führen
    https(r.url, s.hosts, this.test); const type = (r.headers.get('content-type') || '').split(';')[0]; if (!(what === 'bild' ? /^image\/(jpeg|png|webp)$/ : /^(video\/mp4|application\/octet-stream|binary\/octet-stream)$/).test(type)) throw new ClipError('netz');
    return { body: r.body, type: what === 'bild' ? type : 'video/mp4', size: r.headers.get('content-length') };
  }
}
