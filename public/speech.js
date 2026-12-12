const NUM = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const units = Object.keys(NUM).join('|') + '|hundred|thousand|and';
const amount = '(\\d[\\d,]*(?:\\.\\d+)?|(?:' + units + ')(?:[ -](?:' + units + '))*)';
const currency = '(?:rs\\.?|npr|nrs\\.?|rupees?|dollars?|bucks)\\b';
const patterns = [
  new RegExp('(?:\\b' + currency + '|[$₹€£])\\s*' + amount + '\\b', 'i'),
  new RegExp('\\b' + amount + '\\s*' + currency, 'i'),
  new RegExp('\\b(?:for|paid|cost|costs|spent|total)\\s+(?:about |around )?' + amount + '\\b', 'i'),
  new RegExp('(?:,|;)\\s*' + amount + '\\s*(?=[,;.!?]|$)', 'i'),
];
function valueOf(raw) {
  if (/^\d/.test(raw)) return +raw.replaceAll(',', '');
  let full = 0, chunk = 0;
  for (const word of raw.toLowerCase().split(/[ -]+/)) {
    if (word === 'hundred') chunk = (chunk || 1) * 100;
    else if (word === 'thousand') { full += (chunk || 1) * 1000; chunk = 0; }
    else chunk += NUM[word] || 0;
  }
  return full + chunk;
}
export function parseSpoken(raw) {
  let text = raw.replaceAll('’', "'").replace(/\s+/g, ' ').trim();
  const out = {};
  const rating = text.match(/\b([1-5]|one|two|three|four|five)\s*(?:stars?\b|(?:\/|out of)\s*(?:5|five)\b(?:\s*stars?)?)/i);
  if (rating) { out.rating = valueOf(rating[1]); text = text.replace(rating[0], ' '); }
  const againPhrase = /\b(?:(?:would not|wouldn't|won't|will not|never|not)\s+(?:(?:eat|order|go|come|visit|try|do|have|it|there|here)\s+)*again|(?:might|maybe)\s+(?:(?:eat|order|go|come|visit|try|do|have|it|there|here)\s+)*again|(?:would|will|definitely)\s+(?:(?:eat|order|go|come|visit|try|do|have|it|there|here)\s+)*again)\b/i;
  const again = text.match(againPhrase);
  if (again) {
    out.again = /^(?:might|maybe)/i.test(again[0]) ? 'maybe' : /\bnot\b|n't|never/i.test(again[0]) ? 'no' : 'yes';
    text = text.replace(again[0], ' ');
  }
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && /[^\W\d]/.test(match[1]) && /^and$/i.test(match[1])) continue;
    if (match) { out.price = valueOf(match[1]); text = text.replace(match[0], ' '); break; }
  }
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/)) {
    const line = sentence.replace(/^\W*(?:(?:i|we)\s+)?(?:just\s+)?(?:had|ate|ordered|got|tried|grabbed)\s+/i, '').replace(/^\W*(?:the|a|an|some)\s+/i, '');
    const pair = line.match(/^(.+?)\s+(?:at|from)\s+(.+?)(?=\s+(?:for|but|with|which|was|were|really)\b|[,;.!?]|\s*$)/i);
    if (!pair) continue;
    const dish = pair[1].replace(/[,;.]+$/, '').trim();
    out.dish = dish[0].toUpperCase() + dish.slice(1);
    out.place = pair[2].trim();
    break;
  }
  return out;
}
