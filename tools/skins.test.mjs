import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SKINS } from '../public/js/art.js';
import * as store from '../public/js/storage.js';
import { SKIN_AT, SKIN_ORDER, nextTarget, recordSolve, skinUnlocked, unlockedSkins, unseenSkins } from '../public/js/progress.js';

const at = (done) => { const d = store.get(); d.progress.next = done + 1; d.progress.best = {}; d.unlocked = []; d.medals = []; };
beforeEach(() => { store.get().seen = ['naranja']; });

test('saves store positions: the first ten cats keep theirs, new ones come after', () => {
  assert.deepEqual(SKINS.slice(0, 10).map((s) => s.id), ['naranja', 'carbon', 'siames', 'tricolor', 'nube', 'copito', 'smoking', 'tigre', 'carey', 'miel']);
  assert.deepEqual(SKIN_AT.slice(0, 10), [0, 4, 10, 20, 35, 60, 100, 150, 250, 400]);
  assert.equal(SKIN_AT.length, SKINS.length);
  assert.equal(new Set(SKIN_AT).size, SKIN_AT.length);
});

test('the cats wake up in level order', () => {
  const order = SKIN_ORDER.map((i) => [SKINS[i].id, SKIN_AT[i]]);
  assert.deepEqual(order.slice(7), [['tigre', 150], ['bengala', 200], ['carey', 250], ['esfinge', 300], ['canela', 350], ['miel', 400], ['luna', 500]]);
});

test('the next target follows the levels, then the medals', () => {
  for (const [done, id, remaining] of [[0, 'carbon', 4], [199, 'bengala', 1], [200, 'carey', 50], [260, 'esfinge', 40], [349, 'canela', 1], [400, 'luna', 100]]) {
    at(done); const t = nextTarget();
    assert.deepEqual([t.kind, t.skin.id, t.remaining], ['skin', id, remaining]);
    assert.ok(t.ratio >= 0 && t.ratio < 1);
  }
  at(260); assert.equal(nextTarget().ratio, 0.2);
  at(500); assert.deepEqual([nextTarget().kind, nextTarget().medal], ['medal', 750]);
});

test('solving a level wakes its cat, and a medal can come with it', () => {
  at(199); const r = recordSolve(200, 5000, 0, 0);
  assert.equal(r.newSkin.id, 'bengala'); assert.equal(r.milestone, 'medal');
  at(349); assert.equal(recordSolve(350, 5000, 0, 0).newSkin.id, 'canela');
  at(350); assert.equal(recordSolve(351, 5000, 0, 0).newSkin, null);
});

test('who was already past a new cat finds it awake and new', () => {
  at(213); store.get().seen = SKINS.slice(0, 8).map((s) => s.id);
  assert.deepEqual(unseenSkins().map((s) => s.id), ['bengala']);
  assert.equal(unlockedSkins().length, 9);
  assert.equal(skinUnlocked(8), false);
});
