// What the timing experiment says so far: node tools/experiment-report.mjs [BASE]   (never writes a file; BASE defaults to $BASE or http://localhost:3000)
// The experiment (tools/gen-experiment.mjs, tools/experiment.json): 60 levels of each player, the same 48 boards for both, 12 of them coming
// back to the same player through another symmetry. This reads GET /api/plays/levels (public), keeps the plays whose sig is the one of the
// board that is in the packs today (a play on an older board at that number is not part of it), takes off the waits as tools/fit-time.mjs does
// (`trimmed`: what a wait has over two minutes, only exact for one clean run) and prints:
//   progress   how many of the 60 levels of each block have a clean time
//   chance     the same player on the same board twice: the spread of the log of the time between the two (per run, so divided by root two) and
//              the correlation of the two. This is what no feature can explain: the floor of any model.
//   the board  the two players on the same board: the correlation of their times. High means the time belongs to the board.
//   factors    for size, band of the dearest step (A..D), rest (low/high) and alternatives (few/many): the median ratio against its base level,
//              with a 95% bootstrap interval (boards are resampled, not plays, since the plays of one board go together), adjusted for the others
//              by a linear model in log time with one offset per player and a term for the order inside the block (learning).
// With few or no plays it says what is missing and does not fit what it cannot.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { trimmed, LONG_MS } from './fit-time.mjs';
import { boardSig } from '../public/js/levels.js';
import { lookup } from '../scripts/plays-report.mjs';

const EXPERIMENT = new URL('experiment.json', import.meta.url);
const LEVELS = new URL('../public/levels/', import.meta.url);
export const MIN_ROWS_PER_COEFFICIENT = 2; // fewer rows than this per coefficient is not a fit
export const BOOTSTRAPS = 400;

const sum = (xs) => xs.reduce((t, x) => t + x, 0);
const mean = (xs) => sum(xs) / xs.length;
export const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Pearson's r of two lists (null with fewer than 3 pairs, or when one of them never changes). */
export function pearson(xs, ys) {
  if (xs.length < 3 || xs.length !== ys.length) return null;
  const mx = mean(xs); const my = mean(ys);
  let xy = 0; let xx = 0; let yy = 0;
  for (let i = 0; i < xs.length; i++) { xy += (xs[i] - mx) * (ys[i] - my); xx += (xs[i] - mx) ** 2; yy += (ys[i] - my) ** 2; }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

/**
 * One row per level of the experiment that has a clean time: { num, player, order (0 to 59 inside the block), key, size, band, rest, alts,
 * repeat, y: log seconds, seconds }. `plays` are the levels of the API ({ num, sig, clean, ms, waits }); `sigOf(num)` is the sig of the board
 * of that number today. A run over LONG_MS is a phone left on, not a time.
 */
export function rowsOf(experiment, plays, sigOf) {
  const by = new Map(plays.map((p) => [p.num, p]));
  const rows = [];
  for (const l of experiment.levels) {
    const p = by.get(l.num);
    if (!p || !(p.clean > 0) || !p.ms || p.sig !== sigOf(l.num)) continue;
    const ms = p.ms - (p.clean === 1 ? trimmed(p.waits) : 0);
    if (!(ms > 0) || ms > LONG_MS) continue;
    rows.push({ num: l.num, player: l.player, order: l.num - experiment.blocks[l.player], key: l.key, size: l.size, band: l.band, rest: l.restCell, alts: l.altCell, repeat: l.repeatOf !== undefined, first: l.repeatOf, y: Math.log(ms / 1000), seconds: ms / 1000 });
  }
  return rows;
}

/** For each block: how many levels it has and how many have a clean time. */
export function progress(experiment, rows) {
  return Object.keys(experiment.blocks).map((player) => ({ player, levels: experiment.levels.filter((l) => l.player === player).length, clean: rows.filter((r) => r.player === player).length }));
}

/** The same player on the same board twice: { pairs, sd (per run, in log), correlation, drift (mean of the second minus the first, in log) }. Null sd and correlation when there are no pairs. */
export function chance(rows) {
  const pairs = [];
  for (const r of rows) {
    if (!r.repeat) continue;
    const first = rows.find((x) => x.player === r.player && x.num === r.first);
    if (first) pairs.push([first.y, r.y, r.player]);
  }
  if (!pairs.length) return { pairs: 0, sd: null, correlation: null, drift: null };
  const d = pairs.map(([a, b]) => b - a);
  // the correlation is of the times of the pairs without the offset of each player (a quick player and a slow one are not the same board)
  const centre = Object.fromEntries([...new Set(pairs.map((p) => p[2]))].map((pl) => [pl, mean(rows.filter((r) => r.player === pl).map((r) => r.y))]));
  return { pairs: pairs.length, sd: Math.sqrt(mean(d.map((x) => x * x)) / 2), correlation: pearson(pairs.map(([a, , pl]) => a - centre[pl]), pairs.map(([, b, pl]) => b - centre[pl])), drift: mean(d) };
}

/** The two players on the same board: the mean log time of each on every board both have, and the correlation of the two lists. */
export function agreement(rows) {
  const per = (player) => { const m = new Map(); for (const r of rows.filter((x) => x.player === player)) (m.get(r.key) || m.set(r.key, []).get(r.key)).push(r.y); return m; };
  const a = per('a'); const b = per('b');
  const keys = [...a.keys()].filter((k) => b.has(k));
  return { boards: keys.length, correlation: pearson(keys.map((k) => mean(a.get(k))), keys.map((k) => mean(b.get(k)))) };
}

/** The factors, their levels, and the base one of each. */
export const FACTORS = [
  { name: 'size', of: (r) => r.size, base: 8, levels: [9, 10] },
  { name: 'band', of: (r) => r.band, base: 'A', levels: ['B', 'C', 'D'] },
  { name: 'rest', of: (r) => r.rest, base: 'low', levels: ['high'] },
  { name: 'alternatives', of: (r) => r.alts, base: 'few', levels: ['many'] },
];

/** Least squares by Gauss-Jordan on the normal equations; null when a pivot vanishes (the design cannot tell the columns apart). */
function solve(X, y) {
  const k = X[0].length;
  const A = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => X.reduce((t, x) => t + x[i] * x[j], 0)), X.reduce((t, x, m) => t + x[i] * y[m], 0)]);
  for (let i = 0; i < k; i++) {
    let p = i;
    for (let m = i + 1; m < k; m++) if (Math.abs(A[m][i]) > Math.abs(A[p][i])) p = m;
    if (Math.abs(A[p][i]) < 1e-9) return null;
    [A[i], A[p]] = [A[p], A[i]];
    const pivot = A[i][i];
    for (let j = i; j <= k; j++) A[i][j] /= pivot;
    for (let m = 0; m < k; m++) {
      if (m === i) continue;
      const q = A[m][i];
      for (let j = i; j <= k; j++) A[m][j] -= q * A[i][j];
    }
  }
  return A.map((row) => row[k]);
}

/**
 * The model: log time = offset of the player + learning * (order / 59) + one coefficient per level that is not the base of its factor. Columns
 * nobody has a row for are left out (`missing`). Returns { coef: { name: value }, learning, missing, rows } or null when it cannot be fitted.
 */
export function fitFactors(rows) {
  const players = [...new Set(rows.map((r) => r.player))].sort();
  const terms = FACTORS.flatMap((f) => f.levels.map((l) => ({ name: `${f.name} ${l}`, factor: f.name, level: l, of: (r) => (f.of(r) === l ? 1 : 0) })));
  const used = terms.filter((t) => rows.some((r) => t.of(r)));
  const missing = terms.filter((t) => !used.includes(t)).map((t) => t.name);
  const cols = [...players.map((p) => (r) => (r.player === p ? 1 : 0)), (r) => r.order / 59, ...used.map((t) => t.of)];
  if (rows.length < MIN_ROWS_PER_COEFFICIENT * cols.length) return null;
  const beta = solve(rows.map((r) => cols.map((c) => c(r))), rows.map((r) => r.y));
  if (!beta) return null;
  const at = players.length;
  return { coef: Object.fromEntries(used.map((t, i) => [t.name, beta[at + 1 + i]])), learning: beta[at], missing, rows: rows.length };
}

/** The fit with a 95% interval of every coefficient from resampling whole boards (all the plays of one board together). */
export function effects(rows, { boots = BOOTSTRAPS, seed = 1 } = {}) {
  const base = fitFactors(rows);
  if (!base) return null;
  const keys = [...new Set(rows.map((r) => r.key))];
  const byKey = new Map(keys.map((k) => [k, rows.filter((r) => r.key === k)]));
  const rnd = mulberry(seed);
  const names = [...Object.keys(base.coef), 'learning'];
  const draws = Object.fromEntries(names.map((n) => [n, []]));
  for (let b = 0; b < boots; b++) {
    const again = fitFactors(Array.from({ length: keys.length }, () => byKey.get(keys[(rnd() * keys.length) | 0])).flat());
    if (!again) continue;
    for (const n of names) if (n in again.coef || n === 'learning') draws[n].push(n === 'learning' ? again.learning : again.coef[n]);
  }
  const cut = (xs, q) => { const s = [...xs].sort((x, y) => x - y); return s.length >= 20 ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
  const out = {};
  for (const n of names) {
    const v = n === 'learning' ? base.learning : base.coef[n];
    out[n] = { ratio: Math.exp(v), low: cut(draws[n], 0.025) == null ? null : Math.exp(cut(draws[n], 0.025)), high: cut(draws[n], 0.975) == null ? null : Math.exp(cut(draws[n], 0.975)) };
  }
  return { effects: out, missing: base.missing, rows: base.rows };
}

const f2 = (x) => (x == null ? '-' : x.toFixed(2));

/** The text of the report for rows already read. */
export function describe(experiment, rows) {
  const out = [];
  out.push('Progress (levels with a clean time):');
  for (const p of progress(experiment, rows)) out.push(`  block ${p.player} (levels ${experiment.blocks[p.player]} to ${experiment.blocks[p.player] + p.levels - 1}): ${p.clean} of ${p.levels}`);
  const c = chance(rows);
  out.push('', 'Chance (the same player on the same board a second time):');
  out.push(c.pairs ? `  ${c.pairs} pairs: spread of one run ${f2(c.sd)} in log (x${f2(Math.exp(c.sd))}), correlation ${f2(c.correlation)}, the second run is x${f2(Math.exp(c.drift))} of the first` : '  no board has a clean time on both of its appearances yet');
  const a = agreement(rows);
  out.push('', 'The board (both players on the same board):');
  out.push(a.correlation == null ? `  ${a.boards} boards with a time from both players: ${a.boards < 3 ? 'at least 3 are needed' : 'no correlation (one of them never changes)'}` : `  ${a.boards} boards: correlation ${f2(a.correlation)}`);
  out.push('', 'Factors (median ratio against the base level, 95% interval, adjusted for the others, one offset per player and the order inside the block):');
  const e = effects(rows);
  if (!e) out.push(`  ${rows.length} clean times are not enough to fit ${FACTORS.reduce((t, f) => t + f.levels.length, 0)} factor levels, 2 player offsets and learning (at least ${MIN_ROWS_PER_COEFFICIENT} per coefficient and every level in the data).`);
  else {
    const row = (name, base) => { const x = e.effects[name]; return x ? `  ${name.padEnd(14)} x${f2(x.ratio)}  ${x.low == null ? '(no interval)' : `[${f2(x.low)}, ${f2(x.high)}]`}${base ? `  against ${base}` : ''}` : `  ${name.padEnd(14)} no data`; };
    for (const f of FACTORS) for (const l of f.levels) out.push(row(`${f.name} ${l}`, f.base));
    out.push(`  learning       x${f2(e.effects.learning.ratio)} from the first level of a block to the last${e.effects.learning.low == null ? '' : `  [${f2(e.effects.learning.low)}, ${f2(e.effects.learning.high)}]`}`);
    if (e.missing.length) out.push(`  without data: ${e.missing.join(', ')}`);
    out.push(`  (${e.rows} clean times)`);
  }
  return out.join('\n');
}

/** The sig of the board of level `num` in today's packs. */
export function todaySig() {
  const pack = (file) => JSON.parse(readFileSync(new URL(file, LEVELS), 'utf8'));
  const boards = lookup('campaign', pack);
  return (num) => boardSig(boards.of(num));
}

export async function main(base) {
  const experiment = JSON.parse(readFileSync(EXPERIMENT, 'utf8'));
  const first = Math.min(...Object.values(experiment.blocks));
  const last = Math.max(...Object.values(experiment.blocks)) + experiment.count - 1;
  const res = await fetch(`${base}/api/plays/levels?${new URLSearchParams({ mode: 'campaign', from: first, to: last })}`);
  if (!res.ok) throw new Error(`${base}/api/plays/levels answered ${res.status}`);
  const totals = await res.json();
  const inBlocks = totals.levels.filter((t) => experiment.levels.some((l) => l.num === t.num));
  const sigOf = todaySig();
  const rows = rowsOf(experiment, totals.levels, sigOf);
  console.log(`${totals.levels.length} levels with plays between ${first} and ${last}, ${inBlocks.length} of the experiment, ${inBlocks.filter((t) => t.sig !== sigOf(t.num)).length} of them on an older board (left out), ${rows.length} with a clean time.`);
  console.log(describe(experiment, rows));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main((process.argv[2] || process.env.BASE || 'http://localhost:3000').replace(/\/$/, '')).catch((e) => { console.error(e.message); process.exit(1); });
}
