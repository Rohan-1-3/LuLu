// Turns raw OCR text into { place, total, date }. Everything is a best guess: the form always lets you fix it.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100) ? y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : null;
const nums = (line) => [...line.matchAll(/\d[\d,]*\.\d{1,2}|\d[\d,]*/g)].map((m) => parseFloat(m[0].replace(/,/g, ''))).filter(isFinite);

export function findDate(text) {
  let m = text.match(/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = text.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})\b/);
  if (m) { let d = +m[1], mo = +m[2], y = +m[3]; if (y < 100) y += 2000; if (mo > 12 && d <= 12) [d, mo] = [mo, d]; return iso(y, mo, d); } // day first unless the numbers force month first
  m = text.match(/\b(\d{1,2})[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,.-]+(\d{4})\b/i);
  if (m) return iso(+m[3], MON[m[2].toLowerCase()], +m[1]);
  return null;
}
export function findTotal(lines) {
  const body = lines.filter((l) => !/sub\s*-?\s*total/i.test(l));
  for (const re of [/grand\s*total/i, /(net|amount)\s*(payable|due)/i, /\btotal\b/i, /\bamount\b/i]) {
    const hits = body.filter((l) => re.test(l));
    for (let i = hits.length - 1; i >= 0; i--) { const n = nums(hits[i]); if (n.length) return n[n.length - 1]; }
  }
  const all = lines.filter((l) => !findDate(l)).flatMap((l) => [...l.matchAll(/\d[\d,]*\.\d{2}\b/g)].map((m) => parseFloat(m[0].replace(/,/g, ''))));
  return all.length ? Math.max(...all) : null;
}
export function findPlace(lines) {
  for (const l of lines.slice(0, 6)) {
    const letters = (l.match(/[A-Za-z]/g) || []).length;
    if (letters < 3 || letters / l.length < 0.6 || /invoice|receipt|bill|tax|vat|pan\b|tel|phone|www|http|date|cashier|table|order/i.test(l)) continue;
    const t = l.replace(/[^A-Za-z0-9&'’ .-]/g, '').trim();
    return t === t.toUpperCase() ? t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : t;
  }
  return null;
}
export function parseReceipt(text) {
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return { place: findPlace(lines), total: findTotal(lines), date: findDate(text) };
}
