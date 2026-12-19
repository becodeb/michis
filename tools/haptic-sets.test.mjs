import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HAPTIC_SETS, HAPTIC_DEFAULTS, UI_HAPTICS, HAPTIC_MAX_PULSE, HAPTIC_MAX_TOTAL, pulsesOf, totalOf } from '../public/js/haptic-sets.js';
import { hapticFor, WIN_HAPTIC } from '../public/js/streak.js';
import { CROSS_HAPTIC } from '../public/js/crosses.js';
import { CAT_SETS, DEFAULTS, chosen, setOf } from '../public/js/sound-sets.js';

test('three kinds with the expected number of sets, each well formed', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(HAPTIC_SETS).map(([k, v]) => [k, v.length])), { cross: 5, cat: 6, win: 4 });
  for (const list of Object.values(HAPTIC_SETS)) {
    assert.equal(new Set(list.map((s) => s.id)).size, list.length, 'unique ids');
    for (const s of list) {
      assert.match(s.id, /^[a-f]$/);
      assert.ok(s.name && s.note, s.id);
      assert.ok(Number.isInteger(s.pattern) || (Array.isArray(s.pattern) && s.pattern.length % 2 === 1 && s.pattern.every(Number.isInteger)), `${s.name}: a tap or [on, off, ..., on]`);
    }
  }
});

test('only taps: every pulse is at most 55 ms and a whole pattern at most 600 ms, also along the streak', () => {
  for (const list of Object.values(HAPTIC_SETS)) {
    for (const s of list) {
      assert.ok(pulsesOf(s.pattern).every((d) => d > 0 && d <= HAPTIC_MAX_PULSE), s.name);
      assert.ok(totalOf(s.pattern) <= HAPTIC_MAX_TOTAL, s.name);
    }
  }
  for (const s of HAPTIC_SETS.cat) {
    for (const p of [0, 0.2, 0.4, 0.6, 0.75, 0.9, 1]) {
      const v = hapticFor(p, s.pattern);
      assert.ok(pulsesOf(v).every((d) => d > 0 && d <= HAPTIC_MAX_PULSE), `${s.name} p=${p}: ${JSON.stringify(v)}`);
      assert.ok(totalOf(v) <= HAPTIC_MAX_TOTAL, `${s.name} p=${p}`);
    }
  }
});

test('the defaults are what the game vibrated before the choice existed', () => {
  assert.deepEqual(HAPTIC_DEFAULTS, { cross: 'c', cat: 'a', win: 'a' });
  assert.equal(HAPTIC_SETS.cross.find((s) => s.id === 'c').pattern, CROSS_HAPTIC);
  assert.deepEqual(HAPTIC_SETS.win.find((s) => s.id === 'a').pattern, WIN_HAPTIC);
  assert.deepEqual(HAPTIC_SETS.cat.find((s) => s.id === 'a').pattern, [28, 40, 34]);
  assert.deepEqual(hapticFor(0), [28, 40, 34]);
});

test('hapticFor: as is at the start, 5 ms firmer from p 0.4, one more knock from p 0.75', () => {
  assert.deepEqual(hapticFor(0, [28, 40, 34]), [28, 40, 34]);
  assert.deepEqual(hapticFor(0.39, [28, 40, 34]), [28, 40, 34]);
  assert.deepEqual(hapticFor(0.4, [28, 40, 34]), [33, 40, 39]);
  assert.deepEqual(hapticFor(0.74, [28, 40, 34]), [33, 40, 39]);
  assert.deepEqual(hapticFor(0.75, [28, 40, 34]), [33, 40, 39, 30, 39]);
  assert.deepEqual(hapticFor(1, [28, 40, 34]), [33, 40, 39, 30, 39]);
  assert.equal(hapticFor(0, 36), 36, 'a single tap stays a number at the start');
  assert.deepEqual(hapticFor(0.5, 36), [41]);
  assert.deepEqual(hapticFor(1, 36), [41, 30, 41]);
  assert.deepEqual(hapticFor(1, 45), [50, 30, 50]);
  assert.deepEqual(hapticFor(0.5, 52), [55], 'capped at 55');
  assert.deepEqual(hapticFor(1, [18, 26, 18, 26, 18]), [23, 26, 23, 26, 23, 30, 23]);
});

test('the taps that stand in for the other sounds are fixed and short', () => {
  assert.deepEqual(UI_HAPTICS, { button: 12, remove: [8, 20, 8], undo: 14, hint: [12, 40, 18], clear: [20, 40, 20, 40, 20], sheet: 16, toggle: 12 });
  for (const [k, v] of Object.entries(UI_HAPTICS)) {
    assert.ok(pulsesOf(v).every((d) => d > 0 && d <= HAPTIC_MAX_PULSE), k);
    assert.ok(totalOf(v) <= HAPTIC_MAX_TOTAL, k);
  }
});

test('hapticFor does not touch its input and the default base is the double knock', () => {
  const base = [16, 32, 40];
  hapticFor(1, base);
  assert.deepEqual(base, [16, 32, 40]);
  assert.deepEqual(hapticFor(1), hapticFor(1, [28, 40, 34]));
});

test('the vibration choice lives with the sound choices and falls back to the defaults', () => {
  assert.equal(DEFAULTS.hcross, 'c');
  assert.equal(DEFAULTS.hcat, 'a');
  assert.equal(DEFAULTS.hwin, 'a');
  assert.deepEqual(setOf('hcat', 'e').pattern, [18, 26, 18, 26, 18]);
  assert.equal(setOf('hcat', 'zzz').id, 'a');
  assert.ok(CAT_SETS.length > 0);
  // without a browser there is no localStorage: chosen() gives the defaults
  const c = chosen();
  assert.equal(c.hcross + c.hcat + c.hwin, 'caa');
});
