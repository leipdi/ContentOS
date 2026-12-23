// YouTube über die offizielle Schnittstelle: anmelden, Zahlen samt Sehdauer lesen, ein fertiges Video hochladen oder für später planen.
// Hochgeladen wird nur auf Klick, und privat, solange nichts anderes gewählt ist. Claude hat dafür kein Werkzeug.
// Jeder nutzt ein eigenes Google-Projekt. Dessen Schlüssel und die Ausweise stehen in ~/.contentos, nie im Datenordner, im Repo oder in der Oberfläche.
import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import os from 'node:os';
import path from 'node:path';
import { privateFile, readPrivate, writePrivate } from './cloud.js';
import { clean, quote } from './tiktok.js';

// said ist der Fehlertext von Google für die Anzeige, immer ohne Schlüssel und Ausweise
export class YouTubeError extends Error { constructor(code, detail = '', said = '') { super(detail || code); this.code = code; this.said = said } }

// Teile müssen ein Vielfaches von 256 KB sein. In Teilen geht es nach einer Unterbrechung an derselben Stelle weiter
const MB = 1024 * 1024, PART = 8 * MB, MAX = 256 * 1024 * MB, PAGES = 10, MIN15 = 15 * 6e4;
const G = 'https://www.googleapis.com/auth/', SCOPE = { read: G + 'youtube.readonly', watch: G + 'yt-analytics.readonly', upload: G + 'youtube.upload' };
export const PRIVACY = ['private', 'unlisted', 'public'];
const WHY = {
  authError: 'signed_out', youtubeSignupRequired: 'no_channel', insufficientPermissions: 'scope', ACCESS_TOKEN_SCOPE_INSUFFICIENT: 'scope', accessNotConfigured: 'api_off', SERVICE_DISABLED: 'api_off',
  quotaExceeded: 'quota', dailyLimitExceeded: 'quota', uploadLimitExceeded: 'limit', rateLimitExceeded: 'busy', userRateLimitExceeded: 'busy', RATE_LIMIT_EXCEEDED: 'busy',
  invalidTitle: 'title', invalidDescription: 'text', invalidTags: 'tags', invalidPublishAt: 'past'
};
const num = v => v === undefined || v === null || v === '' ? undefined : Number(v);

// Was an YouTube geht, geprüft bevor das Video unterwegs ist. now ist für die Tests
export function details(q, now = Date.now()) {
  const title = String(q.title || '').trim(), text = String(q.text || '').trim(), privacy = PRIVACY.includes(q.privacy) ? q.privacy : 'private';
  if (!title || [...title].length > 100 || /[<>]/.test(title)) throw new YouTubeError('title'); if ([...text].length > 5000 || /[<>]/.test(text)) throw new YouTubeError('text');
  if (typeof q.kids !== 'boolean') throw new YouTubeError('kids');
  const tags = []; let n = 0; for (const t of q.tags || []) { const x = String(t).replace(/^#+/, '').replace(/[<>,"]/g, '').trim(); if (x && !tags.includes(x) && (n += x.length + 3) <= 500) tags.push(x) }
  // Ein geplantes Video liegt bis dahin privat. Einen Termin in der Vergangenheit würde YouTube sofort veröffentlichen
  let at = null; if (q.at) { at = Date.parse(q.at); if (!(at > now + 5 * 6e4) || privacy !== 'private') throw new YouTubeError('past') }
  return { at, privacy, body: {
    snippet: { title, description: text, ...(tags.length ? { tags } : {}) },
    status: { privacyStatus: privacy, selfDeclaredMadeForKids: q.kids, containsSyntheticMedia: !!q.synthetic, ...(at ? { publishAt: new Date(at).toISOString() } : {}) },
    ...(q.ad ? { paidProductPlacementDetails: { hasPaidProductPlacement: true } } : {})
  } };
}

export class YouTube {
  constructor(dataDir) {
    this.file = privateFile('youtube', dataDir); this.timeout = 30000; this.wait = 1000; this.pending = new Map(); this.renewing = new Map(); this.tickets = new Map(); this.jobs = new Map(); this.queue = Promise.resolve(); this.problem = null; this.on = () => {}; this.done = async () => {};
    const test = process.env.CONTENTOS_YOUTUBE; this.www = test || 'https://accounts.google.com'; this.auth = test || 'https://oauth2.googleapis.com'; this.api = test || 'https://www.googleapis.com'; this.stats = test || 'https://youtubeanalytics.googleapis.com';
  }
  async all() { return { apps: {}, konten: {}, ...await readPrivate(this.file) } }
  // Nacheinander ändern, sonst überschreiben sich zwei gleichzeitige Anfragen
  change(f) { const run = this.queue.then(async () => { const a = await this.all(); f(a); return writePrivate(this.file, a) }); this.queue = run.catch(() => {}); return run }
  // Im persönlichen Modus gehört ein Google-Projekt zu genau einem Google-Konto. Deshalb darf jedes Projekt eigene Schlüssel haben, sonst gelten die zuletzt eingetragenen
  app(a, project) { return a.apps[project] || a.last || null }

  async status(project) {
    const a = await this.all(), k = a.konten[project], problem = this.problem; this.problem = null; const has = s => !!k?.scopes?.includes(s);
    return { state: !this.app(a, project) ? 'aus' : !k ? 'bereit' : k.refresh ? 'verbunden' : 'anmelden', name: k?.name || '', also: k?.refresh && k.id ? Object.keys(a.konten).filter(p => p !== project && a.konten[p].id === k.id && a.konten[p].refresh) : [], numbers: has(SCOPE.read), watch: has(SCOPE.watch), upload: has(SCOPE.upload), jobs: Object.fromEntries([...this.jobs].filter(([, j]) => j.project === project).map(([id, { project, ...j }]) => [id, j])), problem: problem?.code || '', said: problem?.said || '' };
  }
  async setApp(project, key, secret) {
    key = clean(key); secret = clean(secret);
    if (/[•●∙·*]{3}/.test(key + ' ' + secret)) throw new YouTubeError('masked'); if (key === secret) throw new YouTubeError('same_keys');
    if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(key)) throw new YouTubeError('key_format'); if (!/^[\x21-\x7e]{10,256}$/.test(secret)) throw new YouTubeError('secret_format');
    // Ausweise gelten nur für das Google-Projekt, mit dem sie entstanden sind
    await this.change(a => { if (this.app(a, project)?.key !== key && a.konten[project]) delete a.konten[project].refresh; a.apps[project] = a.last = { key, secret } });
  }

  /* ---- Anmelden ---- */
  async begin(project, redirect) {
    const app = this.app(await this.all(), project); if (!app) throw new YouTubeError('no_app');
    // Ab jetzt feste Schlüssel für dieses Projekt, auch wenn ein anderes später neue bekommt
    await this.change(a => { a.apps[project] ??= app });
    for (const [s, p] of this.pending) if (Date.now() - p.at > MIN15) this.pending.delete(s);
    const state = randomBytes(24).toString('hex'), verifier = randomBytes(48).toString('base64url'); this.pending.set(state, { project, verifier, redirect, at: Date.now() });
    return `${this.www}/o/oauth2/v2/auth?` + new URLSearchParams({ client_id: app.key, redirect_uri: redirect, response_type: 'code', scope: Object.values(SCOPE).join(' '), state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', access_type: 'offline', prompt: 'select_account consent' });
  }
  async finish(q) {
    const p = this.pending.get(q.get('state')); this.pending.delete(q.get('state')); if (!p || Date.now() - p.at > MIN15) throw new YouTubeError('stale');
    const app = this.app(await this.all(), p.project); if (!q.get('code')) throw new YouTubeError(q.get('error') === 'access_denied' ? 'denied' : 'login', '', quote([app?.key], q.get('error'), q.get('error_description')) || 'keine Begründung');
    const t = await this.token(p.project, { grant_type: 'authorization_code', code: q.get('code'), redirect_uri: p.redirect, code_verifier: p.verifier }); if (!t.refresh) throw new YouTubeError('exchange', '', 'kein refresh_token');
    // Fehlt nur die eingeschaltete Schnittstelle, bleibt die Anmeldung gültig. Ohne Kanal gibt es nichts zu verbinden
    let ch = {}, late = null; if (t.scopes.includes(SCOPE.read)) try { ch = await this.channel(u => this.call(t.access, 'GET', u)) } catch (e) { if (e.code === 'no_channel') throw e; late = e }
    await this.change(a => { a.konten[p.project] = { ...t, id: ch.id || '', name: ch.snippet?.title || '' } }); this.problem = null; if (late) throw late;
  }
  async token(project, q) {
    const app = this.app(await this.all(), project); if (!app) throw new YouTubeError('no_app');
    const r = await this.fetch(this.auth + '/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: app.key, client_secret: app.secret, ...q }).toString() }), d = await r.json().catch(() => null) || {};
    const said = quote([app.key, app.secret, q.code, q.code_verifier, q.refresh_token], d.error, d.error_description) || `Antwort ${r.status} ohne Begründung`;
    if (r.status >= 500) throw new YouTubeError('unavailable', '', said);
    if (!d.access_token) throw new YouTubeError(['invalid_client', 'unauthorized_client', 'deleted_client'].includes(d.error) ? 'bad_app' : d.error === 'invalid_grant' && q.refresh_token ? 'signed_out' : 'exchange', '', said);
    // Beim Erneuern schickt Google keinen neuen refresh_token, der alte gilt weiter
    return { ...(d.scope ? { scopes: String(d.scope).split(' ') } : {}), access: d.access_token, until: Date.now() + d.expires_in * 1000, refresh: d.refresh_token || q.refresh_token };
  }
  // Der Ausweis gilt eine Stunde und wird vorher erneuert. Mehrere Anfragen teilen sich eine Erneuerung
  async access(project, force) {
    const k = (await this.all()).konten[project]; if (!k?.refresh) throw new YouTubeError('signed_out');
    if (!force && k.until > Date.now() + 3e5) return k.access;
    if (!this.renewing.has(project)) this.renewing.set(project, (async () => {
      try { const t = await this.token(project, { grant_type: 'refresh_token', refresh_token: k.refresh }); await this.change(a => { if (a.konten[project]) a.konten[project] = { ...a.konten[project], ...t } }); return t.access }
      catch (e) { if (e.code === 'signed_out') await this.change(a => { if (a.konten[project]) delete a.konten[project].refresh }); throw e }
    })().finally(() => this.renewing.delete(project)));
    return this.renewing.get(project);
  }
  async leave(project) {
    const a = await this.all(), k = a.konten[project], key = this.app(a, project)?.key;
    // Google zieht die Erlaubnis immer für das ganze Google-Projekt zurück. Nutzt es noch ein anderes Projekt hier, bleibt sie deshalb bestehen
    const shared = Object.keys(a.konten).some(p => p !== project && a.konten[p].refresh && this.app(a, p)?.key === key);
    if (k?.refresh && !shared) await this.fetch(this.auth + '/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: k.refresh }).toString() }).catch(() => {});
    await this.change(a => { delete a.konten[project] });
  }

  /* ---- Anfragen ---- */
  async fetch(url, { timeout, ...o } = {}) {
    try { return await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeout || this.timeout), ...o }) } catch (e) { throw new YouTubeError('offline', e.cause?.code || e.name) }
  }
  async refuse(r, token) {
    const e = (await r.json().catch(() => null))?.error, codes = [...(e?.errors || []).map(x => x.reason), ...(e?.details || []).map(x => x.reason), e?.status].filter(Boolean), hit = codes.find(c => WHY[c]);
    return new YouTubeError(WHY[hit] || (r.status === 401 ? 'signed_out' : r.status === 429 ? 'busy' : r.status >= 500 || !e ? 'unavailable' : 'refused'), hit || codes[0] || String(r.status), quote([token], codes[0], String(e?.message || '').replace(/<[^>]*>/g, '')) || `Antwort ${r.status} ohne Begründung`);
  }
  async call(token, method, url, body, headers) {
    const r = await this.fetch(url, { method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}), ...headers }, body: body && JSON.stringify(body) });
    if (!r.ok) throw await this.refuse(r, token); if (headers) return r; const d = await r.json().catch(() => null); if (!d) throw new YouTubeError('unavailable', '', `Antwort ${r.status} ohne Inhalt`); return d;
  }
  // Ist der Ausweis unerwartet abgelaufen, einmal erneuern und noch einmal fragen
  async ask(project, ...a) { try { return await this.call(await this.access(project), ...a) } catch (e) { if (e.code !== 'signed_out') throw e; return this.call(await this.access(project, true), ...a) } }
  url(what, q) { return `${this.api}/youtube/v3/${what}?${new URLSearchParams(q)}` }
  async channel(get) { const c = (await get(this.url('channels', { part: 'snippet,statistics,contentDetails', mine: 'true' }))).items?.[0]; if (!c) throw new YouTubeError('no_channel'); return c }

  /* ---- Zahlen ---- */
  async numbers(project) {
    const get = u => this.ask(project, 'GET', u), c = await this.channel(get), list = c.contentDetails?.relatedPlaylists?.uploads, ids = [], videos = []; let pageToken;
    if (list) for (let i = 0; i < PAGES; i++) {
      let d; try { d = await get(this.url('playlistItems', { part: 'contentDetails', playlistId: list, maxResults: '50', ...(pageToken ? { pageToken } : {}) })) } catch (e) { if (e.message === 'playlistNotFound') break; throw e } // ein Kanal ohne Videos hat diese Liste nicht
      ids.push(...(d.items || []).map(x => x.contentDetails?.videoId).filter(Boolean)); if (!d.nextPageToken || d.nextPageToken === pageToken) break; pageToken = d.nextPageToken;
    }
    for (let i = 0; i < ids.length; i += 50) for (const v of (await get(this.url('videos', { part: 'snippet,statistics,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' }))).items || []) {
      if ((v.snippet?.liveBroadcastContent || 'none') !== 'none') continue; // Livestreams, die noch laufen oder erst kommen
      const s = v.statistics || {}; videos.push({ id: v.id, at: Date.parse(v.snippet?.publishedAt), title: v.snippet?.title || '', text: v.snippet?.description || '', privacy: v.status?.privacyStatus || 'private', views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount) });
    }
    // Sehdauer kommt aus einer zweiten Schnittstelle. Fehlt sie, gibt es trotzdem die übrigen Zahlen
    let late = null; const shown = videos.filter(v => v.privacy !== 'private');
    if (shown.length) try { const W = await this.watch(get, c, shown.map(v => v.id)); for (const v of shown) Object.assign(v, W[v.id]) } catch (e) { if (e.code === 'signed_out') throw e; late = { code: e.code, said: e.said } }
    await this.change(a => { const k = a.konten[project]; if (k) { k.id = c.id; k.name = c.snippet?.title || '' } });
    return { name: c.snippet?.title || '', followers: c.statistics?.hiddenSubscriberCount ? null : num(c.statistics?.subscriberCount) ?? null, videos, late };
  }
  // YouTube rechnet die Sehdauer mit ein paar Tagen Verzögerung. Neue Videos fehlen hier deshalb zuerst
  async watch(get, c, ids) {
    const KEY = { averageViewDuration: 'watch', averageViewPercentage: 'kept', estimatedMinutesWatched: 'minutes', shares: 'shares' }, out = {};
    for (let i = 0; i < ids.length; i += 200) {
      const d = await get(`${this.stats}/v2/reports?` + new URLSearchParams({ ids: 'channel==MINE', startDate: String(c.snippet?.publishedAt || '2005-02-14').slice(0, 10), endDate: new Date().toISOString().slice(0, 10), metrics: 'views,' + Object.keys(KEY).join(','), dimensions: 'video', filters: 'video==' + ids.slice(i, i + 200).join(','), sort: '-views', maxResults: '200' }));
      const H = (d.columnHeaders || []).map(h => h.name); for (const r of d.rows || []) { const o = out[r[H.indexOf('video')]] = {}; for (const [k, to] of Object.entries(KEY)) { const n = num(r[H.indexOf(k)]); if (n !== undefined) o[to] = Math.round(n * 10) / 10 } }
    }
    return out;
  }

  /* ---- Hochladen ---- */
  // Erst die Angaben prüfen, dann das Video annehmen. Sonst wartet man bei großen Dateien umsonst
  async prepare(project, post, q) {
    if (!post) throw new YouTubeError('empty'); const d = details(q), k = (await this.all()).konten[project]; if (!k?.refresh) throw new YouTubeError('signed_out'); if (!k.scopes?.includes(SCOPE.upload)) throw new YouTubeError('scope');
    if (this.running(post)) throw new YouTubeError('running');
    for (const [t, x] of this.tickets) if (Date.now() - x.made > MIN15) this.tickets.delete(t);
    const id = randomBytes(16).toString('hex'); this.tickets.set(id, { project, post, d, made: Date.now() }); return { karte: id };
  }
  running(post) { return ['kommt', 'hoch'].includes(this.jobs.get(post)?.state) }
  // Nimmt das Video an und lädt danach im Hintergrund hoch. So geht es weiter, auch wenn das Fenster zugeht
  async upload(project, ticket, stream, { size, type }) {
    const t = this.tickets.get(ticket); this.tickets.delete(ticket); if (!t || t.project !== project || Date.now() - t.made > MIN15) throw new YouTubeError('stale_upload');
    type = String(type || '').split(';')[0]; if (!/^video\/[\w.+-]+$/.test(type)) throw new YouTubeError('format'); if (!(size > 0)) throw new YouTubeError('empty'); if (size > MAX) throw new YouTubeError('too_large'); if (this.running(t.post)) throw new YouTubeError('running');
    const job = { project, state: 'kommt', sent: 0, size, privacy: t.d.privacy, at: t.d.at }; this.jobs.set(t.post, job); let dir;
    const over = () => dir && fs.rm(dir, { recursive: true, force: true }).catch(() => {}), fail = e => { job.state = 'fehler'; job.error = e.code || 'unavailable'; job.said = e.said || '' };
    try { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'contentos-youtube-')); const file = path.join(dir, 'video'); await pipeline(stream, createWriteStream(file)); if ((await fs.stat(file)).size !== size) throw new YouTubeError('empty') } catch (e) { await over(); this.jobs.delete(t.post); throw e }
    job.state = 'hoch'; this.on(t.post);
    job.run = (async () => {
      try {
        const v = await this.send(project, path.join(dir, 'video'), size, type, t.d, n => { job.sent = n; this.on(t.post) }); if (!v?.id) throw new YouTubeError('unsure');
        job.id = v.id; await this.done(t.post, { id: v.id, at: Date.now(), privacy: t.d.privacy, ...(t.d.at ? { plan: t.d.at } : {}) }); job.state = 'da';
      } catch (e) { if (!(e instanceof YouTubeError)) console.error(e); fail(e) } finally { await over(); this.on(t.post) }
      if (job.state === 'da') await this.check(project, job, t.post);
    })();
    Object.defineProperty(job, 'run', { enumerable: false }); return { state: job.state };
  }
  async send(project, file, size, type, d, tell) {
    // Das Annehmen kann gedauert haben: Ein inzwischen verstrichener Termin würde sofort veröffentlicht
    if (d.at && d.at < Date.now() + 6e4) throw new YouTubeError('past');
    const r = await this.ask(project, 'POST', `${this.api}/upload/youtube/v3/videos?${new URLSearchParams({ uploadType: 'resumable', part: Object.keys(d.body).join(',') })}`, d.body, { 'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': type });
    let to; try { to = new URL(r.headers.get('location')) } catch { throw new YouTubeError('unavailable') } if (to.origin !== new URL(this.api).origin && !(to.protocol === 'https:' && to.hostname.endsWith('.googleapis.com'))) throw new YouTubeError('unavailable');
    const h = await fs.open(file); let at = 0, bad = 0, lost = false, all = false, renew = false;
    try {
      for (;;) {
        // Nach einer Störung zuerst fragen, wie viel angekommen ist. Nie raten, sonst kommt das Video doppelt oder kaputt an
        const end = Math.min(at + PART, size), b = lost ? null : Buffer.alloc(end - at); if (b) await h.read(b, 0, b.length, at);
        let r = null; try { const token = await this.access(project, renew); renew = false; if (b && end === size) all = true; r = await this.fetch(to.href, { method: 'PUT', redirect: 'manual', timeout: 6e5, headers: { Authorization: 'Bearer ' + token, 'Content-Type': type, 'Content-Range': b ? `bytes ${at}-${end - 1}/${size}` : `bytes */${size}` }, body: b || '' }) } catch (e) { if (!['offline', 'unavailable'].includes(e.code)) throw e }
        if (r?.status === 200 || r?.status === 201) { tell(size); return await r.json().catch(() => null) }
        if (r?.status === 308) { const m = /(\d+)$/.exec(r.headers.get('range') || ''), next = m ? +m[1] + 1 : 0; lost = false; if (next > at) bad = 0; else if (b) bad++; at = next; if (at < size) all = false; tell(at) }
        else if (r?.status === 401 && !bad) { bad++; renew = lost = true; continue }
        else if (r?.status === 404 || r?.status === 410) throw new YouTubeError(all ? 'unsure' : 'upload', String(r.status));
        else if (r && r.status < 500 && r.status !== 429) throw await this.refuse(r);
        else { bad++; lost = true }
        if (bad > 6) throw new YouTubeError(all ? 'unsure' : 'upload'); if (bad) await new Promise(ok => setTimeout(ok, this.wait * 2 ** (bad - 1)));
      }
    } finally { await h.close() }
  }
  // YouTube verarbeitet das Video erst nach dem Hochladen. Lehnt es das Video dann ab, soll das hier stehen
  async check(project, job, post) {
    for (const s of [5, 15, 30, 60, 120, 300]) {
      await new Promise(ok => setTimeout(ok, s * this.wait).unref()); let v; try { v = (await this.ask(project, 'GET', this.url('videos', { part: 'status', id: job.id }))).items?.[0]?.status } catch { continue }
      if (v?.uploadStatus === 'processed') { job.state = 'fertig'; return this.on(post) }
      if (['failed', 'rejected'].includes(v?.uploadStatus)) { job.state = 'abgelehnt'; job.error = v.failureReason || v.rejectionReason || ''; return this.on(post) }
    }
  }
}
