// Rasterise once, scale cheaply. Every picture of a mark or a cat is an SVG (blur, clip, mask), which the browser re-renders on
// the CPU for every new raster scale and every time its layer is redone: on a phone at DPR 3 that backs up the raster/GPU
// pipeline and frames are held back (field data: idle main thread, 600 ms of presentation delay). Here each picture is drawn ONCE
// into a canvas at its real on-screen pixel size (x devicePixelRatio, capped at 3, x OVER so the scale pops stay sharp), kept as a
// PNG blob and used as a plain `background-image` of a class rule. Until a bitmap is ready (they are made while idle) the rule
// holds the SVG itself, so nothing waits for them. Rules live in one stylesheet shared by every element (a picture per rule,
// never per element, so it is decoded and rastered once).
//
// A picture is known by its CONTENT KEY: a hash of its SVG text and the output size in pixels. So a picture is never drawn twice:
//   - the ones already made of other sizes stay in memory (bounded, KEEP), so a board size that comes back is instant;
//   - pic-store.js keeps them in IndexedDB, so the next launch finds them (read in ONE transaction as soon as they are registered,
//     the hits applied in one style update, and only what is still missing is drawn);
//   - what is missing is drawn one picture at a time, only while the player is not touching (see waitOf) and the page is visible.
// Style updates go through the CSSOM, one rule per picture, and change only the rules whose picture or selector changed.
import { flags } from './flags.js';
import * as store from './pic-store.js';

const OVER = 1.25;
export const KEEP = 200; // pictures kept in memory (every size seen)
export const RECENT_MS = 2000; // a picture used this recently is never evicted
export const QUIET_MS = 700; // no drawing this long after the last pointerdown, move or up
const SLICE_MS = 5; // main thread time a batch of stored pictures may take before the page gets its turn
const TOUCH_MAX_MS = 5000; // a pointer "still down" for longer than this is a lost pointerup, not a finger

const specs = new Map(); // name -> { sel, svg, w, h, uri, hash }
const made = new Map(); // content key -> { url, at } (at: the last time a rule used it, or it was made)
const asked = new Set(); // keys already looked up in the store (a hit or a miss)
const applied = []; // per spec, in registration order: { sel, token, key } as it is in the stylesheet
let el = null;
let queued = false;
let busy = false;
let again = false;
let dirty = false;
let looking = false;
let lookups = Promise.resolve();

export const dprCap = () => Math.min(3, window.devicePixelRatio || 1);
const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** 53-bit string hash (cyrb53): the same text always gives the same key, in every launch. */
export function hashOf(str) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The size in device pixels a picture of `w` x `h` CSS px is drawn at. */
export const pixelSize = (w, h, dpr) => ({ w: Math.max(2, Math.round(w * dpr * OVER)), h: Math.max(2, Math.round(h * dpr * OVER)) });
/** What a picture is: its SVG (as a hash) and the pixels it is drawn at. A changed SVG of the same size is another picture. */
export const contentKey = (hash, pw, ph) => `${hash}.${pw}x${ph}`;
const keyOf = (s) => { const p = pixelSize(s.w, s.h, dprCap()); return contentKey(s.hash, p.w, p.h); };

/**
 * Which made pictures to drop to keep `keep`: the least recently used first, never one in `inUse` or used within `recent` ms of `now`.
 * entries: [[key, { at }]...]. Returns the keys (fewer than needed when too many are protected: the bound gives way, a rule never does).
 */
export function evictChoice(entries, now, inUse, keep = KEEP, recent = RECENT_MS) {
  const extra = entries.length - keep;
  if (extra <= 0) return [];
  return entries.filter(([k, m]) => !inUse.has(k) && now - m.at >= recent).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1)).slice(0, extra).map(([k]) => k);
}

/**
 * How long to wait before drawing (ms; 0 = go, Infinity = the page is hidden: wait for it to come back). The player touching, or
 * having touched less than QUIET_MS ago, or a hold asked for by holdBakes (the win sequence), all mean wait.
 */
export function waitOf(now, { lastTouch = -Infinity, touching = 0, holdUntil = 0, hidden = false } = {}) {
  if (hidden) return Infinity;
  const down = touching > 0 && now - lastTouch < TOUCH_MAX_MS; // a finger that is down and still counts as touching: look again soon
  return Math.max(0, holdUntil - now, lastTouch + QUIET_MS - now, down ? 100 : 0);
}

// ---- when it is quiet ----
const touch = { lastTouch: -Infinity, touching: 0, holdUntil: 0 };
if (typeof window !== 'undefined') {
  const stamp = (e) => {
    touch.lastTouch = performance.now();
    if (e.type === 'pointerdown') touch.touching++;
    else if (e.type === 'pointerup' || e.type === 'pointercancel') touch.touching = Math.max(0, touch.touching - 1);
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(type, stamp, { capture: true, passive: true });
}
/** Nothing is drawn for the next `ms` (the win sequence: the sheet is not in yet). */
export function holdBakes(ms) { touch.holdUntil = Math.max(touch.holdUntil, performance.now() + ms); }

/** Resolves when drawing a picture is allowed: not touching, not just after, not held, and the page visible (it resumes on visibilitychange). */
function quiet() {
  return new Promise((resolve) => {
    const check = () => {
      const wait = waitOf(performance.now(), { ...touch, hidden: document.hidden });
      if (wait === 0) resolve();
      else if (wait === Infinity) document.addEventListener('visibilitychange', check, { once: true });
      else setTimeout(check, Math.max(16, wait));
    };
    check();
  });
}

// ---- the stylesheet ----
let cssom = true; // false once the browser refused a rule: the whole text is written instead, as it always was
function flush() {
  dirty = false;
  if (!el) { el = document.createElement('style'); el.id = 'pics'; document.head.appendChild(el); }
  const sheet = cssom ? el.sheet : null;
  const now = performance.now();
  const texts = [];
  let changed = false;
  let i = 0;
  for (const s of specs.values()) {
    const key = flags.bitmaps ? keyOf(s) : null;
    const m = key ? made.get(key) : null;
    if (m) m.at = now;
    const token = m ? key : `svg:${s.hash}`;
    const a = applied[i];
    const text = `${s.sel}{background-image:${m ? `url("${m.url}")` : s.uri}}`;
    texts.push(text);
    if (!a || a.sel !== s.sel || a.token !== token) {
      changed = true;
      if (sheet) {
        try { if (a) sheet.deleteRule(i); sheet.insertRule(text, i); } catch { cssom = false; }
      }
      applied[i] = { sel: s.sel, token, key: m ? key : null };
    } else if (m) applied[i].key = key;
    i++;
  }
  if (changed && (!sheet || !cssom)) el.textContent = texts.join('\n');
  evict();
}
function flushSoon() { if (!dirty) { dirty = true; queueMicrotask(flush); } }

function evict() {
  if (made.size <= KEEP) return;
  const inUse = new Set(applied.map((a) => a && a.key).filter(Boolean));
  for (const k of evictChoice([...made], performance.now(), inUse)) { URL.revokeObjectURL(made.get(k).url); made.delete(k); asked.delete(k); } // the store still has it: look there again
}

/**
 * Registers (or updates) a picture: `sel` is the selector that gets it as a background, `svg` a standalone SVG document string,
 * `w` x `h` its size on screen in CSS px.
 */
export function pic(name, sel, svg, w, h) {
  const old = specs.get(name);
  const same = old && old.svg === svg;
  specs.set(name, { sel, svg, w, h, uri: same ? old.uri : uri(svg), hash: same ? old.hash : hashOf(svg) });
  if (!old || old.sel !== sel || !same) flushSoon();
  lookupSoon();
  bakeSoon();
}

export const bitmapOf = (name) => { const s = specs.get(name); const m = s && flags.bitmaps ? made.get(keyOf(s)) : null; return m ? m.url : null; };
export const bakedCount = () => [...specs.values()].filter((s) => made.has(keyOf(s))).length;

/** Applies the current flags (bitmap or SVG) to every rule. */
export function refresh() { flushSoon(); if (flags.bitmaps) { lookupSoon(); bakeSoon(); } }

// ---- the store: what an earlier launch (or an earlier size) already drew ----
function lookupSoon() {
  if (looking || !flags.bitmaps) return;
  looking = true;
  lookups = Promise.all([lookups, Promise.resolve().then(lookup)]); // the earlier ones too: drawing waits for every answer
}
async function lookup() {
  looking = false;
  const want = [];
  for (const s of specs.values()) {
    const k = keyOf(s);
    if (!made.has(k) && !asked.has(k)) { asked.add(k); want.push(k); }
  }
  if (!want.length) return;
  const hits = await store.getMany(want);
  let from = performance.now();
  for (const [k, buf] of hits) {
    if (made.has(k)) continue;
    made.set(k, { url: URL.createObjectURL(new Blob([buf], { type: 'image/png' })), at: performance.now() });
    // a blob URL is not free on a phone: a whole set at once held the page for a long frame, so it goes in short slices
    if (performance.now() - from > SLICE_MS) { await new Promise((res) => setTimeout(res, 0)); from = performance.now(); }
  }
  if (hits.size) flushSoon(); // every hit in one style update
}

// ---- drawing what is still missing ----
function bakeSoon() {
  if (!flags.bitmaps) return;
  if (busy) { again = true; return; }
  if (queued) return;
  queued = true;
  const run = () => { queued = false; bakeAll(); };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 200);
}

async function bake(s, key) {
  const { w, h } = pixelSize(s.w, s.h, dprCap());
  const doc = s.svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
  const src = URL.createObjectURL(new Blob([doc], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true }); // drawn on the CPU: toBlob then never waits for the GPU to hand the pixels back
    c.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (!blob) return false;
    if (!made.has(key)) made.set(key, { url: URL.createObjectURL(blob), at: performance.now() });
    blob.arrayBuffer().then((buf) => store.put(key, buf)).catch(() => {}); // kept for the next launch; a failure only means it is drawn again then
    return true;
  } catch { return false; } finally { URL.revokeObjectURL(src); }
}

async function bakeAll() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    // what the store has comes first: it is applied before anything is drawn
    let p;
    do { p = lookups; await p; } while (p !== lookups);
    for (const s of [...specs.values()]) {
      if (!flags.bitmaps) break;
      const key = keyOf(s);
      if (made.has(key)) continue;
      await quiet(); // never while the player touches, nor just after, nor in the win sequence
      if (!flags.bitmaps) break;
      if (made.has(key)) continue;
      if (await bake(s, key)) flushSoon();
      // one picture per turn of the loop: the page keeps answering taps meanwhile
      await new Promise((res) => setTimeout(res, 0));
    }
  } finally { busy = false; }
  if (again) { again = false; bakeSoon(); }
}
