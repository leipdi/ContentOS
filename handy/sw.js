// Damit die Seite auch ohne Internet aufgeht. Erst das Netz fragen, sonst die gemerkte Fassung nehmen. Anfragen an Supabase laufen hier nie durch.
const NAME = 'contentos-handy', FILES = ['./', 'handy.css', 'mona-sans.woff2', 'mona-sans-ext.woff2', 'shared.js', 'logos.js', 'merge.js', 'daten.js', 'handy.js', 'icon.svg', 'icon.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location); if (e.request.method !== 'GET' || !u.href.startsWith(base.href) || !(u.href.slice(base.href.length).split('?')[0] === '' || FILES.includes(u.href.slice(base.href.length)))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))) } return r }).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || Response.error()));
});
