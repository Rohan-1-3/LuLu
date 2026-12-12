const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function iso(year, month, day) {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 ? d.toISOString().slice(0, 10) : null;
}
const normalizeDigits = (s) => s.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966));
const numbers = (line) => [...line.matchAll(/\d[\d,]*(?:\.\d{1,2})?/g)]
  .map(([value]) => +value.replaceAll(',', '')).filter(Number.isFinite);
const excluded = /sub\s*-?\s*total|\b(?:cash|change|tender(?:ed)?|vat|tax|discount|tip|balance)\b/i;

export function findDate(text) {
  const formats = [
    [/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/g, ([, y, m, d]) => iso(+y, +m, +d)],
    [/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})\b/g, ([, day, month, year]) => {
      const d = +day, m = +month, y = +year < 100 ? +year + 2000 : +year;
      return m > 12 && d <= 12 ? iso(y, d, m) : iso(y, m, d);
    }],
    [/\b(\d{1,2})[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.-]+(\d{4})\b/gi,
      ([, d, m, y]) => iso(+y, MONTHS.indexOf(m.toLowerCase()) + 1, +d)],
  ];
  for (const [pattern, parse] of formats) {
    for (const match of normalizeDigits(text).matchAll(pattern)) {
      const date = parse(match);
      if (date) return date;
    }
  }
  return null;
}

export function findTotal(lines) {
  const priorities = [/\bgrand\s*total\b/i, /\b(?:net(?:\s+(?:payable|amount))?|amount\s+(?:payable|due)|total\s+due|balance\s+due)\b/i, /\btotal\b/i];
  for (const pattern of priorities) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const match = pattern.exec(lines[i]);
      if (!match || (/sub\s*-?\s*total/i.test(lines[i])) || (pattern === priorities[2] && excluded.test(lines[i]))) continue;
      const rest = lines[i].slice(match.index + match[0].length);
      const amount = numbers(rest.split(/\b(?:cash|change|tender(?:ed)?)\b/i)[0]).at(-1);
      if (amount != null) return amount;
      const next = lines[i + 1] || '';
      if (/^(?:(?:npr|nrs\.?|rs\.?)\s*)?\d[\d,]*(?:\.\d{1,2})?$/i.test(next)) return numbers(next)[0];
    }
  }
  const candidates = lines.filter((line) => !excluded.test(line) && !findDate(line) && !/\b(?:invoice|receipt|tel|phone|pan|date|time|table|order)\b/i.test(line))
    .flatMap((line) => [...line.matchAll(/\d[\d,]*\.\d{2}\b/g)].map(([amount]) => +amount.replaceAll(',', '')));
  return candidates.length ? Math.max(...candidates) : null;
}

export function findPlace(lines) {
  for (const line of lines.slice(0, 6)) {
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (letters < 3 || letters / line.length < 0.5 || /\b(?:invoice|receipt|bill|tax|vat|pan|tel|phone|www|http|date|cashier|table|order|welcome)\b/i.test(line)) continue;
    const name = line.replace(/[^\p{L}\p{M}\p{N}&'’ .-]/gu, '').trim();
    return name === name.toUpperCase() ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : name;
  }
  return null;
}
export function parseReceipt(text) {
  const lines = normalizeDigits(text).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return { place: findPlace(lines), total: findTotal(lines), date: findDate(text) };
}
