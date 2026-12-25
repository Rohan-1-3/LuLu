const HOSTED = new URL('/api/models/v1/', self.location.origin).href;
const CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const LIBRARY = 'transformers.min.js';

async function loadRuntime() {
  // The localhost static-server option has no Worker routes.
  const origin = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname)
    ? await fetch(HOSTED + LIBRARY, { method: 'HEAD' }).then((response) => response.ok ? HOSTED : CDN, () => CDN)
    : HOSTED;
  const { pipeline, env } = await import(origin + LIBRARY);
  env.allowLocalModels = false;
  env.useBrowserCache = typeof caches !== 'undefined';
  if (origin === HOSTED) env.remoteHost = HOSTED;
  env.backends.onnx.wasm.wasmPaths = origin;
  env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  return pipeline;
}
const MODELS = {
  voice: ['automatic-speech-recognition', 'Xenova/whisper-tiny.en', '79fb389fc764e7c395bd330e9531d9d32ada7049'],
  dish: ['zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', '6b7c523703ae26e39be4b03774966f8571c7f523'],
};
let engine, currentTask, pipeline;

async function gpuAvailable() {
  try { return Boolean(await navigator.gpu?.requestAdapter()); } catch { return false; }
}

const SILENCE = new Float32Array(16000); // One second at 16 kHz, used to compile the model before the first real job.

async function handle({ id, task, input, warm }) {
  const status = (text) => postMessage({ id, type: 'status', text });
  let failure = 'The model runtime couldn’t start on this browser. Reload LuLu and try again.';
  try {
    if (!pipeline) {
      status('Starting the on-device model…');
      pipeline = await loadRuntime();
    }
    failure = 'The model couldn’t finish loading. Try again in a moment.';

    if (currentTask !== task) {
      if (engine) await engine.dispose();
      engine = null;
      currentTask = null;
      status('Loading the model. The first use needs internet…');
      const [pipelineTask, model, revision] = MODELS[task];
      const options = (device) => ({
        revision, dtype: 'q8', device,
        progress_callback(progress) {
          if (progress.status === 'progress' && progress.total >= 100000) {
            status('Downloading ' + progress.file + ' · ' + Math.round(progress.progress) + '%');
          }
        },
      });
      // Use the GPU where the browser offers one, and fall back to WebAssembly.
      engine = await gpuAvailable()
        ? await pipeline(pipelineTask, model, options('webgpu')).catch((error) => {
          console.warn('LuLu model: WebGPU failed, using WebAssembly.', error);
          return pipeline(pipelineTask, model, options('wasm'));
        })
        : await pipeline(pipelineTask, model, options('wasm'));
      currentTask = task;
      if (task === 'voice') await engine(SILENCE);
    }
    if (warm) { postMessage({ id, type: 'done', result: null }); return; }
    failure = task === 'voice' ? 'Couldn’t transcribe this audio. Try a shorter recording.' : 'Couldn’t analyze this image. Try another photo.';
    status(task === 'voice' ? 'Transcribing…' : 'Checking the photo…');
    const result = task === 'voice'
      ? (await engine(input, { chunk_length_s: 25, stride_length_s: 4 })).text.trim()
      : (await engine(input.photo, input.labels, {
        hypothesis_template: 'a photo of {} food',
      })).slice(0, 3).map(({ label }) => label);
    postMessage({ id, type: 'done', result });
  } catch (error) {
    console.warn('LuLu model:', error);
    postMessage({ id, type: 'error', message: failure });
  }
}

// Run one job at a time. A warm-up and a recording that arrive together share the same loaded model.
let queue = Promise.resolve();
self.onmessage = ({ data }) => { queue = queue.then(() => handle(data)); };
