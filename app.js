import * as store from './db.js';

const CUR = 'Rs', TYPES = ['Dining out', 'Takeaway'], MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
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
const avgR = (e) => { const r = e.ratings || []; return r.length ? r.reduce((a, x) => a + x.s, 0) / r.length : 0; };

let entries = [], me = ls.get('name') || '', tab = 'journal', range = 'month', q = '', grp = 'day', confirmId = null;
const flt = { r4: false, month: false, type: '', again: false };
const sortEntries = () => entries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
async function saveEntry(e) { await store.put(e); const i = entries.findIndex((x) => x.id === e.id); if (i >= 0) entries[i] = e; else entries.push(e); sortEntries(); render(); }

/* ---- maps links (no API key) ---- */
const isApple = () => { const u = navigator.userAgent; return /iPhone|iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); };
function mapsUrl(e, dir) {
  const n = encodeURIComponent(e.place || '');
  if (isApple()) return 'https://maps.apple.com/?' + (dir ? 'daddr=' : 'q=') + n;
  if (dir) return 'https://www.google.com/maps/dir/?api=1&destination=' + n + (e.placeId ? '&destination_place_id=' + encodeURIComponent(e.placeId) : '');
  return 'https://www.google.com/maps/search/?api=1&query=' + n + (e.placeId ? '&query_place_id=' + encodeURIComponent(e.placeId) : '');
}

/* ---- sheet + widgets ---- */
const openSheet = (panel, dismiss = true) => { const s = h('div', { class: 'sheet', onclick: (ev) => { if (dismiss && ev.target === s) closeSheet(); } }, panel); $('#sheet').replaceChildren(s); };
const closeSheet = () => $('#sheet').replaceChildren();
const stars = (val, pick) => h('span', { class: 'stars' }, [1, 2, 3, 4, 5].map((i) => h('button', { class: 'star' + (i <= val ? ' on' : ''), type: 'button', 'aria-label': i + ' stars', onclick: () => pick(i) }, '★')));
function seg(opts, init, change) {
  let cur = init; const wrap = h('div', { class: 'seg' });
  const paint = () => wrap.replaceChildren(...opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('button', { type: 'button', class: cur === v ? 'on' : '', onclick: () => { cur = cur === v ? '' : v; change(cur); paint(); } }, l); }));
  paint(); return wrap;
}
function compress(file, max) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}
// Camera + file picker. "capture" opens the rear camera on phones; the second input opens the gallery or files.
function photoField(f, key, max, onPick) {
  const prev = h('div');
  const paint = () => prev.replaceChildren(f[key] ? h('div', {}, h('img', { class: 'pv', src: f[key] }), h('button', { class: 'link', type: 'button', onclick: () => { f[key] = ''; paint(); } }, 'Remove')) : '');
  const input = (cam) => {
    const i = h('input', { type: 'file', accept: 'image/*', hidden: true });
    if (cam) i.setAttribute('capture', 'environment');
    i.onchange = async () => { const x = i.files && i.files[0]; if (!x) return; try { f[key] = await compress(x, max); paint(); if (onPick) onPick(); } catch { prev.textContent = 'Couldn’t read that image.'; } i.value = ''; };
    return i;
  };
  const cam = input(true), file = input(false); paint();
  return h('div', {}, h('div', { class: 'btns', style: 'margin-top:0' }, h('button', { class: 'btn', type: 'button', onclick: () => cam.click() }, 'Take photo'), h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Choose file')), cam, file, prev);
}

/* ---- name + settings ---- */
const paintWho = () => $('#who').textContent = me ? '👤 ' + me : 'Set your name';
function settings(first) {
  const inp = h('input', { type: 'text', value: me, placeholder: 'e.g. Sam', maxlength: 24 });
  const save = () => { const v = inp.value.trim(); if (!v) return; me = v; ls.set('name', v); paintWho(); closeSheet(); render(); };
  const imp = h('input', { type: 'file', accept: 'application/json', hidden: true });
  const msg = h('div', { class: 'sub' });
  imp.onchange = async () => { try { msg.textContent = 'Imported ' + await importJson(imp.files[0]) + ' meals.'; } catch { msg.textContent = 'That file didn’t look like a LuLu export.'; } imp.value = ''; };
  openSheet(h('div', { class: 'panel' },
    h('h2', {}, first ? 'Who’s eating?' : 'Settings'),
    h('p', { class: 'sub' }, 'Your ratings and payments are tagged with this name.'), inp,
    h('div', { class: 'btns' }, h('button', { class: 'btn pri', onclick: save }, 'Save')),
    first ? '' : [h('label', {}, 'Share between phones'), h('p', { class: 'sub' }, 'Until live sync is added, export from one phone and import on the other. Ratings from both of you are merged.'),
      h('div', { class: 'btns', style: 'margin-top:0' }, h('button', { class: 'btn', onclick: exportJson }, 'Export'), h('button', { class: 'btn', onclick: () => imp.click() }, 'Import')), imp, msg]), !first);
  setTimeout(() => inp.focus(), 50);
}
function exportJson() {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(entries)], { type: 'application/json' })), download: 'lulu-' + todayStr() + '.json' });
  document.body.append(a); a.click(); a.remove();
}
function merge(a, b) {
  const [n, o] = (b.updatedAt || 0) > (a.updatedAt || 0) ? [b, a] : [a, b], rs = new Map();
  for (const r of [...(o.ratings || []), ...(n.ratings || [])]) rs.set(r.n, r);
  return { ...n, ratings: [...rs.values()] };
}
async function importJson(file) {
  const list = JSON.parse(await file.text()); if (!Array.isArray(list)) throw new Error('bad');
  let n = 0;
  for (const inc of list) { if (!inc || !inc.id || !inc.dish) continue; const cur = entries.find((x) => x.id === inc.id); await saveEntry(cur ? merge(cur, inc) : inc); n++; }
  return n;
}

/* ---- add / edit form ---- */
function openForm(ed) {
  if (!me) return settings(true);
  const f = ed ? { type: ed.type || 'Dining out', meal: ed.meal || 'Dinner', stars: ((ed.ratings || []).find((r) => r.n === me) || {}).s || 0, again: ed.again || '', photo: ed.photo || '', receipt: ed.receipt || '' } : { type: 'Dining out', meal: 'Dinner', stars: 0, again: '', photo: '', receipt: '' };
  const dish = h('input', { type: 'text', placeholder: 'e.g. Chicken momo', maxlength: 80, value: ed ? ed.dish : '' });
  const place = h('input', { type: 'text', placeholder: 'Restaurant or café name', maxlength: 80, value: ed ? ed.place || '' : '' });
  const price = h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', placeholder: '0', value: ed && ed.price ? ed.price : '' });
  const paid = h('input', { type: 'text', maxlength: 24, value: ed ? ed.paidBy || me : me });
  const date = h('input', { type: 'date', value: ed ? ed.date : todayStr() });
  const notes = h('textarea', { placeholder: 'What made it great, or not?', maxlength: 500, value: ed ? ed.notes || '' : '' });
  const starBox = h('div'); const paintStars = () => starBox.replaceChildren(stars(f.stars, (i) => { f.stars = f.stars === i ? 0 : i; paintStars(); })); paintStars();
  const err = h('div', { class: 'err' });
  let dateTouched = false; date.addEventListener('input', () => { dateTouched = true; });
  const ocrNote = h('div', { class: 'sub' });
  const runOcr = async () => { // reads the receipt on this device, then fills only the fields you haven't filled yourself
    ocrNote.textContent = 'Reading receipt…';
    try {
      const [{ readReceipt }, { parseReceipt }] = await Promise.all([import('./ocr.js'), import('./receipt.js')]);
      const text = await readReceipt(f.receipt, (st, p) => { ocrNote.textContent = st === 'recognizing text' ? 'Reading receipt… ' + Math.round(p * 100) + '%' : 'Preparing the reader (first time only)…'; });
      const r = parseReceipt(text), got = [];
      if (r.place && !place.value.trim()) { place.value = r.place; got.push('place'); }
      if (r.total && !price.value) { price.value = r.total; got.push('total'); }
      if (r.date && !dateTouched && !ed) { date.value = r.date; got.push('date'); }
      ocrNote.textContent = got.length ? 'Filled in ' + got.join(', ') + ' from the receipt. Please check them.' : 'Couldn’t find a place, total or date. You can type them in.';
    } catch { ocrNote.textContent = 'Couldn’t read this receipt. You can type the details in.'; }
  };
  const save = async () => {
    if (!dish.value.trim()) { err.textContent = 'Give the meal a name first.'; return; }
    if (!place.value.trim()) { err.textContent = 'Where did you eat?'; return; }
    const rs = (ed ? ed.ratings || [] : []).filter((r) => r.n !== me); if (f.stars) rs.push({ n: me, s: f.stars });
    await saveEntry({ id: ed ? ed.id : crypto.randomUUID(), dish: dish.value.trim(), place: place.value.trim(), type: f.type, meal: f.meal, price: parseFloat(price.value) || 0, paidBy: paid.value.trim() || me, date: date.value || todayStr(), notes: notes.value.trim(), again: f.again, photo: f.photo, receipt: f.receipt, createdAt: ed ? ed.createdAt : Date.now(), updatedAt: Date.now(), by: ed ? ed.by : me, ratings: rs });
    closeSheet();
  };
  openSheet(h('div', { class: 'panel' }, h('h2', {}, ed ? 'Edit meal' : 'Log a meal'),
    h('label', {}, 'What did you eat?'), dish, h('label', {}, 'Where?'), place,
    h('label', {}, 'Type'), seg(TYPES, f.type, (v) => f.type = v), h('label', {}, 'Meal'), seg(MEALS, f.meal, (v) => f.meal = v),
    h('div', { class: 'two' }, h('div', {}, h('label', {}, 'Price (' + CUR + ')'), price), h('div', {}, h('label', {}, 'Paid by'), paid)),
    h('label', {}, 'Date'), date, h('label', {}, 'Your rating'), starBox,
    h('label', {}, 'Eat it again?'), seg(AGAIN, f.again, (v) => f.again = v), h('label', {}, 'Notes'), notes,
    h('label', {}, 'Dish photo'), photoField(f, 'photo', 1024), h('label', {}, 'Receipt'), photoField(f, 'receipt', 1600, runOcr), ocrNote, err,
    h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), h('button', { class: 'btn pri', onclick: save }, 'Save'))));
}

/* ---- actions ---- */
function rate(e, s) { if (!me) return settings(true); const rs = (e.ratings || []).filter((r) => r.n !== me), m = (e.ratings || []).find((r) => r.n === me); if (!m || m.s !== s) rs.push({ n: me, s }); saveEntry({ ...e, ratings: rs, updatedAt: Date.now() }); }
const setAgain = (e, v) => saveEntry({ ...e, again: e.again === v ? '' : v, updatedAt: Date.now() });
async function del(e) { if (confirmId !== e.id) { confirmId = e.id; render(); return; } confirmId = null; await store.remove(e.id); entries = entries.filter((x) => x.id !== e.id); render(); }
const viewImg = (src) => openSheet(h('div', { class: 'panel' }, h('img', { class: 'big', src }), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: closeSheet }, 'Close'))));

/* ---- views ---- */
function card(e) {
  const mine = (e.ratings || []).find((r) => r.n === me), ag = AGAIN.find((a) => a[0] === e.again);
  const th = (src, alt) => safeImg(src) ? h('img', { class: 'thumb', src, alt, onclick: () => viewImg(src) }) : null;
  return h('div', { class: 'card' },
    h('div', { class: 'row' },
      h('div', {}, h('p', { class: 'dish' }, e.dish, ag ? h('span', { class: 'badge ' + (e.again === 'yes' ? 'again' : e.again === 'no' ? 'never' : 'maybe') }, ag[1]) : null), h('div', { class: 'meta' }, [e.meal, e.type, e.place].filter(Boolean).join(' · '))),
      h('div', { style: 'text-align:right' }, e.price ? h('div', { class: 'price' }, money(e.price)) : null, e.price && e.paidBy ? h('div', { class: 'meta' }, 'paid by ' + e.paidBy) : null)),
    e.notes ? h('p', { class: 'note' }, e.notes) : null,
    h('div', { class: 'ratings' },
      (e.ratings || []).filter((r) => r.n !== me).map((r) => h('span', {}, h('span', { class: 'rname' }, r.n), stars(r.s, () => {}))),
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
  const list = entries.filter((e) => (!s || ((e.dish || '') + ' ' + (e.place || '') + ' ' + (e.notes || '')).toLowerCase().includes(s)) && (!flt.r4 || avgR(e) >= 4) && (!flt.month || (e.date || '').startsWith(month)) && (!flt.type || e.type === flt.type) && (!flt.again || e.again === 'yes'));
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
  const total = list.reduce((a, e) => a + (e.price || 0), 0), all = list.flatMap((e) => (e.ratings || []).map((r) => r.s));
  const byType = {}, byPayer = {}, byDish = {};
  for (const e of list) {
    byType[e.type || 'Other'] = (byType[e.type || 'Other'] || 0) + (e.price || 0);
    if (e.price) byPayer[e.paidBy || '?'] = (byPayer[e.paidBy || '?'] || 0) + e.price;
    const rs = (e.ratings || []).map((r) => r.s); if (rs.length) { const k = e.dish.toLowerCase(); (byDish[k] = byDish[k] || { n: e.dish, s: [] }).s.push(...rs); }
  }
  const bars = (o) => { const mx = Math.max(1, ...Object.values(o)); return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('div', { style: 'margin-bottom:10px' }, h('div', { class: 'row' }, h('span', {}, k), h('b', {}, money(v))), h('div', { class: 'bar' }, h('i', { style: 'width:' + (v / mx * 100) + '%' })))); };
  const top = Object.values(byDish).map((d) => ({ n: d.n, a: d.s.reduce((x, y) => x + y, 0) / d.s.length, c: d.s.length })).sort((a, b) => b.a - a.a || b.c - a.c).slice(0, 5);
  const never = list.filter((e) => e.again === 'no'), title = (t) => h('p', { class: 'dish', style: 'margin-bottom:10px' }, t);
  return h('div', {},
    h('div', { class: 'seg', style: 'margin-bottom:12px' }, [['month', 'This month'], ['all', 'All time']].map(([v, l]) => h('button', { class: range === v ? 'on' : '', onclick: () => { range = v; render(); } }, l))),
    h('div', { class: 'stat' },
      h('div', { class: 'card' }, h('div', { class: 'num' }, money(total)), h('div', { class: 'meta' }, 'spent')), h('div', { class: 'card' }, h('div', { class: 'num' }, list.length), h('div', { class: 'meta' }, 'meals')),
      h('div', { class: 'card' }, h('div', { class: 'num' }, all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1) + ' ★' : '–'), h('div', { class: 'meta' }, 'avg rating')), h('div', { class: 'card' }, h('div', { class: 'num' }, list.length ? money(total / list.length) : '–'), h('div', { class: 'meta' }, 'per meal'))),
    Object.keys(byType).length ? h('div', { class: 'card' }, title('Spending by type'), bars(byType)) : null,
    Object.keys(byPayer).length ? h('div', { class: 'card' }, title('Who paid'), bars(byPayer)) : null,
    top.length ? h('div', { class: 'card' }, title('Top rated'), top.map((d) => h('div', { class: 'row', style: 'margin-bottom:4px' }, h('span', {}, d.n), h('span', { class: 'meta' }, d.a.toFixed(1) + ' ★ · ' + d.c + (d.c > 1 ? ' ratings' : ' rating'))))) : null,
    never.length ? h('div', { class: 'card' }, title('🚫 Never again'), never.map((e) => h('div', { class: 'meta' }, e.dish + (e.place ? ' @ ' + e.place : '')))) : null,
    !list.length ? h('div', { class: 'empty' }, 'No meals in this range yet.') : null);
}
function paintCtl() {
  $('#ctl').style.display = tab === 'journal' ? '' : 'none';
  const chip = (l, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', onclick: () => { fn(); paintCtl(); render(); } }, l);
  const tog = (v) => () => { flt.type = flt.type === v ? '' : v; };
  $('#chips').replaceChildren(
    h('div', { class: 'wr' }, chip('Rating 4+', flt.r4, () => flt.r4 = !flt.r4), chip('This month', flt.month, () => flt.month = !flt.month), chip('Dining out', flt.type === 'Dining out', tog('Dining out')), chip('Takeaway', flt.type === 'Takeaway', tog('Takeaway')), chip('Eat again', flt.again, () => flt.again = !flt.again)),
    h('div', { class: 'wr', style: 'align-items:center' }, h('span', { class: 'sub', style: 'margin:0' }, 'Group by'), [['day', 'Day'], ['place', 'Place'], ['meal', 'Meal'], ['rating', 'Rating']].map(([v, l]) => chip(l, grp === v, () => grp = v))));
}
function render() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  $('#view').replaceChildren(tab === 'journal' ? journal() : stats());
}

/* ---- boot ---- */
document.querySelectorAll('.tab').forEach((b) => b.onclick = () => { tab = b.dataset.t; paintCtl(); render(); });
$('#who').onclick = () => settings(false);
$('#fab').onclick = () => openForm();
$('#q').oninput = (ev) => { q = ev.target.value; render(); };
paintWho(); paintCtl();
store.all().then((list) => { entries = list; sortEntries(); render(); if (!me) settings(true); }).catch(() => { $('#view').replaceChildren(h('div', { class: 'empty' }, 'Couldn’t open local storage in this browser.')); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
