import { modelAsset } from './models.js';

const json = (data, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const fail = (error, status) => json({ error }, status);
const encoder = new TextEncoder();

async function matches(expected, supplied) {
  if (!supplied || supplied.length > 200) return false;
  const values = await Promise.all([expected, supplied].map((s) => crypto.subtle.digest('SHA-256', encoder.encode(s))));
  const a = new Uint8Array(values[0]), b = new Uint8Array(values[1]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i] ^ b[i];
  return different === 0;
}

async function readLocation(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const decoder = new TextDecoder();
  let body = '', size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 256) throw new Error('Body too large');
      body += decoder.decode(value, { stream: true });
    }
    const { lat, lng } = JSON.parse(body + decoder.decode());
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Invalid coordinates');
    return { latitude: +lat.toFixed(3), longitude: +lng.toFixed(3) };
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/models/')) return modelAsset(request, url.pathname);
    if (url.pathname === '/api/health' && request.method === 'GET') return json({ ok: true });
    if (url.pathname === '/api/places/status' && request.method === 'GET') return json({ enabled: Boolean(env.GOOGLE_PLACES_KEY && env.PLACES_ACCESS_CODE) });
    if (url.pathname !== '/api/places/nearby') {
      return url.pathname.startsWith('/api/') ? fail('Endpoint not found.', 404) : env.ASSETS.fetch(request);
    }
    if (request.method !== 'POST') return fail('Use POST.', 405);
    if (!env.GOOGLE_PLACES_KEY || !env.PLACES_ACCESS_CODE) return fail('Nearby suggestions are off. You can enter the place manually.', 503);
    if (request.headers.get('Origin') !== url.origin) return fail('Invalid request origin.', 403);
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return fail('Expected JSON.', 415);
    const supplied = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!await matches(env.PLACES_ACCESS_CODE, supplied)) return fail('Enter the nearby search access code in Settings.', 401);
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const limit = await env.PLACES_LIMIT.limit({ key: ip });
    if (!limit.success) return fail('Too many searches. Try again in a minute.', 429);
    let center;
    try { center = await readLocation(request); }
    catch { return fail('Invalid coordinates.', 400); }
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_PLACES_KEY,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.attributions',
        },
        body: JSON.stringify({
          includedTypes: ['restaurant', 'cafe', 'bakery', 'meal_takeaway'],
          maxResultCount: 6, rankPreference: 'DISTANCE',
          locationRestriction: { circle: { center, radius: 500 } },
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) return fail('Google Maps couldn’t return nearby places. Try again or enter a name.', 502);
      const { places = [] } = await response.json();
      // Names are only displayed in the search results and are never copied to the journal.
      return json({ places: places.filter(({ id }) => typeof id === 'string' && id.length <= 250).map(({ id, displayName, attributions }) => ({
        id, name: displayName?.text || 'Unnamed place', attributions: (attributions || []).map(({ provider, providerUri }) => ({ provider, providerUri })),
      })) });
    } catch { return fail('Nearby search is unavailable. Enter the place manually.', 502); }
  },
};
