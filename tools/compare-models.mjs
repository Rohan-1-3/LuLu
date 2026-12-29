// Compares speech models on recorded clips: node tools/compare-models.mjs <folder of 01.m4a … 20.m4a>
// A .json file in that folder, { "01": "transcript", … }, is scored as one more model.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, parse } from 'node:path';
import { parseSpoken } from '../public/speech.js';
import { matchPlace, sameName } from '../public/places.js';

// What each clip says: dish, place, price, rating. null means it is not mentioned, so the field must stay blank.
const CUES = [
  ['chicken momo', 'Himalayan Java', 450, 8], ['buff momo', 'Bota Momo', 220, 7],
  ['thukpa', 'Yangling Tibetan Restaurant', 350, 9], ['chicken sekuwa', 'Bajeko Sekuwa', 1200, 8],
  ['margherita pizza', 'Roadhouse Cafe', 950, 6], ['dal bhat', 'Newa Lahana', 600, null],
  ['falafel', 'OR2K', 780, 8], ['chatamari', 'Honacha', 180, 10],
  ['jhol momo', null, 300, 7], ['chowmein', 'Trisara', 850, 5],
  ['laphing', null, 120, 9], ['cappuccino', 'Himalayan Java', null, 8],
  ['burger', 'Roadhouse Cafe', 450, 7], ['samay baji', 'Newa Lahana', 550, 9],
  ['croissant', 'Pumpernickel Bakery', 480, null], ['pizza', 'Fire and Ice Pizzeria', 1100, 8],
  ['sukuti', 'Bajeko Sekuwa', 700, 4], ['momo', 'Bota Momo', 900, 7],
  [null, 'Trisara', null, 9], ['thali', 'Himalayan Java', 650, 8],
];
const FIELDS = ['dish', 'place', 'price', 'rating'];
const MODELS = {
  tiny: ['Xenova/whisper-tiny.en', '79fb389fc764e7c395bd330e9531d9d32ada7049'],
  base: ['Xenova/whisper-base.en', '95bf40a508535962c6483ead40270b2e32267508'],
};

const folder = process.argv[2], files = readdirSync(folder), runs = {};
const clips = files.filter((file) => /^\d\d\.(?!json$)/.test(file));
for (const file of files.filter((name) => name.endsWith('.json'))) runs[parse(file).name] = JSON.parse(readFileSync(join(folder, file), 'utf8'));
if (clips.length) {
  const { pipeline } = await import('@huggingface/transformers');
  for (const [name, [model, revision]] of Object.entries(MODELS)) {
    const engine = await pipeline('automatic-speech-recognition', model, { revision, dtype: 'q8' });
    runs[name] = {};
    for (const file of clips) {
      const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', join(folder, file), '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1e8 });
      const audio = new Float32Array(new Uint8Array(raw).buffer);
      runs[name][file.slice(0, 2)] = (await engine(audio, { chunk_length_s: 25, stride_length_s: 4 })).text.trim(); // Same options as the app.
    }
    await engine.dispose();
  }
}

const places = JSON.parse(readFileSync(new URL('../public/places.json', import.meta.url), 'utf8'));
const same = (a, b) => typeof b === 'number' ? a === b : sameName(a, b);
const table = {};
for (const [name, texts] of Object.entries(runs)) {
  const row = table[name] = { clips: 0, 'all right': 0 };
  for (const field of FIELDS) row[field] = { right: 0, wrong: 0, missed: 0 };
  for (const [id, text] of Object.entries(texts).sort()) {
    const got = parseSpoken(text), bad = [];
    if (got.place) got.place = matchPlace(got.place, [], places)?.name || got.place;
    FIELDS.forEach((field, i) => {
      const want = CUES[+id - 1][i], value = got[field] ?? null;
      const result = value === null ? (want === null ? 'right' : 'missed') : want !== null && same(value, want) ? 'right' : 'wrong';
      row[field][result]++;
      if (result !== 'right') bad.push(`${field} ${result}: ${value ?? 'blank'}, not ${want ?? 'blank'}`);
    });
    row.clips++;
    if (!bad.length) row['all right']++;
    console.log(`${name} ${id}  ${text}${bad.map((line) => '\n    ' + line).join('')}`);
  }
  for (const field of FIELDS) row[field] = Object.values(row[field]).join(' / ');
}
console.log('\nEach field: right / wrong / missed');
console.table(table);
