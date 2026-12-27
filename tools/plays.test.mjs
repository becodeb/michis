import test from 'node:test';
import assert from 'node:assert/strict';
import { WHY_VERSION } from './reasons.mjs';
import { validPlay, summarizePlays, summarizeReasons, inRange, MAX_MOVES, IDLE_MS, LONG_MS, buildBestIndex, bestOf, validBestQuery, HISTORY_BOARD_MAX } from '../plays.mjs';
import { ranks, spearman, disagreements } from '../scripts/plays-report.mjs';

let seq = 0;
/** A run of campaign level 7 (a 5x5 board). */
function run(over = {}) {
  seq++;
  return {
    v: 1, id: seq.toString(16).padStart(16, '0'), iid: 'aaaaaa111111', mode: 'campaign', num: 7, sig: 'c007:abc', n: 5, end: 'win', ms: 20000, hints: 0, errors: 0,
    resumed: false, marksAtStart: 0, moves: [[2000, 3, 'c', 1], [5000, 9, 'x', 1], [9000, 12, 'c', 2], [20000, 20, 'c', 3]], ...over,
  };
}

/** Moves every 10 s up to `ms`: a run with no gap long enough to be a phone left on. */
const steady = (ms) => Array.from({ length: Math.ceil(ms / 10000) }, (_, i) => [Math.min(ms, (i + 1) * 10000), i % 25, 'x', 1]);

test('validPlay: a good run comes back clean, with only the known fields', () => {
  const clean = validPlay({ ...run(), name: 'Eze', token: 'secret', country: 'AR', extra: { a: 1 } });
  assert.deepEqual(Object.keys(clean).sort(), Object.keys(run()).sort());
  assert.deepEqual(clean.moves, run().moves);
  assert.equal(clean.name, undefined);
  const daily = validPlay(run({ mode: 'daily', num: 0, date: '2026-12-26', sig: 'd001:x1' }));
  assert.equal(daily.date, '2026-12-26');
  assert.equal(validPlay({ ...run(), date: '2026-12-26' }).date, undefined, 'a date only belongs to a daily');
  assert.equal(validPlay(run({ cut: true })).cut, true);
  assert.equal('cut' in validPlay(run({ cut: false })), false);
});

test('validPlay: strict types and ranges', () => {
  const no = (over, why) => assert.throws(() => validPlay(typeof over === 'function' ? over(run()) : run(over)), why);
  no({ v: 2 }, /version/);
  no({ id: 'XYZ' }, /id/);
  no({ id: 'a'.repeat(15) }, /id/);
  no({ iid: 'bad id!' }, /iid/);
  no({ iid: 5 }, /iid/);
  no({ mode: 'hard' }, /mode/);
  no({ num: 0 }, /num/);
  no({ num: '7' }, /num/);
  no({ mode: 'daily', num: 0, sig: 'd001:x1' }, /date/);
  no({ mode: 'daily', num: 3, date: '2026-12-26', sig: 'd001:x1' }, /num/);
  no({ mode: 'daily', num: 0, date: '2026-02-31', sig: 'd001:x1' }, /date/);
  no({ sig: 'no colon' }, /sig/);
  no({ n: 2 }, /n must/);
  no({ n: 5.5 }, /n must/);
  no({ end: 'won' }, /end/);
  no({ ms: -1 }, /ms/);
  no({ ms: 86_400_001 }, /ms/);
  no({ hints: 201 }, /hints/);
  no({ errors: 1.5 }, /errors/);
  no({ resumed: 'no' }, /resumed/);
  no({ marksAtStart: 26 }, /marksAtStart/);
  no({ cut: 1 }, /cut/);
  no({ moves: 'x' }, /moves/);
  no({ moves: Array.from({ length: MAX_MOVES + 1 }, (_, i) => [i, 0, 'x', 1]) }, /moves/);
  no({ moves: [[1, 0, 'x']] }, /move is/);
  no({ moves: [[1, 25, 'x', 1]] }, /cell/);
  no({ moves: [[1, 0, 'q', 1]] }, /invalid move/);
  no({ moves: [[1, 0, 'xx', 1]] }, /invalid move/);
  no({ moves: [[1, 0, 'x', 26]] }, /count/);
  no({ moves: [[5, 0, 'x', 1], [4, 1, 'x', 1]] }, /move time/); // time never goes back
  assert.throws(() => validPlay(null), /object/);
  assert.throws(() => validPlay([]), /object/);
  assert.throws(() => validPlay({ ...run(), kind: 'other' }), /kind/);
  assert.equal(validPlay(run({ moves: Array.from({ length: MAX_MOVES }, (_, i) => [i, 0, 'x', 1]) })).moves.length, MAX_MOVES);
});

test('validPlay: the board of the run is optional (1.20.0 did not send it) and must be exactly n*n letters up to the n-th', () => {
  const regions = 'abcde'.repeat(5);
  assert.equal(validPlay(run({ regions })).regions, regions);
  assert.equal('regions' in validPlay(run()), false);
  assert.deepEqual(Object.keys(validPlay(run({ regions }))).sort(), [...Object.keys(run()), 'regions'].sort());
  const no = (r) => assert.throws(() => validPlay(run({ regions: r })), /regions/, String(r));
  for (const r of ['abcde'.repeat(4), 'abcde'.repeat(6), 'abcdf'.repeat(5), 'ABCDE'.repeat(5), 'abcd '.repeat(5), 'abcd-'.repeat(5), '', 5, null, ['a'], { a: 1 }, 'abcde'.repeat(5) + '\n']) no(r);
  assert.equal(validPlay(run({ n: 14, regions: 'abcdefghijklmn'.repeat(14), marksAtStart: 0 })).n, 14);
  assert.throws(() => validPlay(run({ n: 14, regions: 'abcdefghijklmo'.repeat(14) })), /regions/); // the 15th letter is too many
  assert.throws(() => validPlay(run({ n: 3, regions: 'abcabcabd' })), /regions/);
  assert.equal(validPlay({ ...run({ regions }), why: [['one-colour', 0, 1, 1, 0, 0, 0]] }).why, undefined, 'a client cannot send what the server works out');
});

test('validPlay: a history lists the times of levels 1 to 230, once each', () => {
  const h = { v: 1, kind: 'history', iid: 'aaaaaa111111', times: [[1, 30000, 0, 0], [230, 90000, 2, 1]] };
  assert.deepEqual(validPlay({ ...h, name: 'x' }), h);
  assert.throws(() => validPlay({ ...h, times: [[231, 1000, 0, 0]] }), /num/);
  assert.throws(() => validPlay({ ...h, times: [[0, 1000, 0, 0]] }), /num/);
  assert.throws(() => validPlay({ ...h, times: [[1, 1000, 0, 0], [1, 2000, 0, 0]] }), /twice/);
  assert.throws(() => validPlay({ ...h, times: [] }), /times/);
  assert.throws(() => validPlay({ ...h, times: [[1, 1000, 0]] }), /time is/);
  assert.throws(() => validPlay({ ...h, iid: 'no' }), /iid/);
});

const campaign = (records) => summarizePlays(records, 'campaign');
const levelOf = (summary, num = 7) => summary.levels.find((l) => l.num === num);

test('summarizePlays: counts, medians of clean wins, and the clean ones only', () => {
  const rs = [
    run({ iid: 'p1p1p1', ms: 10000 }),
    run({ iid: 'p2p2p2', ms: 20000, hints: 1, errors: 1 }),
    run({ iid: 'p3p3p3', ms: 40000, hints: 2, errors: 0 }),
    run({ iid: 'p4p4p4', ms: 5000, resumed: true }), // a resumed win counts as a win, but not in the times
    run({ iid: 'p5p5p5', end: 'leave', ms: 3000 }),
    run({ iid: 'p6p6p6', end: 'lost', ms: 8000 }),
  ];
  const l = levelOf(campaign(rs));
  assert.equal(l.sig, 'c007:abc');
  assert.equal(l.n, 5);
  assert.equal(l.plays, 6);
  assert.equal(l.players, 6);
  assert.equal(l.wins, 4);
  assert.equal(l.lost, 1);
  assert.equal(l.left, 1);
  assert.equal(l.clean, 3);
  assert.equal(l.ms, 20000);
  assert.equal(l.hints, 1);
  assert.equal(l.errors, 0.33);
  assert.equal(l.firstCat, 2000);
});

test('summarizePlays: a run id counts once (the last line wins) and so does a player on a level', () => {
  const snap = run({ iid: 'p1p1p1', end: 'leave', ms: 7000 });
  const done = { ...snap, end: 'win', ms: 30000 };
  const again = run({ iid: 'p1p1p1', ms: 5000 }); // the same player winning it again: the first win is theirs
  const other = run({ iid: 'p2p2p2', ms: 50000 });
  const l = levelOf(campaign([snap, done, again, other]));
  assert.equal(l.plays, 3);
  assert.equal(l.players, 2);
  assert.equal(l.wins, 3);
  assert.equal(l.left, 0);
  assert.equal(l.clean, 2);
  assert.equal(l.ms, 40000); // 30000 and 50000: the later win of p1 does not count
});

test('summarizePlays: pace is each player against their own median, so slow and fast people compare', () => {
  // a fast player (about 10 s) and a slow one (about 100 s) over levels 1 to 3; on level 3 both are twice as slow as usual
  const rs = [];
  for (const [iid, base] of [['fast11', 10000], ['slow22', 100000]]) {
    for (const [num, k] of [[1, 1], [2, 1], [3, 2], [4, 0.5]]) rs.push(run({ iid, num, sig: `c00${num}:q`, ms: base * k, moves: steady(base * k) }));
  }
  const s = campaign(rs);
  // own median of each player: sorted 0.5, 1, 1, 2 (times base) -> 1 * base
  assert.equal(levelOf(s, 3).pace, 2);
  assert.equal(levelOf(s, 4).pace, 0.5);
  assert.equal(levelOf(s, 1).pace, 1);
  assert.notEqual(levelOf(s, 3).ms, levelOf(s, 4).ms);
});

test('summarizePlays: a player with fewer than three levels has no pace', () => {
  const l = levelOf(campaign([run({ iid: 'a1a1a1' }), run({ iid: 'a1a1a1', num: 8, sig: 'c008:q' })]));
  assert.equal(l.pace, null);
  assert.equal(l.ms, 20000);
});

test('summarizePlays: the wait before each cat, by the cats already on the board, and the slowest one', () => {
  const moves = (...ts) => ts.map((t, i) => [t, i, 'c', i + 1]);
  const rs = [
    run({ iid: 'w1w1w1', moves: moves(1000, 4000, 5000, 15000, 16000) }), // waits 1000 3000 1000 10000 1000
    run({ iid: 'w2w2w2', moves: moves(3000, 4000, 9000, 10000, 11000) }), // 3000 1000 5000 1000 1000
    run({ iid: 'w3w3w3', moves: moves(2000, 4000, 5000, 6000, 12000) }), // 2000 2000 1000 1000 6000
  ];
  const l = levelOf(campaign(rs));
  assert.deepEqual(l.waits, [2000, 2000, 1000, 1000, 1000]);
  assert.deepEqual(l.slowest, { at: 3, ms: 6000 }); // longest waits: 10000 (before cat 4), 5000 (before cat 3), 6000 (before cat 5): median at 3, ms 6000
  assert.equal(l.firstCat, 2000);
});

test('summarizePlays: a retry in one run counts the first time a number of cats came up, and a cut run has no waits', () => {
  const moves = [[1000, 0, 'c', 1], [2000, 0, 'r', 1], [9000, 0, 'c', 1], [10000, 1, 'c', 2]];
  const l = levelOf(campaign([run({ moves }), run({ iid: 'cut111', cut: true, moves: [[500, 0, 'c', 1]] })]));
  assert.deepEqual(l.waits.slice(0, 2), [1000, 1000]);
  assert.equal(l.clean, 2);
  assert.equal(l.firstCat, 1000);
});

test('summarizePlays: modes are apart, and daily levels are told apart by sig', () => {
  const rs = [
    run(), run({ mode: 'calm', num: 7, sig: 't007:z' }),
    run({ iid: 'd1d1d1', mode: 'daily', num: 0, date: '2026-12-25', sig: 'd001:x1' }),
    run({ iid: 'd2d2d2', mode: 'daily', num: 0, date: '2026-12-26', sig: 'd002:x2' }),
    run({ iid: 'd3d3d3', mode: 'daily', num: 0, date: '2027-01-30', sig: 'd002:x2' }), // the same board on another day
  ];
  assert.equal(summarizePlays(rs, 'campaign').levels.length, 1);
  assert.equal(summarizePlays(rs, 'calm').levels[0].sig, 't007:z');
  const d = summarizePlays(rs, 'daily');
  assert.deepEqual(d.levels.map((l) => [l.num, l.sig, l.plays]), [[0, 'd001:x1', 1], [0, 'd002:x2', 2]]);
});

test('summarizePlays: histories give their own totals, apart from the live ones', () => {
  const times = (k) => Array.from({ length: 4 }, (_, i) => [i + 1, (i + 1 === 3 ? 2 : 1) * k, 0, 0]);
  const hs = [
    { v: 1, kind: 'history', iid: 'h1h1h1', times: times(10000) },
    { v: 1, kind: 'history', iid: 'h2h2h2', times: times(100000) },
    { v: 1, kind: 'history', iid: 'h2h2h2', times: times(1) }, // a second one from the same phone is ignored
  ];
  const s = campaign([...hs, run()]);
  assert.equal(s.levels.length, 1);
  const three = s.history.find((h) => h.num === 3);
  assert.equal(three.players, 2);
  assert.equal(three.pace, 2);
  assert.equal(three.ms, 110000); // 20000 and 200000
  assert.deepEqual(summarizePlays(hs, 'calm').history, []);
});

test('summarizePlays: nothing that names a player or a run, a day or a record is in the answer', () => {
  const rs = [run({ iid: 'secret111111' }), run({ iid: 'secret222222', mode: 'daily', num: 0, date: '2026-12-26', sig: 'd001:x1' }),
    { v: 1, kind: 'history', iid: 'secret333333', times: [[1, 5000, 0, 0]] }];
  for (const mode of ['campaign', 'daily', 'calm']) {
    const text = JSON.stringify(summarizePlays(rs, mode));
    assert.ok(!/secret|"iid"|"id"|"date"|2026-12|"moves"|"at":\d{9}/.test(text), `${mode}: ${text}`);
    for (const r of rs) if (r.id) assert.ok(!text.includes(r.id));
  }
});

test('summarizePlays: skips what is not a record and ranges keep the levels asked for', () => {
  const rs = [null, 'x', 5, run({ num: 3, sig: 'c003:a' }), run({ num: 7 }), run({ num: 12, sig: 'c012:a' })];
  const s = campaign(rs);
  assert.deepEqual(s.levels.map((l) => l.num), [3, 7, 12]);
  assert.deepEqual(inRange(s, 5, 10).levels.map((l) => l.num), [7]);
  assert.deepEqual(inRange(s, 7, null).levels.map((l) => l.num), [7, 12]);
  assert.deepEqual(inRange(s, null, 3).levels.map((l) => l.num), [3]);
  assert.equal(inRange(s), s);
  const d = summarizePlays([run({ mode: 'daily', num: 0, date: '2026-12-26', sig: 'd001:x1' })], 'daily');
  assert.equal(inRange(d, 5, 10).levels.length, 1, 'daily levels have no number to range over');
});

test('the report: ranks with ties, Spearman and the levels that disagree most', () => {
  assert.deepEqual(ranks([10, 30, 20, 20]), [1, 4, 2.5, 2.5]);
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
  assert.equal(spearman([1], [1]), null);
  const rows = Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), pace: i + 1, score: i + 1 }));
  rows[2].pace = 20; // much slower than its score says
  rows[8].pace = 0; // much faster
  const d = disagreements(rows, 1);
  assert.equal(d.slower[0].label, '3');
  assert.equal(d.faster[0].label, '9');
  assert.deepEqual(disagreements(rows.map((r) => ({ ...r, pace: r.score })), 3), { slower: [], faster: [] });
});

// ---------- what each deduction costs ----------
/** One finding as the server stores it: [by, kind, price, wait, pause, first, hinted, cats, cells] */
const cat = (kind, price, wait, { by = 'x', first = 0, hinted = 0, pause = wait, cats = 3, cells = 1 } = {}) => [by, kind, price, wait, pause, first, hinted, cats, cells];
const plain = (n, wait = 1000) => Array.from({ length: n }, () => cat('one-colour', 0, wait, { by: 'c', cells: 0 }));
const why = (...f) => ({ v: WHY_VERSION, f });

test('validPlay: a move may carry the cells it changed (cell * 4 + mark), within the board, the move and the run', () => {
  const regions = 'abcde'.repeat(5);
  const ok = validPlay(run({ regions, moves: [[1000, 3, 'x', 2, [13, 17]], [2000, 3, 'u', 2, [12, 16]], [3000, 9, 'c', 1]] }));
  assert.deepEqual(ok.moves, [[1000, 3, 'x', 2, [13, 17]], [2000, 3, 'u', 2, [12, 16]], [3000, 9, 'c', 1]]);
  assert.deepEqual(validPlay(run({ moves: [[5, 3, 'u', 1, []]] })).moves, [[5, 3, 'u', 1, []]]);
  assert.equal(validPlay(run()).moves.every((m) => m.length === 4), true, 'records of 1.20 and 1.21 stay valid');
  const no = (moves) => assert.throws(() => validPlay(run({ moves })), /codes|code|move is/, JSON.stringify(moves).slice(0, 50));
  no([[1, 0, 'x', 2, [100]]]); // 25 cells * 4 = 100: the first code out of the board
  no([[1, 0, 'x', 2, [-1]]]);
  no([[1, 0, 'x', 2, [1.5]]]);
  no([[1, 0, 'x', 2, ['4']]]);
  no([[1, 0, 'x', 2, 'no']]);
  no([[1, 0, 'x', 2, Array(26).fill(1)]]); // more than n*n in one move
  no([[1, 0, 'x', 2, [1], 5]]); // six elements
  no(Array.from({ length: 121 }, (_, i) => [i, 0, 'x', 1, Array(25).fill(1)])); // 3025 in all: over 3000
  assert.equal(validPlay(run({ moves: Array.from({ length: 120 }, (_, i) => [i, 0, 'x', 1, Array(25).fill(1)]) })).moves.length, 120); // 3000 exactly
});

test('summarizeReasons: medians per kind, the wait over each player\'s own plain cat, hints apart, first looks apart, crosses and cats apart', () => {
  const rs = [
    run({ id: 'a'.repeat(16), iid: 'pa1pa1pa1', num: 9, why: why(...plain(5), cat('one-colour', 0, 9000, { by: 'c', first: 1, cats: 0, cells: 0 }), cat('room-colour', 0.8, 6000, { pause: 4000 }), cat('room-colour', 0.8, 20000, { hinted: 1 })) }),
    run({ id: 'b'.repeat(16), iid: 'pa1pa1pa1', num: 12, why: why(cat('line', 0.3, 500)) }), // below the player's plain cat: extra never negative
    run({ id: 'c'.repeat(16), iid: 'pb2pb2pb2', num: 4, why: why(...plain(2), cat('room-colour', 0.8, 5000, { by: 'c', pause: 3000, cells: 0 })) }), // only 2 plain cats: no easy time
  ];
  const s = summarizeReasons(rs, 'campaign');
  assert.equal(s.mode, 'campaign');
  const row = (kind, first = false) => s.reasons.find((r) => r.kind === kind && r.first === first);
  assert.deepEqual(row('room-colour'), { kind: 'room-colour', first: false, n: 2, players: 2, price: 0.8, wait: 5500, pause: 3500, extra: 5000, hinted: 0.33, x: { n: 1, wait: 6000 }, c: { n: 1, wait: 5000 } });
  assert.deepEqual(row('line'), { kind: 'line', first: false, n: 1, players: 1, price: 0.3, wait: 500, pause: 500, extra: 0, hinted: 0, x: { n: 1, wait: 500 }, c: { n: 0, wait: null } });
  assert.deepEqual(row('one-colour', true), { kind: 'one-colour', first: true, n: 1, players: 1, price: 0, wait: 9000, pause: 9000, extra: 8000, hinted: 0, x: { n: 0, wait: null }, c: { n: 1, wait: 9000 } });
  assert.equal(row('one-colour').n, 7);
  assert.equal(row('one-colour').extra, 0);
  assert.deepEqual(s.reasons.map((r) => [r.kind, r.first]), [['one-colour', false], ['line', false], ['room-colour', false], ['one-colour', true]]);
  assert.deepEqual(s.people.map((p) => [p.who, p.top, p.runs, p.easy]), [[1, 12, 2, 1000], [2, 4, 1, null]]);
  assert.deepEqual(s.people[0].reasons.map((r) => r.kind), ['one-colour', 'line', 'room-colour']); // not the first finding
  assert.deepEqual(s.people[0].reasons[2], { kind: 'room-colour', n: 1, price: 0.8, wait: 6000, extra: 5000, hinted: 0.5 });
  assert.equal(s.people[1].reasons.find((r) => r.kind === 'room-colour').extra, null, 'nobody with fewer than 5 plain cats has an extra time');
});

test('summarizeReasons: the knots of a level: its findings by kind, by and cats, the longest five, never a hinted one', () => {
  const a = (i, ...f) => run({ id: String(i).repeat(16), iid: `pa${i}pa${i}pa${i}`, num: 9, sig: 'c009:q', why: why(...f) });
  const rs = [
    a(1, ...plain(5), cat('line', 0.3, 51000, { cats: 2 }), cat('room-colour', 0.8, 8000, { by: 'c', cats: 3, cells: 0 }), cat('set2', 1.7, 90000, { hinted: 1 })),
    a(2, ...plain(5), cat('line', 0.3, 31000, { cats: 2 }), cat('line', 0.3, 5000, { cats: 6 })),
    run({ id: '9'.repeat(16), iid: 'pa3pa3pa3', num: 2, sig: 'c002:q', why: why(cat('line', 0.3, 700)) }),
  ];
  const s = summarizeReasons(rs, 'campaign');
  assert.deepEqual(s.levels.map((l) => [l.num, l.sig, l.runs]), [[2, 'c002:q', 1], [9, 'c009:q', 2]]);
  const nine = s.levels[1].knots;
  assert.deepEqual(nine.slice(0, 2), [{ kind: 'line', by: 'x', cats: 2, price: 0.3, wait: 41000, extra: 40000, n: 2 }, { kind: 'room-colour', by: 'c', cats: 3, price: 0.8, wait: 8000, extra: 7000, n: 1 }]);
  assert.ok(nine.length <= 5 && nine.every((k) => k.kind !== 'set2'), JSON.stringify(nine));
  assert.ok(nine.every((k, i) => i === 0 || nine[i - 1].wait >= k.wait));
  const many = summarizeReasons([run({ id: 'f'.repeat(16), iid: 'pm1pm1pm1', why: why(...Array.from({ length: 8 }, (_, i) => cat('line', 0.3, 1000 * (i + 1), { cats: i }))) })], 'campaign');
  assert.deepEqual(many.levels[0].knots.map((k) => k.wait), [8000, 7000, 6000, 5000, 4000]);
  assert.deepEqual(inRange(s, 5, 10).levels.map((l) => l.num), [9]);
  assert.equal(inRange(s, 5, 10).reasons, s.reasons, 'a range only keeps levels');
});

test('summarizeReasons: a run id counts once, modes are apart, runs without a current why are left out, the daily has no level number', () => {
  const a = run({ id: 'a'.repeat(16), iid: 'pa1pa1pa1', why: why(cat('line', 0.3, 1000)) });
  const rs = [a, { ...a, why: why(cat('line', 0.3, 3000)) }, run({ id: 'b'.repeat(16), iid: 'pb2pb2pb2' }), run({ id: 'c'.repeat(16), iid: 'pc3pc3pc3', mode: 'calm', num: 3, why: why(cat('line', 0.3, 7000)) }),
    run({ id: 'd'.repeat(16), iid: 'pd4pd4pd4', mode: 'daily', num: 0, date: '2026-12-26', sig: 'd001:x', why: why(cat('line', 0.3, 8000)) }), { v: 1, kind: 'history', iid: 'ph5ph5ph5', times: [[1, 5, 0, 0]] }, null, 5,
    run({ id: 'e'.repeat(16), iid: 'pe5pe5pe5', why: 'junk' }), run({ id: 'f'.repeat(16), iid: 'pf6pf6pf6', why: why(['x', 'line', 'x', 1, 1, 0, 0, 0, 0], [1], null) }),
    run({ id: '1'.repeat(16), iid: 'pg7pg7pg7', why: [['line', 0.3, 1000, 1000, 0, 0, 3]] }), // version 1: not read until it is worked out again
    run({ id: '2'.repeat(16), iid: 'ph8ph8ph8', why: { v: WHY_VERSION + 1, f: [cat('line', 0.3, 1000)] } })];
  const s = summarizeReasons(rs, 'campaign');
  assert.deepEqual(s.reasons.map((r) => [r.kind, r.n, r.wait]), [['line', 1, 3000]]);
  assert.deepEqual(s.people.map((p) => [p.who, p.runs]), [[1, 1]]);
  assert.equal(summarizeReasons(rs, 'calm').people[0].top, 3);
  const d = summarizeReasons(rs, 'daily');
  assert.equal(d.people[0].top, null);
  assert.deepEqual(d.levels.map((l) => [l.num, l.sig]), [[0, 'd001:x']]);
  assert.deepEqual(summarizeReasons([], 'campaign'), { mode: 'campaign', reasons: [], people: [], levels: [] });
});

test('summarizeReasons: players are numbered by their runs (ties by who came first), and nothing names a player, a run or a day', () => {
  const rs = [
    run({ id: '1'.repeat(16), iid: 'first1first1', why: why(cat('line', 0.3, 1000)) }),
    run({ id: '2'.repeat(16), iid: 'second2second2', why: why(cat('line', 0.3, 1000)) }),
    run({ id: '3'.repeat(16), iid: 'second2second2', why: why(cat('line', 0.3, 1000)) }),
    run({ id: '4'.repeat(16), iid: 'third3third3', why: why(cat('line', 0.3, 1000)) }),
  ];
  const s = summarizeReasons(rs, 'campaign');
  assert.deepEqual(s.people.map((p) => [p.who, p.runs]), [[1, 2], [2, 1], [3, 1]]);
  const text = JSON.stringify(s);
  assert.ok(!/first1|second2|third3|"iid"|"id"|"date"|"moves"|"at"|1111111111111111|2222222222222222/.test(text), text);
  const day = JSON.stringify(summarizeReasons([run({ id: '5'.repeat(16), iid: 'dayone1dayone', mode: 'daily', num: 0, date: '2026-12-26', sig: 'd009:q', why: why(cat('line', 0.3, 1000)) })], 'daily'));
  assert.ok(!/2026|dayone|"id"|"iid"|"moves"/.test(day), day);
});

test('summarizePlays: a phone left on is not thinking: no gap counts more than IDLE_MS, and `idle` says how many runs had one', () => {
  // 2 s, then 10 minutes without a move, then a cat, then 5 s more and the end
  const left = run({ iid: 'l1l1l1', ms: 607000, moves: [[2000, 3, 'c', 1], [602000, 9, 'c', 2], [607000, 12, 'c', 3]] });
  const ok = run({ iid: 'o2o2o2', ms: 30000, moves: [[3000, 3, 'c', 1], [10000, 9, 'c', 2], [30000, 12, 'c', 3]] });
  const l = levelOf(campaign([left, ok]));
  assert.equal(l.idle, 1);
  assert.equal(l.clean, 2);
  assert.equal(l.ms, (2000 + IDLE_MS + 5000 + 30000) / 2);
  assert.equal(l.waits[1], (IDLE_MS + 7000) / 2, 'the wait before the second cat is counted up to IDLE_MS');
  assert.equal(l.slowest.ms, (IDLE_MS + 20000) / 2);
  assert.equal(levelOf(campaign([ok])).idle, 0);
  // the last move to the end is a gap too
  assert.equal(levelOf(campaign([run({ ms: 400000, moves: [[1000, 3, 'c', 1]] })])).ms, 1000 + IDLE_MS);
  // a run with `cut` keeps its ms
  assert.equal(levelOf(campaign([run({ ms: 400000, cut: true, moves: [[1000, 3, 'c', 1]] })])).ms, 400000);
});

test('summarizePlays: the history leaves out a time over LONG_MS, in the level and in the median of the phone', () => {
  const hist = (times) => ({ v: 1, kind: 'history', iid: 'h1h1h1', times: times.map(([num, ms]) => [num, ms, 0, 0]) });
  const s = summarizePlays([hist([[21, 50000], [22, LONG_MS + 1], [23, 70000], [24, 60000]]), { ...hist([[21, 90000]]), iid: 'h2h2h2' }], 'campaign');
  assert.deepEqual(s.history.map((h) => h.num), [21, 23, 24]);
  assert.equal(s.history[0].ms, 70000);
  assert.equal(s.history[0].players, 2);
  assert.equal(s.history.find((h) => h.num === 23).pace, round3(70000 / 60000));
});
const round3 = (x) => Math.round(x * 1000) / 1000;

test('summarizeReasons: no wait or pause counts more than IDLE_MS either', () => {
  const rs = [run({ id: 'd'.repeat(16), iid: 'pd4pd4pd4', num: 9, why: why(cat('room-colour', 0.8, 900000, { pause: 800000 })) })];
  const row = summarizeReasons(rs, 'campaign').reasons[0];
  assert.equal(row.wait, IDLE_MS);
  assert.equal(row.pause, IDLE_MS);
});

// ---- the best time anybody made on a board ----
const win = (iid, ms, over = {}) => run({ iid, ms, at: 1000 + (seq % 1000), sig: 'c058:z1', num: 58, ...over });
const hist = (iid, times) => ({ v: 1, kind: 'history', iid, times });

test('best: the other installs, never the asker, the first win of each, and only clean ones count for the time', () => {
  const idx = buildBestIndex([
    win('aaaaaa', 90000), win('aaaaaa', 40000), // aaaaaa: the first win counts, the later (faster) replay does not
    win('bbbbbb', 70000), win('cccccc', 30000, { hints: 2 }), win('dddddd', 20000, { moves: [[1000, 3, 'h', 1], [20000, 5, 'c', 1]] }),
    win('eeeeee', 10000, { end: 'lost' }), win('ffffff', 15000, { sig: 'c058:other' }), win('gggggg', 12000, { mode: 'calm' }),
  ]);
  assert.deepEqual(bestOf(idx, { num: 58, sig: 'c058:z1', iid: null }), { others: 4, best: 70000 }, 'a, b, c (hinted) and d (hint in the moves) won it; the best clean first win is b');
  assert.deepEqual(bestOf(idx, { num: 58, sig: 'c058:z1', iid: 'bbbbbb' }), { others: 3, best: 90000 }, 'my own time is left out');
  assert.deepEqual(bestOf(idx, { num: 58, sig: 'c058:z1', iid: 'zzzzzz' }), { others: 4, best: 70000 });
  assert.deepEqual(bestOf(idx, { num: 58, sig: 'c058:nope', iid: null }), { others: 0, best: null }, 'a sig that differs is another board');
  assert.deepEqual(bestOf(idx, { num: 59, sig: 'c058:z1', iid: null }), { others: 0, best: null });
  assert.deepEqual(Object.keys(bestOf(idx, { num: 58, sig: 'c058:z1' })).sort(), ['best', 'others'], 'no ids, names or dates');
});

test('best: a run id counts once (the last line wins), a resumed run counts, real time with no idle cap', () => {
  const a = win('aaaaaa', 99000, { id: 'f'.repeat(16), end: 'leave' });
  const b = win('aaaaaa', 800000, { id: 'f'.repeat(16), resumed: true });
  assert.deepEqual(bestOf(buildBestIndex([a, b]), { num: 58, sig: 'c058:z1' }), { others: 1, best: 800000 });
});

test('best: the first win in time of an install is the one that counts', () => {
  const early = win('aaaaaa', 90000, { at: 10 });
  const late = win('aaaaaa', 40000, { at: 20 });
  assert.equal(bestOf(buildBestIndex([late, early]), { num: 58, sig: 'c058:z1' }).best, 90000);
});

test('best: the history counts up to level 20 as the first win of its install, and not from 21 on', () => {
  assert.equal(HISTORY_BOARD_MAX, 20);
  const idx = buildBestIndex([hist('hhhhhh', [[7, 31000, 0, 0], [20, 50000, 1, 0], [21, 10000, 0, 0]]), run({ iid: 'hhhhhh', num: 7, sig: 'c007:abc', ms: 15000, at: 5 }), run({ iid: 'jjjjjj', num: 7, sig: 'c007:abc', ms: 45000, at: 5 })]);
  assert.deepEqual(bestOf(idx, { num: 7, sig: 'c007:abc' }), { others: 2, best: 31000 }, 'the later live run of the same install does not replace its history');
  assert.deepEqual(bestOf(idx, { num: 7, sig: 'c007:never-played', iid: 'jjjjjj' }), { others: 1, best: 31000 }, 'for 1 to 20 the number is enough');
  assert.deepEqual(bestOf(idx, { num: 20, sig: 'c020:x' }), { others: 1, best: null }, 'a time with hints is a win but no record');
  assert.deepEqual(bestOf(idx, { num: 21, sig: 'c021:x' }), { others: 0, best: null });
});

test('best: the query is validated like a run', () => {
  assert.deepEqual(validBestQuery({ num: '58', sig: 'c058:z1', iid: 'abc123def456' }), { num: 58, sig: 'c058:z1', iid: 'abc123def456' });
  assert.equal(validBestQuery({ num: '58', sig: 'c058:z1' }).iid, null);
  for (const q of [{ sig: 'c058:z1' }, { num: '0', sig: 'c058:z1' }, { num: '1e3', sig: 'c058:z1' }, { num: '58' }, { num: '58', sig: '../x' }, { num: '58', sig: 'c058:z1', iid: 'no' }, { num: '58', sig: 'c058:z1', iid: 'a b c d e f' }]) assert.throws(() => validBestQuery(q), JSON.stringify(q));
});
