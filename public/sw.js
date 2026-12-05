// Michis service worker: precache the shell, serve static files from cache first and
// refresh them in the background; the API is never cached.
const VERSION = 'michis-v2';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'fonts/fredoka-latin.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'js/main.js', 'js/art.js', 'js/audio.js', 'js/api.js', 'js/board.js', 'js/fx.js', 'js/levels.js',
  'js/nav.js', 'js/rules.js', 'js/storage.js', 'js/ui.js', 'js/dev-fixture.js',
  'js/screens/home.js', 'js/screens/chapters.js', 'js/screens/game.js', 'js/screens/friends.js',
  'js/screens/settings.js', 'js/screens/collection.js',
  'levels/campaign.json', 'levels/daily.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return; // network only

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    const refresh = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    if (hit) { refresh.catch(() => {}); return hit; }
    try { return await refresh; } catch {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
