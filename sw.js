// Network first, cache as the fallback: you always get the newest build when online, and the game still opens offline.
// Bump VERSION with each release so old caches are cleared.
const VERSION = 'sixes-v4';
// Every BG Studios app shares the brijeshgor-cpu.github.io origin and so one Cache Storage. This worker deletes only
// its own older caches (names starting 'sixes-v') and reads only from its own named cache, never the global
// caches.match(), so updating it never removes another app's offline copy.
const fromCache = (req, opts) => caches.open(VERSION).then((c) => c.match(req, opts));
const CORE = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'version.json', 'icons/icon-192.png',
  'src/ui/main.js', 'src/ui/render.js', 'src/ui/audio.js', 'src/ui/store.js', 'src/ui/board.js',
  'src/engine/rng.js', 'src/engine/geometry.js', 'src/engine/config.js', 'src/engine/timing.js', 'src/engine/shots.js',
  'src/engine/fielding.js', 'src/engine/bowling.js', 'src/engine/outcome.js', 'src/engine/game.js', 'src/engine/explain.js'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('sixes-v') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('version.json')) return;   // leaderboard and fonts go straight to the network
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => fromCache(e.request, { ignoreSearch: true })));
});
