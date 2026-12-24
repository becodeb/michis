import test from 'node:test';
import assert from 'node:assert/strict';
import { dials, inOrder, onlyCorners, strokes } from '../public/js/puzzles.js';
import { LOCK } from '../public/js/casa/room.js';
import { BUILDING, SECRETS, SPINES, doodleAt, windows } from '../public/js/casa/secrets.js';

test('an order with a note that comes twice', () => {
  const tune = inOrder([0, 2, 3, 5]);
  assert.deepEqual([0, 2, 3, 5].map((k) => tune(k).done), [false, false, false, true]);
  assert.deepEqual([0, 2, 0, 2, 3, 5].map((k) => tune(k).step), [1, 2, 1, 2, 3, 4]);
  assert.ok(![0, 1, 2, 3, 4, 5, 5, 3, 2, 0].some((k) => tune(k).done));
});

/** A hand that goes `passes` times over `width` px at `speed` px/s, a sample every 16 ms. */
const rub = (hand, passes, width, speed, t = 0) => {
  let n = 0;
  const step = (speed * 16) / 1000;
  for (let k = 0; k < passes; k++) for (let d = 0; d <= width; d += step) { t += 16; n = hand(k % 2 ? width - d : d, t); }
  return n;
};

test('a slow hand counts its passes; a quick, short or one-way one does not', () => {
  assert.equal(rub(strokes(), 6, 120, 200), 6);
  assert.equal(rub(strokes(), 6, 120, 350), 6);
  assert.equal(rub(strokes(), 12, 120, 1200), 0);
  assert.equal(rub(strokes(), 12, 30, 150), 0);
  assert.equal(rub(strokes(), 1, 400, 200), 1);
  assert.equal(strokes()(10, 0), 0);
});

test('a pause starts over', () => {
  const hand = strokes();
  assert.equal(rub(hand, 5, 120, 200), 5);
  assert.ok(rub(hand, 2, 120, 200, 60000) <= 2);
});

test('the four corners and nothing else', () => {
  for (const n of [5, 7, 10]) {
    const m = new Uint8Array(n * n);
    assert.equal(onlyCorners(n, m), false);
    for (const i of [0, n - 1, n * (n - 1)]) m[i] = 1;
    assert.equal(onlyCorners(n, m), false);
    m[n * n - 1] = 1;
    assert.equal(onlyCorners(n, m), true);
    for (const v of [2, 3]) { m[0] = v; assert.equal(onlyCorners(n, m), false); }
    m[0] = 1; m[1] = 1;
    assert.equal(onlyCorners(n, m), false);
  }
});

test('the building has one answer, and it is the same with or without the rule about touching', () => {
  const { n, reg, first } = BUILDING;
  assert.equal(reg.length, n * n);
  const rows = [0, 1, 2, 3];
  const all = rows.flatMap((a) => rows.flatMap((b) => rows.flatMap((c) => rows.map((d) => [a, b, c, d])))).filter((p) => new Set(p).size === n);
  const answers = all.filter((p) => new Set(p.map((c, r) => reg[r * n + c])).size === n).map((p) => p.map((c, r) => r * n + c));
  assert.deepEqual(answers, [[1, 7, 8, 14]]);
  assert.ok(answers[0].includes(first));
  assert.equal(windows(new Set(answers[0])).solved, true);
  assert.equal(windows(new Set([1, 7, 8])).solved, false);
  assert.deepEqual([...windows(new Set([7, 1, 3])).bad].sort(), [1, 3, 7]);
  // every colour is one piece
  for (const k of new Set(reg)) {
    const cells = reg.flatMap((v, i) => (v === k ? [i] : []));
    const seen = new Set([cells[0]]);
    for (const i of seen) for (const j of cells) if ((Math.abs(i - j) === n || (Math.abs(i - j) === 1 && ((i / n) | 0) === ((j / n) | 0)))) seen.add(j);
    assert.equal(seen.size, cells.length, `colour ${k}`);
  }
});

test('the drawings on the spines can be told apart in the frame, and only the ones that are there answer', () => {
  const all = Object.keys(SECRETS);
  for (const id of Object.values(SPINES)) {
    const [x, y] = SECRETS[id];
    assert.equal(doodleAt(all, x + 8, y + 8), id);
    assert.notEqual(doodleAt(all.filter((k) => k !== id), x + 8, y + 8), id);
  }
  assert.equal(doodleAt([], 40, 40), null);
});

test('the lock opens on its numbers only, goes round after 9 and stays open', () => {
  const turn = dials([4, 1, 2]);
  const by = (i, times) => { let r; for (let k = 0; k < times; k++) r = turn(i); return r; };
  assert.deepEqual(by(0, 4), { at: [4, 0, 0], open: false });
  assert.deepEqual(by(2, 1), { at: [4, 0, 1], open: false });
  assert.deepEqual(by(1, 10), { at: [4, 0, 1], open: false });
  assert.equal(by(1, 1).open, false);
  assert.deepEqual(by(2, 1), { at: [4, 1, 2], open: true });
  assert.deepEqual(turn(0), { at: [4, 1, 2], open: true });
});

test('the numbers of the cupboard are what the room draws: four books, a cushion with a paw, two curtains', () => {
  assert.deepEqual(LOCK, [['book', 4], ['cushion', 1], ['curtain', 2]]); // each one comes from the list the room is drawn with
});
