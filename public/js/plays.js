// Plays: how each level is played, move by move, kept in a small queue in localStorage and sent anonymously to POST /api/plays
// (the server adds the totals per level: GET /api/plays/levels). One record per time a level screen is played; nothing runs per
// frame, a move is one push into a list. A record is queued when it ends (a win, the last life, leaving the screen) or when the page
// is hidden, and sent one by one, a moment later, never in the way of the win sequence. Skipped under automation unless
// localStorage['michis.perf.force'] is set (the rule telemetry.js follows).
import { reporting as on, installId } from './telemetry.js';
import * as store from './storage.js';

const ENDPOINT = '/api/plays';
const QUEUE_KEY = 'michis.plays.queue'; // its own key: the saved game (michis.v1) never carries it
const HISTORY_KEY = 'michis.plays.history'; // set once the times the phone already had were sent
const MAX_MOVES = 600;
const MAX_CODES = 3000; // cells in all the moves of a run that carry their own list (a drag, an undo, a hint)
const MAX_QUEUE = 40;
const MAX_QUEUE_CHARS = 200 * 1024;
const FLUSH_DELAY_MS = 3500; // after a finished level: the win sequence and its frames go first
const BEST_TIMEOUT_MS = 4000;
const HISTORY_MAX_NUM = 230; // from level 231 the boards changed (2026-12-25)

const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---- the queue ----
const readQueue = () => {
  try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY)); return Array.isArray(q) ? q : []; } catch { return []; }
};
function writeQueue(q) {
  while (q.length > MAX_QUEUE) q.shift(); // the oldest go first
  let text = JSON.stringify(q);
  while (text.length > MAX_QUEUE_CHARS && q.length > 1) { q.shift(); text = JSON.stringify(q); }
  try { localStorage.setItem(QUEUE_KEY, text); } catch { /* full or blocked: the record is lost, the game is not */ }
}
/** A record goes in the queue; one with the same id (a snapshot taken when the page was hidden) is replaced. */
function enqueue(rec) {
  const q = readQueue().filter((r) => r.id !== rec.id);
  q.push(rec);
  writeQueue(q);
}
const drop = (id) => writeQueue(readQueue().filter((r) => r.id !== id));

// ---- sending ----
/** 'ok' (2xx), 'drop' (the server will never take it: a 4xx other than 429) or 'retry' (offline, busy, a server error). */
async function post(body) {
  try {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true });
    if (res.ok) return 'ok';
    return res.status >= 400 && res.status < 500 && res.status !== 429 ? 'drop' : 'retry';
  } catch { return 'retry'; }
}

let current = null; // the record being played
let flushing = false;
/** Sends the queue, one record per request and one after the other; a record leaves it only when the server took it or refused it for good. */
export async function flush() {
  if (!on || flushing) return;
  flushing = true;
  try {
    for (;;) {
      const rec = readQueue().find((r) => !current || r.id !== current.id); // the run still being played is not sent half way
      if (!rec) break;
      if ((await post(rec)) === 'retry') break;
      drop(rec.id);
    }
  } finally { flushing = false; }
}
let flushT = 0;
const flushSoon = () => { clearTimeout(flushT); flushT = setTimeout(flush, FLUSH_DELAY_MS); };

/** Once per install: the best times the phone already has, for levels 1 to 230 (the live runs only know what is played from now on). */
async function sendHistory() {
  try { if (localStorage.getItem(HISTORY_KEY)) return; } catch { return; }
  const times = [];
  for (const [k, v] of Object.entries(store.get().progress.best || {})) {
    const num = Number(k);
    if (Number.isInteger(num) && num >= 1 && num <= HISTORY_MAX_NUM && v && Number.isFinite(v.ms) && v.ms >= 0 && v.ms <= 86_400_000) times.push([num, Math.round(v.ms), Math.min(200, v.hints | 0), Math.min(1000, v.errors | 0)]);
  }
  times.sort((a, b) => a[0] - b[0]);
  if (times.length && (await post({ v: 1, kind: 'history', iid: installId(), times })) !== 'ok') return; // asked again the next time
  try { localStorage.setItem(HISTORY_KEY, '1'); } catch { /* blocked: it is not sent at all */ }
}

/**
 * The best time on the board of a normal level, asked once when it opens: { others, best } (how many other installs finished it, the
 * fastest clean first win among them in ms or null), or null when there is no answer (offline, slow over 4 s, an error, automation
 * without the force flag). The id of the install goes in a header, never in the URL. The win never waits for this.
 */
export async function fetchBest({ num, sig }) {
  if (!on || navigator.onLine === false) return null;
  const abort = new AbortController();
  const t = setTimeout(() => abort.abort(), BEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${ENDPOINT}/best?${new URLSearchParams({ num: String(num), sig })}`, { headers: { 'x-install': installId() }, signal: abort.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const a = await res.json();
    return a && Number.isInteger(a.others) && a.others >= 0 && (a.best === null || Number.isFinite(a.best)) ? { others: a.others, best: a.best } : null;
  } catch { return null; } finally { clearTimeout(t); }
}

/** The app started: the history (once), then whatever an earlier visit left in the queue. */
export async function start() {
  if (!on) return;
  await sendHistory();
  flush();
}

if (on) {
  const snapshot = () => { if (current) current.snapshot(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) snapshot(); });
  addEventListener('pagehide', snapshot);
  addEventListener('online', () => flush());
}

/**
 * A level screen opens: the record of this time it is played (null under automation).
 * info: { mode, num, date?, sig, n, regions, resumed, marksAtStart, clock, totals }, `clock()` the active ms of the screen's own clock (away
 * time left out, it works with the visible timer off and in calm mode), `totals()` the { hints, errors } the board counts so far.
 * A record that ends without a single move is not kept.
 */
export function begin(info) {
  if (!on) return null;
  const id = hex(8);
  const moves = [];
  let cut = false;
  let codeCount = 0;
  let closed = false;
  let acc = 0; // ms before the clock last started over (Borrar in the normal game sets it back to 0:00)
  let mark = info.resumed ? 0 : info.clock(); // a saved game keeps the time it already had; a new try starts at 0
  const base = info.resumed ? { hints: 0, errors: 0 } : info.totals(); // a calm retry starts from what the board counted before
  const now = () => Math.max(0, Math.round(acc + info.clock() - mark));
  const rec = {
    id,
    get closed() { return closed; },
    /** One thing the player did: { what, cell, count, amend, codes }; `codes` (cell * 4 + mark) says which cells a drag, an undo or a hint changed and to what; `amend` replaces the last move on that cell (a double tap is one cat). */
    step({ what, cell = -1, count = 1, amend = false, codes = null }) {
      if (closed) return;
      const t = now();
      if (amend) {
        const last = moves[moves.length - 1];
        if (last && last[1] === cell && (last[2] === 'x' || last[2] === 'r')) moves.pop();
      }
      if (cut || moves.length >= MAX_MOVES) { cut = true; return; }
      if (codes) {
        if (codeCount + codes.length > MAX_CODES) { cut = true; return; }
        codeCount += codes.length;
        moves.push([t, cell, what, count, codes]);
      } else moves.push([t, cell, what, count]);
    },
    /** Call just before the screen's clock goes back to 0. */
    clockReset() { acc = now(); mark = 0; },
    build(end) {
      const { hints, errors } = info.totals();
      return {
        v: 1, id, iid: installId(), mode: info.mode, num: info.mode === 'daily' ? 0 : info.num, ...(info.mode === 'daily' ? { date: info.date } : {}),
        sig: info.sig, n: info.n, ...(typeof info.regions === 'string' ? { regions: info.regions } : {}), end, ms: now(), hints: Math.max(0, hints - base.hints), errors: Math.max(0, errors - base.errors),
        resumed: !!info.resumed, marksAtStart: info.marksAtStart, ...(cut ? { cut: true } : {}), moves,
      };
    },
    /** The record ends ('win', 'lost' or 'leave'): queued, and sent a moment later. A record with no move is dropped. */
    finish(end) {
      if (closed) return;
      closed = true;
      if (current === rec) current = null;
      if (!moves.length) return;
      enqueue(rec.build(end));
      flushSoon();
    },
    /** The page is hidden: what there is so far goes in the queue as a 'leave' (the same record, if it goes on, replaces it). */
    snapshot() { if (!closed && moves.length) enqueue(rec.build('leave')); },
  };
  current = rec;
  return rec;
}
