const SHELL_CACHE = 'ridgehk-shell-v25';
const PAGE_CACHE = 'ridgehk-pages-v25';
const TILE_CACHE = 'ridgehk-offline-tiles-v1';

const SHELL_URLS = [
  '/',
  '/trails/',
  '/guides/',
  '/passport/',
  '/buddy/',
  '/assets/styles.css',
  '/assets/app.js',
  '/assets/fitness.js',
  '/assets/trail.js',
  '/assets/passport.js',
  '/assets/buddy.js',
  '/assets/distance-posts.json',
  '/assets/facilities.json',
  '/assets/enroute-icon.png',
  '/assets/icon.svg',
  '/manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => ![SHELL_CACHE, PAGE_CACHE, TILE_CACHE].includes(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. LandsD / Terrarium map tiles: Cache-First (for offline navigation packs!)
  if (
    url.hostname === 'mapapi.hkmapservice.gov.hk' ||
    url.hostname === 's3.amazonaws.com'
  ) {
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached || new Response('', { status: 504 }));
        })
      )
    );
    return;
  }

  // 2. MapLibre / Fonts CDN: Stale-While-Revalidate so offline map engine still loads
  if (
    url.hostname === 'unpkg.com' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(SHELL_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const net = fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || net;
        })
      )
    );
    return;
  }

  // 3. Same-origin HTML & static assets: Network-First with offline cache fallback
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/assets/')) {
      event.respondWith(
        caches.open(SHELL_CACHE).then((cache) =>
          cache.match(req).then((cached) => {
            const net = fetch(req)
              .then((res) => {
                if (res && res.ok) cache.put(req, res.clone());
                return res;
              })
              .catch(() => cached);
            return cached || net;
          })
        )
      );
      return;
    }

    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('/'))
        )
    );
  }
});
