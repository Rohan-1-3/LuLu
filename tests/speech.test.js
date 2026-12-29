import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpoken } from '../public/speech.js';

test('a whole sentence fills every field', () => {
  assert.deepEqual(parseSpoken('I had chicken momo at Himalayan Java for four fifty, eight out of ten. A bit too spicy.'),
    { dish: 'Chicken momo', place: 'Himalayan Java', price: 450, rating: 8, notes: 'A bit too spicy' });
  assert.deepEqual(parseSpoken('Buff sekuwa from Sekuwa House, 480 rupees, 8 out of 10, really juicy.'),
    { dish: 'Buff sekuwa', place: 'Sekuwa House', price: 480, rating: 8, notes: 'Really juicy' });
  const pizza = 'We ate pizza at Lakeside Pizza yesterday. It cost twelve hundred. Seven out of ten.';
  assert.deepEqual(parseSpoken(pizza), { dish: 'Pizza', place: 'Lakeside Pizza', price: 1200, rating: 7, day: -1, notes: pizza });
});

test('other ways of saying it', () => {
  const at = (text) => { const { dish, place } = parseSpoken(text); return [dish, place]; };
  assert.deepEqual(at('At Himalayan Java, I had chicken momo.'), ['Chicken momo', 'Himalayan Java']);
  assert.deepEqual(at('We went to Fire and Ice and had a margherita pizza for 950.'), ['Margherita pizza', 'Fire and Ice']);
  assert.deepEqual(at('Okay, so today I ordered buff chow mein in Bota Momo with friends.'), ['Buff chow mein', 'Bota Momo']);
  assert.deepEqual(at('I had thukpa.'), ['Thukpa', undefined]);
  assert.deepEqual(at('The service was slow at Corner Café.'), [undefined, undefined]);
  assert.equal(parseSpoken('I had momo at Bota Momo with friends, 200 rupees.').notes, 'With friends');
});

test('prices', () => {
  const price = (text) => parseSpoken(text).price;
  for (const [text, value] of [
    ['one twenty rupees', 120], ['twenty five rupees', 25], ['one thousand two hundred rupees', 1200], ['two fifty rupees', 250],
    ['a hundred and fifty rupees', 150], ['twelve fifty rupees', 1250], ['four twenty five rupees', 425], ['Rs. 1,200', 1200],
    ['It cost $4.50.', 450], ['The bill came to 900.', 900], ['Momo at Corner Café, 450, nice.', 450],
    ['Momo at 1905 Cafe', undefined], ['Dinner for two people at Corner Café', undefined], ['Momo for four', undefined], ['I had ten pieces', undefined],
  ]) assert.equal(price(text), value, text);
});

test('ratings', () => {
  const rating = (text) => parseSpoken(text).rating;
  for (const [text, value] of [
    ['Four out of five stars', 8], ['9/10', 9], ['ten out of ten', 10], ['eight on ten', 8], ["I'd give it an 8.", 8], ['Rating is six.', 6],
    ['7.5 out of 10', 8], ['eight stars', 8], ['four stars', undefined], ['Eleven out of ten', undefined], ['0 out of 10', undefined], ['momo', undefined],
  ]) assert.equal(rating(text), value, text);
});

test('days', () => {
  assert.equal(parseSpoken('I had momo at Bota Momo last night').day, -1);
  assert.equal(parseSpoken('I had momo at Bota Momo the day before yesterday').day, -2);
  const today = parseSpoken('I had momo at Bota Momo today');
  assert.equal(today.place, 'Bota Momo');
  assert.equal(today.day, undefined);
});

test('names that look like dates or prices stay names', () => {
  assert.equal(parseSpoken('Momo at 1905 Cafe').place, '1905 Cafe');
  assert.equal(parseSpoken('Momo at Friday Bar, 300 rupees').place, 'Friday Bar');
  assert.equal(parseSpoken('Momo at Yesterday Cafe').place, 'Yesterday Cafe');
});

test('nothing useful gives nothing', () => {
  for (const text of ['', '...', '[BLANK_AUDIO]', '(music)', 'Thank you.', 'you', ' ♪ ']) assert.deepEqual(parseSpoken(text), {}, text);
});

test('rambling speech still lands in the right fields', () => {
  assert.deepEqual(parseSpoken('So we just had samay baji and aila at Honacha, it was 650 rupees and I would give it nine out of ten because the bara was amazing.'),
    { dish: 'Samay baji and aila', place: 'Honacha', price: 650, rating: 9, notes: 'Because the bara was amazing' });
  assert.deepEqual(parseSpoken('I went to Roadhouse Cafe. I had a pizza. It cost 1,150 rupees. 8/10. Lovely crust.'),
    { dish: 'Pizza', place: 'Roadhouse Cafe', price: 1150, rating: 8, notes: 'Lovely crust' });
  const { dish, place, price } = parseSpoken('Um, buff momo at, uh, Bota Momo, 60 rupees each, we paid 240 total.');
  assert.deepEqual([dish, place, price], ['Buff momo', 'Bota Momo', 240]);
  const sizzler = parseSpoken('It was at Trisara and I had the sizzler, one thousand four hundred and fifty, eight and a half out of ten');
  assert.deepEqual([sizzler.dish, sizzler.place, sizzler.price, sizzler.rating], ['Sizzler', 'Trisara', 1450, 9]);
  assert.equal(parseSpoken('I had buff momo, it was at Bota Momo.').place, 'Bota Momo');
});
