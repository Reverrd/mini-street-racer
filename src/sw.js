// Keeps a full copy of the game on the device. The build (vite.config.js) fills in VERSION and FILES,
// so any change to the game changes this file, and that is how browsers notice an update.
const PREFIX = 'mini-street-racer-', CACHE = PREFIX + '__VERSION__', FILES = __FILES__;

// All or nothing: if one download fails, the old copy stays in use and the browser tries again later.
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()),
));

// Other games on the same address may have their own copies, so only clear ours.
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener('fetch', (e) => {
  const { request: r } = e;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  const key = r.mode === 'navigate' ? './' : r;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true, ignoreVary: true })).then((hit) => hit || fetch(r)));
});
