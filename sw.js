/* Margin of Error — service worker.
   Network-first (so updates arrive), cache fallback (so it works offline).
   GitHub Pages serves every project of an account from one origin, so this worker
   must only ever touch its own caches: names carry a prefix plus this worker's scope. */
const PREFIX = 'margin-of-error:';
const SCOPE = new URL(self.registration ? self.registration.scope : self.location.href).pathname;
const VERSION = 'open-4';
const CACHE = PREFIX + SCOPE + ':' + VERSION;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/style.css', './css/depths.css', './css/light.css', './css/stage.css', './css/book.css', './css/act.css',
  './js/util.js', './js/engine.js', './js/graph.js', './js/relight.js', './js/act.js', './js/forge.js', './js/ingest.js', './js/notes.js', './js/shelf.js', './js/safe.js', './js/descent.js', './js/book.js', './js/courses.js', './js/lessons.js', './js/dive.js', './js/progress.js', './js/fx.js', './js/stage.js', './js/scene.js', './js/trip.js', './js/art.js', './js/audio.js', './js/ui.js', './js/pad.js', './js/app.js',
  './js/packs/emch212.js', './js/packs/math220.js',
  './vendor/pdfjs/pdf.js', './vendor/pdfjs/pdf.worker.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/icon.svg',
];
// Caches this worker owns: the current one, and older versions of this scope.
const isOwnOld = (k) => k !== CACHE && k.startsWith(PREFIX + SCOPE + ':');

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isOwnOld).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// A hung request on bad Wi-Fi should not block the game: navigations fall back to cache after a short wait.
function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  const isNav = req.mode === 'navigate';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // scripts and styles revalidate every time (a 304 is cheap): the HTTP cache must not serve an old script for 10 min
    const net = (isNav ? fetch(req) : fetch(req, { cache: 'no-cache' })).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    });
    try {
      return await (isNav ? Promise.race([net, timeout(4000)]) : net);
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (isNav) { const shell = await cache.match('./index.html'); if (shell) return shell; }
      return net; // nothing cached: surface the real network result or error
    }
  })());
});
