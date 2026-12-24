// Particles and small effects. Everything that flies (dust, confetti, paws, hearts, rings, the lit regions of a won board) is
// drawn on ONE canvas by one rAF loop: no DOM node per particle, no style recalc per animating element and a single compositor
// layer, which is what made the win drop frames. Only the thump, the flash and the ace glow are DOM animations, and they move
// opacity (the thump scales one cell, never anything bigger) so nothing big is ever re-rastered at a new scale.
import { flags } from './flags.js';
import { eased } from './perf.js';
import { looks } from './storage.js';

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

window.__michisFx = { lastBurst: 0, paper: 'conf' }; // debug/test hook: the size of the last win burst, and what its confetti was

const rand = (a, b) => a + Math.random() * (b - a);
const COLORS = ['#FFC94A', '#F6AECB', '#7DD3C8', '#79BCEB', '#BCA7EE', '#F7B48E'];

const SHAPES = {};
function shape(kind) {
  if (SHAPES[kind]) return SHAPES[kind];
  const p = new Path2D();
  if (kind === 'heart') p.addPath(new Path2D('M12 20.5C5 15.5 3 12 3 8.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.6c0 3.4-2 6.9-9 11.9z'));
  else if (kind === 'fish') { // the eye is a hole: the other way round
    p.addPath(new Path2D('M8 12C11 5.500 19 5 23 12C19 19 11 18.500 8 12L1.500 5.500C3 10 3 14 1.500 18.500Z'));
    p.moveTo(20, 10.6);
    p.arc(18.6, 10.6, 1.4, 0, Math.PI * 2, true);
  } else {
    const e = (cx, cy, rx, ry, rot = 0) => { p.moveTo(cx + rx, cy); p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); };
    e(12, 16.2, 5, 4.2); e(5.2, 11, 2.1, 2.8, -0.314); e(9.5, 6.6, 2.1, 2.9); e(14.5, 6.6, 2.1, 2.9); e(18.8, 11, 2.1, 2.8, 0.314);
  }
  return (SHAPES[kind] = p);
}

// Easing of the whole flight (close to cubic-bezier(.2,.7,.3,1)).
const ease = (t) => 1 - (1 - t) ** 2.6;
const lerp = (a, b, f) => a + (b - a) * f;

let cv = null, cx = null, dpr = 1, raf = 0, lastT = 0, slow = 0;
let lastDraw = 0;
let lowRes = false; // once the device shows it cannot keep up (sustained slow frames), the canvas stays at 1x and 30 fps for the session
let relTimer = 0;
const parts = []; // flying things: {draw(ctx, t), t0, dur}
const lights = []; // lit groups of rounded rects over the board: {rects, r, t0, fadeAt}
const now = () => performance.now();

/** Backing store scale: the device's, at most flags.fxDpr (2), and 1 once the device shows it struggles or the tier is eased. */
function wantDpr() {
  if (lowRes || eased()) return 1;
  const d = window.devicePixelRatio || 1;
  return flags.fxDpr === 0 ? d : Math.min(flags.fxDpr, d);
}

function canvas() {
  if (!cv) {
    cv = document.createElement('canvas');
    cv.className = 'fx-layer';
    cx = cv.getContext('2d');
  }
  clearTimeout(relTimer);
  if (!cv.isConnected) document.body.appendChild(cv);
  cv.style.display = '';
  const w = window.innerWidth, h = window.innerHeight;
  dpr = wantDpr();
  cv.style.width = `${w}px`; // CSS size = the viewport whatever the backing store is
  cv.style.height = `${h}px`;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  return cv;
}

/** Nothing is animating: clear the canvas and give its backing store back (a new burst makes it again). */
function release() {
  relTimer = 0;
  if (!cv || parts.length || lights.length) return;
  cv.width = 0;
  cv.height = 0;
  cv.style.display = 'none';
}

function kick() {
  canvas();
  if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); }
}

function lightAlpha(l, t) {
  // 0 -> .5 at 30% -> .12 at the end of 700 ms (the old CSS glow), held, then faded out when asked
  const p = Math.min(1, (t - l.t0) / 700);
  if (t < l.t0) return 0;
  const e = ease(p);
  const a = e < 0.3 ? (0.5 * e) / 0.3 : lerp(0.5, 0.12, (e - 0.3) / 0.7);
  return l.fadeAt ? a * Math.max(0, 1 - (t - l.fadeAt) / 300) : a;
}

function frame(t) {
  raf = 0;
  // adaptive resolution: six slow frames in a net count (a software-rendered or very slow device) drop the canvas to 1x and 30 fps
  if (lastT && !lowRes && flags.adaptive) {
    slow = t - lastT > 34 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 6) { lowRes = true; canvas(); }
  }
  lastT = t;
  if ((lowRes || eased()) && t - lastDraw < 28) { raf = requestAnimationFrame(frame); return; } // a slow device draws the effects at 30 fps, leaving the rest of the page its frames
  lastDraw = t;
  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.clearRect(0, 0, cv.width, cv.height);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = lights.length - 1; i >= 0; i--) {
    const l = lights[i];
    if (l.fadeAt && t > l.fadeAt + 300) { lights.splice(i, 1); continue; }
    const a = lightAlpha(l, t);
    if (a <= 0) continue;
    cx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    cx.fill(l.path);
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    const f = (t - p.t0) / p.dur;
    if (f >= 1) { parts.splice(i, 1); continue; }
    if (f >= 0) p.draw(cx, ease(f), f);
  }
  if (parts.length || lights.some((l) => l.fadeAt || t < l.t0 + 700)) raf = requestAnimationFrame(frame);
  else if (!lights.length) { cx.clearRect(0, 0, cv.width, cv.height); clearTimeout(relTimer); relTimer = setTimeout(release, 1200); } // released a moment later, so a run of cats does not rebuild it each time. A held light with nothing moving stays as drawn, no more frames
}

const add = (delay, dur, draw) => { parts.push({ t0: now() + delay, dur, draw }); kick(); };

/** Draws `kind` ('paw' | 'heart' | 'fish') centred at 0,0 in a `size` px box, in the current colour. */
function glyph(c, kind, size, color) {
  const k = size / 24;
  c.scale(k, k);
  c.translate(-12, -12);
  c.fillStyle = color;
  c.fill(shape(kind));
}

// reading a custom property forces a style recalculation: once in a while is enough (the theme rarely changes mid-level)
let dustVal = '';
let dustAt = -1e9;
function dustColor() {
  const t = now();
  if (t - dustAt > 2000) { dustAt = t; dustVal = getComputedStyle(document.documentElement).getPropertyValue('--dust').trim() || 'rgba(74,58,92,.3)'; }
  return dustVal;
}

/** Tiny dust puff of dots at a point (viewport coords). */
export function puff(x, y) {
  if (reduced()) return;
  const dust = dustColor();
  for (let i = 0; i < 4; i++) {
    const ang = (Math.PI * (i + 0.5)) / 4 + Math.PI;
    const dx = Math.cos(ang) * rand(10, 18);
    const dy = -Math.abs(Math.sin(ang)) * rand(4, 9) + 4;
    add(110, 420, (c, e) => {
      c.globalAlpha = lerp(0.85, 0, e);
      c.fillStyle = dust;
      c.beginPath();
      c.arc(x + dx * e, y + dy * e, 2.5 * lerp(0.6, 1, e), 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    });
  }
}

/** One flying paw / heart / confetti piece: rises to its peak at 40% of the flight and falls back a little, fading out. */
function fly(kind, color, size, w, h, x, y, dx, up, fall, rot, delay, dur) {
  add(delay, dur, (c, e) => {
    const f = e < 0.4 ? e / 0.4 : (e - 0.4) / 0.6;
    const [px, py, s, r, a] = e < 0.4
      ? [dx * 0.6 * f, -up * f, lerp(0.3, 1, f), rot * 0.5 * f, f]
      : [lerp(dx * 0.6, dx, f), -lerp(up, up - fall, f), lerp(1, 0.9, f), lerp(rot * 0.5, rot, f), 1 - f];
    c.save();
    c.globalAlpha = a;
    c.translate(x + px, y + py);
    c.rotate((r * Math.PI) / 180);
    c.scale(s, s);
    if (kind === 'conf') {
      c.fillStyle = color;
      c.beginPath();
      if (c.roundRect) c.roundRect(-w / 2, -h / 2, w, h, 2); else c.rect(-w / 2, -h / 2, w, h);
      c.fill();
    } else glyph(c, kind, size, color);
    c.restore();
  });
}

/** Particle count multiplier: the flag, and half (eased tier) or `lowK` (the canvas had to drop to 1x) when the device struggles. */
function scaleCount(lowK) { return flags.particles * (eased() ? 0.5 : lowRes ? lowK : 1); }

/** Burst of paws, hearts and yarn-coloured confetti from a rect; the confetti is small fish for who found them (looks.js). */
export function burst(rect, count = 60) {
  if (reduced()) return;
  count = Math.round(count * scaleCount(0.65));
  const paper = looks().party === 'peces' ? 'fish' : 'conf';
  Object.assign(window.__michisFx, { lastBurst: count, paper });
  for (let i = 0; i < count; i++) {
    const kind = i % 5 === 0 ? 'paw' : i % 5 === 1 ? 'heart' : paper;
    fly(kind, COLORS[(Math.random() * COLORS.length) | 0], rand(18, 28), rand(7, 11), rand(11, 16),
      rect.left + rect.width * rand(0.15, 0.85), rect.top + rect.height * rand(0.45, 0.9),
      rand(-90, 90), rand(150, 340), rand(40, 140), rand(-260, 260), rand(0, 350), rand(1100, 1700));
  }
}

// ---- kill streak: every cat a little more epic, the last one (the ace) the most. Only transform and opacity move. ----

/** A soft ring of `color` growing out of a point (viewport coords); `size` is its starting diameter. */
export function ring(x, y, size, color, { grow = 2.4, dur = 560, delay = 0, width = 4 } = {}) {
  if (reduced()) return;
  const col = `color-mix(in srgb, ${color} 62%, ${document.documentElement.dataset.theme === 'dark' ? '#fff' : '#7a56b0'})`;
  add(delay, dur, (c, e) => {
    const s = lerp(0.55, grow, e);
    c.globalAlpha = lerp(0.85, 0, e);
    c.strokeStyle = col;
    c.beginPath();
    c.arc(x, y, (size / 2 - width / 2) * s, 0, Math.PI * 2);
    c.lineWidth = width * s;
    c.stroke();
    // a faint wider stroke stands in for the old blurred glow (blur on a moving thing is what costs)
    c.globalAlpha *= 0.22;
    c.lineWidth = width * s * 3;
    c.stroke();
    c.globalAlpha = 1;
  });
}

/** `count` paws and hearts floating out of a point, `reach` px at the most. */
export function sparkles(x, y, count, reach = 70, colors = COLORS) {
  if (reduced()) return;
  count = Math.round(count * scaleCount(0.7));
  for (let i = 0; i < count; i++) {
    const kind = i % 3 === 0 ? 'paw' : 'heart';
    const ang = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
    const d = rand(reach * 0.45, reach);
    const dx = Math.cos(ang) * d;
    const dy = Math.sin(ang) * d - rand(6, 16); // a little lift
    const rot = rand(-50, 50);
    const dur = rand(620, 900);
    const size = rand(14, 21);
    const color = colors[(Math.random() * colors.length) | 0];
    const delay = rand(0, 90);
    add(delay, dur, (c, e) => {
      const f = e < 0.45 ? e / 0.45 : (e - 0.45) / 0.55;
      const [px, py, s, r, a] = e < 0.45
        ? [dx * 0.7 * f, dy * 0.7 * f, lerp(0.3, 1, f), rot * 0.6 * f, f]
        : [lerp(dx * 0.7, dx, f), lerp(dy * 0.7, dy + 10, f), lerp(1, 0.8, f), lerp(rot * 0.6, rot, f), 1 - f];
      c.save();
      c.globalAlpha = a;
      c.translate(x + px, y + py);
      c.rotate((r * Math.PI) / 180);
      c.scale(s, s);
      glyph(c, kind, size, color);
      c.restore();
    });
  }
}

/**
 * A cat's punch, cheap: that ONE cell thumps (a short scale of a cell-sized element) under a bright film that fades out (opacity
 * only), both stronger with `p` (0..1, the kill streak). Nothing board-sized changes scale, so nothing big is rastered again.
 */
export function thump(cell, p) {
  if (reduced() || !cell.animate) return;
  const s = 1.07 + 0.11 * p;
  cell.animate([{ transform: 'scale(1)' }, { transform: `scale(${s.toFixed(3)})`, offset: 0.3 }, { transform: 'scale(1)' }], { duration: 230, easing: 'ease-out' });
  const f = document.createElement('i');
  f.className = 'sh';
  cell.appendChild(f);
  const a = f.animate([{ opacity: 0 }, { opacity: 0.32 + 0.38 * p, offset: 0.25 }, { opacity: 0 }], { duration: 340, easing: 'ease-out' });
  a.onfinish = () => f.remove();
}

/** The ace's flash: a bright film over the quilt, brightest around (x, y) (px inside the quilt), faded in and out by opacity alone. */
export function flash(wrap, x, y) {
  if (reduced() || !wrap.animate) return;
  const f = document.createElement('i');
  f.className = 'film';
  f.style.background = `radial-gradient(circle 240px at ${Math.round(x)}px ${Math.round(y)}px, rgba(255,255,255,.9), rgba(255,255,255,0))`;
  wrap.appendChild(f);
  const a = f.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.22 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
  a.onfinish = () => f.remove();
}

/** A brief soft glow over a rect (the board at the ace): one element, opacity only (a scale would raster it again). */
export function glow(rect, radius = 24) {
  if (reduced()) return;
  const el = document.createElement('span');
  el.className = 'streak-glow';
  el.style.cssText = `left:${rect.left - 6}px;top:${rect.top - 6}px;width:${rect.width + 12}px;height:${rect.height + 12}px;border-radius:${radius}px`;
  document.body.appendChild(el);
  const a = el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.7,.3,1)' });
  a.onfinish = () => el.remove();
}

/** Lights groups of cells (`rects`: viewport {x,y,w,h}) white-ish, after `delay` ms; they stay lit until fadeLights(). */
export function lightCells(rects, radius, delay = 0) {
  if (reduced()) return;
  const path = new Path2D(); // built once, filled every frame
  for (const r of rects) { if (path.roundRect) path.roundRect(r.x, r.y, r.w, r.h, radius); else path.rect(r.x, r.y, r.w, r.h); }
  lights.push({ path, t0: now() + delay, fadeAt: 0 });
  kick();
}

/** Fades the lit cells out (and drops them), in 300 ms. */
export function fadeLights() {
  const t = now();
  for (const l of lights) if (!l.fadeAt) l.fadeAt = t;
  if (lights.length) kick();
}
