import test from 'node:test';
import assert from 'node:assert/strict';
import { rated, readBackup, missing } from '../public/journal.js';

const today = '2026-12-29';
const jpeg = 'data:image/jpeg;base64,AAAA';

test('old 5-star ratings become ratings out of 10', () => {
  assert.equal(rated({ rating: 7, ratings: [{ n: 'A', s: 1 }] }), 7);
  assert.equal(rated({ ratings: [{ n: 'A', s: 4 }] }), 8);
  assert.equal(rated({ ratings: [{ n: 'A', s: 4 }, { n: 'B', s: 3 }] }), 7);
  assert.equal(rated({ ratings: [{ n: 'A', s: 4 }, { n: 'B', s: 0 }] }), 8);
  for (const entry of [{}, { ratings: [] }, { ratings: [{ n: 'A', s: 0 }] }, { rating: 0 }]) assert.equal(rated(entry), 0);
});

test('required fields', () => {
  const meal = { dish: 'Momo', place: 'Bota Momo', price: 0, date: today, rating: 8, notes: 'Good' };
  assert.deepEqual(missing(meal, today), []);
  assert.deepEqual(missing({ ...meal, date: '2026-12-30' }, today), ['date']);
  assert.deepEqual(missing({ dish: ' ', place: '', price: null, date: '', rating: 0, notes: '' }, today), ['dish', 'place', 'price', 'date', 'rating', 'notes']);
  assert.deepEqual(missing({ ...meal, price: NaN }, today), ['price']);
  assert.deepEqual(missing({ ...meal, price: -5 }, today), ['price']);
});

test('restores backups from every version', () => {
  const old = { id: 'a', dish: 'Pizza', place: 'Lakeside', date: '2026-12-01', price: 900, ratings: [{ n: 'A', s: 4 }], lat: 27.7, lng: 85.3, photo: jpeg, updatedAt: 5 };
  for (const data of [[old], { version: 2, entries: [old], wishlist: [] }]) {
    const { entries: [meal] } = readBackup(data, [], [], today);
    assert.equal(meal.rating, 8);
    assert.deepEqual([meal.dish, meal.lat, meal.lng, meal.photo], ['Pizza', 27.7, 85.3, jpeg]);
  }
  const meal = { id: 'b', dish: 'Momo', place: 'Bota Momo', date: today, price: 200, rating: 9, notes: 'Good', heard: 'momo', osm: 'n1', updatedAt: 6 };
  const { entries, wishlist } = readBackup({ version: 3, entries: [meal], wishlist: [{ id: 'w', name: 'Honacha', updatedAt: 1 }] }, [], [], today);
  assert.deepEqual([entries[0].rating, entries[0].heard, entries[0].osm, wishlist[0].name], [9, 'momo', 'n1', 'Honacha']);
});

test('the newer copy wins and hidden details on this phone survive', () => {
  const here = { id: 'a', dish: 'New', rating: 9, updatedAt: 10, paidBy: 'A' };
  const file = (updatedAt) => ({ version: 3, entries: [{ id: 'a', dish: 'File', rating: 5, updatedAt }], wishlist: [] });
  assert.deepEqual(readBackup(file(5), [here], [], today).entries, []);
  const [meal] = readBackup(file(20), [here], [], today).entries;
  assert.deepEqual([meal.dish, meal.rating, meal.paidBy], ['File', 5, 'A']);
});

test('unsafe or damaged values are cleaned', () => {
  const { entries: [meal, ...more] } = readBackup([
    { id: 'a', dish: 'x'.repeat(200), date: 'soon', price: 'NaN', rating: 99, photo: 'javascript:alert(1)', receipt: 'data:image/svg+xml,x', osm: '"><img>', lat: 999, lng: 0 },
    { dish: 'no id' }, null, 'text', { id: 'b' },
  ], [], [], today);
  assert.equal(more.length, 0);
  assert.deepEqual([meal.dish.length, meal.date, meal.price, meal.rating, meal.photo, meal.receipt, meal.osm, meal.lat], [80, today, 0, 0, '', '', undefined, undefined]);
});

test('files that are not LuLu backups are refused', () => {
  for (const data of [null, {}, { entries: 1 }, 'text', 5, { entries: [{ a: 1 }], wishlist: [] }, [{ a: 1 }]]) assert.throws(() => readBackup(data, [], [], today));
});
