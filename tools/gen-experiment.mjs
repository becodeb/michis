// The timing experiment: node tools/gen-experiment.mjs   (deterministic; CURVE_POOL=/path/cache.json keeps the generated pools between runs)
// Why (owner 2026-12-28): difficulty should be proportional to solving time, and both players offered to be the test subjects ("give us levels
// of any difficulty, forget the order until you find out what it depends on"). With the 97 clean levels of the curve the estimate orders
// levels only fairly, "very hard" is no slower than "hard", and in played boards the features travel together, so they cannot be told apart.
// So 60 levels of each player are a designed experiment, on the SAME boards for both: levels 121 to 180 (the owner) and 331 to 390 (the other
// player). Nothing else in the packs changes. The design:
//   48 boards = 3 sizes (8, 9, 10) x 4 bands of the dearest elimination (`worst` of humanEffort: A above 0 up to 0.5, B 1.2 to 2, C 3.3 to 4.5,
//   D 5.5 to 7) x 2 of the rest (`rest`: lowest / highest quarter of the candidates of that size and band) x 2 of the alternatives (how many
//   eliminations cost at most ALT_SLACK more than the chosen one at the dearest moment, the chosen one included: few / many, the ends that
//   exist inside that cell). A cell with too few candidates is widened the least needed, and it is reported.
//   12 repeats per player: one board of every size x band comes back to the same player at least REPEAT_GAP levels later, through another symmetry,
//   so the spread of one board with itself (chance) can be told from the spread between boards.
//   a board always goes through different symmetries for the two players and for its repeat, so every `regions` string stays unique.
//   the order is seeded and different for each player, balanced: in every run of RUN levels the three sizes and the four bands are mixed, never
//   more than two C or D in a row, never the same size four times running, and the block opens with an easy level (band A, size 8).
//   no `hard` mark (a label would change how people play); `difficulty` stays the expected seconds of humanEffort; ids stay positional.
// Candidates are boards nobody can have played: not in daily or calm, nor in any shipped pack (SHIPPED, whole packs, at any number).
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sources, shipped, SHIPPED } from './gen-curve.mjs';
import { canonical } from './gen-calm.mjs';
import { humanEffort, modelBoard, freshState, nextStep, apply, allSteps } from './human.mjs';
import { transformLevel } from '../public/js/sequence.js';

const DIR = new URL('../public/levels/', import.meta.url);
export const BLOCKS = { a: 121, b: 331 }; // first level number of the block of each player
export const COUNT = 60;
export const SIZES = [8, 9, 10];
export const BANDS = { A: [0.01, 0.5], B: [1.2, 2], C: [3.3, 4.5], D: [5.5, 7] };
export const ALT_SLACK = 1; // an elimination is an alternative when it costs at most this much more than the chosen one
export const REPEAT_GAP = 25;
export const RUN = 12;
export const CHAPTER = 250; // levels of a pack file
export const FIRST_ENDLESS = 61; // level number of e0001

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffled = (xs, rnd) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const bandOf = (worst) => Object.entries(BANDS).find(([, [lo, hi]]) => worst >= lo && worst <= hi)?.[0] ?? null;

/** humanEffort plus `alts`: at the dearest moment, how many eliminations in sight cost at most ALT_SLACK more than the one the model takes (that one counts). Null when the model cannot solve the board. */
export function featuresOf(n, regions) {
  const e = humanEffort(n, regions);
  if (!e) return null;
  const bd = modelBoard(n, regions);
  const s = freshState(bd);
  let top = 0;
  let alts = 0;
  for (let cats = 0; cats < n;) {
    const step = nextStep(bd, s);
    if (!step) return null;
    if (step.cell === undefined) {
      const cost = step.cost * (cats ? 1 : 1.3); // the same empty-board factor as humanEffort
      if (cost > top) { top = cost; alts = allSteps(bd, s).filter((x) => x.cost <= step.cost + ALT_SLACK).length; }
    }
    if (apply(bd, s, step)) cats++;
  }
  return { ...e, alts };
}

/**
 * The 48 cells: for every size and band the candidates sorted by rest give two groups (the lowest and the highest quarter), and inside each
 * the board with the fewest and the one with the most alternatives. `cands`: [{ n, key, worst, rest, alts, ... }]. A group is widened (by a
 * twentieth of the candidates at a time) until it has two boards with at least MIN_SPREAD alternatives between them; every widening is in `notes`.
 */
export const MIN_SPREAD = 2;
export function pickCells(cands, rnd) {
  const cells = [];
  const notes = [];
  for (const n of SIZES) {
    for (const band of Object.keys(BANDS)) {
      const S = cands.filter((c) => c.n === n && bandOf(c.worst) === band).sort((x, y) => x.rest - y.rest || (x.key < y.key ? -1 : 1));
      const median = S.map((c) => c.worst).sort((x, y) => x - y)[S.length >> 1];
      const quarter = Math.ceil(S.length / 4);
      const step = Math.max(1, Math.ceil(S.length / 20));
      const taken = new Set(); // the low group is chosen first: the high one may not take its boards when it has to widen that far
      for (const rest of ['low', 'high']) {
        // widen the group the least that gives two boards with MIN_SPREAD alternatives apart (up to twice the quarter; beyond it one apart is
        // enough, so that the group still is "the low rest" or "the high rest")
        let size = quarter;
        let group = null;
        for (; !group && size <= S.length; size += step) {
          const g = (rest === 'low' ? S.slice(0, size) : S.slice(S.length - size)).filter((c) => !taken.has(c.key));
          const a = g.map((c) => c.alts);
          if (a.length > 1 && Math.max(...a) - Math.min(...a) >= (size <= 2 * quarter ? MIN_SPREAD : 1)) group = g;
        }
        if (!group) throw new Error(`no cell for ${n}${band} rest ${rest}: ${S.length} candidates`);
        size -= step;
        const spread = Math.max(...group.map((c) => c.alts)) - Math.min(...group.map((c) => c.alts));
        if (size > quarter || spread < MIN_SPREAD) notes.push(`${n}${band} rest ${rest}: ${size > quarter ? `widened from ${quarter} to ${size} of ${S.length} candidates` : `quarter of ${S.length}`}${spread < MIN_SPREAD ? `, alternatives only ${spread} apart` : ''}`);
        // the ends of the alternatives inside the group, as two boards that are as alike as can be in rest and in worst (so only the alternatives differ)
        const alts = group.map((c) => c.alts);
        const few = group.filter((c) => c.alts === Math.min(...alts));
        const many = group.filter((c) => c.alts === Math.max(...alts));
        const [lo, hi] = BANDS[band];
        const span = Math.max(0.5, Math.max(...group.map((c) => c.rest)) - Math.min(...group.map((c) => c.rest)));
        const pairs = few.flatMap((f) => many.map((m) => ({ f, m, d: Math.abs(f.rest - m.rest) / span + Math.abs(f.worst - m.worst) / (hi - lo) + (Math.abs(f.worst - median) + Math.abs(m.worst - median)) / (hi - lo) / 4 })));
        pairs.sort((x, y) => x.d - y.d || (x.f.key + x.m.key < y.f.key + y.m.key ? -1 : 1));
        const { f, m } = pairs[Math.min(pairs.length - 1, (rnd() * Math.min(2, pairs.length)) | 0)];
        for (const [alt, c] of [['few', f], ['many', m]]) { taken.add(c.key); cells.push({ ...c, size: n, band, restCell: rest, altCell: alt, pool: S.length, group: group.length }); }
      }
    }
  }
  return { cells, notes };
}

/** Boards nobody can have played, measured, in the bands: from the generated pools, minus daily, calm, the 20 that teach and every shipped pack at every number. */
export async function candidates() {
  const { seen, made } = await sources();
  const ban = new Set(seen);
  for (const [commit] of SHIPPED) for (const l of shipped(commit)) ban.add(canonical(l));
  const out = [];
  const once = new Set();
  for (const l of made.flat()) {
    if (!SIZES.includes(l.n)) continue;
    const key = canonical(l);
    if (ban.has(key) || once.has(key)) continue;
    once.add(key);
    const e = humanEffort(l.n, l.regions);
    if (!e || !bandOf(e.worst)) continue;
    out.push({ n: l.n, key, level: { n: l.n, regions: l.regions, solution: l.solution }, ...featuresOf(l.n, l.regions) });
  }
  return out;
}

/** The repeat of every size x band is one of its four cells, by a Latin square, so each cell comes back three times. */
export function repeatCells(cells) {
  const bands = Object.keys(BANDS);
  const key = (c) => `${c.size}${c.band}`;
  return new Set(SIZES.flatMap((n, si) => bands.map((b, bi) => cells.filter((c) => key(c) === `${n}${b}`)[(si + bi) % 4].key)));
}

const OPS = [-1, 0, 1, 2, 3, 4, 5, 6]; // -1: the board as it was generated
export const turn = (level, op) => (op < 0 ? level : transformLevel(level, op));

/**
 * The symmetry of every appearance: [[player a first, player b first], and for the repeats a second pair]. All of one board are different, so
 * its strings are, and the three features stay what they were (humanEffort breaks ties by the order of the board: the check is made).
 */
export function symmetries(cells, repeats, rnd) {
  const same = (x, y) => x.worst === y.worst && x.rest === y.rest && x.alts === y.alts;
  return new Map(cells.map((c) => {
    const want = repeats.has(c.key) ? 4 : 2;
    for (let tries = 0; ; tries++) {
      const ops = shuffled(OPS, rnd).slice(0, want);
      const boards = ops.map((op) => turn(c.level, op));
      if (new Set(boards.map((b) => b.regions)).size < want) continue;
      if (boards.every((b) => same(featuresOf(b.n, b.regions), c))) return [c.key, ops];
      if (tries > 200) throw new Error(`no symmetry set for ${c.key}`);
    }
  }));
}

const BAND_ORDER = Object.keys(BANDS);
const heavy = (b) => b === 'C' || b === 'D';

/** Can `items[0..pos]` be the start of a block? The rules of the order of a player (the ones of a window are checked once it is full). */
function allowed(seq, item) {
  const p = seq.length;
  if (p === 0) return item.band === 'A' && item.size === 8 && !item.repeat;
  if (item.repeat && p - item.firstAt < REPEAT_GAP) return false;
  if (heavy(item.band) && p >= 2 && heavy(seq[p - 1].band) && heavy(seq[p - 2].band)) return false;
  if (p >= 3 && seq.slice(-3).every((x) => x.size === item.size)) return false;
  if (p >= RUN - 1) {
    const w = [...seq.slice(p - (RUN - 1)), item];
    if (new Set(w.map((x) => x.size)).size < SIZES.length || new Set(w.map((x) => x.band)).size < BAND_ORDER.length) return false;
  }
  return true;
}

/** The order of one player: 48 firsts and 12 repeats, a seeded depth-first search (restarted when it spends too long) over the rules of `allowed`. */
export function schedule(cells, repeats, rnd) {
  const firsts = cells.map((c) => ({ key: c.key, size: c.size, band: c.band, repeat: false, firstAt: -1 }));
  const back = cells.filter((c) => repeats.has(c.key)).map((c) => ({ key: c.key, size: c.size, band: c.band, repeat: true, firstAt: -1 }));
  for (let restart = 0; restart < 400; restart++) {
    const left = shuffled([...firsts, ...back], rnd);
    const seq = [];
    let budget = 30000;
    const first = new Map();
    const dfs = () => {
      if (!left.length) return true;
      if (budget-- <= 0) return false;
      const p = seq.length;
      const early = [...first].length; // repeat boards whose first is placed
      if (back.length - early > 0 && COUNT - REPEAT_GAP - p < back.length - [...first.keys()].length) return false; // their firsts must still fit in the first 35
      for (let i = 0; i < left.length; i++) {
        const item = left[i];
        const at = item.repeat ? first.get(item.key) : -1;
        if (item.repeat && at === undefined) continue;
        const cand = item.repeat ? { ...item, firstAt: at } : item;
        if (!allowed(seq, cand)) continue;
        left.splice(i, 1); seq.push(cand);
        const isFirstOfRepeat = !item.repeat && repeats.has(item.key);
        if (isFirstOfRepeat) first.set(item.key, p);
        if (dfs()) return true;
        if (isFirstOfRepeat) first.delete(item.key);
        seq.pop(); left.splice(i, 0, item);
        if (budget <= 0) return false;
      }
      return false;
    };
    if (dfs()) return seq.map((x) => ({ key: x.key, repeat: x.repeat }));
  }
  throw new Error('no order found for a player');
}

/** Everything the experiment is: [{ num, player, key, size, band, restCell, altCell, symmetry, repeatOf?, features, level }], 120 levels in the order of their numbers. */
export function design(cands, seed = 20261228) {
  const rnd = mulberry(seed);
  const { cells, notes } = pickCells(cands, rnd);
  const repeats = repeatCells(cells);
  const ops = symmetries(cells, repeats, rnd);
  const byKey = new Map(cells.map((c) => [c.key, c]));
  const levels = [];
  const used = new Map(); // board -> how many appearances already got a symmetry
  const take = (key, player) => { const k = `${key}/${player}`; const n = used.get(k) ?? 0; used.set(k, n + 1); return ops.get(key)[(player === 'b' ? 1 : 0) + 2 * n]; };
  for (const player of ['a', 'b']) {
    const order = schedule(cells, repeats, mulberry(seed + (player === 'a' ? 1 : 2)));
    const firstNum = new Map();
    order.forEach((item, i) => {
      const num = BLOCKS[player] + i;
      const c = byKey.get(item.key);
      const symmetry = take(item.key, player);
      const { level, ...rest } = c;
      levels.push({ num, player, key: c.key, size: c.size, band: c.band, restCell: c.restCell, altCell: c.altCell, symmetry, ...(item.repeat ? { repeatOf: firstNum.get(item.key) } : {}), features: { worst: c.worst, rest: c.rest, alts: c.alts, opening: c.opening, knots: c.knots, trick: c.trick, score: c.score }, level: turn(level, symmetry) });
      if (!item.repeat) firstNum.set(item.key, num);
    });
  }
  return { levels, notes, cells };
}

/** The row of a pack file, as gen-curve writes it (no `hard` mark). */
export const rowOf = (l) => JSON.stringify({ id: `e${String(l.num - FIRST_ENDLESS + 1).padStart(4, '0')}`, n: l.level.n, regions: l.level.regions, solution: l.level.solution, difficulty: humanEffort(l.level.n, l.level.regions).score });

/** Puts the rows of the experiment in the pack files, line by line: every other byte of them stays. */
function writePacks(levels) {
  const files = new Map();
  for (const l of levels) {
    const index = l.num - FIRST_ENDLESS;
    const file = `endless-${Math.floor(index / CHAPTER)}.json`;
    if (!files.has(file)) files.set(file, readFileSync(new URL(file, DIR), 'utf8').split('\n'));
    const lines = files.get(file);
    const at = 1 + (index % CHAPTER);
    lines[at] = rowOf(l) + (lines[at].endsWith(',') ? ',' : '');
  }
  for (const [file, lines] of files) writeFileSync(new URL(file, DIR), lines.join('\n'));
}

async function main() {
  const { levels, notes, cells } = design(await candidates());
  writePacks(levels);
  writeFileSync(new URL('experiment.json', import.meta.url), `${JSON.stringify({ version: 1, blocks: BLOCKS, count: COUNT, levels: levels.map(({ level, ...l }) => l) }, null, 1)}\n`);
  console.log('cell                      pool  worst   rest alts  score  trick   (rest cell, alternatives cell)');
  for (const c of cells) console.log(`${`${c.size}${c.band} ${c.restCell} ${c.altCell}`.padEnd(22)} ${String(c.pool).padStart(6)} ${String(c.worst).padStart(6)} ${String(c.rest).padStart(6)} ${String(c.alts).padStart(4)} ${String(c.score).padStart(6)}  ${c.trick}`);
  console.log(notes.length ? `cells widened: \n  ${notes.join('\n  ')}` : 'no cell had to be widened');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
