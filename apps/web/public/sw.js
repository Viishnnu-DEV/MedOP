/* global self,caches,fetch,URL */
const key = 'op-offline-v2';
self.addEventListener('activate', (e) =>
  e.waitUntil(caches.delete('op-offline-v1')),
);
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(key).then((c) => c.add('/offline.html'))),
);
self.addEventListener('fetch', (e) => {
  if (new URL(e.request.url).pathname === '/offline.html') {
    e.respondWith(
      caches.match('/offline.html').then((r) => r || fetch(e.request)),
    );
    return;
  }
  if (
    e.request.mode === 'navigate' &&
    !new URL(e.request.url).pathname.startsWith('/api/')
  )
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
});
