// Plays: how each level is played, move by move (public/js/plays.js records and sends it), and what the server makes of it.
// Pure functions, no files and no clock: server.js stores the lines and asks this module to check them and to add them up.
//
// A run is one time a level screen was played: { v: 1, id, iid, mode, num, [date], sig, n, [regions], end, ms, hints, errors, resumed,
// marksAtStart, [cut], moves: [[t, cell, what, count, codes?]...] }. `regions` is the board itself (n*n letters), so that a record stands
// on its own when the boards change (the first versions did not send it). The server adds `why` when it stores a run: what the player
// worked out, worked out by tools/reasons.mjs, { v: WHY_VERSION, f: [[by, kind, price, wait, pause, first, hinted, cats, cells]...] }. `what` is x (cross), c (cat), r (took something away), m (a miss, calm
// mode), h (a hint was asked for), a (a hint was applied), u (undo) or z (cleared or restarted); `cell` is -1 when no cell applies;
// `count` is how many cells a drag changed, how many cats stand on the board after a `c`, or how many cells a step changed.
// `codes` (1.22 on) lists those cells: cell * 4 + the mark the cell got (0 empty, 1 cross, 2 cat, 3 automatic cross), for a drag, an undo
// and a hint; a single x, r, c, m or z says it all without. Records of 1.20 and 1.21 have no codes and no `regions`.
// A history is the one-off list of the times a phone already had when it began to send runs: { v: 1, kind: 'history', iid, times }.

import { WHY_VERSION } from './tools/reasons.mjs';

export const MAX_MOVES = 600;
export const MAX_CODES = 3000; // cells in the lists of all the moves of a run (see below)
export const MODES = ['campaign', 'daily', 'calm'];
export const HISTORY_MAX_NUM = 230; // from level 231 the boards changed (2026-12-25): older times say nothing about them
const WHATS = 'xcrmhauz';
const ENDS = ['win', 'lost', 'leave'];
const DAY_MS = 86_400_000;
export const IDLE_MS = 120_000; // of any one wait between two moves no more than this counts: a phone left on is not thinking (owner 2026-12-27)
export const LONG_MS = 600_000; // a time of the history over this is not a run
const MIN_OWN = 3; // levels a player needs before their own median says anything about how fast they are

const bad = (message) => { throw new Error(message); };
function int(v, lo, hi, field) {
  if (!Number.isInteger(v) || v < lo || v > hi) bad(`${field} must be an integer ${lo}-${hi}`);
  return v;
}
function iidOf(v) {
  if (typeof v !== 'string' || !/^[a-z0-9]{6,40}$/i.test(v)) bad('invalid iid');
  return v;
}
function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/** The clean copy of a run or a history (only the fields known here, with strict types and ranges), or an Error saying what is wrong. */
export function validPlay(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('not an object');
  if (body.v !== 1) bad('unsupported version');
  if (body.kind === 'history') return validHistory(body);
  if (body.kind !== undefined) bad('unknown kind');
  if (typeof body.id !== 'string' || !/^[0-9a-f]{16}$/.test(body.id)) bad('invalid id');
  const iid = iidOf(body.iid);
  if (!MODES.includes(body.mode)) bad('invalid mode');
  const daily = body.mode === 'daily';
  const num = int(body.num, daily ? 0 : 1, daily ? 0 : 1_000_000, 'num');
  if (daily && !isDate(body.date)) bad('date must be YYYY-MM-DD');
  if (typeof body.sig !== 'string' || !/^[A-Za-z0-9._-]{1,24}:[a-z0-9]{1,8}$/.test(body.sig)) bad('invalid sig');
  const n = int(body.n, 3, 14, 'n');
  if (body.regions !== undefined && (typeof body.regions !== 'string' || !new RegExp(`^[a-${String.fromCharCode(96 + n)}]{${n * n}}$`).test(body.regions))) bad(`regions must be ${n * n} letters from a to ${String.fromCharCode(96 + n)}`);
  if (!ENDS.includes(body.end)) bad('invalid end');
  const ms = int(body.ms, 0, DAY_MS, 'ms');
  const hints = int(body.hints, 0, 200, 'hints');
  const errors = int(body.errors, 0, 1000, 'errors');
  if (typeof body.resumed !== 'boolean') bad('resumed must be a boolean');
  const marksAtStart = int(body.marksAtStart, 0, n * n, 'marksAtStart');
  if (body.cut !== undefined && typeof body.cut !== 'boolean') bad('cut must be a boolean');
  if (!Array.isArray(body.moves) || body.moves.length > MAX_MOVES) bad(`moves must be a list of at most ${MAX_MOVES}`);
  let prev = 0;
  let codes = 0;
  const moves = body.moves.map((m) => {
    if (!Array.isArray(m) || (m.length !== 4 && m.length !== 5)) bad('a move is [t, cell, what, count, codes?]');
    const t = int(m[0], prev, DAY_MS, 'move time'); // never backwards
    prev = t;
    const cell = int(m[1], -1, n * n - 1, 'move cell');
    if (typeof m[2] !== 'string' || m[2].length !== 1 || !WHATS.includes(m[2])) bad('invalid move');
    const count = int(m[3], 0, n * n, 'move count');
    if (m.length === 4) return [t, cell, m[2], count];
    if (!Array.isArray(m[4]) || m[4].length > n * n) bad(`codes must be a list of at most ${n * n}`);
    codes += m[4].length;
    if (codes > MAX_CODES) bad(`at most ${MAX_CODES} codes in a run`);
    return [t, cell, m[2], count, m[4].map((c) => int(c, 0, n * n * 4 - 1, 'code'))];
  });
  return { v: 1, id: body.id, iid, mode: body.mode, num, ...(daily ? { date: body.date } : {}), sig: body.sig, n, ...(body.regions !== undefined ? { regions: body.regions } : {}), end: body.end, ms, hints, errors, resumed: body.resumed, marksAtStart, ...(body.cut ? { cut: true } : {}), moves };
}

function validHistory(body) {
  const iid = iidOf(body.iid);
  if (!Array.isArray(body.times) || body.times.length < 1 || body.times.length > HISTORY_MAX_NUM) bad(`times must be a list of 1-${HISTORY_MAX_NUM}`);
  const seen = new Set();
  const times = body.times.map((t) => {
    if (!Array.isArray(t) || t.length !== 4) bad('a time is [num, ms, hints, errors]');
    const num = int(t[0], 1, HISTORY_MAX_NUM, 'num');
    if (seen.has(num)) bad('a level twice');
    seen.add(num);
    return [num, int(t[1], 0, DAY_MS, 'ms'), int(t[2], 0, 200, 'hints'), int(t[3], 0, 1000, 'errors')];
  });
  return { v: 1, kind: 'history', iid, times };
}

// ---------- totals ----------
function median(xs) {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = a.length >> 1;
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}
const round = (x, d = 0) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const mean = (xs, d) => (xs.length ? round(xs.reduce((s, x) => s + x, 0) / xs.length, d) : null);

/** The median of each player's own times, for the players with enough of them: how fast somebody is, whatever the level. */
function ownMedians(byPlayer) {
  const own = new Map();
  for (const [iid, list] of byPlayer) if (list.length >= MIN_OWN) own.set(iid, median(list));
  return own;
}

/**
 * A first clean win with its clock fixed: every gap between two consecutive moves (and before the first one, and from the last one to the
 * end) counts up to IDLE_MS, so `ms` and the move times are the time somebody could have been thinking. `idle` says there was such a gap.
 * A run with `cut` (its moves are not all there) keeps its ms.
 */
function active(r) {
  if (r.cut) return { ...r, idle: false };
  let idle = false;
  let before = 0;
  let clock = 0;
  const step = (t) => { const gap = Math.max(0, t - before); before = Math.max(before, t); if (gap > IDLE_MS) idle = true; clock += Math.min(gap, IDLE_MS); return clock; };
  const moves = r.moves.map((m) => [step(m[0]), ...m.slice(1)]);
  const ms = step(r.ms);
  return { ...r, ms, moves, idle };
}

/** Wait before each cat, by the cats already on the board: the first time that number came up in the run. */
function waitsOf(moves) {
  const waits = [];
  let last = 0;
  for (const [t, , what, count] of moves) {
    if (what !== 'c') continue;
    const before = count - 1;
    if (before >= 0 && waits[before] === undefined) waits[before] = t - last;
    last = t;
  }
  return waits;
}

function levelTotals(runs, sample, own, n) {
  const clean = sample.filter((r) => !r.cut);
  const all = clean.map((r) => waitsOf(r.moves));
  const waits = Array.from({ length: n }, (_, k) => round(median(all.map((w) => w[k]).filter((x) => x !== undefined))));
  const longest = all.map((w) => {
    let at = -1;
    w.forEach((ms, k) => { if (at < 0 || ms > w[at]) at = k; });
    return at < 0 ? null : { at, ms: w[at] };
  }).filter(Boolean);
  const firstCat = clean.map((r) => r.moves.find((m) => m[2] === 'c')?.[0]).filter((x) => x !== undefined);
  const pace = sample.map((r) => (own.has(r.iid) ? r.ms / own.get(r.iid) : NaN));
  return {
    n,
    clean: sample.length, // how many clean first wins the times below stand on
    idle: sample.filter((r) => r.idle).length, // how many of them had a gap over IDLE_MS (counted as IDLE_MS)
    players: new Set(runs.map((r) => r.iid)).size,
    plays: runs.length,
    wins: runs.filter((r) => r.end === 'win').length,
    lost: runs.filter((r) => r.end === 'lost').length,
    left: runs.filter((r) => r.end === 'leave').length,
    ms: round(median(sample.map((r) => r.ms))),
    pace: round(median(pace), 3),
    hints: mean(sample.map((r) => r.hints), 2),
    errors: mean(sample.map((r) => r.errors), 2),
    firstCat: round(median(firstCat)),
    waits,
    slowest: longest.length ? { at: round(median(longest.map((l) => l.at))), ms: round(median(longest.map((l) => l.ms))) } : null,
  };
}

/**
 * Anonymous totals per level for one mode (never an iid, a run id, a date of play or a record):
 * { mode, levels: [{ num, sig, n, clean, idle, players, plays, wins, lost, left, ms, pace, hints, errors, firstCat, waits, slowest }],
 *   history: [{ num, players, ms, pace }] }.
 * A run id counts once (the last line wins, a snapshot is replaced by the finished run); several wins of one player on a level count
 * the first clean one (not resumed, so its moves are all there). `pace` is the median over the players of their time on the level
 * divided by their own median over the levels of the mode, so slow and fast people compare. A gap over IDLE_MS between two moves counts as
 * IDLE_MS (see `active`); `idle` is how many clean runs had one. A time of the history over LONG_MS is left out. Daily levels are told apart by `sig`.
 */
export function summarizePlays(records, mode = 'campaign') {
  const runs = new Map();
  const histories = new Map();
  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    if (r.kind === 'history') { if (!histories.has(r.iid)) histories.set(r.iid, r); continue; }
    if (r.mode === mode && typeof r.id === 'string') runs.set(r.id, r);
  }
  const keyOf = (r) => (mode === 'daily' ? r.sig : `${r.num}|${r.sig}`);
  const first = new Map(); // player + level -> the first clean win
  const byPlayer = new Map();
  for (const r of runs.values()) {
    if (r.end !== 'win' || r.resumed) continue;
    const k = `${r.iid}|${keyOf(r)}`;
    if (first.has(k)) continue;
    const a = active(r);
    first.set(k, a);
    if (!byPlayer.has(r.iid)) byPlayer.set(r.iid, []);
    byPlayer.get(r.iid).push(a.ms);
  }
  const own = ownMedians(byPlayer);
  const groups = new Map();
  for (const r of runs.values()) {
    const k = keyOf(r);
    if (!groups.has(k)) groups.set(k, { num: r.num, sig: r.sig, n: r.n, runs: [], sample: [] });
    groups.get(k).runs.push(r);
  }
  for (const r of first.values()) groups.get(keyOf(r)).sample.push(r);
  const levels = [...groups.values()].map((g) => ({ num: g.num, sig: g.sig, ...levelTotals(g.runs, g.sample, own, g.n) }));
  levels.sort((a, b) => a.num - b.num || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0));

  const past = new Map(); // num -> [{ iid, ms }]
  const mine = new Map();
  if (mode === 'campaign') {
    for (const h of histories.values()) {
      mine.set(h.iid, h.times.map((t) => t[1]).filter((ms) => ms <= LONG_MS));
      for (const [num, ms] of h.times) { if (ms > LONG_MS) continue; if (!past.has(num)) past.set(num, []); past.get(num).push({ iid: h.iid, ms }); }
    }
  }
  const homes = ownMedians(mine);
  const history = [...past].map(([num, list]) => ({
    num,
    players: list.length,
    ms: round(median(list.map((x) => x.ms))),
    pace: round(median(list.map((x) => (homes.has(x.iid) ? x.ms / homes.get(x.iid) : NaN))), 3),
  })).sort((a, b) => a.num - b.num);
  return { mode, levels, history };
}

/** The same totals, keeping the levels from `from` to `to` (campaign and calm numbers; the daily levels have none). */
export function inRange(summary, from = null, to = null) {
  if (summary.mode === 'daily' || (from == null && to == null)) return summary;
  const keep = (x) => (from == null || x.num >= from) && (to == null || x.num <= to);
  return { ...summary, levels: summary.levels.filter(keep), ...(summary.history ? { history: summary.history.filter(keep) } : {}) };
}

// ---------- what each kind of reasoning costs ----------
const MIN_EASY = 5; // easy cats a player needs before their own time on them says how fast they see
const EASY = /^one-/;

/** The findings of a run as the server stored them ({ v: WHY_VERSION, f: [[by, kind, price, wait, pause, first, hinted, cats, cells]...] }), or [] when it holds something else (an older version). */
function whyOf(r) {
  if (!r.why || r.why.v !== WHY_VERSION || !Array.isArray(r.why.f)) return [];
  return r.why.f.filter((w) => Array.isArray(w) && w.length === 9 && (w[0] === 'x' || w[0] === 'c') && typeof w[1] === 'string' && [2, 3, 4, 7, 8].every((i) => Number.isFinite(w[i]))
    && w[5] === (w[5] ? 1 : 0) && w[6] === (w[6] ? 1 : 0)).map((w) => ({ by: w[0], kind: w[1], price: w[2], wait: w[3], pause: w[4], first: w[5] === 1, hinted: w[6] === 1, cats: w[7] })).map((c) => ({ ...c, wait: Math.min(c.wait, IDLE_MS), pause: Math.min(c.pause, IDLE_MS) }));
}

/** One row of a table: the findings of a kind (and of first looks or not), by the players that made them. */
function reasonRow(kind, first, found, extraOf) {
  const timed = found.filter((c) => !c.hinted);
  const extras = timed.map(extraOf).filter((x) => x !== null);
  const by = (k) => { const t = timed.filter((c) => c.by === k); return { n: t.length, wait: round(median(t.map((c) => c.wait))) }; };
  return {
    kind, first, n: timed.length,
    players: new Set(timed.map((c) => c.who)).size,
    price: round(median(found.map((c) => c.price)), 2),
    wait: round(median(timed.map((c) => c.wait))),
    pause: round(median(timed.map((c) => c.pause))),
    extra: round(median(extras)),
    hinted: round(found.filter((c) => c.hinted).length / found.length, 2),
    x: by('x'),
    c: by('c'),
  };
}

const byPrice = (a, b) => (a.price ?? 0) - (b.price ?? 0) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);
const KNOTS = 5; // the longest findings a level lists

/**
 * What each deduction costs, from the findings (`why`) the server stored with every run (never an iid, a run id, a date or a move list in
 * the answer): { mode, reasons: [{ kind, first, n, players, price, wait, pause, extra, hinted, x: { n, wait }, c: { n, wait } }],
 * people: [{ who, top, runs, easy, reasons }], levels: [{ num, sig, runs, knots: [{ kind, by, cats, price, wait, extra, n }] }] }.
 * A run id counts once (the last line wins). A player's `easy` time is the median wait of their cats that were only the one place left
 * (not the first finding, no hint), once they have MIN_EASY of them; `extra` is a wait minus that, never below 0, so slow and fast people
 * compare. Medians, but `hinted` (the share of the findings that had a hint asked for or applied; those are left out of the times, so
 * `n` counts the timed ones). The rows sorted by price, the first finding of a board (everything is harder before the first one) after the
 * rest; `x` and `c` tell the findings that ended in crosses from those that ended in a cat. `people` are numbered 1, 2, 3... by the runs
 * they made (ties by who came first); `top` is the highest level they played (null for the daily). `levels` list, for each level (the
 * daily ones by sig), its knots: the findings grouped by kind, by and cats on the board, the 5 with the longest median wait, no hinted ones.
 */
export function summarizeReasons(records, mode = 'campaign') {
  const runs = new Map();
  for (const r of records) if (r && typeof r === 'object' && r.kind !== 'history' && r.mode === mode && typeof r.id === 'string') runs.set(r.id, r);
  const players = new Map(); // iid -> { runs, top, cats: [] }
  const levels = new Map();
  for (const r of runs.values()) {
    const why = whyOf(r);
    if (!why.length) continue;
    if (!players.has(r.iid)) players.set(r.iid, { who: players.size, runs: 0, top: null, cats: [] });
    const p = players.get(r.iid);
    p.runs++;
    if (mode !== 'daily' && Number.isInteger(r.num)) p.top = Math.max(p.top ?? 0, r.num);
    const key = mode === 'daily' ? r.sig : `${r.num}|${r.sig}`;
    if (!levels.has(key)) levels.set(key, { num: r.num, sig: r.sig, runs: 0, found: [] });
    const lv = levels.get(key);
    lv.runs++;
    for (const c of why) { p.cats.push({ ...c, who: p.who }); lv.found.push({ ...c, who: p.who }); }
  }
  const list = [...players.values()];
  for (const p of list) { // the time each one needs for what takes no thought
    const easy = p.cats.filter((c) => EASY.test(c.kind) && !c.first && !c.hinted).map((c) => c.wait);
    p.easy = easy.length >= MIN_EASY ? median(easy) : null;
  }
  const extraOf = (p) => (c) => (p.easy === null ? null : Math.max(0, c.wait - p.easy));
  const own = new Map(list.map((p) => [p.who, extraOf(p)]));
  const all = list.flatMap((p) => p.cats);
  const groups = new Map();
  for (const c of all) { const k = `${c.first ? 1 : 0}|${c.kind}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  const reasons = [...groups.values()].map((found) => reasonRow(found[0].kind, found[0].first, found, (c) => own.get(c.who)(c)));
  reasons.sort((a, b) => a.first - b.first || byPrice(a, b));
  const people = list.map((p, i) => ({ p, i })).sort((a, b) => b.p.runs - a.p.runs || a.i - b.i).map(({ p }, k) => {
    const kinds = new Map();
    for (const c of p.cats) if (!c.first) { if (!kinds.has(c.kind)) kinds.set(c.kind, []); kinds.get(c.kind).push(c); }
    const rows = [...kinds.values()].map((found) => { const { kind, n, price, wait, extra, hinted } = reasonRow(found[0].kind, false, found, extraOf(p)); return { kind, n, price, wait, extra, hinted }; });
    return { who: k + 1, top: p.top, runs: p.runs, easy: round(p.easy), reasons: rows.sort(byPrice) };
  });
  const knotsOf = (found) => {
    const g = new Map();
    for (const c of found) if (!c.hinted) { const k = `${c.kind}|${c.by}|${c.cats}`; if (!g.has(k)) g.set(k, []); g.get(k).push(c); }
    return [...g.values()].map((cs) => ({
      kind: cs[0].kind, by: cs[0].by, cats: cs[0].cats, price: round(median(cs.map((c) => c.price)), 2), wait: round(median(cs.map((c) => c.wait))),
      extra: round(median(cs.map((c) => own.get(c.who)(c)).filter((x) => x !== null))), n: cs.length,
    })).sort((a, b) => b.wait - a.wait || (a.kind < b.kind ? -1 : 1)).slice(0, KNOTS);
  };
  const byLevel = [...levels.values()].map((l) => ({ num: l.num, sig: l.sig, runs: l.runs, knots: knotsOf(l.found) }))
    .sort((a, b) => a.num - b.num || (a.sig < b.sig ? -1 : a.sig > b.sig ? 1 : 0));
  return { mode, reasons, people, levels: byLevel };
}

// ---------- the best time anybody made on a board ----------
/**
 * The times of the history are of the boards of 16199ce, and only levels 1 to 20 still have those boards (tools/levels.test.mjs keeps
 * them); from level 21 on the boards changed, so an old time says nothing about today's and is ignored.
 */
export const HISTORY_BOARD_MAX = 20;

/** A query for the best time: { num, sig, iid } with the rules of validPlay (the iid may be missing: it then leaves nobody out). Throws what is wrong. */
export function validBestQuery({ num, sig, iid }) {
  if (typeof num !== 'string' ? !Number.isInteger(num) : !/^\d{1,7}$/.test(num)) bad('num must be a level number');
  const n = Number(num);
  if (n < 1 || n > 1_000_000) bad('num must be a level number');
  if (typeof sig !== 'string' || !/^[A-Za-z0-9._-]{1,24}:[a-z0-9]{1,8}$/.test(sig)) bad('invalid sig');
  return { num: n, sig, iid: iid === undefined || iid === '' ? null : iidOf(iid) };
}

/**
 * What it takes to answer "who else finished this board and how fast" without reading a file: built once per refresh of the totals.
 * For each board (campaign number + sig) and install only the FIRST win in time counts (a resumed run counts, its ms already holds the
 * time it had): { at, ms, clean }, `clean` when it had no hint (hints 0 and no `h` or `a` move). Real ms, no idle cap: a record is
 * the time on the clock. A run id counts once (the last line wins). The history gives that install's first win for levels up to
 * HISTORY_BOARD_MAX (a time with hints 0 is clean), whatever the sig, ahead of any live run.
 */
export function buildBestIndex(records) {
  const runs = new Map();
  const histories = new Map();
  records.forEach((r, i) => {
    if (!r || typeof r !== 'object') return;
    if (r.kind === 'history') { if (!histories.has(r.iid)) histories.set(r.iid, r); return; }
    if (r.mode === 'campaign' && typeof r.id === 'string') runs.set(r.id, { r, i });
  });
  const boards = new Map(); // `num|sig` -> Map(iid -> first win)
  for (const { r, i } of runs.values()) {
    if (r.end !== 'win' || typeof r.iid !== 'string' || !Number.isFinite(r.ms)) continue;
    const key = `${r.num}|${r.sig}`;
    if (!boards.has(key)) boards.set(key, new Map());
    const wins = boards.get(key);
    const at = Number.isFinite(r.at) ? r.at : 0;
    const have = wins.get(r.iid);
    if (have && (have.at < at || (have.at === at && have.i < i))) continue;
    wins.set(r.iid, { at, i, ms: r.ms, clean: r.hints === 0 && !(r.moves || []).some((m) => m[2] === 'h' || m[2] === 'a') });
  }
  const past = new Map(); // num -> Map(iid -> first win), levels up to HISTORY_BOARD_MAX
  for (const h of histories.values()) {
    for (const [num, ms, hints] of h.times) {
      if (num > HISTORY_BOARD_MAX) continue;
      if (!past.has(num)) past.set(num, new Map());
      past.get(num).set(h.iid, { ms, clean: hints === 0 });
    }
  }
  return { boards, past };
}

/** { others, best } for a board: how many other installs finished it and the fastest clean first win among them (null if none). Nothing else leaves. */
export function bestOf(index, { num, sig, iid = null }) {
  const wins = new Map(index.boards.get(`${num}|${sig}`) || []);
  if (num <= HISTORY_BOARD_MAX) for (const [who, w] of index.past.get(num) || []) wins.set(who, w); // the history was there first
  let others = 0;
  let best = null;
  for (const [who, w] of wins) {
    if (who === iid) continue;
    others++;
    if (w.clean && (best === null || w.ms < best)) best = w.ms;
  }
  return { others, best };
}
