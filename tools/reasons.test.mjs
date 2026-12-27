import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { modelBoard, freshState, nextStep, allSteps, apply, humanEffort } from './human.mjs';
import { reasonsOf, WHY_VERSION } from './reasons.mjs';

const levels = JSON.parse(fs.readFileSync(new URL('../public/levels/campaign.json', import.meta.url), 'utf8')).levels;
const level = (num) => levels[num - 1];

/**
 * A player who shows every deduction of the model's own path with all its crosses (one tap each, or one drag), and every cat, with the
 * waits the model prices: 3 s plus 4 s per price point, before the first move of each step. Also the findings that should come out.
 */
export function expert(n, regions, { drag = false } = {}) {
  const bd = modelBoard(n, regions);
  const s = freshState(bd);
  const moves = [];
  const expect = [];
  let t = 0;
  let cats = 0;
  while (cats < n) {
    const st = nextStep(bd, s);
    if (st.cell !== undefined) {
      t += 3000;
      moves.push([t, st.cell, 'c', cats + 1]);
      expect.push({ by: 'c', kind: st.kind, price: 0, wait: 3000, cats, cells: 0 });
      cats++;
    } else {
      const wait = 3000 + Math.round(st.cost * 4000);
      t += wait;
      if (drag && st.gone.length > 1) moves.push([t, st.gone[0], 'x', st.gone.length, st.gone.map((c) => c * 4 + 1)]);
      else st.gone.forEach((c, k) => { if (k) t += 300; moves.push([t, c, 'x', 1]); });
      expect.push({ by: 'x', kind: st.kind, price: st.cost, wait, cats, cells: st.gone.length });
    }
    apply(bd, s, st);
  }
  return { moves, expect };
}
const run = (n, regions, moves, over = {}) => ({ n, regions, resumed: false, moves, ...over });
const L15 = level(15); // 7x7; its solution is the cells 5 7 17 27 30 39 43
const R15 = (moves) => run(7, L15.regions, moves);
const kinds = (out) => out.map((f) => `${f.by}:${f.kind}`);

test('reasons: a player who shows every deduction of the model\'s path gets the model\'s kinds and prices one by one, and the waits they took', () => {
  for (let num = 1; num <= 20; num++) {
    const l = level(num);
    for (const drag of [false, true]) {
      const { moves, expect } = expert(l.n, l.regions, { drag });
      const got = reasonsOf(run(l.n, l.regions, moves));
      assert.equal(got.length, expect.length, `level ${num} drag ${drag}`);
      got.forEach((g, i) => {
        const e = expect[i];
        const ctx = `level ${num} drag ${drag} finding ${i}`;
        assert.equal(g.by, e.by, ctx);
        if (e.by === 'c') assert.ok(g.kind.startsWith('one-'), ctx); // which group had the single is not the point
        else assert.equal(g.kind, e.kind, ctx);
        assert.ok(Math.abs(g.price - e.price) < 0.011, `${ctx}: ${g.price} vs ${e.price}`);
        assert.equal(g.wait, e.wait, ctx);
        assert.equal(g.cats, e.cats, ctx);
        assert.equal(g.cells, e.cells, ctx);
        assert.equal(g.first, i === 0, ctx);
        assert.equal(g.hinted, false, ctx);
      });
    }
  }
});

// one small real board for each kind of deduction: a player who follows the model finds it
const KINDS = [
  ['line', 5, 'aaaaaacabbccaddccaddceddd'], ['line-one-colour', 7, 'bbbbaadbbbbbddbccbbbdeefbbddeeffdddfffgdddfffggdd'],
  ['room-colour', 6, 'aaaaaaaaaabaecdabbeeddbbeddffbeedfff'], ['room-line', 7, 'aaadbbbacdddbbccccdbbccdddbbcceeeebcfefeeeffffgee'],
  ['set2', 6, 'ccccaabcccddccccddccccfdceccfdeeeffd'], ['set3', 7, 'cbbbaaacbbbbaaccccbaadddaaaadfeegaadfeegagdfeeggg'],
  ['set4', 8, 'aaacddbbaccccdbbeceecdbheeeecdhheggeccfhegeegffheggggfhheegghhhh'], ['sets2', 7, 'bbbaaaabbbbaaabbbbacaddddccfdeddcffdddgcffdggggff'],
  ['sets3', 9, 'aabbbbbbcfabddbbbcfafddbcccfafdccccgfffhiieighfhhhiiighhhiiiiighhhiigggghhiiiiiii'],
];
test('reasons: each kind of deduction is named when the player makes it, as crosses or as a drag', () => {
  for (const [kind, n, regions] of KINDS) {
    for (const drag of [false, true]) {
      const { moves, expect } = expert(n, regions, { drag });
      const out = reasonsOf(run(n, regions, moves));
      assert.ok(out.some((f) => f.kind === kind && f.by === 'x'), `${kind}: ${kinds(out)}`);
      assert.deepEqual(kinds(out).length, expect.length);
    }
  }
  const { moves } = expert(5, 'eeaaabeaaaeeceeeeeedeeeed');
  assert.ok(reasonsOf(run(5, 'eeaaabeaaaeeceeeeeedeeeed', moves)).some((f) => f.kind === 'one-line' || f.kind === 'one-colour'));
});

const B7 = 'bbbaaaabbbbaaabbbbacaddddccfdeddcffdddgcffdggggff'; // 7x7: a cat with nothing to decide at 29, then 45, 18, a pair of lines...
const L1 = level(1); // 5x5: cats 6 20 17 14 3, two of them with nothing to decide from the start

test('reasons: a player who takes a harder deduction than the cheapest gets the harder one', () => {
  // 25 26 32 39 are what four lines that only hold four colours leave out (sets3, 6.05): all of them, as a drag or crossed one by one
  const set4 = [25, 26, 32, 39];
  const drag = reasonsOf(run(7, B7, [[5000, 25, 'x', 4, set4.map((c) => c * 4 + 1)]]));
  assert.deepEqual(drag.map((f) => [f.by, f.kind, f.price, f.cells]), [['x', 'sets3', 6.05, 4]]); // sets3 holds the same cells for less than set4
  const taps = reasonsOf(run(7, B7, set4.map((c, i) => [5000 + i * 300, c, 'x', 1])));
  assert.deepEqual(taps.map((f) => [f.kind, f.price, f.cells]), [['sets3', 6.05, 4]]);
  // a lone cross that the cheap way of seeing explains is the cheap one, not the tightest deduction that holds it
  const lone = reasonsOf(run(7, B7, [[5000, 25, 'x', 1]]));
  assert.ok(lone[0].price < 6.05, `${lone[0].kind} ${lone[0].price}`);
  assert.equal(reasonsOf(R15([[5000, 8, 'x', 1]]))[0].price, 6); // 8 alone is all of a deduction of 6
});

test('reasons: crossing part of a deduction and the rest later is one finding', () => {
  // after the cat at 29, 14 16 17 18 20 are what two lines that only hold two colours leave out (sets2, 3.1)
  const out = reasonsOf(run(7, B7, [[3000, 29, 'c', 1], [8000, 14, 'x', 1], [8300, 16, 'x', 1], [20000, 17, 'x', 1], [20300, 18, 'x', 1], [40000, 4, 'c', 2]]));
  assert.deepEqual(kinds(out), ['c:one-colour', 'x:sets2', 'c:room-line']);
  assert.equal(out[1].cells, 4); // the late crosses went on with it
  assert.equal(out[1].wait, 5000);
  assert.equal(out[2].wait, 40000 - 20300); // the clock went on with the late crosses
});

test('reasons: tidying up is not a finding, and the hand time of it is left out of the wait', () => {
  // cat 17, then a cross next to it (already blocked by it), then cat 30; the cross costs the hand only 1.5 s of the 4 s
  const out = reasonsOf(R15([[3000, 17, 'c', 1], [7000, 16, 'x', 1], [9000, 30, 'c', 2]]));
  assert.deepEqual(kinds(out), ['c:one-colour', 'c:one-colour']);
  assert.equal(out[1].wait, 2500 + 2000);
  assert.equal(out[1].pause, 2500);
  assert.equal(out[1].cats, 1);
  // a gap under the hand time costs nothing but its own length over it
  assert.equal(reasonsOf(R15([[3000, 17, 'c', 1], [4000, 16, 'x', 1], [9000, 30, 'c', 2]]))[1].wait, 0 + 5000);
});

test('reasons: a wrong cross suspends the findings and taking it away starts the clock again', () => {
  const out = reasonsOf(R15([[1000, 5, 'x', 1], [4000, 17, 'c', 1], [6000, 36, 'x', 1], [7000, 5, 'r', 1], [11000, 30, 'c', 2]]));
  assert.deepEqual(kinds(out), ['c:one-colour']); // the cat and the cross meanwhile only become known
  assert.equal(out[0].wait, 4000); // from taking the wrong cross away
  assert.equal(out[0].first, false);
  // a wrong cat is the same, in either mode
  const calm = reasonsOf(R15([[1000, 8, 'm', 0], [5000, 17, 'c', 1]]));
  assert.equal(calm[0].wait, 4000); // the game crossed that cell at once: the clock starts there
  const wrongCat = reasonsOf(R15([[1000, 0, 'c', 1], [3000, 17, 'c', 2], [4000, 0, 'r', 1], [8000, 30, 'c', 2]]));
  assert.deepEqual(wrongCat.map((f) => f.wait), [4000]);
  // z keeps what is right known and restarts the clock
  const cleared = reasonsOf(R15([[2000, 17, 'c', 1], [5000, 0, 'z', 1], [9000, 30, 'c', 1]]));
  assert.deepEqual(cleared.map((f) => f.wait), [2000, 4000]);
});

test('reasons: undoing and doing again is not a finding, and what was shown stays known', () => {
  const out = reasonsOf(R15([[3000, 17, 'c', 1], [5000, 17, 'u', 1, [17 * 4]], [8000, 17, 'c', 1], [12000, 30, 'c', 2]]));
  assert.equal(out.length, 2);
  assert.equal(out[1].wait, 9000); // the cat put back is no finding: the clock stays where the last one ended
  // a cross taken away and put back
  const cross = reasonsOf(R15([[3000, 11, 'x', 1], [4000, 11, 'r', 1], [9000, 11, 'x', 1]]));
  assert.equal(cross.length, 1);
  // undoing a drag, the cells it left are what the undo says
  const drag = reasonsOf(R15([[3000, 11, 'x', 2, [11 * 4 + 1, 14 * 4 + 1]], [5000, 11, 'u', 2, [44, 56]], [9000, 11, 'x', 2, [11 * 4 + 1, 14 * 4 + 1]]]));
  assert.equal(drag.length, 1);
});

test('reasons: the cells of a drag are judged together', () => {
  // a drag across two deductions needs the steps in the head: the hardest one of the cheapest way
  const both = reasonsOf(R15([[5000, 11, 'x', 2, [11 * 4 + 1, 8 * 4 + 1]]]));
  assert.deepEqual(both.map((f) => [f.kind, f.price, f.cells]), [['room-colour', 0.8, 2]]);
  // single crosses close in time are one burst too; a pause over 2.5 s starts another finding
  assert.equal(reasonsOf(R15([[5000, 11, 'x', 1], [6000, 14, 'x', 1], [7000, 15, 'x', 1]])).length, 1);
  assert.equal(reasonsOf(R15([[5000, 11, 'x', 1], [9000, 8, 'x', 1]])).length, 2);
  // a drag with a wrong cross in it is not judged at all
  assert.equal(reasonsOf(R15([[5000, 11, 'x', 2, [11 * 4 + 1, 17 * 4 + 1]]])).length, 0);
});

test('reasons: only the steps a finding stands on are known afterwards; the others are still findings later', () => {
  // to cross 15 the cheapest way passes the cat at 6 first, which 15 does not need: it is not known afterwards (7 is next to 6 only)
  const one = reasonsOf(run(5, L1.regions, [[5000, 15, 'x', 1]]));
  assert.deepEqual(kinds(one), ['x:one-colour']);
  assert.equal(reasonsOf(run(5, L1.regions, [[5000, 15, 'x', 1], [12000, 7, 'x', 1]])).length, 2);
  // the rest of what the cat it did stand on shuts out is the same finding, not a new one
  assert.equal(reasonsOf(run(5, L1.regions, [[5000, 15, 'x', 1], [12000, 23, 'x', 1]])).length, 1);
  // what a finding needed on the way is known: crossing it is tidying
  const needed = reasonsOf(R15([[5000, 11, 'x', 2, [11 * 4 + 1, 8 * 4 + 1]], [12000, 3, 'x', 1]]));
  assert.equal(needed.length, 1);
});

test('reasons: a hint inside the wait flags the finding; a cat a hint puts is hinted', () => {
  const out = reasonsOf(R15([[2000, 0, 'h', 1], [5000, 17, 'c', 1], [9000, 0, 'h', 1], [9500, 30 * 0 + 1, 'a', 1, [1 * 4 + 1]], [10000, 30, 'c', 2]]));
  assert.deepEqual(out.map((f) => f.hinted), [true, true]);
  assert.equal(out[0].pause, 3000);
  const plain = reasonsOf(R15([[5000, 17, 'c', 1], [9000, 30, 'c', 2]]));
  assert.deepEqual(plain.map((f) => f.hinted), [false, false]);
  // the right marks of a hint become known
  const known = reasonsOf(R15([[3000, 0, 'a', 1, [16 * 4 + 1]], [8000, 16, 'r', 1], [9000, 16, 'x', 1]]));
  assert.equal(known.length, 0);
});

test('reasons: a record without the cells of a drag, undo or hint stops at it, keeping what came before', () => {
  const out = reasonsOf(R15([[3000, 17, 'c', 1], [6000, 30, 'c', 2], [9000, 11, 'x', 3], [12000, 39, 'c', 3]]));
  assert.equal(out.length, 2);
  assert.equal(reasonsOf(R15([[3000, 17, 'c', 1], [6000, 17, 'u', 1], [9000, 17, 'c', 1]])).length, 1);
  assert.equal(reasonsOf(R15([[3000, 17, 'c', 1], [6000, 0, 'a', 1], [9000, 30, 'c', 2]])).length, 1);
  assert.equal(reasonsOf(R15([[3000, 17, 'c', 1], [6000, 11, 'r', 2]])).length, 1);
});

test('reasons: resumed or cut runs, no board, a board over 10x10 or not solvable by the model give nothing', () => {
  const { moves } = expert(7, L15.regions);
  const good = run(7, L15.regions, moves);
  assert.ok(reasonsOf(good).length > 5);
  assert.deepEqual(reasonsOf({ ...good, resumed: true }), []);
  assert.deepEqual(reasonsOf({ ...good, cut: true }), []);
  assert.deepEqual(reasonsOf({ ...good, regions: undefined }), []);
  assert.deepEqual(reasonsOf({ ...good, n: 11, regions: 'a'.repeat(121) }), []);
  assert.deepEqual(reasonsOf({ ...good, regions: 'a'.repeat(49) }), []);
  assert.equal(WHY_VERSION, 3);
});

test('reasons: hostile input never throws and is quick', () => {
  const good = run(7, L15.regions, expert(7, L15.regions).moves);
  const junk = [null, undefined, 5, 'x', [], {}, { n: 5 }, { ...good, moves: 'x' }, { ...good, moves: [null] }, { ...good, moves: [[1, 2, 'c']] }, { ...good, moves: [[1, 99, 'c', 1]] },
    { ...good, moves: [[5, 0, 'c', 1], [4, 1, 'c', 2]] }, { ...good, regions: 'z'.repeat(49) }, { ...good, regions: 5 }, { ...good, n: 5.5 }, { ...good, moves: Array(601).fill([1, 0, 'x', 1]) },
    { ...good, moves: [[1, 0, 'x', 1, 'no']] }, { ...good, moves: [[1, 0, 'x', 1, [999]]] }, { ...good, moves: [[1, 0, 'x', 1, [-1]]] }, { ...good, moves: [[1, 0, 'x', 1, [1.5]]] },
    { ...good, moves: [[1, 0, 'x', 1, Array(50).fill(1)]] }, { ...good, moves: [[1, 0, 'x', 1, [1], 5]] }, { ...good, moves: [[NaN, 0, 'c', 1]] }, { ...good, moves: [[1, 0, 5, 1]] }];
  for (const j of junk) assert.deepEqual(reasonsOf(j), [], JSON.stringify(j)?.slice(0, 60));
  const t0 = performance.now();
  const boards = ['a'.repeat(100), 'abcdefghij'.repeat(10), ...Array.from({ length: 30 }, () => Array.from({ length: 100 }, () => 'abcdefghij'[(Math.random() * 10) | 0]).join(''))];
  for (const regions of boards) reasonsOf({ n: 10, regions, resumed: false, moves: Array.from({ length: 600 }, (_, i) => [i * 3000, (i * 7) % 100, i % 5 ? 'x' : 'c', 1]) });
  assert.ok(performance.now() - t0 < 5000, `${performance.now() - t0} ms`);
  // a real 10x10 with a cross every 3 s on every right cell, in a random order: it stays in its budget
  const big = levels.find((l) => l.n >= 9) || level(60);
  const cells = [...Array(big.n * big.n).keys()].sort(() => Math.random() - 0.5);
  const t1 = performance.now();
  reasonsOf(run(big.n, big.regions, cells.map((c, i) => [(i + 1) * 3000, c, i % 9 ? 'x' : 'c', 1])));
  assert.ok(performance.now() - t1 < 2000, `${performance.now() - t1} ms`);
});

test('human: allSteps holds the step nextStep takes, at the same price, and every one has something to eliminate', () => {
  for (const num of [3, 10, 15, 20, 40, 60]) {
    const l = level(num);
    const bd = modelBoard(l.n, l.regions);
    const s = freshState(bd);
    for (let guard = 0; guard < 80; guard++) {
      const st = nextStep(bd, s);
      if (!st) break;
      if (st.gone) {
        const all = allSteps(bd, s);
        assert.ok(all.every((x) => x.gone.length && x.deps.length), `level ${num}`);
        assert.ok(all.some((x) => x.kind === st.kind && x.cost === st.cost && x.gone.join() === st.gone.join()), `level ${num}`);
        assert.equal(Math.min(...all.map((x) => x.cost)), st.cost);
      }
      apply(bd, s, st);
    }
  }
  assert.ok(humanEffort(7, L15.regions).score > 0);
});
