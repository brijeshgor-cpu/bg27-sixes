// Network first, cache as the fallback: you always get the newest build when online, and the game still opens offline.
// Bump VERSION with each release so old caches are cleared.
const VERSION = 'sixes-v1';
const CORE = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'version.json', 'icons/icon-192.png',
  'src/ui/main.js', 'src/ui/render.js', 'src/ui/audio.js', 'src/ui/store.js', 'src/ui/board.js',
  'src/engine/rng.js', 'src/engine/geometry.js', 'src/engine/config.js', 'src/engine/timing.js', 'src/engine/shots.js',
  'src/engine/fielding.js', 'src/engine/bowling.js', 'src/engine/outcome.js', 'src/engine/game.js', 'src/engine/explain.js'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return;   // leaderboard and fonts go straight to the network
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
