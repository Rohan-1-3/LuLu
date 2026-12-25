import * as store from './db.js';
import { TYPES, DEFAULT_DISHES, dishLabels, validPin, billTally, merge } from './journal.js';
import { position, nearby, drawMap } from './places.js';

const CUR = 'Rs', MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const AGAIN = [['yes', '😍 Again'], ['maybe', '🤷 Maybe'], ['no', '🚫 Never']];
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const $ = (s) => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const money = (n) => CUR + ' ' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const safeImg = (s) => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,') ? s : null;
const avgR = (e) => { const r = (e.ratings || []).filter((rating) => rating.s); return r.length ? r.reduce((a, x) => a + x.s, 0) / r.length : 0; };

let entries = [], wishes = [], me = ls.get('name') || '', tab = 'journal', range = 'month', q = '', grp = 'day', confirmId = null;
const flt = { r4: false, month: false, type: '', again: false, dateNight: false };
const status = () => h('div', { class: 'sub', role: 'status' });
let map, clearSheet, returnFocus;
const label = (field, id, text) => { field.id = id; return h('label', { for: id }, text); };
const sortEntries = () => entries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
async function saveEntry(e) { await store.put(e); const i = entries.findIndex((x) => x.id === e.id); if (i >= 0) entries[i] = e; else entries.push(e); sortEntries(); render(); }

/* ---- maps links (no API key) ---- */
const isApple = () => { const u = navigator.userAgent; return /iPhone|iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); };
function mapsUrl(e, dir) {
  const n = encodeURIComponent(e.place || '');
  if (isApple()) return 'https://maps.apple.com/?' + (dir ? 'daddr=' : 'q=') + n + (!dir && validPin(e) ? '&ll=' + e.lat + ',' + e.lng : '');
  if (dir) return 'https://www.google.com/maps/dir/?api=1&destination=' + n + (e.placeId ? '&destination_place_id=' + encodeURIComponent(e.placeId) : '');
  return 'https://www.google.com/maps/search/?api=1&query=' + n + (e.placeId ? '&query_place_id=' + encodeURIComponent(e.placeId) : '');
}

/* ---- sheet + widgets ---- */
function openSheet(panel, dismiss = true, onClose) {
  if ($('#sheet').firstChild) closeSheet(false);
  returnFocus = document.activeElement;
  clearSheet = onClose;
  const dialog = h('dialog', { class: 'sheet', 'aria-label': panel.querySelector('h2')?.textContent || 'Photo preview' }, panel);
  dialog.oncancel = (event) => { event.preventDefault(); if (dismiss) closeSheet(); };
  dialog.onclick = (event) => { if (dismiss && event.target === dialog) closeSheet(); };
  $('#sheet').replaceChildren(dialog);
  dialog.showModal();
}
function closeSheet(focus = true) {
  clearSheet?.();
  clearSheet = null;
  $('#sheet dialog')?.close();
  $('#sheet').replaceChildren();
  if (focus) returnFocus?.focus();
}
const stars = (val, pick) => pick
  ? h('span', { class: 'stars' }, [1, 2, 3, 4, 5].map((i) => h('button', {
    class: 'star' + (i <= val ? ' on' : ''), type: 'button',
    'aria-label': i + (i === 1 ? ' star' : ' stars'), 'aria-pressed': String(i === val), onclick: () => pick(i),
  }, '★')))
  : h('span', { class: 'rname', 'aria-label': val + ' out of 5 stars' }, '★'.repeat(val));
function seg(opts, init, change) {
  let cur = init; const wrap = h('div', { class: 'seg' });
  const paint = () => wrap.replaceChildren(...opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('button', { type: 'button', class: cur === v ? 'on' : '', 'aria-pressed': String(cur === v), onclick: () => { cur = cur === v ? '' : v; change(cur); paint(); } }, l); }));
  wrap.set = (v) => { cur = v; change(v); paint(); };
  paint(); return wrap;
}
async function compress(file, max) {
  let image, url;
  try {
    if (window.createImageBitmap) image = await createImageBitmap(file).catch(() => null);
    if (!image) {
      url = URL.createObjectURL(file);
      image = new Image();
      image.src = url;
      await image.decode();
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, max / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', max > 1200 ? 0.88 : 0.75);
  } finally { image?.close?.(); if (url) URL.revokeObjectURL(url); }
}
function photoField(f, key, max, onPick = () => {}) {
  const prev = h('div'), message = status();
  let generation = 0;
  const title = key === 'photo' ? 'dish photo' : 'receipt';
  const remove = () => { generation++; f[key] = ''; paint(); onPick(''); };
  const paint = () => prev.replaceChildren(f[key] ? h('div', {},
    h('img', { class: 'pv', src: f[key], alt: title }),
    h('button', { class: 'link', type: 'button', onclick: remove }, 'Remove ' + title)) : '');
  const input = (camera) => {
    const node = h('input', { type: 'file', accept: 'image/*', hidden: true });
    if (camera) node.setAttribute('capture', 'environment');
    node.onchange = async () => {
      const file = node.files[0];
      if (!file) return;
      const current = ++generation;
      node.value = '';
      message.textContent = 'Opening image…';
      try {
        const image = await compress(file, max);
        if (generation !== current) return;
        f[key] = image;
        message.textContent = '';
        paint();
        onPick(image);
      } catch { if (generation === current) message.textContent = 'Couldn’t read that image. Try a JPEG or PNG.'; }
    };
    return node;
  };
  const cam = input(true), file = input(false);
  paint();
  return h('div', {}, h('div', { class: 'btns compact' },
    h('button', { class: 'btn', type: 'button', 'aria-label': 'Take ' + title + ' photo', onclick: () => cam.click() }, 'Take photo'),
    h('button', { class: 'btn', type: 'button', 'aria-label': 'Choose ' + title + ' file', onclick: () => file.click() }, 'Choose file')),
    cam, file, prev, message);
}

/* ---- name + settings ---- */
const paintWho = () => $('#who').textContent = me ? '👤 ' + me : 'Set your name';
function settings(first) {
  const name = h('input', { type: 'text', value: me, placeholder: 'e.g. Sam', maxlength: 24, autofocus: true });
  const partner = h('input', { type: 'text', value: ls.get('partner') || '', maxlength: 24 });
  const budget = h('input', { type: 'number', value: ls.get('budget') || '', min: 0, max: 99999999, step: '0.01' });
  const labels = h('textarea', { value: ls.get('dishLabels') || DEFAULT_DISHES.join(', '), maxlength: 1200 });
  const code = h('input', { type: 'password', value: ls.get('placesCode') || '', maxlength: 200, autocomplete: 'off' });
  const msg = status();
  const save = (event) => {
    event.preventDefault();
    const value = name.value.trim();
    if (!value) { msg.textContent = 'Enter your name.'; name.focus(); return; }
    if (partner.value.trim() === value) { msg.textContent = 'Use a different name for your partner.'; partner.focus(); return; }
    me = value;
    ls.set('name', me);
    if (!first) {
      ls.set('partner', partner.value.trim());
      ls.set('budget', budget.value);
      ls.set('dishLabels', dishLabels(labels.value).join(', '));
      ls.set('placesCode', code.value.trim());
    }
    paintWho();
    closeSheet();
    render();
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  file.onchange = async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected) return;
    try { msg.textContent = await importJson(selected); }
    catch { msg.textContent = 'Couldn’t import this file. Check that it’s a LuLu backup and that your browser has enough space.'; }
  };
  openSheet(h('form', { class: 'panel', onsubmit: save },
    h('h2', {}, first ? 'Who’s eating?' : 'Settings'),
    label(name, 'settings-name', 'Your name'), name,
    !first && [
      label(partner, 'settings-partner', 'Partner’s name'), partner,
      h('p', { class: 'sub' }, 'Use the same name your partner enters when logging meals.'),
      label(budget, 'settings-budget', 'Monthly budget (' + CUR + ')'), budget,
      label(labels, 'settings-dishes', 'Dishes to suggest from photos'), labels,
      h('p', { class: 'sub' }, 'Enter up to 40 dish names separated by commas or new lines.'),
      label(code, 'settings-places', 'Nearby search access code'), code,
      h('a', { class: 'link', href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'Privacy and terms'),
      h('h3', {}, 'Back up and share'),
      h('div', { class: 'btns compact' },
        h('button', { class: 'btn', type: 'button', onclick: exportJson }, 'Export backup'),
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Import backup')), file,
    ],
    msg,
    h('div', { class: 'btns' },
      !first && h('button', { class: 'btn', type: 'button', onclick: () => closeSheet() }, 'Cancel'),
      h('button', { class: 'btn pri', type: 'submit' }, 'Save'))), !first);
}
function exportJson() {
  const content = JSON.stringify({ version: 2, entries, wishlist: wishes });
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = h('a', { href: url, download: 'lulu-' + todayStr() + '.json' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function importJson(file) {
  const data = JSON.parse(await file.text());
  const backup = Array.isArray(data) ? { entries: data, wishlist: [] } : data;
  if (!Array.isArray(backup?.entries) || !Array.isArray(backup?.wishlist)) throw new Error('Invalid backup.');
  const imported = new Map(), importedWishes = new Map();
  const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
  for (const item of backup.entries) {
    if (typeof item?.id !== 'string' || !item.id || !text(item.dish, 80)) continue;
    const entry = {
      id: item.id.slice(0, 128), dish: text(item.dish, 80), place: text(item.place, 80), notes: text(item.notes, 10000),
      date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : todayStr(),
      price: Number.isFinite(+item.price) && +item.price >= 0 ? Math.min(+item.price, 99999999) : 0,
      paidBy: text(item.paidBy, 24), by: text(item.by, 24),
      type: TYPES.includes(item.type) ? item.type : '', meal: MEALS.includes(item.meal) ? item.meal : '',
      again: AGAIN.some(([key]) => key === item.again) ? item.again : '', dateNight: item.dateNight === true,
      createdAt: Number(item.createdAt) || 0, updatedAt: Number(item.updatedAt) || 0,
      ratings: Array.isArray(item.ratings) ? item.ratings.filter((r) => text(r?.n, 24) && Number.isInteger(r.s) && r.s >= 0 && r.s <= 5)
        .map(({ n, s, at }) => ({ n: text(n, 24), s, at: Number(at) || 0 })) : [],
      photo: safeImg(item.photo), receipt: safeImg(item.receipt), placeId: text(item.placeId, 250),
      ...(validPin(item) ? { lat: item.lat, lng: item.lng } : {}),
    };
    const old = imported.get(entry.id) || entries.find((e) => e.id === entry.id);
    imported.set(entry.id, old ? merge(old, entry) : entry);
  }
  for (const item of backup.wishlist) {
    if (typeof item?.id !== 'string' || !item.id || !text(item.name, 80)) continue;
    const wish = { id: item.id.slice(0, 128), name: text(item.name, 80), notes: text(item.notes, 250), updatedAt: Number(item.updatedAt) || 0 };
    const old = importedWishes.get(wish.id) || wishes.find((w) => w.id === wish.id);
    if (!old || wish.updatedAt > old.updatedAt) importedWishes.set(wish.id, wish);
  }
  await store.importAll(imported.values(), importedWishes.values());
  [entries, wishes] = await Promise.all([store.all(), store.all('wishlist')]);
  sortEntries();
  render();
  return 'Imported ' + imported.size + ' meals and ' + importedWishes.size + ' wishlist places.';
}

function openForm(ed, initialPlace = '') {
  if (!me) return settings(true);
  const controller = new AbortController(), { signal } = controller;
  // Once voice has worked on this phone, its model is cached, so get it ready while the form is open.
  if (ls.get('voiceReady')) import('./ai.js').then(({ warm }) => warm('voice')).catch(() => {});
  const f = {
    type: ed?.type || 'Dining out', meal: ed?.meal || 'Dinner', stars: ed?.ratings?.find((r) => r.n === me)?.s || 0,
    again: ed?.again || '', photo: ed?.photo || '', receipt: ed?.receipt || '',
    placeId: ed?.placeId || '', pin: validPin(ed) ? { lat: ed.lat, lng: ed.lng } : null,
  };
  const dish = h('input', { type: 'text', placeholder: 'e.g. Chicken momo', maxlength: 80, value: ed?.dish || '', required: true });
  const place = h('input', { type: 'text', placeholder: 'Restaurant or café name', maxlength: 80, value: ed?.place || initialPlace, required: true });
  const price = h('input', { type: 'number', inputmode: 'decimal', min: 0, max: 99999999, step: '0.01', placeholder: '0', value: ed?.price || '' });
  const paid = h('input', { type: 'text', maxlength: 24, value: ed?.paidBy || me, list: 'payers' });
  const payers = h('datalist', { id: 'payers' }, [me, ls.get('partner')].filter(Boolean).map((value) => h('option', { value })));
  const date = h('input', { type: 'date', value: ed?.date || todayStr(), required: true });
  const notes = h('textarea', { maxlength: 10000, value: ed?.notes || '' });
  const dateNight = h('input', { type: 'checkbox', checked: ed?.dateNight === true });
  const starBox = h('fieldset', { class: 'rating-field' });
  const paintStars = (focused = false) => {
    starBox.replaceChildren(h('legend', {}, 'Your rating'), stars(f.stars, (i) => {
      f.stars = f.stars === i ? 0 : i;
      paintStars(i);
    }));
    if (focused) starBox.querySelectorAll('button')[focused - 1]?.focus();
  };
  paintStars();
  const againSeg = seg(AGAIN, f.again, (value) => { f.again = value; });
  const voiceNote = status(), voiceBtn = h('button', { class: 'btn', type: 'button' }, 'Say it');
  let recording;
  voiceBtn.onclick = async () => {
    if (recording) { recording.stop(); return; }
    voiceBtn.disabled = true;
    let started = false;
    try {
      const { startRecording, transcribe } = await import('./voice.js');
      // Load the model while you speak instead of after you tap Stop.
      import('./ai.js').then(({ warm }) => warm('voice')).catch(() => {});
      recording = await startRecording(signal);
      started = true;
      voiceBtn.disabled = false;
      voiceBtn.textContent = 'Stop recording';
      voiceNote.textContent = 'Listening for up to 45 seconds…';
      const blob = await recording.finished;
      recording = null;
      signal.throwIfAborted();
      voiceBtn.disabled = true;
      voiceBtn.textContent = 'Say it';
      voiceNote.textContent = 'Preparing audio…';
      const [{ parseSpoken }, transcript] = await Promise.all([
        import('./speech.js'), transcribe(blob, (text) => { voiceNote.textContent = text; }, signal),
      ]);
      signal.throwIfAborted();
      if (!ls.get('voiceReady')) {
        ls.set('voiceReady', '1');
        navigator.storage?.persist?.().catch(() => {}); // Ask the browser to keep the cached model.
      }
      if (!transcript) { voiceNote.textContent = 'No speech detected. Try again or type the details.'; return; }
      const parsed = parseSpoken(transcript);
      if (parsed.dish && !dish.value.trim()) dish.value = parsed.dish.slice(0, 80);
      if (parsed.place && !place.value.trim()) place.value = parsed.place.slice(0, 80);
      if (parsed.price != null && !price.value) price.value = parsed.price;
      if (parsed.rating && !f.stars) { f.stars = parsed.rating; paintStars(); }
      if (parsed.again && !f.again) againSeg.set(parsed.again);
      notes.value = [notes.value.trim(), transcript].filter(Boolean).join('\n').slice(0, 10000);
      voiceNote.textContent = 'Heard “' + transcript + '”. Review the suggested details.';
    } catch (error) {
      if (!signal.aborted) voiceNote.textContent = started ? (error.message || 'Couldn’t transcribe this recording.') : 'Couldn’t open the microphone. Check your browser permissions.';
    } finally {
      recording = null;
      voiceBtn.disabled = false;
      voiceBtn.textContent = 'Say it';
    }
  };

  const ocrNote = status(), scanButton = h('button', { class: 'btn', type: 'button', hidden: !f.receipt }, 'Scan receipt');
  let dateTouched = false, scanGeneration = 0;
  date.oninput = () => { dateTouched = true; };
  const runOcr = async (image) => {
    const generation = ++scanGeneration;
    scanButton.hidden = !image;
    scanButton.disabled = Boolean(image);
    ocrNote.textContent = image ? 'Reading receipt…' : '';
    if (!image) return;
    const live = () => !signal.aborted && generation === scanGeneration;
    try {
      const [{ readReceipt }, { parseReceipt }] = await Promise.all([import('./ocr.js'), import('./receipt.js')]);
      const text = await readReceipt(image, (stage, progress) => {
        if (live() && stage === 'recognizing text') ocrNote.textContent = 'Reading receipt… ' + Math.round(progress * 100) + '%';
      }, signal);
      if (!live()) return;
      const result = parseReceipt(text), filled = [];
      if (result.place && !place.value.trim()) { place.value = result.place.slice(0, 80); filled.push('place'); }
      if (result.total != null && !price.value) { price.value = result.total; filled.push('total'); }
      if (result.date && !dateTouched && !ed) { date.value = result.date; filled.push('date'); }
      ocrNote.textContent = filled.length ? 'Check the ' + filled.join(', ') + ' read from the receipt.' : 'No empty fields filled. Check the receipt and enter any missing details.';
    } catch { if (live()) ocrNote.textContent = 'Couldn’t scan this receipt. Try a clearer photo or enter the details.'; }
    finally { if (live()) scanButton.disabled = false; }
  };
  scanButton.onclick = () => runOcr(f.receipt);

  const dishStatus = status(), dishResults = h('div', { class: 'seg' });
  const suggestButton = h('button', { class: 'btn', type: 'button', hidden: !f.photo }, 'Suggest dish');
  let suggestion;
  function pickedPhoto(image) {
    suggestion?.abort();
    suggestButton.hidden = !image;
    dishStatus.textContent = '';
    dishResults.replaceChildren();
  }
  suggestButton.onclick = async () => {
    const labels = dishLabels(ls.get('dishLabels') || DEFAULT_DISHES.join(', '));
    if (labels.length < 2) { dishStatus.textContent = 'Add at least two dishes in Settings.'; return; }
    suggestion = new AbortController();
    const job = suggestion;
    const photo = f.photo;
    const live = () => !signal.aborted && !job.signal.aborted;
    suggestButton.disabled = true;
    dishStatus.textContent = 'Preparing dish suggestions…';
    dishResults.replaceChildren();
    try {
      const { runModel } = await import('./ai.js');
      const result = await runModel('dish', { photo, labels }, (text) => { dishStatus.textContent = text; }, AbortSignal.any([signal, job.signal]));
      if (!live()) return;
      dishStatus.textContent = 'Choose a match or type the dish yourself.';
      dishResults.replaceChildren(...result.map((name) => h('button', { type: 'button', onclick: () => { dish.value = name; dish.focus(); } }, name)));
    } catch (error) { if (live()) dishStatus.textContent = error.message; }
    finally { if (job === suggestion) suggestButton.disabled = false; }
  };

  const locationStatus = status(), placeResults = h('div');
  const locateButton = h('button', { class: 'btn', type: 'button' }, 'I’m here');
  const searchButton = h('button', { class: 'btn', type: 'button' }, 'Nearby suggestions');
  const pinText = h('span');
  const removePlace = h('button', { class: 'link', type: 'button', onclick: () => { f.placeId = ''; paintPin(); } }, 'Remove linked place');
  const removePin = h('button', { class: 'link', type: 'button', onclick: () => { f.pin = null; paintPin(); } }, 'Remove pin');
  const paintPin = () => {
    pinText.textContent = [f.pin && 'Location pin saved with the meal', f.placeId && 'Google Maps place linked'].filter(Boolean).join(' · ');
    removePin.hidden = !f.pin;
    removePlace.hidden = !f.placeId;
  };
  paintPin();
  locateButton.onclick = async () => {
    locateButton.disabled = true;
    locationStatus.textContent = 'Getting your location…';
    try {
      const pin = await position();
      if (signal.aborted) return;
      f.pin = pin; paintPin();
      locationStatus.textContent = 'Location ready. It will be saved with this meal.';
    } catch { if (!signal.aborted) locationStatus.textContent = 'Couldn’t get your location. Check location permissions.'; }
    finally { locateButton.disabled = false; }
  };
  searchButton.onclick = async () => {
    searchButton.disabled = true;
    placeResults.replaceChildren();
    locationStatus.textContent = 'Looking up nearby places…';
    try {
      const code = ls.get('placesCode');
      if (!code) throw new Error('Enter the nearby search access code in Settings, or type the place name.');
      const pin = f.pin || await position();
      signal.throwIfAborted();
      const results = await nearby(pin, code, signal);
      signal.throwIfAborted();
      locationStatus.textContent = results.length ? 'Link a result, then enter the place name yourself.' : 'No nearby places found. Enter the name manually.';
      if (!results.length) return;
      const list = results.map(({ id, name, attributions }) => h('li', {},
        h('button', { class: 'link', type: 'button', onclick: () => {
          f.placeId = id;
          paintPin();
          placeResults.replaceChildren();
          locationStatus.textContent = 'Place linked. Enter or check the name above.';
          place.focus();
        } }, name),
        (attributions || []).map(({ provider, providerUri }) => {
          const safe = /^https?:\/\//i.test(providerUri || '');
          return safe ? h('a', { class: 'link attribution', href: providerUri, target: '_blank', rel: 'noopener' }, provider) : h('span', { class: 'attribution' }, provider);
        })));
      placeResults.append(h('p', { class: 'sub google-credit', translate: 'no' }, 'Google Maps'), h('ul', { class: 'place-list' }, list));
    } catch (error) { if (!signal.aborted) locationStatus.textContent = error.message; }
    finally { searchButton.disabled = false; }
  };

  const err = h('div', { class: 'err', role: 'alert' });
  const saveButton = h('button', { class: 'btn pri', type: 'submit' }, 'Save meal');
  const save = async (event) => {
    event.preventDefault();
    if (!dish.value.trim() || !place.value.trim()) { err.textContent = 'Enter the dish and place.'; return; }
    saveButton.disabled = true;
    const now = Date.now();
    const current = entries.find((entry) => entry.id === ed?.id);
    const ratings = (current?.ratings || []).filter((r) => r.n !== me);
    const mine = current?.ratings?.find((r) => r.n === me);
    if (f.stars || mine) ratings.push(mine?.s === f.stars ? mine : { n: me, s: f.stars, at: now });
    try {
      await saveEntry({
        id: ed?.id || crypto.randomUUID(), dish: dish.value.trim(), place: place.value.trim(), type: f.type,
        meal: f.meal, price: Number(price.value) || 0, paidBy: paid.value.trim() || me, date: date.value,
        notes: notes.value.trim(), again: f.again, photo: f.photo, receipt: f.receipt, dateNight: dateNight.checked,
        placeId: f.placeId, ...(f.pin || {}), createdAt: ed?.createdAt || now, updatedAt: now, by: ed?.by || me, ratings,
      });
      if (!signal.aborted) closeSheet();
    } catch { if (!signal.aborted) err.textContent = 'Couldn’t save this meal. Check available storage and try again.'; }
    finally { saveButton.disabled = false; }
  };

  openSheet(h('form', { class: 'panel', onsubmit: save },
    h('h2', {}, ed ? 'Edit meal' : 'Log a meal'), voiceBtn, voiceNote,
    label(dish, 'meal-dish', 'What did you eat?'), dish,
    label(place, 'meal-place', 'Where?'), place,
    h('div', { class: 'btns compact' }, locateButton, searchButton),
    locationStatus, h('div', { class: 'sub pin-info' }, pinText, removePin, removePlace), placeResults,
    h('fieldset', {}, h('legend', {}, 'Type'), seg(TYPES, f.type, (value) => { f.type = value; })),
    h('fieldset', {}, h('legend', {}, 'Meal'), seg(MEALS, f.meal, (value) => { f.meal = value; })),
    h('div', { class: 'two' },
      h('div', {}, label(price, 'meal-price', 'Price (' + CUR + ')'), price),
      h('div', {}, label(paid, 'meal-paid', 'Paid by'), paid, payers)),
    label(date, 'meal-date', 'Date'), date, starBox,
    h('fieldset', {}, h('legend', {}, 'Eat it again?'), againSeg),
    h('label', { class: 'check' }, dateNight, 'Date night'),
    label(notes, 'meal-notes', 'Notes'), notes,
    h('fieldset', {}, h('legend', {}, 'Dish photo'), photoField(f, 'photo', 1024, pickedPhoto), suggestButton, dishStatus, dishResults),
    h('fieldset', {}, h('legend', {}, 'Receipt'), photoField(f, 'receipt', 1600, runOcr), scanButton, ocrNote), err,
    h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'button', onclick: () => closeSheet() }, 'Cancel'), saveButton)),
    true, () => controller.abort());
}

/* ---- actions ---- */
function rate(e, s) { if (!me) return settings(true); const rs = (e.ratings || []).filter((r) => r.n !== me), m = (e.ratings || []).find((r) => r.n === me); rs.push({ n: me, s: m?.s === s ? 0 : s, at: Date.now() }); saveEntry({ ...e, ratings: rs, updatedAt: Date.now() }); }
const setAgain = (e, v) => saveEntry({ ...e, again: e.again === v ? '' : v, updatedAt: Date.now() });
async function del(e) { if (confirmId !== e.id) { confirmId = e.id; render(); return; } confirmId = null; await store.remove(e.id); entries = entries.filter((x) => x.id !== e.id); render(); }
const viewImg = (src) => openSheet(h('div', { class: 'panel' }, h('h2', {}, 'Photo preview'), h('img', { class: 'big', src, alt: 'Meal attachment' }), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: closeSheet }, 'Close'))));

/* ---- views ---- */
function card(e) {
  const mine = (e.ratings || []).find((r) => r.n === me), ag = AGAIN.find((a) => a[0] === e.again);
  const th = (src, alt) => safeImg(src) ? h('button', { type: 'button', class: 'photo-thumb', 'aria-label': 'View ' + alt.toLowerCase(), onclick: () => viewImg(src) }, h('img', { class: 'thumb', src, alt })) : null;
  return h('div', { class: 'card' },
    h('div', { class: 'row' },
      h('div', {}, h('p', { class: 'dish' }, e.dish, ag ? h('span', { class: 'badge ' + (e.again === 'yes' ? 'again' : e.again === 'no' ? 'never' : 'maybe') }, ag[1]) : null, e.dateNight ? h('span', { class: 'badge maybe' }, 'Date night') : null), h('div', { class: 'meta' }, [e.meal, e.type, e.place].filter(Boolean).join(' · '))),
      h('div', { style: 'text-align:right' }, e.price ? h('div', { class: 'price' }, money(e.price)) : null, e.price && e.paidBy ? h('div', { class: 'meta' }, 'paid by ' + e.paidBy) : null)),
    e.notes ? h('p', { class: 'note' }, e.notes) : null,
    h('div', { class: 'ratings' },
      (e.ratings || []).filter((r) => r.n !== me && r.s).map((r) => h('span', {}, h('span', { class: 'rname' }, r.n), stars(r.s))),
      h('span', {}, h('span', { class: 'rname' }, me ? 'You' : 'Rate'), stars(mine ? mine.s : 0, (i) => rate(e, i))), th(e.photo, 'Dish'), th(e.receipt, 'Receipt')),
    h('div', { class: 'actions' },
      h('button', { class: 'link', onclick: () => openForm(e) }, 'Edit'),
      e.place ? h('a', { class: 'link', href: mapsUrl(e), target: '_blank', rel: 'noopener' }, 'Open in Maps') : null,
      e.place ? h('a', { class: 'link', href: mapsUrl(e, true), target: '_blank', rel: 'noopener' }, 'Directions') : null,
      h('button', { class: 'link', onclick: () => setAgain(e, 'yes') }, e.again === 'yes' ? 'Clear “again”' : 'Would eat again'),
      h('button', { class: 'link', onclick: () => setAgain(e, 'no') }, e.again === 'no' ? 'Clear “never”' : 'Never again'),
      h('button', { class: 'link danger', onclick: () => del(e) }, confirmId === e.id ? 'Tap again to delete' : 'Delete')));
}
function journal() {
  if (!entries.length) return h('div', { class: 'empty' }, 'Nothing logged yet. Tap “Log a meal” to start your first entry.');
  const month = todayStr().slice(0, 7), s = q.trim().toLowerCase();
  const list = entries.filter((e) => (!s || ((e.dish || '') + ' ' + (e.place || '') + ' ' + (e.notes || '')).toLowerCase().includes(s)) && (!flt.r4 || avgR(e) >= 4) && (!flt.month || (e.date || '').startsWith(month)) && (!flt.type || e.type === flt.type) && (!flt.again || e.again === 'yes') && (!flt.dateNight || e.dateNight));
  if (!list.length) return h('div', { class: 'empty' }, 'No meals match these filters.');
  const keyOf = { day: (e) => e.date || '', place: (e) => (e.place || 'No place').trim(), meal: (e) => e.meal || 'Other', rating: (e) => { const a = Math.round(avgR(e)); return a ? a + ' ★' : 'Unrated'; } }[grp];
  const groups = new Map(); for (const e of list) { const k = keyOf(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const keys = [...groups.keys()];
  if (grp === 'rating') keys.sort((a, b) => (parseInt(b) || 0) - (parseInt(a) || 0)); else if (grp !== 'day') keys.sort((a, b) => groups.get(b).length - groups.get(a).length);
  const out = [h('p', { class: 'sub' }, list.length + (list.length === 1 ? ' meal · ' : ' meals · ') + money(list.reduce((a, e) => a + (e.price || 0), 0)))];
  for (const k of keys) {
    const g = groups.get(k); let label = k;
    if (grp === 'day') { const d = new Date(k + 'T12:00:00'); if (!isNaN(d)) label = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); }
    else label += ' · ' + g.length + ' · ' + money(g.reduce((a, e) => a + (e.price || 0), 0));
    out.push(h('div', { class: 'day' }, label)); g.forEach((e) => out.push(card(e)));
  }
  return h('div', {}, out);
}
function stats() {
  const month = todayStr().slice(0, 7), list = range === 'month' ? entries.filter((e) => (e.date || '').startsWith(month)) : entries;
  const total = list.reduce((a, e) => a + (e.price || 0), 0), all = list.flatMap((e) => (e.ratings || []).map((r) => r.s).filter(Boolean));
  const byType = Object.create(null), byPayer = Object.create(null), byDish = Object.create(null);
  for (const e of list) {
    byType[e.type || 'Other'] = (byType[e.type || 'Other'] || 0) + (e.price || 0);
    if (e.price) byPayer[e.paidBy || '?'] = (byPayer[e.paidBy || '?'] || 0) + e.price;
    const rs = (e.ratings || []).map((r) => r.s).filter(Boolean); if (rs.length) { const k = e.dish.toLowerCase(); (byDish[k] = byDish[k] || { n: e.dish, s: [] }).s.push(...rs); }
  }
  const bars = (o) => { const mx = Math.max(1, ...Object.values(o)); return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('div', { style: 'margin-bottom:10px' }, h('div', { class: 'row' }, h('span', {}, k), h('b', {}, money(v))), h('div', { class: 'bar' }, h('i', { style: 'width:' + (v / mx * 100) + '%' })))); };
  const top = Object.values(byDish).map((d) => ({ n: d.n, a: d.s.reduce((x, y) => x + y, 0) / d.s.length, c: d.s.length })).sort((a, b) => b.a - a.a || b.c - a.c).slice(0, 5);
  const never = list.filter((e) => e.again === 'no'), title = (t) => h('p', { class: 'dish', style: 'margin-bottom:10px' }, t);
  return h('div', {},
    h('div', { class: 'seg', style: 'margin-bottom:12px' }, [['month', 'This month'], ['all', 'All time']].map(([v, l]) => h('button', { class: range === v ? 'on' : '', onclick: () => { range = v; render(); } }, l))),
    h('div', { class: 'stat' },
      h('div', { class: 'card' }, h('div', { class: 'num' }, money(total)), h('div', { class: 'meta' }, 'spent')), h('div', { class: 'card' }, h('div', { class: 'num' }, list.length), h('div', { class: 'meta' }, 'meals')),
      h('div', { class: 'card' }, h('div', { class: 'num' }, all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1) + ' ★' : '–'), h('div', { class: 'meta' }, 'avg rating')), h('div', { class: 'card' }, h('div', { class: 'num' }, list.length ? money(total / list.length) : '–'), h('div', { class: 'meta' }, 'per meal'))),
    spendingTools(list),
    Object.keys(byType).length ? h('div', { class: 'card' }, title('Spending by type'), bars(byType)) : null,
    Object.keys(byPayer).length ? h('div', { class: 'card' }, title('Who paid'), bars(byPayer)) : null,
    top.length ? h('div', { class: 'card' }, title('Top rated'), top.map((d) => h('div', { class: 'row', style: 'margin-bottom:4px' }, h('span', {}, d.n), h('span', { class: 'meta' }, d.a.toFixed(1) + ' ★ · ' + d.c + (d.c > 1 ? ' ratings' : ' rating'))))) : null,
    never.length ? h('div', { class: 'card' }, title('🚫 Never again'), never.map((e) => h('div', { class: 'meta' }, e.dish + (e.place ? ' @ ' + e.place : '')))) : null,
    !list.length ? h('div', { class: 'empty' }, 'No meals in this range yet.') : null);
}
function wishlist() {
  const list = [...wishes].sort((a, b) => b.updatedAt - a.updatedAt);
  const name = h('input', { type: 'text', id: 'wish-name', maxlength: 80, required: true, placeholder: 'Restaurant or café name' });
  const notes = h('input', { type: 'text', id: 'wish-notes', maxlength: 250, placeholder: 'Dish to try or a tip' });
  const message = status();
  const add = h('button', { class: 'btn pri', type: 'submit' }, 'Add place');
  const form = h('form', { class: 'card', onsubmit: async (event) => {
    event.preventDefault();
    const value = name.value.trim();
    if (!value) { name.focus(); return; }
    if (wishes.some((item) => item.name.toLowerCase() === value.toLowerCase())) {
      message.textContent = 'This place is already on your wishlist.';
      return;
    }
    add.disabled = true;
    const item = { id: crypto.randomUUID(), name: value, notes: notes.value.trim(), updatedAt: Date.now() };
    try { await store.put(item, 'wishlist'); wishes.push(item); render(); $('#wish-name')?.focus(); }
    catch { message.textContent = 'Couldn’t save the place. Try again.'; }
    finally { add.disabled = false; }
  } }, h('h2', {}, 'Add to wishlist'), label(name, 'wish-name', 'Place'), name, label(notes, 'wish-notes', 'Notes'), notes,
  message, h('div', { class: 'btns' }, add));
  const favorites = entries.filter((e) => e.again === 'yes' && e.place);
  const result = h('div', { class: 'pick-result', role: 'status' });
  let lastPick = '';
  const picker = h('div', { class: 'card' },
    h('h2', {}, 'Where should we eat?'),
    h('div', { class: 'btns compact' }, h('button', { class: 'btn', type: 'button', disabled: !list.length && !favorites.length,
      onclick: () => {
        const candidates = new Map([...favorites.map((e) => ({ name: e.place, notes: e.dish })), ...list].map((e) => [e.name.toLowerCase(), e]));
        const all = [...candidates.values()];
        const options = all.length > 1 ? all.filter(({ name }) => name !== lastPick) : all;
        const pick = options[Math.floor(Math.random() * options.length)];
        lastPick = pick.name;
        result.replaceChildren(h('strong', {}, pick.name), pick.notes && h('p', { class: 'sub' }, pick.notes),
          h('a', { class: 'link', href: mapsUrl({ place: pick.name }), target: '_blank', rel: 'noopener' }, 'Open in Maps'));
      } }, 'Pick a place')),
    !list.length && !favorites.length && h('p', { class: 'sub' }, 'Add a wishlist place or mark a meal “Would eat again”.'), result);
  return h('div', {}, picker, form, list.map((wish) => {
    const itemMessage = status();
    return h('article', { class: 'card' }, h('h2', {}, wish.name), wish.notes && h('p', {}, wish.notes),
      h('div', { class: 'actions' },
        h('button', { class: 'link', type: 'button', onclick: () => openForm(null, wish.name) }, 'Log a meal here'),
        h('a', { class: 'link', href: mapsUrl({ place: wish.name }), target: '_blank', rel: 'noopener' }, 'Open in Maps'),
        h('button', { class: 'link danger', type: 'button', onclick: async () => {
          try { await store.remove(wish.id, 'wishlist'); wishes = wishes.filter((w) => w.id !== wish.id); render(); }
          catch { itemMessage.textContent = 'Couldn’t remove this place.'; }
        } }, 'Remove from wishlist')), itemMessage);
  }));
}

function pinsView() {
  const pins = new Map();
  for (const e of entries) {
    if (!validPin(e)) continue;
    const key = e.place.toLowerCase() + ':' + e.lat.toFixed(4) + ':' + e.lng.toFixed(4);
    if (!pins.has(key)) pins.set(key, e);
  }
  const list = [...pins.values()];
  if (!list.length) return h('div', { class: 'empty' }, 'No saved pins yet. Tap “I’m here” when logging a meal to add one.');
  const container = h('div', { class: 'map', 'aria-label': 'Map of saved places' });
  const message = status();
  const section = h('section', {},
    h('h2', {}, 'Saved places'), container, message,
    h('ul', { class: 'pins-list' }, list.map((e) => h('li', { class: 'card' },
      h('div', { class: 'row' }, h('strong', {}, e.place), h('a', { class: 'link', href: mapsUrl(e), target: '_blank', rel: 'noopener' }, 'Open in Maps')),
      h('div', { class: 'meta' }, e.lat.toFixed(5) + ', ' + e.lng.toFixed(5))))));
  drawMap(container, list).then((result) => {
    if (!result) return;
    map = result;
    result.on('tileerror', () => { message.textContent = 'Some map tiles are unavailable. Your saved places are listed below.'; });
  }).catch(() => { container.hidden = true; message.textContent = 'The map couldn’t load. Your saved places are listed below.'; });
  return section;
}

function spendingTools(list) {
  const budget = Number(ls.get('budget')) || 0;
  const month = todayStr().slice(0, 7);
  const spent = entries.filter((e) => e.date?.startsWith(month)).reduce((total, e) => total + (e.price || 0), 0);
  const partner = ls.get('partner');
  const tally = partner ? billTally(list, me, partner) : null;
  let detail = 'Set your partner’s name in Settings to split bills 50/50.';
  if (tally) {
    detail = !tally.count ? 'No bills paid by you or ' + partner + ' in this range.'
      : tally.balance > 0 ? partner + ' owes you ' + money(tally.balance)
        : tally.balance < 0 ? 'You owe ' + partner + ' ' + money(-tally.balance) : 'You’re even.';
  }
  return [
    h('section', { class: 'card' }, h('h2', {}, 'Monthly budget'),
      budget > 0 ? [
        h('p', {}, money(spent) + ' of ' + money(budget)),
        h('progress', { value: Math.min(spent, budget), max: budget, 'aria-label': 'Monthly budget used' }),
        h('p', { class: 'sub' }, spent > budget ? money(spent - budget) + ' over budget' : money(budget - spent) + ' remaining'),
      ] : h('p', { class: 'sub' }, 'Set a budget in Settings to see how much is left.')),
    h('section', { class: 'card' }, h('h2', {}, 'Bill split'),
      h('p', {}, detail),
      tally?.count > 0 && h('p', { class: 'sub' }, 'You paid ' + money(tally.mine) + ' · ' + partner + ' paid ' + money(tally.theirs)),
      tally?.excluded > 0 && h('p', { class: 'sub' }, tally.excluded + ' bill' + (tally.excluded === 1 ? '' : 's') + ' with another payer excluded.')),
  ];
}

function paintCtl() {
  $('#ctl').style.display = tab === 'journal' ? '' : 'none';
  const chip = (l, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), type: 'button', onclick: () => { fn(); paintCtl(); render(); } }, l);
  const tog = (v) => () => { flt.type = flt.type === v ? '' : v; };
  $('#chips').replaceChildren(
    h('div', { class: 'wr' }, chip('Rating 4+', flt.r4, () => flt.r4 = !flt.r4), chip('This month', flt.month, () => flt.month = !flt.month), ...TYPES.map((type) => chip(type, flt.type === type, tog(type))), chip('Eat again', flt.again, () => flt.again = !flt.again), chip('Date night', flt.dateNight, () => flt.dateNight = !flt.dateNight)),
    h('div', { class: 'wr', style: 'align-items:center' }, h('span', { class: 'sub', style: 'margin:0' }, 'Group by'), [['day', 'Day'], ['place', 'Place'], ['meal', 'Meal'], ['rating', 'Rating']].map(([v, l]) => chip(l, grp === v, () => grp = v))));
}
function render() {
  document.querySelectorAll('.tab').forEach((button) => {
    button.classList.toggle('on', button.dataset.t === tab);
    button.setAttribute('aria-pressed', String(button.dataset.t === tab));
  });
  map?.remove();
  map = null;
  $('#view').replaceChildren({ journal, stats, wishlist, map: pinsView }[tab]());
}

/* ---- boot ---- */
document.querySelectorAll('.tab').forEach((b) => b.onclick = () => { tab = b.dataset.t; paintCtl(); render(); });
$('#who').onclick = () => settings(false);
$('#fab').onclick = () => openForm();
$('#q').oninput = (ev) => { q = ev.target.value; render(); };
paintWho(); paintCtl();
Promise.all([store.all(), store.all('wishlist')]).then(([meals, items]) => { entries = meals; wishes = items; sortEntries(); render(); if (!me) settings(true); }).catch(() => { $('#view').replaceChildren(h('div', { class: 'empty' }, 'Couldn’t open local storage in this browser.')); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
