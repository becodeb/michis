import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashOf, pixelSize, contentKey, evictChoice, waitOf, KEEP, RECENT_MS, QUIET_MS } from '../public/js/bitmaps.js';
import { pruneChoice, staleUse, MAX_RECORDS } from '../public/js/pic-store.js';
import { rmsOf, RMS_STRIDE } from '../public/js/sound-sets.js';

test('content key: the same svg and size is the same picture, a changed svg or size is another one', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
  const p = pixelSize(40, 40, 3);
  assert.deepEqual(p, { w: 150, h: 150 }, '40 css px x dpr 3 x 1.25');
  const key = contentKey(hashOf(svg), p.w, p.h);
  assert.equal(key, contentKey(hashOf(svg), p.w, p.h));
  assert.notEqual(key, contentKey(hashOf(svg.replace('L10 10', 'L10 9')), p.w, p.h), 'the same size with another svg is redrawn');
  assert.notEqual(key, contentKey(hashOf(svg), 149, 150));
  assert.equal(pixelSize(0.4, 0.4, 1).w, 2, 'never under 2 px');
  assert.match(hashOf(svg), /^[0-9a-z]+$/);
  assert.equal(new Set(Array.from({ length: 5000 }, (_, i) => hashOf(`<svg>${i}</svg>`))).size, 5000, 'no collision in a few thousand');
});

test('memory bound: the least recently used go, never one a rule uses or one used a moment ago', () => {
  const now = 100000;
  const entries = Array.from({ length: KEEP + 5 }, (_, i) => [`k${String(i).padStart(3, '0')}`, { at: i }]); // k000 is the oldest
  assert.deepEqual(evictChoice(entries.slice(0, KEEP), now, new Set()), [], 'under the bound nothing goes');
  assert.deepEqual(evictChoice(entries, now, new Set()), ['k000', 'k001', 'k002', 'k003', 'k004']);
  assert.deepEqual(evictChoice(entries, now, new Set(['k000', 'k002'])), ['k001', 'k003', 'k004', 'k005', 'k006'], 'the ones in use stay');
  const fresh = entries.map(([k, m], i) => [k, i < 3 ? { at: now - RECENT_MS + 1 } : m]);
  assert.deepEqual(evictChoice(fresh, now, new Set()), ['k003', 'k004', 'k005', 'k006', 'k007'], 'and so do the ones used within the last seconds');
  const allBusy = entries.map(([k]) => [k, { at: now }]);
  assert.deepEqual(evictChoice(allBusy, now, new Set()), [], 'a bound that cannot be kept gives way: nothing in use is ever dropped');
});

test('store pruning: the least recently used records beyond the bound, with a fixed order for ties', () => {
  const records = Array.from({ length: MAX_RECORDS + 3 }, (_, i) => ({ key: `p${i}`, used: 1000 + i }));
  assert.deepEqual(pruneChoice(records), ['p0', 'p1', 'p2']);
  assert.deepEqual(pruneChoice(records.slice(0, MAX_RECORDS)), []);
  assert.deepEqual(pruneChoice([{ key: 'b', used: 5 }, { key: 'a', used: 5 }, { key: 'c', used: 1 }], 1), ['c', 'a']);
  assert.deepEqual(pruneChoice(records, 5).length, records.length - 5);
  assert.equal(staleUse(Date.now()), false, 'used today: no write');
  assert.equal(staleUse(Date.now() - 25 * 3600 * 1000), true);
  assert.equal(staleUse(undefined), true, 'a record with no date is refreshed');
});

test('quiet: nothing is drawn while touching, for 700 ms after, in a hold, or while the page is hidden', () => {
  const t = 10000;
  assert.equal(waitOf(t), 0);
  assert.equal(waitOf(t, { lastTouch: t - 100 }), QUIET_MS - 100);
  assert.equal(waitOf(t, { lastTouch: t - QUIET_MS }), 0);
  assert.equal(waitOf(t, { lastTouch: t - 2000, touching: 1 }), 100, 'a finger still down: look again soon');
  assert.equal(waitOf(t, { lastTouch: t - 6000, touching: 1 }), 0, 'a pointerup that never came is not a finger');
  assert.equal(waitOf(t, { holdUntil: t + 2300 }), 2300);
  assert.equal(waitOf(t, { hidden: true }), Infinity);
  // taps closer than 700 ms never let it through: every look finds the last one still too recent
  let tap = t;
  for (let k = 0; k < 6; k++) { tap += 400; assert.ok(waitOf(tap + 300, { lastTouch: tap }) > 0); }
});

test('loudness from one sample out of every few is close to the full one', () => {
  assert.equal(RMS_STRIDE, 8);
  // a decaying noise like the sounds of the game (0.5 s at 44.1 kHz), and a few with other envelopes
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  const takes = [0, 1, 2, 3].map((k) => Float32Array.from({ length: 22050 }, (_, i) => rnd() * Math.exp(-i / (2000 + k * 2500))));
  const full = (d) => rmsOf(d, 1);
  for (const d of takes) assert.ok(Math.abs(rmsOf(d) / full(d) - 1) < 0.05, `${rmsOf(d)} vs ${full(d)}`);
  const ratio = (f) => f(takes[3]) / f(takes[0]);
  assert.ok(Math.abs(ratio(rmsOf) / ratio(full) - 1) < 0.05, 'the ratio between takes is what is used');
  assert.equal(rmsOf(new Float32Array(0)), 0);
});
