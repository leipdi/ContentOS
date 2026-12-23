// Nachbildung von Supabase für die Tests: Anmeldung, Einträge und Bilder im Arbeitsspeicher, mit denselben Regeln wie supabase/schema.sql.
// Ob die echte Datenbank sich genauso verhält, prüft test/konto.mjs mit einem echten Supabase.
import http from 'node:http';
import { randomUUID } from 'node:crypto';

export async function fakeSupabase() {
  const users = new Map(), access = new Map(), refresh = new Map(), sessions = new Map(), data = new Map(), counters = new Map(), files = new Map();
  const S = { users, data, files, counters, log: [], down: null, before: null, expire: () => access.clear(), schema: true, max: 1000 };
  const KEY = S.key = 'sb_publishable_test';
  S.user = (email, password) => { const id = randomUUID(); users.set(email, { id, email, password }); return id };
  // Alles weg, wie bei einem neu angelegten Projekt
  S.wipe = () => { data.clear(); counters.clear(); files.clear() };
  const grant = (u, sid = randomUUID()) => { const a = randomUUID(), r = randomUUID(); access.set(a, u.id); sessions.set(a, sid); sessions.set(r, sid); refresh.set(r, u); return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: u.id, email: u.email } } };
  const stamp = (uid, row) => { const c = counters.get(uid) || { user_id: uid, seq: 0, epoch: randomUUID() }; c.seq++; counters.set(uid, c); row.seq = c.seq; row.updated_at = new Date().toISOString(); row.deleted_at = row.doc === null ? row.updated_at : null };
  const srv = http.createServer(async (req, res) => {
    const b = []; for await (const d of req) b.push(d); const raw = Buffer.concat(b), url = new URL(req.url, 'http://x'), P = url.searchParams, M = req.method;
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)) };
    S.log.push(`${M} ${url.pathname}`); S.last = { headers: req.headers, url: req.url };
    if (S.down === 'weg') return req.socket.destroy(); if (S.down) return send(S.down, { message: 'nicht erreichbar' });
    if (req.headers.apikey !== KEY) return send(401, { message: 'Invalid API key' });
    if (S.before) { const f = S.before; if (await f(req, url, raw) === 'abbrechen') return req.socket.destroy() }
    const uid = access.get((req.headers.authorization || '').replace('Bearer ', ''));
    if (url.pathname === '/auth/v1/token') {
      const q = JSON.parse(raw);
      if (P.get('grant_type') === 'password') { const u = users.get(q.email); return u && u.password === q.password ? send(200, grant(u)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }) }
      const u = refresh.get(q.refresh_token); if (!u) return send(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); refresh.delete(q.refresh_token); return send(200, grant(u, sessions.get(q.refresh_token)));
    }
    const sid = sessions.get((req.headers.authorization || '').replace('Bearer ', '')), others = () => { for (const [r, u] of refresh) if (u.id === uid && sessions.get(r) !== sid) refresh.delete(r) };
    if (url.pathname === '/auth/v1/logout') { if (P.get('scope') === 'others') others(); else for (const r of refresh.keys()) if (sessions.get(r) === sid) refresh.delete(r); return send(204) }
    if (!uid) return send(401, { code: 'PGRST301', message: 'JWT expired' });
    if (url.pathname === '/auth/v1/user' && M === 'PUT') { const u = [...users.values()].find(u => u.id === uid), { password } = JSON.parse(raw); if (password === u.password) return send(422, { error_code: 'same_password', msg: 'New password should be different' }); u.password = password; others(); return send(200, { id: uid }) }
    if (!S.schema) return send(404, { code: 'PGRST205', message: 'Could not find the table' });
    const mine = r => r.user_id === uid, cond = r => [...P].every(([k, v]) => ['select', 'order', 'limit', 'columns'].includes(k) || (v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('gt.') ? r[k] > Number(v.slice(3)) : v === 'is.null' ? r[k] === null : v.startsWith('in.(') ? v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(r[k])) : false));
    const view = r => Object.fromEntries((P.get('select') || Object.keys(r).join(',')).split(',').map(k => [k, r[k]]));
    if (url.pathname === '/rest/v1/sync_state') return send(200, [...counters.values()].filter(mine).map(view));
    if (url.pathname === '/rest/v1/entries') {
      if (M === 'GET') { let L = [...data.values()].filter(r => mine(r) && cond(r)); if (P.get('order') === 'seq.asc') L.sort((a, b) => a.seq - b.seq); return send(200, L.slice(0, Math.min(S.max, Number(P.get('limit')) || S.max)).map(view)) }
      const allowed = M === 'PATCH' ? ['doc', 'device'] : ['col', 'id', 'doc', 'device'], q = JSON.parse(raw), L = Array.isArray(q) ? q : [q];
      if (L.some(r => Object.keys(r).some(k => !allowed.includes(k)))) return send(403, { code: '42501', message: 'permission denied for table entries' });
      if (L.some(r => typeof r.doc === 'string' && Buffer.byteLength(r.doc) > (S.size || 4200000))) return send(400, { code: '23514', message: 'violates check constraint' });
      if (M === 'POST') { const out = []; for (const r of L) { const k = `${uid}/${r.col}/${r.id}`; if (data.has(k)) continue; const row = { user_id: uid, ...r, doc: r.doc ?? null, rev: 1 }; stamp(uid, row); data.set(k, row); out.push(view(row)) } return send(201, out) }
      if (M === 'PATCH') { const out = []; for (const r of data.values()) if (mine(r) && cond(r)) { Object.assign(r, q, { rev: r.rev + 1 }); stamp(uid, r); out.push(view(r)) } return send(200, out) }
      return send(403, { code: '42501', message: 'permission denied for table entries' });
    }
    const f = url.pathname.match(/^\/storage\/v1\/object\/(authenticated\/)?contentos\/([^/]+)\/([^/]+)$/);
    if (f) { if (f[2] !== uid) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); const k = `${uid}/${f[3]}`;
      if (M === 'POST') { if (files.has(k)) return send(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }); files.set(k, raw); return send(200, { Key: k }) }
      if (!files.has(k)) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); res.writeHead(200); return res.end(files.get(k)) }
    send(404, { message: 'not found' });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); S.url = `http://127.0.0.1:${srv.address().port}`; S.close = () => { srv.closeAllConnections(); srv.close() };
  S.entry = (email, col, id) => data.get(`${users.get(email).id}/${col}/${id}`);
  return S;
}
