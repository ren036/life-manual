const BUILD_VERSION = new URL(self.location.href).searchParams.get('v') || 'v11';
const CACHE_NAME = `life-manual-${BUILD_VERSION}`;
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg'];

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(APP_SHELL);
  const response = await fetch('/');
  const html = await response.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/[^"#]+)"/g)].map((match) => match[1]);
  await Promise.allSettled([...new Set(assets)].map((asset) => cache.add(asset)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const fetchAndCache = async () => {
    const response = await fetch(event.request);
    if (response.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(event.request, response.clone());
    }
    return response;
  };

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = (await caches.match(event.request)) || (await caches.match('/'));
        if (cached) return cached;
        try {
          return await fetchAndCache();
        } catch {
          return Response.error();
        }
      })(),
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(async (cached) => {
      if (cached) return cached;
      return fetchAndCache();
    }),
  );
});
