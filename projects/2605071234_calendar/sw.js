const CACHE_PREFIX = 'testlab-calendar-offline-';
const CACHE = CACHE_PREFIX + 'v1';
const asset = (path) => new URL(path, self.registration.scope).href;
const entry = asset('./');
const index = asset('./index.html');
const assets = [
  './index.html',
  './styles.css',
  './app.js',
  './testlab-theme.css',
].map(asset);
const shellAssets = ['../prototype-shell.css', '../prototype-shell.js'].map(asset);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await cache.addAll(assets);
    // The shared shell is provided by site assembly.
    await Promise.allSettled(shellAssets.map((url) => cache.add(url)));
  }));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key)),
  )));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  url.search = '';
  const navigation = request.mode === 'navigate' && [entry, index].includes(url.href);
  if (!navigation && !assets.includes(url.href) && !shellAssets.includes(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cacheKey = navigation ? index : url.href;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(cacheKey, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      const response = await cache.match(cacheKey);
      if (response) return response;
      throw error;
    }
  })());
});
