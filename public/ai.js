// The worker handles inference. Transfer audio to avoid copying it on the UI thread.
let worker, active, nextId = 0;

function stop(error) {
  worker?.terminate();
  worker = null;
  active?.finish(error);
}

export function runModel(task, input, onStatus = () => {}, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  if (active) return Promise.reject(new Error('Another on-device model is running. Try again shortly.'));
  if (!worker) {
    worker = new Worker(new URL('./ai.worker.js?v=2', import.meta.url), { type: 'module' });
    worker.onerror = () => stop(new Error('Couldn’t start the on-device model.'));
    worker.onmessageerror = () => stop(new Error('Couldn’t read the model result.'));
    worker.onmessage = ({ data }) => {
      if (active?.id !== data.id) return;
      if (data.type === 'status') active.onStatus(data.text);
      else if (data.type === 'error') stop(new Error(data.message));
      else active.finish(null, data.result);
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const abort = () => stop(signal.reason);
    const timeout = setTimeout(() => stop(new Error('The model took too long. Check your connection and try again.')), 480000);
    active = {
      id, onStatus, finish(error, result) {
        active = null;
        clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(result);
      },
    };
    signal?.addEventListener('abort', abort, { once: true });
    try { worker.postMessage({ id, task, input }, task === 'voice' ? [input.buffer] : []); }
    catch (error) { stop(error); }
  });
}
