const LIBRARY = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
const MODELS = {
  voice: ['automatic-speech-recognition', 'Xenova/whisper-tiny.en', '79fb389fc764e7c395bd330e9531d9d32ada7049'],
  dish: ['zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', '6b7c523703ae26e39be4b03774966f8571c7f523'],
};
let engine, currentTask;

self.onmessage = async ({ data: { id, task, input } }) => {
  const status = (text) => postMessage({ id, type: 'status', text });
  try {
    const { pipeline, env } = await import(LIBRARY);
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    if (currentTask !== task) {
      if (engine) await engine.dispose();
      engine = null;
      currentTask = null;
      status('Loading the model. The first use needs internet…');
      const [pipelineTask, model, revision] = MODELS[task];
      engine = await pipeline(pipelineTask, model, {
        revision, dtype: 'q8', device: 'wasm',
        progress_callback(progress) {
          if (progress.status === 'progress' && progress.total >= 100000) {
            status('Downloading ' + progress.file + ' · ' + Math.round(progress.progress) + '%');
          }
        },
      });
      currentTask = task;
    }
    status(task === 'voice' ? 'Transcribing…' : 'Checking the photo…');
    const result = task === 'voice'
      ? (await engine(input, { chunk_length_s: 25, stride_length_s: 4 })).text.trim()
      : (await engine(input.photo, input.labels, {
        hypothesis_template: 'a photo of {} food',
      })).slice(0, 3).map(({ label }) => label);
    postMessage({ id, type: 'done', result });
  } catch {
    postMessage({ id, type: 'error', message: 'Couldn’t run the model. Check your connection and try again, or enter the details yourself.' });
  }
};
