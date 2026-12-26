// What each cat cost the player to find: replays a run (public/js/plays.js records it move by move) against the difficulty model of
// tools/human.mjs and says, for every cat the player placed, which reasoning the model needed to make that cat the only choice, what the
// model expected it to cost (`price`), and how long the player really took. Pure: no files, no clock, never throws.
import { modelBoard, freshState, groupsOf, nextStep, apply, place, modelSolution } from './human.mjs';

export const MAX_N = 10; // the model's look at sets is exponential in the size; the game only has up to 10x10 anyway
const MAX_MOVES = 600;

/** { n, regions, moves } is enough; false when the board or a move is not what a record carries. */
function sane(run) {
  if (!run || typeof run !== 'object' || run.resumed || run.cut) return false;
  const { n, regions, moves } = run;
  if (!Number.isInteger(n) || n < 3 || n > MAX_N || typeof regions !== 'string' || regions.length !== n * n) return false;
  for (let i = 0; i < regions.length; i++) { const c = regions.charCodeAt(i) - 97; if (c < 0 || c >= n) return false; }
  if (!Array.isArray(moves) || moves.length > MAX_MOVES) return false;
  let prev = 0;
  for (const m of moves) {
    if (!Array.isArray(m) || m.length !== 4 || !Number.isFinite(m[0]) || m[0] < prev || !Number.isInteger(m[1]) || m[1] < -1 || m[1] >= n * n || typeof m[2] !== 'string' || !Number.isInteger(m[3])) return false;
    prev = m[0];
  }
  return true;
}

/**
 * [{ kind, price, wait, pause, first, hinted, cats }] for the cats of a run, in the order they were placed, until something makes the
 * rest meaningless: a wrong cat or a miss, a cat taken away (r or u on it, or z), a cat the moves do not explain,
 * or a model that cannot solve the board. Resumed and cut runs, runs without their board and boards over 10x10 give [].
 *   kind    the reasoning the cat needed (see tools/human.mjs: one-colour, one-line, line, line-one-colour, room-colour, room-line, setK, setsK)
 *   price   what the model expected it to cost, without the empty-board factor
 *   wait    ms from the previous cat (or the start) to this one; pause the longest gap between two moves inside that wait
 *   first   the board was empty (which also includes looking at a new board); hinted a hint was asked for or applied inside the wait
 *   cats    cats already on the board
 */
export function reasonsOf(run) {
  try {
    if (!sane(run)) return [];
    const bd = modelBoard(run.n, run.regions);
    const solution = modelSolution(run.n, run.regions);
    if (!solution) return [];
    const right = new Set(solution);
    const s = freshState(bd);
    const forced = new Map(); // a cat the simulation already placed (it was the only choice) -> its kind
    const mine = new Set(); // the cats the player has put on the board
    const out = [];
    let prevT = 0;
    let from = 0; // the first move of the wait now running
    for (let i = 0; i < run.moves.length; i++) {
      const [t, cell, what, count] = run.moves[i];
      if (what === 'z' || what === 'm') break;
      if ((what === 'r' || what === 'u') && mine.has(cell)) break;
      if (what !== 'c') continue;
      if (!right.has(cell) || mine.has(cell) || count !== mine.size + 1) break;
      const wait = t - prevT;
      let pause = 0;
      let hinted = false;
      for (let j = from, before = prevT; j <= i; before = run.moves[j++][0]) {
        pause = Math.max(pause, run.moves[j][0] - before);
        if (run.moves[j][2] === 'h' || run.moves[j][2] === 'a') hinted = true;
      }
      const why = forced.has(cell) ? { kind: forced.get(cell), price: 0 } : reasoning(bd, s, cell, forced);
      if (!why) break;
      out.push({ kind: why.kind, price: why.price, wait, pause, first: mine.size === 0, hinted, cats: mine.size });
      if (!forced.has(cell)) place(bd, s, cell);
      mine.add(cell);
      prevT = t;
      from = i + 1;
    }
    return out;
  } catch { return []; }
}

/**
 * What the model has to do, from what is known, before `cell` is the only place left for a cat of its colour, row or column. The easiest
 * step first, every time, so the hardest step met is the smallest one that gets there: that one is the reasoning. The eliminations stay
 * in `s` (they are true, and the player needed them to go on); a cat with nothing to decide that is not `cell` is placed in it too.
 */
function reasoning(bd, s, cell, forced) {
  let hardest = null;
  for (;;) {
    const groups = groupsOf(bd, s);
    const only = [0, 1, 2].find((g) => groups.left[g].some((k) => groups.cells[g][k].length === 1 && groups.cells[g][k][0] === cell));
    if (only !== undefined) {
      if (hardest) return hardest;
      return { kind: only === 0 ? 'one-colour' : 'one-line', price: 0 };
    }
    const step = nextStep(bd, s, groups);
    if (!step) return null;
    apply(bd, s, step);
    if (step.cell !== undefined) forced.set(step.cell, step.kind);
    else if (!hardest || step.cost > hardest.price) hardest = { kind: step.kind, price: Math.round(step.cost * 100) / 100 };
  }
}
