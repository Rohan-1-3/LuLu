// Receipt OCR with Tesseract.js, served from /vendor so it works offline and nothing leaves the phone.
let worker = null, loading = null;
const abs = (p) => new URL(p, document.baseURI).href;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Couldn’t load the OCR engine.')); document.head.append(s); }); }
export async function readReceipt(image, onProgress) {
  if (!worker) {
    loading ||= (async () => {
      if (!window.Tesseract) await loadScript(abs('vendor/tesseract/tesseract.min.js'));
      return window.Tesseract.createWorker('eng', 1, {
        workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract/core'), langPath: abs('vendor/tesseract/lang'),
        logger: (m) => onProgress && onProgress(m.status, m.progress),
      });
    })();
    try { worker = await loading; } catch (e) { loading = null; throw e; }
  }
  const { data } = await worker.recognize(image);
  return data.text;
}
