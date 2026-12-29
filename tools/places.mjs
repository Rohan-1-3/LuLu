// Rebuilds public/places.json from OpenStreetMap: node tools/places.mjs
import { writeFile } from 'node:fs/promises';

const query = `[out:json][timeout:80];
nwr[amenity~"^(restaurant|cafe|fast_food|bar)$"][name](27.60,85.20,27.80,85.55);
out center tags;`;
const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'food-journal-place-list/1.0' },
});
if (!response.ok) throw new Error('OpenStreetMap answered ' + response.status + '. Try again in a few minutes.');
const { elements, remark } = await response.json();
const places = elements.map(({ type, id, lat, lon, center, tags }) => [
  (tags['name:en'] || tags.name).trim(), +(lat ?? center.lat).toFixed(5), +(lon ?? center.lon).toFixed(5), type[0] + id,
]).filter(([name]) => name).sort((a, b) => a[3].localeCompare(b[3]));
// A cut-off answer must not replace a good list.
if (remark || places.length < 3000) throw new Error('Only ' + places.length + ' places arrived. The old list was kept. ' + (remark || ''));
await writeFile(new URL('../public/places.json', import.meta.url), '[\n' + places.map((place) => JSON.stringify(place)).join(',\n') + '\n]\n');
console.log('Saved ' + places.length + ' places.');
