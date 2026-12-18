/* Lalily Flowers v2.0 service worker.
   Hanya menyimpan file aplikasi (tidak menyentuh localStorage/IndexedDB data pesanan). */
const CACHE = 'lalily-mobile-v2-0-1-20261218';
const CORE = [
  './', './index.html', './manifest.json', './manifest.json?v=4',
  './css/lf-final.css?v=2.0.1', './js/lf-core.js?v=2.0.1', './js/lf-docs.js?v=2.0.1',
  './assets/lalily-logo.png?v=2.0.1', './assets/terima-kasih.png?v=2.0.1',
  './assets/bank-bca.png?v=2.0.1', './assets/bank-seabank.png?v=2.0.1',
  './assets/fonts/NotoSans-Variable.ttf?v=2.0.1',
  './icon-180-v4.png', './icon-192-v4.png', './icon-512-v4.png'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('lalily-mobile-') && k !== CACHE).map(k => caches.delete(k))))
])));
/* Jaringan dulu (selalu cek versi terbaru), cadangan cache saat offline. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? './index.html' : req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req.mode === 'navigate' ? './index.html' : req);
      if (hit) return hit;
      if (req.mode === 'navigate') { const idx = await caches.match('./'); if (idx) return idx; }
      throw err;
    }
  })());
});
