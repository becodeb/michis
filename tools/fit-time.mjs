// Fits the expected-seconds formula of tools/human.mjs to real times: node tools/fit-time.mjs [BASE]   (never writes a file)
// Rows: History (levels above 20, the best time of each phone, on the boards of OLD_BOARDS[0]) and Live (levels above 20 with a clean run:
// the median time of the players, on the board they played, found by sig in today's packs or in OLD_BOARDS). Both in log of seconds, one
// offset per source, live counted twice. Features: n-8, sqrt(worst), sqrt(rest) of the eliminations (see TIME in tools/human.mjs).
// A phone left on is not thinking: history times over LONG_MS are left out, and a live time loses what each of its waits has over IDLE_MS
// (once the server counts them that way, as plays.mjs does, this changes nothing). Huber at 0.6 so a level somebody left open for ten minutes does not pull the line, and a small ridge on the three slopes.
// Prints the fit beside TIME, the 5-fold cross-validated mean error (in log) of both, and by band of expected seconds how much slower
// than the model's number the real runs were: if the hard ones are really slower, their medians climb with the band.
import { pathToFileURL } from 'node:url';
import { humanEffort, TIME } from '../tools/human.mjs';
import { finder } from '../scripts/plays-report.mjs';

const HUBER = 0.6;
const RIDGE = 0.5;
const LIVE_WEIGHT = 2;
export const LONG_MS = 600000; // a time over this is not a run
export const IDLE_MS = 120000; // of one wait, no more than this is counted
export const BANDS = [[0, 60], [60, 100], [100, 150], [150, 200], [200, 330], [330, Infinity]];

const sum = (xs) => xs.reduce((t, x) => t + x, 0);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** The three features of a board: its size and the roots of its dearest elimination and of all the others. */
export const featuresOf = (e, n) => [n - 8, Math.sqrt(e.worst), Math.sqrt(e.rest)];

/** The log of the seconds a feature row `f` is worth with this fit. */
export const predict = (fit, f, source) => fit.offset[source] + sum(fit.slope.map((b, i) => b * f[i]));

/**
 * Weighted robust least squares of `y` on [source offsets..., features...]. rows: [{ source, f, y, w }]. Returns { offset: {source: b},
 * slope: [b...] }, in the units of TIME (size, worst, rest). Huber by iterating the weights; the ridge only touches the slopes.
 */
export function fit(rows) {
  const sources = [...new Set(rows.map((r) => r.source))];
  const k = sources.length + rows[0].f.length;
  const X = rows.map((r) => [...sources.map((s) => (s === r.source ? 1 : 0)), ...r.f]);
  let hw = rows.map((r) => r.w);
  let beta = new Array(k).fill(0);
  for (let it = 0; it < 12; it++) {
    const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((t, x, m) => t + hw[m] * x[i] * x[j], 0) + (i === j && i >= sources.length ? RIDGE : 0)));
    const b = Array.from({ length: k }, (_, i) => X.reduce((t, x, m) => t + hw[m] * x[i] * rows[m].y, 0));
    for (let i = 0; i < k; i++) { // Gauss-Jordan; the ridge keeps the pivots away from zero
      const p = A[i][i];
      for (let j = i; j < k; j++) A[i][j] /= p;
      b[i] /= p;
      for (let m = 0; m < k; m++) {
        if (m === i) continue;
        const q = A[m][i];
        for (let j = i; j < k; j++) A[m][j] -= q * A[i][j];
        b[m] -= q * b[i];
      }
    }
    beta = b;
    hw = rows.map((r, m) => { const e = Math.abs(r.y - sum(X[m].map((x, i) => x * beta[i]))); return r.w * (e > HUBER ? HUBER / e : 1); });
  }
  return { offset: Object.fromEntries(sources.map((s, i) => [s, beta[i]])), slope: beta.slice(sources.length) };
}

/** The fit written as the constant of human.mjs; `base` is the weighted mean of the offsets of the sources. */
export function asTime(f, rows) {
  const w = {}; for (const r of rows) w[r.source] = (w[r.source] || 0) + r.w;
  const base = sum(Object.entries(f.offset).map(([s, b]) => b * w[s])) / sum(Object.values(w));
  return { base, size: f.slope[0], worst: f.slope[1], rest: f.slope[2] };
}

/** Mean absolute error in log of 5-fold cross validation, over `repeats` shuffles (a seeded one, so the number does not move). `model(train)` gives a predictor (row) -> log seconds. */
export function crossValidate(rows, model, repeats = 10) {
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let err = 0; let weight = 0;
  for (let rep = 0; rep < repeats; rep++) {
    const fold = rows.map(() => Math.floor(rnd() * 5));
    for (let k = 0; k < 5; k++) {
      const test = rows.filter((_, i) => fold[i] === k);
      if (!test.length) continue;
      const predictor = model(rows.filter((_, i) => fold[i] !== k));
      for (const r of test) { err += r.w * Math.abs(r.y - predictor(r)); weight += r.w; }
    }
  }
  return err / weight;
}

/** By band of expected seconds: how many rows and the median of real over expected, for one source. */
export function byBand(rows) {
  return BANDS.map(([lo, hi]) => {
    const part = rows.filter((r) => r.expected >= lo && r.expected < hi);
    return { lo, hi, n: part.length, ratio: median(part.map((r) => r.seconds / r.expected)) };
  });
}

/** What the waits of one clean run have over IDLE_MS, in ms: what to take off its time (only exact when there is one clean run). */
export const trimmed = (waits) => (waits || []).reduce((t, w) => t + Math.max(0, (w ?? 0) - IDLE_MS), 0);

async function load(base) {
  const res = await fetch(`${base}/api/plays/levels?mode=campaign`);
  if (!res.ok) throw new Error(`${base}/api/plays/levels answered ${res.status}`);
  const totals = await res.json();
  const { find, old } = finder('campaign');
  const rows = [];
  const add = (source, num, level, seconds, w) => {
    const e = level && humanEffort(level.n, level.regions);
    if (e && seconds > 0) rows.push({ source, num, f: featuresOf(e, level.n), y: Math.log(seconds), seconds, expected: e.score, w });
  };
  for (const h of totals.history) if (h.num > 20 && h.ms <= LONG_MS) add('history', h.num, old(h.num), h.ms / 1000, 1);
  for (const t of totals.levels) if (t.num > 20 && t.clean > 0 && t.ms) add('live', t.num, find(t.num, t.sig), (t.ms - (t.clean === 1 ? trimmed(t.waits) : 0)) / 1000, LIVE_WEIGHT);
  return rows;
}

const f2 = (x) => x.toFixed(2);

export async function main(base) {
  const rows = await load(base);
  const n = (s) => rows.filter((r) => r.source === s).length;
  console.log(`${rows.length} rows: ${n('history')} history, ${n('live')} live (weight ${LIVE_WEIGHT}).`);
  if (rows.length < 12) { console.log('Too few rows to fit.'); return; }
  const f = fit(rows);
  const now = [TIME.size, TIME.worst, TIME.rest];
  console.log('coefficient      today   fitted');
  const t = asTime(f, rows);
  console.log(`base            ${f2(TIME.base).padStart(6)}   ${f2(t.base).padStart(6)}   (offsets: ${Object.entries(f.offset).map(([s, b]) => `${s} ${f2(b)}`).join(', ')})`);
  ['size (n-8)', 'sqrt(worst)', 'sqrt(rest)'].forEach((name, i) => console.log(`${name.padEnd(15)} ${f2(now[i]).padStart(6)}   ${f2(f.slope[i]).padStart(6)}`));
  // today's formula has one base for everybody: its only free numbers are the offsets
  const today = (train) => { const o = {}; for (const s of new Set(train.map((r) => r.source))) o[s] = median(train.filter((r) => r.source === s).map((r) => r.y - sum(now.map((b, i) => b * r.f[i])))); return (r) => (o[r.source] ?? TIME.base) + sum(now.map((b, i) => b * r.f[i])); };
  const refit = (train) => { const m = fit(train); return (r) => predict(m, r.f, r.source); };
  console.log(`5-fold mean error in log (one offset per source): today's slopes ${f2(crossValidate(rows, today))}, new fit ${f2(crossValidate(rows, refit))}  (0.53 = x1.7)`);
  console.log('');
  console.log('Real seconds over the expected seconds of today\'s formula, by band of expected seconds (median of real/expected; the hard ones are really slower if it does not fall):');
  console.log('band          history n   ratio    live n   ratio');
  const h = byBand(rows.filter((r) => r.source === 'history'));
  const l = byBand(rows.filter((r) => r.source === 'live'));
  BANDS.forEach(([lo, hi], i) => console.log(`${(hi === Infinity ? `${lo}+` : `${lo}-${hi}`).padEnd(13)} ${String(h[i].n).padStart(9)} ${(h[i].ratio == null ? '-' : f2(h[i].ratio)).padStart(7)} ${String(l[i].n).padStart(8)} ${(l[i].ratio == null ? '-' : f2(l[i].ratio)).padStart(7)}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main((process.argv[2] || process.env.BASE || 'http://localhost:3000').replace(/\/$/, '')).catch((e) => { console.error(e.message); process.exit(1); });
}
