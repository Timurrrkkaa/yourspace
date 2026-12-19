// Service worker: shows a notification when a push arrives, even if YourSpace is closed.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { /* not JSON */ }
  event.waitUntil((async () => {
    // Is this very conversation open and visible right now? The chat id is in the page URL (#social/<chatId>).
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const viewing = !!d.tag && wins.some(c => c.visibilityState === 'visible' && c.url.includes('#social/' + d.tag));
    // Chromium lets us skip the notification when a page is visible; Safari insists on one, so we hide it right away.
    if (viewing && /Chrome|Chromium|Edg\//.test(self.navigator.userAgent)) return;
    await self.registration.showNotification(d.title || 'YourSpace', {
      body: d.body || 'You have a new message.',
      tag: d.tag || 'yourspace',
      data: { url: d.url || '/#social' },
      silent: viewing,
    });
    if (viewing) (await self.registration.getNotifications({ tag: d.tag })).forEach(n => n.close());
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/#social';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
