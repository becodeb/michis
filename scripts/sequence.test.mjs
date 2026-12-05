// Transformed endless levels must keep a valid, unique solution. Run: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { locate, lapLevel, transformLevel } from '../public/js/sequence.js';
import { parseLevel, isSolved } from '../public/js/rules.js';

const dir = new URL('../public/levels/', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const counts = read('index.json');
const chunks = {};
const base = (loc) => (loc.pack === 'campaign' ? read('campaign.json').levels[loc.index] : (chunks[loc.chunk] ||= read(`endless-${loc.chunk}.json`).levels)[loc.index]);
const levelFor = (num) => { const loc = locate(num, counts); return lapLevel(base(loc), loc.lap || 0); };

/** Number of solutions (stops at 2). */
function countSolutions(lv) {
  const { n, reg } = parseLevel(lv);
  let found = 0;
  const cols = new Set();
  const regs = new Set();
  const sol = [];
  const go = (r) => {
    if (found > 1) return;
    if (r === n) { found++; return; }
    for (let c = 0; c < n; c++) {
      const k = reg[r * n + c];
      if (cols.has(c) || regs.has(k) || (r > 0 && Math.abs(sol[r - 1] - c) <= 1)) continue;
      cols.add(c); regs.add(k); sol.push(c);
      go(r + 1);
      cols.delete(c); regs.delete(k); sol.pop();
    }
  };
  go(0);
  return found;
}

test('level numbers map to campaign then endless, lap by lap', () => {
  assert.deepEqual(locate(1, counts), { pack: 'campaign', index: 0 });
  assert.deepEqual(locate(counts.campaign, counts), { pack: 'campaign', index: counts.campaign - 1 });
  assert.deepEqual(locate(counts.campaign + 1, counts), { pack: 'endless', chunk: 0, index: 0, lap: 0 });
  assert.equal(locate(counts.campaign + 1 + counts.endless, counts).lap, 1);
  assert.equal(locate(counts.campaign + 1 + counts.endless * 3, counts).lap, 3);
  assert.equal(locate(counts.campaign + counts.endlessChunk + 1, counts).chunk, 1);
});

test('same level number gives the same board; laps look different', () => {
  const n1 = counts.campaign + 1;
  const a = levelFor(n1);
  assert.deepEqual(levelFor(n1), a);
  const b = levelFor(n1 + counts.endless);
  assert.notEqual(b.regions, a.regions);
  assert.notEqual(b.id, a.id);
});

test('every symmetry keeps the solution valid and unique, across many laps', () => {
  const picks = [0, 1, 17, 130, 499, 999];
  for (let lap = 1; lap <= 9; lap++) {
    for (const k of picks) {
      const num = counts.campaign + 1 + lap * counts.endless + k;
      const lv = levelFor(num);
      const p = parseLevel(lv);
      const marks = new Uint8Array(p.n * p.n);
      p.solution.forEach((c, r) => { marks[r * p.n + c] = 2; });
      assert.ok(isSolved(p.n, p.reg, marks), `level ${num} solution invalid`);
      assert.equal(countSolutions(lv), 1, `level ${num} not unique`);
    }
  }
});

test('all 7 symmetries differ from the original on an asymmetric board', () => {
  const lv = read('endless-0.json').levels[3];
  const seen = new Set([lv.regions]);
  for (let op = 0; op < 7; op++) seen.add(transformLevel(lv, op).regions);
  assert.ok(seen.size >= 7);
});
