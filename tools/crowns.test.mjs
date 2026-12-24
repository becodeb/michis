import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasCrown, countCrowns, mergeSolve } from '../public/js/storage.js';

test('a crown takes no hints and no errors', () => {
  assert.equal(mergeSolve(null, 9000, 0, 0).crown, true);
  assert.equal(mergeSolve(null, 9000, 1, 0).crown, false);
  assert.equal(mergeSolve(null, 9000, 0, 1).crown, false);
  assert.deepEqual(mergeSolve(null, 9000, 2, 3), { ms: 9000, hints: 2, errors: 3, crown: false });
});

test('wins from before errors were counted keep the crown their sheet showed', () => {
  assert.equal(hasCrown({ ms: 1, hints: 0 }), true);
  assert.equal(hasCrown({ ms: 1, hints: 1 }), false);
  assert.equal(hasCrown({ ms: 1, hints: 0, errors: 2, crown: false }), false);
  assert.equal(hasCrown(null), false);
});

test('a replay can gain a crown and never loses it; the best time stays', () => {
  const messy = mergeSolve(null, 5000, 1, 2);
  assert.deepEqual(mergeSolve(messy, 8000, 0, 0), { ms: 5000, hints: 1, errors: 2, crown: true });
  const clean = mergeSolve(null, 8000, 0, 0);
  assert.deepEqual(mergeSolve(clean, 5000, 1, 4), { ms: 5000, hints: 1, errors: 4, crown: true });
  assert.equal(mergeSolve({ ms: 8000, hints: 0 }, 5000, 0, 3).crown, true);
});

test('the total adds levels and daily challenges', () => {
  assert.equal(countCrowns({ progress: { best: { 1: { ms: 1, hints: 0 }, 2: { ms: 1, hints: 0, errors: 1, crown: false }, 3: { ms: 1, hints: 0, errors: 0, crown: true } } }, daily: { '2026-12-01': { ms: 1, hints: 0 }, '2026-12-02': { ms: 1, hints: 3 } } }), 3);
});
