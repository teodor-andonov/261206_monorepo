// The build supplies version and files, including fingerprinted app bundles.
const prefix = "penbook:" + self.registration.scope + ":";
const cacheName = prefix + version;
const shell = new URL("./index.html", self.registration.scope).href;
const precached = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll([...precached]))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate" && (new URL(request.url).pathname === new URL(shell).pathname
      || new URL(request.url).pathname === new URL(self.registration.scope).pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match(shell)));
  } else if (precached.has(request.url) && request.url !== shell) {
    // These same-origin build files are immutable within this cache version.
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(request.url, { ignoreVary: true })) ?? fetch(request)));
  }
});
