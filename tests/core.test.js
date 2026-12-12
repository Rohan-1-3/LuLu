import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, findDate } from '../public/receipt.js';
import { parseSpoken } from '../public/speech.js';
import { billTally, dishLabels, merge, validPin } from '../public/journal.js';
import worker from '../cloudflare/worker.js';

test('receipt prioritizes a payable total and accepts calendar dates only', () => {
  assert.deepEqual(parseReceipt('CORNER CAFE\nTAX INVOICE\n12/03/2026\nTOTAL 400\nGRAND TOTAL\n450.00\nCASH TOTAL 500.00\nCHANGE 50.00'), {
    place: 'Corner Cafe', total: 450, date: '2026-03-12',
  });
  assert.equal(findDate('2025-02-29'), null);
  assert.equal(findDate('02/29/24'), '2024-02-29');
  assert.equal(parseReceipt('Cafe\nNET PAYABLE NPR 0.00').total, 0);
});

test('spoken descriptions parse price, rating and intent without mistaking a place name for a price', () => {
  assert.deepEqual(parseSpoken('Momo at Corner Café, 450, four stars, would eat again'), {
    dish: 'Momo', place: 'Corner Café', price: 450, rating: 4, again: 'yes',
  });
  assert.deepEqual(parseSpoken('We ate pizza at 1905 Cafe. It cost four hundred rupees. Four out of five stars. I wouldn’t order it again.'), {
    dish: 'Pizza', place: '1905 Cafe', price: 400, rating: 4, again: 'no',
  });
  assert.equal(parseSpoken('Momo at 1905 Cafe').price, undefined);
});

test('journal supports pinned coordinates, case-insensitive dish labels, and a 50/50 split', () => {
  assert.equal(validPin({ lat: 0, lng: 0 }), true);
  assert.equal(validPin({ lat: 91, lng: 0 }), false);
  assert.equal(validPin({ lat: '1', lng: 0 }), false);
  assert.deepEqual(dishLabels('Momo, momo\nPizza, , chow mein'), ['Momo', 'Pizza', 'chow mein']);
  assert.deepEqual(billTally([{ paidBy: 'A', price: 501.01 }, { paidBy: 'B', price: 201 }, { paidBy: 'C', price: 80 }], 'A', 'B'), {
    mine: 501.01, theirs: 201, balance: 150, excluded: 1, count: 2,
  });
});

test('backup merge preserves both ratings and a newer explicit rating removal', () => {
  const a = { id: '1', updatedAt: 3, dish: 'New', ratings: [{ n: 'A', s: 4, at: 1 }, { n: 'B', s: 2 }] };
  const b = { id: '1', updatedAt: 2, dish: 'Old', ratings: [{ n: 'A', s: 0, at: 2 }] };
  const result = merge(a, b);
  assert.equal(result.dish, 'New');
  assert.deepEqual(result.ratings, [{ n: 'A', s: 0, at: 2 }, { n: 'B', s: 2 }]);
});

const url = 'https://lulu.example';
function query({ body = '{"lat":27.73138,"lng":85.31983}', origin = url, code = 'access', type = 'application/json', method = 'POST' } = {}) {
  return new Request(url + '/api/places/nearby', {
    method, headers: { Origin: origin, Authorization: 'Bearer ' + code, 'Content-Type': type },
    body: method === 'POST' ? body : undefined,
  });
}
const env = {
  GOOGLE_PLACES_KEY: 'secret',
  PLACES_ACCESS_CODE: 'access',
  PLACES_LIMIT: { limit: async () => ({ success: true }) },
  ASSETS: { fetch: () => new Response('asset') },
};

test('Cloudflare routing and unauthorized or invalid nearby requests', async () => {
  assert.equal(await (await worker.fetch(new Request(url), env)).text(), 'asset');
  assert.deepEqual(await (await worker.fetch(new Request(url + '/api/health'), env)).json(), { ok: true });
  assert.equal((await worker.fetch(new Request(url + '/api/missing'), env)).status, 404);
  const cases = [
    [query({ method: 'GET' }), env, 405], [query(), {}, 503],
    [query({ origin: 'https://other.example' }), env, 403],
    [query({ code: 'wrong' }), env, 401], [query({ type: 'text/plain' }), env, 415],
    [query({ body: '{"lat":91,"lng":0}' }), env, 400], [query({ body: ' '.repeat(257) }), env, 400],
    [query(), { ...env, PLACES_LIMIT: { limit: async () => ({ success: false }) } }, 429],
  ];
  for (const [request, bindings, code] of cases) assert.equal((await worker.fetch(request, bindings)).status, code);
});

test('nearby forwards approximate coordinates, restricts the field mask, and does not cache results', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    assert.equal(target, 'https://places.googleapis.com/v1/places:searchNearby');
    assert.equal(init.headers['X-Goog-Api-Key'], 'secret');
    assert.equal(init.headers['X-Goog-FieldMask'], 'places.id,places.displayName,places.attributions');
    assert.deepEqual(JSON.parse(init.body).locationRestriction.circle.center, { latitude: 27.731, longitude: 85.32 });
    return Response.json({ places: [{ id: 'place-id', displayName: { text: 'Café' }, formattedAddress: 'ignored address' }] });
  });
  const response = await worker.fetch(query(), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { places: [{ id: 'place-id', name: 'Café', attributions: [] }] });
});

const modelPath = '/api/models/v1/';
const clip = 'Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/';

test('model delivery allows only pinned files and does not forward client data', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async (target, init) => {
    assert.equal(target, 'https://huggingface.co/' + clip + 'onnx/model_quantized.onnx');
    assert.deepEqual(init.headers, { 'Accept-Encoding': 'identity' });
    return new Response(new Uint8Array([0, 1, 2]), {
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': '3', 'Set-Cookie': 'ignore=this' },
    });
  });
  const request = new Request(url + modelPath + clip + 'onnx/model_quantized.onnx?ignore=true', {
    headers: { Cookie: 'journal=private', Authorization: 'Bearer private', Origin: 'https://elsewhere.example' },
  });
  const reply = await worker.fetch(request, env);
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal(reply.headers.get('Content-Length'), '3');
  assert.equal(reply.headers.get('Set-Cookie'), null);
  assert.match(reply.headers.get('Cache-Control'), /immutable/);
  assert.deepEqual([...new Uint8Array(await reply.arrayBuffer())], [0, 1, 2]);
  for (const path of ['Xenova/unknown/resolve', clip.replace(/resolve\/[^/]+/, 'resolve/main') + 'config.json', clip + 'onnx/unpinned.onnx']) {
    assert.equal((await worker.fetch(new Request(url + modelPath + path), env)).status, 404);
  }
  assert.equal((await worker.fetch(new Request(url + modelPath + 'transformers.min.js', { method: 'POST' }), env)).status, 405);
  assert.equal(upstream.mock.callCount(), 1);
});

test('the model route returns an uncached error for an upstream error page', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>Unavailable</html>', {
    headers: { 'Content-Type': 'text/html' },
  }));
  const reply = await worker.fetch(new Request(url + modelPath + 'transformers.min.js'), env);
  assert.equal(reply.status, 502);
  assert.equal(reply.headers.get('Cache-Control'), 'no-store');
});
