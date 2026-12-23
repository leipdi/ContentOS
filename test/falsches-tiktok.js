// Nachbildung der TikTok-Schnittstelle für die Tests, nach der Dokumentation auf developers.tiktok.com (Stand Oktober 2026).
// Ob das echte TikTok sich genauso verhält, zeigt erst ein Versuch mit einer echten App im Testmodus.
import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

export async function fakeTikTok() {
  const T = { key: 'testschluessel1', secret: 'geheimgeheimgeheim1', videos: [], followers: 100, uploads: [], pending: 0, deny: false, log: [], status: 'SEND_TO_USER_INBOX', scopes: null, me: 'Testkonto', accounts: {} };
  const codes = new Map(), access = new Map(), refresh = new Map(), open = new Map(); T.expire = () => access.clear(); T.forget = () => { access.clear(); refresh.clear() };
  const srv = http.createServer(async (req, res) => {
    const b = []; for await (const d of req) b.push(d); const raw = Buffer.concat(b), url = new URL(req.url, 'http://x'), P = url.searchParams, base = `http://127.0.0.1:${srv.address().port}`;
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)) }, good = data => send(200, { data, error: { code: 'ok', message: '', log_id: '1' } }), bad = (s, code) => send(s, { data: {}, error: { code, message: code, log_id: '1' } });
    T.log.push(`${req.method} ${url.pathname}`);
    if (url.pathname === '/v2/auth/authorize/') {
      const back = new URL(P.get('redirect_uri')); if (P.get('client_key') !== T.key || !/^\/tiktok\/$/.test(back.pathname) || back.search) return send(400, { error: 'client_key' });
      back.searchParams.set('state', P.get('state')); if (T.deny) back.searchParams.set('error', 'access_denied'); else { const c = 'code*' + randomUUID(); codes.set(c, { me: T.me, challenge: P.get('code_challenge'), redirect: P.get('redirect_uri'), scope: T.scopes || P.get('scope') }); back.searchParams.set('code', c) }
      res.writeHead(302, { Location: back.href }); return res.end();
    }
    if (url.pathname === '/v2/oauth/token/') {
      const q = new URLSearchParams(raw.toString()); if (req.headers['content-type'] !== 'application/x-www-form-urlencoded') return send(400, { error: 'invalid_request', error_description: 'Content-Type' }); if (q.get('client_key') !== T.key || q.get('client_secret') !== T.secret) return send(200, { error: 'invalid_client', error_description: `Client key or secret is incorrect. ${T.leak ? raw : ''}` });
      let scope = '', me; if (q.get('grant_type') === 'authorization_code') { const c = codes.get(q.get('code')); codes.delete(q.get('code')); if (!c || c.redirect !== q.get('redirect_uri') || createHash('sha256').update(q.get('code_verifier') || '').digest('hex') !== c.challenge || T.reject) return send(200, T.reject === 'leer' ? {} : T.reject || { error: 'invalid_request' }); scope = c.scope; me = c.me } else { me = refresh.get(q.get('refresh_token')); if (!refresh.delete(q.get('refresh_token'))) return send(200, { error: 'invalid_grant' }); scope = 'user.info.basic,user.info.stats,video.list,video.upload' }
      const a = 'act.' + randomUUID(), r = 'rft.' + randomUUID(); access.set(a, me); refresh.set(r, me); return send(200, { open_id: 'id-' + me, scope, access_token: a, expires_in: 86400, refresh_token: r, refresh_expires_in: 31536000, token_type: 'Bearer' });
    }
    if (url.pathname === '/v2/oauth/revoke/') { const me = access.get(new URLSearchParams(raw.toString()).get('token')); for (const m of [access, refresh]) for (const [k, x] of m) if (x === me) m.delete(k); return send(200) } // vorsichtshalber streng: zieht die Erlaubnis für das ganze Konto zurück
    if (url.pathname.startsWith('/hoch/')) {
      const u = open.get(url.pathname.slice(6)), m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers['content-range'] || ''); if (!u) return send(404);
      if (!m || +m[1] !== u.at || +m[2] - +m[1] + 1 !== raw.length || +m[3] !== u.size) return send(416); u.at += raw.length; u.hash.update(raw); u.parts++; if (u.at < u.size) return send(206); T.uploads.push({ ...(u.me === 'Testkonto' ? {} : { me: u.me }), size: u.size, parts: u.parts, type: req.headers['content-type'], hash: u.hash.digest('hex') }); return send(201);
    }
    if (!access.has((req.headers.authorization || '').replace('Bearer ', ''))) return bad(401, 'access_token_invalid');
    const me = access.get(req.headers.authorization.replace('Bearer ', '')), mine = T.accounts[me] || T;
    if (url.pathname === '/v2/user/info/') return good({ user: { open_id: 'id-' + me, display_name: me, follower_count: mine.followers, likes_count: 9, video_count: mine.videos.length } });
    if (url.pathname === '/v2/video/list/') { const q = JSON.parse(raw), from = q.cursor || 0, L = mine.videos.slice(from, from + q.max_count); return good({ videos: L, cursor: from + L.length, has_more: from + L.length < mine.videos.length }) }
    if (url.pathname === '/v2/post/publish/inbox/video/init/') {
      if (T.pending >= 5) return bad(403, 'spam_risk_too_many_pending_share'); const s = JSON.parse(raw).source_info; if (Math.floor(s.video_size / s.chunk_size) !== s.total_chunk_count || s.chunk_size > 64 * 1048576) return bad(400, 'invalid_param');
      const id = randomUUID(); open.set(id, { me, size: s.video_size, at: 0, parts: 0, hash: createHash('md5') }); T.pending++; return good({ publish_id: 'v_inbox_file~' + id, upload_url: `${base}/hoch/${id}` });
    }
    if (url.pathname === '/v2/post/publish/status/fetch/') return good({ status: T.status });
    send(404, {});
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); T.url = `http://127.0.0.1:${srv.address().port}`; T.close = () => { srv.closeAllConnections(); srv.close() }; return T;
}
