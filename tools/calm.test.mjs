import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { countSolutions, logicalSolve } from './solver.mjs';
import { BREATHER, STAGES, canonical, study } from './gen-calm.mjs';

const dir = new URL('../public/levels/', import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).levels;
const calm = load('calm.json');

test('calm pack: ids, stages and what each level asks for', () => {
  assert.equal(calm.length, STAGES.reduce((a, s) => a + s.count, 0));
  let at = 0;
  for (const stage of STAGES) {
    for (let j = 0; j < stage.count; j++, at++) {
      const l = calm[at];
      const s = study(l.n, l.regions);
      assert.equal(l.id, `t${String(at + 1).padStart(3, '0')}`);
      assert.equal(l.n, stage.n, `${l.id} size`);
      assert.ok(s, `${l.id} can be solved step by step`);
      const rest = ['fit', 'pair'].includes(stage.kind) && (j + 1) % BREATHER === 0;
      assert.equal(s.kind, rest ? 'line' : stage.kind, `${l.id} kind`);
    }
  }
});

test('calm pack: one solution each, the stored one, and never the lookahead technique', () => {
  for (const l of calm) {
    assert.equal(countSolutions(l.n, l.regions, 2), 1, `${l.id} unique`);
    assert.ok(logicalSolve(l.n, l.regions).maxTechnique <= 4, `${l.id} technique`);
    assert.equal(new Set(l.solution).size, l.n);
    assert.equal(new Set(l.solution.map((c, r) => l.regions[r * l.n + c])).size, l.n, `${l.id} one cat per colour`);
    l.solution.forEach((c, r) => { if (r) assert.ok(Math.abs(c - l.solution[r - 1]) > 1, `${l.id} cats touch`); });
  }
});

test('calm pack: no board twice, not even turned, and none from the other packs', () => {
  const seen = new Set(readdirSync(dir).filter((f) => /^(campaign|daily|endless-\d+)\.json$/.test(f)).flatMap((f) => load(f).map(canonical)));
  for (const l of calm) {
    const key = canonical(l);
    assert.ok(!seen.has(key), `${l.id} repeated`);
    seen.add(key);
  }
});

test('calm pack: a slow climb; each new idea comes on a small board, and the end is clearly harder than the middle', () => {
  const kinds = calm.map((l) => study(l.n, l.regions).kind);
  assert.ok(kinds.slice(0, 15).every((k) => k === 'color'));
  assert.ok(kinds.slice(0, 43).every((k) => k === 'color' || k === 'line'));
  assert.equal(kinds.indexOf('fit'), 43); // the tips of levels 44 and 126 go with these two
  assert.equal(calm[43].n, 5);
  assert.equal(kinds.indexOf('pair'), 125);
  assert.equal(calm[125].n, 6);
  const mean = (a, b) => calm.slice(a, b).reduce((x, l) => x + l.difficulty, 0) / (b - a);
  const bands = [0, 1, 2, 3, 4, 5].map((k) => mean(k * 50, (k + 1) * 50));
  bands.forEach((m, k) => { if (k) assert.ok(m > bands[k - 1], `band ${k}: ${bands}`); });
});
