import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countSolutions, logicalSolve } from './solver.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'levels');
const load = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const index = load('index.json');
const campaign = load('campaign.json').levels;
const daily = load('daily.json').levels;
const endlessFiles = readdirSync(dir).filter((f) => /^endless-\d+\.json$/.test(f)).sort((a, b) => parseInt(a.slice(8)) - parseInt(b.slice(8)));
const endless = endlessFiles.flatMap((f) => load(f).levels);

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
  assert.equal(typeof l.difficulty, 'number');
}

function checkLogic(l) {
  assert.equal(countSolutions(l.n, l.regions, 2), 1, `${l.id} unique`);
  assert.equal(logicalSolve(l.n, l.regions).solved, true, `${l.id} logic-solvable`);
}

test('index.json describes the packs', () => {
  assert.equal(index.version, 2);
  assert.equal(index.campaign, 60);
  assert.deepEqual(index.chapters, [4, 6, 10, 15, 25]);
  assert.equal(index.endlessChunk, 250);
  assert.equal(endless.length, index.endless);
  assert.equal(endlessFiles.length, Math.ceil(index.endless / index.endlessChunk));
});

test('campaign: chapter layout, ids, rising difficulty, technique ladder', () => {
  assert.equal(campaign.length, 60);
  const sizes = [5, 6, 7, 8, 9];
  let at = 0;
  index.chapters.forEach((count, ch) => {
    const techs = [];
    for (let j = 0; j < count; j++, at++) {
      const l = campaign[at];
      assert.equal(l.id, `c${String(at + 1).padStart(3, '0')}`);
      assert.equal(l.n, sizes[ch]);
      if (j) assert.ok(l.difficulty >= campaign[at - 1].difficulty, `${l.id} difficulty rises`);
      techs.push(logicalSolve(l.n, l.regions).maxTechnique);
    }
    if (ch === 0) {
      assert.ok(techs.slice(0, 3).every((t) => t <= 2), 'chapter 1 opens with T1/T2 only');
      assert.equal(techs[techs.length - 1], 3, 'chapter 1 ends needing T3');
    }
    assert.ok(Math.min(...techs) >= (ch === 0 ? 1 : 3) && Math.max(...techs) <= 5);
    if (ch === 1) assert.equal(Math.max(...techs), 4);
    if (ch >= 3) assert.ok(techs.includes(5));
  });
  for (let i = 0; i < 2; i++) assert.ok(logicalSolve(5, campaign[i].regions).maxTechnique <= 2, `c00${i + 1} is T1/T2 only`);
});

test('endless: ids, sizes, interleaving, chunks', () => {
  endlessFiles.forEach((f, c) => {
    const n = load(f).levels.length;
    assert.equal(n, c < endlessFiles.length - 1 ? index.endlessChunk : index.endless - c * index.endlessChunk, `${f} size`);
  });
  endless.forEach((l, i) => {
    assert.equal(l.id, `e${String(i + 1).padStart(4, '0')}`);
    assert.ok(l.n === 9 || l.n === 10);
    if (i >= 3) assert.ok(!(l.n === endless[i - 1].n && l.n === endless[i - 2].n && l.n === endless[i - 3].n), `${l.id} 4 same sizes in a row`);
  });
  const share9 = endless.filter((l) => l.n === 9).length / endless.length;
  assert.ok(share9 > 0.3 && share9 < 0.5, `9x9 share ${share9}`);
});

test('daily pack: 400 levels, n 7-9', () => {
  assert.equal(daily.length, 400);
  daily.forEach((l, i) => {
    assert.equal(l.id, `d${String(i + 1).padStart(3, '0')}`);
    assert.ok(l.n >= 7 && l.n <= 9);
  });
});

test('every level of every pack is structurally valid and unique across packs', () => {
  const seen = new Set();
  for (const l of [...campaign, ...endless, ...daily]) {
    assert.ok(!seen.has(l.regions), `${l.id} duplicate board`);
    seen.add(l.regions);
    checkLevel(l);
  }
});

test('every level is unique-solution and logic-solvable', () => {
  for (const l of [...campaign, ...endless, ...daily]) checkLogic(l);
});

// ---- T37: the endless curve ----
test('the campaign file is exactly what the players already have (progress lives in those boards)', async () => {
  const { createHash } = await import('node:crypto');
  const sum = createHash('sha256').update(readFileSync(join(dir, 'campaign.json'))).digest('hex');
  assert.equal(sum, '8fd4faa7187b87ec411e314bded83cf5cc0df97401e8d329c11c1669212bf2fe');
});

test('endless curve: every 5th level is hard, every 25th very hard, no other level is marked', () => {
  endless.forEach((l, i) => {
    const num = i + 1;
    const want = num % 25 === 0 ? 2 : num % 5 === 0 ? 1 : undefined;
    assert.equal(l.hard, want, `${l.id} hard flag`);
  });
  assert.equal(endless.filter((l) => l.hard === 1).length, Math.floor(endless.length / 5) - Math.floor(endless.length / 25));
  assert.equal(endless.filter((l) => l.hard === 2).length, Math.floor(endless.length / 25));
  for (const l of [...campaign, ...daily]) assert.equal(l.hard, undefined, `${l.id} is not an endless level`);
});

test('endless curve: no valley after the campaign (band medians >= 6, hard ones harder than the rest)', () => {
  const median = (a) => { const d = a.map((l) => l.difficulty).sort((x, y) => x - y); return d[d.length >> 1]; };
  for (const [lo, hi] of [[61, 100], [101, 200], [201, 400], [401, 700], [701, 100000]]) {
    const band = endless.slice(Math.max(0, lo - 61), hi - 60);
    if (band.length) assert.ok(median(band) >= 6, `levels ${lo}-${hi} median ${median(band)}`);
  }
  assert.ok(median(endless.slice(0, 20)) >= 6.5 - 0.6, 'starts where the campaign ends');
  const hard = endless.filter((l) => l.hard);
  const rest = endless.filter((l) => !l.hard);
  assert.ok(Math.min(...hard.map((l) => l.difficulty)) >= 8, 'hard levels are hard');
  assert.ok(median(hard) > median(rest) + 1, 'and clearly above the rest');
  const very = endless.filter((l) => l.hard === 2);
  assert.ok(median(very) >= median(endless.filter((l) => l.hard === 1)), 'very hard is at least as hard as hard');
  // the breather of each block of five is never under 5.5
  endless.forEach((l, i) => { if (i % 5 === 3) assert.ok(l.difficulty >= 5.5, `${l.id} breather ${l.difficulty}`); });
});
