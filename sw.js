const CACHE = 'dk-v12';
const ASSETS = ['./', 'index.html', 'style.css?v=12', 'app.js?v=12', 'categories.json', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
// 網路優先，離線時用快取（含已讀過的每日資料）
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = url.origin === location.origin;
  const flag = url.hostname === 'flagcdn.com';
  if (!same && !flag) return;
  e.respondWith(fetch(e.request, same ? { cache: 'no-cache' } : undefined).then((r) => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
