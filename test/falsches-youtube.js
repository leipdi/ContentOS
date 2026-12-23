// Nachbildung der YouTube-Schnittstelle für die Tests, nach der Dokumentation auf developers.google.com (Stand Dezember 2026).
// Ob das echte YouTube sich genauso verhält, zeigt erst ein Versuch mit einem echten Google-Projekt.
import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

export async function fakeYouTube() {
  // videos: { id, publishedAt, title, text, privacy, views, likes, comments, watch, kept, minutes, shares }
  const Y = { key: '123-abc.apps.googleusercontent.com', secret: 'GOCSPX-geheimgeheim', me: 'Testkanal', videos: [], followers: 100, hidden: false, uploads: [], log: [], deny: false, scopes: null, off: '', noChannel: false, watchOff: false, drop: 0, lose: false, refuse: null, status: { uploadStatus: 'processed' } };
  const codes = new Map(), access = new Map(), refresh = new Map(), open = new Map(); Y.expire = () => access.clear(); Y.forget = () => { access.clear(); refresh.clear() };
  const srv = http.createServer(async (req, res) => {
    const b = []; for await (const d of req) b.push(d); const raw = Buffer.concat(b), url = new URL(req.url, 'http://x'), P = url.searchParams, base = `http://127.0.0.1:${srv.address().port}`;
    const send = (code, o, h) => { res.writeHead(code, { 'Content-Type': 'application/json', ...h }); res.end(o === undefined ? '' : JSON.stringify(o)) }, bad = (code, reason, message = reason) => send(code, { error: { code, message, errors: [{ reason, message, domain: 'youtube' }] } });
    Y.log.push(`${req.method} ${url.pathname}`);
    if (url.pathname === '/o/oauth2/v2/auth') {
      const back = new URL(P.get('redirect_uri')); if (P.get('client_id') !== Y.key || back.hostname !== '127.0.0.1' || back.pathname !== '/' || P.get('code_challenge_method') !== 'S256') return send(400, { error: 'redirect_uri_mismatch' });
      back.searchParams.set('state', P.get('state')); if (Y.deny) back.searchParams.set('error', 'access_denied'); else { const c = '4/' + randomUUID(); codes.set(c, { me: Y.me, challenge: P.get('code_challenge'), redirect: P.get('redirect_uri'), scope: Y.scopes || P.get('scope') }); back.searchParams.set('code', c) }
      res.writeHead(302, { Location: back.href }); return res.end();
    }
    if (url.pathname === '/token') {
      const q = new URLSearchParams(raw.toString()); if (q.get('client_id') !== Y.key || q.get('client_secret') !== Y.secret) return send(401, { error: 'invalid_client', error_description: 'The provided client secret is invalid.' });
      const a = 'ya29.' + randomUUID();
      if (q.get('grant_type') === 'refresh_token') { const k = refresh.get(q.get('refresh_token')); if (!k) return send(400, { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }); access.set(a, k); return send(200, { access_token: a, expires_in: 3599, scope: k.scope, token_type: 'Bearer' }) }
      const c = codes.get(q.get('code')); codes.delete(q.get('code')); if (!c || c.redirect !== q.get('redirect_uri') || createHash('sha256').update(q.get('code_verifier') || '').digest('base64url') !== c.challenge) return send(400, { error: 'invalid_grant', error_description: 'Bad Request' });
      const r = '1//' + randomUUID(); access.set(a, c); refresh.set(r, c); return send(200, { access_token: a, expires_in: 3599, refresh_token: r, scope: c.scope, token_type: 'Bearer' });
    }
    if (url.pathname === '/revoke') { access.clear(); refresh.clear(); return send(200, {}) } // zieht die Erlaubnis für das ganze Google-Projekt zurück
    const who = access.get((req.headers.authorization || '').replace('Bearer ', '')); if (!who) return bad(401, 'authError', 'Invalid Credentials');
    if (Y.off) return bad(403, Y.off, 'YouTube Data API v3 has not been used in project 1 before or it is disabled. <a href="x">Enable</a>');
    const may = s => who.scope.split(' ').includes('https://www.googleapis.com/auth/' + s);
    if (url.pathname === '/youtube/v3/channels') return !may('youtube.readonly') ? bad(403, 'insufficientPermissions') : send(200, Y.noChannel ? {} : { items: [{ id: 'UC-' + who.me, snippet: { title: who.me, publishedAt: '2024-01-05T10:00:00Z' }, statistics: { subscriberCount: String(Y.followers), hiddenSubscriberCount: Y.hidden }, contentDetails: { relatedPlaylists: { uploads: 'UU-' + who.me } } }] });
    if (url.pathname === '/youtube/v3/playlistItems') { if (!Y.videos.length) return bad(404, 'playlistNotFound'); const from = +(P.get('pageToken') || 0), n = +P.get('maxResults'), L = Y.videos.slice(from, from + n); return send(200, { items: L.map(v => ({ contentDetails: { videoId: v.id } })), ...(from + n < Y.videos.length ? { nextPageToken: String(from + n) } : {}) }) }
    if (url.pathname === '/youtube/v3/videos') {
      const ids = P.get('id').split(','), done = Y.uploads.find(u => u.id === ids[0]); if (ids.length > 50) return bad(400, 'invalidFilters'); if (done && P.get('part') === 'status') return send(200, { items: [{ id: done.id, status: { ...done.meta.status, ...Y.status } }] });
      return send(200, { items: Y.videos.filter(v => ids.includes(v.id)).map(v => ({ id: v.id, snippet: { title: v.title, description: v.text || '', publishedAt: v.publishedAt, liveBroadcastContent: v.live || 'none' }, status: { privacyStatus: v.privacy || 'public' }, statistics: { viewCount: String(v.views), likeCount: String(v.likes || 0), ...(v.comments === undefined ? {} : { commentCount: String(v.comments) }) } })) });
    }
    if (url.pathname === '/v2/reports') {
      if (!may('yt-analytics.readonly')) return bad(403, 'insufficientPermissions'); if (Y.watchOff) return send(403, { error: { code: 403, message: 'YouTube Analytics API has not been used', status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } });
      const ids = P.get('filters').replace('video==', '').split(','), M = P.get('metrics').split(','), of = { views: 'views', averageViewDuration: 'watch', averageViewPercentage: 'kept', estimatedMinutesWatched: 'minutes', shares: 'shares' }; if (P.get('ids') !== 'channel==MINE' || P.get('dimensions') !== 'video' || !P.get('sort') || +P.get('maxResults') > 200 || ids.length > 200) return bad(400, 'badRequest');
      const rows = Y.videos.filter(v => ids.includes(v.id) && v.watch !== undefined).map(v => [v.id, ...M.map(m => v[of[m]] ?? 0)]); return send(200, { columnHeaders: ['video', ...M].map(name => ({ name })), ...(rows.length ? { rows } : {}) });
    }
    if (url.pathname === '/upload/youtube/v3/videos' && req.method === 'POST') {
      if (!may('youtube.upload')) return bad(403, 'insufficientPermissions'); if (Y.refuse) return bad(...Y.refuse); const meta = JSON.parse(raw), size = +req.headers['x-upload-content-length']; if (P.get('uploadType') !== 'resumable' || P.get('part').split(',').sort().join() !== Object.keys(meta).sort().join()) return bad(400, 'badRequest');
      const id = randomUUID(); open.set(id, { me: who.me, meta, size, at: 0, parts: 0, hash: createHash('md5') }); return send(200, undefined, { Location: `${base}/upload/youtube/v3/videos?uploadType=resumable&upload_id=${id}` });
    }
    if (url.pathname === '/upload/youtube/v3/videos' && req.method === 'PUT') {
      const u = open.get(P.get('upload_id')), R = req.headers['content-range'] || ''; if (!u) return send(404); const more = () => { res.writeHead(308, u.at ? { Range: `bytes=0-${u.at - 1}` } : {}); res.end() }, fin = () => send(201, { id: u.id, status: u.meta.status });
      if (R === `bytes */${u.size}`) return u.id ? fin() : more();
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(R); if (!m || +m[1] !== u.at || +m[2] - +m[1] + 1 !== raw.length || +m[3] !== u.size || (+m[2] + 1 < u.size && raw.length % 262144)) return bad(400, 'badContentRange');
      if (Y.drop > 0) { Y.drop--; const half = Math.floor(raw.length / 524288) * 262144; u.hash.update(raw.subarray(0, half)); u.at += half; return send(503) } // nur ein Teil kam an
      u.at += raw.length; u.hash.update(raw); u.parts++; if (u.at < u.size) return more(); u.id = 'vid' + String(Y.uploads.length + 1).padStart(8, '0'); Y.uploads.push({ id: u.id, me: u.me, size: u.size, parts: u.parts, type: req.headers['content-type'], hash: u.hash.digest('hex'), meta: u.meta });
      if (Y.lose) { Y.lose = false; return req.socket.destroy() } return fin(); // die Antwort geht verloren, das Video ist aber da
    }
    send(404, {});
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); Y.url = `http://127.0.0.1:${srv.address().port}`; Y.close = () => { srv.closeAllConnections(); srv.close() }; return Y;
}
