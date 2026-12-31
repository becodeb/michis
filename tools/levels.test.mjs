import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { canonical } from './gen-calm.mjs';
import { countSolutions, logicalSolve } from './solver.mjs';
import { humanEffort } from './human.mjs';
import { BLOCKS, COUNT, BANDS, REPEAT_GAP, RUN, bandOf } from './gen-experiment.mjs';
import { SHIPPED, TEACH, WAVES, LIGHT, KINDS, HARD, VERY_HARD, SHADOW, knotsFor, markOf } from './gen-curve.mjs';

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
  assert.deepEqual(index.chapters, [4, 6, 10, 40]);
  assert.equal(index.endlessChunk, 250);
  assert.equal(endless.length, index.endless);
  assert.equal(endlessFiles.length, Math.ceil(index.endless / index.endlessChunk));
});

test('campaign: the 20 levels that teach the game, ids, technique ladder', () => {
  assert.equal(campaign.length, 60);
  campaign.forEach((l, i) => assert.equal(l.id, `c${String(i + 1).padStart(3, '0')}`));
  const sizes = [5, 6, 7];
  let at = 0;
  index.chapters.slice(0, 3).forEach((count, ch) => {
    const techs = [];
    for (let j = 0; j < count; j++, at++) {
      const l = campaign[at];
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
  });
  assert.equal(at, TEACH);
  for (let i = 0; i < 2; i++) assert.ok(logicalSolve(5, campaign[i].regions).maxTechnique <= 2, `c00${i + 1} is T1/T2 only`);
});

test('endless: ids, sizes, interleaving, chunks', () => {
  endlessFiles.forEach((f, c) => {
    const n = load(f).levels.length;
    assert.equal(n, c < endlessFiles.length - 1 ? index.endlessChunk : index.endless - c * index.endlessChunk, `${f} size`);
  });
  endless.forEach((l, i) => {
    assert.equal(l.id, `e${String(i + 1).padStart(4, '0')}`);
    assert.ok(l.n >= 7 && l.n <= 10, `${l.id} size`);
  });
  const small = endless.filter((l) => l.n <= 8).length / endless.length;
  assert.ok(small > 0.35 && small < 0.65, `7x7 and 8x8 share ${small}`);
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

// ---- the order of the levels (tools/gen-curve.mjs) ----
const numbered = [...campaign, ...endless];
const effort = numbered.map((l) => humanEffort(l.n, l.regions));
const score = (num) => effort[num - 1].score;
/** The levels of the timing experiment (tools/gen-experiment.mjs) are not part of the curve: its rules do not apply to them, and they have tests of their own below. */
const inExperiment = (num) => Object.values(BLOCKS).some((first) => num >= first && num < first + COUNT);

test('levels 1 to 20 keep the boards that teach the game', async () => {
  const { createHash } = await import('node:crypto');
  const old = execFileSync('git', ['show', '16199ce:public/levels/campaign.json'], { cwd: dir, encoding: 'utf8' });
  const sum = (ls) => createHash('sha256').update(ls.slice(0, TEACH).map((l) => l.regions).join()).digest('hex');
  assert.equal(sum(campaign), sum(JSON.parse(old).levels));
});

test('a board somebody may have played already never comes back at a later number', () => {
  const at = new Map();
  for (const [commit, upTo] of SHIPPED) {
    const pack = ['campaign', 'endless-0', 'endless-1', 'endless-2', 'endless-3'].flatMap((f) => JSON.parse(execFileSync('git', ['show', `${commit}:public/levels/${f}.json`], { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 })).levels);
    pack.slice(0, upTo).forEach((l, i) => { const key = canonical(l); at.set(key, Math.min(at.get(key) ?? Infinity, i + 1)); });
  }
  numbered.forEach((l, i) => { const was = at.get(canonical(l)); assert.ok(was === undefined || was >= i + 1, `level ${i + 1} was level ${was}`); });
});

test('every numbered level carries the mark its human effort asks for, and only those', () => {
  numbered.forEach((l, i) => { if (!inExperiment(i + 1)) assert.equal(l.hard || 0, markOf(effort[i].score), `${l.id} mark`); });
  for (const l of numbered.slice(TEACH)) assert.equal(l.difficulty, humanEffort(l.n, l.regions).score, `${l.id} score`);
  for (const l of daily) assert.equal(l.hard, undefined, `${l.id} has no mark`);
});

test('what players said (2026-12-26): the old level 240 is fairly easy and the old 241 much harder', () => {
  const old = JSON.parse(execFileSync('git', ['show', '16199ce:public/levels/endless-0.json'], { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 })).levels;
  const of = (num) => humanEffort(old[num - 61].n, old[num - 61].regions).score;
  assert.ok(of(241) > of(240) * 2);
  assert.equal(markOf(of(240)), 0);
  assert.ok(markOf(of(241)));
});

test('every ten is a story: it opens quick, never puts two thoughtful levels together and ends in its only hard one, which really is the hardest', () => {
  const median = (xs) => [...xs].sort((x, y) => x - y)[xs.length >> 1];
  for (let first = TEACH + 1; first <= numbered.length; first += 10) {
    if (inExperiment(first) || inExperiment(first + 9)) continue;
    const ten = effort.slice(first - 1, first + 9).map((e) => e.score);
    const name = `levels ${first} to ${first + 9}: ${ten.join(' ')}`;
    assert.ok(ten[0] <= 105 && numbered[first - 1].n <= 8, `${name} opens quick, on a small board`);
    if (first > 21) assert.ok(ten[9] >= HARD, `${name} ends in a hard one`);
    assert.ok(ten.slice(0, 9).every((x) => x < HARD), `${name} has no other hard one`);
    assert.equal(ten[9] >= VERY_HARD, first + 9 >= 100 && (first + 9) % 50 === 0, `${name}: very hard only every fifty`);
    assert.ok(ten.filter((x) => x <= 105).length >= 2, `${name} has room to breathe`);
    assert.ok(ten.slice(0, 9).some((x) => x >= 100), `${name} has something to think about`);
    assert.ok(ten[8] <= 170, `${name}: a breath before the hard one`);
    // what the real times asked for (2026-12-27): the hard one is not one level more of the thoughtful ones
    assert.ok(ten[9] >= 1.5 * median(ten), `${name}: the hard one is 1.5 times the median of its ten`);
    assert.ok(Math.max(...ten.slice(0, 9)) <= SHADOW * ten[9], `${name}: nothing in the ten comes within ${SHADOW} of its hard one`);
    assert.ok(effort[first + 8].knots >= knotsFor(first + 9), `level ${first + 9} has ${effort[first + 8].knots} knots`);
  }
  for (const w of [...WAVES, ...LIGHT]) assert.match(w, /^q(?!.*(ii|ih|mmm|qqq))[qmi]{8}h$/);
});

test('it keeps climbing, by chapters of fifty, and never gets wild', () => {
  const mean = (from, to) => { const xs = effort.slice(from - 1, to).filter((_, i) => !inExperiment(from + i)); return xs.reduce((s, e) => s + e.score, 0) / xs.length; };
  const bands = [[21, 60], [61, 150], [151, 300], [301, 500], [501, 750], [751, 1050]].map(([a, b]) => mean(a, b));
  bands.forEach((m, k) => { if (k) assert.ok(m > bands[k - 1], `${bands}`); });
  for (let c = 101; c + 49 <= numbered.length; c += 50) if (![c - 10, c].some(inExperiment)) assert.ok(mean(c, c + 9) < mean(c - 10, c - 1), `after level ${c - 1} comes a lighter ten`);
  assert.ok(Math.max(...effort.slice(TEACH).filter((_, i) => !inExperiment(TEACH + i + 1)).map((e) => e.score)) <= 480, 'no level is expected to take more than 480 s');
});

test('variety: never the same size four times running, and no wall while the board is empty', () => {
  for (let i = TEACH + 3; i < numbered.length; i++) if (![i - 2, i + 1].some(inExperiment)) assert.ok(new Set(numbered.slice(i - 3, i + 1).map((l) => l.n)).size > 1, `levels ${i - 2} to ${i + 1}`);
  effort.slice(TEACH).forEach((e, i) => !inExperiment(i + TEACH + 1) && assert.ok(e.opening <= (e.score >= VERY_HARD ? KINDS.v.open : KINDS.h.open), `level ${i + TEACH + 1} opens at ${e.opening}`));
  assert.ok(score(241) <= 105, 'the wall players met at 241 is now a quick level');
});

// ---- the timing experiment (tools/gen-experiment.mjs, tools/experiment.json): 60 levels of each player on the same 48 boards ----
const experiment = JSON.parse(readFileSync(join(dir, '..', '..', 'tools', 'experiment.json'), 'utf8'));
const mine = (player) => experiment.levels.filter((l) => l.player === player);
const boardAt = (num) => numbered[num - 1];
const git = (commit, file) => JSON.parse(execFileSync('git', ['show', `${commit}:public/levels/${file}`], { cwd: dir, encoding: 'utf8', maxBuffer: 1e8 })).levels;

test('experiment: 60 levels per player at the numbers of their block, ids stay positional, no mark, difficulty is the score', () => {
  assert.deepEqual(BLOCKS, { a: 121, b: 331 });
  for (const player of ['a', 'b']) {
    const ls = mine(player);
    assert.deepEqual(ls.map((l) => l.num), Array.from({ length: COUNT }, (_, i) => BLOCKS[player] + i));
    for (const l of ls) {
      const level = boardAt(l.num);
      assert.equal(level.id, `e${String(l.num - 60).padStart(4, '0')}`);
      assert.equal(level.hard, undefined, `level ${l.num} has no mark`);
      assert.equal(level.difficulty, humanEffort(level.n, level.regions).score);
      assert.equal(level.n, l.size);
      assert.equal(canonical(level), l.key);
      checkLevel(level);
      checkLogic(level);
    }
  }
});

test('experiment: 48 boards in 3 sizes x 4 bands x 2 of rest x 2 of alternatives, the same for both players, 12 of them coming back', () => {
  const cell = (l) => `${l.size}${l.band}/${l.restCell}/${l.altCell}`;
  const cells = Object.keys(BANDS).flatMap((b) => [8, 9, 10].flatMap((n) => ['low', 'high'].flatMap((r) => ['few', 'many'].map((a) => `${n}${b}/${r}/${a}`))));
  assert.equal(cells.length, 48);
  for (const player of ['a', 'b']) {
    const firsts = mine(player).filter((l) => l.repeatOf === undefined);
    assert.equal(firsts.length, 48);
    assert.deepEqual(firsts.map(cell).sort(), [...cells].sort(), `every cell once for ${player}`);
    assert.equal(new Set(firsts.map((l) => l.key)).size, 48);
    const back = mine(player).filter((l) => l.repeatOf !== undefined);
    assert.equal(back.length, 12);
    assert.deepEqual(back.map((l) => `${l.size}${l.band}`).sort(), [8, 9, 10].flatMap((n) => Object.keys(BANDS).map((b) => `${n}${b}`)).sort(), 'one repeat per size and band');
    for (const l of back) {
      const first = mine(player).find((x) => x.num === l.repeatOf);
      assert.ok(first && first.key === l.key && first.repeatOf === undefined, `level ${l.num} repeats level ${l.repeatOf}`);
      assert.ok(l.num - first.num >= REPEAT_GAP, `level ${l.num} comes back ${l.num - first.num} levels later`);
      assert.notEqual(boardAt(l.num).regions, boardAt(first.num).regions, 'through another symmetry');
    }
  }
  const keys = (player) => mine(player).map((l) => l.key).sort().join();
  assert.equal(keys('a'), keys('b'), 'the same boards in both blocks');
  assert.deepEqual(mine('a').filter((l) => l.repeatOf !== undefined).map((l) => l.key).sort(), mine('b').filter((l) => l.repeatOf !== undefined).map((l) => l.key).sort(), 'the same boards come back');
});

test('experiment: what each cell says is what the board is (band of worst, low or high rest, few or many alternatives)', () => {
  const firsts = mine('a').filter((l) => l.repeatOf === undefined);
  for (const l of experiment.levels) {
    const e = humanEffort(l.size, boardAt(l.num).regions);
    assert.equal(bandOf(e.worst), l.band, `level ${l.num} worst ${e.worst}`);
    assert.equal(e.worst, l.features.worst);
    assert.equal(e.rest, l.features.rest);
  }
  for (const n of [8, 9, 10]) {
    for (const band of Object.keys(BANDS)) {
      const at = (r, a) => firsts.find((l) => l.size === n && l.band === band && l.restCell === r && l.altCell === a).features;
      for (const a of ['few', 'many']) assert.ok(at('low', a).rest < at('high', a).rest, `${n}${band} ${a}: low rest under high rest`);
      for (const r of ['low', 'high']) assert.ok(at(r, 'few').alts < at(r, 'many').alts, `${n}${band} ${r}: few alternatives under many`);
    }
  }
});

test('experiment: symmetries differ so every board string is unique, and no board was ever shipped, daily or calm', () => {
  const regions = experiment.levels.map((l) => boardAt(l.num).regions);
  assert.equal(new Set(regions).size, 120);
  for (const key of new Set(experiment.levels.map((l) => l.key))) {
    const mineOf = experiment.levels.filter((l) => l.key === key);
    assert.equal(new Set(mineOf.map((l) => l.symmetry)).size, mineOf.length, 'every appearance has its own symmetry');
  }
  const ever = new Set([...daily, ...load('calm.json').levels].map(canonical));
  for (const [commit] of SHIPPED) for (const l of git(commit, 'campaign.json').concat(...[0, 1, 2, 3].map((c) => git(commit, `endless-${c}.json`)))) ever.add(canonical(l));
  for (const l of experiment.levels) assert.ok(!ever.has(l.key), `level ${l.num} was shipped before`);
});

test('experiment: the order of each player is mixed, never two heavy levels in a row, opens easy', () => {
  assert.notDeepEqual(mine('a').map((l) => l.key), mine('b').map((l) => l.key), 'each player has an order of their own');
  for (const player of ['a', 'b']) {
    const ls = mine(player);
    assert.ok(ls[0].band === 'A' && ls[0].size === 8 && ls[0].repeatOf === undefined, 'opens with an easy level');
    ls.forEach((l, i) => {
      if (i >= 2 && 'CD'.includes(l.band) && 'CD'.includes(ls[i - 1].band)) assert.ok(!'CD'.includes(ls[i - 2].band), `${player}: three heavy levels at ${l.num}`);
      if (i >= 3) assert.ok(new Set(ls.slice(i - 3, i + 1).map((x) => x.size)).size > 1, `${player}: one size four times at ${l.num}`);
      if (i >= RUN - 1) {
        const run = ls.slice(i - RUN + 1, i + 1);
        assert.equal(new Set(run.map((x) => x.size)).size, 3, `${player}: sizes mixed in the run ending at ${l.num}`);
        assert.equal(new Set(run.map((x) => x.band)).size, 4, `${player}: bands mixed in the run ending at ${l.num}`);
      }
    });
  }
});

test('experiment: everything outside the two blocks is what was shipped in 8c4f502', () => {
  const was = ['campaign', 'endless-0', 'endless-1', 'endless-2', 'endless-3'].flatMap((f) => git('8c4f502', `${f}.json`));
  assert.equal(was.length, numbered.length);
  numbered.forEach((l, i) => { if (!inExperiment(i + 1)) assert.deepEqual(l, was[i], `level ${i + 1} changed`); });
  assert.deepEqual(execFileSync('git', ['diff', '--stat', '8c4f502', '--', 'public/levels/index.json', 'public/levels/daily.json', 'public/levels/calm.json', 'public/levels/campaign.json'], { cwd: dir, encoding: 'utf8' }), '');
});
