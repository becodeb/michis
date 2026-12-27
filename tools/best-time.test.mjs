import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestTimeNote, validTry } from '../public/js/best-time.js';

const ans = (others, best) => ({ others, best });
const my = (over) => ({ ms: 50000, hints: 0, first: true, cleared: false, mine: null, ...over });

test('nobody else has finished the board: the first, on my first win only, hints or not', () => {
  assert.deepEqual(bestTimeNote(my({ answer: ans(0, null) })), { kind: 'first' });
  assert.deepEqual(bestTimeNote(my({ answer: ans(0, null), hints: 3, cleared: true })), { kind: 'first' });
  assert.equal(bestTimeNote(my({ answer: ans(0, null), first: false, mine: 40000 })), null, 'a replay is nothing to tell');
});

test('the fastest: a valid try that beats the best of the others', () => {
  assert.deepEqual(bestTimeNote(my({ answer: ans(4, 83000) })), { kind: 'fastest' });
  assert.deepEqual(bestTimeNote(my({ answer: ans(1, 50001) })), { kind: 'fastest' });
  for (const over of [{ hints: 1 }, { first: false, mine: 90000 }, { cleared: true }]) {
    assert.deepEqual(bestTimeNote(my({ answer: ans(4, 83000), ...over })), { kind: 'best', best: 83000 }, JSON.stringify(over));
  }
  assert.equal(validTry({ first: true, hints: 0, cleared: false }), true);
  assert.equal(validTry({ first: true, hints: 0, cleared: true }), false);
});

test('otherwise the best of the others as a line; nothing wrong when I was already faster than everybody', () => {
  assert.deepEqual(bestTimeNote(my({ answer: ans(2, 30000) })), { kind: 'best', best: 30000 });
  assert.deepEqual(bestTimeNote(my({ answer: ans(2, 50000) })), { kind: 'best', best: 50000 }, 'a tie is not faster');
  assert.equal(bestTimeNote(my({ answer: ans(2, 83000), first: false, hints: 2, mine: 40000 })), null);
  assert.deepEqual(bestTimeNote(my({ answer: ans(2, 83000), first: false, mine: 90000 })), { kind: 'best', best: 83000 });
});

test('no answer, a broken one, or only hinted times: nothing', () => {
  for (const answer of [undefined, null, {}, { others: 'x', best: 1 }, { others: -1, best: 1 }, ans(3, null), ans(3, 0), ans(3, NaN)]) assert.equal(bestTimeNote(my({ answer })), null, JSON.stringify(answer));
});
