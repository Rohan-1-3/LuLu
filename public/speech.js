const NUM = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const word = '(?:' + [...Object.keys(NUM), 'hundred', 'thousand'].join('|') + ')\\b';
const amount = '\\b(\\d[\\d,]*(?:\\.\\d+)?|' + word + '(?:[ -]+(?:and[ -]+)?' + word + ')*)(?![\\d%])';
const currency = '(?:rs\\b\\.?|npr\\b|nrs\\b\\.?|rupees?\\b|rupiya\\b|dollars?\\b|bucks\\b)';
const counted = '(?!\\s*(?:people|persons?|of us|friends|plates?|pieces?|minutes?|hours?|days?|times|years?|am\\b|pm\\b|o.clock))';
const clear = [new RegExp('(?:\\b' + currency + '|[$₹€£])\\s*' + amount, 'i'), new RegExp(amount + '\\s*' + currency + '(?!\\s*(?:each|per)\\b)', 'i')];
// Without a currency these could be a head count, so small numbers are ignored.
const likely = [
  new RegExp('\\b(?:for|paid|pay|priced?|costs?|costing|spent|total|bill)\\s+(?:(?:was|is|of|me|us|came|to|about|around|only|just|at)\\s+)*' + amount + counted, 'i'),
  new RegExp('[,;]\\s*' + amount + '\\s*(?=[,;.!?]|$)', 'i'),
];
const score = '\\b(10|[1-9](?:\\.\\d)?|one|two|three|four|five|six|seven|eight|nine|ten)(\\s+and a half)?';
const outOf = '\\s*(?:\\/|out of|over|on|by)\\s*';
const ratings = [
  [new RegExp(score + outOf + '(?:10|ten)\\b(?:\\s*stars?)?', 'i'), 1],
  [new RegExp(score + outOf + '(?:5|five)\\b(?:\\s*stars?)?', 'i'), 2],
  [new RegExp('\\b(?:rat(?:e|ed|ing)|give it|gave it)(?:\\s+(?:it|this|is|was|of|an?))*\\s+' + score + '\\b(?!\\s*out of)', 'i'), 1],
  [/\b(6|7|8|9|10|six|seven|eight|nine|ten)\s+stars?\b/i, 1], // "Four stars" could mean out of 5 or 10, so it stays blank.
];
// "Four hundred, no, four fifty" means the second number.
const cue = '[\\s,.]+(?:no|sorry|actually|wait|i mean)\\b[\\s,.]*(?:(?:no|sorry|actually|wait|i mean|make (?:it|that)|it was)\\b[\\s,.]*)*';
const newPrice = new RegExp('(?<!out of\\s|\\/\\s?)(?:' + currency + '\\s*|[$₹€£]\\s*)?' + amount + '(?:\\s*' + currency + ')?' + cue + '(?=(?:' + currency + '\\s*|[$₹€£]\\s*)?' + amount + counted + '(?!\\s*(?:out of|stars?)))', 'gi');
const newRating = new RegExp(score + '(?:' + outOf + '(?:10|ten))?' + cue + '(?=' + score + outOf + '(?:10|ten)\\b)', 'gi');
const who = "(?:(?:i|we|(?:the\\s+)?\\w+ of us|(?:me|my \\w+) and \\w+)(?:'ve)?\\s+)?";
const ate = '(?:had|ate|ordered|got|tried|grabbed|shared|eaten)';
const lead = new RegExp("^\\W*(?:(?:okay|ok|so|um|uh|well|yeah|and|then)\\b[\\s,]*)*" + who + "(?:(?:just|also)\\s+)?" + ate + '\\s+', 'i');
const article = /^\W*(?:(?:the|a|an|some)\s+)?/i;
const stop = '(?=\\s+(?:for|but|with|which|was|were|is|really|because|on|and (?:it|we|i|the|then|paid|had))\\b|[,;.!?]|\\s*$)';
const dishThenPlace = new RegExp('^(.+?)\\s+(?:at|from|in(?=\\s+(?:the\\s+)?[A-Z\\d]))\\s+(?!(?:night|noon|lunch|dinner|first|least|all)\\b)(.+?)' + stop);
const placeThenDish = new RegExp("^\\W*(?:(?:okay|ok|so|um|uh|well|yeah)\\b[\\s,]*)*(?:at|from|in|" + who + "(?:went to|visited)|(?:i'm|i am|we're|we are|it was)\\s+(?:at|in|from))\\s+(.+?)[\\s,]+(?:and\\s+)?(?:(?:i|we)\\s+)?" + ate + '\\s+(.+?)' + stop, 'i');
const placeOnly = new RegExp('\\b(?:' + who + '(?:went to|visited)|(?:it|we|i)\\s+(?:was|were)\\s+(?:at|in|from))\\s+(.+?)' + stop, 'i');
// "It was" or "I would give it" belongs to the number after it, so it leaves with it.
const before = /(?:\b(?:and|it|that|the|my|price|bill|cost|costs|total|rating|was|is|came|to|for|around|about|only|just|we|i|i'd|would|give|rate|paid)\b[\s,]*)+$/i;
const filler = new Set('it i we was is were the a an and so that for of with would give say rate rating at my our bill paid came to around about stars um uh okay ok only just well price cost total then'.split(' '));

function valueOf(raw) {
  // Whisper writes "four fifty" as 4.50. No meal costs that little in rupees.
  if (/^\d{1,2}\.\d\d$/.test(raw)) return Math.round(+raw * 100);
  if (/^\d/.test(raw)) return +raw.replaceAll(',', '');
  let full = 0, chunk = 0, plain = false;
  for (const part of raw.toLowerCase().split(/[ -]+/)) {
    if (part === 'and') continue;
    const n = NUM[part];
    if (part === 'hundred') chunk = (chunk || 1) * 100;
    else if (part === 'thousand') { full += (chunk || 1) * 1000; chunk = 0; }
    else chunk = plain && n >= 10 ? chunk * 100 + n : chunk + n; // "Four fifty" is 450, "twenty five" is 25.
    plain = Boolean(n);
  }
  return full + chunk;
}
const capital = (text) => text && text[0].toUpperCase() + text.slice(1);
const tidy = (text) => text.replace(/\s+/g, ' ').replace(/\s+(?=[,;.!?])/g, '').replace(/[,;.](?=[,;.!?])/g, '').replace(/^[\s,;.!?]+|[\s,;.]+$/g, '');

// How a name sounds: its consonants, with letters that sound alike made equal. "Delbut" and "dal bhat" are both "dlbt".
export const sound = (text) => text.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').replace(/augh|ph/g, 'f').replace(/ch/g, 'C')
  .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/^y/, 'j').replace(/h/g, '')
  .replace(/[wy](?![aeiou])/g, '').replace(/(.)\1+/g, '$1').replace(/[aeiou]/g, '');
// Local dishes that Whisper misspells. Leave out names that sound like ordinary food, such as choila (chilli) and bara (beer).
const dishes = new Map(['momo', 'jhol momo', 'kothey momo', 'dal bhat', 'thukpa', 'thenthuk', 'laphing', 'chow mein', 'chatamari', 'samay baji', 'sekuwa',
  'sukuti', 'yomari', 'sel roti', 'gundruk', 'dhido', 'kwati', 'sadeko', 'aloo tama', 'juju dhau', 'lakhamari', 'khaja set', 'tongba',
  'pani puri', 'chatpate'].map((name) => [sound(name), name]));
function localDish(dish) {
  const words = dish.split(' ');
  for (const size of [3, 2, 1]) for (let i = 0; i + size <= words.length; i++) {
    const name = dishes.get(sound(words.slice(i, i + size).join('')));
    if (name) words.splice(i, size, name);
  }
  return words.join(' ');
}

export function parseSpoken(raw) {
  const heard = raw.replaceAll('’', "'").replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]|,?\s*\b(?:um+|uh+|hmm+)\b,?/gi, ' ')
    .replace(/[.,]\s+(?=(?:out of|of us)\b)/gi, ' ').replace(/\s+/g, ' ').trim(); // Whisper can write "7. Out of 10".
  // Whisper invents these when it hears no words.
  if (!/[\p{L}\d]/u.test(heard) || /^(?:you|bye|thank you|thanks for watching)[.!]*$/i.test(heard)) return {};
  const out = {};
  let text = heard.replace(newRating, '').replace(newPrice, (all, first, second) => valueOf(second) >= 10 ? '' : all);
  const take = (match) => { text = text.slice(0, match.index).replace(before, '') + ' ' + text.slice(match.index + match[0].length); };

  for (const [pattern, scale] of ratings) {
    const match = text.match(pattern);
    if (match) { out.rating = Math.min(10, Math.round(((NUM[match[1].toLowerCase()] || +match[1]) + (match[2] ? 0.5 : 0)) * scale)); take(match); break; }
  }
  for (const pattern of [...clear, ...likely]) {
    const match = text.match(pattern), value = match && valueOf(match[1]);
    if (match && (clear.includes(pattern) || value >= 10)) { out.price = value; take(match); break; }
  }
  const day = text.match(/\b(?:(?:the )?day before yesterday|yesterday|last night|today|tonight|this (?:morning|afternoon|evening))\b(?!'s|\s+(?:caf[eé]|restaurant|bar|kitchen))/i);
  if (day) {
    if (/before/i.test(day[0])) out.day = -2;
    else if (/yesterday|last/i.test(day[0])) out.day = -1;
    take(day);
  }

  const rest = [];
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/)) {
    let left = sentence;
    if (!out.dish) {
      const verb = sentence.match(lead), body = sentence.slice(verb?.[0].length || 0).replace(article, '');
      const there = sentence.match(placeThenDish), here = body.match(dishThenPlace);
      let dish, place, used;
      if (there) [used, place, dish] = there;
      else if (here && !/\b(?:was|were|is|are|it|went)\b/i.test(here[1])) [used, dish, place] = here;
      else if (verb) [used, dish] = body.match(new RegExp('^(.+?)' + stop)) || [];
      dish = dish && tidy(dish.replace(article, ''));
      if (dish) {
        out.dish = capital(localDish(dish));
        if (place) out.place = tidy(place);
        left = (there ? sentence : body).slice(used.length);
      }
    }
    const only = !out.place && left.match(placeOnly);
    if (only) { out.place = tidy(only[1]); left = left.replace(only[0], ''); }
    left = tidy(left);
    if (left.toLowerCase().match(/[\p{L}\p{N}']+/gu)?.some((part) => !filler.has(part))) rest.push(capital(left) + (/[!?]$/.test(left) ? '' : '.'));
  }
  out.notes = rest.join(' ').replace(/\.$/, '') || heard;
  return out;
}
