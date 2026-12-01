// Retires the service worker of the old static app (cache frankiflow-mail-dev-v*).
// Browsers that still have it registered fetch this file on their next update check:
// it deletes the old caches, unregisters itself and reloads open tabs so they load the v2 app.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('frankiflow-mail')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) client.navigate(client.url);
  })());
});
