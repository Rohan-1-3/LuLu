import { runModel } from './ai.js';
import { silenceWatcher } from './silence.js';

const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;

// Call this straight from a tap, so phones allow the loudness meter to run.
export async function startRecording(signal, { onLevel = () => {}, maxMs = 45000 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Recording is unavailable.');
  const context = new Audio();
  let stream, timer, meter;
  const release = () => {
    clearTimeout(timer);
    clearInterval(meter);
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== 'closed') context.close().catch(() => {});
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    signal.throwIfAborted();
    const recorder = new MediaRecorder(stream), chunks = [], watcher = silenceWatcher();
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    let metered = false;
    const finished = new Promise((resolve, reject) => {
      const cleanup = () => { signal.removeEventListener('abort', stop); release(); };
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      // Without a working meter nobody knows whether there was speech, so the recording counts.
      recorder.onstop = () => { cleanup(); resolve({ blob: new Blob(chunks, { type: recorder.mimeType }), heard: watcher.heard || !metered }); };
      recorder.onerror = (event) => { cleanup(); reject(event.error); };
    });
    const analyser = context.createAnalyser(), wave = new Float32Array(1024);
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    context.resume().catch(() => {});
    meter = setInterval(() => {
      analyser.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length);
      if (level > 0) metered = true;
      onLevel(level);
      if (metered && watcher.hear(level, performance.now())) stop();
    }, 50);
    recorder.start();
    signal.addEventListener('abort', stop, { once: true });
    timer = setTimeout(stop, maxMs);
    return { stop, finished };
  } catch (error) { release(); throw error; }
}

export async function transcribe(blob, onStatus, signal) {
  if (!blob.size) return '';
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
