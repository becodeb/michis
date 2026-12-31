// The order of the normal levels, from 21 to 1060, and the "hard" marks: node tools/gen-curve.mjs   (deterministic, some minutes)
// Why (owner 2026-12-26): "as fun and gripping as it can be: harder and harder, but mixing easier ones with harder ones, so that it does
// not get slow and there is variety". Before this, levels 61 to 250 had no shape: whole tens with nothing to think about and then a wall
// (241). Everything here goes by humanEffort (tools/human.mjs), never by `grade`, and since 2026-12-27 in EXPECTED SECONDS of a typical run
// (the real times of the players showed that the old score let one dear step decide, so the "hard" levels were no slower). The rules:
//   a ten is a story   it opens with a small quick board, goes up and down, and ends in its hard level, always the one that ends in 0:
//                      the home path shows it coming. What follows it is quick again.
//   fifty is a chapter the tens get harder along it, the last one ends in a very hard level (100, 150, 200...) and the next ten is light
//   it always climbs   fast at first and slowly later on (by the logarithm of the level number)
//   variety            two thoughtful levels never touch; size and kind of trick change from one level to the next when they can
//   no wall at the door the hard step comes once there are cats on the board, not while it is empty and there is nowhere to start
//   nothing twice      a board the players may have already played never comes back at a later number
//   a hard one is hard it has at least three knots (eliminations priced 1.2 or more; two at levels 30 and 40), is at least 1.5 times the
//                      median of its ten and stands above every other level of the ten divided by 0.8: an "i" never gets near it
//   ratios             boards are compared with the target by ratio (3*|ln(score/target)|), so 30 s of difference is not the same at 60 and at 300
// Levels 1 to 20 (they teach the game) keep their boards. The packs before this change are read from their commits, so running it again
// gives the same files.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { generatePool } from './gen-levels.mjs';
import { canonical } from './gen-calm.mjs';
import { humanEffort, KNOT } from './human.mjs';

/** What the players have had, and up to which level somebody may have got with it (cef7e90 was out for one day; the furthest player was at 264). */
export const SHIPPED = [['16199ce', 1060], ['b30dea1', 1060], ['cef7e90', 400], ['8c4f502', 400]]; // 8c4f502: 1.26.0, the packs before the timing experiment; nobody was past 322 then
const DIR = new URL('../public/levels/', import.meta.url);
export const TEACH = 20;
const CAMPAIGN = 60;
const TOTAL = 1060;
const CHUNK = 250;
const POOLS = [...[1, 2].map((k) => [7, 1500, k]), ...[1, 2, 3, 4, 5, 6].map((k) => [8, 1500, k]), ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((k) => [[9, 300, k], [10, 170, k]]),
  ...[11, 12, 13, 14].flatMap((k) => [[9, 300, k], [10, 170, k]])]; // seeds 11 to 14 came with the harder curve of 2026-12-27: the hard ones ran dry at 980

/** Kinds of level: expected seconds at level 21 and at the last one, how far a board may be from it (seconds), the hardest step allowed on the empty board (price), and sizes. */
export const KINDS = {
  q: { from: 55, to: 90, off: 14, open: 1.5, sizes: [7, 8] }, // quick: cats follow one another
  m: { from: 88, to: 150, off: 20, open: 2.2, sizes: [8, 9, 8, 10, 9] }, // medium: a couple of looks
  i: { from: 128, to: 200, off: 25, open: 3, sizes: [9, 8, 10, 8, 9] }, // interesting: one real knot
  h: { from: 218, to: 295, off: 35, open: 4.2, sizes: [9, 10, 8, 9, 10] }, // the hard one of the ten
  v: { from: 335, to: 390, off: 45, open: 5.5, sizes: [10, 9, 10] }, // the very hard one of every fifty, from level 100
};
export const WAVES = ['qmimqimimh', 'qimimqmimh', 'qmimimqimh', 'qimqmimimh', 'qmiqmimimh']; // two quick levels in a ten, the owner found the game easy (2026-12-27)
export const LIGHT = ['qmqimqmimh', 'qmimqmqimh', 'qqmimqmimh']; // the ten after a very hard level
const CHAPTER = [0.85, 0.95, 1, 1.06, 1.12]; // how the tens of a fifty compare

/** The mark of a board, in expected seconds: the old 5 and 8 of the first model (players called 2.6 "fairly easy" and 10 "much harder", 2026-12-26) come to about this. */
export const HARD = 210;
export const VERY_HARD = 320;
/** A hard level has this many knots (eliminations priced KNOT or more), and the one at 30 and 40, still on small boards, two. */
export const knotsFor = (num) => (num === 30 || num === 40 ? 2 : 3);
/** The most a quick, medium or interesting level of a ten may be, against the hard one that ends it. */
export const SHADOW = 0.8;
export const markOf = (score) => (score >= VERY_HARD ? 2 : score >= HARD ? 1 : 0);
/** The hardest single step of any new level (four colours on four lines): beyond it there is only staring. */
const WORST = 7;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** What level `num` asks for: { kind, target, lo, hi, open, knots, sizes }. `wave` is the pattern of its ten, `jitter` -0.5 to 0.5. */
export function wanted(num, wave, jitter = 0) {
  const ten = Math.floor((num - 1) / 10);
  let kind = wave[(num - 1) % 10];
  if (kind === 'h' && ten % 5 === 4 && num >= 100) kind = 'v';
  const k = KINDS[kind];
  const t = Math.log(num / TEACH) / Math.log(TOTAL / TEACH);
  const swing = kind === 'm' || kind === 'i' ? CHAPTER[ten % 5] : 1;
  const [lo, hi] = { q: [0, 105], m: [75, 170], i: [110, HARD - 1], h: num === 30 ? [140, HARD - 1] : [HARD, VERY_HARD - 1], v: [VERY_HARD, 480] }[kind]; // the first hard one is a taste, with no mark
  // an "i" stays under SHADOW of the lowest the hard one of its ten may be, so the hard one is never merely one more of them
  const ceiling = kind === 'i' ? SHADOW * (KINDS.h.from + (KINDS.h.to - KINDS.h.from) * t - KINDS.h.off) : Infinity;
  const target = clamp(num === 30 ? 165 : (k.from + (k.to - k.from) * t) * swing + jitter * k.off, lo, Math.min(hi, ceiling));
  const top = num <= 35 ? 8 : num <= CAMPAIGN ? 9 : 10; // bigger boards come little by little
  return { kind, target, off: k.off, floor: lo, cap: Math.min(hi, ceiling), lo: Math.max(lo, target - k.off), hi: Math.min(hi, ceiling, target + k.off), open: k.open, knots: kind === 'h' || kind === 'v' ? knotsFor(num) : 0, sizes: num <= 35 ? [8, 7] : k.sizes.filter((n) => n <= top) };
}

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const measured = (l) => ({ ...l, ...humanEffort(l.n, l.regions) });

function shard([n, count, k]) {
  return new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { n, count, seed: 990000 + n * 100 + k } });
    w.on('message', resolve); w.on('error', reject);
  });
}

export const shipped = (commit) => ['campaign', ...[0, 1, 2, 3].map((c) => `endless-${c}`)].flatMap((f) => JSON.parse(execFileSync('git', ['show', `${commit}:public/levels/${f}.json`], { cwd: fileURLToPath(DIR), maxBuffer: 1e8 })).levels);

/**
 * What both generators start from: the packs of every commit of SHIPPED (`packs`, cut at the number somebody may have got to), the boards
 * that may never be used again (`seen`: daily, calm, the 20 that teach), the lowest number each shipped board had (`until`), and the new
 * boards of every pool of POOLS (`made`, from the CURVE_POOL cache file when there is one: it only makes the pools it lacks).
 */
export async function sources() {
  const packs = SHIPPED.map(([commit, upTo]) => shipped(commit).slice(0, upTo));
  const teach = packs[0].slice(0, TEACH);
  const seen = new Set(['daily', 'calm'].flatMap((f) => JSON.parse(readFileSync(new URL(`${f}.json`, DIR), 'utf8')).levels).concat(teach).map(canonical));
  const until = new Map(); // board -> the lowest number it was shipped with: it may only come at that number or before
  for (const pack of packs) pack.forEach((l, i) => { const key = canonical(l); until.set(key, Math.min(until.get(key) ?? Infinity, i + 1)); });
  const made = [];
  const cache = process.env.CURVE_POOL; // a file that keeps the new boards, to try another order without making them again
  if (cache && existsSync(cache)) made.push(...JSON.parse(readFileSync(cache, 'utf8')));
  const queue = POOLS.map((p, i) => [p, i]).filter(([, i]) => !made[i]); // a cache made with fewer pools only makes the new ones
  if (queue.length) await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => { while (queue.length) { const [p, i] = queue.shift(); made[i] = await shard(p); } }));
  if (cache) writeFileSync(cache, JSON.stringify(made));
  return { packs, teach, seen, until, made };
}

async function build() {
  const { packs, teach, seen, until, made } = await sources();
  const pool = {};
  for (const l of [...packs.flat(), ...made.flat()]) {
    const key = canonical(l);
    if (seen.has(key)) continue;
    seen.add(key);
    const m = measured(l);
    if (m.worst <= WORST) (pool[l.n] ||= []).push({ ...m, until: until.get(key) ?? Infinity });
  }
  const rnd = mulberry(20261226);
  const out = [];
  let last = '';
  let wave = '';
  let trick = '';
  const widened = [];
  for (let num = TEACH + 1; num <= TOTAL; num++) {
    if ((num - 1) % 10 === 0) {
      const next = (num > 100 && Math.floor((num - 1) / 10) % 5 === 0 ? LIGHT : WAVES).filter((w) => w !== last);
      wave = last = next[(rnd() * next.length) | 0];
    }
    const want = wanted(num, wave, rnd() - 0.5);
    const first = want.sizes[(rnd() * want.sizes.length) | 0];
    const before = out.slice(-2).map((l) => l.n);
    // the hard one stands above the rest of its ten: SHADOW times it is the most any of them was, and it is 1.5 times their median
    const rest = out.slice(-((num - 1) % 10) || out.length).map((l) => l.score).sort((x, y) => x - y);
    const floor = want.kind === 'h' || want.kind === 'v' ? Math.max(rest[rest.length - 1] / SHADOW, 1.5 * rest[rest.length >> 1]) : 0;
    let best = null;
    // a pool that runs dry first gets a wider window around the target (and only then new seeds in POOLS, see the header of the file)
    for (const wide of [1, 1.5, 2, 3]) {
      let cost = Infinity;
      const lo = Math.max(want.lo - want.off * (wide - 1), want.floor, floor);
      const hi = Math.min(want.hi + want.off * (wide - 1), want.cap);
      for (const n of new Set(want.sizes)) {
        const size = (n === first ? 0 : 0.25) + (before.every((b) => b === n) ? 0.6 : 0);
        for (const l of pool[n]) {
          if (l.used || l.until < num || l.score < lo || l.score > hi || l.opening > want.open || l.knots < want.knots) continue;
          const c = 3 * Math.abs(Math.log(l.score / want.target)) + size + (want.kind !== 'q' && l.trick === trick ? 0.3 : 0);
          if (c < cost) { cost = c; best = l; }
        }
      }
      if (best) { if (wide > 1) widened.push(`${num} (${want.kind}) x${wide}`); break; }
    }
    if (!best) throw new Error(`no board left for level ${num} (${want.kind}, ${want.target} s)`);
    best.used = true;
    if (want.kind !== 'q') trick = best.trick;
    out.push(best);
  }
  const row = (id, l, score) => { const hard = markOf(l.score); return JSON.stringify({ id, n: l.n, regions: l.regions, solution: l.solution, difficulty: score, ...(hard ? { hard } : {}) }); };
  const write = (file, rows) => writeFileSync(new URL(file, DIR), `{"version":1,"levels":[\n${rows.join(',\n')}\n]}\n`);
  const all = [...teach.map((l) => ({ ...measured(l), old: l.difficulty })), ...out];
  write('campaign.json', all.slice(0, CAMPAIGN).map((l, i) => row(`c${String(i + 1).padStart(3, '0')}`, l, l.old ?? l.score)));
  const endless = all.slice(CAMPAIGN).map((l, i) => row(`e${String(i + 1).padStart(4, '0')}`, l, l.score));
  for (let c = 0; c * CHUNK < endless.length; c++) write(`endless-${c}.json`, endless.slice(c * CHUNK, (c + 1) * CHUNK));
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [a, b] of [[21, 60], [61, 150], [151, 250], [251, 500], [501, 800], [801, TOTAL]]) {
    const part = all.slice(a - 1, b);
    console.log(`${a}-${b}: median ${med(part.map((l) => l.score))}, top ${Math.max(...part.map((l) => l.score))}, hard ${part.filter((l) => markOf(l.score) === 1).length}, very hard ${part.filter((l) => markOf(l.score) === 2).length}, sizes 7-10 ${[7, 8, 9, 10].map((n) => part.filter((l) => l.n === n).length)}`);
  }
  console.log(widened.length ? `window widened for ${widened.length} levels: ${widened.join(', ')}` : 'no window had to be widened');
}

if (!isMainThread) parentPort.postMessage(generatePool(workerData.n, workerData.count, workerData.seed).map(({ n, regions, solution }) => ({ n, regions, solution })));
else if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
