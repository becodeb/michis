import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { countSolutions } from './solver.mjs';
import { CALM_TIPS, tipFor, freedBy, isStuck, LIVES, livesLeft, livesLabel, validMissed, withoutWrongCats } from '../public/js/calm.js';
import { locateCalm, lapLevel } from '../public/js/sequence.js';
import { parseLevel, relatedCells, isSolved } from '../public/js/rules.js';
import * as store from '../public/js/storage.js';
import { SKINS } from '../public/js/art.js';
import { SKIN_AT, bestDone, nextTarget, recordSolve, skinUnlocked, solvedCount } from '../public/js/progress.js';

const pack = JSON.parse(readFileSync(new URL('../public/levels/calm.json', import.meta.url), 'utf8')).levels;

test('tips: the first levels each teach one rule, the rest say nothing', () => {
  assert.deepEqual(Object.keys(CALM_TIPS).map(Number), [1, 2, 3, 4, 5, 6, 7, 16, 20, 44, 45, 46, 47, 126, 127]);
  assert.equal(tipFor(1), 'Tocá una casilla para poner un michi. Va uno en cada color.');
  assert.equal(tipFor(7), '¿No sabés cómo seguir? Tocá Pista las veces que quieras.');
  assert.equal(tipFor(6), 'Si un michi no va ahí, se va solo y perdés una vida.');
  assert.equal(tipFor(8), null);
  assert.equal(tipFor(301), null);
  for (const t of Object.values(CALM_TIPS)) assert.ok(t.length > 20 && t.length < 90);
});

const board = () => { const lv = parseLevel(pack[7]); return { n: lv.n, reg: lv.reg, marks: new Uint8Array(lv.n * lv.n) }; };
/** Puts a cat on `i` the way calm mode does: the cat and a cross on every open cell it rules out. */
const cat = ({ n, reg, marks }, i) => { marks[i] = 2; for (const k of relatedCells(n, reg, i)) if (marks[k] === 0) marks[k] = 3; };

test('freedBy: what only the leaving cat explained, and nothing a cat that stays still explains', () => {
  const b = board();
  const { n, reg, marks } = b;
  cat(b, 0);
  assert.deepEqual(freedBy(n, reg, marks, 0).sort((x, y) => x - y), relatedCells(n, reg, 0).sort((x, y) => x - y));
  // a second cat far enough: the cells both rule out stay
  const far = marks.findIndex((v, k) => v === 0 && !relatedCells(n, reg, 0).includes(k));
  cat(b, far);
  const both = relatedCells(n, reg, 0).filter((k) => relatedCells(n, reg, far).includes(k) && k !== far);
  const freed = freedBy(n, reg, marks, 0);
  assert.ok(freed.length > 0);
  for (const k of both) assert.ok(!freed.includes(k), `cell ${k} is still crossed out by the other cat`);
  for (const k of freed) { assert.equal(marks[k], 3); assert.ok(!relatedCells(n, reg, far).includes(k)); }
  assert.ok(!freed.includes(0) && !freed.includes(far));
});

test('freedBy never touches a cross drawn by hand', () => {
  const b = board();
  cat(b, 0);
  const hand = relatedCells(b.n, b.reg, 0)[0];
  b.marks[hand] = 1;
  assert.ok(!freedBy(b.n, b.reg, b.marks, 0).includes(hand));
});

test('isStuck: a colour, a row or a column with no cat and no open cell', () => {
  const { n, reg, marks } = board();
  assert.equal(isStuck(n, reg, marks), false);
  // cross out the whole first row by hand: nothing can go there any more
  for (let c = 0; c < n; c++) marks[c] = 1;
  assert.equal(isStuck(n, reg, marks), true);
  marks[0] = 2; // a cat in it: the row is taken, not stuck (the other lines still have room)
  assert.equal(isStuck(n, reg, marks), false);
  // one colour with every cell crossed
  const b = board();
  b.reg.forEach((g, i) => { if (g === 1) b.marks[i] = 3; });
  assert.equal(isStuck(b.n, b.reg, b.marks), true);
});

test('locateCalm: the pack, then the last 130 levels again forever', () => {
  assert.deepEqual(locateCalm(1, 300), { index: 0, lap: 0 });
  assert.deepEqual(locateCalm(300, 300), { index: 299, lap: 0 });
  assert.deepEqual(locateCalm(301, 300), { index: 170, lap: 1 });
  assert.deepEqual(locateCalm(430, 300), { index: 299, lap: 1 });
  assert.deepEqual(locateCalm(431, 300), { index: 170, lap: 2 });
  assert.deepEqual(locateCalm(431 + 130 * 7, 300), { index: 170, lap: 9 });
});

test('a lapped calm board is still solved by its stored solution, and only by it', () => {
  for (const num of [301, 302, 430, 431, 560, 1000]) {
    const { index, lap } = locateCalm(num, pack.length);
    const lv = lapLevel(pack[index], lap);
    assert.equal(countSolutions(lv.n, lv.regions, 2), 1, `level ${num}`);
    const { n, reg, solution } = parseLevel(lv);
    const marks = new Uint8Array(n * n);
    solution.forEach((c, r) => { marks[r * n + c] = 2; });
    assert.ok(isSolved(n, reg, marks), `level ${num}: the stored solution solves the turned board`);
    assert.notEqual(lv.id, pack[index].id);
  }
});

// ---- storage and progress: two cursors, one set of cats and medals ----
const at = (normal, calm, on = false) => {
  const d = store.get();
  d.progress.next = normal + 1; d.progress.best = {}; d.calm.next = calm + 1;
  d.unlocked = []; d.medals = []; d.settings.calm = on;
};
beforeEach(() => { store.get().seen = ['naranja']; at(0, 0); });

test('storage: calm is off by default and has its own cursor', () => {
  assert.equal(store.calmOn(), false);
  assert.equal(store.calmNext(), 1);
  assert.equal(store.calmDone(), 0);
  assert.deepEqual(store.recordCalm(2), { prev: null, advanced: false }); // not the current level
  assert.equal(store.calmNext(), 1);
  assert.deepEqual(store.recordCalm(1), { prev: null, advanced: true });
  assert.equal(store.calmNext(), 2);
  assert.equal(store.nextLevel(), 1);
  assert.equal(store.levelsDone(), 0);
});

test('progress: the bars count the mode in use, the cats count the better of the two', () => {
  at(30, 5);
  assert.equal(solvedCount(), 30);
  store.get().settings.calm = true;
  assert.equal(solvedCount(), 5);
  assert.equal(bestDone(), 30);
  assert.equal(skinUnlocked(SKIN_AT.indexOf(20)), true); // earned in normal mode, awake in calm mode too
  assert.equal(skinUnlocked(SKIN_AT.indexOf(35)), false);
});

test('progress: the next target is never behind or over what the other mode already woke', () => {
  at(50, 5, true);
  const t = nextTarget();
  assert.equal(t.skin.id, SKINS[SKIN_AT.indexOf(60)].id);
  assert.equal(t.remaining, 55);
  assert.ok(t.ratio >= 0 && t.ratio <= 1);
  at(500, 5, true);
  const m = nextTarget();
  assert.equal(m.kind, 'medal');
  assert.ok(m.remaining >= 1 && m.ratio >= 0 && m.ratio <= 1);
});

test('solving in calm mode moves only the calm cursor and wakes a cat once', () => {
  at(0, 3, true);
  const r = recordSolve(4, 5000, 0, 0, true);
  assert.equal(r.advanced, true);
  assert.equal(r.newSkin.id, SKINS[1].id); // the cat of level 4
  assert.equal(store.calmNext(), 5);
  assert.equal(store.nextLevel(), 1);
  assert.deepEqual(store.get().progress.best, {});
  // the same cat, already awake in normal mode: not news
  at(10, 3, true);
  assert.equal(recordSolve(4, 5000, 0, 0, true).newSkin, null);
  // and the other way round
  at(0, 10);
  assert.equal(recordSolve(1, 5000, 0, 0).newSkin, null);
  at(3, 0);
  assert.equal(recordSolve(4, 5000, 0, 0).newSkin.id, SKINS[1].id);
});

test('a medal won in one mode is not announced again in the other', () => {
  at(0, 49, true);
  assert.equal(recordSolve(50, 5000, 0, 0, true).milestone, 'medal');
  assert.deepEqual(store.get().medals, [50]);
  at(49, 0);
  store.get().medals = [50];
  assert.equal(recordSolve(50, 5000, 0, 0).milestone, 'tenth');
  assert.deepEqual(store.get().medals, [50]);
});

test('normal mode for a player who never used calm mode is as it was', () => {
  at(199, 0);
  const r = recordSolve(200, 5000, 0, 0);
  assert.equal(r.newSkin.id, 'bengala');
  assert.equal(r.milestone, 'medal');
  assert.equal(store.get().calm.next, 1);
});

test('lives: three, one gone for each different cell a wrong cat was put in, never below zero', () => {
  assert.equal(LIVES, 3);
  assert.equal(livesLeft(new Set()), 3);
  assert.equal(livesLeft([]), 3);
  assert.equal(livesLeft(undefined), 3); // an old save has no `missed`
  assert.equal(livesLeft('x'), 3);
  assert.equal(livesLeft(new Set([4])), 2);
  assert.equal(livesLeft([4, 4]), 2); // the same cell twice is one life
  assert.equal(livesLeft(new Set([1, 2, 3])), 0);
  assert.equal(livesLeft([1, 2, 3, 4, 5]), 0);
});

test('lives: what a screen reader hears', () => {
  assert.equal(livesLabel(3), 'Te quedan 3 vidas');
  assert.equal(livesLabel(2), 'Te quedan 2 vidas');
  assert.equal(livesLabel(1), 'Te queda 1 vida');
  assert.equal(livesLabel(0), 'No te quedan vidas');
});

test('validMissed keeps only whole cells of the board that are not in the solution, each once', () => {
  const { n, solution } = parseLevel(pack[7]);
  const right = solution[0]; // row 0, the column of its cat
  const wrong = right === 0 ? 1 : 0;
  assert.deepEqual(validMissed(n, solution, [wrong, wrong]), [wrong]);
  assert.deepEqual(validMissed(n, solution, [right, -1, n * n, 1.5, '3', null]), []);
  assert.deepEqual(validMissed(n, solution, undefined), []);
  assert.deepEqual(validMissed(n, solution, { length: 2 }), []);
});

test('withoutWrongCats: an old save loses its wrong cats and the crosses only they explained, and keeps the rest', () => {
  const b = board();
  const { n, reg } = b;
  const { solution } = parseLevel(pack[7]);
  const right = solution.map((c, r) => r * n + c);
  // one right cat, one wrong cat far from it
  cat(b, right[0]);
  const wrong = b.marks.findIndex((v, k) => v === 0 && k >= n * 3 && !relatedCells(n, reg, right[0]).includes(k) && solution[(k / n) | 0] !== k % n);
  assert.ok(wrong > 0);
  const crossed = b.marks.slice();
  cat(b, wrong);
  b.marks[right[2]] = 1; // a cross by hand stays
  const out = withoutWrongCats(n, reg, solution, b.marks);
  assert.equal(out[wrong], 0);
  assert.equal(out[right[0]], 2);
  assert.equal(out[right[2]], 1);
  for (const k of relatedCells(n, reg, wrong)) {
    // a cell still ruled out by the right cat keeps its cross; the others are empty again
    if (!relatedCells(n, reg, right[0]).includes(k) && b.marks[k] === 3 && k !== right[2]) assert.equal(out[k], 0, `cell ${k}`);
  }
  for (const k of relatedCells(n, reg, right[0])) if (crossed[k] === 3 && k !== right[2]) assert.equal(out[k], 3);
  assert.notEqual(out, b.marks); // a copy
  assert.equal(b.marks[wrong], 2); // the original is untouched
  // nothing wrong: nothing changes
  const same = withoutWrongCats(n, reg, solution, crossed);
  assert.deepEqual([...same], [...crossed]);
});
