import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextHint, applyTargets } from '../public/js/hints.js';

const pack = (f) => JSON.parse(readFileSync(new URL(`../public/levels/${f}.json`, import.meta.url), 'utf8')).levels;
const M = (s) => Uint8Array.from(s, Number);
const lv = (id, n, regions, solution) => ({ id, n, regions, solution });
const C001 = lv('c001', 5, 'aaaaaabaaaaaaacaddaceddaa', [3, 1, 4, 2, 0]);
const C004 = lv('c004', 5, 'aaaaaacabbccaddccaddceddd', [2, 4, 0, 3, 1]);
const C006 = lv('c006', 6, 'abbbbbbbbcbbccccbdecbcbdeebbbbeeffbb', [0, 4, 2, 5, 1, 3]);
const C007 = lv('c007', 6, 'aaaaaaacabbaacbbdaabbbddaaeafdaaaafd', [0, 3, 1, 5, 2, 4]);
const C009 = lv('c009', 6, 'aaaaabaccabbacccbbcccdbbccfdeecfffee', [0, 4, 1, 3, 5, 2]);
const C016 = lv('c016', 7, 'aaabbbbbbbbbbbcbbebbbcceeedefceeeeeffeeeeeffeeegg', [2, 4, 0, 5, 3, 1, 6]);
const C020 = lv('c020', 7, 'cdaebbbcddeeebcddeeeeffddeeeffffgeeffffgeeffffggg', [2, 6, 0, 3, 5, 1, 4]);
const C025 = lv('c025', 8, 'addddbbbccccdbdbccccdddgcccddgggccddeeggccffggggccffghghffffghhh', [0, 7, 1, 3, 5, 2, 4, 6]);

test('mistake: a cat off the solution is removed first', () => {
  const marks = M('0'.repeat(25)); marks[0] = 2;
  const h = nextHint(C001, marks);
  assert.equal(h.kind, 'mistake');
  assert.equal(h.text, 'Este gato no va acá.');
  assert.deepEqual(h.targets, [{ i: 0, mark: 'remove' }]);
});

test('mistake: a cross on a solution cell', () => {
  const marks = M('0'.repeat(25)); marks[3] = 1; // row 0 solution is column 3
  const h = nextHint(C001, marks);
  assert.equal(h.kind, 'mistake');
  assert.equal(h.text, 'Acá no va una cruz.');
  assert.deepEqual(h.targets, [{ i: 3, mark: 'remove' }]);
});

test('T1 pending: a placed cat that has not crossed its cells yet', () => {
  const marks = M('0'.repeat(25)); marks[5 + 1] = 2; // row 1, col 1: right cat of c001
  const h = nextHint(C001, marks);
  assert.equal(h.kind, 'pending');
  assert.ok(h.targets.length > 5 && h.targets.every((t) => t.mark === 'x' && marks[t.i] === 0));
  assert.ok(!h.targets.some((t) => t.i === 6));
  assert.deepEqual(h.focus.cells.slice(0, 1), [6]);
});

test('T2 single in a region', () => {
  const h = nextHint(C001, new Uint8Array(25)); // region b has one cell
  assert.equal(h.kind, 'single');
  assert.equal(h.text, 'Solo queda un lugar en este color.');
  assert.deepEqual(h.targets, [{ i: 6, mark: 'cat' }]);
  assert.equal(h.focus.regions.length, 1);
});

test('T2 single in a column and in a row', () => {
  let h = nextHint(C001, M('1110012111111001100021111'));
  assert.equal(h.kind, 'single'); assert.equal(h.text, 'Solo queda un lugar en esta columna.'); assert.equal(h.focus.cols.length, 1);
  h = nextHint(C001, M('1110012111111101121121111'));
  assert.equal(h.kind, 'single'); assert.equal(h.text, 'Solo queda un lugar en esta fila.'); assert.equal(h.focus.rows.length, 1);
});

test('T3: a colour confined to one line clears the rest of that line', () => {
  const h = nextHint(C006, M('211111110000100000100000100000100000'));
  assert.equal(h.kind, 'confine');
  assert.match(h.text, /^Este color solo entra en esta fila/);
  assert.equal(h.focus.regions.length, 1); assert.equal(h.focus.rows.length, 1);
  assert.ok(h.targets.length > 0 && h.targets.every((t) => t.mark === 'x'));
});

test('T3 reverse: a line holding one colour clears that colour elsewhere', () => {
  const h = nextHint(C004, M('1100011000211111110012111'));
  assert.equal(h.kind, 'confine');
  assert.match(h.text, /^Esta columna solo tiene este color/);
  assert.equal(h.focus.cols.length, 1); assert.equal(h.focus.regions.length, 1);
});

test('T3 in a column', () => {
  const h = nextHint(C007, M('001011001011001011111112112111111121'));
  assert.equal(h.kind, 'confine');
  assert.match(h.text, /^Este color solo entra en esta columna: el resto de la columna se tacha/);
});

test('T4: k colours in k lines mention k', () => {
  let h = nextHint(C009, M('000100000100000100000000000000000100'));
  assert.equal(h.kind, 'group');
  assert.equal(h.text, 'Estos 2 colores solo entran en estas 2 filas: el resto se tacha.');
  assert.equal(h.focus.rows.length, 2); assert.equal(h.focus.regions.length, 2);
  h = nextHint(C016, M('0001111000001101101111111121000011100000111111112'));
  assert.equal(h.kind, 'group');
  assert.equal(h.text, 'Estos 2 colores solo entran en estas 2 columnas: el resto se tacha.');
});

test('T4 reverse: k lines holding only k colours', () => {
  const h = nextHint(C025, M('2111111111111010100000001000000011110011100000001000000010000000'));
  assert.equal(h.kind, 'group');
  assert.equal(h.text, 'Estas 2 columnas solo tienen estos 2 colores: el resto se tacha.');
  assert.equal(h.focus.cols.length, 2); assert.equal(h.focus.regions.length, 2);
});

test('T5: a cat here would leave a line without room', () => {
  const h = nextHint(C020, M('1121111111111221111111112111101110110110011011011'));
  assert.equal(h.kind, 'lookahead');
  assert.match(h.text, /^Un gato acá dejaría esta columna sin lugar\.$/);
  assert.equal(h.targets.length, 1); assert.equal(h.targets[0].mark, 'x');
  assert.equal(h.focus.cols.length, 1);
});

test('every hint changes the board and solved boards give no hint', () => {
  for (const level of pack('campaign').slice(0, 12)) {
    const marks = new Uint8Array(level.n * level.n);
    let h; let guard = 0;
    while ((h = nextHint(level, marks)) && guard++ < 400) {
      const before = marks.join('');
      applyTargets(marks, h.targets);
      assert.notEqual(marks.join(''), before, `${level.id} ${h.kind} is a no-op`);
      assert.ok(h.text.split(/\s+/).length <= 14, h.text);
    }
    assert.equal(nextHint(level, marks), null);
  }
});

test('following hints from an empty board solves the campaign and endless levels, without the fallback', () => {
  const levels = [...pack('campaign'), ...pack('endless-0').slice(0, 15), ...pack('endless-2').slice(0, 5)];
  let fallback = 0;
  for (const level of levels) {
    const marks = new Uint8Array(level.n * level.n);
    let h; let guard = 0;
    while ((h = nextHint(level, marks)) && guard++ < 1000) {
      if (h.kind === 'reveal') fallback++;
      applyTargets(marks, h.targets);
    }
    const cats = [...marks].flatMap((v, i) => (v === 2 ? [i] : []));
    assert.deepEqual(cats.map((i) => i % level.n), level.solution, level.id);
  }
  assert.equal(fallback, 0);
});

test('fallback: reveals a solution cell when no deduction applies', () => {
  const level = lv('t', 4, 'aaaabbbbccccdddd', [1, 3, 0, 2]); // several solutions: nothing is deducible
  const h = nextHint(level, new Uint8Array(16));
  assert.equal(h.kind, 'reveal');
  assert.equal(h.text, 'Acá va un gato.');
  assert.deepEqual(h.targets, [{ i: 1, mark: 'cat' }]);
});
