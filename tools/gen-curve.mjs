// The endless levels from 231 on, and honest "hard" marks for all of them: node tools/gen-curve.mjs   (deterministic, a few minutes)
// Why (owner 2026-12-25): some levels marked hard were easier than their neighbours, and around level 227 the game got dull. The old
// curve sorted boards by `grade`, which counts every cell a look rules out; by humanEffort the ordinary levels stayed at 1 or 2, hard
// ones ran from 3 to 25, and there was nothing in between.
//   levels 61 to 230   the same boards as ever; only the mark is worked out again
//   levels 231 on      the old boards not yet played there plus new ones (also 7x7 and 8x8), in waves of ten that mix quick, medium and
//                      interesting levels with ONE hard one, never in the same order twice running
// The old packs are read from the commit before this change, so running it again gives the same files.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { generatePool } from './gen-levels.mjs';
import { canonical } from './gen-calm.mjs';
import { humanEffort } from './solver.mjs';

const OLD = '1652cfa';
const DIR = new URL('../public/levels/', import.meta.url);
export const KEEP = 170; // endless levels 1 to 170 (numbers 61 to 230) keep their board
const CHUNK = 250;
const POOLS = [[7, 1500, 1], [8, 1500, 1], [8, 1500, 2], [9, 300, 1], [9, 300, 2], [9, 300, 3], [10, 170, 1], [10, 170, 2], [10, 170, 3]];

/** Scores by kind of level at the start and at the end of the curve, how far a board may be from them, and the sizes it may have. */
export const KINDS = {
  q: { from: 1, to: 2.2, off: 0.4, sizes: [7, 8] }, // quick
  m: { from: 2.2, to: 4, off: 0.5, sizes: [8, 9, 10, 9, 10] }, // medium
  i: { from: 4.5, to: 6.5, off: 0.6, sizes: [8, 9, 10, 9, 10] }, // interesting
  h: { from: 9, to: 11.5, off: 0.7, sizes: [9, 10] }, // hard
  v: { from: 13.5, to: 16, off: 1.2, sizes: [9, 10] }, // very hard: in every fifth wave, instead of the hard one
};
/** A hard level never comes right after an interesting one, and what follows it is always quick or medium. */
export const WAVES = ['qmimqmimhm', 'qmmiqimhmi', 'mqimiqmhqm', 'qimmiqmimh', 'mimqmimhqm'];

/** The mark of a board from the ones around it: hard is at least HARD and clearly over the five before it. */
export const HARD = 7;
export const VERY_HARD = 13;
export const markOf = (score, before) => (score < HARD || before.slice(-5).some((s) => s > score - 1) ? 0 : score >= VERY_HARD ? 2 : 1);

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const measured = (l) => ({ ...l, ...humanEffort(l.n, l.regions) });

function shard([n, count, k]) {
  return new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { n, count, seed: 990000 + n * 100 + k } });
    w.on('message', resolve); w.on('error', reject);
  });
}

async function build() {
  const old = [0, 1, 2, 3].flatMap((c) => JSON.parse(execFileSync('git', ['show', `${OLD}:public/levels/endless-${c}.json`], { cwd: fileURLToPath(DIR), maxBuffer: 1e8 })).levels);
  const kept = old.slice(0, KEEP).map(measured);
  const seen = new Set(['campaign', 'daily', 'calm'].flatMap((f) => JSON.parse(readFileSync(new URL(`${f}.json`, DIR), 'utf8')).levels).concat(kept).map(canonical));
  const queue = POOLS.map((p, i) => [p, i]);
  const made = [];
  await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => { while (queue.length) { const [p, i] = queue.shift(); made[i] = await shard(p); } }));
  const pool = {};
  for (const l of [...old.slice(KEEP).map(measured), ...made.flat()]) {
    const key = canonical(l);
    if (seen.has(key)) continue;
    seen.add(key);
    (pool[l.n] ||= []).push(l);
  }
  const rnd = mulberry(20261225);
  const out = [];
  const total = old.length - KEEP;
  let last = '';
  let wave = '';
  for (let i = 0; i < total; i++) {
    if (i % 10 === 0) { const next = WAVES.filter((w) => w !== last); last = next[(rnd() * next.length) | 0]; wave = Math.floor(i / 10) % 5 === 4 ? last.replace('h', 'v') : last; }
    const kind = KINDS[wave[i % 10]];
    const target = kind.from + (kind.to - kind.from) * (i / total) + (rnd() - 0.5) * kind.off;
    const first = kind.sizes[(rnd() * kind.sizes.length) | 0];
    let best = null;
    for (const n of [first, ...kind.sizes.filter((s) => s !== first)]) {
      for (const l of pool[n]) if (!l.used && Math.abs(l.score - target) <= kind.off && (!best || Math.abs(l.score - target) < Math.abs(best.score - target))) best = l;
      if (best) break;
    }
    if (!best) throw new Error(`no board left for level ${KEEP + 61 + i} (${wave[i % 10]}, ${target.toFixed(1)})`);
    best.used = true;
    out.push(best);
  }
  const all = [...kept, ...out];
  const scores = all.map((l) => l.score);
  const rows = all.map((l, i) => {
    const hard = markOf(l.score, scores.slice(0, i));
    return JSON.stringify({ id: `e${String(i + 1).padStart(4, '0')}`, n: l.n, regions: l.regions, solution: l.solution, difficulty: l.score, ...(hard ? { hard } : {}) });
  });
  for (let c = 0; c * CHUNK < rows.length; c++) writeFileSync(new URL(`endless-${c}.json`, DIR), `{"version":1,"levels":[\n${rows.slice(c * CHUNK, (c + 1) * CHUNK).join(',\n')}\n]}\n`);
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [a, b] of [[61, 230], [231, 300], [301, 500], [501, 800], [801, 1060]]) {
    const part = rows.slice(a - 61, b - 60).map((r) => JSON.parse(r));
    console.log(`${a}-${b}: median ${med(part.map((l) => l.difficulty))}, top ${Math.max(...part.map((l) => l.difficulty))}, hard ${part.filter((l) => l.hard === 1).length}, very hard ${part.filter((l) => l.hard === 2).length}, sizes ${[7, 8, 9, 10].map((n) => part.filter((l) => l.n === n).length)}`);
  }
}

if (!isMainThread) parentPort.postMessage(generatePool(workerData.n, workerData.count, workerData.seed).map(measured));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
