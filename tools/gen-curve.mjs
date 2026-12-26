// The endless levels from 251 on, and honest "hard" marks for every level: node tools/gen-curve.mjs   (deterministic, some minutes)
// Why (owner 2026-12-25 and 26): levels marked hard were easier than their neighbours and the other way round (240 and 241), and around
// level 227 the game got dull. Everything here goes by humanEffort (tools/human.mjs), never by `grade`.
//   up to level 250    the boards the players already have (campaign included); only the marks are worked out again
//   levels 251 on      the shipped boards plus new ones (also 7x7 and 8x8), in waves of ten that mix quick, medium and interesting
//                      levels with ONE hard one, never in the same order twice running
// The packs before this change are read from their commit, so running it again gives the same files.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { generatePool } from './gen-levels.mjs';
import { canonical } from './gen-calm.mjs';
import { humanEffort } from './human.mjs';

const OLD = 'b30dea1';
const DIR = new URL('../public/levels/', import.meta.url);
export const KEEP = 190; // endless levels 1 to 190 (numbers 61 to 250) keep their board
const CHUNK = 250;
const POOLS = [[7, 1500, 1], ...[1, 2, 3, 4].map((k) => [8, 1500, k]), ...[1, 2, 3, 4, 5, 6].flatMap((k) => [[9, 300, k], [10, 170, k]])];

/** Scores by kind of level at the start and at the end of the curve, how far a board may be from them, and the sizes it may have. */
export const KINDS = {
  q: { from: 0.5, to: 1, off: 0.35, sizes: [7, 8] }, // quick
  m: { from: 1.2, to: 2.1, off: 0.5, sizes: [8, 9, 10, 9, 10] }, // medium
  i: { from: 2.6, to: 3.9, off: 0.6, sizes: [8, 9, 10, 9, 10] }, // interesting
  h: { from: 6, to: 7.3, off: 0.8, sizes: [8, 9, 10, 9, 10] }, // hard
  v: { from: 8.6, to: 9.6, off: 0.9, sizes: [8, 9, 10, 9, 10] }, // very hard: in every fifth wave, instead of the hard one
};
/** A hard level never comes right after an interesting one, and what follows it is always quick or medium. */
export const WAVES = ['qmimqmimhm', 'qmmiqimhmi', 'mqimiqmhqm', 'qimmiqmimh', 'mimqmimhqm'];

/** The mark of a board. Players called 2.6 "fairly easy" and 10 "much harder" (2026-12-26); the limits sit between, open to more reports. */
export const HARD = 5;
export const VERY_HARD = 8;
export const markOf = (score) => (score >= VERY_HARD ? 2 : score >= HARD ? 1 : 0);
/** New levels leave out boards with a step this hard (four colours on four lines on an empty board): long staring, no fun. */
const WORST = 7;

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
      for (const l of pool[n]) if (!l.used && l.worst <= WORST && Math.abs(l.score - target) <= kind.off && (!best || Math.abs(l.score - target) < Math.abs(best.score - target))) best = l;
      if (best) break;
    }
    if (!best) throw new Error(`no board left for level ${KEEP + 61 + i} (${wave[i % 10]}, ${target.toFixed(1)})`);
    best.used = true;
    out.push(best);
  }
  const all = [...kept, ...out];
  const rows = all.map((l, i) => {
    const hard = markOf(l.score);
    return JSON.stringify({ id: `e${String(i + 1).padStart(4, '0')}`, n: l.n, regions: l.regions, solution: l.solution, difficulty: l.score, ...(hard ? { hard } : {}) });
  });
  for (let c = 0; c * CHUNK < rows.length; c++) writeFileSync(new URL(`endless-${c}.json`, DIR), `{"version":1,"levels":[\n${rows.slice(c * CHUNK, (c + 1) * CHUNK).join(',\n')}\n]}\n`);
  // the campaign keeps its boards and its own `difficulty`; its hard levels get their mark too
  const campaign = JSON.parse(readFileSync(new URL('campaign.json', DIR), 'utf8')).levels.map(({ hard: _, ...l }) => { const hard = markOf(humanEffort(l.n, l.regions).score); return { ...l, ...(hard ? { hard } : {}) }; });
  writeFileSync(new URL('campaign.json', DIR), `{"version":1,"levels":[\n${campaign.map((l) => JSON.stringify(l)).join(',\n')}\n]}\n`);
  console.log('campaign marks', campaign.flatMap((l, i) => (l.hard ? [`${i + 1}${'*'.repeat(l.hard)}`] : [])).join(' '));
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [a, b] of [[61, 250], [251, 300], [301, 500], [501, 800], [801, 1060]]) {
    const part = rows.slice(a - 61, b - 60).map((r) => JSON.parse(r));
    console.log(`${a}-${b}: median ${med(part.map((l) => l.difficulty))}, top ${Math.max(...part.map((l) => l.difficulty))}, hard ${part.filter((l) => l.hard === 1).length}, very hard ${part.filter((l) => l.hard === 2).length}, sizes ${[7, 8, 9, 10].map((n) => part.filter((l) => l.n === n).length)}`);
  }
}

if (!isMainThread) parentPort.postMessage(generatePool(workerData.n, workerData.count, workerData.seed).map(measured));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
