const CACHE_VERSION = 'arcade-v11';
const APP_CACHE = `${CACHE_VERSION}-app`;

const CORE_ASSETS = [
  '/',
  '/locallink',
  '/logo.jpg',
  '/site.webmanifest',
  '/favicon-16x16.png?v=3',
  '/favicon-32x32.png?v=3',
  '/apple-touch-icon.png?v=3',
  '/icon-192x192.png?v=3',
  '/icon-512x512.png?v=3',
  '/icon-maskable-192x192.png?v=3',
  '/icon-maskable-512x512.png?v=3',
  '/fonts/press_start_2p.woff2',
  '/tetris_music.mp3',
  '/snake_music.mp3',
  '/doodlejump_music.mp3',
  '/digger_music.mp3',
  '/xonix_music.mp3',
];

async function requiredAssets(cache) {
  const urls = new Set(CORE_ASSETS);
  for (const route of ['/', '/locallink']) {
    const page = await cache.match(route);
    if (!page) throw new Error('Missing application shell');
    const html = await page.text();
    for (const entry of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
      const url = new URL(entry[1], self.location.origin);
      if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) urls.add(url.href);
    }
  }
  return [...urls];
}

async function cacheAppShell() {
  const cache = await caches.open(APP_CACHE);
  await cache.addAll(CORE_ASSETS);
  await cache.addAll((await requiredAssets(cache)).filter(url => url.startsWith(self.location.origin)));
}

self.addEventListener('install', event => {
  // A waiting worker activates after clients close, including active matches.
  event.waitUntil(cacheAppShell());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'LOCALLINK_OFFLINE_CHECK' || !event.ports[0]) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(APP_CACHE);
      const results = await Promise.all((await requiredAssets(cache)).map(url => cache.match(url)));
      ready = results.every(Boolean);
    } catch { /* incomplete cache */ }
    event.ports[0].postMessage({ ready });
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => /^arcade-v\d+-app$/.test(key) && key !== APP_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(APP_CACHE);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? Response.error()),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request).then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(APP_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      });
    }),
  );
});
