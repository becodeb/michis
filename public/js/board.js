// The quilt board: rendering, pointer interaction, undo, hints, violations, win celebration.
import { parseLevel, violations, relatedCells, clashCells, isMistake } from './rules.js';
import { onlyCorners } from './puzzles.js';
import { catEl, setExpr, warmFaces, warmWinCat } from './art.js';
import { regionColours } from './palette.js';
import { dressBoard } from './quilt.js';
import { sfx, haptic, hapticPatterns } from './audio.js';
import { UI_HAPTICS } from './haptic-sets.js';
import { puff, burst, reduced, ring, sparkles, thump, flash, glow, lightCells, fadeLights } from './fx.js';
import { completedBy, allComplete, isComplete, lineCells, releaseAllowed, RELEASE_HAPTIC, CROSS_HAPTIC_GAP_MS } from './crosses.js';
import { progress, sparkleCount, hapticFor, ACE_SPARKLES, CLASH_HAPTIC } from './streak.js';
import { lite, watchFrames } from './perf.js';
import { mark } from './telemetry.js';
import { flags } from './flags.js';
import { pic, refresh, holdBakes } from './bitmaps.js';
import { freedBy, livesLeft, validMissed, withoutWrongCats } from './calm.js';

const NS = 'http://www.w3.org/2000/svg';
const EMPTY = 0;
const STITCH = 1;
const CAT = 2;
const AUTO = 3; // stitch placed by the "cruces automáticas" option

/** Win sequence: the lit regions fade at FADE_MS and the sheet comes at SHEET_MS after the winning tap (the burst keeps flying behind it). */
const FADE_MS = 1150;
const SHEET_MS = 1500;
const SHEET_SLACK_MS = 600; // after the sheet's moment: it slides in and its cat appears
/** Calm mode: a cat put off the solution stays this long on its cell, shaking its head, and leaves. */
const MISS_MS = 900;

const hash = (i, k) => { let x = (i + 1) * 374761393 + k * 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };

/** A cell squeezes in a little when something lands in it (Web Animations: no forced reflow to restart it). */
const SHAKE = [{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '8deg' }, { rotate: '-6deg' }, { rotate: '4deg' }, { rotate: '0deg' }];
const SHIVER = [{ translate: '0' }, { translate: '-2px 0' }, { translate: '2px 0' }, { translate: '-1.5px 0' }, { translate: '0' }];
const bump = (cell) => { if (!reduced()) cell.animate([{ transform: 'scale(0.93)' }, { transform: 'scale(1)' }], { duration: 140, easing: 'ease-out' }); };

/** One tapered brush stroke, drawn horizontally (length 46, thick in the middle, rounded ends). */
function strokePath(thick) {
  const L = 54;
  const top = [];
  const bot = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14;
    const w = 2.2 + thick * Math.pow(Math.sin(Math.PI * t), 0.45);
    top.push(`${(t * L).toFixed(1)} ${(-w).toFixed(2)}`);
    bot.unshift(`${(t * L).toFixed(1)} ${w.toFixed(2)}`);
  }
  return `M${top.join(' L')} L${bot.join(' L')} Z`;
}

// A cross is one of a few hand-made variants (two strokes with a little angle, offset and thickness of their own), picked by cell.
// Few variants = few pictures: every settled cross of a variant shares one image, so nothing is parsed or rasterised per cross.
const VARIANTS = Array.from({ length: 8 }, (_, v) => {
  const j = (k, m) => (hash(v, k) - 0.5) * 2 * m;
  const stroke = (a, k) => ({ angle: a + j(k, 6), dx: j(k + 1, 0.8), dy: j(k + 2, 0.8), thick: Math.round((4.4 + j(k + 3, 0.4)) * 4) / 4 });
  return [stroke(45, 1), stroke(-45, 5)];
});
const variantOf = (i) => Math.floor(hash(i, 9) * VARIANTS.length);
// where a stroke starts: 27 units left of its centre along its direction (viewBox: 40 units = the cross's box)
const origin = ({ angle, dx, dy }) => {
  const rad = (angle * Math.PI) / 180;
  return [20 + dx - 27 * Math.cos(rad), 20 + dy - 27 * Math.sin(rad)];
};

// Every picture below is an SVG that is drawn ONCE into a bitmap at its on-screen size (see bitmaps.js); until that bitmap is ready the
// SVG itself is the background. Each picture is a rule of one stylesheet (`url()` in a class), never an inline style or a `var()`
// holding the picture: a value resolved per element is parsed again and becomes a new image for each element, while a rule's
// picture is one shared image, decoded and rastered once.
const key = (thick) => Math.round(thick * 4);
const VIEW = '-12.258 -12.258 64.516 64.516'; // the cell is 64.516 units wide (the cross's 40-unit box is 62% of it, inset 19%)
// the blur's canvas and the stroke's picture box (54 x 16 units) cut what falls outside them, as the separate pictures did
const FILTER = '<defs><filter id="b" filterUnits="userSpaceOnUse" x="-8" y="-16" width="70" height="32"><feGaussianBlur stdDeviation="2.3"/></filter><clipPath id="k"><rect x="0" y="-8" width="54" height="16"/></clipPath></defs>';
function groups(v, white = '#fff') {
  const strokes = VARIANTS[v].map((s) => {
    const [sx, sy] = origin(s);
    return { d: strokePath(s.thick), t: `translate(${sx.toFixed(3)} ${sy.toFixed(3)}) rotate(${s.angle.toFixed(3)})` };
  });
  return {
    shadow: strokes.map(({ d, t }) => `<g transform="${t}"><path d="${d}" fill="#281e3c" stroke="#281e3c" stroke-width="1.2" stroke-linejoin="round" filter="url(#b)"/></g>`).join(''),
    white: strokes.map(({ d, t }) => `<g transform="${t}"><path d="${d}" fill="${white}" stroke="${white}" stroke-width=".8" stroke-linejoin="round" clip-path="url(#k)"/></g>`).join(''),
  };
}
/** The settled cross of a variant: the soft shadow (lifted 2.2 units, 24% opaque) and the two white strokes exactly where the animated boxes end up. Auto crosses are 60% opaque as a whole, baked in. */
const settledSvg = (v, auto) => {
  const g = groups(v);
  return `<svg xmlns="${NS}" viewBox="${VIEW}">${FILTER}<g${auto ? ' opacity=".6"' : ''}><g opacity=".24" transform="translate(0 2.2)">${g.shadow}</g>${g.white}</g></svg>`;
};
/** The settled cross of the quilt look: the same strokes and shadow, with the turns of the thread drawn on the white. */
const threadSvg = (v, auto) => {
  const g = groups(v);
  let turns = '';
  for (let x = 5; x < 50; x += 7) turns += `M${x - 2.5} 7.5L${x + 2.5} -7.5`;
  const thread = VARIANTS[v].map((s, k) => {
    const [sx, sy] = origin(s);
    return `<g transform="translate(${sx.toFixed(3)} ${sy.toFixed(3)}) rotate(${s.angle.toFixed(3)})"><clipPath id="t${k}"><path d="${strokePath(s.thick)}"/></clipPath><path d="${turns}" clip-path="url(#t${k})" stroke="#a98f62" stroke-opacity=".38" stroke-width="1.300"/></g>`;
  }).join('');
  return `<svg xmlns="${NS}" viewBox="${VIEW}">${FILTER}<g${auto ? ' opacity=".6"' : ''}><g opacity=".3" transform="translate(0 2.2)">${g.shadow}</g>${g.white}${thread}</g></svg>`;
};
/** The hint's ghost cross: dark strokes in a white glow (what a drop-shadow filter used to do on the live element, baked). */
const ghostSvg = (v, cell) => {
  const g = groups(v, '#3a2a50');
  const glow = groups(v, '#fff').white;
  const sd = (1.5 * 64.516 / cell).toFixed(3);
  return `<svg xmlns="${NS}" viewBox="${VIEW}">${FILTER}<defs><filter id="g" filterUnits="userSpaceOnUse" x="${-12.258}" y="${-12.258}" width="64.516" height="64.516"><feGaussianBlur stdDeviation="${sd}"/></filter></defs><g opacity=".85" filter="url(#g)">${glow}</g>${g.white}</svg>`;
};
/** One tapered stroke picture for the drawing-in animation (white; `soft` is its blurred shadow). */
const strokeSvg = (thick, soft) => {
  const d = strokePath(thick);
  return soft
    ? `<svg xmlns="${NS}" viewBox="-8 -16 70 32" preserveAspectRatio="none"><filter id="b" filterUnits="userSpaceOnUse" x="-8" y="-16" width="70" height="32"><feGaussianBlur stdDeviation="2.3"/></filter><path d="${d}" fill="#281e3c" stroke="#281e3c" stroke-width="1.2" stroke-linejoin="round" filter="url(#b)"/></svg>`
    : `<svg xmlns="${NS}" viewBox="0 -8 54 16" preserveAspectRatio="none"><path d="${d}" fill="#fff" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/></svg>`;
};

let cellPx = 0; // the cell's size on screen, CSS px: the bitmaps are made at this size
const CELL_KEY = 'michis.cell'; // the last board's cell size: the next launch gets those marks ready (they are stored), not some size nobody plays
const lastCell = () => { try { const v = +localStorage.getItem(CELL_KEY); return v >= 20 && v <= 200 ? v : 40; } catch { return 40; } };
function registerPics() {
  const c = cellPx || lastCell();
  for (let v = 0; v < VARIANTS.length; v++) {
    pic(`sx${v}`, `.sx.v${v}`, settledSvg(v, false), c, c);
    pic(`sa${v}`, `.sx.auto.v${v}`, settledSvg(v, true), c, c);
    pic(`gh${v}`, `.sx.gh.v${v}`, ghostSvg(v, c), c, c);
  }
  for (const k of new Set(VARIANTS.flat().map((s) => key(s.thick)))) {
    pic(`stk${k}`, `.stk.w${k}`, strokeSvg(k / 4, false), c * 0.62 * 1.35, c * 0.62 * 0.4);
    pic(`sk${k}`, `.sk.w${k}`, strokeSvg(k / 4, true), c * 0.62 * 1.75, c * 0.62 * 0.8);
  }
}
function installStyles() {
  if (!cellPx) registerPics();
}
/** The board was laid out with cells of `px` CSS px: make the marks' bitmaps for that size (while idle). */
function setCell(px) {
  if (Math.abs(px - cellPx) < 1) return;
  cellPx = px;
  try { localStorage.setItem(CELL_KEY, String(px)); } catch { /* the default size is warmed next time */ }
  registerPics();
}

function registerThread() {
  for (let v = 0; v < VARIANTS.length; v++) {
    pic(`tx${v}`, `.quilted .sx.v${v}:not(.gh)`, threadSvg(v, false), cellPx, cellPx);
    pic(`ta${v}`, `.quilted .sx.auto.v${v}`, threadSvg(v, true), cellPx, cellPx);
  }
}

/**
 * Makes the browser build the pictures now (while idle), not on the first cross of the first drag: the first time a picture is
 * used it is parsed and set up, which costs ~150 ms on a phone. Kept offscreen so they stay cached.
 */
export function warmCrosses() {
  installStyles();
  if (document.getElementById('x-warm')) return;
  const host = document.createElement('div');
  host.id = 'x-warm';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-99px;top:0;width:24px;height:24px;overflow:hidden;pointer-events:none';
  const add = (cls) => { const el = document.createElement('i'); el.className = cls; el.style.cssText = 'position:absolute;display:block;left:0;top:0;width:24px;height:24px;background:0 0/100% 100% no-repeat'; host.appendChild(el); };
  for (let v = 0; v < VARIANTS.length; v++) { add(`sx v${v}`); add(`sx auto v${v}`); add(`sx gh v${v}`); }
  for (const k of new Set(VARIANTS.flat().map((s) => key(s.thick)))) { add(`stk w${k}`); add(`sk w${k}`); }
  refresh();
  document.body.appendChild(host);
}

/** A settled cross: one element with a background picture, no children, no transform, no opacity, no filter (`pop`: it stamps once on arrival). */
export function settledX(i, auto, pop = false) {
  const el = document.createElement('i');
  el.className = `st sx v${variantOf(i)}${auto ? ' auto' : ''} still${pop ? ' pop' : ''}`;
  return el;
}

/** The hint's ghost cross: one element, dark strokes in a baked white glow (no filter). */
export function ghostX(i) {
  const el = document.createElement('i');
  el.className = `st sx gh v${variantOf(i)} still`;
  return el;
}

/**
 * Chunky white X while it is drawn in: two tapered strokes that draw in, lifted with a shadow, then settle. Plain boxes with a
 * picture each, no SVG tree: a stroke is a box placed at its left end, turned along its direction (the `rotate` property) and
 * scaled along its length to draw (`transform`); the shadow is the same two strokes, blurred, in one more box that is lifted and
 * faded; the whole X settles by scaling. Only transform and opacity animate, so the browser runs it without the main thread.
 * When the animation ends the Board swaps this for `settledX`, the same look as one element (see Board.settle).
 */
export function stitchSvg(i, auto, still, fast) {
  const box = document.createElement('div');
  box.className = `st${auto ? ' auto' : ''}${still ? ' still' : ''}${fast ? ' fast' : ''}`;
  const shd = document.createElement('div');
  shd.className = 'shd';
  box.appendChild(shd);
  VARIANTS[variantOf(i)].forEach((s, k) => {
    const w = key(s.thick);
    const [sx, sy] = origin(s);
    const place = (el, x0, y0) => {
      el.style.left = `${((sx + x0) / 40) * 100}%`;
      el.style.top = `${((sy + y0) / 40) * 100}%`;
      el.style.rotate = `${s.angle}deg`;
    };
    const soft = document.createElement('i');
    soft.className = `sk w${w}`;
    place(soft, -8, -16);
    shd.appendChild(soft);
    const stk = document.createElement('i');
    stk.className = `stk s${k + 1} w${w}`;
    place(stk, 0, -8);
    box.appendChild(stk);
  });
  return box;
}

export class Board {
  constructor(host, rawLevel, opts = {}) {
    this.level = parseLevel(rawLevel);
    this.opts = opts;
    this.skin = opts.skin || 'naranja';
    const { n, reg } = this.level;
    this.n = n;
    this.marks = new Uint8Array(n * n);
    this.hist = [];
    this.hints = 0;
    this.errors = 0; // cats the player put off the solution; undoing or clearing never takes one back
    this.missed = new Set(); // calm mode: the cells a wrong cat was put in; each is crossed for good and cost one life
    this.missCats = new Map(); // calm mode: the cat that is leaving each of them (temporary, never part of the state)
    this.locked = false;
    this.cells = [];
    this.els = []; // the mark element (cross or cat) of each cell, so nothing is looked up by selector
    this.catEls = new Map();
    this.prevBad = new Set();
    this.dirty = new Set(); // cells whose mark changed since the last refresh
    this.ver = 0; // bumps on every mark change; the violations are computed once per version
    this.vv = -1;
    this.vc = null;
    this.filled = 0; // marks on the board
    this.clashEls = new Set();
    this.rect = null; // the board's box on screen, read at pointerdown and fit (never in the middle of a tap)
    this.gap = 0;
    this.mover = -1;
    this.clashAnims = new Set();
    this.clashCats = new Set();
    this.released = new Set(); // lines that already played their release this level
    this.lastRelease = null;
    this.cellPx = 40;
    this.catPx = 32;
    this.build(host, rawLevel);
    this.refresh(false);
  }

  build(host, raw) {
    const { n, reg } = this.level;
    const wrap = document.createElement('div');
    wrap.className = 'quilt';
    const board = document.createElement('div');
    board.className = 'board';
    board.style.setProperty('--n', n);
    board.setAttribute('role', 'grid');
    installStyles();
    const colours = regionColours(raw.id, reg, n);
    colours.forEach((c, k) => board.style.setProperty(`--c${k}`, c)); // one per region, the same on every visit
    for (let i = 0; i < n * n; i++) {
      const k = reg[i];
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.setProperty('--c', `var(--c${k})`);
      cell.dataset.i = i;
      board.appendChild(cell);
      this.cells.push(cell);
    }
    wrap.appendChild(board);
    host.appendChild(wrap);
    this.wrap = wrap;
    this.board = board;
    this.fabric = this.opts.quilt ? dressBoard(board, n, reg, colours) : null;
    this.bindPointer();
  }

  fit(w, h) {
    const pad = 16; // card padding
    const size = Math.min(w, h, 540) - pad;
    this.cellPx = Math.max(24, Math.floor(size / (this.n + (this.n - 1) * 0.06)));
    const inset = this.cellPx < 50 ? 0.075 : 0.09; // small tiles give more of themselves to the cat, and the tile colour still shows around it
    this.catPx = Math.round(this.cellPx * (1 - 2 * inset));
    this.board.style.setProperty('--cat-inset', `${inset * 100}%`);
    setCell(this.cellPx);
    warmFaces(this.skin, this.catPx);
    warmWinCat(this.skin);
    this.board.style.setProperty('--cell', `${this.cellPx}px`);
    this.gap = Math.max(2, Math.round(this.cellPx * 0.06));
    this.board.style.setProperty('--gap', `${this.gap}px`);
    if (this.fabric) { this.fabric(this.cellPx, this.gap); registerThread(); }
    this.rect = null; // read again at the next pointerdown, once the new size is laid out
  }

  /** The board's box, measured once and kept: a tap must not force a layout to find where its cell is. */
  boardRect() {
    if (!this.rect) this.rect = this.board.getBoundingClientRect();
    return this.rect;
  }

  /** A cell's box on screen from the board's box (same numbers as its own getBoundingClientRect). */
  cellRect(i) {
    const r = this.boardRect();
    const size = (r.width - (this.n - 1) * this.gap) / this.n;
    const left = r.left + (i % this.n) * (size + this.gap);
    const top = r.top + ((i / this.n) | 0) * (size + this.gap);
    return { left, top, width: size, height: size };
  }

  // ---- state ----
  serialize() { return Array.from(this.marks).join(''); }

  load(str, hints = 0, errors = 0, missed = []) {
    this.hints = hints;
    this.errors = errors;
    this.dropMissCats();
    let marks = Uint8Array.from({ length: this.marks.length }, (_, i) => +(str[i] || 0));
    this.missed = new Set();
    if (this.opts.calm) {
      // an old save may hold wrong cats: they leave quietly, with their crosses, and cost nothing
      marks = withoutWrongCats(this.n, this.level.reg, this.level.solution, marks);
      this.missed = new Set(validMissed(this.n, this.level.solution, missed));
      for (const i of this.missed) marks[i] = STITCH;
    }
    for (let i = 0; i < marks.length; i++) this.setRaw(i, marks[i], { animate: false });
    this.hist = [];
    this.refresh(false);
    this.released = new Set(allComplete(this.n, this.level.reg, this.marks)); // a saved board does not release again
  }

  /** The colours that have their cat: cats that break no rule with another one (never compared with the solution). */
  get goodRegions() { const v = this.viol(); return new Set(v.cats.filter((c) => !v.bad.has(c)).map((c) => this.level.reg[c])); }
  /** Tells the screen what the player just did, for plays.js: { what, cell, count, amend, codes } (`codes`: cell * 4 + the mark the cell got, 0 empty, 1 cross, 2 cat, 3 automatic cross, for every cell the player's action changed when `what` and `count` do not say it: a drag, an undo, a hint; the crosses the game draws around a cat are left out) (x cross, c cat, r took away, m miss, a hint applied, u undo, z cleared). Nothing happens when nobody listens. */
  said(what, cell = -1, count = 1, amend = false, codes = null) { if (this.opts.onStep) this.opts.onStep({ what, cell, count, amend, codes }); }
  catCount() { let k = 0; for (let i = 0; i < this.marks.length; i++) if (this.marks[i] === CAT) k++; return k; }
  get canUndo() { return this.hist.length > 0; }
  get isEmpty() { return this.filled === 0; }
  /** Calm mode: the lives left. */
  get lives() { return livesLeft(this.missed); }
  /** Rule violations of the current marks, computed once per change however many callers ask. */
  viol() {
    if (this.vv !== this.ver) { this.vv = this.ver; this.vc = violations(this.n, this.level.reg, this.marks); }
    return this.vc;
  }
  solved() { const v = this.viol(); return v.cats.length === this.n && v.bad.size === 0; }

  setRaw(i, v, { animate = true } = {}) {
    const prev = this.marks[i];
    if (prev === v) return;
    this.marks[i] = v;
    this.ver++;
    this.filled += (v !== EMPTY ? 1 : 0) - (prev !== EMPTY ? 1 : 0);
    this.dirty.add(i);
    this.paint(i, prev, v, animate);
  }

  paint(i, prev, now, animate) {
    const cell = this.cells[i];
    const old = this.els[i];
    if (old && !old.classList.contains('leaving')) this.retire(old, animate);
    this.els[i] = null;
    this.catEls.delete(i);
    const crossed = now === STITCH || now === AUTO;
    if (crossed) {
      const auto = now === AUTO;
      if (!animate || reduced() || this.fast) {
        // a drag only stamps (the strokes and the shadow are already there): the settled cross itself does the stamp, one node
        const x = settledX(i, auto, animate && !reduced());
        if (x.classList.contains('pop')) x.addEventListener('animationend', () => x.classList.remove('pop'), { once: true });
        cell.appendChild(x);
        this.els[i] = x;
      } else {
        const box = stitchSvg(i, auto, false, this.fast);
        cell.appendChild(box);
        this.els[i] = box;
        this.settle(i, box, auto);
        if (!this.fast) bump(cell); // a drag paints many cells in a row: each stamps itself, the tiles stay put
      }
    } else if (now === CAT) {
      const cat = catEl(this.skin, 'normal', `live${animate && !reduced() ? ' drop' : ''}`, { px: this.catPx });
      if (cat.classList.contains('drop')) cat.addEventListener('animationend', () => cat.classList.remove('drop'), { once: true });
      cell.appendChild(cat);
      this.catEls.set(i, cat);
      this.els[i] = cat;
      if (animate) {
        bump(cell);
        const r = this.cellRect(i);
        puff(r.left + r.width / 2, r.top + r.height * 0.86);
      }
    }
  }

  /** When the drawing-in animation of a cross ends, the animated boxes give way to the settled cross: one element, nothing animating. */
  settle(i, box, auto) {
    let t = 0;
    const done = () => {
      clearTimeout(t);
      box.removeEventListener('animationend', onEnd);
      if (!box.isConnected || box.classList.contains('leaving')) return;
      const x = settledX(i, auto);
      box.replaceWith(x);
      if (this.els[i] === box) this.els[i] = x;
    };
    const onEnd = (e) => { if (e.target === box) done(); };
    box.addEventListener('animationend', onEnd);
    t = setTimeout(done, 600); // in case the event never comes (a hidden tab)
  }

  retire(el, animate) {
    if (!animate || reduced()) { el.remove(); return; }
    el.classList.add('leaving');
    const a = el.animate(
      [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.55)', opacity: 0 }],
      { duration: 130, easing: 'ease-in', fill: 'forwards' },
    );
    a.onfinish = () => el.remove();
  }

  // ---- steps and history ----
  begin() { this.step = []; }

  put(i, v, { quiet = false } = {}) {
    const prev = this.marks[i];
    if (prev === v) return false;
    this.step.push([i, prev, v]);
    this.setRaw(i, v);
    return true;
  }

  commit() {
    if (this.step && this.step.length) this.hist.push(this.step);
    watchFrames();
    const changed = this.step && this.step.length;
    this.step = null;
    if (changed) {
      this.refresh(true);
      this.opts.onChange && this.opts.onChange();
    }
  }

  undo() {
    if (this.locked) return false;
    const step = this.hist.pop();
    if (!step) return false;
    // calm mode: a cell a wrong cat was put in stays crossed, whatever the step did there
    for (let k = step.length - 1; k >= 0; k--) if (!this.missed.has(step[k][0])) this.setRaw(step[k][0], step[k][1]);
    sfx.remove();
    this.pruneReleased();
    this.refresh(false);
    if (this.opts.onStep) { // what the cells became, the game's own crosses around a cat left out
      const back = new Map();
      for (let k = step.length - 1; k >= 0; k--) if (!this.missed.has(step[k][0]) && step[k][2] !== AUTO) back.set(step[k][0], step[k][1]);
      this.said('u', step[0][0], step.length, false, [...back].map(([i, v]) => i * 4 + v));
    } else this.said('u', step[0][0], step.length);
    this.opts.onChange && this.opts.onChange();
    return true;
  }

  clear() {
    if (this.locked || this.isEmpty) return;
    this.begin();
    for (let i = 0; i < this.marks.length; i++) this.put(i, EMPTY);
    this.said('z', -1, this.step.length);
    sfx.remove();
    this.pruneReleased();
    this.commit();
  }

  /** Calm mode, Borrar and "Probar de nuevo": the same level over, empty, with no history, no missed cell and three lives, and unlocked. */
  restart() {
    this.said('z', -1, this.filled);
    this.dropMissCats();
    this.step = null;
    for (let i = 0; i < this.marks.length; i++) this.setRaw(i, EMPTY, { animate: false });
    this.missed = new Set();
    this.hist = [];
    this.lastTap = null;
    this.calmLast = null;
    this.locked = false;
    this.pruneReleased();
    this.refresh(false);
  }

  // ---- hint ----
  /** Applies hint targets ({i, mark: 'x'|'cat'|'remove'}) as ONE undo step, with the usual sounds. */
  applyMoves(targets) {
    if (this.locked) return false;
    this.begin();
    this.step.aided = true;
    const calm = !!this.opts.calm;
    const autoX = calm || (this.opts.settings && this.opts.settings().autoX); // calm mode always draws the crosses itself
    this.fast = targets.length > 3;
    let cat = -1;
    for (const { i, mark } of targets) {
      if (mark === 'cat') {
        this.put(i, CAT);
        cat = i;
        if (autoX) for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
      } else if (mark === 'x') {
        if (this.marks[i] === EMPTY) this.put(i, STITCH);
      } else if (calm && this.marks[i] === CAT) this.takeCat(i);
      else this.put(i, EMPTY);
    }
    this.fast = false;
    if (this.opts.onStep) this.said('a', targets.length ? targets[0].i : -1, targets.length, false, this.step.filter(([, , v]) => v !== AUTO && v !== CAT).map(([i, , v]) => i * 4 + v)); // the cat comes as its own `c`
    if (cat >= 0) this.said('c', cat, this.catCount()); // a cat the hint put there: right after the a, so its wait counts as one with help
    if (cat >= 0) this.meow(cat); else if (targets.some((t) => t.mark === 'x')) { sfx.stitch(); this.tick(); } else { sfx.remove(); haptic(UI_HAPTICS.remove); }
    this.commit();
    return true;
  }

  // ---- violations ----
  refresh(sound) {
    const v = this.viol();
    const wasBad = this.prevBad;
    // only the cells that were or are in conflict, or changed, can look different: never a pass over the whole board
    const touch = (i) => {
      const isBad = v.bad.has(i);
      this.cells[i].classList.toggle('hx', isBad);
      const cat = this.catEls.get(i);
      if (cat) {
        cat.classList.toggle('bad', isBad);
        if (cat.dataset.expr !== 'happy') setExpr(cat, isBad ? 'worried' : 'normal');
      }
    };
    wasBad.forEach(touch);
    v.bad.forEach(touch);
    this.dirty.forEach(touch);
    this.dirty.clear();
    const mover = this.mover;
    this.mover = -1;
    this.prevBad = v.bad;
    this.clearClash(v.bad);
    if (!sound) return;
    const news = [...v.bad].filter((i) => !wasBad.has(i));
    if (!news.length) return;
    setTimeout(() => sfx.oops(), 90);
    haptic(CLASH_HAPTIC);
    this.clash(mover >= 0 && v.bad.has(mover) ? [mover] : news);
  }

  /** The cat(s) just misplaced shake "no", their partners shiver, and the cells that explain the clash flash red (opacity only). */
  clash(movers) {
    const { n, reg } = this.level;
    this.clashCats = new Set();
    const cells = new Set();
    const partners = new Set();
    for (const m of movers) {
      const c = clashCells(n, reg, this.marks, m);
      c.cells.forEach((k) => cells.add(k));
      c.partners.forEach((k) => partners.add(k));
      this.clashCats.add(m);
      c.partners.forEach((k) => this.clashCats.add(k));
    }
    for (const m of movers) this.wiggle(m, SHAKE, 450);
    for (const p of partners) if (!movers.includes(p)) this.wiggle(p, SHIVER, 320);
    this.flashCells(cells);
  }

  /** Calm mode, a tap on an automatic cross: the cats that cross it out shiver and the cells that explain it flash. Nothing changes, nothing sounds. */
  why(i) {
    const { n, reg } = this.level;
    const c = clashCells(n, reg, this.marks, i);
    if (!c.partners.length) return;
    this.clearClash(new Set());
    this.clashCats = new Set(c.partners);
    for (const p of c.partners) this.wiggle(p, SHIVER, 320);
    this.flashCells(c.cells);
    haptic(UI_HAPTICS.remove);
  }

  /** A cat shakes or shivers (nothing under reduced motion). */
  wiggle(i, frames, dur) {
    const el = this.catEls.get(i);
    if (!el || reduced()) return;
    this.clashAnims.add(el.animate(frames, { duration: dur, easing: 'ease-in-out' }));
  }

  /** A red film flashes over each cell and goes away (opacity only, so it stays on under reduced motion too). */
  flashCells(cells) {
    for (const k of cells) {
      const f = document.createElement('i');
      f.className = 'clash';
      this.cells[k].prepend(f);
      this.clashEls.add(f);
      const a = f.animate([{ opacity: 0 }, { opacity: 0.6, offset: 0.25 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' });
      this.clashAnims.add(a);
      a.onfinish = () => { f.remove(); this.clashEls.delete(f); this.clashAnims.delete(a); };
    }
  }

  /** Fixing or removing a conflicting cat clears everything at once: when a cat that was part of it is no longer in conflict, stop the animations and the flashes. */
  clearClash(bad) {
    if (bad.size && [...this.clashCats].every((i) => bad.has(i))) return;
    this.clashCats.clear();
    for (const a of this.clashAnims) a.cancel();
    this.clashAnims.clear();
    this.clashEls.forEach((f) => f.remove());
    this.clashEls.clear();
  }

  // ---- pointer ----
  bindPointer() {
    const board = this.board;
    board.addEventListener('contextmenu', (e) => e.preventDefault());
    board.addEventListener('dblclick', (e) => e.preventDefault());
    let drag = null;
    const geometry = () => {
      const r = (this.rect = board.getBoundingClientRect());
      const gap = parseFloat(board.style.getPropertyValue('--gap')) || 0;
      return { r, pitch: (r.width + gap) / this.n };
    };
    const colAt = (e) => Math.max(0, Math.min(this.n - 1, Math.floor((e.clientX - drag.r.left) / drag.pitch)));
    const rowAt = (e) => Math.max(0, Math.min(this.n - 1, Math.floor((e.clientY - drag.r.top) / drag.pitch)));
    const cellAt = (e) => {
      const c = Math.floor((e.clientX - drag.r.left) / drag.pitch);
      const r = Math.floor((e.clientY - drag.r.top) / drag.pitch);
      return c < 0 || r < 0 || c >= this.n || r >= this.n ? -1 : r * this.n + c;
    };
    const paintCell = (i) => {
      const cur = this.marks[i];
      if (drag.mode === 'paint' && cur === EMPTY) {
        this.fast = true;
        this.put(i, STITCH);
        this.fast = false;
        drag.changed++;
        drag.codes.push(i * 4 + STITCH);
        if (!drag.marked) { drag.marked = true; mark('xd', drag.evT); }
        sfx.tick();
        this.crossed(i, 0);
      } else if (drag.mode === 'erase' && (cur === STITCH || (cur === AUTO && !this.opts.calm)) && !this.missed.has(i)) {
        this.put(i, EMPTY);
        drag.changed++;
        drag.codes.push(i * 4 + EMPTY);
        sfx.untick(drag.count++);
        this.tick(UI_HAPTICS.remove); // an erasing drag is a row of taps too
      }
    };
    board.addEventListener('pointerdown', (e) => {
      if (this.locked || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      const g = geometry();
      drag = { id: e.pointerId, r: g.r, pitch: g.pitch, x0: e.clientX, y0: e.clientY, count: 0, changed: 0, codes: [], mode: null, moved: false, axis: null };
      drag.start = cellAt(e);
      if (drag.start < 0) { drag = null; return; }
      drag.startVal = this.marks[drag.start];
      this.begin();
    });
    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.evT = e.timeStamp;
      if (!drag.moved) {
        // calm mode asks for a full cell of travel, so a finger that slips over the edge of its cell is still a tap
        if (this.opts.calm ? Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < drag.pitch : cellAt(e) === drag.start) return;
        // the first move that leaves the start cell decides the axis
        drag.moved = true;
        drag.axis = Math.abs(e.clientX - drag.x0) > Math.abs(e.clientY - drag.y0) ? 'row' : 'col';
        const calm = this.opts.calm; // a drag never touches an automatic cross or a cat
        drag.mode = drag.startVal === EMPTY ? 'paint' : drag.startVal === STITCH || (!calm && drag.startVal === AUTO) ? 'erase' : null;
        if (drag.mode) paintCell(drag.start);
      }
      if (!drag.mode) return;
      const sr = (drag.start / this.n) | 0;
      const sc = drag.start % this.n;
      // project the finger onto the locked line and fill everything between start and there
      if (drag.axis === 'row') {
        const to = colAt(e);
        const step = to >= sc ? 1 : -1;
        for (let c = sc; c !== to + step; c += step) paintCell(sr * this.n + c);
      } else {
        const to = rowAt(e);
        const step = to >= sr ? 1 : -1;
        for (let r = sr; r !== to + step; r += step) paintCell(r * this.n + sc);
      }
    });
    const end = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      this.tapT = e.timeStamp;
      if (!d.moved && !cancelled) this.tap(d.start);
      else this.lastTap = null;
      if (d.changed) this.said(d.mode === 'paint' ? 'x' : 'r', d.start, d.changed, false, d.codes);
      this.commit();
      if (this.filled === 4) this.fourth();
    };
    board.addEventListener('pointerup', (e) => end(e, false));
    board.addEventListener('pointercancel', (e) => end(e, true));
  }

  /** Four marks: is that the four corners, crossed by hand and still there once a second tap can no longer make a cat of the last one? */
  fourth() {
    const step = this.hist[this.hist.length - 1];
    if (!this.opts.onCorners || !step || step.some(([, , v]) => v !== STITCH) || this.hist.slice(-4).some((s) => s.aided) || !onlyCorners(this.n, this.marks)) return;
    setTimeout(() => { if (onlyCorners(this.n, this.marks)) this.opts.onCorners(); }, 320);
  }

  /**
   * Single tap: empty -> X, X -> empty, cat -> empty. A second tap on the same cell within 300 ms
   * turns the result into a cat and merges both taps into one undo step; on a cat it just leaves
   * the cell empty, so a double tap removes a cat too.
   */
  tap(i) {
    if (this.opts.calm) { this.calmTap(i); return; }
    const now = performance.now();
    const lt = this.lastTap;
    if (lt && lt.i === i && now - lt.t < 300 && this.hist[this.hist.length - 1] === lt.step) {
      this.lastTap = null;
      // the first tap already removed the cat: swallow the second one instead of drawing an X
      if (lt.orig === CAT) return;
      this.hist.pop();
      // drop whatever the first tap left in the cell (cut its animation short) and restore the original state
      const cell = this.cells[i];
      cell.querySelectorAll('.st, .cat').forEach((el) => el.remove());
      this.catEls.delete(i);
      this.els[i] = null;
      this.filled += (lt.orig !== EMPTY ? 1 : 0) - (this.marks[i] !== EMPTY ? 1 : 0);
      this.marks[i] = lt.orig;
      this.ver++;
      this.put(i, CAT);
      this.said('c', i, this.catCount(), true); // the first tap said x or r: a double tap is one cat
      if (isMistake(this.n, this.level.solution, i)) this.errors++;
      mark('cat', this.tapT);
      this.meow(i);
      if (this.opts.settings && this.opts.settings().autoX) {
        for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
      }
      return;
    }
    const orig = this.marks[i];
    if (orig === EMPTY) {
      this.put(i, STITCH);
      this.said('x', i);
      mark('x', this.tapT);
      sfx.stitch();
      this.crossed(i, 320); // a second tap may still turn it into a cat
    } else {
      this.put(i, EMPTY);
      this.said('r', i);
      sfx.remove();
      haptic(UI_HAPTICS.remove);
    }
    this.lastTap = { i, t: now, orig, step: this.step };
  }

  /**
   * Calm mode: one tap puts a cat, another takes it away (and the crosses only it explained). A second touch on a cell within half a
   * second is a shaky hand, not a decision: it is ignored and makes no undo step. A tap on an automatic cross explains it. A cat that
   * is not in the solution is a miss (see `miss`).
   */
  calmTap(i) {
    const now = performance.now();
    const lt = this.calmLast;
    if (lt && lt.i === i && now - lt.t < 500) return;
    const v = this.marks[i];
    if (v === AUTO) { this.why(i); return; }
    if (this.missed.has(i)) { this.flashCells([i]); return; } // a cell a wrong cat was put in is final: nothing changes, nothing costs
    this.calmLast = { i, t: now };
    if (v === CAT) {
      this.takeCat(i);
      this.said('r', i);
      sfx.remove();
      haptic(UI_HAPTICS.remove);
      return;
    }
    if (isMistake(this.n, this.level.solution, i)) { this.miss(i); return; }
    this.put(i, CAT);
    this.said('c', i, this.catCount());
    mark('cat', this.tapT);
    this.meow(i);
    for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
  }

  /**
   * Calm mode, a cat tapped into a cell it does not belong in: it shows up worried, shakes its head with the gentle clash feedback and
   * leaves after MISS_MS; the cell keeps a cross and one life is gone. The cross goes into the state at once (so a save or a reload in
   * the middle is consistent) and makes no undo step; the cat is only a temporary element on top of it.
   */
  miss(i) {
    this.errors++;
    this.said('m', i);
    this.missed.add(i);
    this.setRaw(i, STITCH, { animate: false });
    const cross = this.els[i];
    if (cross) cross.style.visibility = 'hidden'; // until the cat has left
    const anim = !reduced();
    const cat = catEl(this.skin, 'worried', `miss${anim ? ' drop' : ''}`, { px: this.catPx });
    if (anim) {
      cat.addEventListener('animationend', () => cat.classList.remove('drop'), { once: true });
      cat.animate(SHAKE, { duration: 450, delay: 250, easing: 'ease-in-out' });
    }
    this.cells[i].appendChild(cat);
    const t = setTimeout(() => this.missLeave(i), MISS_MS);
    this.missCats.set(i, { cat, t });
    sfx.cat(1, this.n, true);
    setTimeout(() => sfx.oops(), 90);
    haptic(CLASH_HAPTIC);
    this.flashCells([i]);
    this.opts.onMiss && this.opts.onMiss(i);
  }

  /** The cat of a miss leaves (it fades and shrinks away; under reduced motion it just goes) and the cross shows again. */
  missLeave(i) {
    const m = this.missCats.get(i);
    if (!m) return;
    this.missCats.delete(i);
    clearTimeout(m.t);
    const x = this.els[i];
    if (x) x.style.visibility = '';
    this.retire(m.cat, true);
  }

  /** Takes every cat that is leaving off at once, and shows the crosses under them. */
  dropMissCats() {
    for (const [i, { cat, t }] of this.missCats) {
      clearTimeout(t);
      cat.remove();
      const x = this.els[i];
      if (x) x.style.visibility = '';
    }
    this.missCats.clear();
  }

  /** Calm mode: the cat in `i` leaves, and with it the automatic crosses no other cat explains (all one undo step). */
  takeCat(i) {
    const freed = freedBy(this.n, this.level.reg, this.marks, i);
    this.put(i, EMPTY);
    for (const k of freed) this.put(k, EMPTY);
  }

  /**
   * The kill-streak for the cat just placed in cell `i`: the meow, its layers, a ring and sparkles, a punch of the board and the
   * vibration all grow with the cats on the board (the ones in conflict not counted). A cat in conflict gets none of it.
   */
  meow(i) {
    const { n } = this.level;
    const v = this.viol();
    this.mover = i;
    if (v.bad.has(i)) { sfx.cat(1, n, true); return; }
    const k = v.cats.filter((c) => !v.bad.has(c)).length;
    const p = progress(k, n);
    this.aceCell = i;
    sfx.cat(k, n);
    haptic(hapticFor(p, hapticPatterns().cat));
    if (reduced() || lite()) return;
    const r = this.cellRect(i);
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    ring(x, y, r.width, this.regionColor(i), { grow: 2.2 + p * 0.8, dur: 500 + p * 120 });
    sparkles(x, y, sparkleCount(p), 40 + p * 50);
    if (flags.punch) thump(this.cells[i], p);
  }

  // ---- release: a cross that leaves a line with one open cell ----
  /** A cross was placed by hand at `i`: vibrate, and play the release if it completed a line (after `wait` ms, if it is still a cross). */
  crossed(i, wait) {
    if (wait) { this.tick(); setTimeout(() => this.release(i), wait); return; }
    if (!this.release(i)) this.tick();
  }

  /** The tick of a cross, at most one per CROSS_HAPTIC_GAP_MS (a drag over many cells is a row of taps, not a buzz). */
  tick(pattern = hapticPatterns().cross) {
    const now = performance.now();
    if (this.lastTick != null && now - this.lastTick < CROSS_HAPTIC_GAP_MS) return;
    this.lastTick = now;
    haptic(pattern);
  }

  release(i) {
    if (this.marks[i] !== STITCH) return false;
    const keys = completedBy(this.n, this.level.reg, this.marks, i).filter((k) => !this.released.has(k));
    if (!keys.length) return false;
    keys.forEach((k) => this.released.add(k)); // once per level, even if the sound is held back
    const now = performance.now();
    if (!releaseAllowed(this.lastRelease, now)) return false;
    this.lastRelease = now;
    sfx.release(keys[0]);
    haptic(RELEASE_HAPTIC);
    for (const k of keys) this.sheen(k);
    return true;
  }

  /** Forget the lines that are no longer complete (after Undo or Borrar), so doing them again releases again. */
  pruneReleased() {
    for (const k of [...this.released]) if (!isComplete(this.n, this.level.reg, this.marks, k)) this.released.delete(k);
  }

  /** A very light sheen sweeping once along a line: a white film per cell that fades in and out (opacity only), gone when done. */
  sheen(key) {
    if (lite()) return;
    const calm = reduced();
    lineCells(this.n, this.level.reg, key).forEach((c, j) => {
      const f = document.createElement('i');
      f.className = 'sh';
      this.cells[c].appendChild(f);
      const a = f.animate([{ opacity: 0 }, { opacity: 0.38, offset: 0.4 }, { opacity: 0 }], { duration: 350, delay: calm ? 0 : j * 30, easing: 'ease-out' });
      a.onfinish = () => f.remove();
    });
  }

  regionColor(i) { return this.board.style.getPropertyValue(`--c${this.level.reg[i]}`) || '#ffc94a'; }

  /** The ace: the cat that solves the board gets a bigger ring, a crowd of sparkles and a soft glow over the board. */
  aceFx() {
    if (reduced()) return;
    const i = this.aceCell;
    if (i == null) return;
    const r = this.cells[i].getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const color = this.regionColor(i);
    glow(this.wrap.getBoundingClientRect());
    if (lite()) return;
    ring(x, y, r.width, color, { grow: 4.2, dur: 760, width: 5 });
    ring(x, y, r.width, '#ffc94a', { grow: 5.6, dur: 900, delay: 110, width: 3 });
    sparkles(x, y, ACE_SPARKLES, 130);
    if (flags.punch) flash(this.wrap, x - this.wrap.getBoundingClientRect().left, y - this.wrap.getBoundingClientRect().top);
  }

  // ---- win ----
  celebrate() {
    this.locked = true;
    const { n, reg } = this.level;
    const cats = [...this.catEls.entries()].sort((a, b) => a[0] - b[0]);
    const anim = !reduced();
    holdBakes((anim ? SHEET_MS : 700) + SHEET_SLACK_MS); // no picture is drawn until the sheet is in
    sfx.win();
    this.aceFx();
    haptic(hapticPatterns().win);
    cats.forEach(([i, el], k) => {
      setTimeout(() => {
        setExpr(el, 'happy');
        el.classList.remove('bad', 'drop');
        if (anim) {
          if (el.classList.contains('hop')) { el.classList.remove('hop'); void el.offsetWidth; }
          el.classList.add('hop');
          el.addEventListener('animationend', () => el.classList.remove('hop'), { once: true });
        }
      }, k * 70);
    });
    // the regions light up one after the other: one canvas group per region, read from the cells in a single pass
    const order = [...new Set(cats.map(([i]) => reg[i]))];
    if (anim) {
      const rects = order.map(() => []);
      const slot = new Map(order.map((k, j) => [k, j]));
      const radius = this.cellPx * 0.14;
      for (let i = 0; i < n * n; i++) {
        const r = this.cells[i].getBoundingClientRect();
        rects[slot.get(reg[i])].push({ x: r.left, y: r.top, w: r.width, h: r.height });
      }
      order.forEach((k, j) => lightCells(rects[j], radius, 120 + j * 90));
    }
    setTimeout(() => burst(this.board.getBoundingClientRect()), 150 + n * 70);
    if (anim) setTimeout(fadeLights, FADE_MS); // gone before the win sheet slides in
    // the sheet's moment is a plain timer: nothing the effects do (or fail to do on time) holds it back
    return new Promise((res) => setTimeout(res, anim ? SHEET_MS : 700));
  }

  destroy() {
    this.locked = true;
    this.dropMissCats();
    fadeLights();
    this.wrap.remove();
  }
}

/**
 * Idle life: random blinks every 3-7 s and an occasional ear twitch on every `.cat.live`. One timer that sleeps while the page is
 * hidden or no cat is on a board, and wakes at the next moment a cat is due (not a poll every 400 ms).
 */
export function startIdleLife() {
  let timer = 0;
  const tick = () => {
    timer = 0;
    if (document.hidden) return; // visibilitychange wakes it again
    const now = performance.now();
    let next = Infinity;
    document.querySelectorAll('.cat.live').forEach((el) => {
      if (!el._at) el._at = now + 1000 + Math.random() * 5000;
      if (now >= el._at) {
        el._at = now + 3000 + Math.random() * 4000;
        if (el.dataset.expr === 'normal') {
          setExpr(el, 'blink');
          setTimeout(() => { if (el.dataset.expr === 'blink') setExpr(el, 'normal'); }, 140);
        }
        if (!reduced() && !lite() && Math.random() < 0.4) {
          el.classList.add(Math.random() < 0.5 ? 'twitch-l' : 'twitch-r');
          setTimeout(() => el.classList.remove('twitch-l', 'twitch-r'), 600);
        }
      }
      next = Math.min(next, el._at);
    });
    // no cat on a board: look again in a few seconds (a cat placed meanwhile blinks at its first due time anyway)
    timer = setTimeout(tick, Number.isFinite(next) ? Math.max(250, next - performance.now()) : 3000);
  };
  const wake = () => { if (!timer && !document.hidden) timer = setTimeout(tick, 500); };
  document.addEventListener('visibilitychange', wake);
  timer = setTimeout(tick, 500);
  return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
}
