// How hard a board feels to a person. The first try (T5 looks counted one by one) was wrong and players said so (2026-12-26): level 240,
// marked hard, was easy, and 241, unmarked, much harder. 240 gives a cat away at once and then has many steps, each easy to see; 241
// is an empty 10x10 where the first cat needs three colours that fill three lines. So: take the easiest deduction in sight, price it by
// how hard it is to SEE, and let the worst moments weigh more than the number of steps.
import { regionIndices } from './solver.mjs';

/**
 * Price of "a cat here would leave this group without room", by the open cells of the group (a colour, or a row or column). A colour is drawn
 * on the board; a row has to be read, so rows are priced higher. The evidence is thin: in the real times of 2026-12-27 without the times over
 * 600 s (a phone left on), the medium levels (1.2 to 2.5) that ask for a row show no difference (87 s against 112 s, 7 levels); only the
 * harder ones keep it (366 s, 11 levels, against 188 s, 16 levels). These prices stand on few levels; they are not settled.
 */
const COLOUR = [0, 0, 0.4, 0.8, 1.5, 2.5, 4, 6];
const LINE = [0, 0, 2.4, 3.2, 4, 5, 6, 7];
const LINE_ONE_COLOUR = 1.2; // a row or column whose open cells are all of one colour
/** k groups that only fit in k others. Colours that fill lines are seen on the board; lines that hold only some colours have to be counted. */
const SETS = { 2: [1.5, 2.5], 3: [3.5, 5], 4: [6, 8] };
const EMPTY_BOARD = 1.3; // everything is harder to see before the first cat
export const KNOT = 1.2; // an elimination priced at least this is a knot: something to stop and think about, not a glance

/**
 * Expected seconds of a typical run: exp(base + size*(n-8) + worst*sqrt(dearest elimination) + rest*sqrt(sum of the others)).
 * Pooled robust fit of log time, 2026-12-27, the best times of one phone (levels 21-230) + the live levels of two players, leaving out times over 600 s
 * and counting at most 120 s of any single wait (a phone left on is not thinking); the error of
 * one level is still large (about x1.7 either way), so it orders levels and sizes groups, it does not predict one run. Re-fit with
 * tools/fit-time.mjs, which prints the coefficients next to these.
 */
export const TIME = { base: 3.70, size: 0.19, worst: 0.47, rest: 0.18 };

/** What a step is called by the generator, which only compares one level with the previous one: the finer `kind` folded into a few families. */
export const trickOf = (kind) => (kind.startsWith('line') ? 'line' : kind.startsWith('room') ? 'room' : kind.startsWith('sets') ? kind.replace('sets', 'set') : kind);

/** The board as the model sees it: the three ways to group cells (colour, row, column) and which cells see each other. */
export function modelBoard(n, regions) {
  const N = n * n;
  const reg = regionIndices(n, regions);
  const row = (i) => (i / n) | 0;
  const col = (i) => i % n;
  const sees = (i, j) => i !== j && (reg[i] === reg[j] || row(i) === row(j) || col(i) === col(j) || (Math.abs(row(i) - row(j)) <= 1 && Math.abs(col(i) - col(j)) <= 1));
  return { n, N, reg, sees, of: [(i) => reg[i], row, col] };
}

/** What is known so far: the cells that can still hold a cat, and the colours, rows and columns that already have theirs. */
export const freshState = (bd) => ({ open: new Uint8Array(bd.N).fill(1), done: bd.of.map(() => new Uint8Array(bd.n)) });

/** A cat is placed: its colour, row and column are done, and so is every cell that sees it. */
export function place(bd, s, cell) {
  bd.of.forEach((f, g) => { s.done[g][f(cell)] = 1; });
  for (let j = 0; j < bd.N; j++) if (j === cell || bd.sees(cell, j)) s.open[j] = 0;
}

/** The open cells of every group not yet done (cells[g][k]), those groups (left[g]), and whether one of them has no room left (`dead`). */
export function groupsOf(bd, s) {
  const cells = bd.of.map(() => Array.from({ length: bd.n }, () => []));
  for (let i = 0; i < bd.N; i++) if (s.open[i]) bd.of.forEach((f, g) => cells[g][f(i)].push(i));
  const left = s.done.map((d) => [...d.keys()].filter((k) => !d[k]));
  return { cells, left, dead: left.some((ks, g) => ks.some((k) => !cells[g][k].length)) };
}

/**
 * Goes over every elimination in sight from a state, calling offer(kind, cost, gone, deps) for each: `gone` is a function that gives the
 * cells that cannot hold a cat, `deps` the groups ([g, k]: colour, row or column k) whose open cells the step stands on. `skip(cost)`
 * lets the caller leave out the sets that cannot beat what it already has.
 */
function scan(bd, s, groups, offer, skip) {
  const { N, of, sees } = bd;
  const { cells, left } = groups;
  for (let g = 0; g < 3; g++) {
    for (const k of left[g]) {
      const group = cells[g][k];
      const inOne = of.some((f, o) => o !== g && group.every((i) => f(i) === f(group[0]))); // a colour inside one line, or a line of one colour
      const cost = inOne ? (g === 0 ? 0.2 + 0.05 * group.length : LINE_ONE_COLOUR) : (g === 0 ? COLOUR : LINE)[Math.min(7, group.length)];
      const kind = inOne ? (g === 0 ? 'line' : 'line-one-colour') : (g === 0 ? 'room-colour' : 'room-line');
      offer(kind, cost, () => { const out = []; for (let i = 0; i < N; i++) if (s.open[i] && of[g](i) !== k && group.every((j) => sees(i, j))) out.push(i); return out; }, [[g, k]]);
    }
  }
  for (const [a, b] of [[0, 1], [0, 2], [1, 0], [2, 0]]) {
    const homes = new Map(left[a].map((k) => [k, cells[a][k].reduce((m, i) => m | (1 << of[b](i)), 0)]));
    const pick = (from, chosen, union, size) => {
      let bits = 0;
      for (let u = union; u; u &= u - 1) bits++;
      if (bits > size) return;
      if (chosen.length === size) {
        if (bits !== size) return;
        const crowd = chosen.reduce((t, k) => t + cells[a][k].length, 0);
        offer(`${a === 0 ? 'set' : 'sets'}${size}`, SETS[size][a === 0 ? 0 : 1] + 0.05 * crowd, () => { const out = []; for (let i = 0; i < N; i++) if (s.open[i] && (union >> of[b](i)) & 1 && !chosen.includes(of[a](i))) out.push(i); return out; }, chosen.map((k) => [a, k]));
        return;
      }
      for (let t = from; t < left[a].length; t++) pick(t + 1, [...chosen, left[a][t]], union | homes.get(left[a][t]), size);
    };
    for (const size of [2, 3, 4]) if (size < left[a].length && !skip(SETS[size][a === 0 ? 0 : 1])) pick(0, [], 0, size);
  }
}

/**
 * The easiest thing to do from a state, or null when the board is stuck (or broken). Either a cat with nothing to decide,
 * { kind: 'one-colour'|'one-line', cost: 0, cell, deps }, or an elimination { kind, cost, gone: [cells that cannot hold a cat], deps },
 * the cheapest in sight (the price of the step itself: the empty-board factor is the score's business, not the step's).
 */
export function nextStep(bd, s, groups = groupsOf(bd, s)) {
  const { cells, left, dead } = groups;
  if (dead) return null;
  for (let g = 0; g < 3; g++) for (const k of left[g]) if (cells[g][k].length === 1) return { kind: g === 0 ? 'one-colour' : 'one-line', cost: 0, cell: cells[g][k][0], deps: [[g, k]] };
  let best = null;
  scan(bd, s, groups, (kind, cost, gone, deps) => {
    if (best && cost >= best.cost) return;
    const out = gone();
    if (out.length) best = { kind, cost, gone: out, deps };
  }, (cost) => best && best.cost <= cost);
  return best;
}

/** Every elimination in sight from a state (the same kinds and prices as `nextStep`, which gives only the cheapest): [{ kind, cost, gone, deps }]. */
export function allSteps(bd, s, groups = groupsOf(bd, s)) {
  const out = [];
  if (groups.dead) return out;
  scan(bd, s, groups, (kind, cost, gone, deps) => { const g = gone(); if (g.length) out.push({ kind, cost, gone: g, deps }); }, () => false);
  return out;
}

/** Applies a step of `nextStep` and tells whether it was a cat. */
export function apply(bd, s, step) {
  if (step.cell !== undefined) { place(bd, s, step.cell); return true; }
  for (const i of step.gone) s.open[i] = 0;
  return false;
}

/** The cells of the solution, in the order the model places them, or null when the model cannot solve the board. */
export function modelSolution(n, regions) {
  const bd = modelBoard(n, regions);
  const s = freshState(bd);
  const cats = [];
  while (cats.length < n) {
    const step = nextStep(bd, s);
    if (!step) return null;
    if (apply(bd, s, step)) cats.push(step.cell);
  }
  return cats;
}

/** { score, worst, opening, trick }: the whole board, its hardest step, the hardest one before the first cat, and what kind of look the hardest one is ('line', 'room', 'set2'... or '' when cats simply follow one another). */
export function humanEffort(n, regions) {
  const bd = modelBoard(n, regions);
  const s = freshState(bd);
  const costs = [];
  let opening = 0;
  let trick = '';
  let top = 0;
  for (let cats = 0; cats < n;) {
    const step = nextStep(bd, s);
    if (!step) return null;
    if (apply(bd, s, step)) { cats++; continue; }
    const cost = step.cost * (cats ? 1 : EMPTY_BOARD);
    costs.push(cost);
    if (cost > top) { top = cost; trick = trickOf(step.kind); }
    if (!cats) opening = Math.max(opening, cost);
  }
  const round = (x) => Math.round(x * 100) / 100;
  const worst = Math.max(0, ...costs);
  const rest = costs.reduce((t, c) => t + c, 0) - worst;
  const seconds = Math.exp(TIME.base + TIME.size * (n - 8) + TIME.worst * Math.sqrt(worst) + TIME.rest * Math.sqrt(rest));
  return { score: Math.round(seconds), worst: round(worst), rest: round(rest), opening: round(opening), trick, knots: costs.filter((c) => c >= KNOT).length };
}
