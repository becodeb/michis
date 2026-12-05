// Deterministic level generator.
// node tools/gen-levels.mjs [--seed 1] [--endless 2000] [--jobs N] [--pools DIR]  (generate shards + build)
// node tools/gen-levels.mjs build --pools DIR   (rebuild from existing shards)
// daily.json is not regenerated; it is only read to avoid duplicates.
import { writeFileSync, readFileSync, readdirSync, statSync, mkdirSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { cpus, tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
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

/**
 * Generates `count` unique, logically solvable boards of size n.
 * Count-based (no clock) so the output depends only on (n, count, seed).
 */
export function generatePool(n, count, seed) {
  const rnd = mulberry32(seed);
  const pool = [];
  const seen = new Set();
  for (let tries = 0; pool.length < count && tries < count * 200; tries++) {
    const sol = randomSolution(n, rnd);
    const regions = makeUnique(n, sol, rnd, n * n * 40);
    if (!regions || seen.has(regions) || singletons(n, regions) > MAX_SINGLETONS(n)) continue;
    if (countSolutions(n, regions, 2) !== 1) continue;
    const res = logicalSolve(n, regions);
    if (!res.solved) continue;
    seen.add(regions);
    pool.push({ n, regions, solution: sol, difficulty: grade(res), maxTechnique: res.maxTechnique });
  }
  return pool;
}

// ---- Layout ----------------------------------------------------------------
// Campaign: one chapter per size. `techs` = how many levels need each hardest technique.
const CAMPAIGN = [
  { n: 5, techs: { 2: 3, 3: 1 } },
  { n: 6, techs: { 3: 4, 4: 2 } },
  { n: 7, techs: { 3: 4, 4: 5, 5: 1 } },
  { n: 8, techs: { 3: 2, 4: 5, 5: 8 } },
  { n: 9, techs: { 3: 2, 4: 5, 5: 18 } },
];

/** Shard plan for a run: [{n, count, seed}], sized from the endless length. */
export function shardPlan(seed, endless) {
  const need9 = Math.round(endless * 0.4);
  const need10 = endless - need9;
  const plan = [];
  const add = (n, total, per) => {
    for (let s = 0, left = total; left > 0; s++, left -= per) plan.push({ n, count: Math.min(per, left), seed: seed * 100003 + n * 1009 + s });
  };
  add(5, 80, 80);
  add(6, 600, 300);
  add(7, 800, 400);
  add(8, 800, 400);
  add(9, Math.ceil(need9 * 1.9) + 60, 150);
  add(10, Math.ceil(need10 * 1.9), 110);
  return plan;
}

const round2 = (x) => Math.round(x * 100) / 100;
const toLevel = (id, l) => ({ id, n: l.n, regions: l.regions, solution: l.solution, difficulty: round2(l.difficulty) });
const gz = (file) => gzipSync(readFileSync(file)).length;

function writeJson(file, levels) {
  const body = levels.map((l) => JSON.stringify(l)).join(',\n');
  writeFileSync(file, `{"version":1,"levels":[\n${body}\n]}\n`);
}

/** Picks k items from the sorted array with quantiles spread over [0, hi]; k=1 takes the easiest. */
function pickTier(sorted, hi, k, taken) {
  const avail = sorted.filter((x) => !taken.has(x));
  const top = Math.max(k, Math.floor(hi * avail.length));
  if (avail.length < k) throw new Error(`pool too small: need ${k}, have ${avail.length}`);
  const slice = avail.slice(0, top);
  const out = [];
  for (let j = 0; j < k; j++) out.push(slice[k === 1 ? 0 : Math.round((j * (slice.length - 1)) / (k - 1))]);
  for (const x of out) taken.add(x);
  return out;
}

function pickEndless(pools, E, seed, taken) {
  const rnd = mulberry32(seed * 31337 + 7);
  const sizes = [];
  for (let i = 0; i < E; i++) {
    const last = sizes.slice(-3);
    let size = rnd() < 0.4 ? 9 : 10;
    if (last.length === 3 && last.every((s) => s === last[0])) size = last[0] === 9 ? 10 : 9;
    sizes.push(size);
  }
  const used = { 9: new Uint8Array(pools[9].length), 10: new Uint8Array(pools[10].length) };
  for (const n of [9, 10]) pools[n].forEach((l, i) => taken.has(l) && (used[n][i] = 1));
  const out = [];
  let prevHard = false;
  for (let i = 0; i < E; i++) {
    const t = i / (E - 1);
    let noise = (rnd() - 0.45) * (0.45 + 0.2 * t);
    if (prevHard) noise = -(0.08 + rnd() * 0.17);
    prevHard = noise > 0.1;
    const q = Math.min(0.995, Math.max(0.03, 0.3 + 0.5 * t + noise));
    const n = sizes[i];
    const arr = pools[n];
    const target = Math.round(q * (arr.length - 1));
    let pick = -1;
    for (let d = 0; d < arr.length && pick < 0; d++) {
      if (target - d >= 0 && !used[n][target - d]) pick = target - d;
      else if (target + d < arr.length && !used[n][target + d]) pick = target + d;
    }
    if (pick < 0) throw new Error(`endless pool for ${n}x${n} exhausted`);
    used[n][pick] = 1;
    out.push(arr[pick]);
  }
  return out;
}

function build(dir, seed, endless) {
  const pools = {};
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  const dailyRegions = new Set(JSON.parse(readFileSync(join(OUT_DIR, 'daily.json'), 'utf8')).levels.map((l) => l.regions));
  const seen = new Set(dailyRegions);
  for (const f of files) {
    for (const l of JSON.parse(readFileSync(join(dir, f), 'utf8'))) {
      if (seen.has(l.regions)) continue;
      seen.add(l.regions);
      (pools[l.n] ||= []).push(l);
    }
  }
  for (const n of Object.keys(pools)) pools[n].sort((a, b) => a.difficulty - b.difficulty || (a.regions < b.regions ? -1 : 1));

  const taken = new Set();
  const campaign = [];
  const ladders = [];
  CAMPAIGN.forEach((ch, idx) => {
    const tiers = Object.keys(ch.techs).map(Number).sort();
    let picked = [];
    tiers.forEach((tech, ti) => {
      const tierPool = pools[ch.n].filter((l) => l.maxTechnique === tech);
      const hi = ti === tiers.length - 1 ? 0.9 : 0.5;
      picked.push(...pickTier(tierPool, hi, ch.techs[tech], taken));
    });
    picked.sort((a, b) => a.difficulty - b.difficulty);
    ladders.push(picked);
    campaign.push(...picked);
  });
  if (campaign[0].maxTechnique > 2 || campaign[1].maxTechnique > 2) throw new Error('c001/c002 must be T1/T2');
  const levels = campaign.map((l, i) => toLevel(`c${String(i + 1).padStart(3, '0')}`, l));
  writeJson(join(OUT_DIR, 'campaign.json'), levels);

  const ends = pickEndless(pools, endless, seed, taken);
  const chunk = 250;
  const chunks = Math.ceil(endless / chunk);
  for (let c = 0; c < chunks; c++) {
    const part = ends.slice(c * chunk, (c + 1) * chunk).map((l, j) => toLevel(`e${String(c * chunk + j + 1).padStart(4, '0')}`, l));
    writeJson(join(OUT_DIR, `endless-${c}.json`), part);
  }
  writeFileSync(
    join(OUT_DIR, 'index.json'),
    JSON.stringify({ version: 2, campaign: 60, chapters: CAMPAIGN.map((c) => Object.values(c.techs).reduce((a, b) => a + b, 0)), endless, endlessChunk: chunk }) + '\n',
  );

  const stat = (arr) => {
    const d = arr.map((l) => l.difficulty);
    const t = {};
    for (const l of arr) t[`T${l.maxTechnique}`] = (t[`T${l.maxTechnique}`] || 0) + 1;
    return `count ${arr.length}  min ${Math.min(...d).toFixed(2)} avg ${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(2)} max ${Math.max(...d).toFixed(2)}  ${JSON.stringify(t)}`;
  };
  console.log('\nCampaign chapters (ladder = hardest technique per level, in order):');
  ladders.forEach((p, i) => {
    console.log(` ch${i + 1} ${p[0].n}x${p[0].n}: ${stat(p)}`);
    console.log(`     ladder ${p.map((l) => l.maxTechnique).join(' ')}`);
    console.log(`     diff   ${p.map((l) => round2(l.difficulty)).join(' ')}`);
  });
  console.log('\nEndless by chunk:');
  for (let c = 0; c < chunks; c++) {
    const part = ends.slice(c * chunk, (c + 1) * chunk);
    console.log(` chunk ${c}: ${stat(part)}  9x9 ${part.filter((l) => l.n === 9).length}`);
  }
  console.log(` endless first 100: avg ${(ends.slice(0, 100).reduce((a, l) => a + l.difficulty, 0) / 100).toFixed(2)}`);
  console.log('\nEndless sizes: ' + stat(ends.filter((l) => l.n === 9)).split('  ')[0] + ' @9x9, ' + stat(ends.filter((l) => l.n === 10)).split('  ')[0] + ' @10x10');
  console.log('\nFile sizes (raw / gzip):');
  for (const f of readdirSync(OUT_DIR).sort()) {
    const p = join(OUT_DIR, f);
    console.log(` ${f}: ${statSync(p).size} / ${gz(p)}`);
  }
}

// ---- CLI ---------------------------------------------------------------------
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};

async function main() {
  const cmd = process.argv[2];
  const seed = Number(arg('seed', 1));
  const endless = Number(arg('endless', 2000));
  if (cmd === 'pool') {
    const pool = generatePool(Number(arg('n')), Number(arg('count')), Number(arg('seed')));
    writeFileSync(arg('out'), JSON.stringify(pool));
    return;
  }
  const t0 = Date.now();
  let dir = arg('pools');
  if (cmd !== 'build') {
    // Generate every shard as a child process (fixed seeds), then merge deterministically.
    dir = dir || mkdtempSync(join(tmpdir(), 'michis-pools-'));
    mkdirSync(dir, { recursive: true });
    const jobs = Number(arg('jobs', cpus().length));
    const queue = shardPlan(seed, endless).map((s, i) => ({ ...s, out: join(dir, `${String(i).padStart(3, '0')}-n${s.n}.json`) }));
    const here = fileURLToPath(import.meta.url);
    let running = 0;
    await new Promise((resolve, reject) => {
      const next = () => {
        if (!queue.length && !running) return resolve();
        while (running < jobs && queue.length) {
          const s = queue.shift();
          running++;
          const p = spawn(process.execPath, [here, 'pool', '--n', s.n, '--count', s.count, '--seed', s.seed, '--out', s.out], { stdio: 'inherit' });
          p.on('exit', (code) => {
            running--;
            if (code) return reject(new Error(`shard ${s.out} failed`));
            process.stderr.write(`  shard n=${s.n} count=${s.count} done (${((Date.now() - t0) / 1000).toFixed(0)}s)\n`);
            next();
          });
        }
      };
      next();
    });
  }
  build(dir, seed, endless);
  console.log(`\ntotal runtime ${((Date.now() - t0) / 1000).toFixed(1)}s (${cpus().length} cores)`);
}

main();
