import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rowsOf, progress, chance, agreement, fitFactors, effects, describe, pearson } from './experiment-report.mjs';

const experiment = JSON.parse(readFileSync(new URL('./experiment.json', import.meta.url), 'utf8'));
const gauss = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** The plays the real design would give if time followed `truth` (in log), with a board effect shared by the two players and noise of each run. */
function synthetic({ truth, board = 0.2, noise = 0.1, offsets = { a: 0, b: 0.5 }, seed = 3 }) {
  const rnd = mulberry(seed);
  const own = new Map();
  const plays = experiment.levels.map((l) => {
    if (!own.has(l.key)) own.set(l.key, board * gauss(rnd));
    const y = 4 + offsets[l.player] + own.get(l.key) + noise * gauss(rnd) + (truth.size[l.size] ?? 0) + (truth.band[l.band] ?? 0) + (l.restCell === 'high' ? truth.rest : 0) + (l.altCell === 'many' ? truth.alts : 0) + truth.learning * ((l.num - experiment.blocks[l.player]) / 59);
    return { num: l.num, sig: `s${l.num}`, clean: 1, ms: Math.round(Math.exp(y) * 1000), waits: [] };
  });
  return { plays, sigOf: (num) => `s${num}` };
}
const TRUTH = { size: { 9: 0.2, 10: 0.45 }, band: { B: 0.3, C: 0.7, D: 1.1 }, rest: 0.25, alts: -0.1, learning: -0.3 };

test('the effects that were put in are the effects that come out (and the interval holds them)', () => {
  const { plays, sigOf } = synthetic({ truth: TRUTH, board: 0.1 });
  const rows = rowsOf(experiment, plays, sigOf);
  assert.equal(rows.length, 120);
  const fit = fitFactors(rows);
  const want = { 'size 9': 0.2, 'size 10': 0.45, 'band B': 0.3, 'band C': 0.7, 'band D': 1.1, 'rest high': 0.25, 'alternatives many': -0.1 };
  for (const [name, v] of Object.entries(want)) assert.ok(Math.abs(fit.coef[name] - v) < 0.12, `${name}: ${fit.coef[name]} against ${v}`);
  assert.ok(Math.abs(fit.learning + 0.3) < 0.15, `learning ${fit.learning}`);
  const e = effects(rows, { boots: 200 });
  for (const [name, v] of Object.entries(want)) assert.ok(e.effects[name].low <= Math.exp(v) && Math.exp(v) <= e.effects[name].high, `${name} ${Math.exp(v)} inside [${e.effects[name].low}, ${e.effects[name].high}]`);
  assert.ok(e.effects['band D'].low > e.effects['band C'].ratio * 0.8);
});

test('with no effects at all every ratio is about one', () => {
  const { plays, sigOf } = synthetic({ truth: { size: {}, band: {}, rest: 0, alts: 0, learning: 0 } });
  const fit = fitFactors(rowsOf(experiment, plays, sigOf));
  for (const [name, v] of Object.entries(fit.coef)) assert.ok(Math.abs(v) < 0.15, `${name} ${v}`);
});

test('chance is the noise of one run and the board agreement is the share the board owns', () => {
  const loud = synthetic({ truth: TRUTH, board: 0, noise: 0.3 });
  const noisy = rowsOf(experiment, loud.plays, loud.sigOf);
  const c = chance(noisy);
  assert.equal(c.pairs, 24);
  assert.ok(Math.abs(c.sd - 0.3) < 0.1, `sd ${c.sd}`);
  const same = synthetic({ truth: { size: {}, band: {}, rest: 0, alts: 0, learning: 0 }, board: 0.5, noise: 0.05 });
  assert.ok(agreement(rowsOf(experiment, same.plays, same.sigOf)).correlation > 0.9);
  const none = synthetic({ truth: { size: {}, band: {}, rest: 0, alts: 0, learning: 0 }, board: 0, noise: 0.5 });
  assert.ok(Math.abs(agreement(rowsOf(experiment, none.plays, none.sigOf)).correlation) < 0.45);
  assert.equal(agreement(rowsOf(experiment, none.plays, none.sigOf)).boards, 48);
});

test('plays on an older board, dirty runs, and runs left on are not times', () => {
  const { plays, sigOf } = synthetic({ truth: TRUTH });
  plays[0].sig = 'old';
  plays[1].clean = 0;
  plays[2].ms = 700000;
  plays[3].clean = 1; plays[3].waits = [300000, 1000]; plays[3].ms = 400000; // 180 s of waiting over two minutes comes off
  const rows = rowsOf(experiment, plays, sigOf);
  assert.equal(rows.length, 117);
  assert.equal(rows.find((r) => r.num === plays[3].num).seconds, 220);
});

test('few or no data: it says so and does not throw', () => {
  assert.deepEqual(rowsOf(experiment, [], () => ''), []);
  assert.deepEqual(progress(experiment, []).map((p) => p.clean), [0, 0]);
  assert.equal(chance([]).pairs, 0);
  assert.equal(agreement([]).correlation, null);
  assert.equal(fitFactors([]), null);
  assert.equal(effects([]), null);
  const none = describe(experiment, []);
  assert.match(none, /block a \(levels 121 to 180\): 0 of 60/);
  assert.match(none, /no board has a clean time on both/);
  assert.match(none, /not enough/);
  const { plays, sigOf } = synthetic({ truth: TRUTH });
  const few = rowsOf(experiment, plays.slice(0, 7), sigOf);
  assert.equal(few.length, 7);
  assert.match(describe(experiment, few), /not enough/);
  assert.equal(pearson([1, 2], [1, 2]), null);
});

test('one player only: the model still fits, the other offset does not exist', () => {
  const { plays, sigOf } = synthetic({ truth: TRUTH });
  const rows = rowsOf(experiment, plays.slice(0, 60), sigOf);
  const text = describe(experiment, rows);
  assert.match(text, /block b \(levels 331 to 390\): 0 of 60/);
  assert.ok(Math.abs(fitFactors(rows).coef['band D'] - 1.1) < 0.2);
  assert.match(text, /at least 3 are needed|boards with a time from both/);
});
