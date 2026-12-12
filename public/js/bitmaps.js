// Rasterise once, scale cheaply. Every picture of a mark or a cat is an SVG (blur, clip, mask), which the browser re-renders on
// the CPU for every new raster scale and every time its layer is redone: on a phone at DPR 3 that backs up the raster/GPU
// pipeline and frames are held back (field data: idle main thread, 600 ms of presentation delay). Here each picture is drawn ONCE
// into a canvas at its real on-screen pixel size (x devicePixelRatio, capped at 3, x OVER so the scale pops stay sharp), kept as a
// PNG blob and used as a plain `background-image` of a class rule. Until a bitmap is ready (they are made while idle) the rule
// holds the SVG itself, so nothing waits for them. Rules live in one stylesheet shared by every element (a picture per rule,
// never per element, so it is decoded and rastered once).
import { flags } from './flags.js';

const OVER = 1.25;
const specs = new Map(); // name -> { sel, svg, w, h, tint, uri, key }
const ready = new Map(); // name -> { url, key }
let el = null;
let queued = false;
let busy = false;
let dirty = false;

export const dprCap = () => Math.min(3, window.devicePixelRatio || 1);
const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const keyOf = (s) => `${s.w.toFixed(1)}x${s.h.toFixed(1)}@${dprCap()}${s.tint || ''}`;

/** CSS for a picture: its bitmap when there is one of the right size, else the SVG. */
const pictureOf = (name, s) => {
  const r = flags.bitmaps ? ready.get(name) : null;
  return r ? `url("${r.url}")` : s.uri;
};

function flush() {
  dirty = false;
  if (!el) { el = document.createElement('style'); el.id = 'pics'; document.head.appendChild(el); }
  el.textContent = [...specs].map(([name, s]) => `${s.sel}{background-image:${pictureOf(name, s)}}`).join('\n');
}
function flushSoon() { if (!dirty) { dirty = true; queueMicrotask(flush); } }

/**
 * Registers (or updates) a picture: `sel` is the selector that gets it as a background, `svg` a standalone SVG document string,
 * `w` x `h` its size on screen in CSS px, `tint` (optional) a colour that replaces its colours but keeps its alpha (silhouettes).
 */
export function pic(name, sel, svg, w, h, tint = '') {
  const old = specs.get(name);
  const s = { sel, svg, w, h, tint, uri: old && old.svg === svg ? old.uri : uri(svg) };
  s.key = keyOf(s);
  specs.set(name, s);
  if (!old || old.sel !== sel || old.svg !== svg) flushSoon();
  bakeSoon();
}

export const bitmapOf = (name) => (ready.get(name) || {}).url || null;
export const bakedCount = () => ready.size;

/** Applies the current flags (bitmap or SVG) to every rule. */
export function refresh() { flushSoon(); if (flags.bitmaps) bakeSoon(); }

function bakeSoon() {
  if (queued || !flags.bitmaps) return;
  queued = true;
  const run = () => { queued = false; bakeAll(); };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 200);
}

async function bake(name, s) {
  const k = dprCap() * OVER;
  const w = Math.max(2, Math.round(s.w * k));
  const h = Math.max(2, Math.round(s.h * k));
  const doc = s.svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
  const src = URL.createObjectURL(new Blob([doc], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    c.drawImage(img, 0, 0, w, h);
    if (s.tint) { c.globalCompositeOperation = 'source-in'; c.fillStyle = s.tint; c.fillRect(0, 0, w, h); }
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (!blob) return false;
    const old = ready.get(name);
    ready.set(name, { url: URL.createObjectURL(blob), key: s.key });
    if (old) setTimeout(() => URL.revokeObjectURL(old.url), 2000);
    return true;
  } catch { return false; } finally { URL.revokeObjectURL(src); }
}

async function bakeAll() {
  if (busy) { bakeSoon(); return; }
  busy = true;
  let any = false;
  try {
    for (const [name, s] of [...specs]) {
      const r = ready.get(name);
      if (r && r.key === s.key) continue;
      if (document.hidden) break;
      if (await bake(name, s)) any = true;
      // one picture per turn of the loop: the page keeps answering taps meanwhile
      await new Promise((res) => setTimeout(res, 0));
    }
  } finally { busy = false; }
  if (any) flushSoon();
  if ([...specs].some(([n, s]) => !(ready.get(n) && ready.get(n).key === s.key)) && !document.hidden && flags.bitmaps && any) bakeSoon();
}
