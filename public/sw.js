// Michis service worker. The server replaces %BUILD% with a hash of the shipped files,
// so every deploy gets a new cache name and new /v/<build>/ URLs: nothing to bump by hand.
const VERSION = 'michis-%BUILD%';
const V = '/v/%BUILD%/';
const NAV_TIMEOUT = 3000;
const SHELL = [
  '/', '/manifest.webmanifest',
  '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
  ...[
    'styles.css', 'fonts/fredoka-latin.woff2',
    'js/main.js', 'js/art.js', 'js/audio.js', 'js/api.js', 'js/board.js', 'js/hints.js', 'js/hint-view.js', 'js/fx.js', 'js/levels.js',
    'js/nav.js', 'js/rules.js', 'js/sequence.js', 'js/progress.js', 'js/badges.js', 'js/storage.js', 'js/install.js', 'js/theme.js', 'js/ui.js', 'js/dev-fixture.js',
    'js/screens/home.js', 'js/screens/game.js', 'js/screens/friends.js',
    'js/screens/settings.js', 'js/screens/collection.js',
    'sounds/x.mp3', 'sounds/x-off.mp3', 'sounds/violate.mp3', 'sounds/button.mp3', 'sounds/win.mp3',
    'sounds/mrrp.mp3', 'sounds/meow-win.mp3', 'sounds/meow-01.mp3', 'sounds/meow-02.mp3', 'sounds/meow-03.mp3', 'sounds/meow-04.mp3',
    'sounds/meow-05.mp3', 'sounds/meow-06.mp3', 'sounds/meow-07.mp3', 'sounds/meow-08.mp3', 'sounds/meow-09.mp3', 'sounds/meow-10.mp3', 'sounds/meow-11.mp3',
    'levels/index.json', 'levels/campaign.json', 'levels/daily.json',
    'levels/endless-0.json', 'levels/endless-1.json', 'levels/endless-2.json', 'levels/endless-3.json',
  ].map((p) => V + p),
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

  // versioned files never change under the same URL: cache first
  if (url.pathname.startsWith('/v/')) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req).catch(() => null);
      if (res && res.ok) { cache.put(req, res.clone()); return res; }
      // a page from another build asking while the server is down: our copy of that file will do
      return (await cache.match(url.pathname.replace(/^\/v\/[^/]+\//, V))) || res || Response.error();
    })());
    return;
  }

  // Navigations: network first so a new deploy shows up, the cached shell when the server cannot
  // serve it. Being down takes three shapes: no answer at all, a slow one, or an error page sent by
  // the CDN in its place (502, 522...), so anything but a quick ok counts as down.
  // The shell is only stored at install, next to its own files: caching a newer one here would leave
  // it pointing at files this cache does not have.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const shell = await (await caches.open(VERSION)).match('/');
      if (!shell) return fetch(req);
      const slow = new Promise((resolve) => { setTimeout(resolve, NAV_TIMEOUT); });
      const res = await Promise.race([fetch(req).catch(() => null), slow]);
      return res && res.ok ? res : shell;
    })());
    return;
  }

  // manifest and icons: cached, refreshed in the background
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    const refresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; });
    if (hit) { refresh.catch(() => {}); return hit; }
    return refresh;
  })());
});
