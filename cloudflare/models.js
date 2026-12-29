const ROOT = /^\/api\/models\/v[12]\//;
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const RUNTIME_FILES = new Set([
  'transformers.min.js',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]);
const MODEL_FILES = new Set(['config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json']);
const MODELS = {
  'whisper-base.en': {
    revision: '95bf40a508535962c6483ead40270b2e32267508',
    files: new Set(['generation_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']),
  },
};

function assetURL(path) {
  if (!ROOT.test(path)) return null;
  const relative = path.replace(ROOT, '');
  if (RUNTIME_FILES.has(relative)) return TRANSFORMERS + relative;
  const [owner, name, verb, revision, ...parts] = relative.split('/');
  const file = parts.join('/');
  const model = Object.hasOwn(MODELS, name) ? MODELS[name] : null;
  if (owner === 'Xenova' && verb === 'resolve' && model && model.revision === revision &&
      (MODEL_FILES.has(file) || model.files.has(file))) return 'https://huggingface.co/' + relative;
  return null;
}

const failure = (message, status) => Response.json({ error: message }, {
  status, headers: { 'Cache-Control': 'no-store' },
});

export async function modelAsset(request, path) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return failure('Use GET or HEAD.', 405);
  const upstreamURL = assetURL(path);
  if (!upstreamURL) return failure('Model asset not found.', 404);
  try {
    // Use a fresh request so browser headers, including cookies, never go upstream.
    // Do not cache temporary redirects to signed weight URLs.
    const source = await fetch(upstreamURL, {
      method: request.method,
      headers: { 'Accept-Encoding': 'identity' },
      cf: { cacheEverything: true, cacheTtlByStatus: { '200': 604800, '300-599': -1 } },
    });
    const upstreamType = source.headers.get('Content-Type') || '';
    if (source.status !== 200 || !/^(application|text)\//.test(upstreamType) || upstreamType.includes('text/html')) {
      await source.body?.cancel();
      return failure('The model download is temporarily unavailable.', 502);
    }

    const extension = path.split('.').at(-1);
    const contentTypes = {
      js: 'text/javascript', mjs: 'text/javascript', json: 'application/json',
      wasm: 'application/wasm', onnx: 'application/octet-stream',
    };
    const headers = new Headers({
      'Content-Type': contentTypes[extension],
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      // The runtime starts its extra threads from this route. Without this header the browser blocks them and speech hangs.
      'Cross-Origin-Embedder-Policy': 'require-corp',
    });
    const length = source.headers.get('Content-Length');
    if (length && !source.headers.has('Content-Encoding')) headers.set('Content-Length', length);
    return new Response(source.body, { headers });
  } catch { return failure('The model download is temporarily unavailable.', 502); }
}
