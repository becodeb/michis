import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { modelSolution, humanEffort } from './human.mjs';
import { reasonsOf } from './reasons.mjs';

const level = (num) => JSON.parse(fs.readFileSync(new URL('../public/levels/campaign.json', import.meta.url), 'utf8')).levels[num - 1];
/** A run of `regions` in which the cats go in the order the model finds them, at `times` (ms), the others later every 2 s. */
function run(n, regions, times = [], over = {}) {
  const sol = modelSolution(n, regions);
  const moves = sol.map((cell, i) => [times[i] ?? 2000 * (i + 1), cell, 'c', i + 1]);
  for (let i = 1; i < moves.length; i++) if (moves[i][0] < moves[i - 1][0]) moves[i][0] = moves[i - 1][0] + 2000;
  return { n, regions, resumed: false, moves, ...over };
}
const cellsOf = (n, regions) => modelSolution(n, regions);

// one small real board for each kind; `at` is the cat (in the model's order) that needs that kind and nothing harder
const KINDS = [
  ['one-colour', 4, 'aaaabddadddcdddd', 0],
  ['one-line', 5, 'eeaaabeaaaeeceeeeeedeeeed', 2],
  ['line', 5, 'aaaaaacabbccaddccaddceddd', 2],
  ['line-one-colour', 7, 'bbbbaadbbbbbddbccbbbdeefbbddeeffdddfffgdddfffggdd', 1],
  ['room-colour', 6, 'aaaaaaaaaabaecdabbeeddbbeddffbeedfff', 1],
  ['room-line', 6, 'caabbbccdddbccdddbeddfddeffffdeeefff', 0],
  ['set2', 6, 'ccccaabcccddccccddccccfdceccfdeeeffd', 1],
  ['set3', 7, 'cbbbaaacbbbbaaccccbaadddaaaadfeegaadfeegagdfeeggg', 0],
  ['set4', 8, 'aaacddbbaccccdbbeceecdbheeeecdhheggeccfhegeegffheggggfhheegghhhh', 0],
  ['sets2', 7, 'bbbaaaabbbbaaabbbbacaddddccfdeddcffdddgcffdggggff', 1],
  ['sets3', 9, 'aabbbbbbcfabddbbbcfafddbcccfafdccccgfffhiieighfhhhiiighhhiiiiighhhiigggghhiiiiiii', 1],
];

test('reasons: each kind of reasoning is named when a cat needs it', () => {
  for (const [kind, n, regions, at] of KINDS) {
    const out = reasonsOf(run(n, regions));
    assert.equal(out.length, n, kind);
    assert.equal(out[at].kind, kind, `${kind}: ${out.map((r) => r.kind)}`);
    if (!kind.startsWith('one-')) assert.ok(out[at].price > 0, kind);
    else assert.equal(out[at].price, 0, kind);
  }
});

test('reasons: a real level played in the model\'s order, a long wait before the hardest cat comes out under its kind', () => {
  const l = level(15); // 7x7: cat 3 needs "a cat there would leave a colour without room"
  const times = [3000, 5000, 35000, 37000, 39000, 41000, 43000];
  const out = reasonsOf(run(l.n, l.regions, times));
  assert.equal(out.length, 7);
  const hardest = out.reduce((a, r) => (r.price > a.price ? r : a));
  assert.equal(hardest.kind, 'room-colour');
  assert.equal(hardest.wait, 30000);
  assert.equal(hardest.pause, 30000);
  assert.equal(hardest.first, false);
  assert.equal(hardest.cats, 2);
  assert.deepEqual(out.map((r) => r.cats), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(out.map((r) => r.first), [true, false, false, false, false, false, false]);
  assert.ok(out.every((r) => !r.hinted));
  assert.deepEqual(out.map((r) => r.wait), [3000, 2000, 30000, 2000, 2000, 2000, 2000]);
  // the price is the model's plain price: the hardest step of the board is the one with the highest score contribution
  assert.equal(out[2].price, 0.8);
  assert.ok(humanEffort(l.n, l.regions).worst >= 0.8);
});

test('reasons: the first cat is flagged apart, and the price has no empty-board factor', () => {
  const [, n, regions] = KINDS.find((k) => k[0] === 'room-line'); // its first cat needs the room-line look
  const out = reasonsOf(run(n, regions));
  assert.equal(out[0].first, true);
  assert.equal(out[0].cats, 0);
  assert.equal(out[0].price, 1.4); // LINE[3], not 1.4 * 1.3
});

test('reasons: a wrong cat stops the analysis there', () => {
  const l = level(15);
  const sol = cellsOf(l.n, l.regions);
  const wrong = [...Array(l.n * l.n).keys()].find((c) => !sol.includes(c));
  const r = run(l.n, l.regions);
  r.moves.splice(3, 0, [r.moves[2][0] + 500, wrong, 'c', 4]);
  assert.equal(reasonsOf(r).length, 3);
  // a miss in calm mode is a wrong cat too
  const m = run(l.n, l.regions);
  m.moves.splice(2, 0, [m.moves[1][0] + 100, wrong, 'm', 0]);
  assert.equal(reasonsOf(m).length, 2);
});

test('reasons: taking a cat away ends it (r, u on its cell, z); a cross taken away or undone does not', () => {
  const l = level(15);
  const base = run(l.n, l.regions);
  const at = (what, cell) => { const r = structuredClone(base); r.moves.splice(3, 0, [r.moves[2][0] + 100, cell, what, 1]); return r; };
  const placed = base.moves[1][1];
  assert.equal(reasonsOf(at('r', placed)).length, 3);
  assert.equal(reasonsOf(at('u', placed)).length, 3);
  assert.equal(reasonsOf(at('z', -1)).length, 3);
  const free = [...Array(l.n * l.n).keys()].find((c) => !base.moves.some((m) => m[1] === c));
  assert.equal(reasonsOf(at('r', free)).length, 7); // a cross taken away
  assert.equal(reasonsOf(at('u', free)).length, 7); // a cross undone
  assert.equal(reasonsOf(at('x', free)).length, 7);
});

test('reasons: a hint asked for or applied inside a wait flags that cat; one nobody told us about stops it', () => {
  const l = level(15);
  const r = run(l.n, l.regions);
  r.moves.splice(2, 0, [r.moves[1][0] + 400, 5, 'h', 1]);
  const out = reasonsOf(r);
  assert.equal(out.length, 7);
  assert.deepEqual(out.map((x) => x.hinted), [false, false, true, false, false, false, false]);
  assert.equal(out[2].wait, 2000); // the hint is inside the wait, not a break of it
  assert.equal(out[2].pause, 1600);
  const applied = run(l.n, l.regions);
  applied.moves.splice(2, 0, [applied.moves[1][0] + 400, 5, 'a', 1]);
  assert.equal(reasonsOf(applied).filter((x) => x.hinted).length, 1);
  // the cat the hint itself put: the app says a, then c at the same time (public/js/board.js applyMoves)
  const given = run(l.n, l.regions);
  given.moves.splice(2, 0, [given.moves[2][0], given.moves[2][1], 'a', 1]);
  assert.deepEqual(reasonsOf(given).map((x) => x.hinted), [false, false, true, false, false, false, false]);
  // a cat nobody told us about: the next one counts one more than we know of
  const put = run(l.n, l.regions);
  put.moves.splice(2, 0, [put.moves[1][0] + 400, 5, 'a', 1]);
  for (let i = 3; i < put.moves.length; i++) put.moves[i][3]++;
  assert.equal(reasonsOf(put).length, 2);
});

test('reasons: crosses do not break a wait; the pause is the longest gap inside it', () => {
  const l = level(15);
  const r = run(l.n, l.regions, [3000, 5000, 35000, 37000, 39000, 41000, 43000]);
  r.moves.splice(2, 0, [8000, 0, 'x', 1], [9000, 1, 'x', 1], [30000, 2, 'x', 1]);
  const out = reasonsOf(r);
  assert.equal(out.length, 7);
  assert.equal(out[2].wait, 30000);
  assert.equal(out[2].pause, 21000); // 9000 -> 30000
  assert.equal(out[2].hinted, false);
  assert.equal(out[3].wait, 2000);
});

test('reasons: every cat of a run has a price, in any order the cats are placed', () => {
  const l = level(10);
  const out = reasonsOf(run(l.n, l.regions));
  assert.equal(out.length, l.n);
  assert.ok(out.every((x) => Number.isFinite(x.price) && x.price >= 0));
  // the same cats in the reverse order: still one answer for every cat, never a throw
  const rev = run(l.n, l.regions);
  const sol = cellsOf(l.n, l.regions).reverse();
  rev.moves = sol.map((cell, i) => [(i + 1) * 1000, cell, 'c', i + 1]);
  assert.equal(reasonsOf(rev).length, l.n);
});

test('reasons: resumed or cut runs, no board, a board over 10x10 or not solvable by the model give nothing', () => {
  const l = level(5);
  const good = run(l.n, l.regions);
  assert.equal(reasonsOf(good).length, l.n);
  assert.deepEqual(reasonsOf({ ...good, resumed: true }), []);
  assert.deepEqual(reasonsOf({ ...good, cut: true }), []);
  assert.deepEqual(reasonsOf({ ...good, regions: undefined }), []);
  assert.deepEqual(reasonsOf({ ...good, n: 11, regions: 'a'.repeat(121) }), []);
  assert.deepEqual(reasonsOf({ ...good, regions: 'a'.repeat(l.n * l.n) }), []); // a colour has no cell: not solvable
});

test('reasons: hostile input never throws and is quick', () => {
  const l = level(5);
  const good = run(l.n, l.regions);
  const junk = [null, undefined, 5, 'x', [], {}, { n: 5 }, { n: 'x', regions: 'a', moves: [] }, { ...good, moves: 'x' }, { ...good, moves: [null] }, { ...good, moves: [[1, 2, 'c']] },
    { ...good, moves: [[1, 99, 'c', 1]] }, { ...good, moves: [[5, 0, 'c', 1], [4, 1, 'c', 2]] }, { ...good, regions: 'z'.repeat(l.n * l.n) }, { ...good, regions: 'A'.repeat(l.n * l.n) },
    { ...good, regions: 5 }, { ...good, n: 5.5 }, { ...good, n: -3 }, { ...good, moves: Array(601).fill([1, 0, 'x', 1]) }, { ...good, moves: [[NaN, 0, 'c', 1]] }, { ...good, moves: [[1, 0, 5, 1]] }];
  for (const j of junk) assert.deepEqual(reasonsOf(j), [], JSON.stringify(j)?.slice(0, 60));
  const t0 = performance.now();
  for (const regions of ['a'.repeat(100), 'abcdefghij'.repeat(10), Array.from({ length: 100 }, (_, i) => 'abcdefghij'[(i * 7 + ((i / 10) | 0)) % 10]).join('')]) {
    reasonsOf({ n: 10, regions, resumed: false, moves: Array.from({ length: 600 }, (_, i) => [i, i % 100, 'c', 1]) });
  }
  for (let k = 0; k < 40; k++) reasonsOf({ n: 10, regions: Array.from({ length: 100 }, () => 'abcdefghij'[(Math.random() * 10) | 0]).join(''), resumed: false, moves: [[1, 0, 'c', 1]] });
  assert.ok(performance.now() - t0 < 5000, `${performance.now() - t0} ms`);
});
