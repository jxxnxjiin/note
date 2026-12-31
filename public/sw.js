/* 푸시 알림을 받아서 보여 주고, 누르면 그 페이지를 연다. 화면 파일은 저장해 두지 않는다. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try {
    d = e.data.json();
  } catch {}
  e.waitUntil(
    self.registration.showNotification(d.title || '팀 노트', {
      body: d.body || '',
      tag: d.id,
      icon: '/icon-192.png',
      data: { page: d.page || 'inbox' },
    }),
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = '/#' + e.notification.data.page;
  e.waitUntil(
    (async () => {
      const [w] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!w) return self.clients.openWindow(to);
      await w.focus();
      return w.navigate(to).catch(() => self.clients.openWindow(to));
    })(),
  );
});
