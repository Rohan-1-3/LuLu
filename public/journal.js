export const validPin = (value) => Number.isFinite(value?.lat) && Number.isFinite(value?.lng) &&
  Math.abs(value.lat) <= 90 && Math.abs(value.lng) <= 180;

const outOfTen = (value) => Number.isInteger(value) && value >= 1 && value <= 10 ? value : 0;

// Meals saved before the change carry up to two 5-star ratings instead of one out of 10.
export function rated({ rating, ratings }) {
  if (rating != null) return outOfTen(rating);
  const old = (Array.isArray(ratings) ? ratings : []).map((each) => each?.s).filter((s) => s >= 1 && s <= 5);
  return old.length ? Math.round(old.reduce((sum, s) => sum + s, 0) / old.length * 2) : 0;
}

export function missing(meal, today) {
  const ok = {
    dish: meal.dish?.trim(), place: meal.place?.trim(), price: Number.isFinite(meal.price) && meal.price >= 0,
    date: meal.date && meal.date <= today, rating: outOfTen(meal.rating), notes: meal.notes?.trim(),
  };
  return Object.keys(ok).filter((name) => !ok[name]);
}

const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const image = (value) => typeof value === 'string' && value.startsWith('data:image/jpeg;base64,') ? value : '';
const time = (value) => Number(value) || 0;

// Checks a backup and returns only what should be written. Throws when it is not a LuLu backup.
export function readBackup(data, meals, wishes, today) {
  const backup = Array.isArray(data) ? { entries: data, wishlist: [] } : data;
  if (!Array.isArray(backup?.entries) || !Array.isArray(backup.wishlist)) throw new Error('Not a LuLu backup.');
  const newest = (saved, found) => {
    const here = new Map(saved.map((item) => [item.id, item])), result = new Map();
    for (const item of found) {
      const known = result.get(item.id) || here.get(item.id);
      if (!known || item.updatedAt > time(known.updatedAt)) result.set(item.id, { ...known, ...item });
    }
    return [...result.values()];
  };
  const entries = backup.entries.filter((item) => text(item?.id, 128) && text(item.dish, 80)).map((item) => ({
    id: text(item.id, 128), dish: text(item.dish, 80), place: text(item.place, 80), notes: text(item.notes, 10000), heard: text(item.heard, 10000),
    date: /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : today,
    price: +item.price >= 0 ? Math.min(+item.price, 99999999) : 0, rating: rated(item),
    photo: image(item.photo), receipt: image(item.receipt), placeId: text(item.placeId, 250),
    osm: /^[nwr]\d+$/.test(item.osm) ? item.osm : undefined,
    lat: validPin(item) ? item.lat : undefined, lng: validPin(item) ? item.lng : undefined,
    createdAt: time(item.createdAt), updatedAt: time(item.updatedAt),
  }));
  const wishlist = backup.wishlist.filter((item) => text(item?.id, 128) && text(item.name, 80)).map((item) => ({
    id: text(item.id, 128), name: text(item.name, 80), notes: text(item.notes, 250), updatedAt: time(item.updatedAt),
  }));
  if (backup.entries.length && !entries.length) throw new Error('No meals in this file.');
  return { entries: newest(meals, entries), wishlist: newest(wishes, wishlist) };
}
