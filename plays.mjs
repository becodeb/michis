// Plays: how each level is played, move by move (public/js/plays.js records and sends it), and what the server makes of it.
// Pure functions, no files and no clock: server.js stores the lines and asks this module to check them and to add them up.
//
// A run is one time a level screen was played: { v: 1, id, iid, mode, num, [date], sig, n, [regions], end, ms, hints, errors, resumed,
// marksAtStart, [cut], moves: [[t, cell, what, count]...] }. `regions` is the board itself (n*n letters), so that a record stands
// on its own when the boards change (the first versions did not send it). The server adds `why` when it stores a run: what the cats
// of the run cost, worked out by tools/reasons.mjs, [[kind, price, wait, pause, first, hinted, cats]...]. `what` is x (cross), c (cat), r (took something away), m (a miss, calm
// mode), h (a hint was asked for), a (a hint was applied), u (undo) or z (cleared or restarted); `cell` is -1 when no cell applies;
// `count` is how many cells a drag changed, how many cats stand on the board after a `c`, or how many cells a step changed.
// A history is the one-off list of the times a phone already had when it began to send runs: { v: 1, kind: 'history', iid, times }.

export const MAX_MOVES = 600;
export const MODES = ['campaign', 'daily', 'calm'];
export const HISTORY_MAX_NUM = 230; // from level 231 the boards changed (2026-12-25): older times say nothing about them
const WHATS = 'xcrmhauz';
const ENDS = ['win', 'lost', 'leave'];
const DAY_MS = 86_400_000;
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
  const moves = body.moves.map((m) => {
    if (!Array.isArray(m) || m.length !== 4) bad('a move is [t, cell, what, count]');
    const t = int(m[0], prev, DAY_MS, 'move time'); // never backwards
    prev = t;
    const cell = int(m[1], -1, n * n - 1, 'move cell');
    if (typeof m[2] !== 'string' || m[2].length !== 1 || !WHATS.includes(m[2])) bad('invalid move');
    return [t, cell, m[2], int(m[3], 0, n * n, 'move count')];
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
 * { mode, levels: [{ num, sig, n, clean, players, plays, wins, lost, left, ms, pace, hints, errors, firstCat, waits, slowest }],
 *   history: [{ num, players, ms, pace }] }.
 * A run id counts once (the last line wins, a snapshot is replaced by the finished run); several wins of one player on a level count
 * the first clean one (not resumed, so its moves are all there). `pace` is the median over the players of their time on the level
 * divided by their own median over the levels of the mode, so slow and fast people compare. Daily levels are told apart by `sig`.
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
    first.set(k, r);
    if (!byPlayer.has(r.iid)) byPlayer.set(r.iid, []);
    byPlayer.get(r.iid).push(r.ms);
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
      mine.set(h.iid, h.times.map((t) => t[1]));
      for (const [num, ms] of h.times) { if (!past.has(num)) past.set(num, []); past.get(num).push({ iid: h.iid, ms }); }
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
  return { ...summary, levels: summary.levels.filter(keep), history: summary.history.filter(keep) };
}

// ---------- what each kind of reasoning costs ----------
const MIN_EASY = 5; // easy cats a player needs before their own time on them says how fast they see
const EASY = /^one-/;

/** The cats of a run as the server stored them ([kind, price, wait, pause, first, hinted, cats]), or [] when it holds something else. */
function whyOf(r) {
  if (!Array.isArray(r.why)) return [];
  return r.why.filter((w) => Array.isArray(w) && w.length === 7 && typeof w[0] === 'string' && [1, 2, 3].every((i) => Number.isFinite(w[i]))
    && w.slice(4, 6).every((b) => b === 0 || b === 1)).map((w) => ({ kind: w[0], price: w[1], wait: w[2], pause: w[3], first: w[4] === 1, hinted: w[5] === 1 }));
}

/** One row of a table: the cats of a kind (and of first looks or not), seen by the players that made them. */
function reasonRow(kind, first, cats, extraOf) {
  const timed = cats.filter((c) => !c.hinted);
  const extras = timed.map(extraOf).filter((x) => x !== null);
  return {
    kind, first, n: timed.length,
    players: new Set(timed.map((c) => c.who)).size,
    price: round(median(cats.map((c) => c.price)), 2),
    wait: round(median(timed.map((c) => c.wait))),
    pause: round(median(timed.map((c) => c.pause))),
    extra: round(median(extras)),
    hinted: round(cats.filter((c) => c.hinted).length / cats.length, 2),
  };
}

const byPrice = (a, b) => (a.price ?? 0) - (b.price ?? 0) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0);

/**
 * What each reasoning costs, from the `why` the server stored with every run (never an iid, a run id, a date or a move list in the
 * answer): { mode, reasons: [{ kind, first, n, players, price, wait, pause, extra, hinted }], people: [{ who, top, runs, easy, reasons }] }.
 * A run id counts once (the last line wins). A player's `easy` time is the median wait of their cats that were only the one place left
 * (not the first cat, no hint), once they have MIN_EASY of them; `extra` is a wait minus that, never below 0, so slow and fast people
 * compare. Medians, but `hinted` (the share of the cats that had a hint asked for or applied; those cats are left out of the times, so
 * `n` counts the timed ones). The rows sorted by price, the first cat of a board (everything is harder before the first one) after the rest.
 * `people` are numbered 1, 2, 3... by the runs they made (ties by who came first); `top` is the highest level they played (null for the daily).
 */
export function summarizeReasons(records, mode = 'campaign') {
  const runs = new Map();
  for (const r of records) if (r && typeof r === 'object' && r.kind !== 'history' && r.mode === mode && typeof r.id === 'string') runs.set(r.id, r);
  const players = new Map(); // iid -> { runs, top, cats: [] }
  for (const r of runs.values()) {
    const why = whyOf(r);
    if (!why.length) continue;
    if (!players.has(r.iid)) players.set(r.iid, { who: players.size, runs: 0, top: null, cats: [] });
    const p = players.get(r.iid);
    p.runs++;
    if (mode !== 'daily' && Number.isInteger(r.num)) p.top = Math.max(p.top ?? 0, r.num);
    for (const c of why) p.cats.push({ ...c, who: p.who });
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
  const reasons = [...groups.values()].map((cats) => reasonRow(cats[0].kind, cats[0].first, cats, (c) => own.get(c.who)(c)));
  reasons.sort((a, b) => a.first - b.first || byPrice(a, b));
  const people = list.map((p, i) => ({ p, i })).sort((a, b) => b.p.runs - a.p.runs || a.i - b.i).map(({ p }, k) => {
    const kinds = new Map();
    for (const c of p.cats) if (!c.first) { if (!kinds.has(c.kind)) kinds.set(c.kind, []); kinds.get(c.kind).push(c); }
    const rows = [...kinds.values()].map((cats) => { const { kind, n, price, wait, extra, hinted } = reasonRow(cats[0].kind, false, cats, extraOf(p)); return { kind, n, price, wait, extra, hinted }; });
    return { who: k + 1, top: p.top, runs: p.runs, easy: round(p.easy), reasons: rows.sort(byPrice) };
  });
  return { mode, reasons, people };
}
