// Michis service worker: precache the shell, serve static files from cache first and
// refresh them in the background; the API is never cached.
const VERSION = 'michis-v3';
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
  // The CDN in front of the server caches static files for hours, so fetch every shell file
  // with a version query (a fresh CDN key) and store it under its plain URL.
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map(async (path) => {
      const res = await fetch(`${path}${path.includes('?') ? '&' : '?'}v=${VERSION}`, { cache: 'reload' });
      if (!res.ok) throw new Error(`precache failed: ${path}`);
      await cache.put(path, res);
    }));
    await self.skipWaiting();
  })());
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
    // Shell files are versioned by the install step: serve them from cache, never refresh them
    // from the network (the CDN could hand back a stale copy). Anything else goes to the network.
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
