import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countSolutions, logicalSolve, humanEffort } from './solver.mjs';
import { KEEP, HARD, VERY_HARD, WAVES } from './gen-curve.mjs';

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
    assert.ok(l.n >= (i < KEEP ? 9 : 7) && l.n <= 10, `${l.id} size`);
  });
  const small = endless.slice(KEEP).filter((l) => l.n <= 8).length / (endless.length - KEEP);
  assert.ok(small > 0.2 && small < 0.4, `7x7 and 8x8 share ${small}`);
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

test('the boards of levels 61 to 230 are the ones the players already have', async () => {
  const { createHash } = await import('node:crypto');
  const sum = createHash('sha256').update(endless.slice(0, KEEP).map((l) => l.regions).join()).digest('hex');
  assert.equal(sum, 'e37bebfb2b90b9fd11825ec8de7fc99e3fd505bf59f72665c237469fff157096');
});

test('endless: a level marked hard is harder than each of the five before it, by the human measure', () => {
  endless.forEach((l, i) => {
    assert.equal(l.difficulty, humanEffort(l.n, l.regions).score, `${l.id} score`);
    if (!l.hard) return;
    assert.ok(l.difficulty >= (l.hard === 2 ? VERY_HARD : HARD), `${l.id} is hard at all`);
    for (const b of endless.slice(Math.max(0, i - 5), i)) assert.ok(l.difficulty >= b.difficulty + 1, `${l.id} ${l.difficulty} against ${b.id} ${b.difficulty}`);
  });
  for (const l of [...campaign, ...daily]) assert.equal(l.hard, undefined, `${l.id} is not an endless level`);
});

test('endless from 231 on: it climbs slowly, with one hard level in every ten and no wild one', () => {
  const part = endless.slice(KEEP);
  const mean = (a) => a.reduce((x, l) => x + l.difficulty, 0) / a.length;
  const bands = [0, 1, 2, 3].map((k) => mean(part.slice(k * 200, (k + 1) * 200)));
  bands.forEach((m, k) => { if (k) assert.ok(m > bands[k - 1], `band ${k}: ${bands}`); });
  assert.ok(bands[0] > mean(endless.slice(KEEP - 50, KEEP).filter((l) => !l.hard)) * 0.9 && bands[3] < 6, `${bands}`);
  for (let i = 0; i < part.length; i += 10) {
    const wave = part.slice(i, i + 10);
    assert.equal(wave.filter((l) => l.hard).length, 1, `one hard level in wave ${i / 10}`);
    assert.ok(wave.filter((l) => !l.hard && l.difficulty >= 3.5).length >= 2, `wave ${i / 10} has interesting levels`);
    assert.ok(wave.filter((l) => l.n <= 8 && l.difficulty <= 2.7).length >= 2, `wave ${i / 10} has quick ones`);
  }
  assert.ok(Math.max(...part.map((l) => l.difficulty)) < 18);
  part.forEach((l, i) => { if (l.hard) for (const x of [part[i - 1], part[i + 1]]) assert.ok(!x || x.difficulty < 7.2, `${x && x.id} next to a hard one`); });
  for (const w of WAVES) assert.match(w, /^(?!.*(ih|hi|hh))[qmih]{10}$/);
});
