import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countSolutions, logicalSolve, grade } from './solver.mjs';

const UNIQUE = 'aaaa' + 'abbb' + 'cccc' + 'cddd';
const MANY = 'aaaa' + 'bbbb' + 'cccc' + 'dddd'; // row regions: both 4x4 permutations work
const NONE = 'abab' + 'abab' + 'cdcd' + 'cdcd'; // unsolvable
const FIVE = 'aaaaaaaabbaacbbdddddddded'; // unique 5x5, solution [1,4,2,0,3]

test('countSolutions: unique board', () => {
  assert.equal(countSolutions(4, UNIQUE, 10), 1);
  assert.equal(countSolutions(5, FIVE, 10), 1);
});

test('countSolutions: several solutions and the limit', () => {
  assert.equal(countSolutions(4, MANY, 10), 2);
  assert.equal(countSolutions(4, MANY, 1), 1);
});

test('countSolutions: unsolvable board', () => {
  assert.equal(countSolutions(4, NONE, 10), 0);
});

test('logicalSolve solves unique boards', () => {
  assert.equal(logicalSolve(4, UNIQUE).solved, true);
  const res = logicalSolve(5, FIVE);
  assert.equal(res.solved, true);
  assert.ok(res.maxTechnique >= 1 && res.maxTechnique <= 5);
  assert.ok(grade(res) > 0);
});

test('logicalSolve never "solves" boards with several or no solutions', () => {
  assert.equal(logicalSolve(4, MANY).solved, false);
  assert.equal(logicalSolve(4, NONE).solved, false);
});

test('grade grows with the hardest technique used', () => {
  const easy = { steps: [{ technique: 1 }, { technique: 2 }], maxTechnique: 2 };
  const hard = { steps: [{ technique: 1 }, { technique: 5 }], maxTechnique: 5 };
  assert.ok(grade(hard) > grade(easy));
});
