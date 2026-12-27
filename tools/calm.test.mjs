import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { countSolutions, logicalSolve } from './solver.mjs';
import { BREATHER, SIGHT_UNTIL, STAGES, canonical, patch, stageOf, study } from './gen-calm.mjs';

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

test('calm pack: up to level 100 every board opens with a cat in sight (owner 2026-12-27: nobody loses level 47 six times running)', () => {
  calm.slice(0, SIGHT_UNTIL).forEach((l, i) => assert.ok(study(l.n, l.regions).sight, `level ${i + 1} (${l.id}) opens with no cat in sight`));
  // the idea "this colour only fits in this line" still comes where it did: the board has a cat to start with and then asks for it
  assert.equal(study(calm[43].n, calm[43].regions).kind, 'fit');
});

test('calm pack: the boards that were replaced are in no calm.json that was out', () => {
  const was = JSON.parse(execFileSync('git', ['show', 'cef7e90:public/levels/calm.json'], { cwd: new URL('.', dir).pathname, encoding: 'utf8', maxBuffer: 64 << 20 })).levels.map(canonical);
  for (const num of [44, 47, 51, 81, 82, 96, 97]) assert.ok(!was.includes(canonical(calm[num - 1])), `level ${num} was already out`);
});

test('patch: nothing to replace leaves the file as it is, and stages say what a replacement must be', () => {
  const text = readFileSync(new URL('calm.json', dir), 'utf8');
  const { text: again, done } = patch(text, []);
  assert.equal(again, text);
  assert.deepEqual(done, []);
  assert.deepEqual(stageOf(48), { stage: STAGES[5], rest: true });
  assert.deepEqual(stageOf(47), { stage: STAGES[5], rest: false });
  assert.equal(stageOf(300).stage, STAGES[STAGES.length - 1]);
});
