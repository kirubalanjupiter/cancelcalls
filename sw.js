/* Shows Web Push notifications for background/closed Chrome & Edge tabs. No page caching so updates appear immediately. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* empty or non-JSON push */ }
  const title = d.title || 'Cancel Call Management';
  const opts = {
    body: d.body || 'You have a new update',
    tag: d.tag || undefined,
    renotify: Boolean(d.tag),
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: d.url || 'dashboard.html' }
  };

  e.waitUntil(
    Promise.all([
      self.registration.showNotification(title, opts),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
        list.forEach(c => c.postMessage({ type: 'cc_push', tag: d.tag || '' }));
      })
    ])
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const targetUrl = e.notification.data?.url || 'dashboard.html';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
      const open = list.find(c => c.url.includes('dashboard.html'));
      if (open) {
        if (targetUrl.includes('#') && typeof open.navigate === 'function') {
          try { await open.navigate(targetUrl); } catch { /* ignore cross-origin/navigation restriction */ }
        }
        return open.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
