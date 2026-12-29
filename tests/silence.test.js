import test from 'node:test';
import assert from 'node:assert/strict';
import { silenceWatcher } from '../public/silence.js';

// Plays [level, milliseconds] parts at 20 readings a second. Returns when it stopped, or null.
function play(parts, watcher = silenceWatcher()) {
  let now = 0;
  for (const [level, length] of parts) for (const end = now + length; now < end; now += 50) {
    const wobble = 0.8 + 0.4 * Math.abs(Math.sin(now));
    const dip = level > 0.08 && now % 700 < 100 ? 0.15 : 1; // Speech has short gaps between words.
    if (watcher.hear(level * wobble * dip, now)) return now;
  }
  return null;
}

test('quiet alone never stops the recording', () => {
  const watcher = silenceWatcher();
  assert.equal(play([[0.003, 20000]], watcher), null);
  assert.equal(watcher.heard, false);
});

test('stops 2.5 seconds after speech ends', () => {
  const at = play([[0.003, 1000], [0.2, 6000], [0.003, 6000]]);
  assert.ok(at >= 9400 && at <= 9700, String(at));
});

test('speaking straight away works too', () => {
  const at = play([[0.2, 8000], [0.003, 6000]]);
  assert.ok(at >= 10400 && at <= 10700, String(at));
});

test('a one second pause to think does not stop it', () => {
  assert.equal(play([[0.003, 500], [0.2, 3000], [0.003, 1000], [0.2, 3000]]), null);
});

test('a noisy room still stops once the speaker does', () => {
  const at = play([[0.04, 1000], [0.3, 6000], [0.04, 8000]]);
  assert.ok(at >= 9400 && at <= 10500, String(at));
});

test('a long story is not cut off', () => {
  assert.equal(play([[0.003, 500], [0.15, 40000]]), null);
});

test('one clink of a glass is not speech', () => {
  const watcher = silenceWatcher();
  assert.equal(play([[0.003, 2000], [0.5, 50], [0.003, 8000]], watcher), null);
  assert.equal(watcher.heard, false);
});
