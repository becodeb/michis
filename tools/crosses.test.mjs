import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advance, freshState, PLAIN_JITTER, nextIndex, phraseSemis, PHRASE_MAX, runGain, nextRun, RESTART_MS, FAST_MS,
  isComplete, completedBy, allComplete, lineCells, releaseAllowed, releaseDyad,
} from '../public/js/crosses.js';

const run = (gaps, from = freshState()) => {
  let s = from; let t = 1000; const out = [];
  gaps.forEach((g, i) => { t += i === 0 ? 0 : g; const a = advance(s, t); s = a.state; out.push(a); });
  return out;
};

test('the phrase starts low, stays within +6 semitones, never rests on the tonic until restarted', () => {
  const steps = run(Array(40).fill(250));
  assert.equal(steps[0].semis, 0);
  for (const s of steps) assert.ok(s.semis >= 0 && s.semis <= 6 && s.semis <= PHRASE_MAX);
  assert.ok(steps.slice(1).every((s) => s.semis > 0), 'after the first note it never lands on the tonic again');
  assert.ok(steps.slice(0, 8).some((s) => s.semis === 5) && steps.slice(0, 8).some((s) => s.semis === 2));
  assert.ok(steps.slice(0, 8).some((s, i) => i && s.semis < steps[i - 1].semis), 'it comes back down: a wave, not a ladder');
});

test('a pause of 1.5 s restarts the phrase from the lowest note', () => {
  assert.equal(nextIndex(5, RESTART_MS - 1), 6);
  assert.equal(nextIndex(5, RESTART_MS), 0);
  assert.equal(nextIndex(null, 0), 0);
  const a = run([0, 250, 250, 250]);
  const after = advance(a.at(-1).state, 1000 + 750 + RESTART_MS);
  assert.equal(after.semis, phraseSemis(0));
});

test('fast runs get quieter, down to about -8 dB, and a pause brings the level back', () => {
  const drag = run(Array(12).fill(30));
  const g = drag.map((d) => d.gain);
  assert.equal(g[0], 1);
  assert.ok(g.every((v, i) => i === 0 || v <= g[i - 1]), 'only quieter while the run lasts');
  assert.ok(Math.abs(20 * Math.log10(g.at(-1)) + 8) < 0.01, 'floor at -8 dB');
  assert.ok(g.every((v) => v >= 10 ** (-8 / 20) - 1e-9));
  const back = advance(drag.at(-1).state, 1000 + 11 * 30 + 500);
  assert.equal(back.gain, 1);
  // calm crosses (250 ms apart) are not a run
  assert.ok(run(Array(10).fill(250)).every((d) => d.gain === 1));
  assert.equal(nextRun(5, FAST_MS), 2);
  assert.equal(runGain(0), 1);
});

test('without the melody every cross is the same note with a tiny variation, and runs still get quieter', () => {
  let s = freshState(); let t = 1000; const out = [];
  for (let i = 0; i < 12; i++) { t += i ? 30 : 0; const a = advance(s, t, false); s = a.state; out.push(a); }
  assert.ok(out.every((a) => Math.abs(a.semis) <= PLAIN_JITTER), 'within +/-0.25 semitone');
  assert.ok(new Set(out.map((a) => a.semis)).size > 6, 'but not identical');
  assert.ok(out.every((a, i) => i === 0 || a.gain <= out[i - 1].gain) && out.at(-1).gain < 0.5, 'quieter in a fast run');
  assert.equal(advance(freshState(), 0, false, () => 0.5).semis, 0, 'a middle draw is exactly the note');
  assert.equal(advance(freshState(), 0, true).semis, 0, 'with the melody the first cross is still the lowest note');
});

// a 4x4 board: regions a (top-left 2x2), b (top-right 2x2), c (bottom-left 2x2), d (bottom-right 2x2)
const n = 4;
const reg = Uint8Array.from('aabbaabbccddccdd', (ch) => ch.charCodeAt(0) - 97);
const M = (s) => Uint8Array.from(s, Number);

test('lines: a row, column or region is complete with every cell but one crossed', () => {
  assert.deepEqual(lineCells(n, reg, 'g0'), [0, 1, 4, 5]);
  const marks = M('1110' + '0000' + '0000' + '0000');
  assert.ok(isComplete(n, reg, marks, 'r0'));
  assert.deepEqual(completedBy(n, reg, marks, 2), ['r0']);
  assert.deepEqual(completedBy(n, reg, marks, 0), ['r0'], 'any cross of the line reports it');
  assert.ok(!isComplete(n, reg, M('1100' + '0'.repeat(12)), 'r0'));
  assert.ok(!isComplete(n, reg, M('1111' + '0'.repeat(12)), 'r0'), 'all crossed is not "one left"');
});

test('a line with its cat and everything else crossed is complete; a second cat or an open cell is not', () => {
  assert.ok(isComplete(n, reg, M('1210' + '0'.repeat(12)), 'r0') === false, 'cat + one cross + one open: not yet');
  assert.ok(isComplete(n, reg, M('1213' + '0'.repeat(12)), 'r0'), 'cat and the rest crossed (automatic crosses count)');
  assert.deepEqual(completedBy(n, reg, M('1213' + '0'.repeat(12)), 1), [], 'a cat itself completes nothing');
  assert.ok(!isComplete(n, reg, M('2213' + '0'.repeat(12)), 'r0'));
});

test('a cross can complete a row, a column and a region at once', () => {
  // cell 5 (row 1, col 1, region a): row 1 = x . x x? build: row1 crossed at 4,6 leaves 5 open; col 1 crossed at 1,9 ; region a crossed at 0,1,4 -> add 5? use marks around 5 crossed
  const marks = M('1100' + '1100' + '0000' + '0000'); // region a fully crossed (0,1,4,5): 4 crossed of 4
  assert.deepEqual(completedBy(n, reg, marks, 5), [], 'a full region is not "one left"');
  const m2 = M('1100' + '1000' + '0100' + '0000'); // region a: 0,1,4 crossed -> complete; col 1: 1,9 crossed (2 of 4) no
  assert.deepEqual(completedBy(n, reg, m2, 4), ['g0']);
  assert.deepEqual(allComplete(n, reg, m2), ['g0']);
  const m3 = M('0111' + '0100' + '0100' + '0000'); // row 0: 1,2,3 crossed -> r0; col 1: 1,5,9 crossed -> c1
  assert.deepEqual(completedBy(n, reg, m3, 1).sort(), ['c1', 'r0']);
});

test('releases are rate limited to one every 400 ms and use a dyad on the tonic', () => {
  assert.ok(releaseAllowed(null, 0));
  assert.ok(!releaseAllowed(1000, 1399));
  assert.ok(releaseAllowed(1000, 1400));
  for (const k of ['r0', 'c2', 'g1']) {
    const [a, b] = releaseDyad(k);
    assert.equal(a, -12);
    assert.ok(b === -8 || b === -5, 'third or fifth');
  }
});
