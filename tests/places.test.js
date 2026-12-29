import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { matchPlace, mapLink, sameName } from '../public/places.js';

const listed = [
  ['Himalayan Java', 27.71, 85.31, 'n1'], ['Himalayan Java Coffee', 27.72, 85.32, 'n2'],
  ['Roadhouse Cafe', 27.70, 85.30, 'n3'], ['Fire & Ice Restaurant', 27.73, 85.33, 'w4'], ['Corner House Momo', 27.74, 85.34, 'n5'],
];

test('misheard names find the right place', () => {
  assert.deepEqual(matchPlace('Road house cafe', [], listed), { name: 'Roadhouse Cafe', lat: 27.7, lng: 85.3, osm: 'n3' });
  assert.equal(matchPlace('Fire and Ice', [], listed).name, 'Fire & Ice Restaurant');
  assert.equal(matchPlace('Himalayan Jawa', [], listed).name, 'Himalayan Java');
});

test('several branches give a name but no position', () => {
  assert.deepEqual(matchPlace('Himalayan Java', [], listed), { name: 'Himalayan Java' });
});

test('places you logged come first and keep their position', () => {
  const logged = [{ place: 'Himalayan Jawa Thamel' }, { place: 'Fire & Ice', lat: 1, lng: 2 }];
  assert.deepEqual(matchPlace('Fire and Ice', logged, listed), { name: 'Fire & Ice', lat: 1, lng: 2 });
});

test('unsure means no match', () => {
  for (const heard of ['Corner', 'Zzyzx', 'Java', '', 'Home']) assert.equal(matchPlace(heard, [], listed), null, heard);
});

test('a name that only sounds right is the last resort', () => {
  const places = [...listed, ['Trisara', 27.75, 85.35, 'n6'], ['Bajeko Sekuwa', 27.76, 85.36, 'n7'], ['Newa Lahana', 27.77, 85.37, 'n8'], ['Niwa Lohani', 27.78, 85.38, 'n9']];
  assert.equal(matchPlace('Trezorra', [], places).name, 'Trisara');
  assert.equal(matchPlace('Bejko Sikiwo', [], places).name, 'Bajeko Sekuwa');
  assert.equal(matchPlace('Trezorra', [{ place: 'Trisara', lat: 1, lng: 2 }], []).lat, 1);
  assert.equal(matchPlace('Neewo Luhuno', [], places), null); // Two places sound like this.
});

test('names compare without accents, case or punctuation', () => {
  assert.equal(sameName('Fire & Ice', 'fire and ice'), true);
  assert.equal(sameName('Corner Café', 'Corner Cafe'), true);
  assert.equal(sameName('Corner Café', 'Corner'), false);
});

test('map links', () => {
  assert.deepEqual(mapLink({ place: 'A', osm: 'w4', lat: 1, lng: 2 }), { href: 'https://www.openstreetmap.org/way/4', exact: true });
  assert.deepEqual(mapLink({ place: 'A', lat: 1, lng: 2 }), { href: 'https://www.openstreetmap.org/?mlat=1&mlon=2#map=18/1/2', exact: true });
  assert.deepEqual(mapLink({ place: 'Fire & Ice' }), { href: 'https://www.google.com/maps/search/?api=1&query=Fire%20%26%20Ice', exact: false });
  assert.equal(mapLink({ place: 'A', osm: 'javascript:1' }).exact, false);
});

test('the real list works', async () => {
  const real = JSON.parse(await readFile(new URL('../public/places.json', import.meta.url), 'utf8'));
  assert.ok(real.length > 3000);
  assert.ok(real.every(([name, lat, lng, id]) => name && lat > 27 && lng > 85 && /^[nwr]\d+$/.test(id)));
  assert.equal(matchPlace('Himalayan Jawa', [], real).name, 'Himalayan Java');
  assert.equal(matchPlace('Fire and Ice', [], real).name, 'Fire & Ice Restaurant');
  assert.equal(matchPlace('Bota Momo', [], real).name, 'Bota Momo');
});
