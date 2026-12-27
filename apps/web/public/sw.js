const RAW_CACHE_VERSION = '__BXA_SW_CACHE_VERSION__';
const CACHE_NAME = RAW_CACHE_VERSION.startsWith('__') ? 'bxa-pitwall-v12' : RAW_CACHE_VERSION;
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // API, WebSocket, version manifest, and OG endpoints stay strictly network-only.
  // Offline judge commands remain queued in the IndexedDB LocalFirstCommandOutbox.
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/ws') ||
    url.pathname.startsWith('/og') ||
    url.pathname === '/version.json'
  ) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(JSON.stringify({ ok: false, offline: true }), {
            status: 503,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          }),
      ),
    );
    return;
  }

  // Deep SPA navigations (/tournaments/*, /events, /tools, etc.):
  // Network-first with cached /index.html fallback for offline basement venues.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const contentType = res.headers.get('content-type') || '';
          if (
            res &&
            res.ok &&
            res.type === 'basic' &&
            contentType.includes('text/html') &&
            !url.searchParams.has('og')
          ) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const fallback = (await cache.match('/index.html')) || (await cache.match('/'));
          if (fallback) {
            return fallback;
          }
          return new Response('Offline — Beyblade X Arena', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }),
    );
    return;
  }

  // Static app shell & bundled assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(
          () =>
            cached ||
            new Response('', {
              status: 503,
              statusText: 'Offline',
            }),
        );
      return cached || networkFetch;
    }),
  );
});
