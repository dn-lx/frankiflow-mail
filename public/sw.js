// Retires the service worker of the old static app (cache frankiflow-mail-dev-v*).
// Browsers that still have it registered fetch this file on their next update check:
// it deletes the old caches, unregisters itself and reloads open tabs so they load the v2 app.
// Each step runs even if an earlier one fails.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.allSettled(keys.filter((k) => k.startsWith('frankiflow-mail')).map((k) => caches.delete(k)));
    } catch { /* cache storage unavailable: still unregister */ }
    try { await self.registration.unregister(); } catch { /* ignore */ }
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      await Promise.allSettled(clients.map((client) => client.navigate(client.url)));
    } catch { /* ignore */ }
  })());
});
