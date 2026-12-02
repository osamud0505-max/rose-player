// Only job: serve the generated notification covers (cover/*.png) from Cache Storage.
// Everything else goes straight to the network, so the app is never served stale.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.includes('/cover/')) return;
  e.respondWith(caches.open('rp-covers').then((c) => c.match(e.request.url)).then((r) => r || fetch(e.request)));
});
