// The rules of the cat house that can be told without a browser: the hour, the dates, the order of the books, who is home, the frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { skyAt, isSmallHours, seasonOf, moment } from '../public/js/casa/when.js';
import { SECRETS, frameDoc, inOrder, insist } from '../public/js/casa/secrets.js';
import { guests } from '../public/js/casa/guests.js';

test('the window follows the hour', () => {
  assert.deepEqual([0, 5, 6, 7, 8, 17, 18, 20, 21, 23].map(skyAt), ['night', 'night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night', 'night']);
  assert.deepEqual([0, 5, 6, 23].map(isSmallHours), [true, true, false, false]);
});

test('three dates of the year are special, and Christmas crosses the new year', () => {
  const on = (m, d) => seasonOf(`2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  assert.deepEqual([on(12, 7), on(12, 8), on(12, 31), on(1, 1), on(1, 6), on(1, 7)], [null, 'navidad', 'navidad', 'navidad', 'navidad', null]);
  assert.deepEqual([on(10, 30), on(10, 31), on(11, 1)], [null, 'brujas', null]);
  assert.deepEqual([on(8, 7), on(8, 8), on(8, 9)], [null, 'gato', null]);
});

test('the address can preview another moment, and nonsense in it is ignored', () => {
  const now = new Date(2026, 4, 3, 15, 20);
  assert.equal(moment(now, '').hour, 15);
  assert.equal(moment(now, '').season, null);
  const eve = moment(now, '?hoy=2026-10-31&hora=2');
  assert.deepEqual([eve.season, eve.hour, eve.sky, eve.smallHours], ['brujas', 2, 'night', true]);
  for (const bad of ['?hoy=mañana&hora=99', '?hoy=&hora=', '?hora=-3']) {
    const m = moment(now, bad);
    assert.deepEqual([m.hour, m.season, m.sky], [15, null, 'day'], bad);
  }
});

test('the books only answer to their order, and a wrong one can be the start of the next try', () => {
  const read = inOrder(['a', 'b', 'c']);
  assert.equal(read('a').step, 1);
  assert.equal(read('c').step, 0);
  assert.equal(read('a').step, 1);
  assert.equal(read('a').step, 1);
  assert.equal(read('b').step, 2);
  assert.deepEqual(read('c'), { step: 3, done: true });
  assert.equal(read('a').step, 1); // and it can be done again
});

test('insisting counts only without long pauses', () => {
  const ask = insist(3, 1000);
  assert.deepEqual([ask(0), ask(500), ask(1800), ask(2000), ask(2200), ask(2400)], [1, 2, 1, 2, 3, 1]);
});

test('at most seven cats are home, the chosen one always, and nobody twice', () => {
  const all = Array.from({ length: 14 }, (_, i) => `c${i}`);
  for (let k = 0; k < 50; k++) {
    const g = guests(all, 'c9');
    assert.equal(g[0], 'c9');
    assert.equal(g.length, 7);
    assert.equal(new Set(g).size, 7);
  }
  assert.deepEqual(guests(['c1'], 'c1'), ['c1']);
});

test('the frame shows one drawing for each secret found and says nothing about the others', () => {
  const ids = Object.keys(SECRETS);
  assert.ok(ids.length >= 8);
  assert.ok(!/<text/.test(frameDoc(ids)));
  assert.ok(frameDoc(ids).length > frameDoc(ids.slice(0, 3)).length);
  assert.equal(frameDoc(['nope']), frameDoc([])); // an id of another version draws nothing
  assert.ok(!/undefined|NaN/.test(frameDoc(ids)));
});
