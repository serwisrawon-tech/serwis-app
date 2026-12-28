// Only here so phones (Samsung Internet and others) offer "Install".
// It does not touch any request: the browser loads everything exactly as without it.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
