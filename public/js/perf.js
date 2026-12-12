// Light mode for weak devices. After a tap, long frames are noticed (Chromium reports them for free; elsewhere one frame in a few is
// timed, from the tap to the end of its first frame); when several are slow, the non-essential effects (sparkles, rings, the board punch, the line sheen, the reverb send, ear twitches) are
// dropped for the rest of the session. The cross and cat placement animations and every sound stay. Nothing runs while the
// player is not touching the board, and a device that never stumbles stops being timed (a rAF loop would cost a frame of
// main-thread work per vsync, which is what it is meant to save).

import { noteLite } from './telemetry.js';

const KEY = 'michis.lite'; // sessionStorage: a reload in the same tab stays light
const SLOW_MS = 70; // tap to the end of its first frame: more than four 60 Hz frames
const SLOW_SCORE = 3; // this many more slow taps than fast ones turn light mode on
const EVERY = 3;
const CALM_TAPS = 20; // this many fast timed taps in a row: the device is fine, stop timing

let light = false;
try { light = sessionStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
if (light) document.documentElement.dataset.lite = '1';

export const lite = () => light;

export function setLite(on = true) {
  if (light === on) return;
  light = on;
  noteLite(on);
  if (on) document.documentElement.dataset.lite = '1'; else delete document.documentElement.dataset.lite;
  try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

const LOAF_WINDOW_MS = 1500; // a long frame this soon after a mark is the mark's
const LOAF_COUNT = 4; // this many in LOAF_SPAN_MS turn light mode on
const LOAF_SPAN_MS = 10000;

let lastMark = -1e9;
let loafs = [];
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
        for (const e of list.getEntries()) {
          if (e.startTime - lastMark > LOAF_WINDOW_MS || e.startTime < lastMark - 100) continue;
          loafs.push(e.startTime);
        }
        loafs = loafs.filter((t) => performance.now() - t < LOAF_SPAN_MS);
        if (loafs.length >= LOAF_COUNT) { setLite(true); observer.disconnect(); }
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
  if (light || document.hidden) return;
  lastMark = performance.now();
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
      if (score >= SLOW_SCORE) setLite(true);
    };
    if (chan) { chan.port1.onmessage = done; chan.port2.postMessage(0); } else setTimeout(done, 0);
  });
}

// debug/test hook: the last verdicts
if (typeof window !== 'undefined') Object.defineProperty(window, '__michisPerf', { get: () => ({ lite: light, score, calm, loafs: loafs.length, loaf: observer !== false && observer !== null }) });
