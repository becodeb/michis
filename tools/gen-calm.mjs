// Level pack of the calm mode: node tools/gen-calm.mjs   (deterministic, about two minutes; writes public/levels/calm.json;
// it skips the boards of the other packs, so the shipped file came before tools/gen-curve.mjs, with the endless files of 1652cfa:
// run today it would give another file, and people have played this one). So changes to the shipped file are made in place:
//   node tools/gen-calm.mjs patch   replaces the levels up to 100 that open with no cat in sight (owner 2026-12-27: one person lost level
//                                   47 six times running; "this colour only fits in this line" is not asked before the first cat)
//                                   with boards of the same stage, nearest effort, in no pack and in no calm.json that was ever out.
//                                   Ids, order and every other line stay byte for byte.
// The normal grade only knows the hardest technique. Here what counts is how much there is to see at each step, with the crosses
// drawn by the game: a colour with one place left, then a row or column with one place left, then a colour that only fits in one
// line, and near the end two colours that share two lines. Nothing here ever needs trying a cat "to see what happens" (T5).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatePool } from './gen-levels.mjs';
import { regionIndices } from './solver.mjs';
import { transformLevel } from '../public/js/sequence.js';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'levels');

/**
 * Stages in order. `kind`: the hardest thing a level asks for:
 *   color   only "this colour has one place left"
 *   line    also "this row or column has one place left"
 *   fit     also "this colour only fits in this line" (`times`: how often, min and max)
 *   pair    also "these two colours take these two lines" (`pairs`: how often, once by default)
 * Owner 2026-12-25: the first pack stayed flat for long stretches (levels 26 to 60 and 191 to 230 were nearly alike); this one brings
 * each idea sooner and goes further, and still rests every fifth level.
 */
export const STAGES = [
  { n: 4, kind: 'color', count: 4 },
  { n: 5, kind: 'color', count: 11 },
  { n: 5, kind: 'line', count: 10 }, // up to here (level 25) as in the first pack
  { n: 6, kind: 'color', count: 6 },
  { n: 6, kind: 'line', count: 12 },
  { n: 5, kind: 'fit', times: [1, 1], count: 8 }, // a new idea always starts on a smaller board
  { n: 6, kind: 'fit', times: [1, 1], count: 14 },
  { n: 7, kind: 'line', count: 10 },
  { n: 7, kind: 'fit', times: [1, 1], count: 20 },
  { n: 6, kind: 'fit', times: [2, 3], count: 10 },
  { n: 7, kind: 'fit', times: [2, 3], count: 20 },
  { n: 6, kind: 'pair', count: 10 },
  { n: 8, kind: 'line', count: 10 },
  { n: 8, kind: 'fit', times: [1, 1], count: 20 },
  { n: 7, kind: 'pair', count: 20 },
  { n: 8, kind: 'fit', times: [2, 4], count: 35 },
  { n: 8, kind: 'pair', count: 40 },
  { n: 8, kind: 'pair', pairs: [2, 3], count: 40 },
];
/** Every fifth level of a `fit` or `pair` stage is a breather: a `line` board of the same size. */
export const BREATHER = 5;

const COST = { color: 1, line: 2, fit: 4, pair: 8 };
/** Up to this level every board opens with a cat in sight (`study().sight`): the new idea comes after the first cat, not instead of it. */
export const SIGHT_UNTIL = 100;
/** The boards made for each size: [n, how many, most single-cell colours] (see generatePool). */
const POOLS = [[4, 60, 3], [5, 1500, 2], [6, 2500, 2], [7, 4000, 2], [8, 6000, 2]];

/**
 * Solves the way a patient player does, always taking the easiest thing in sight. Returns null when that is not enough, else
 * { kind, fits, pairs, effort, sight }: `sight` is whether the board opens with a cat in sight (a colour, row or column with one place left); effort adds up the steps, and one of several easy moves in sight costs less than the only one.
 */
export function study(n, regions) {
  const N = n * n;
  const reg = regionIndices(n, regions);
  const open = new Uint8Array(N).fill(1);
  // the three ways to group the cells: by colour, by row, by column
  const groupOf = [(i) => reg[i], (i) => (i / n) | 0, (i) => i % n];
  const done = groupOf.map(() => new Uint8Array(n));
  const count = { color: 0, line: 0, fit: 0, pair: 0 };
  let effort = 0;
  const cellsOf = (g, k) => { const out = []; for (let i = 0; i < N; i++) if (open[i] && groupOf[g](i) === k) out.push(i); return out; };
  const place = (i) => {
    groupOf.forEach((f, g) => { done[g][f(i)] = 1; });
    for (let j = 0; j < N; j++) {
      if (groupOf.some((f) => f(j) === f(i)) || (Math.abs(((j / n) | 0) - ((i / n) | 0)) <= 1 && Math.abs((j % n) - (i % n)) <= 1)) open[j] = 0;
    }
  };
  /** Sets of `size` unfinished groups of kind `a` that only live in `size` groups of kind `b`: nothing else fits in those. */
  const confine = (a, b, size) => {
    const left = [...Array(n).keys()].filter((k) => !done[a][k]);
    const homes = new Map(left.map((k) => [k, new Set(cellsOf(a, k).map(groupOf[b]))]));
    const sets = size === 1 ? left.map((k) => [k]) : left.flatMap((k, x) => left.slice(x + 1).map((m) => [k, m]));
    for (const set of sets) {
      const lines = new Set(set.flatMap((k) => [...homes.get(k)]));
      if (lines.size !== size) continue;
      let any = false;
      for (let j = 0; j < N; j++) if (open[j] && lines.has(groupOf[b](j)) && !set.includes(groupOf[a](j))) { open[j] = 0; any = true; }
      if (any) return true;
    }
    return false;
  };
  const TURNS = [[0, 1], [0, 2], [1, 0], [2, 0]];
  let sight = null;
  for (let cats = 0; cats < n;) {
    const singles = groupOf.map((_, g) => [...Array(n).keys()].filter((k) => !done[g][k]).map((k) => cellsOf(g, k)));
    if (singles.some((s) => s.some((c) => !c.length))) return null;
    const colors = singles[0].filter((c) => c.length === 1);
    const lines = [...singles[1], ...singles[2]].filter((c) => c.length === 1);
    const from = colors.length ? colors : lines;
    sight ??= from.length > 0;
    if (from.length) {
      const kind = colors.length ? 'color' : 'line';
      count[kind]++;
      effort += COST[kind] / Math.sqrt(from.length);
      place(from[0][0]);
      cats++;
    } else if (TURNS.some(([a, b]) => confine(a, b, 1))) { count.fit++; effort += COST.fit; } else if (TURNS.some(([a, b]) => confine(a, b, 2))) { count.pair++; effort += COST.pair; } else return null;
  }
  const kind = ['pair', 'fit', 'line', 'color'].find((k) => count[k]);
  return { kind, fits: count.fit, pairs: count.pair, effort: Math.round(effort * 100) / 100, sight };
}

/** The same board turned or mirrored, or with its letters in another order, is the same board. */
export function canonical(level) {
  const key = (regions) => { const m = new Map(); return [...regions].map((c) => { if (!m.has(c)) m.set(c, String.fromCharCode(97 + m.size)); return m.get(c); }).join(''); };
  return [level, ...[0, 1, 2, 3, 4, 5, 6].map((op) => transformLevel(level, op))].map((l) => key(l.regions)).sort()[0];
}

const fits = (stage, l, sight = false) => l.kind === stage.kind && (!sight || l.sight)
  && (!stage.times || (l.fits >= stage.times[0] && l.fits <= stage.times[1]))
  && (stage.kind !== 'pair' || (l.pairs >= (stage.pairs || [1, 1])[0] && l.pairs <= (stage.pairs || [1, 1])[1] && l.fits <= 4));

/** k boards spread from the easiest up to 85% of the sorted list, so a stage climbs without its few extreme boards. */
function climb(list, k, taken) {
  const free = list.filter((l) => !taken.has(l)).sort((a, b) => a.effort - b.effort || (a.regions < b.regions ? -1 : 1));
  const top = Math.max(k, Math.floor(free.length * 0.85));
  if (free.length < k) throw new Error(`pool too small: need ${k}, have ${free.length}`);
  const out = Array.from({ length: k }, (_, j) => free[k === 1 ? 0 : Math.round((j * (top - 1)) / (k - 1))]);
  out.forEach((l) => taken.add(l));
  return out;
}

/** The boards of the other packs, which are never used again (their own files are never rewritten here), as canonical keys. */
const otherPacks = () => readdirSync(OUT_DIR).filter((f) => /^(campaign|daily|endless-\d+)\.json$/.test(f))
  .flatMap((f) => JSON.parse(readFileSync(join(OUT_DIR, f), 'utf8')).levels.map(canonical));

/** The boards of size `n` that can be solved step by step and are not in `seen` (which grows with the ones taken), with what `study` says about each. */
function pool([n, count, single], seen) {
  const out = [];
  for (const l of generatePool(n, count, 7000 + n, single)) {
    const key = canonical(l);
    const s = seen.has(key) ? null : study(n, l.regions);
    if (!s) continue;
    seen.add(key);
    out.push({ ...l, ...s });
  }
  return out;
}

function build() {
  const seen = new Set(otherPacks());
  const pools = {};
  for (const spec of POOLS) {
    pools[spec[0]] = pool(spec, seen);
    console.log(`${spec[0]}x${spec[0]}: ${pools[spec[0]].length} boards`);
  }
  const taken = new Set();
  const levels = [];
  for (const stage of STAGES) {
    const rests = stage.kind === 'fit' || stage.kind === 'pair' ? Math.floor(stage.count / BREATHER) : 0;
    const sight = levels.length < SIGHT_UNTIL;
    const main = climb(pools[stage.n].filter((l) => fits(stage, l, sight)), stage.count - rests, taken);
    const easy = rests ? climb(pools[stage.n].filter((l) => l.kind === 'line' && (!sight || l.sight)), rests, taken) : [];
    const part = Array.from({ length: stage.count }, (_, j) => (rests && (j + 1) % BREATHER === 0 ? easy.shift() : main.shift()));
    console.log(`${levels.length + 1}-${levels.length + stage.count}  ${stage.n}x${stage.n} ${stage.kind}  effort ${part[0].effort} to ${part[part.length - 1].effort}`);
    levels.push(...part);
  }
  const rows = levels.map((l, i) => JSON.stringify({ id: `t${String(i + 1).padStart(3, '0')}`, n: l.n, regions: l.regions, solution: l.solution, difficulty: l.effort }));
  writeFileSync(join(OUT_DIR, 'calm.json'), `{"version":1,"levels":[\n${rows.join(',\n')}\n]}\n`);
}

/** The stage of level `num` (1-based) and whether it is one of its breathers: what a replacement has to be. */
export function stageOf(num) {
  let at = 0;
  for (const stage of STAGES) {
    if (num <= at + stage.count) return { stage, rest: ['fit', 'pair'].includes(stage.kind) && (num - at) % BREATHER === 0 };
    at += stage.count;
  }
  throw new Error(`no stage for level ${num}`);
}

/**
 * The levels up to SIGHT_UNTIL that open with no cat in sight, replaced in place. Rows are the lines of the file, so every other line
 * stays byte for byte. A replacement is in no other pack (`other`), in no calm.json that was out (`ever`) and not in the file already.
 */
export function patch(text, ever, other = otherPacks()) {
  const lines = text.split('\n');
  const rows = lines.slice(1, -2); // the levels, between the header and `]}` and the empty line after it
  const levels = rows.map((r) => JSON.parse(r.replace(/,$/, '')));
  const seen = new Set([...other, ...ever, ...levels.map(canonical)]);
  const bad = levels.map((l, i) => i < SIGHT_UNTIL && !study(l.n, l.regions).sight ? i : -1).filter((i) => i >= 0);
  const pools = {};
  const done = [];
  for (const i of bad) {
    const { stage, rest } = stageOf(i + 1);
    const want = { ...stage, kind: rest ? 'line' : stage.kind, times: rest ? undefined : stage.times };
    const spec = POOLS.find(([n]) => n === stage.n);
    pools[stage.n] ||= pool(spec, new Set(seen));
    const free = pools[stage.n].filter((l) => !seen.has(canonical(l)) && l.sight && fits(want, l, true));
    if (!free.length) throw new Error(`no board for level ${i + 1}`);
    const old = levels[i].difficulty;
    free.sort((a, b) => Math.abs(a.effort - old) - Math.abs(b.effort - old) || (a.regions < b.regions ? -1 : 1));
    const l = free[0];
    seen.add(canonical(l));
    const row = JSON.stringify({ id: levels[i].id, n: l.n, regions: l.regions, solution: l.solution, difficulty: l.effort });
    rows[i] = row + (rows[i].endsWith(',') ? ',' : '');
    done.push({ level: i + 1, was: old, now: l.effort });
  }
  return { text: [lines[0], ...rows, ...lines.slice(1 + rows.length)].join('\n'), done };
}

/** The boards of the calm.json of every commit that was out (`git show`), as canonical keys. */
const everOut = () => ['cef7e90'].flatMap((c) => JSON.parse(execFileSync('git', ['show', `${c}:public/levels/calm.json`], { cwd: OUT_DIR, encoding: 'utf8', maxBuffer: 64 << 20 })).levels.map(canonical));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'patch') {
    const file = join(OUT_DIR, 'calm.json');
    const { text, done } = patch(readFileSync(file, 'utf8'), everOut());
    writeFileSync(file, text);
    for (const d of done) console.log(`level ${d.level}: effort ${d.was} -> ${d.now}`);
    console.log(`${done.length} levels replaced`);
  } else build();
}
