const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function start(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

// Black cloth with zigzag stitching. Each loudness reading (0 to 1) adds one column on the right.
export function stitch(canvas, levels) {
  const { g, w, h } = start(canvas), size = 6, columns = Math.ceil(w / size), half = Math.floor(h / size / 2) - 1;
  const red = color('--red'), cloth = color('--cloth'), threads = { 0: color('--thread'), 4: red, 5: red, 9: color('--gold') };
  for (let i = 0; i < columns; i++) {
    const x = levels.length - columns + i;
    const loud = ((levels[x - 1] || 0) + (levels[x] || 0) + (levels[x + 1] || 0)) / 3; // Softens single spikes.
    const tall = Math.round(Math.max(0.04, Math.min(1, loud / 0.2) ** 0.6) * half);
    const zig = Math.abs(((x % 8) + 8) % 8 - 4);
    for (let y = -tall; y <= tall; y++) {
      g.fillStyle = threads[(((y + zig) % 13) + 13) % 13] || cloth;
      g.fillRect(i * size, h / 2 + y * size - size / 2, size - 0.7, size - 0.7);
    }
  }
}

// Poured from a height, from a long brass spout into a small clay cup.
export function pour(canvas, ms) {
  const { g, w, h } = start(canvas), x = w / 2, cup = h - 46, top = h * 0.1, tip = x - 3, low = h * 0.62, liquid = color('--gold');
  const fall = Math.min(1, ms / 260), level = Math.max(0, Math.min(1, (ms - 260) / 1100));
  // The spout is thick where it leaves the jug, off screen, and thin at the tip.
  g.fillStyle = color('--brass');
  g.beginPath(); g.moveTo(-10, low); g.bezierCurveTo(x * 0.62, low, x * 0.5, top + 4, tip, top - 5);
  g.quadraticCurveTo(tip + 5, top - 1, tip, top + 4); g.bezierCurveTo(x * 0.66, top + 14, x * 0.78, low + 42, -10, low + 46); g.fill();
  g.fillStyle = color('--clay');
  g.beginPath(); g.moveTo(x - 38, cup); g.bezierCurveTo(x - 34, cup + 24, x - 18, cup + 30, x, cup + 30); g.bezierCurveTo(x + 18, cup + 30, x + 34, cup + 24, x + 38, cup); g.fill();
  const oval = (wide, high, y = cup) => { g.beginPath(); g.ellipse(x, y, wide, high, 0, 0, 7); g.fill(); };
  oval(38, 8);
  g.fillStyle = 'rgba(0,0,0,.35)'; oval(33, 5.5);
  g.fillStyle = liquid; oval(32 * level, 5 * level, cup + 2 - 2 * level);
  g.strokeStyle = liquid; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(tip, top); g.quadraticCurveTo(x + 1, top + 2, x + 1, top + (cup - top) * fall); g.stroke();
}
