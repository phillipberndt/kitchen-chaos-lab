// Service worker: keeps every file of the build in a cache on the first visit, so the game starts
// offline and can be installed as an app. vite.config.ts writes it into dist/ with FILES (the
// build's files) and VERSION (a hash of them) filled in; a new build is a new cache. The new worker
// waits until every tab of the old version is closed, so a running page never loses a file it
// loads later.
const FILES = self.__FILES__, CACHE = `kcl-${self.__VERSION__}`;

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // A page load (with a share link in its address, say) gets index.html.
  const key = req.mode === 'navigate' ? './' : req;
  ev.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: req.mode === 'navigate' })).then((hit) => hit ?? fetch(req)));
});
