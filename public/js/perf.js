// Light mode for weak devices. After a tap, long frames are noticed (Chromium reports them for free; elsewhere one frame in a few is
// timed, from the tap to the end of its first frame); when several are slow, the non-essential effects (sparkles, rings, the board punch, the line sheen, the reverb send, ear twitches) are
// dropped for the rest of the session. The cross and cat placement animations and every sound stay. Nothing runs while the
// player is not touching the board, and a device that never stumbles stops being timed (a rAF loop would cost a frame of
// main-thread work per vsync, which is what it is meant to save).

import { noteLite } from './telemetry.js';

const KEY = 'michis.lite'; // sessionStorage: a reload in the same tab keeps the tier ('<build>:e' = eased, '<build>:1' = light)
// The tier belongs to the build that measured it: an update (which reloads the same tab) starts again from every effect, so a fix
// for a slow build is not hidden by the light mode that slow build turned on.
const BUILD = (typeof document !== 'undefined' && document.querySelector('meta[name="build"]')?.content) || '';
const SLOW_MS = 70; // tap to the end of its first frame: more than four 60 Hz frames
const SLOW_SCORE = 6; // this many more slow taps than fast ones raise the tier (fallback timing, where long-animation-frame does not exist)
const EVERY = 3;
const CALM_TAPS = 20; // this many fast timed taps in a row: the device is fine, stop timing

// Tiers: 0 = everything. 1 = eased: the effects stay, but lighter (half the particles, the fx canvas at 1x and 30 fps). 2 = light: the
// non-essential effects (sparkles, rings, the flash, the sheen, the reverb send, ear tilts) are dropped for the rest of the session.
// The cross and cat placement animations and every sound stay in every tier. A tier is a last resort for a device that is really
// struggling: it takes SUSTAINED slowness to go up one step (see LOAF_*), never a hiccup, and each step needs it again.
let tier = 0;
try {
  const [b, v] = (sessionStorage.getItem(KEY) || '').split(':');
  tier = b !== BUILD ? 0 : v === '1' ? 2 : v === 'e' ? 1 : 0;
  if (!tier) sessionStorage.removeItem(KEY);
} catch { /* storage blocked */ }
const paint = () => { const d = document.documentElement.dataset; if (tier >= 2) d.lite = '1'; else delete d.lite; if (tier === 1) d.eased = '1'; else delete d.eased; };
paint();
if (tier) noteLite(tier, { kind: 'restored' });

let frozen = false;
/** /diag stops the automatic tier changes while it measures, so every variant runs under the conditions it asked for. */
export const freeze = (on = true) => { frozen = on; };
export const lite = () => tier >= 2;
export const eased = () => tier >= 1;
export const tierNow = () => tier;

/** Moves to `t` (0..2), telling telemetry why. `why` is a small plain object ({kind, ...numbers}). */
export function setTier(t, why = { kind: 'forced' }) {
  if (t === tier) return;
  tier = t;
  noteLite(t, why);
  paint();
  try { if (t) sessionStorage.setItem(KEY, `${BUILD}:${t === 2 ? '1' : 'e'}`); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function setLite(on = true, why) { setTier(on ? 2 : 0, why); }

const LOAF_WINDOW_MS = 1500; // a long frame this soon after a mark is the mark's
const LOAF_COUNT = 8; // this many long frames (over 50 ms) ...
const LOAF_BIG = 4; // ... of which at least this many over 100 ms ...
const LOAF_SPAN_MS = 8000; // ... within this span raise the tier by one
const LOAF_MARKS = 4; // ... and they must follow at least this many different marks (not one stuck moment)

let lastMark = -1e9;
let markNo = 0;
let loafs = []; // {t, d, m}
let observer = null;

/**
 * Chromium reports every frame over 50 ms by itself ("long-animation-frame"): free to listen to, so where it exists that is the
 * whole detector. Elsewhere (Safari, Firefox) one frame after a tap in three is timed instead.
 */
function observeLoaf() {
  if (observer !== null) return observer;
  observer = false;
  try {
    if (typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame')) {
      observer = new PerformanceObserver((list) => {
        if (frozen) return;
        const now = performance.now();
        for (const e of list.getEntries()) {
          if (e.startTime - lastMark > LOAF_WINDOW_MS || e.startTime < lastMark - 100) continue;
          loafs.push({ t: e.startTime, d: e.duration, m: markNo });
        }
        loafs = loafs.filter((l) => now - l.t < LOAF_SPAN_MS);
        const big = loafs.filter((l) => l.d >= 100).length;
        const marks = new Set(loafs.map((l) => l.m)).size;
        if (loafs.length >= LOAF_COUNT && big >= LOAF_BIG && marks >= LOAF_MARKS && tier < 2) {
          setTier(tier + 1, { kind: 'loaf', n: loafs.length, big, marks, span: Math.round(now - loafs[0].t), max: Math.round(Math.max(...loafs.map((l) => l.d))) });
          loafs = [];
          if (tier >= 2) observer.disconnect();
        }
      });
      observer.observe({ type: 'long-animation-frame', buffered: false });
    }
  } catch { observer = false; }
  return observer;
}

let pending = false;
let score = 0;
let calm = 0;
let taps = 0;
const chan = typeof MessageChannel === 'function' ? new MessageChannel() : null;

/** Called after a mark. Where the browser reports long frames it just notes the moment; otherwise it times one frame in a few. */
export function watchFrames() {
  if (tier >= 2 || frozen || document.hidden) return;
  lastMark = performance.now();
  markNo++;
  if (observeLoaf()) return;
  if (pending || calm >= CALM_TAPS) return;
  if (taps++ % EVERY) return; // a timed frame is itself a frame of work: one tap in a few is enough
  pending = true;
  const t0 = lastMark;
  requestAnimationFrame(() => {
    // the message is handled after this frame's rendering, so its time is when the frame was done
    const done = () => {
      pending = false;
      const slow = performance.now() - t0 > SLOW_MS;
      score = slow ? score + 1 : Math.max(0, score - 1);
      calm = slow ? 0 : calm + 1;
      if (score >= SLOW_SCORE && tier < 2) { setTier(tier + 1, { kind: 'timing', score }); score = 0; calm = 0; }
    };
    if (chan) { chan.port1.onmessage = done; chan.port2.postMessage(0); } else setTimeout(done, 0);
  });
}

// debug/test hook: the last verdicts
if (typeof window !== 'undefined') Object.defineProperty(window, '__michisPerf', { get: () => ({ lite: tier >= 2, tier, score, calm, loafs: loafs.length, loaf: observer !== false && observer !== null }) });
