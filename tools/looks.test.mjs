// The looks (public/js/looks.js): what is kept, what can be worn, and that a broken or old save never breaks anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, NAME_COLOURS, SLOTS, allowed, choices, choose, cleanLooks, discover, isNameColour } from '../public/js/looks.js';

const NONE = { found: [], news: [], board: null, wear: null, name: null, party: null };

test('an old, missing or broken save has nothing found and nothing on', () => {
  for (const raw of [undefined, null, 'x', 7, [], {}, { found: 'mono' }, { found: null, wear: 'mono' }, { found: [3, {}, null] }]) assert.deepEqual(cleanLooks(raw), NONE);
});

test('only what was found can be on, and only in its place', () => {
  assert.deepEqual(cleanLooks({ found: ['mono', 'mono'], wear: 'mono', board: 'mono', name: 'rosa', news: ['mono', 'colcha'] }), { found: ['mono'], news: ['mono'], board: null, wear: 'mono', name: null, party: null });
  assert.equal(cleanLooks({ found: ['color'], name: '__proto__' }).name, null);
  assert.equal(cleanLooks({ found: ['color'], name: 'azul' }).name, 'azul');
  assert.equal(allowed(['mono'], 'wear', 'bufanda'), false);
});

test('an id of a newer version is kept, not worn', () => {
  const s = cleanLooks({ found: ['galera', 'mono'], wear: 'galera', news: ['galera'] });
  assert.deepEqual(s, { found: ['galera', 'mono'], news: [], board: null, wear: null, name: null, party: null });
  assert.deepEqual(choices(s, 'wear'), ['mono']);
});

test('what is found is put on right away, once', () => {
  let s = NONE;
  for (const id of Object.keys(LOOKS)) {
    s = discover(s, id);
    assert.equal(s[LOOKS[id].slot], id === 'color' ? Object.keys(NAME_COLOURS)[0] : id);
  }
  assert.deepEqual(s.news, Object.keys(LOOKS));
  const off = choose(s, 'wear', null);
  assert.equal(off.wear, null);
  assert.equal(discover(off, 'mono'), off, 'finding it again changes nothing');
  assert.equal(discover(s, 'nope'), s);
  assert.deepEqual(cleanLooks(JSON.parse(JSON.stringify(s))), s, 'it survives being stored');
});

test('choosing never puts on what is not there', () => {
  const s = discover(NONE, 'mono');
  assert.equal(choose(s, 'wear', 'flores'), s);
  assert.equal(choose(s, 'found', null), s);
  assert.equal(choose(s, 'name', 'azul'), s);
  assert.deepEqual(SLOTS.map((slot) => choices(s, slot)), [[], ['mono'], [], []]);
});

test('name colours are a closed list', () => {
  for (const id of Object.keys(NAME_COLOURS)) assert.ok(isNameColour(id));
  for (const id of ['', 'red', '#fff', 'constructor', null, 3, ['rosa']]) assert.ok(!isNameColour(id));
});
