// Verbindung zum eigenen Supabase-Projekt: anmelden, Einträge lesen und schreiben, Bilder. Ohne Zusatzpaket, nur mit fetch.
// Wer angemeldet ist, steht in ~/.contentos, also weder im Repo noch im Datenordner und damit in keiner Sicherung.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomBytes } from 'node:crypto';

export class CloudError extends Error { constructor(code, msg) { super(msg || code); this.code = code } }
export const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16);
const BUCKET = 'contentos', MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const q = encodeURIComponent;

/* ---- Adresse und Schlüssel prüfen, bevor irgendetwas verschickt wird ---- */
export function address(text) {
  let t = String(text || '').trim();
  const dash = t.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{16,24})/); if (dash) t = `https://${dash[1]}.supabase.co`;
  if (/^[a-z0-9]{20}$/.test(t)) t = `https://${t}.supabase.co`; if (/^[\w-]+(\.[\w-]+)+/.test(t)) t = 'https://' + t;
  let u; try { u = new URL(t) } catch { throw new CloudError('bad_url') }
  const local = ['localhost', '127.0.0.1'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new CloudError('bad_url');
  if (u.username || u.password || /(^|\.)supabase\.com$/.test(u.hostname)) throw new CloudError('bad_url');
  return u.origin;
}
export function publicKey(text) {
  const k = String(text || '').trim();
  if (/^sb_secret_/.test(k)) throw new CloudError('secret_key');
  if (/^sb_publishable_[\w-]+$/.test(k)) return k;
  // Ältere Projekte haben einen langen Schlüssel, in dem steht, was er darf
  let role; try { role = JSON.parse(Buffer.from(k.split('.')[1], 'base64url')).role } catch { throw new CloudError('bad_key') }
  if (role === 'anon') return k; throw new CloudError(role ? 'secret_key' : 'bad_key');
}

// Anmeldungen liegen in ~/.contentos, nur für den eigenen Benutzer lesbar. TikTok (src/tiktok.js) nutzt dieselben beiden Funktionen
export const privateFile = (name, dataDir) => path.join(process.env.CONTENTOS_KONTO || path.join(os.homedir(), '.contentos'), `${name}-${hash(path.resolve(dataDir))}.json`);
export async function readPrivate(file) {
  // Unter Windows ist die Datei manchmal kurz gesperrt. Das darf nicht wie „abgemeldet“ aussehen
  for (let i = 0; ; i++) try { return JSON.parse(await fs.readFile(file, 'utf8')) } catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) return null; if (i > 6) throw new CloudError('busy', e.code); await new Promise(r => setTimeout(r, 40 * 2 ** i)) }
}
export async function writePrivate(file, a) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`; await fs.writeFile(tmp, JSON.stringify(a, null, 1), { mode: 0o600 });
  for (let i = 0; ; i++) try { await fs.rename(tmp, file); return a } catch (e) { if (i > 6) { await fs.rm(tmp, { force: true }); throw e } await new Promise(r => setTimeout(r, 40 * 2 ** i)) }
}

export class Cloud {
  // Jeder Datenordner hat seine eigene Anmeldung
  constructor(dataDir) { this.file = privateFile('konto', dataDir); this.timeout = 30000 }
  async account() { const a = await readPrivate(this.file); return a?.uid ? a : null }
  async save(a) { return writePrivate(this.file, a) }
  async forget() { await fs.rm(this.file, { force: true }) }

  /* ---- Anfragen ---- */
  async send(a, p, { method = 'GET', body, token, headers = {}, binary, timeout = this.timeout } = {}) {
    let r;
    try {
      r = await fetch(a.url + p, { method, redirect: 'error', signal: AbortSignal.timeout(timeout), headers: { apikey: a.key, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined && !binary ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : binary ? body : JSON.stringify(body) });
      if (r.ok && binary === 'read') return Buffer.from(await r.arrayBuffer());
      const text = await r.text(); let d = null; try { d = text ? JSON.parse(text) : null } catch { if (r.ok) throw new CloudError('unavailable', 'Unverständliche Antwort') }
      if (r.ok) return d;
      throw Object.assign(new CloudError(this.why(r.status, d, p), d?.message || d?.msg || d?.error_description || ''), { status: r.status, detail: d?.code || d?.error_code || d?.error || '' });
    } catch (e) { if (e instanceof CloudError) throw e; throw new CloudError('offline', e.cause?.code || e.name) }
  }
  why(status, d, p) {
    const c = String(d?.error_code || d?.code || d?.error || ''), m = String(d?.message || d?.msg || '');
    if (/invalid api key|no api key/i.test(m) || /^UNAUTHORIZED_.*API_?KEY/i.test(c)) return 'bad_key';
    if (c === 'invalid_credentials' || c === 'invalid_grant') return 'wrong_login';
    if (c === 'same_password' || /different from the old password/i.test(m)) return 'same_password'; if (c === 'weak_password' || /^password should/i.test(m)) return 'weak_password';
    if (c === 'email_not_confirmed') return 'unconfirmed';
    if (status === 540 || /project.*paused/i.test(m)) return 'paused';
    if (status === 429) return 'busy';
    if (status >= 500) return 'unavailable';
    if (/^PGRST2|^42P01$|^42703$/.test(c) || (c === '42501' && p.startsWith('/rest/') && /permission denied/.test(m)) || /bucket not found/i.test(m)) return 'no_schema';
    if (status === 401 || /^PGRST30/.test(c) || /jwt/i.test(m)) return 'expired';
    return status === 409 ? 'exists' : status === 404 ? 'not_found' : 'refused';
  }
  // Mit Anmeldung. Der Ausweis (access) gilt eine Stunde und wird vorher erneuert
  async call(p, o = {}) {
    let a = await this.account(); if (!a?.refresh) throw new CloudError('signed_out');
    if (a.until < Date.now() + 60000) a = await this.renew(a);
    try { return await this.send(a, p.replaceAll('{uid}', a.uid), { ...o, token: a.access }) }
    catch (e) { if (e.code !== 'expired') throw e; a = await this.renew(a); return this.send(a, p.replaceAll('{uid}', a.uid), { ...o, token: a.access }).catch(e => { throw e.code === 'expired' ? new CloudError('signed_out') : e }) }
  }

  /* ---- Anmelden ---- */
  session(a, d) { if (!d?.access_token || !d.refresh_token || !d.user?.id) throw new CloudError('unavailable'); return { ...a, uid: d.user.id, email: d.user.email || a.email, access: d.access_token, refresh: d.refresh_token, until: Date.now() + (Number(d.expires_in) || 3600) * 1000 } }
  async login({ url, key, email, password }) {
    const a = { url: address(url), key: publicKey(key), email: String(email || '').trim() }; if (!a.email || !password) throw new CloudError('wrong_login');
    const s = this.session(a, await this.send(a, '/auth/v1/token?grant_type=password', { method: 'POST', body: { email: a.email, password: String(password) } }));
    // Gleich prüfen, ob die Tabellen da sind. Sonst scheitert erst der Abgleich
    await this.send(s, '/rest/v1/entries?select=seq&limit=1', { token: s.access }); return s;
  }
  // Der Verlängerungsschlüssel gilt nur einmal. Deshalb nie zweimal gleichzeitig erneuern und den neuen sofort sichern
  renew(a) {
    return this.renewing ??= (async () => {
      const now = await this.account(); if (!now) throw new CloudError('signed_out'); if (now.access !== a.access && now.until > Date.now() + 60000) return now;
      let d; try { d = await this.send(now, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: now.refresh } }) }
      catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429 && e.code !== 'bad_key') throw new CloudError('signed_out'); throw e }
      const s = this.session(now, d); if (!await this.account()) throw new CloudError('signed_out'); return this.save(s);
    })().finally(() => { this.renewing = null });
  }
  async logout() { const a = await this.account(); await this.forget(); if (a) await this.send(a, '/auth/v1/logout?scope=local', { method: 'POST', token: a.access }).catch(() => {}) }
  // Alle anderen Geräte können ihren Ausweis nicht mehr verlängern. Ein schon ausgestellter gilt noch höchstens eine Stunde
  async others() { await this.call('/auth/v1/logout?scope=others', { method: 'POST' }) }
  // Erst mit dem alten Passwort neu anmelden. So kann niemand, der nur kurz am offenen Computer sitzt, das Konto übernehmen
  async password(old, next) {
    const a = await this.account(); if (!a) throw new CloudError('signed_out'); if (String(next || '').length < 10) throw new CloudError('weak_password');
    await this.save(await this.login({ ...a, password: old })); await this.call('/auth/v1/user', { method: 'PUT', body: { password: String(next), current_password: String(old) } }); await this.others();
  }

  /* ---- Einträge ---- */
  async state() { return (await this.call('/rest/v1/sync_state?select=seq,epoch'))[0] || null }
  async since(seq, limit) { return this.call(`/rest/v1/entries?select=col,id,rev,seq&seq=gt.${seq}&order=seq.asc&limit=${limit}`) }
  async docs(col, ids) { return this.call(`/rest/v1/entries?select=col,id,rev,doc,device&col=eq.${col}&id=in.(${ids.map(i => q(`"${i}"`)).join(',')})`, { timeout: 180000 }) }
  async insert(rows) { return this.call('/rest/v1/entries?select=col,id,rev&columns=col,id,doc,device', { method: 'POST', body: rows, timeout: 180000, headers: { Prefer: 'return=representation,resolution=ignore-duplicates' } }) }
  // Schreibt nur, wenn die Nummer noch stimmt. Sonst war ein anderes Gerät schneller und die Antwort ist leer
  async update(col, id, rev, body) { return (await this.call(`/rest/v1/entries?col=eq.${col}&id=eq.${q(id)}&rev=eq.${rev}&select=rev`, { method: 'PATCH', body, headers: { Prefer: 'return=representation' } }))[0] || null }

  /* ---- Bilder ---- */
  async putImage(name, data) { try { await this.call(`/storage/v1/object/${BUCKET}/{uid}/${q(name)}`, { method: 'POST', body: data, binary: true, headers: { 'Content-Type': MIME[path.extname(name)], 'Cache-Control': 'max-age=31536000' } }) } catch (e) { if (e.code !== 'exists' && !/duplicate|already exists/i.test(`${e.detail} ${e.message}`)) throw e } }
  async getImage(name) { try { return await this.call(`/storage/v1/object/authenticated/${BUCKET}/{uid}/${q(name)}`, { binary: 'read' }) } catch (e) { if (e.code === 'not_found' || /not.?found/i.test(`${e.detail} ${e.message}`)) return null; throw e } }
}
