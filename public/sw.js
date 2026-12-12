const VERSION = 'lulu-shell-v4';
const RUNTIME = 'lulu-runtime-v1';
const OCR = 'lulu-ocr-v1';
const SHELL = [
  './', 'index.html', 'styles.css', 'app.js', 'journal.js', 'db.js', 'places.js',
  'ai.js', 'ai.worker.js?v=2', 'ocr.js', 'receipt.js', 'voice.js', 'speech.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'manifest.webmanifest', 'privacy.html', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-180.png',
];
const TESSERACT = [
  'tesseract.min.js', 'worker.min.js', 'lang/eng.traineddata.gz',
  ...['lstm', 'simd-lstm', 'relaxedsimd-lstm'].map((name) => 'core/tesseract-core-' + name + '.wasm.js'),
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await (await caches.open(VERSION)).addAll(SHELL);
    const ocr = await caches.open(OCR);
    const missing = [];
    for (const file of TESSERACT) {
      const url = './vendor/tesseract/' + file;
      if (!await ocr.match(url)) missing.push(url);
    }
    await ocr.addAll(missing).catch(() => {}); // The journal still installs on a slow connection.
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  const keep = [VERSION, RUNTIME, OCR];
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith('lulu-') && !keep.includes(key) && /^lulu-(v\d|shell-)/.test(key))
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  const local = url.origin === location.origin;
  const modelRuntime = local && url.pathname.startsWith('/api/models/v1/') &&
    /\.(?:js|mjs|wasm)$/.test(url.pathname);
  if (request.method !== 'GET' || request.headers.has('range') ||
      (!local && url.hostname !== 'cdn.jsdelivr.net' && url.hostname !== 'unpkg.com') ||
      (local && url.pathname.startsWith('/api/') && !modelRuntime)) return;
  const cacheName = !local || modelRuntime ? RUNTIME : url.pathname.includes('/vendor/tesseract/') ? OCR : VERSION;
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
