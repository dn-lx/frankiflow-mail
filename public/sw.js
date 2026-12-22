// FrankiFlow Mail service worker: new-mail notifications only.
// It has no fetch handler and caches nothing, so private mail never reaches Cache Storage.
// It replaces the retiring worker of the old static app: it removes that app's caches and takes
// over open tabs at once, without reloading or navigating them (open drafts stay untouched).
// The push payload is only read for its language; the notification text, icons and the page a
// click opens are fixed here and never come from the payload.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.allSettled(keys.filter((k) => k.startsWith('frankiflow-mail')).map((k) => caches.delete(k)));
    } catch { /* cache storage unavailable: still take over */ }
    try { await self.clients.claim(); } catch { /* ignore */ }
  })());
});

const TEXT = {
  de: { title: 'FrankiFlow Mail', body: 'Neue E-Mail eingegangen.' },
  en: { title: 'FrankiFlow Mail', body: 'You have new mail.' },
};

self.addEventListener('push', (event) => {
  let language = 'en';
  try {
    const data = event.data ? event.data.json() : null;
    if (data && data.language === 'de') language = 'de';
  } catch { /* unreadable payload: generic English notification */ }
  const text = TEXT[language];
  event.waitUntil(self.registration.showNotification(text.title, {
    body: text.body,
    lang: language,
    icon: '/mail-icon-192.png',
    badge: '/mail-badge.png',
    tag: 'new-mail',
    renotify: true,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const inbox = new URL('/mail/', self.location.origin).href;
    let windows = [];
    try {
      windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    } catch { /* fall through to opening a window */ }
    // Focus an open window as it is: navigating it would discard an unsent draft.
    const open = windows.find((c) => c.url.startsWith(inbox)) || windows[0];
    if (open && typeof open.focus === 'function') {
      try { await open.focus(); return; } catch { /* try a new window */ }
    }
    await self.clients.openWindow(inbox);
  })());
});
