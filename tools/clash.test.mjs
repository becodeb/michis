import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clashCells, violations } from '../public/js/rules.js';

// 4x4, regions a-d in quadrants-ish stripes: rows of regions
const n = 4;
const reg = new Uint8Array([0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3]);
const marks = (...cats) => { const m = new Uint8Array(n * n); cats.forEach((c) => { m[c] = 2; }); return m; };
const sorted = (a) => [...a].sort((x, y) => x - y);

test('a row clash explains the stretch between the cats', () => {
  const r = clashCells(n, reg, marks(8, 11), 8);
  assert.deepEqual(r.partners, [11]);
  assert.deepEqual(sorted(r.cells), [8, 9, 10, 11]);
});

test('a column clash explains the stretch between the cats', () => {
  const r = clashCells(n, reg, marks(1, 13), 1);
  assert.deepEqual(sorted(r.cells), [1, 5, 9, 13]);
});

test('touching cats explain with just their two cells', () => {
  const r = clashCells(n, reg, marks(0, 10), 0); // 0 and 10 do not touch
  assert.deepEqual(r.partners, []);
  const t = clashCells(n, reg, marks(5, 10), 5);
  assert.deepEqual(sorted(t.cells), [5, 10]);
});

test('a shared region explains with the whole region', () => {
  const r = clashCells(n, reg, marks(0, 4), 0);
  assert.deepEqual(r.partners, [4]);
  const q = clashCells(n, reg, marks(8, 13), 8);
  assert.deepEqual(sorted(q.cells), [8, 9, 12, 13]);
});

test('no clash, no cells; it agrees with violations()', () => {
  const m = marks(1, 11);
  assert.deepEqual(clashCells(n, reg, m, 1), { partners: [], cells: [] });
  assert.equal(violations(n, reg, m).bad.size, 0);
  const bad = marks(1, 2);
  const v = violations(n, reg, bad);
  assert.deepEqual(sorted(clashCells(n, reg, bad, 1).partners.concat(1)), sorted([...v.bad]));
});
