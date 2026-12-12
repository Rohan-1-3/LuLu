let worker, loadScript, progress;
let queue = Promise.resolve();
const asset = (file) => new URL('./vendor/tesseract/' + file, import.meta.url).href;

function loadEngine() {
  if (window.Tesseract) return Promise.resolve();
  loadScript ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = asset('tesseract.min.js');
    script.onload = resolve;
    script.onerror = () => { script.remove(); loadScript = null; reject(new Error('Couldn’t load the OCR engine.')); };
    document.head.append(script);
  });
  return loadScript;
}

export function readReceipt(image, onProgress, signal) {
  const job = queue.then(async () => {
    signal?.throwIfAborted();
    progress = onProgress;
    let timeout;
    const failed = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Receipt scan timed out.')), 120000);
    });
    const scan = async () => {
      await loadEngine();
      worker ||= await window.Tesseract.createWorker('eng', 1, {
        workerPath: asset('worker.min.js'), workerBlobURL: false,
        corePath: asset('core'), langPath: asset('lang'),
        logger: ({ status, progress: amount }) => progress?.(status, amount),
        errorHandler: (message) => console.warn('LuLu OCR:', message),
      });
      return (await worker.recognize(image)).data.text;
    };
    try { return await Promise.race([scan(), failed]); }
    catch (error) { await worker?.terminate(); worker = null; throw error; }
    finally { clearTimeout(timeout); progress = null; }
  });
  queue = job.catch(() => {});
  return job;
}
