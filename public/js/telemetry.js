// Field telemetry: what a real phone does while somebody plays, sent anonymously to POST /api/perf (one report per level, plus one
// when the page is hidden). Everything is aggregated in memory per level (percentiles, the ten worst long frames), never raw
// streams. Nothing runs per frame: the long-animation-frame and event-timing observers are filled in by the browser, and the only
// rAF work is two callbacks per tap, a loop for 3 s after the winning tap, and (where long-animation-frame does not exist) a loop
// for 1 s after a cat tap. Skipped under automation unless localStorage['michis.perf.force'] is set.

import { ambientId } from './ambient.js';

const ENDPOINT = '/api/perf';
const MAX_BYTES = 16000;
const MAX_SAMPLES = 300; // per metric and level
const TOP_LOAF = 10;
const WIN_MS = 3000;
const CAT_FRAMES_MS = 1000;
const MARK_WINDOW_MS = 1500; // a long frame this soon after a mark is blamed on it

let force = false;
try { force = !!localStorage.getItem('michis.perf.force'); } catch { /* storage blocked */ }
const on = !(navigator.webdriver && !force);

const IID_KEY = 'michis.perf.id';
const LAST_KEY = 'michis.perf.last';
const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b & 15).toString(16)).join('');
let iid = '';
try { iid = localStorage.getItem(IID_KEY) || ''; if (!/^[a-z0-9]{6,40}$/.test(iid)) { iid = hex(12); localStorage.setItem(IID_KEY, iid); } } catch { iid = iid || hex(12); }

const r1 = (x) => Math.round(x * 10) / 10;
const base = (u = '') => String(u).split('?')[0].split('/').pop().slice(0, 40);
const cut = (s, n) => String(s || '').slice(0, n);

/** {n, p50, p95, max} of a list of numbers (ms). */
export function stats(list) {
  const a = list.filter(Number.isFinite).sort((x, y) => x - y);
  const n = a.length;
  if (!n) return { n: 0 };
  const q = (p) => r1(a[Math.min(n - 1, Math.floor(n * p))]);
  return { n, p50: q(0.5), p95: q(0.95), max: r1(a[n - 1]) };
}

// ---- device ----
const device = {
  ua: navigator.userAgent,
  dpr: window.devicePixelRatio,
  screen: [screen.width, screen.height],
  viewport: [innerWidth, innerHeight],
  cores: navigator.hardwareConcurrency || 0,
  mem: navigator.deviceMemory || 0,
  standalone: (() => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch { return false; } })(),
  reduced: (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })(),
  build: document.querySelector('meta[name="build"]')?.content || '',
  version: document.querySelector('meta[name="version"]')?.content || '',
  buildTime: document.querySelector('meta[name="build-time"]')?.content || '',
  uad: null,
  lite: { on: !!document.documentElement.dataset.lite, at: null, tier: 0, n: 0, log: [] },
};
try {
  const u = navigator.userAgentData;
  if (u) {
    device.uad = { brands: (u.brands || []).map((b) => `${cut(b.brand, 30)} ${b.version}`).slice(0, 5), mobile: u.mobile, platform: u.platform };
    // the model and the OS version are not in the (reduced) user agent: ask once, off the critical path
    if (on) setTimeout(() => u.getHighEntropyValues(['model', 'platformVersion']).then((v) => { device.uad.model = cut(v.model, 40); device.uad.platformVersion = cut(v.platformVersion, 20); }).catch(() => {}), 2000);
  }
} catch { /* ignore */ }

/** The random id of this install (the same one the game's reports carry). */
export const installId = () => iid;

/** The device block of a report (what /diag sends along with its runs). */
export function deviceInfo() { return { ...device, ambient: ambientId(), lite: { ...device.lite, on: !!document.documentElement.dataset.lite || device.lite.on } }; }

/**
 * perf.js tells when the effects tier changes (0 full, 1 eased, 2 light): `on` stays "light mode is on" (tier 2), `tier` is the
 * current step, `n` how many times it went up or down this page load, `log` the last five changes with their reason
 * ({kind: 'loaf'|'timing'|'forced'|'restored', plus the numbers that decided it}).
 */
export function noteLite(tier, why = {}) {
  const prev = device.lite || {};
  const at = Math.round(performance.now());
  device.lite = {
    on: tier >= 2, at, tier, n: (prev.n || 0) + (why.kind === 'restored' ? 0 : 1),
    log: [...(prev.log || []), { tier, at, ...why }].slice(-5),
  };
}

// ---- per-level state ----
let lv = null; // the level being played
let loafSupported = false;
let observer = null;

function fresh(info) {
  return {
    info, t0: performance.now(), sent: false, dirty: false,
    s: { cat: [], x: [], xd: [], cf: [] }, // sample lists, ms
    open: null,
    ev: { delay: [], proc: [], pres: [], slow: 0 },
    loaf: { n: 0, blocking: 0, top: [] },
    win: null, winAt: null, sheet: null, winTimer: 0,
    lastMark: { k: '', t: -1e9 },
  };
}

/** A level screen opens. */
export function level(info) {
  if (!on) return null;
  if (lv) end('leave');
  lv = fresh(info);
  watch();
  return lv;
}

/** The board was fitted and is on screen: time from the screen being built to the frame that shows it. */
export function shown() {
  if (!lv) return;
  const l = lv;
  requestAnimationFrame(() => requestAnimationFrame((t) => { l.open = Math.round(t - l.t0); l.dirty = true; }));
}

/** A mark that should show up on screen: `kind` is 'x' (a tap), 'xd' (a drag started) or 'cat'; `t0` is the event time (ms, performance.now scale). */
export function mark(kind, t0) {
  if (!lv) return;
  const l = lv;
  const start = Number.isFinite(t0) && t0 > 0 ? t0 : performance.now();
  l.lastMark = { k: kind, t: start };
  requestAnimationFrame(() => requestAnimationFrame((t) => {
    if (l.s[kind].length < MAX_SAMPLES) l.s[kind].push(t - start);
    l.dirty = true;
  }));
  if (kind === 'cat' && !loafSupported) frames(l, CAT_FRAMES_MS, l.s.cf);
}

/** Frame gaps for `ms` from now (a rAF loop that only lives that long). */
function frames(l, ms, into) {
  const end_ = performance.now() + ms;
  let last = performance.now();
  const f = (t) => {
    if (into.length < MAX_SAMPLES * 2) into.push(t - last);
    last = t;
    if (t < end_) requestAnimationFrame(f); else l.dirty = true;
  };
  requestAnimationFrame(f);
}

/** The board was just solved: watch the frames for three seconds, then send the level's report. */
export function solved() {
  if (!lv) return;
  const l = lv;
  l.winAt = performance.now();
  const gaps = [];
  let last = -1;
  let first = 0;
  const end_ = l.winAt + WIN_MS;
  const f = (t) => {
    if (last < 0) first = Math.max(0, t - l.winAt); // the first frame callback: how long the solving tap waited for it
    else gaps.push(t - last);
    last = t;
    if (t < end_) { requestAnimationFrame(f); return; }
    l.win = { ...stats(gaps), over50: gaps.filter((g) => g > 50).length, first: r1(first) };
    l.dirty = true;
    finishWin(l);
  };
  requestAnimationFrame(f);
  l.winTimer = setTimeout(() => { if (!l.win) finishWin(l); }, WIN_MS + 1500); // a hidden tab never runs rAF
}

function finishWin(l) {
  clearTimeout(l.winTimer);
  if (l.done) return;
  l.done = true;
  if (lv === l) lv = null;
  flush(l, 'win');
}

/** The win sheet was added: time from the solving tap to its first frame. */
export function winSheet() {
  if (!lv || lv.winAt == null) return;
  const l = lv;
  requestAnimationFrame(() => requestAnimationFrame((t) => { l.sheet = Math.round(t - l.winAt); l.dirty = true; }));
}

// ---- observers ----
function watch() {
  if (observer || typeof PerformanceObserver !== 'function') return;
  observer = true;
  const types = PerformanceObserver.supportedEntryTypes || [];
  loafSupported = types.includes('long-animation-frame');
  const sub = (opts, fn) => { try { new PerformanceObserver((list) => list.getEntries().forEach(fn)).observe(opts); } catch { /* unsupported */ } };
  if (loafSupported) sub({ type: 'long-animation-frame', buffered: false }, onLoaf);
  if (types.includes('event')) sub({ type: 'event', durationThreshold: 16, buffered: false }, onEvent);
}

function onLoaf(e) {
  const l = lv;
  if (!l) return;
  l.loaf.n++;
  l.loaf.blocking += e.blockingDuration || 0;
  l.dirty = true;
  const worst = l.loaf.top;
  if (worst.length >= TOP_LOAF && e.duration <= worst[worst.length - 1].d) return;
  const sc = (e.scripts || []).slice().sort((a, b) => b.duration - a.duration).slice(0, 3)
    .map((s) => ({ i: cut(s.invoker, 60), s: base(s.sourceURL), f: cut(s.sourceFunctionName, 40), d: Math.round(s.duration), fl: Math.round(s.forcedStyleAndLayoutDuration || 0) }));
  const near = e.startTime - l.lastMark.t;
  worst.push({
    d: Math.round(e.duration), b: Math.round(e.blockingDuration || 0), rs: Math.round(e.renderStart - e.startTime) || 0,
    sl: Math.round(e.styleAndLayoutStart - e.startTime) || 0, at: Math.round(e.startTime - l.t0),
    k: near >= -100 && near < MARK_WINDOW_MS ? l.lastMark.k : '', sc,
  });
  worst.sort((a, b) => b.d - a.d);
  if (worst.length > TOP_LOAF) worst.length = TOP_LOAF;
}

function onEvent(e) {
  const l = lv;
  if (!l || (e.name !== 'pointerdown' && e.name !== 'pointerup' && e.name !== 'click')) return;
  l.ev.slow++;
  if (l.ev.delay.length >= MAX_SAMPLES) return;
  l.ev.delay.push(e.processingStart - e.startTime);
  l.ev.proc.push(e.processingEnd - e.processingStart);
  l.ev.pres.push(Math.max(0, e.startTime + e.duration - e.processingEnd));
  l.dirty = true;
}

// ---- reports ----
function build(reason, l) {
  const rep = {
    v: 1, iid, reason, build: device.build, t: Math.round(performance.now()),
    device: deviceInfo(),
    level: l ? { ...l.info, ms: Math.round(performance.now() - l.t0) } : { mode: 'none' },
    m: l ? {
      cat: stats(l.s.cat), x: stats(l.s.x), xd: stats(l.s.xd), open: l.open, sheet: l.sheet,
      // the events the browser flags are the slow ones (>= 16 ms): n counts them, the stats describe them
      ev: { n: l.ev.slow, min: 16, delay: stats(l.ev.delay), proc: stats(l.ev.proc), pres: stats(l.ev.pres) },
      win: l.win, catFrames: l.s.cf.length ? stats(l.s.cf) : undefined,
    } : {},
    loaf: l ? { api: loafSupported, n: l.loaf.n, blocking: Math.round(l.loaf.blocking), top: l.loaf.top } : { api: loafSupported, n: 0, blocking: 0, top: [] },
  };
  return rep;
}

function fit(rep) {
  let s = JSON.stringify(rep);
  const trim = [() => rep.loaf.top.forEach((t) => { t.sc.length = Math.min(t.sc.length, 1); }), () => { rep.loaf.top.length = Math.min(rep.loaf.top.length, 3); }, () => { rep.loaf.top = []; }];
  for (const step of trim) { if (s.length <= MAX_BYTES) break; step(); s = JSON.stringify(rep); }
  return s;
}

function send(body) {
  try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return; } catch { /* fall through */ }
  try { fetch(ENDPOINT, { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {}); } catch { /* ignore */ }
}

/**
 * Leave the level (reason 'leave', only when `only` is still the current one) or snapshot it ('hidden'). A level left while the
 * win frames are still being timed is sent by that timer instead. At most one report per level, plus one per hide that found new data.
 */
export function end(reason, only) {
  const l = lv;
  if (!l || (only && only !== l)) return;
  if (reason !== 'hidden') {
    lv = null;
    if (l.winAt != null && !l.done) return; // finishWin sends it
    l.done = true;
  }
  flush(l, reason);
}

function flush(l, reason) {
  if (!l.dirty && l.sent) return;
  const body = fit(build(reason, l));
  l.sent = true;
  l.dirty = false;
  try { localStorage.setItem(LAST_KEY, body); } catch { /* ignore */ }
  send(body);
}

if (on) {
  const hide = () => { if (lv) end('hidden'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
  addEventListener('pagehide', hide);
}

/** The text for "Copiar diagnóstico": the level in progress, else the last report sent, else just the device. */
export function diagnostic() {
  let rep = null;
  if (lv) rep = build('copy', lv);
  else {
    try { rep = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch { rep = null; }
  }
  if (!rep) rep = build('copy', null);
  if (rep.device && !rep.device.ambient) rep.device.ambient = ambientId(); // a report stored before the ambients existed
  return JSON.stringify(rep, null, 1);
}
