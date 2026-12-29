import { sound } from './speech.js';

const generic = /\b(?:restaurant|cafe|coffee|shop|bar|hotel|pvt|ltd)\b/g;
const plain = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ')
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').replace(/^ ?the /, '').trim();
const squash = (text) => text.replaceAll(' ', '');
const core = (name) => squash(name.replace(generic, '')) || squash(name);
export const sameName = (a, b) => squash(plain(a)) === squash(plain(b));

function edits(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return Infinity;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= limit ? row[b.length] : Infinity;
}

// The closest name, or null when nothing is close or two different names are equally close.
function closest(heard, names) {
  const full = plain(heard), whole = squash(full), short = core(full);
  if (whole.length < 4) return null;
  let best = { cost: Infinity };
  for (const name of new Set(names)) {
    const other = plain(name), key = squash(other);
    const cost = Math.min(edits(whole, key, Math.min(3, Math.floor(whole.length / 5))),
      short.length > 4 ? edits(short, core(other), Math.min(3, Math.floor(short.length / 5))) + 0.5 : Infinity);
    if (cost < best.cost) best = { cost, name, key };
    else if (cost === best.cost && cost < Infinity && key !== best.key) best.tied = true;
  }
  return best.cost === Infinity || best.tied ? null : best.name;
}

// Speech models misspell names they don't know, but keep the sound. Short sounds fit too many names.
function soundsLike(heard, names) {
  const key = sound(core(plain(heard)));
  if (key.length < 4) return null;
  const found = names.filter((name) => sound(core(plain(name))) === key);
  return new Set(found.map((name) => core(plain(name)))).size === 1 ? found[0] : null;
}

export function matchPlace(heard, logged, listed) {
  const mine = logged.map(({ place }) => place).filter(Boolean), all = listed.map(([place]) => place);
  const known = closest(heard, mine) || soundsLike(heard, mine);
  if (known) {
    const { lat, lng, osm } = logged.find((meal) => meal.place === known && (meal.osm || meal.lat)) || {};
    return { name: known, ...(lat ? { lat, lng } : {}), ...(osm ? { osm } : {}) };
  }
  const name = closest(heard, all) || soundsLike(heard, all);
  if (!name) return null;
  const branches = listed.filter(([place]) => core(plain(place)) === core(plain(name)));
  if (branches.length > 1) return { name }; // Which branch is unknown, so do not point at one.
  const [, lat, lng, osm] = branches[0];
  return { name, lat, lng, osm };
}

export function mapLink({ place = '', osm, lat, lng, placeId }) {
  const [, type, id] = /^([nwr])(\d+)$/.exec(osm || '') || [];
  if (id) return { href: 'https://www.openstreetmap.org/' + { n: 'node', w: 'way', r: 'relation' }[type] + '/' + id, exact: true };
  const search = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
  if (placeId) return { href: search + '&query_place_id=' + encodeURIComponent(placeId), exact: true };
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { href: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`, exact: true };
  return { href: search, exact: false };
}

let list;
export const loadPlaces = () => list ||= fetch('places.json').then((response) => response.ok ? response.json() : Promise.reject())
  .catch(() => { list = null; return []; });
