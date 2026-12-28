/* Room Measure service worker: lets the app open without signal (your rooms are kept on the device and sync when back online).
   Data from /api is never cached here. */
const CACHE = 'rm-shell-v2';
const SHELL = ['/login', '/login.js', '/theme.css', '/fonts/archivo.woff2', '/app.js', '/pwa.js', '/vendor/jspdf.umd.min.js', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => undefined).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/logout') return;

  // Always try the network first (so updates arrive straight away); fall back to the saved copy when offline
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok && !res.redirected && res.type === 'basic') {
        const key = req.mode === 'navigate' ? (url.pathname === '/' || url.pathname === '/index.html' ? '/' : url.pathname) : url.pathname;
        const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy));
      }
      return res;
    }).catch(async () => {
      const key = req.mode === 'navigate' ? (url.pathname === '/login' ? '/login' : '/') : url.pathname;
      return (await caches.match(key)) || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }),
  );
});
