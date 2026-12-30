import * as store from './db.js';
import { rated, readBackup, missing } from './journal.js';
import { matchPlace, mapLink, loadPlaces, sameName } from './places.js';
import { parseSpoken } from './speech.js';
import { startRecording, transcribe } from './voice.js';
import { warm } from './ai.js';
import { stitch, pour } from './draw.js';

const $ = (selector) => document.querySelector(selector);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const FIELDS = ['dish', 'place', 'price', 'date', 'rating', 'notes'];

/* ---- dates ---- */
function day(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}
function dayName(date) {
  if (date === day()) return 'Today';
  if (date === day(-1)) return 'Yesterday';
  const value = new Date(date + 'T12:00');
  if (isNaN(value)) return 'No date';
  const thisYear = date.slice(0, 4) === day().slice(0, 4);
  return value.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) });
}

/* ---- screens ---- */
let meals = [], wishes = [], savedId;
let task = new AbortController(); // Ends the microphone and transcription when you leave a screen.

function show(id) {
  for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== id;
  $('#' + id + ' [tabindex="-1"]').focus();
}
// Entering a screen adds a history step, so the phone's back button returns home.
function enter(id) {
  task.abort();
  task = new AbortController();
  if (!history.state?.open) history.pushState({ open: true }, '');
  show(id);
  return task.signal;
}
function home() {
  task.abort();
  drawHome();
  show('home');
}
const leave = () => { if (history.state?.open) history.back(); else home(); };
addEventListener('popstate', home);
for (const button of document.querySelectorAll('[data-back]')) button.onclick = leave;

/* ---- home ---- */
// Beaten rice in the middle of a plate, with small dishes around it.
const plate = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="57"/><circle cx="60" cy="60" r="51"/><path d="M43 66c1-11 8-18 17-18s16 7 17 18c-9 5-25 5-34 0zM52 60l3-3M60 56l3 3M66 62l3-3M57 65l3-2"/>' +
  [8, 6.5, 9, 7, 8, 6.5, 9, 7].map((r, i) => {
    const angle = i * Math.PI / 4 - Math.PI / 2;
    return `<circle cx="${(60 + 35 * Math.cos(angle)).toFixed(1)}" cy="${(60 + 35 * Math.sin(angle)).toFixed(1)}" r="${r}"/>`;
  }).join('') + '</svg>';

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function drawHome() {
  const list = $('#list');
  if (!meals.length) {
    list.innerHTML = `<div class="empty">${plate}<h2>No meals yet</h2><p>Tap Log Meal and say what you ate.</p></div>`;
    return;
  }
  meals.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  const days = new Map();
  for (const meal of meals) {
    if (!days.has(meal.date)) days.set(meal.date, el('ul', 'meals'));
    const rating = rated(meal), row = el('button', meal.id === savedId ? 'meal saved' : 'meal', el('b', '', meal.dish || 'No name'),
      el('span', '', [meal.place, meal.price > 0 && 'Rs ' + meal.price.toLocaleString()].filter(Boolean).join(', ')));
    if (rating) row.append(el('em', '', String(rating), el('small', '', '/10')));
    row.type = 'button';
    row.onclick = () => openForm(meal);
    days.get(meal.date).append(el('li', '', row));
  }
  list.replaceChildren(...[...days].flatMap(([date, rows]) => [el('h2', 'day', dayName(date)), rows]));
  if (savedId) $('.saved')?.scrollIntoView({ block: 'nearest' });
  savedId = null;
}

/* ---- backup ---- */
$('#save-backup').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 3, entries: meals, wishlist: wishes })], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'lulu-' + day() + '.json' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#restore').onclick = () => $('#file').click();
$('#file').onchange = async () => {
  const [file] = $('#file').files, notice = $('#notice');
  $('#file').value = '';
  if (!file) return;
  notice.textContent = 'Restoring…';
  let found;
  try { found = readBackup(JSON.parse(await file.text()), meals, wishes, day()); }
  catch { notice.textContent = 'That isn’t a LuLu backup, so nothing was changed.'; return; }
  try {
    await store.importAll(found.entries, found.wishlist);
    await load();
    const count = found.entries.length;
    notice.textContent = count ? 'Restored ' + count + (count === 1 ? ' meal.' : ' meals.') : 'Everything in that backup is already here.';
  } catch { notice.textContent = 'Couldn’t restore it. Your phone may be out of space. Nothing was changed.'; }
};

/* ---- listening ---- */
let recording;
async function listen() {
  const signal = enter('listen'), canvas = $('#drawing'), hint = $('#hint'), done = $('#done'), levels = [];
  $('#notice').textContent = '';
  hint.textContent = 'Starting the microphone…';
  done.disabled = true;
  recording = null;
  // Everything here draws only while this screen is still the current one.
  const animate = (draw) => {
    const began = performance.now(), frame = (now) => { if (signal.aborted || animate.now !== draw) return; draw(now - began); requestAnimationFrame(frame); };
    animate.now = draw;
    requestAnimationFrame(frame);
  };
  stitch(canvas, still.matches ? Array(400).fill(0.12) : levels);
  try {
    recording = await startRecording(signal, { onLevel: (level) => levels.push(level) });
  } catch {
    if (!signal.aborted) openForm(null, { problem: 'LuLu can’t use the microphone. Allow it in your browser’s settings, or type the meal.' });
    return;
  }
  hint.textContent = 'Listening. It stops when you do.';
  done.disabled = false;
  if (!still.matches) animate(() => stitch(canvas, levels));
  warm('voice').catch(() => {}); // Starts again here if the load on opening failed or was skipped.
  const places = loadPlaces();
  try {
    const { blob, heard } = await recording.finished;
    if (signal.aborted) return;
    done.disabled = true;
    if (!heard) { openForm(null, { problem: 'I didn’t hear anything.' }); return; }
    hint.textContent = 'Writing it down…';
    if (still.matches) { animate.now = null; pour(canvas, 2000); } else animate((ms) => pour(canvas, ms));
    const text = await transcribe(blob, (status, percent) => { if (!signal.aborted) hint.textContent = percent >= 100 ? 'Writing it down…' : status; }, signal);
    const parsed = parseSpoken(text), place = parsed.place && matchPlace(parsed.place, meals, await places);
    if (signal.aborted) return;
    if (!parsed.notes) { openForm(null, { problem: 'I couldn’t make out any words.' }); return; }
    const { name, ...spot } = place || {};
    openForm(null, { ...parsed, ...spot, place: name || parsed.place, date: day(parsed.day), heard: text });
  } catch (error) {
    if (signal.aborted) return;
    console.warn('LuLu:', error);
    openForm(null, { problem: navigator.onLine ? 'I couldn’t write that down.' : 'The speech model isn’t on this phone yet. Connect to the internet once to get it.' });
  }
}
$('#log').onclick = listen;
$('#again').onclick = listen;
$('#done').onclick = () => { $('#done').disabled = true; recording?.stop(); };
$('#type').onclick = () => openForm(null);

/* ---- form ---- */
const NEED = {
  dish: 'Add what you ate', place: 'Add where you ate', price: 'Add the price', date: 'Choose a date up to today', rating: 'Turn the wheel to rate it', notes: 'Add a note',
};
const NOT_HEARD = { dish: 'I didn’t catch what you ate', place: 'I didn’t catch where', price: 'I didn’t catch a price', rating: 'I didn’t catch a rating' };
let editing, draft, spot;

const field = (name) => $(`.f[data-k=${name}]`);
function mark(name, message = '') {
  field(name).classList.remove('fresh');
  field(name).classList.toggle('missing', Boolean(message));
  $('#' + name + '-err').textContent = message;
  $('#' + name).setAttribute('aria-invalid', String(Boolean(message)));
}

/* rating wheel */
const reel = $('#rating');
let rating = 0;
reel.append(...['–', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((label, value) => {
  const button = el('button', '', String(label));
  button.type = 'button';
  button.tabIndex = -1;
  button.onclick = () => { mark('rating'); setRating(value, true); };
  return button;
}));
function showRating(value) {
  rating = value;
  [...reel.children].forEach((button, i) => button.classList.toggle('on', i === value));
  reel.setAttribute('aria-valuenow', value);
  reel.setAttribute('aria-valuetext', value ? value + ' out of 10' : 'Not rated');
}
function setRating(value, smooth) {
  const next = Math.max(0, Math.min(10, value));
  showRating(next);
  reel.scrollTo({ left: next * 60, behavior: smooth && !still.matches ? 'smooth' : 'instant' });
}
reel.onscroll = () => { const value = Math.round(reel.scrollLeft / 60); if (value !== rating) showRating(value); };
reel.onpointerdown = () => mark('rating');
reel.onkeydown = (event) => {
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  mark('rating');
  setRating(rating + step);
};

/* where */
function drawLink() {
  const place = $('#place').value.trim(), { href, exact } = mapLink({ place, ...spot });
  $('#map').hidden = !place;
  $('#map a').href = href;
  $('#map span').textContent = exact ? 'Open on the map' : 'Find on Google Maps';
  $('#map .credit').hidden = !spot?.osm;
}
$('#place').addEventListener('input', () => { if (!sameName($('#place').value, spot?.name || '')) spot = null; drawLink(); });
$('#place').addEventListener('change', async () => {
  const place = $('#place').value.trim(), current = draft;
  if (spot || !place) return;
  const found = matchPlace(place, meals, await loadPlaces());
  // Typed names are never changed, only linked.
  if (draft === current && $('#place').value.trim() === place && found && sameName(found.name, place)) { spot = found; drawLink(); }
});

/* pictures */
async function shrink(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const g = canvas.getContext('2d', { alpha: false });
    g.fillStyle = 'white';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally { URL.revokeObjectURL(url); }
}
function drawPicture(box) {
  const value = draft[box.dataset.k], image = box.querySelector('img');
  box.querySelector('span').textContent = (value ? 'Remove ' : 'Add ') + box.dataset.name;
  image.hidden = !value;
  if (value) image.src = value; else image.removeAttribute('src');
}
for (const box of document.querySelectorAll('.picture')) {
  const input = box.querySelector('input'), key = box.dataset.k;
  box.querySelector('button').onclick = () => { if (draft[key]) { draft[key] = ''; drawPicture(box); } else input.click(); };
  input.onchange = async () => {
    const [file] = input.files, current = draft;
    input.value = '';
    if (!file) return;
    try {
      const picture = await shrink(file, key === 'receipt' ? 1600 : 1024);
      if (draft === current) { draft[key] = picture; drawPicture(box); }
    } catch { if (draft === current) box.querySelector('span').textContent = 'Can’t read that. Try again'; }
  };
}

function openForm(meal, spoken) {
  enter('form');
  editing = meal;
  const from = meal || spoken || {};
  draft = { photo: from.photo || '', receipt: from.receipt || '', heard: from.heard || '' };
  spot = from.osm || from.placeId || Number.isFinite(from.lat) ? { name: from.place, osm: from.osm, lat: from.lat, lng: from.lng, placeId: from.placeId } : null;
  $('#title').textContent = meal ? 'Edit meal' : spoken?.heard ? 'Check your meal' : 'Log a meal';
  $('#heard').textContent = spoken?.heard || '';
  $('#problem').hidden = !spoken?.problem;
  $('#problem p').textContent = spoken?.problem || '';
  $('#remove').hidden = !meal;
  $('#remove').textContent = 'Delete meal';
  $('#save').disabled = false;
  $('#save').textContent = 'Save meal';
  for (const name of ['dish', 'place', 'notes']) $('#' + name).value = from[name] || '';
  // The old app stored 0 when no price was given.
  $('#price').value = from.price || (from.price === 0 && from.rating != null ? 0 : '');
  $('#date').max = day();
  $('#date').value = from.date || day();
  $('#day').textContent = dayName($('#date').value);
  setRating(meal ? rated(meal) : from.rating || 0);
  drawLink();
  document.querySelectorAll('.picture').forEach(drawPicture);
  for (const name of FIELDS) mark(name);
  if (spoken?.heard) {
    for (const [name, message] of Object.entries(NOT_HEARD)) if (spoken[name] == null) mark(name, message); else field(name).classList.add('fresh');
    field('notes').classList.add('fresh');
  }
  $('#form .scroll').scrollTop = 0;
}
for (const name of ['dish', 'place', 'price', 'notes']) $('#' + name).addEventListener('input', () => mark(name));
$('#date').onchange = () => { mark('date'); $('#date').value ||= day(); $('#day').textContent = dayName($('#date').value); };
$('#date').onclick = () => { try { $('#date').showPicker(); } catch { /* The browser opens its own picker. */ } };

$('#form').onsubmit = async (event) => {
  event.preventDefault();
  const button = $('#save'), typed = $('#price').value.replace(/[,\s]/g, ''), now = Date.now();
  const values = {
    dish: $('#dish').value.trim(), place: $('#place').value.trim(), price: typed ? Math.round(typed * 100) / 100 : null,
    date: $('#date').value, rating, notes: $('#notes').value.trim(),
  };
  const gaps = missing(values, day());
  for (const name of FIELDS) mark(name, gaps.includes(name) ? NEED[name] : '');
  if (gaps.length) { $('#' + gaps[0]).focus(); return; }
  const { osm, lat, lng, placeId } = spot || {};
  // Spreading the old meal keeps details that LuLu no longer shows.
  const meal = { ...editing, ...values, ...draft, osm, lat, lng, placeId, id: editing?.id || crypto.randomUUID(), createdAt: editing?.createdAt || now, updatedAt: now };
  const current = draft;
  button.disabled = true;
  try { await store.put(meal); }
  catch {
    if (draft === current) { button.disabled = false; button.textContent = 'Not saved. Free up space, then tap again'; }
    return;
  }
  navigator.storage?.persist?.().catch(() => {}); // Ask the browser not to clear the meals.
  meals = [...meals.filter(({ id }) => id !== meal.id), meal];
  savedId = meal.id;
  if (draft === current && !$('#form').hidden) leave(); else drawHome();
};
$('#remove').onclick = async () => {
  const button = $('#remove'), { id } = editing;
  if (button.textContent === 'Delete meal') { button.textContent = 'Tap again to delete'; return; }
  try { await store.remove(id); } catch { button.textContent = 'Couldn’t delete it. Tap to try again'; return; }
  meals = meals.filter((meal) => meal.id !== id);
  leave();
};

/* ---- start ---- */
async function load() {
  [meals, wishes] = await Promise.all([store.all(), store.all('wishlist')]);
  drawHome();
}
// LuLu opens on a loading screen until the speech model is ready, so the first meal doesn't wait for it.
// Continue only appears when loading fails, so typing meals still works offline.
function boot() {
  const status = $('#boot-status'), bar = $('#boot-bar'), skip = $('#boot-skip');
  let started = false;
  const start = () => { if (started) return; started = true; if (!$('#boot').hidden) show('home'); };
  skip.onclick = start;
  warm('voice', (text, percent) => {
    status.textContent = text;
    if (percent != null) { bar.parentElement.classList.add('on'); bar.style.width = Math.min(percent, 100) + '%'; }
  }).then(start, () => {
    status.textContent = navigator.onLine
      ? 'The speech model couldn’t load. You can still type meals, and LuLu tries again when you speak.'
      : 'Connect to the internet once to get the speech model. You can still type meals.';
    skip.hidden = false;
    skip.focus();
  });
}
if (history.state?.open) history.replaceState(null, '');
boot();
load().catch(() => { $('#notice').textContent = 'LuLu can’t open its storage in this browser. Private browsing may be the reason.'; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
