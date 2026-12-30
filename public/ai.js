// Each model gets its own worker, so they never push each other out of memory.
// Workers stay alive when a job is cancelled. They are only replaced after a crash or a timeout.
const workers = new Map();
let nextId = 0;

function workerFor(task) {
  let slot = workers.get(task);
  if (slot) return slot;
  const worker = new Worker(new URL('./ai.worker.js?v=6', import.meta.url), { type: 'module' });
  slot = { worker, active: null, warming: null, pending: new Map(), listeners: new Set() };
  const fail = (error) => {
    worker.terminate();
    if (workers.get(task) === slot) workers.delete(task);
    for (const job of slot.pending.values()) job.finish(error);
    slot.pending.clear();
  };
  slot.fail = fail;
  worker.onerror = () => fail(new Error('Couldn’t start the on-device model.'));
  worker.onmessageerror = () => fail(new Error('Couldn’t read the model result.'));
  worker.onmessage = ({ data }) => {
    // A recording may be waiting for the download that the warm-up started, so everyone hears the progress.
    if (data.type === 'status') { for (const waiting of slot.pending.values()) waiting.onStatus(data.text, data.percent); return; }
    const job = slot.pending.get(data.id);
    if (!job) return;
    if (data.type === 'error') job.finish(new Error(data.message));
    else job.finish(null, data.result);
  };
  workers.set(task, slot);
  return slot;
}

function send(slot, message, transfer, onStatus) {
  const id = ++nextId;
  let job;
  const promise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => slot.fail(new Error('The model took too long. Check your connection and try again.')), 480000);
    job = {
      onStatus,
      finish(error, result) {
        if (!slot.pending.has(id)) return;
        slot.pending.delete(id);
        clearTimeout(timeout);
        if (error) reject(error);
        else resolve(result);
      },
    };
    slot.pending.set(id, job);
  });
  try { slot.worker.postMessage({ id, ...message }, transfer); }
  catch (error) { job.finish(error); }
  return { job, promise };
}

// Load a model ahead of time. Later calls reuse the same promise until the worker is replaced.
// onStatus hears the download progress as (text, percent), even when another caller started the warm-up.
export function warm(task, onStatus) {
  const slot = workerFor(task);
  if (onStatus) slot.listeners.add(onStatus);
  if (!slot.warming) {
    const tell = (text, percent) => { for (const listener of slot.listeners) listener(text, percent); };
    slot.warming = send(slot, { task, warm: true }, [], tell).promise
      .catch((error) => { slot.warming = null; throw error; });
  }
  return slot.warming.finally(() => slot.listeners.delete(onStatus));
}

export function runModel(task, input, onStatus = () => {}, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const slot = workerFor(task);
  if (slot.active) return Promise.reject(new Error('Another on-device model is running. Try again shortly.'));
  const { job, promise } = send(slot, { task, input }, task === 'voice' ? [input.buffer] : [], onStatus);
  slot.active = job;
  // Cancelling drops the result but keeps the loaded model. The worker finishes the job in the background.
  const abort = () => job.finish(signal.reason);
  signal?.addEventListener('abort', abort, { once: true });
  const done = () => { if (slot.active === job) slot.active = null; signal?.removeEventListener('abort', abort); };
  return promise.then((value) => { done(); return value; }, (error) => { done(); throw error; });
}
