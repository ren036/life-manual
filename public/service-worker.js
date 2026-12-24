const BUILD_VERSION = new URL(self.location.href).searchParams.get('v') || 'v11';
const CACHE_NAME = `life-manual-${BUILD_VERSION}`;
// These files are immutable by photo ID. Keep them across app releases.
const GALLERY_CACHE = 'life-manual-gallery-v1';
const isPhoto = (path) => /^\/gallery\/\d+\.webp$/.test(path);
const INDEX = '/offline-assets.json';
async function download(path, signal) {
  const response = await fetch(path, { cache: 'reload', signal });
  const type = response.headers.get('content-type') || '';
  if (
    !response.ok ||
    (path !== '/' && type.includes('text/html')) ||
    (/\.m?js$/.test(path) && !type.includes('javascript')) ||
    (path.endsWith('.css') && !type.includes('text/css')) ||
    (isPhoto(path) && !type.startsWith('image/'))
  )
    throw Error('资源不可用 ' + path);
  return response;
}

async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
}

async function fill(cache, paths, required = false, entry, signal) {
  const present = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const queue = paths.filter((path) => !present.has(path));
  async function worker() {
    while (queue.length && !signal?.aborted) {
      const path = queue.shift();
      async function save() {
        const response = await download(path, signal);
        if (path === '/' && !(await response.clone().text()).includes(entry))
          throw Error('版本不匹配');
        await cache.put(path, response);
      }
      if (required) await retry(save);
      else await save().catch(() => {}); // Optional resources can be completed from Settings.
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
}
async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  const illustrations = [
    'recipe',
    'document',
    'note',
    'eggs',
    'wings',
    'greens',
    'noodles',
    'camera',
    'top',
    'bowl',
    'detail',
    'cake',
    'half',
    'full',
    'sit',
    'turn',
  ].map((name) => '/studio/' + name + '.webp');
  // The HTML and build manifest must refer to the same release before activation.
  const manifest = await retry(async () => (await download(INDEX)).json());
  const response = await retry(() => download('/'));
  const html = await response.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"#]+)"/g)].map((match) => match[1]);
  if (manifest.version !== BUILD_VERSION || !assets.includes(manifest.entry))
    throw Error('版本不匹配');
  const core = [
    '/',
    ...new Set([
      ...assets,
      ...(manifest.deferred ?? []),
      ...(manifest.icons ?? []),
      '/manifest.webmanifest',
    ]),
  ];
  await fill(cache, core.slice(1), true);
  await cache.put('/', response);
  await cache.put(
    INDEX,
    new Response(JSON.stringify({ ...manifest, core }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  // Optional previews must not hold an otherwise usable update in "installing".
  const optional = new AbortController();
  const timeout = setTimeout(() => optional.abort(), 8000);
  try {
    await fill(cache, [...manifest.reader, ...illustrations], false, undefined, optional.signal);
  } finally {
    clearTimeout(timeout);
  }
}

async function repair(group) {
  const cache = await caches.open(CACHE_NAME);
  const index = await cache.match(INDEX);
  if (!index) return cacheAppShell();
  const manifest = await index.json();
  if (!['core', 'ocr', 'pdf'].includes(group)) throw Error('未知资源');
  await fill(cache, manifest[group], group === 'core', manifest.entry);
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheAppShell());
});

self.addEventListener('message', (event) => {
  const { type, group } = event.data ?? {};
  if (type === 'CACHE_RESOURCES') {
    event.waitUntil(
      repair(group).then(
        () => event.ports[0]?.postMessage(true),
        () => event.ports[0]?.postMessage(false),
      ),
    );
  }
  if (type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith('life-manual-') && key !== CACHE_NAME && key !== GALLERY_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname === '/version.json' ||
    url.protocol === 'blob:'
  )
    return;

  // Browsing never pins photos. Only the download manager writes this cache.
  const photoPath = url.pathname.replace(/^\/gallery-preview\//, '/gallery/');
  if (isPhoto(photoPath)) {
    event.respondWith(
      caches
        .match(photoPath, { cacheName: GALLERY_CACHE, ignoreVary: true })
        .then((cached) => cached || fetch(event.request)),
    );
    return;
  }
  const cacheName = CACHE_NAME;
  const fetchAndCache = async () => {
    const response = await fetch(event.request);
    if (response.status === 200) {
      try {
        const cache = await caches.open(cacheName);
        if (!response.headers.get('content-type')?.includes('text/html'))
          await cache.put(event.request, response.clone());
      } catch {
        /* A full cache must not block a successful network response. */
      }
    }
    return response;
  };

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = await caches.match('/', { cacheName, ignoreVary: true });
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
    // Static bundles use hashed names. Module requests may include an Origin header
    // that was absent when the worker populated the cache during installation.
    caches
      .match(event.request, {
        cacheName,
        ignoreVary: url.pathname.startsWith('/assets/'),
      })
      .then(async (cached) => {
        if (cached) return cached;
        return fetchAndCache();
      }),
  );
});
