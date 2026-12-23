// TikTok über die offizielle Schnittstelle: anmelden, Zahlen lesen, ein fertiges Video als Entwurf schicken.
// ContentOS veröffentlicht hier nichts. Ein Entwurf landet im Posteingang der TikTok-App, gepostet wird dort von Hand.
// Jeder nutzt eine eigene TikTok-App. Deren Schlüssel und die Ausweise stehen in ~/.contentos, nie im Datenordner, im Repo oder in der Oberfläche.
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import os from 'node:os';
import path from 'node:path';
import { privateFile, readPrivate, writePrivate } from './cloud.js';

// said ist der Fehlertext von TikTok für die Anzeige, immer ohne Schlüssel und Ausweise
export class TikTokError extends Error { constructor(code, detail = '', said = '') { super(detail || code); this.code = code; this.said = said } }
export const quote = (secrets, ...t) => { let s = [...new Set(t.filter(x => x && typeof x === 'string'))].join(': '); for (const x of secrets) if (x) for (const form of [x, encodeURIComponent(x), new URLSearchParams({ x }).toString().slice(2)]) s = s.split(form).join('…'); return s.replace(/\s+/g, ' ').trim().slice(0, 300) };
// Beim Kopieren kommen leicht Leerzeichen, Umbrüche und unsichtbare Zeichen mit
export const clean = s => String(s || '').replace(/[\s\u200b-\u200f\u2060\ufeff]/g, '');

const MB = 1024 * 1024, WHOLE = 64 * MB, PART = 32 * MB, MAX = 4e9, PAGES = 10;
const SCOPES = ['user.info.basic', 'user.info.stats', 'video.list', 'video.upload'];
const FIELDS = 'id,create_time,title,video_description,share_url,duration,view_count,like_count,comment_count,share_count';
const TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const WHY = { access_token_invalid: 'signed_out', scope_not_authorized: 'scope', scope_permission_missed: 'scope', spam_risk_too_many_pending_share: 'full', spam_risk_user_banned_from_posting: 'banned', rate_limit_exceeded: 'busy' };

// TikTok nimmt Videos bis 64 MB am Stück. Größere kommen in Teilen, der letzte Teil trägt den Rest
export function parts(size) {
  const chunk = size <= WHOLE ? size : PART, count = Math.max(1, Math.floor(size / chunk));
  return { chunk, count, list: Array.from({ length: count }, (_, i) => [i * chunk, i === count - 1 ? size : (i + 1) * chunk]) };
}

export class TikTok {
  // Jedes Projekt kann ein eigenes TikTok-Konto haben, die App dahinter ist dieselbe
  constructor(dataDir) {
    this.file = privateFile('tiktok', dataDir); this.timeout = 30000; this.pending = new Map(); this.renewing = new Map(); this.queue = Promise.resolve(); this.problem = null;
    const test = process.env.CONTENTOS_TIKTOK; this.api = test || 'https://open.tiktokapis.com'; this.www = test || 'https://www.tiktok.com';
  }
  async all() { return { konten: {}, ...await readPrivate(this.file) } }
  // Nacheinander ändern, sonst überschreiben sich zwei gleichzeitige Anfragen
  change(f) { const run = this.queue.then(async () => { const a = await this.all(); f(a); return writePrivate(this.file, a) }); this.queue = run.catch(() => {}); return run }

  async status(project) {
    const a = await this.all(), k = a.konten[project], problem = this.problem; this.problem = null;
    return { state: !a.key ? 'aus' : !k ? 'bereit' : k.refresh ? 'verbunden' : 'anmelden', name: k?.name || '', also: k?.refresh && k.id ? Object.keys(a.konten).filter(p => p !== project && a.konten[p].id === k.id && a.konten[p].refresh) : [], numbers: !!k?.scopes?.includes('video.list'), drafts: !!k?.scopes?.includes('video.upload'), problem: problem?.code || '', said: problem?.said || '' };
  }
  async setApp(key, secret) {
    key = clean(key); secret = clean(secret);
    // Hier nur, was sicher falsch ist. Ob die Schlüssel stimmen, weiß erst TikTok
    if (/[•●∙·*]{3}/.test(key + ' ' + secret)) throw new TikTokError('masked');
    if (!/^[\x21-\x7e]{6,256}$/.test(key)) throw new TikTokError('key_format'); if (!/^[\x21-\x7e]{6,256}$/.test(secret)) throw new TikTokError('secret_format'); if (key === secret) throw new TikTokError('same_keys');
    // Ausweise gelten nur für die App, mit der sie entstanden sind
    await this.change(a => { if (a.key !== key) for (const k of Object.values(a.konten)) delete k.refresh; a.key = key; a.secret = secret });
  }

  /* ---- Anmelden ---- */
  async begin(project, redirect) {
    const { key } = await this.all(); if (!key) throw new TikTokError('no_app');
    for (const [s, p] of this.pending) if (Date.now() - p.at > 15 * 6e4) this.pending.delete(s);
    const state = randomBytes(24).toString('hex'), verifier = randomBytes(32).toString('hex'); this.pending.set(state, { project, verifier, redirect, at: Date.now() });
    // TikTok will die Prüfsumme hier als Hex, nicht wie sonst üblich als Base64
    return `${this.www}/v2/auth/authorize/?` + new URLSearchParams({ client_key: key, scope: SCOPES.join(','), response_type: 'code', redirect_uri: redirect, state, code_challenge: createHash('sha256').update(verifier).digest('hex'), code_challenge_method: 'S256' });
  }
  async finish(q) {
    const p = this.pending.get(q.get('state')); this.pending.delete(q.get('state')); if (!p || Date.now() - p.at > 15 * 6e4) throw new TikTokError('stale');
    if (!q.get('code')) throw new TikTokError(q.get('error') === 'access_denied' ? 'denied' : 'login', '', quote([(await this.all()).key], q.get('error'), q.get('error_description')) || 'keine Begründung');
    const t = await this.token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: p.redirect, code_verifier: p.verifier });
    let name = ''; try { name = (await this.call(t.access, 'GET', '/v2/user/info/?fields=open_id,display_name')).user?.display_name || '' } catch {}
    await this.change(a => { a.konten[p.project] = { ...t, name } }); this.problem = null;
  }
  async token(q) {
    const { key, secret } = await this.all(); if (!key) throw new TikTokError('no_app');
    // TikTok nennt genau diesen Inhaltstyp. Von selbst würde Node noch „;charset=UTF-8“ anhängen
    const r = await this.fetch('/v2/oauth/token/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_key: key, client_secret: secret, ...q }).toString() }), d = await r.json().catch(() => null) || {};
    // Auch ohne verständliche Antwort soll in der Meldung etwas stehen, womit man weiterkommt
    const err = d.error && typeof d.error === 'object' ? d.error : { code: d.error, message: d.error_description }, said = quote([key, secret, q.code, q.code_verifier, q.refresh_token], err.code, err.message) || `Antwort ${r.status} ohne Begründung`;
    if (r.status >= 500) throw new TikTokError('unavailable', '', said);
    // Nur invalid_client heißt, dass die Schlüssel falsch sind. invalid_grant ist beim Erneuern eine abgelaufene Anmeldung, beim Anmelden ein abgelehnter Code
    if (!d.access_token) throw new TikTokError(err.code === 'invalid_client' ? 'bad_app' : err.code === 'invalid_grant' && q.refresh_token ? 'signed_out' : 'exchange', '', said);
    return { id: d.open_id, scopes: String(d.scope || '').split(','), access: d.access_token, until: Date.now() + d.expires_in * 1000, refresh: d.refresh_token };
  }
  // Der Ausweis gilt einen Tag und wird vorher erneuert. Mehrere Anfragen teilen sich eine Erneuerung
  async access(project, force) {
    const k = (await this.all()).konten[project]; if (!k?.refresh) throw new TikTokError('signed_out');
    if (!force && k.until > Date.now() + 3e5) return k.access;
    if (!this.renewing.has(project)) this.renewing.set(project, (async () => {
      try { const t = await this.token({ grant_type: 'refresh_token', refresh_token: k.refresh }); await this.change(a => { if (a.konten[project]) a.konten[project] = { ...a.konten[project], ...t } }); return t.access }
      catch (e) { if (e.code === 'signed_out') await this.change(a => { if (a.konten[project]) delete a.konten[project].refresh }); throw e }
    })().finally(() => this.renewing.delete(project)));
    return this.renewing.get(project);
  }
  async leave(project) {
    const { key, secret, konten } = await this.all(), k = konten[project];
    // Bei TikTok abmelden ist höflich, aber nicht nötig: Der Ausweis hier ist danach in jedem Fall weg.
    // Hängt dasselbe Konto noch an einem anderen Projekt, bleibt die Erlaubnis bei TikTok bestehen, sonst wäre auch das getrennt
    const shared = k?.id && Object.keys(konten).some(p => p !== project && konten[p].id === k.id && konten[p].refresh);
    if (k?.access && !shared) await this.fetch('/v2/oauth/revoke/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_key: key, client_secret: secret, token: k.access }).toString() }).catch(() => {});
    await this.change(a => { delete a.konten[project] });
  }

  /* ---- Anfragen ---- */
  async fetch(url, o = {}) {
    try { return await fetch(url.startsWith('/') ? this.api + url : url, { redirect: 'error', signal: AbortSignal.timeout(o.timeout || this.timeout), ...o }) } catch (e) { throw new TikTokError('offline', e.cause?.code || e.name) }
  }
  async call(token, method, url, body) {
    const r = await this.fetch(url, { method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}) }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => null), c = d?.error?.code;
    if (r.ok && (!c || c === 'ok')) return d?.data || {};
    throw new TikTokError(WHY[c] || (r.status === 401 ? 'signed_out' : r.status === 429 ? 'busy' : r.status >= 500 || !d ? 'unavailable' : 'refused'), c, quote([token], c, d?.error?.message));
  }
  // Ist der Ausweis unerwartet abgelaufen, einmal erneuern und noch einmal fragen
  async ask(project, ...a) { try { return await this.call(await this.access(project), ...a) } catch (e) { if (e.code !== 'signed_out') throw e; return this.call(await this.access(project, true), ...a) } }

  /* ---- Zahlen ---- */
  async numbers(project) {
    const { user = {} } = await this.ask(project, 'GET', '/v2/user/info/?fields=open_id,display_name,follower_count,likes_count,video_count'), videos = []; let cursor;
    for (let i = 0; i < PAGES; i++) {
      const d = await this.ask(project, 'POST', '/v2/video/list/?fields=' + FIELDS, { max_count: 20, ...(cursor ? { cursor } : {}) }); videos.push(...d.videos || []);
      if (!d.has_more || !d.cursor || d.cursor === cursor) break; cursor = d.cursor;
    }
    return { name: user.display_name || '', followers: user.follower_count ?? null, videos: videos.map(v => ({ id: String(v.id), at: v.create_time * 1000, title: v.title || '', text: v.video_description || '', url: v.share_url || '', views: v.view_count, likes: v.like_count, comments: v.comment_count, shares: v.share_count })) };
  }

  /* ---- Entwurf ---- */
  async draft(project, stream, { size, type }) {
    type = String(type || '').split(';')[0]; if (!TYPES.includes(type)) throw new TikTokError('format'); if (!(size > 0)) throw new TikTokError('empty'); if (size > MAX) throw new TikTokError('too_large');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentos-tiktok-')), file = path.join(dir, 'video'); let h;
    try {
      await pipeline(stream, createWriteStream(file)); if ((await fs.stat(file)).size !== size) throw new TikTokError('empty');
      const p = parts(size), d = await this.ask(project, 'POST', '/v2/post/publish/inbox/video/init/', { source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: p.chunk, total_chunk_count: p.count } });
      if (!d.upload_url || !d.publish_id) throw new TikTokError('unavailable');
      h = await fs.open(file);
      for (const [from, to] of p.list) {
        const b = Buffer.alloc(to - from); await h.read(b, 0, b.length, from);
        for (let i = 0; ; i++) {
          const r = await this.fetch(d.upload_url, { method: 'PUT', timeout: 6e5, headers: { 'Content-Type': type, 'Content-Range': `bytes ${from}-${to - 1}/${size}` }, body: b });
          if (r.status === (to === size ? 201 : 206)) break; if (r.status < 500 || i > 1) throw new TikTokError('upload', String(r.status)); await new Promise(ok => setTimeout(ok, 1000 * (i + 1)));
        }
      }
      return { id: d.publish_id };
    } finally { await h?.close(); await fs.rm(dir, { recursive: true, force: true }) }
  }
  async progress(project, id) {
    const d = await this.ask(project, 'POST', '/v2/post/publish/status/fetch/', { publish_id: String(id) });
    return { state: ['SEND_TO_USER_INBOX', 'PUBLISH_COMPLETE'].includes(d.status) ? 'da' : d.status === 'FAILED' ? 'fehler' : 'unterwegs', why: d.fail_reason || '' };
  }
}
