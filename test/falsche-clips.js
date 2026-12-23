// Nachbildung von Pexels und Pixabay für die Tests, nach deren Dokumentation (Stand 23.12.2026).
// Ob die echten Anbieter sich genauso verhalten, zeigt erst eine Suche mit einem echten Schlüssel.
import http from 'node:http';

export async function fakeClips(film = Buffer.from('film')) {
  const T = { pexels: 'A'.repeat(56), pixabay: '1234567-' + 'a'.repeat(25), log: [], film, status: 200, dreh: '' }, png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, T.url), P = u.searchParams, send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)) }; T.log.push({ path: u.pathname, q: Object.fromEntries(P), auth: req.headers.authorization });
    if (T.status !== 200) return send(T.status, {});
    if (u.pathname === '/pexels/v1/videos/search') { if (req.headers.authorization !== T.pexels) return send(401, {}); const n = P.get('query') === 'nichts' ? 0 : 20; return send(200, { total_results: n, videos: Array.from({ length: P.get('page') === '1' ? Math.min(18, n) : n - 18 }, (_, i) => { const id = i + (P.get('page') - 1) * 18 + 1; return { id, width: 1080, height: 1920, url: `https://www.pexels.com/video/${id}/`, image: `${T.url}/bild/${id}.png`, duration: 2, user: { name: 'Ana <b>', url: 'https://www.pexels.com/@ana' }, video_files: [{ file_type: 'video/mp4', width: 360, height: 640, link: `${T.url}/klein.mp4` }, { file_type: 'video/mp4', width: 1080, height: 1920, link: `${T.url}/film.mp4` }, { file_type: 'video/mp4', width: 2160, height: 3840, link: `${T.url}/riesig.mp4` }, { file_type: 'application/x-mpegURL', link: `${T.url}/x.m3u8` }] } }) }) }
    if (u.pathname === '/pixabay/api/videos/') { if (P.get('key') !== T.pixabay) return send(400, {}); const f = (w, h, n) => ({ url: `${T.url}/${n}.mp4`, width: w, height: h, size: 1, thumbnail: `${T.url}/bild/9.png` }); return send(200, { total: 1, totalHits: 1, hits: [{ id: 9, pageURL: 'https://pixabay.com/videos/id-9/', duration: 3, user: 'Ben', user_id: 7, videos: { large: { url: '', width: 0, height: 0 }, medium: f(1920, 1080, 'film'), small: f(1280, 720, 'klein'), tiny: f(960, 540, 'klein') } }] }) }
    if (u.pathname.startsWith('/bild/')) { res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(png) }
    if (u.pathname === '/film.mp4') { if (T.dreh) { res.writeHead(302, { Location: T.dreh }); return res.end() } res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': T.film.length }); return res.end(T.film) }
    send(404, {});
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); T.url = `http://127.0.0.1:${srv.address().port}`; T.close = () => { srv.closeAllConnections(); srv.close() }; return T;
}
