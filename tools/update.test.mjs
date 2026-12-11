// The pure decisions behind js/update.js: when a reload is safe, and never twice for the same build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeMoment, swapDecision } from '../public/js/update.js';

test('a reload is safe at home with no sheet open, and never inside a level or with a sheet', () => {
  assert.equal(isSafeMoment({ route: 'home', sheetOpen: false, hidden: false }), true);
  assert.equal(isSafeMoment({ route: '', sheetOpen: false, hidden: false }), true);
  assert.equal(isSafeMoment({ route: 'home', sheetOpen: true, hidden: false }), false);
  assert.equal(isSafeMoment({ route: 'home', sheetOpen: true, hidden: true }), false);
  for (const route of ['play', 'daily']) for (const hidden of [false, true]) assert.equal(isSafeMoment({ route, sheetOpen: false, hidden }), false, `${route} hidden=${hidden}`);
});

test('another screen is only safe while the page is hidden', () => {
  for (const route of ['friends', 'collection', 'group']) {
    assert.equal(isSafeMoment({ route, sheetOpen: false, hidden: false }), false);
    assert.equal(isSafeMoment({ route, sheetOpen: false, hidden: true }), true);
  }
});

test('one reload per build: waits for a safe moment, goes once, never again from the same build', () => {
  assert.equal(swapDecision({ from: null, build: 'a', safe: false }), 'wait');
  assert.equal(swapDecision({ from: null, build: 'a', safe: true }), 'go');
  assert.equal(swapDecision({ from: 'a', build: 'a', safe: true }), 'drop', 'reloaded from a and still on a: stop, even at a safe moment');
  assert.equal(swapDecision({ from: 'a', build: 'a', safe: false }), 'drop');
  assert.equal(swapDecision({ from: 'a', build: 'b', safe: true }), 'go', 'a later build may reload again');
});
