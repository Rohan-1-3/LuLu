import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.js';

const url = 'https://lulu.example';
const env = { ASSETS: { fetch: () => new Response('asset') } };

test('pages come from the site and unknown or retired endpoints are refused', async () => {
  assert.equal(await (await worker.fetch(new Request(url), env)).text(), 'asset');
  assert.deepEqual(await (await worker.fetch(new Request(url + '/api/health'), env)).json(), { ok: true });
  for (const path of ['/api/missing', '/api/places/nearby', '/api/places/status']) assert.equal((await worker.fetch(new Request(url + path), env)).status, 404);
});

const modelPath = '/api/models/v1/';
const whisper = 'Xenova/whisper-tiny.en/resolve/79fb389fc764e7c395bd330e9531d9d32ada7049/';
const weights = 'onnx/encoder_model_quantized.onnx';

test('model delivery allows only pinned files and does not forward client data', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async (target, init) => {
    assert.equal(target, 'https://huggingface.co/' + whisper + weights);
    assert.deepEqual(init.headers, { 'Accept-Encoding': 'identity' });
    return new Response(new Uint8Array([0, 1, 2]), {
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': '3', 'Set-Cookie': 'ignore=this' },
    });
  });
  const request = new Request(url + modelPath + whisper + weights + '?ignore=true', {
    headers: { Cookie: 'journal=private', Authorization: 'Bearer private', Origin: 'https://elsewhere.example' },
  });
  const reply = await worker.fetch(request, env);
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get('Content-Type'), 'application/octet-stream');
  assert.equal(reply.headers.get('Content-Length'), '3');
  assert.equal(reply.headers.get('Set-Cookie'), null);
  assert.equal(reply.headers.get('Cross-Origin-Embedder-Policy'), 'require-corp');
  assert.match(reply.headers.get('Cache-Control'), /immutable/);
  assert.deepEqual([...new Uint8Array(await reply.arrayBuffer())], [0, 1, 2]);
  for (const path of ['Xenova/unknown/resolve', whisper.replace(/resolve\/[^/]+/, 'resolve/main') + 'config.json', whisper + 'onnx/unpinned.onnx']) {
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

test('the engine is served from both addresses with the header its threads need', async (t) => {
  t.mock.method(globalThis, 'fetch', async (target) => {
    assert.match(target, /^https:\/\/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers@3\.8\.1\/dist\/ort-wasm-simd-threaded\.jsep\.mjs$/);
    return new Response('x', { headers: { 'Content-Type': 'application/javascript' } });
  });
  for (const version of ['v1', 'v2']) {
    const reply = await worker.fetch(new Request(url + '/api/models/' + version + '/ort-wasm-simd-threaded.jsep.mjs'), env);
    assert.deepEqual([reply.status, reply.headers.get('Cross-Origin-Embedder-Policy')], [200, 'require-corp']);
  }
  assert.equal((await worker.fetch(new Request(url + '/api/models/v3/transformers.min.js'), env)).status, 404);
});
