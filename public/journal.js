export const TYPES = ['Dining out', 'Takeaway', 'Delivery'];
export const DEFAULT_DISHES = ['momo', 'chow mein', 'thukpa', 'chatamari', 'sekuwa', 'pizza', 'burger', 'biryani', 'noodle soup', 'rice and curry', 'fried chicken', 'sandwich', 'cake'];

export function dishLabels(text) {
  const unique = new Map();
  for (const item of text.split(/[,\n]+/)) {
    const name = item.trim().slice(0, 60);
    if (name && !unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  }
  return [...unique.values()].slice(0, 40);
}

export function validPin(value) {
  return Number.isFinite(value?.lat) && Number.isFinite(value?.lng) &&
    Math.abs(value.lat) <= 90 && Math.abs(value.lng) <= 180;
}

export function billTally(entries, me, partner) {
  let mine = 0, theirs = 0, excluded = 0, count = 0, uneven = 0;
  for (const entry of entries) {
    const cents = Math.round((entry.price || 0) * 100);
    if (!(cents > 0)) continue;
    if (entry.paidBy === me) mine += cents;
    else if (entry.paidBy === partner) theirs += cents;
    else { excluded++; continue; }
    count++;
    if (cents % 2) uneven += entry.paidBy === me ? 1 : -1;
  }
  // The payer absorbs a rounding cent on bills that cannot be split exactly in two.
  return { mine: mine / 100, theirs: theirs / 100, balance: (mine - theirs - uneven) / 200, excluded, count };
}

export function merge(a, b) {
  const [newer, older] = (b.updatedAt || 0) > (a.updatedAt || 0) ? [b, a] : [a, b];
  const ratings = new Map();
  for (const rating of [...(older.ratings || []), ...(newer.ratings || [])]) {
    const existing = ratings.get(rating.n);
    if (!existing || (rating.at || 0) >= (existing.at || 0)) ratings.set(rating.n, rating);
  }
  return { ...newer, ratings: [...ratings.values()] };
}
