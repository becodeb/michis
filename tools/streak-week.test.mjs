import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../public/js/storage.js';

const week = (streak, today) => { store.get().streak = { best: 0, ...streak }; return store.streakWeek(today).map((d) => (d.played ? 'x' : d.future ? '.' : '-') + (d.today ? '!' : '')).join(' '); };

test('the week strip goes from Monday to Sunday and marks the days of the streak that is alive', () => {
  // 2026-12-24 is a Thursday
  assert.equal(week({ cur: 6, last: '2026-12-23' }, '2026-12-24'), 'x x x -! . . .');
  assert.equal(week({ cur: 2, last: '2026-12-24' }, '2026-12-24'), '- - x x! . . .');
  assert.equal(week({ cur: 30, last: '2026-12-27' }, '2026-12-27'), 'x x x x x x x!');
  assert.equal(week({ cur: 9, last: '2026-12-20' }, '2026-12-21'), '-! . . . . . .');
});

test('a streak that was lost, or never started, marks nothing', () => {
  assert.equal(week({ cur: 5, last: '2026-12-22' }, '2026-12-24'), '- - - -! . . .');
  assert.equal(week({ cur: 0, last: null }, '2026-12-24'), '- - - -! . . .');
});
