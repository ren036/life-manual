const BUILD_VERSION = new URL(self.location.href).searchParams.get('v') || 'v11';
const CACHE_NAME = `life-manual-${BUILD_VERSION}`;
// These files are immutable by photo ID. Keep them across app releases.
const GALLERY_CACHE = 'life-manual-gallery-v1';
const isPhoto = (path) => /^\/gallery\/\d+\.webp$/.test(path);
const INDEX = '/offline-assets.json';
function validate(path, response) {
  const type = response.headers.get('content-type') || '';
  if (
    !response.ok ||
    (path !== '/' && type.includes('text/html')) ||
    (/\.m?js$/.test(path) && !type.includes('javascript')) ||
    (path.endsWith('.css') && !type.includes('text/css')) ||
    ((isPhoto(path) || path.startsWith('/icons/')) && !type.startsWith('image/'))
  )
    throw Error('资源不可用 ' + path);
  return response;
}

// A slow, still flowing script should not restart from byte zero every 12 seconds.
async function download(path, consume, { fresh = false, required = true, onBytes } = {}) {
  const controller = new AbortController();
  const url = fresh ? path + '?build=' + encodeURIComponent(BUILD_VERSION) : path;
  let timer;
  function resetDeadline() {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), required ? 12000 : 60000);
  }
  resetDeadline();
  try {
    const response = await fetch(url, {
      cache: required ? 'no-store' : 'no-cache',
      signal: controller.signal,
    });
    validate(path, response);
    // Keep the original response (including its URL and headers) for Cache Storage.
    // Only monitor small application bundles. Large optional files stream directly to cache.
    if (required && path.startsWith('/assets/') && response.body) {
      const reader = response.clone().body.getReader();
      resetDeadline();
      let received = 0;
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        resetDeadline();
        received += chunk.value.byteLength;
        onBytes?.(received);
      }
    }
    return await consume(response);
  } catch (error) {
    if (controller.signal.aborted) throw Error('下载超时 ' + path);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt === 2 || error.name === 'QuotaExceededError') throw error;
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
}

async function notify(data) {
  if (!self.clients) return;
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients)
    client.postMessage({ type: 'UPDATE_PROGRESS', version: BUILD_VERSION, ...data });
}

async function reuseAssets(cache, paths) {
  const active = self.registration?.active;
  const previous = active && new URL(active.scriptURL).searchParams.get('v');
  if (!previous || previous === BUILD_VERSION) return;
  // Only content-hashed Vite bundles can be reused without revalidation.
  await Promise.all(
    paths
      .filter((path) => path.startsWith('/assets/'))
      .map(async (path) => {
        try {
          const cached = await caches.match(path, {
            cacheName: 'life-manual-' + previous,
            ignoreVary: true,
          });
          if (cached) await cache.put(path, validate(path, cached));
        } catch {
          // A missing or invalid copy falls back to the network.
        }
      }),
  );
}

const parallel = 6;
function trackDownload(queue, total, { sizes, fileRetries = 0 }) {
  const reused = total - queue.length;
  let done = reused;
  const size = queue.every((path) => sizes?.[path] > 0)
    ? queue.reduce((sum, path) => sum + sizes[path], 0)
    : 0;
  const received = new Map();
  const remaining = new Set(queue);
  const samples = [{ at: Date.now(), bytes: 0 }];
  let bytes = 0;
  let pending;
  function send(retryFile) {
    clearTimeout(pending);
    pending = undefined;
    const at = Date.now();
    while (samples.length > 1 && samples[1].at <= at - 2000) samples.shift();
    const elapsed = at - samples[0].at;
    const speed = elapsed > 0 ? Math.round(((bytes - samples[0].bytes) * 1000) / elapsed) : 0;
    samples.push({ at, bytes });
    // Workers consume the queue in order. The first remaining paths are in flight.
    const active = [...remaining].slice(0, parallel);
    void notify({ done, total, reused, bytes, size, speed, active, fileRetries, retryFile }).catch(
      () => {},
    );
  }
  send();
  return (path, count, complete = false, retrying = false) => {
    if (retrying) {
      fileRetries++;
      send(path);
      return;
    }
    // Retrying a file may repeat the same prefix. Count it only once.
    const previous = received.get(path) ?? 0;
    const next = size ? Math.min(sizes[path], count) : 0;
    if (next > previous) {
      bytes += next - previous;
      received.set(path, next);
    }
    if (complete) {
      remaining.delete(path);
      done++;
      send();
    } else if (next > previous) {
      // Flush the last chunk in a burst even if the connection then stalls.
      pending ??= setTimeout(send, 200);
    }
  };
}

async function fill(cache, paths, required = false, entry, install) {
  const present = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  if (install) {
    await reuseAssets(
      cache,
      paths.filter((path) => !present.has(path)),
    );
    for (const request of await cache.keys()) present.add(new URL(request.url).pathname);
  }
  const queue = paths.filter((path) => !present.has(path));
  const progress = install && trackDownload(queue, paths.length, install);
  async function worker() {
    while (queue.length) {
      const path = queue.shift();
      async function save(attempt) {
        if (attempt) progress?.(path, 0, false, true);
        await download(
          path,
          async (response) => {
            if (path === '/' && !(await response.clone().text()).includes(entry))
              throw Error('版本不匹配');
            await cache.put(path, response);
          },
          { required, onBytes: (count) => progress?.(path, count) },
        );
      }
      if (required) {
        await retry(save);
        progress?.(path, Infinity, true);
      } else await save().catch(() => {}); // Optional resources can be completed from Settings.
    }
  }
  await Promise.all(Array.from({ length: parallel }, worker));
}

// Copy only unchanged local extras before the previous cache is removed.
// Neither a cache miss nor a failed optional copy may block an upgrade.
async function preserveExtras() {
  const cache = await caches.open(CACHE_NAME);
  const index = await cache.match(INDEX);
  if (!index) return;
  const { previousCache, fingerprints, reader } = await index.json();
  if (!previousCache || previousCache === CACHE_NAME || !fingerprints) return;
  const queue = [...Object.keys(fingerprints), ...reader];
  async function copy() {
    while (queue.length) {
      const path = queue.shift();
      try {
        const cached = await caches.match(path, { cacheName: previousCache, ignoreVary: true });
        if (!cached) continue;
        validate(path, cached);
        if (fingerprints[path]) {
          const hash = await crypto.subtle.digest('SHA-256', await cached.clone().arrayBuffer());
          const hex = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join(
            '',
          );
          if (hex !== fingerprints[path]) continue;
        } else if (!path.startsWith('/assets/')) continue;
        await cache.put(path, cached);
      } catch {
        // cacheExtras will request missing files after launch.
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, copy));
}
async function cacheExtras() {
  const cache = await caches.open(CACHE_NAME);
  const index = await cache.match(INDEX);
  if (!index) return;
  const manifest = await index.json();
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
  await fill(cache, [
    ...(manifest.icons ?? []),
    '/manifest.webmanifest',
    ...illustrations,
    ...manifest.reader,
  ]);
}

async function cacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  // A CDN may briefly serve HTML and a manifest from different deployments.
  const { manifest, response, assets, fileRetries } = await retry(async (attempt) => {
    void notify({ shell: true, fileRetries: attempt }).catch(() => {});
    const [manifest, page] = await Promise.all([
      download(INDEX, (res) => res.json(), { fresh: attempt > 0 }),
      download('/', async (res) => ({ response: res, html: await res.clone().text() }), {
        fresh: attempt > 0,
      }),
    ]);
    const assets = [...page.html.matchAll(/(?:src|href)="(\/assets\/[^"#]+)"/g)].map(
      (match) => match[1],
    );
    if (
      manifest.version !== BUILD_VERSION ||
      !assets.includes(manifest.entry) ||
      (manifest.versionedShell && !page.html.includes(`data-build="${BUILD_VERSION}"`))
    )
      throw Error('版本不匹配');
    return { manifest, response: page.response, assets, fileRetries: attempt };
  });
  const core = ['/', ...new Set([...assets, ...(manifest.deferred ?? [])])];
  await fill(cache, core.slice(1), true, manifest.entry, { ...manifest, fileRetries });
  const active = self.registration?.active;
  const previous = active && new URL(active.scriptURL).searchParams.get('v');
  const previousCache = previous ? 'life-manual-' + previous : undefined;
  await cache.put('/', response);
  await cache.put(
    INDEX,
    new Response(JSON.stringify({ ...manifest, core, previousCache }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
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
  event.waitUntil(
    cacheAppShell().catch(async (error) => {
      const reason =
        error.name === 'QuotaExceededError'
          ? 'storage'
          : error.message === '版本不匹配'
            ? 'version'
            : error.message.startsWith('下载超时')
              ? 'timeout'
              : 'download';
      await notify({ reason }).catch(() => {});
      throw error;
    }),
  );
});

let extras;
self.addEventListener('message', (event) => {
  const { type, group } = event.data ?? {};
  if (type === 'CACHE_EXTRAS') {
    extras ??= cacheExtras().finally(() => {
      extras = undefined;
    });
    event.waitUntil(extras);
  }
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
    preserveExtras()
      .catch(() => {})
      .then(() => caches.keys())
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
