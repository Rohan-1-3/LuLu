const VERSION = 'lulu-shell-v6';
const RUNTIME = 'lulu-runtime-v2';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'journal.js', 'db.js', 'places.js', 'places.json', 'speech.js', 'silence.js', 'voice.js', 'draw.js',
  'ai.js', 'ai.worker.js?v=4', 'fonts/anek-latin.woff2', 'manifest.webmanifest', 'privacy.html', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('lulu-') && key !== VERSION && key !== RUNTIME) await caches.delete(key);
    // The dish model is gone, so free the space its files took. The speech model stays.
    if (await caches.has('transformers-cache')) {
      const models = await caches.open('transformers-cache');
      for (const request of await models.keys()) if (request.url.includes('clip-vit')) await models.delete(request);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const local = url.origin === location.origin;
  const modelRuntime = local && url.pathname.startsWith('/api/models/v2/') &&
    /\.(?:js|mjs|wasm)$/.test(url.pathname);
  if (request.method !== 'GET' || request.headers.has('range') ||
      (!local && url.hostname !== 'cdn.jsdelivr.net') ||
      (local && url.pathname.startsWith('/api/') && !modelRuntime)) return;
  const cacheName = !local || modelRuntime ? RUNTIME : VERSION;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached && cacheName !== VERSION) return cached;
    try {
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') await cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      if (cached) return cached;
      if (request.mode === 'navigate') return await cache.match('./') || Response.error();
      throw error;
    }
  })());
});
