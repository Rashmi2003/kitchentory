self.addEventListener('push', event => {
  let data = { title: 'Kitchentory', body: 'You have a new household notification.', url: '/' };
  try { data = event.data ? event.data.json() : data; } catch {}
  event.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: '/favicon.svg', data: { url: data.url || '/' } }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.url || '/'));
});
