// What each thing the player worked out cost them: replays a run (public/js/plays.js records it move by move, with the cells of every drag,
// undo and hint) and reads the DEDUCTIONS the player ended up making, crosses and cats, against the difficulty model of tools/human.mjs.
// Pure: no files, no clock, never throws. The model is only the dictionary of deductions and their prices: what counts is what THIS player
// showed (`known`), never the path the model would have taken.
import { modelBoard, freshState, groupsOf, nextStep, allSteps, apply, place, modelSolution } from './human.mjs';

export const WHY_VERSION = 3; // what a stored `why` says it is: a run is worked out again when the way of reading it changes
export const MAX_N = 10; // the model's look at sets is exponential in the size; the game only has up to 10x10 anyway
const MAX_MOVES = 600;
const BURST_GAP = 2500; // ms between two crosses that are still one deduction
const HAND_MS = 1500; // what a cross that only tidies up costs the hand: only the time over it is thinking
const RECENT = 6; // findings whose leftover cells a late cross still belongs to
const BUDGET = 400; // looks at the board one run may cost (a call of nextStep is 1, one of allSteps 4): a request never holds the server for long
const WHATS = 'xcrmhauz';

class OverBudget extends Error {}

/** { n, regions, moves } is enough; false when the board or a move is not what a record carries. */
function sane(run) {
  if (!run || typeof run !== 'object' || run.resumed || run.cut) return false;
  const { n, regions, moves } = run;
  if (!Number.isInteger(n) || n < 3 || n > MAX_N || typeof regions !== 'string' || regions.length !== n * n) return false;
  for (let i = 0; i < regions.length; i++) { const c = regions.charCodeAt(i) - 97; if (c < 0 || c >= n) return false; }
  if (!Array.isArray(moves) || moves.length > MAX_MOVES) return false;
  let prev = 0;
  for (const m of moves) {
    if (!Array.isArray(m) || (m.length !== 4 && m.length !== 5) || !Number.isFinite(m[0]) || m[0] < prev || !Number.isInteger(m[1]) || m[1] < -1 || m[1] >= n * n
      || typeof m[2] !== 'string' || !WHATS.includes(m[2]) || !Number.isInteger(m[3])) return false;
    if (m.length === 5 && (!Array.isArray(m[4]) || m[4].length > n * n || m[4].some((c) => !Number.isInteger(c) || c < 0 || c >= n * n * 4))) return false;
    prev = m[0];
  }
  return true;
}

const clone = (s) => ({ open: s.open.slice(), done: s.done.map((d) => d.slice()) });
const round2 = (x) => Math.round(x * 100) / 100;

/**
 * The findings of a run, in order: [{ by: 'x'|'c', kind, price, wait, pause, first, hinted, cats, cells }].
 *   by      the finding ended in crosses (x) or in a cat (c)
 *   kind    the deduction (tools/human.mjs: one-colour, one-line, line, line-one-colour, room-colour, room-line, setK, setsK)
 *   price   what the model expects it to cost, without the empty-board factor (the most expensive step the finding needed)
 *   wait    ms from the last move of the previous finding (or the start, or a restart of the clock) to the first move of this one, with the
 *           hand time of tidying moves left out; pause the longest single gap inside it
 *   first   nothing found yet and the board empty (which also includes looking at a new board)
 *   hinted  a hint was asked for or applied inside the wait; cats the cats on the board; cells the crosses it ended with (0 for a cat)
 * It stops, keeping what came before, at a move that cannot be read (a drag, undo or hint of a record without codes) or when the run is too
 * costly to read. Resumed and cut runs, runs without their board, boards over 10x10 and boards the model cannot solve give [].
 */
export function reasonsOf(run) {
  const out = [];
  try { if (sane(run)) read(run, out); } catch { /* what is in `out` stands: it never throws */ }
  return out;
}

function read(run, out) {
  const { n, moves } = run;
  const N = n * n;
  const bd = modelBoard(n, run.regions);
  const solution = modelSolution(n, run.regions);
  if (!solution) return;
  const sol = new Set(solution);
  const full = bd.of.map(() => Array.from({ length: n }, () => [])); // every cell of a colour, row or column
  for (let i = 0; i < N; i++) bd.of.forEach((f, g) => full[g][f(i)].push(i));
  const known = freshState(bd); // only what this player has shown, and what a finding of theirs needed on the way
  const marks = new Uint8Array(N); // the player's marks (an automatic cross is no mark)
  const catKnown = new Map(); // a cat in `known`: its kind when only the model put it there (a cat with nothing to decide), null when the player did
  const shown = new Set(); // cats the player has put (putting one back is no finding)
  const recent = []; // the last crosses findings: { f, gone }
  const tidy = new Uint8Array(moves.length); // a move that only crossed what was already known
  let wrong = 0;
  let onBoard = 0;
  let cats = 0;
  let calls = 0;
  let clock = { t: 0, idx: -1 };

  const wrongOf = (cell, mark) => (mark === 1 && sol.has(cell)) || (mark === 2 && !sol.has(cell));
  const setMark = (cell, mark) => {
    if (mark === 3) mark = 0;
    const prev = marks[cell];
    if (prev === mark) return;
    if (prev) onBoard--;
    if (prev === 2) cats--;
    if (wrongOf(cell, prev)) wrong--;
    marks[cell] = mark;
    if (mark) onBoard++;
    if (mark === 2) cats++;
    if (wrongOf(cell, mark)) { wrong++; return; }
    if (mark === 1) known.open[cell] = 0;
    else if (mark === 2) {
      if (!catKnown.has(cell)) place(bd, known, cell);
      catKnown.set(cell, null);
      shown.add(cell);
    }
  };
  const looks = (cost = 1) => { calls += cost; if (calls > BUDGET) throw new OverBudget(); };

  /** The cells a move changed and what they became: [[cell, mark]...]. */
  const changes = (m) => {
    const [, cell, what, , codes] = m;
    if (codes) return codes.map((c) => [c >> 2, c & 3]);
    return [[cell, what === 'x' ? 1 : what === 'c' ? 2 : 0]];
  };

  /** ms of wait and the longest gap, from the clock to move `first`: a gap that ends in a tidying move only counts what is over the hand time. */
  const waitTo = (first) => {
    let prev = clock.t;
    let wait = 0;
    let pause = 0;
    for (let k = clock.idx + 1; k <= first; k++) {
      const gap = moves[k][0] - prev;
      const adj = tidy[k] && k < first ? Math.max(0, gap - HAND_MS) : gap;
      wait += adj;
      pause = Math.max(pause, adj);
      prev = moves[k][0];
    }
    return { wait, pause };
  };
  const hintIn = (last) => { for (let k = clock.idx + 1; k <= last; k++) if (moves[k][2] === 'h' || moves[k][2] === 'a') return true; return false; };

  /**
   * The steps the player did in their head to get from `known` to a state where `reached` holds: the cheapest step first, every time, then
   * every step the result does not stand on is dropped (each step stands on the ones that closed cells of the groups it was made from).
   * `roots(closer, end)` gives the steps that closed what was asked for. Returns the steps that are left, or null.
   */
  const chain = (reached, roots) => {
    const s = clone(known);
    const steps = [];
    const closer = new Int16Array(N).fill(-1);
    while (!reached(s)) {
      looks();
      const st = nextStep(bd, s);
      if (!st || steps.length > N + n) return null;
      const before = s.open.slice();
      apply(bd, s, st);
      st.closed = [];
      for (let c = 0; c < N; c++) if (before[c] && !s.open[c]) { closer[c] = steps.length; st.closed.push(c); }
      steps.push(st);
    }
    const need = new Uint8Array(steps.length);
    for (const r of roots(closer, s)) if (r >= 0) need[r] = 1;
    for (let j = steps.length - 1; j >= 0; j--) {
      if (!need[j]) continue;
      for (const [g, k] of steps[j].deps) for (const c of full[g][k]) if (closer[c] >= 0 && closer[c] < j) need[closer[c]] = 1;
    }
    return steps.filter((_, j) => need[j]);
  };
  const hardest = (steps) => steps.reduce((a, st) => (st.cost > a.cost ? st : a), steps[0]);
  /** What a chain makes known: every step but the last one (`except`) in full. */
  const learn = (steps, except) => {
    for (const st of steps) {
      if (st === except) continue;
      apply(bd, known, st);
      if (st.cell !== undefined) catKnown.set(st.cell, st.kind);
    }
  };
  /** The group (colour 0, row 1, column 2) in which `cell` is the only open cell of a state, or -1. */
  const singleIn = (s, cell) => {
    const { cells, left } = groupsOf(bd, s);
    for (let g = 0; g < 3; g++) {
      const k = bd.of[g](cell);
      if (left[g].includes(k) && cells[g][k].length === 1 && cells[g][k][0] === cell) return g;
    }
    return -1;
  };

  /** The deduction behind crosses on `B` (all right, none known): one step that holds all of them (the tightest, the cheaper), or the steps they needed. */
  const crossing = (B) => {
    looks(4);
    let best = null;
    const groups = groupsOf(bd, known);
    const offers = allSteps(bd, known, groups);
    if (!groups.dead) { // a cat with nothing to decide that the player has not put yet: the cells around it are out, for free
      groups.left.forEach((ks, g) => ks.forEach((k) => {
        if (groups.cells[g][k].length !== 1) return;
        const c = groups.cells[g][k][0];
        const gone = [];
        for (let j = 0; j < N; j++) if (known.open[j] && bd.sees(c, j)) gone.push(j);
        if (gone.length) offers.push({ kind: g === 0 ? 'one-colour' : 'one-line', cost: 0, gone, deps: [[g, k]] });
      }));
    }
    for (const st of offers) {
      const g = new Set(st.gone);
      if (!B.every((b) => g.has(b))) continue;
      if (!best || g.size < best.g.size || (g.size === best.g.size && st.cost < best.st.cost)) best = { st, g };
    }
    // a burst that is all of what a step eliminates says which step it was; a lone cross or two of it could be a cheaper way of seeing it
    if (best && (best.g.size === B.length || best.st.cost === 0)) return { kind: best.st.kind, price: best.st.cost, gone: best.g };
    const steps = chain((s) => B.every((b) => !s.open[b]), (closer) => B.map((b) => closer[b]));
    const top = steps && steps.length ? hardest(steps) : null;
    if (best && (!top || best.st.cost <= top.cost)) return { kind: best.st.kind, price: best.st.cost, gone: best.g };
    if (!top) return null;
    const last = steps[steps.length - 1];
    learn(steps, last);
    return { kind: top.kind, price: top.cost, gone: new Set(last.gone || last.closed) };
  };

  /** The deduction behind a cat on `X` (right): already the only choice in `known`, or the steps it needed. */
  const placing = (X) => {
    if (catKnown.has(X)) return { kind: catKnown.get(X) || 'one-colour', price: 0 };
    const g0 = singleIn(known, X);
    if (g0 >= 0) return { kind: g0 === 0 ? 'one-colour' : 'one-line', price: 0 };
    const steps = chain((s) => singleIn(s, X) >= 0, (closer, end) => {
      let best = null;
      for (let g = 0; g < 3; g++) {
        const k = bd.of[g](X);
        const { cells, left } = groupsOf(bd, end);
        if (!left[g].includes(k) || cells[g][k].length !== 1) continue;
        const r = full[g][k].map((c) => closer[c]).filter((c) => c >= 0);
        if (!best || new Set(r).size < new Set(best).size) best = r; // the colour first, then whichever needs fewer steps
      }
      return best || [];
    });
    if (!steps) return null;
    learn(steps, null);
    if (!steps.length) return { kind: 'one-colour', price: 0 };
    const top = hardest(steps);
    return { kind: top.kind, price: top.cost };
  };

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const [t, cell, what, count, codes] = m;
    if (((what === 'x' || what === 'r') && count > 1 && !codes) || ((what === 'u' || what === 'a') && !codes)) break; // an old record: what changed is not there
    const before = wrong;
    if (what === 'z') {
      marks.fill(0); wrong = 0; onBoard = 0; cats = 0;
      clock = { t, idx: i };
    } else if (what === 'm') { // calm mode: the game crosses that cell at once
      if (!sol.has(cell)) setMark(cell, 1);
      clock = { t, idx: i };
    } else if (what === 'u' || what === 'a' || what === 'r') {
      for (const [c, mark] of changes(m)) setMark(c, mark);
    } else if (what === 'x') {
      const ch = changes(m).filter(([, mark]) => mark === 1);
      for (const [c, mark] of changes(m)) if (mark !== 1) setMark(c, mark);
      const rightOnly = wrong === 0 && ch.every(([c]) => !sol.has(c));
      const unknown = rightOnly ? ch.map(([c]) => c).filter((c) => known.open[c]) : [];
      if (!unknown.length) {
        if (rightOnly && ch.length) tidy[i] = 1;
        for (const [c] of ch) setMark(c, 1);
      } else {
        const fresh = [];
        for (const c of unknown) {
          const r = recent.findLast((x) => x.gone.has(c));
          if (r) r.f.cells++; else fresh.push(c);
        }
        let last = i;
        const marking = ch.map(([c]) => c);
        const f = { by: 'x', kind: '', price: 0, wait: 0, pause: 0, first: false, hinted: false, cats: 0, cells: 0 };
        if (fresh.length) { // one burst: crosses on, until a cat, anything else, or a pause
          for (let j = i + 1; j < moves.length; j++) {
            const mj = moves[j];
            if (mj[2] !== 'x' || mj[0] - moves[j - 1][0] > BURST_GAP || (mj[3] > 1 && !mj[4])) break;
            const cj = changes(mj);
            if (cj.some(([c, mark]) => mark !== 1 || sol.has(c))) break;
            for (const [c] of cj) {
              marking.push(c);
              if (!known.open[c] || fresh.includes(c)) continue;
              const r = recent.findLast((x) => x.gone.has(c));
              if (r) r.f.cells++; else fresh.push(c);
            }
            last = j;
          }
          const why = crossing(fresh);
          if (why) {
            const w = waitTo(i);
            Object.assign(f, { kind: why.kind, price: round2(why.price), wait: w.wait, pause: w.pause, first: out.length === 0 && onBoard === 0, hinted: hintIn(last), cats, cells: fresh.length });
            out.push(f);
            recent.push({ f, gone: why.gone });
            if (recent.length > RECENT) recent.shift();
          }
        }
        for (const c of marking) setMark(c, 1);
        clock = { t: moves[last][0], idx: last };
        i = last;
      }
    } else if (what === 'c') {
      if (wrong || !sol.has(cell) || shown.has(cell)) setMark(cell, 2);
      else {
        const first = out.length === 0 && onBoard === 0;
        const catsBefore = cats;
        const why = placing(cell);
        if (why) {
          const w = waitTo(i);
          out.push({ by: 'c', kind: why.kind, price: round2(why.price), wait: w.wait, pause: w.pause, first, hinted: hintIn(i), cats: catsBefore, cells: 0 });
        }
        setMark(cell, 2);
        clock = { t, idx: i };
      }
    }
    if (before > 0 && wrong === 0) clock = { t: moves[i][0], idx: i }; // nothing false is left on the board: the next finding counts again
  }
}
