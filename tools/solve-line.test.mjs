import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveLine } from '../public/js/levels.js';
import { isMistake } from '../public/js/rules.js';

test('the win line tells hints and errors, in singular and plural', () => {
  assert.equal(solveLine(0, 0), 'Sin pistas ni errores, bien ahí.');
  assert.equal(solveLine(0, 1), 'Sin pistas, con un error.');
  assert.equal(solveLine(0, 3), 'Sin pistas, con 3 errores.');
  assert.equal(solveLine(1, 0), 'Con una pista, sin errores.');
  assert.equal(solveLine(2, 1), 'Con 2 pistas y un error.');
  assert.equal(solveLine(1, 4), 'Con una pista y 4 errores.');
});

test('a cat is a mistake exactly when it is off the solution', () => {
  const solution = [1, 3, 0, 2];
  const right = [1, 7, 8, 14];
  for (let i = 0; i < 16; i++) assert.equal(isMistake(4, solution, i), !right.includes(i));
});
