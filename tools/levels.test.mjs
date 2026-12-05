import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countSolutions, logicalSolve } from './solver.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'levels');
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));

function connected(n, regions, letter) {
  const cells = [];
  for (let i = 0; i < n * n; i++) if (regions[i] === letter) cells.push(i);
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop();
    const r = Math.floor(i / n);
    const c = i % n;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
      const j = rr * n + cc;
      if (regions[j] === letter && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === cells.length;
}

function checkLevel(l) {
  const { n, regions, solution } = l;
  assert.equal(regions.length, n * n, `${l.id} regions length`);
  const letters = new Set(regions);
  assert.equal(letters.size, n, `${l.id} region count`);
  for (const ch of letters) {
    assert.ok(ch >= 'a' && ch < String.fromCharCode(97 + n), `${l.id} letter ${ch}`);
    assert.ok(connected(n, regions, ch), `${l.id} region ${ch} connected`);
  }
  assert.equal(solution.length, n);
  assert.equal(new Set(solution).size, n, `${l.id} columns distinct`);
  const regs = new Set();
  for (let r = 0; r < n; r++) {
    regs.add(regions[r * n + solution[r]]);
    if (r > 0) assert.ok(Math.abs(solution[r] - solution[r - 1]) > 1, `${l.id} cats touch`);
  }
  assert.equal(regs.size, n, `${l.id} one cat per region`);
  assert.equal(countSolutions(n, regions, 2), 1, `${l.id} unique`);
  assert.equal(logicalSolve(n, regions).solved, true, `${l.id} logic-solvable`);
  assert.equal(typeof l.difficulty, 'number');
}

test('campaign pack: 200 levels in 10 chapters', () => {
  const { version, levels } = load('campaign.json');
  assert.equal(version, 1);
  assert.equal(levels.length, 200);
  const sizes = [5, 6, 6, 7, 7, 8, 8, 9, 9, 10];
  levels.forEach((l, i) => {
    assert.equal(l.id, `c${String(i + 1).padStart(3, '0')}`);
    assert.equal(l.n, sizes[Math.floor(i / 20)]);
    if (i % 20) assert.ok(l.difficulty >= levels[i - 1].difficulty, `${l.id} difficulty rises`);
    checkLevel(l);
  });
  for (let i = 0; i < 3; i++) assert.ok(logicalSolve(5, levels[i].regions).maxTechnique <= 2, `c00${i + 1} is T1/T2 only`);
});

test('daily pack: 400 unique levels, n 7-9', () => {
  const { version, levels } = load('daily.json');
  const camp = new Set(load('campaign.json').levels.map((l) => l.regions));
  assert.equal(version, 1);
  assert.equal(levels.length, 400);
  const seen = new Set();
  levels.forEach((l, i) => {
    assert.equal(l.id, `d${String(i + 1).padStart(3, '0')}`);
    assert.ok(l.n >= 7 && l.n <= 9);
    assert.ok(!seen.has(l.regions) && !camp.has(l.regions), `${l.id} duplicate`);
    seen.add(l.regions);
    checkLevel(l);
  });
});
