// Deterministic level generator. Usage: node tools/gen-levels.mjs [--seed 1]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countSolutions, logicalSolve, grade } from './solver.mjs';

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'levels');

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function randomSolution(n, rnd) {
  for (;;) {
    const cols = [];
    const used = new Set();
    const rec = (r) => {
      if (r === n) return true;
      const order = [...Array(n).keys()].sort(() => rnd() - 0.5);
      for (const c of order) {
        if (used.has(c) || (r > 0 && Math.abs(cols[r - 1] - c) <= 1)) continue;
        used.add(c);
        cols.push(c);
        if (rec(r + 1)) return true;
        cols.pop();
        used.delete(c);
      }
      return false;
    };
    if (rec(0)) return cols;
  }
}

/** Randomized multi-source flood fill from the cat cells with per-region growth weights. */
function growRegions(n, sol, rnd) {
  const reg = new Int8Array(n * n).fill(-1);
  const weight = [];
  const frontier = [];
  for (let g = 0; g < n; g++) {
    weight.push(0.25 + Math.pow(rnd(), 1.5) * 3);
    reg[g * n + sol[g]] = g;
  }
  // Region g starts at the cat of row g.
  const addFrontier = (g, i) => {
    const r = (i / n) | 0;
    const c = i % n;
    for (const [dr, dc] of DIRS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n && reg[rr * n + cc] < 0) frontier[g].push(rr * n + cc);
    }
  };
  for (let g = 0; g < n; g++) {
    frontier.push([]);
    addFrontier(g, g * n + sol[g]);
  }
  let left = n * n - n;
  while (left > 0) {
    let total = 0;
    for (let g = 0; g < n; g++) if (frontier[g].length) total += weight[g];
    let pick = rnd() * total;
    let g = 0;
    for (; g < n; g++) {
      if (!frontier[g].length) continue;
      pick -= weight[g];
      if (pick <= 0) break;
    }
    if (g === n) g = frontier.findIndex((f) => f.length);
    const f = frontier[g];
    const idx = (rnd() * f.length) | 0;
    const cell = f[idx];
    f[idx] = f[f.length - 1];
    f.pop();
    if (reg[cell] >= 0) continue;
    reg[cell] = g;
    left--;
    addFrontier(g, cell);
  }
  return reg;
}

function connectedWithout(n, reg, g, skip) {
  let start = -1;
  let total = 0;
  for (let i = 0; i < n * n; i++) {
    if (reg[i] === g && i !== skip) {
      total++;
      if (start < 0) start = i;
    }
  }
  if (total === 0) return false;
  const seen = new Uint8Array(n * n);
  const stack = [start];
  seen[start] = 1;
  let reached = 0;
  while (stack.length) {
    const i = stack.pop();
    reached++;
    const r = (i / n) | 0;
    const c = i % n;
    for (const [dr, dc] of DIRS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
      const j = rr * n + cc;
      if (!seen[j] && j !== skip && reg[j] === g) {
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return reached === total;
}

const toString = (reg) => String.fromCharCode(...Array.from(reg, (g) => 97 + g));

/** Hill-climbs the region layout towards a unique solution; returns null on failure. */
function makeUnique(n, sol, rnd, maxSteps) {
  const reg = growRegions(n, sol, rnd);
  const isCat = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) isCat[r * n + sol[r]] = 1;
  const LIMIT = 40;
  let cur = countSolutions(n, toString(reg), LIMIT);
  for (let step = 0; step < maxSteps && cur > 1; step++) {
    const i = (rnd() * n * n) | 0;
    if (isCat[i]) continue;
    const r = (i / n) | 0;
    const c = i % n;
    const options = [];
    for (const [dr, dc] of DIRS) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n && reg[rr * n + cc] !== reg[i]) options.push(reg[rr * n + cc]);
    }
    if (!options.length) continue;
    const from = reg[i];
    if (!connectedWithout(n, reg, from, i)) continue;
    reg[i] = options[(rnd() * options.length) | 0];
    const next = countSolutions(n, toString(reg), LIMIT);
    if (next <= cur) cur = next;
    else reg[i] = from;
  }
  return cur === 1 ? toString(reg) : null;
}

const MAX_SINGLETONS = (n) => (n === 5 ? 2 : 1);

function singletons(n, regions) {
  const cnt = {};
  for (const ch of regions) cnt[ch] = (cnt[ch] || 0) + 1;
  return Object.values(cnt).filter((v) => v === 1).length;
}

/** Generates a pool of unique, logically solvable boards of one size. */
function generatePool(n, target, rnd, maxMs) {
  const pool = [];
  const seen = new Set();
  const t0 = Date.now();
  let tries = 0;
  while (pool.length < target && Date.now() - t0 < maxMs) {
    tries++;
    const sol = randomSolution(n, rnd);
    const regions = makeUnique(n, sol, rnd, n * n * 40);
    if (!regions || seen.has(regions) || singletons(n, regions) > MAX_SINGLETONS(n)) continue;
    if (countSolutions(n, regions, 2) !== 1) continue;
    const res = logicalSolve(n, regions);
    if (!res.solved) continue;
    seen.add(regions);
    pool.push({ n, regions, solution: sol, difficulty: grade(res), maxTechnique: res.maxTechnique, steps: res.steps.length });
  }
  pool.sort((a, b) => a.difficulty - b.difficulty || (a.regions < b.regions ? -1 : 1));
  process.stderr.write(`  pool n=${n}: ${pool.length}/${target} from ${tries} tries in ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);
  return pool;
}

/** Picks `k` evenly spaced items from sorted[lo..hi) (fractions of the pool). */
function pickSpread(sorted, lo, hi, k, taken) {
  const a = Math.floor(lo * sorted.length);
  const b = Math.max(a + k, Math.floor(hi * sorted.length));
  const slice = sorted.slice(a, b).filter((x) => !taken.has(x));
  if (slice.length < k) throw new Error(`pool too small: need ${k}, have ${slice.length}`);
  const out = [];
  for (let j = 0; j < k; j++) out.push(slice[Math.round((j * (slice.length - 1)) / (k - 1))]);
  for (const x of out) taken.add(x);
  return out;
}

const CHAPTERS = [
  { n: 5, band: [0, 0.45] },
  { n: 6, band: [0, 0.5] },
  { n: 6, band: [0.5, 1] },
  { n: 7, band: [0, 0.5] },
  { n: 7, band: [0.5, 1] },
  { n: 8, band: [0, 0.5] },
  { n: 8, band: [0.5, 1] },
  { n: 9, band: [0, 0.5] },
  { n: 9, band: [0.5, 1] },
  { n: 10, band: [0.1, 1] },
];
const POOL_SIZE = { 5: 80, 6: 160, 7: 220, 8: 260, 9: 320, 10: 160 };
const DAILY_TAKE = { 7: 130, 8: 135, 9: 135 };

const round2 = (x) => Math.round(x * 100) / 100;
const toLevel = (id, l) => ({ id, n: l.n, regions: l.regions, solution: l.solution, difficulty: round2(l.difficulty) });

function writeJson(file, levels) {
  const body = levels.map((l) => JSON.stringify(l)).join(',\n');
  writeFileSync(file, `{"version":1,"levels":[\n${body}\n]}\n`);
}

function main() {
  const argSeed = process.argv.indexOf('--seed');
  const seed = argSeed > 0 ? Number(process.argv[argSeed + 1]) : 1;
  const maxMs = Number(process.env.POOL_MS || 420000);
  const t0 = Date.now();
  const pools = {};
  for (const n of Object.keys(POOL_SIZE).map(Number)) {
    pools[n] = generatePool(n, POOL_SIZE[n], mulberry32(seed * 1000 + n), maxMs);
  }
  const taken = new Set();
  const campaign = [];
  const chapterSummary = [];
  CHAPTERS.forEach((ch, idx) => {
    const picked = pickSpread(pools[ch.n], ch.band[0], ch.band[1], 20, taken).sort((a, b) => a.difficulty - b.difficulty);
    picked.forEach((l, j) => campaign.push(toLevel(`c${String(idx * 20 + j + 1).padStart(3, '0')}`, l)));
    chapterSummary.push({ ch: idx + 1, n: ch.n, picked });
  });
  // Chapter 1 opens with three T1/T2-only boards.
  for (let j = 0; j < 3; j++) {
    const l = chapterSummary[0].picked[j];
    if (l.maxTechnique > 2) throw new Error(`c00${j + 1} needs technique ${l.maxTechnique}; enlarge the 5x5 pool`);
  }
  // Daily pack: harder half of what is left of each size, spread over the range.
  let daily = [];
  for (const n of [7, 8, 9]) {
    const rest = pools[n].filter((l) => !taken.has(l));
    daily.push(...pickSpread(rest, 0.25, 1, DAILY_TAKE[n], new Set()));
  }
  const rnd = mulberry32(seed * 7919 + 13);
  for (let i = daily.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [daily[i], daily[j]] = [daily[j], daily[i]];
  }
  const sortedD = daily.map((l) => l.difficulty).sort((a, b) => a - b);
  const veryHard = sortedD[Math.floor(sortedD.length * 0.85)];
  const isHard = (l) => l.difficulty >= veryHard;
  for (let i = 1; i < daily.length; i++) {
    if (isHard(daily[i]) && isHard(daily[i - 1])) {
      let j = i + 1;
      while (j < daily.length && isHard(daily[j])) j++;
      if (j < daily.length) [daily[i], daily[j]] = [daily[j], daily[i]];
    }
  }
  writeJson(join(OUT_DIR, 'campaign.json'), campaign);
  writeJson(join(OUT_DIR, 'daily.json'), daily.map((l, i) => toLevel(`d${String(i + 1).padStart(3, '0')}`, l)));

  console.log('\nch  n   min    avg    max    techniques (count of levels by hardest technique)');
  for (const { ch, n, picked } of chapterSummary) {
    const d = picked.map((l) => l.difficulty);
    const techs = {};
    for (const l of picked) techs[`T${l.maxTechnique}`] = (techs[`T${l.maxTechnique}`] || 0) + 1;
    const avg = d.reduce((a, b) => a + b, 0) / d.length;
    console.log(`${String(ch).padStart(2)}  ${String(n).padStart(2)}  ${d[0].toFixed(2)}  ${avg.toFixed(2)}  ${d[d.length - 1].toFixed(2)}  ${JSON.stringify(techs)}`);
  }
  const dd = daily.map((l) => l.difficulty);
  const dt = {};
  for (const l of daily) dt[`n${l.n}/T${l.maxTechnique}`] = (dt[`n${l.n}/T${l.maxTechnique}`] || 0) + 1;
  console.log(`daily ${daily.length} levels: min ${Math.min(...dd).toFixed(2)} avg ${(dd.reduce((a, b) => a + b, 0) / dd.length).toFixed(2)} max ${Math.max(...dd).toFixed(2)} ${JSON.stringify(dt)}`);
  console.log(`total runtime ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main();
