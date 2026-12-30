const HOSTED = new URL('/api/models/v1/', self.location.origin).href;
// Browsers keep the engine files for a year. Those saved from v1 lack a header that threads need, so the engine moved to v2.
const ENGINE = new URL('/api/models/v2/', self.location.origin).href;
const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const LIBRARY = 'transformers.min.js';

async function loadRuntime() {
  // The localhost static-server option has no Worker routes.
  const origin = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname)
    ? await fetch(ENGINE + LIBRARY, { method: 'HEAD' }).then((response) => response.ok ? ENGINE : CDN, () => CDN)
    : ENGINE;
  const { pipeline, env } = await import(origin + LIBRARY);
  env.allowLocalModels = false;
  env.useBrowserCache = typeof caches !== 'undefined';
  if (origin === ENGINE) env.remoteHost = HOSTED;
  env.backends.onnx.wasm.wasmPaths = origin;
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  return pipeline;
}
const MODELS = {
  voice: ['automatic-speech-recognition', 'Xenova/whisper-base.en', '95bf40a508535962c6483ead40270b2e32267508'],
};
let engine, pipeline;

// The model host does not always report sizes, so download progress uses the known size of both weight files.
const WEIGHTS = 23200856 + 53707027;
const SILENCE = new Float32Array(16000); // One second at 16 kHz, used to compile the model before the first real job.

async function handle({ id, task, input, warm }) {
  let failure = 'The speech model couldn’t start in this browser.';
  try {
    pipeline ||= await loadRuntime();
    failure = 'The speech model couldn’t finish loading.';
    if (!engine) {
      const [pipelineTask, model, revision] = MODELS[task], received = {};
      engine = await pipeline(pipelineTask, model, {
        // Stay on WebAssembly. With these 8-bit weights WebGPU takes a minute and returns gibberish.
        revision, dtype: 'q8', device: 'wasm',
        progress_callback({ status, file, loaded }) {
          if (status !== 'progress' || !file.endsWith('.onnx')) return;
          received[file] = loaded;
          const percent = Math.floor(Object.values(received).reduce((sum, bytes) => sum + bytes, 0) / WEIGHTS * 100);
          postMessage({ id, type: 'status', percent, text: percent < 100 ? 'Getting the speech model, first time only… ' + percent + '%' : 'Getting the speech model ready…' });
        },
      });
      await engine(SILENCE);
    }
    if (warm) { postMessage({ id, type: 'done', result: null }); return; }
    failure = 'Couldn’t transcribe this audio.';
    const { text } = await engine(input, { chunk_length_s: 25, stride_length_s: 4 });
    postMessage({ id, type: 'done', result: text.trim() });
  } catch (error) {
    console.warn('LuLu model:', error);
    postMessage({ id, type: 'error', message: failure });
  }
}

// Run one job at a time. A warm-up and a recording that arrive together share the same loaded model.
let queue = Promise.resolve();
self.onmessage = ({ data }) => { queue = queue.then(() => handle(data)); };
