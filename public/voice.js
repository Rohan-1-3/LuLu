import { runModel } from './ai.js';

export async function startRecording(signal, maxMs = 45000) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Recording is unavailable.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  if (signal.aborted) { release(); throw signal.reason; }
  try {
    const recorder = new MediaRecorder(stream), chunks = [];
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    let timer;
    const finished = new Promise((resolve, reject) => {
      const cleanup = () => { clearTimeout(timer); signal.removeEventListener('abort', stop); release(); };
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onstop = () => { cleanup(); resolve(new Blob(chunks, { type: recorder.mimeType })); };
      recorder.onerror = (event) => { cleanup(); reject(event.error); };
    });
    recorder.start();
    signal.addEventListener('abort', stop, { once: true });
    timer = setTimeout(stop, maxMs);
    return { stop, finished };
  } catch (error) { release(); throw error; }
}

export async function transcribe(blob, onStatus, signal) {
  if (!blob.size) return '';
  const Audio = window.AudioContext || window.webkitAudioContext;
  const OfflineAudio = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const context = new Audio();
  let audio;
  try { audio = await context.decodeAudioData(await blob.arrayBuffer()); }
  finally { await context.close(); }
  const offline = new OfflineAudio(1, Math.max(1, Math.ceil(audio.duration * 16000)), 16000);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const pcm = new Float32Array((await offline.startRendering()).getChannelData(0));
  return runModel('voice', pcm, onStatus, signal);
}
