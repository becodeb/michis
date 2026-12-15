// Today's ranking among friends: order, ties, my local time, texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rankToday, headline, homeLine, visibleRows, beatenBy, mss, cacheFor } from '../public/js/daily-rank.js';

const me = { id: 'me', name: 'Yo', catSkin: 'naranja' };
const f = (id, ms, hints = 0) => ({ id, name: id.toUpperCase(), catSkin: 'gris', daily: ms == null ? null : { ms, hints } });

test('only players with a time count, best first', () => {
  const rows = rankToday(me, [f('a', 90000), f('b', null), f('c', 60000)], { ms: 75000, hints: 0 });
  assert.deepEqual(rows.map((r) => r.id), ['c', 'me', 'a']);
  assert.deepEqual(rows.map((r) => r.pos), [1, 2, 3]);
});

test('equal times: fewer hints wins; equal time and hints share the position', () => {
  const rows = rankToday(me, [f('a', 60000, 2), f('b', 60000, 0), f('c', 60000, 0)], { ms: 60000, hints: 0 });
  assert.deepEqual(rows.map((r) => r.pos), [1, 1, 1, 4]);
  assert.equal(rows[3].id, 'a');
});

test('my local time overrides a stale server time, and the server time is the fallback', () => {
  const stale = { ...me, daily: { ms: 200000, hints: 0 } };
  assert.equal(rankToday(stale, [f('a', 90000)], { ms: 50000, hints: 1 })[0].ms, 50000);
  assert.equal(rankToday(stale, [f('a', 90000)], null).find((r) => r.isMe).ms, 200000);
  assert.equal(rankToday(me, [f('a', 90000)], null).some((r) => r.isMe), false);
});

test('headline: first, alone, further down', () => {
  assert.equal(headline(rankToday(me, [f('a', 90000)], { ms: 50000, hints: 0 })), '¡Vas primero hoy!');
  assert.equal(headline(rankToday(me, [f('a', null)], { ms: 50000, hints: 0 })), 'Sos el primero en jugar hoy');
  assert.equal(headline(rankToday(me, [f('a', 61000), f('b', 80000), f('c', 70000)], { ms: 90000, hints: 0 })), 'Vas 4.º de 4 · A hizo 1:01');
  assert.equal(headline(rankToday(me, [f('a', 61000)], null)), null);
});

test('home line: played first, played not first, invitation, nothing', () => {
  assert.deepEqual(homeLine(rankToday(me, [f('a', 90000)], { ms: 50000, hints: 0 })), { text: 'Vas primero hoy', invite: false });
  assert.deepEqual(homeLine(rankToday(me, [f('a', 61000)], { ms: 90000, hints: 0 })), { text: 'Gana A · 1:01', invite: false });
  assert.deepEqual(homeLine(rankToday(me, [f('a', 61000), f('b', 99000)], null)), { text: 'A hizo 1:01 · ¿le ganás?', invite: true });
  assert.equal(homeLine(rankToday(me, [f('a', null)], null)), null);
});

test('visible rows: top three, and my row as a fourth when I am further down', () => {
  const rows = rankToday(me, [f('a', 10000), f('b', 20000), f('c', 30000), f('d', 40000)], { ms: 50000, hints: 0 });
  assert.deepEqual(visibleRows(rows).map((r) => r.id), ['a', 'b', 'c', 'me']);
  assert.deepEqual(visibleRows(rankToday(me, [f('a', 10000), f('b', 20000)], { ms: 15000, hints: 0 })).map((r) => r.id), ['a', 'me', 'b']);
});

test('beatenBy: the friend right above my previous position that I now pass', () => {
  const friends = [f('a', 40000), f('b', 70000), f('c', 80000)];
  const before = rankToday(me, friends, { ms: 100000, hints: 0 });
  const after = rankToday(me, friends, { ms: 60000, hints: 0 });
  assert.equal(beatenBy(before, after), 'C'); // I was 4th, now 2nd: the one just above me before was C
  assert.equal(beatenBy(rankToday(me, friends, null), after), 'C', 'no previous time: everyone was above me');
  assert.equal(beatenBy(after, after), null, 'nothing changed');
  assert.equal(beatenBy(before, rankToday(me, friends, { ms: 100000, hints: 0 })), null);
});

test('mss and the cache date', () => {
  assert.equal(mss(75999), '1:15');
  assert.equal(cacheFor({ date: '2026-12-15', friends: [] }, '2026-12-15').date, '2026-12-15');
  assert.equal(cacheFor({ date: '2026-12-14', friends: [] }, '2026-12-15'), null);
  assert.equal(cacheFor({ friends: [] }, '2026-12-15'), null);
});
