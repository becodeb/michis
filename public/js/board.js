// The quilt board: rendering, pointer interaction, undo, hints, violations, win celebration.
import { parseLevel, violations, isSolved, relatedCells } from './rules.js';
import { catEl, setExpr, FABRICS } from './art.js';
import { sfx, haptic } from './audio.js';
import { puff, burst, reduced, ring, sparkles, punch, glow } from './fx.js';
import { completedBy, allComplete, isComplete, lineCells, releaseAllowed, RELEASE_HAPTIC } from './crosses.js';
import { progress, sparkleCount, punchScale, hapticFor, ACE_SPARKLES } from './streak.js';

const NS = 'http://www.w3.org/2000/svg';
const EMPTY = 0;
const STITCH = 1;
const CAT = 2;
const AUTO = 3; // stitch placed by the "cruces automáticas" option

const hash = (i, k) => { let x = (i + 1) * 374761393 + k * 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };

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

/** Chunky white X: two tapered strokes that draw in, lifted with a shadow, then settle. */
export function stitchSvg(i, auto, still, fast) {
  const j = (k, m) => (hash(i, k) - 0.5) * 2 * m;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  svg.setAttribute('class', `st${auto ? ' auto' : ''}${still ? ' still' : ''}${fast ? ' fast' : ''}`);
  const mk = (cls, angle, dx, dy, thick) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${20 + dx} ${20 + dy}) rotate(${angle}) translate(-27 0)`);
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('d', strokePath(thick));
    g.appendChild(p);
    svg.appendChild(g);
  };
  mk('s1', 45 + j(1, 6), j(2, 0.8), j(3, 0.8), 4.4 + j(4, 0.4));
  mk('s2', -45 + j(5, 6), j(6, 0.8), j(7, 0.8), 4.4 + j(8, 0.4));
  return svg;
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
    this.locked = false;
    this.cells = [];
    this.catEls = new Map();
    this.prevBad = new Set();
    this.released = new Set(); // lines that already played their release this level
    this.lastRelease = null;
    this.cellPx = 40;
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
    // one distinct flat colour per region, shuffled with a fixed per-level seed (stable across reloads)
    const seed = [...raw.id].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const order = FABRICS.map((_, i) => i).sort((x, y) => hash(x, seed) - hash(y, seed));
    for (let k = 0; k < n; k++) board.style.setProperty(`--c${k}`, FABRICS[order[k]]);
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
    this.bindPointer();
  }

  fit(w, h) {
    const pad = 24; // card padding
    const size = Math.min(w, h, 540) - pad;
    this.cellPx = Math.max(24, Math.floor(size / (this.n + (this.n - 1) * 0.06)));
    this.board.style.setProperty('--cell', `${this.cellPx}px`);
    this.board.style.setProperty('--gap', `${Math.max(2, Math.round(this.cellPx * 0.06))}px`);
  }

  // ---- state ----
  serialize() { return Array.from(this.marks).join(''); }

  load(str, hints = 0) {
    this.hints = hints;
    for (let i = 0; i < this.marks.length; i++) {
      const v = +(str[i] || 0);
      this.setRaw(i, v, { animate: false });
    }
    this.hist = [];
    this.refresh(false);
    this.released = new Set(allComplete(this.n, this.level.reg, this.marks)); // a saved board does not release again
  }

  get catCount() { return this.marks.reduce((a, v) => a + (v === CAT ? 1 : 0), 0); }
  get canUndo() { return this.hist.length > 0; }
  get isEmpty() { return this.marks.every((v) => v === EMPTY); }
  solved() { return isSolved(this.n, this.level.reg, this.marks); }

  setRaw(i, v, { animate = true } = {}) {
    const prev = this.marks[i];
    if (prev === v) return;
    this.marks[i] = v;
    this.paint(i, prev, v, animate);
  }

  paint(i, prev, now, animate) {
    const cell = this.cells[i];
    const old = cell.querySelector('.st:not(.leaving), .cat:not(.leaving)');
    if (old) this.retire(old, animate);
    this.catEls.delete(i);
    if (now === STITCH || now === AUTO) {
      cell.appendChild(stitchSvg(i, now === AUTO, !animate, this.fast));
      if (animate && !reduced()) { cell.classList.remove('bump'); void cell.offsetWidth; cell.classList.add('bump'); }
    } else if (now === CAT) {
      const cat = catEl(this.skin, 'normal', `live${animate && !reduced() ? ' drop' : ''}`);
      cell.appendChild(cat);
      this.catEls.set(i, cat);
      if (animate && !reduced()) { cell.classList.remove('bump'); void cell.offsetWidth; cell.classList.add('bump'); }
      if (animate) {
        const r = cell.getBoundingClientRect();
        puff(r.left + r.width / 2, r.top + r.height * 0.86);
      }
    }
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
    for (let k = step.length - 1; k >= 0; k--) this.setRaw(step[k][0], step[k][1]);
    sfx.remove();
    this.pruneReleased();
    this.refresh(false);
    this.opts.onChange && this.opts.onChange();
    return true;
  }

  clear() {
    if (this.locked || this.isEmpty) return;
    this.begin();
    for (let i = 0; i < this.marks.length; i++) this.put(i, EMPTY);
    sfx.remove();
    this.pruneReleased();
    this.commit();
  }

  // ---- hint ----
  /** Applies hint targets ({i, mark: 'x'|'cat'|'remove'}) as ONE undo step, with the usual sounds. */
  applyMoves(targets) {
    if (this.locked) return false;
    this.begin();
    const autoX = this.opts.settings && this.opts.settings().autoX;
    this.fast = targets.length > 3;
    let cat = -1;
    for (const { i, mark } of targets) {
      if (mark === 'cat') {
        this.put(i, CAT);
        cat = i;
        if (autoX) for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
      } else if (mark === 'x') {
        if (this.marks[i] === EMPTY) this.put(i, STITCH);
      } else this.put(i, EMPTY);
    }
    this.fast = false;
    if (cat >= 0) this.meow(cat); else if (targets.some((t) => t.mark === 'x')) { sfx.stitch(); haptic(6); } else sfx.remove();
    this.commit();
    return true;
  }

  // ---- violations ----
  refresh(sound) {
    const { n, reg } = this.level;
    const v = violations(n, reg, this.marks);
    for (let i = 0; i < n * n; i++) {
      this.cells[i].classList.toggle('hx', v.bad.has(i));
      const cat = this.catEls.get(i);
      if (cat) {
        const isBad = v.bad.has(i);
        cat.classList.toggle('bad', isBad);
        if (cat.dataset.expr !== 'happy') setExpr(cat, isBad ? 'worried' : 'normal');
      }
    }
    let fresh = false;
    v.bad.forEach((i) => { if (!this.prevBad.has(i)) fresh = true; });
    this.prevBad = v.bad;
    if (sound && fresh) setTimeout(() => sfx.boop(), 90);
  }

  // ---- pointer ----
  bindPointer() {
    const board = this.board;
    board.addEventListener('contextmenu', (e) => e.preventDefault());
    board.addEventListener('dblclick', (e) => e.preventDefault());
    let drag = null;
    const geometry = () => {
      const r = board.getBoundingClientRect();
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
        sfx.tick();
        this.crossed(i, 0);
      } else if (drag.mode === 'erase' && (cur === STITCH || cur === AUTO)) {
        this.put(i, EMPTY);
        sfx.untick(drag.count++);
      }
    };
    board.addEventListener('pointerdown', (e) => {
      if (this.locked || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      const g = geometry();
      drag = { id: e.pointerId, r: g.r, pitch: g.pitch, x0: e.clientX, y0: e.clientY, count: 0, mode: null, moved: false, axis: null };
      drag.start = cellAt(e);
      if (drag.start < 0) { drag = null; return; }
      drag.startVal = this.marks[drag.start];
      this.begin();
    });
    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (cellAt(e) === drag.start) return;
        // the first move that leaves the start cell decides the axis
        drag.moved = true;
        drag.axis = Math.abs(e.clientX - drag.x0) > Math.abs(e.clientY - drag.y0) ? 'row' : 'col';
        drag.mode = drag.startVal === EMPTY ? 'paint' : drag.startVal === CAT ? null : 'erase';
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
      if (!d.moved && !cancelled) this.tap(d.start);
      else this.lastTap = null;
      this.commit();
    };
    board.addEventListener('pointerup', (e) => end(e, false));
    board.addEventListener('pointercancel', (e) => end(e, true));
  }

  /**
   * Single tap: empty -> X, X -> empty, cat -> empty. A second tap on the same cell within 300 ms
   * turns the result into a cat and merges both taps into one undo step; on a cat it just leaves
   * the cell empty, so a double tap removes a cat too.
   */
  tap(i) {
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
      this.marks[i] = lt.orig;
      this.put(i, CAT);
      this.meow(i);
      if (this.opts.settings && this.opts.settings().autoX) {
        for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
      }
      return;
    }
    const orig = this.marks[i];
    if (orig === EMPTY) {
      this.put(i, STITCH);
      sfx.stitch();
      this.crossed(i, 320); // a second tap may still turn it into a cat
    } else {
      this.put(i, EMPTY);
      sfx.remove();
    }
    this.lastTap = { i, t: now, orig, step: this.step };
  }

  /**
   * The kill-streak for the cat just placed in cell `i`: the meow, its layers, a ring and sparkles, a punch of the board and the
   * vibration all grow with the cats on the board (the ones in conflict not counted). A cat in conflict gets none of it.
   */
  meow(i) {
    const { n, reg } = this.level;
    const v = violations(n, reg, this.marks);
    if (v.bad.has(i)) { sfx.cat(1, n, true); haptic(12); return; }
    const k = v.cats.filter((c) => !v.bad.has(c)).length;
    const p = progress(k, n);
    this.aceCell = i;
    sfx.cat(k, n);
    haptic(hapticFor(p));
    if (reduced()) return;
    const r = this.cells[i].getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    ring(x, y, r.width, this.regionColor(i), { grow: 2.2 + p * 0.8, dur: 500 + p * 120 });
    sparkles(x, y, sparkleCount(p), 40 + p * 50);
    punch(this.wrap, punchScale(p));
  }

  // ---- release: a cross that leaves a line with one open cell ----
  /** A cross was placed by hand at `i`: vibrate, and play the release if it completed a line (after `wait` ms, if it is still a cross). */
  crossed(i, wait) {
    if (wait) { haptic(6); setTimeout(() => this.release(i), wait); return; }
    if (!this.release(i)) haptic(6);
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

  /** A very light sheen sweeping once along a line (opacity only). */
  sheen(key) {
    const cells = lineCells(this.n, this.level.reg, key);
    const calm = reduced();
    cells.forEach((c, j) => {
      const el = this.cells[c];
      el.style.setProperty('--sd', `${calm ? 0 : j * 30}ms`);
      el.classList.remove('sheen');
      void el.offsetWidth;
      el.classList.add('sheen');
    });
    setTimeout(() => cells.forEach((c) => { this.cells[c].classList.remove('sheen'); this.cells[c].style.removeProperty('--sd'); }), 420 + cells.length * 30);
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
    ring(x, y, r.width, color, { grow: 4.2, dur: 760, width: 5 });
    ring(x, y, r.width, '#ffc94a', { grow: 5.6, dur: 900, delay: 110, width: 3 });
    sparkles(x, y, ACE_SPARKLES, 130);
    glow(this.wrap.getBoundingClientRect());
    punch(this.wrap, 1.026, 240);
  }

  // ---- win ----
  celebrate() {
    this.locked = true;
    const { n, reg } = this.level;
    const cats = [...this.catEls.entries()].sort((a, b) => a[0] - b[0]);
    const anim = !reduced();
    sfx.win();
    this.aceFx();
    haptic([25, 40, 25, 40, 90]);
    cats.forEach(([i, el], k) => {
      setTimeout(() => {
        setExpr(el, 'happy');
        el.classList.remove('bad', 'drop');
        if (anim) { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); }
      }, k * 70);
    });
    const order = [...new Set(cats.map(([i]) => reg[i]))];
    order.forEach((k, j) => {
      setTimeout(() => {
        for (let i = 0; i < n * n; i++) if (reg[i] === k) this.cells[i].classList.add('glow');
      }, 120 + j * 90);
    });
    setTimeout(() => burst(this.board.getBoundingClientRect()), 150 + n * 70);
    return new Promise((res) => setTimeout(res, anim ? 1800 : 700));
  }

  destroy() {
    this.locked = true;
    this.wrap.remove();
  }
}

/** Idle life: random blinks every 3-7 s and an occasional ear twitch on every `.cat.live`. */
export function startIdleLife() {
  const timer = setInterval(() => {
    if (document.hidden) return;
    const now = performance.now();
    document.querySelectorAll('.cat.live').forEach((el) => {
      if (!el._at) el._at = now + 1000 + Math.random() * 5000;
      if (now < el._at) return;
      el._at = now + 3000 + Math.random() * 4000;
      if (el.dataset.expr === 'normal') {
        setExpr(el, 'blink');
        setTimeout(() => { if (el.dataset.expr === 'blink') setExpr(el, 'normal'); }, 140);
      }
      if (!reduced() && Math.random() < 0.4) {
        el.classList.add(Math.random() < 0.5 ? 'twitch-l' : 'twitch-r');
        setTimeout(() => el.classList.remove('twitch-l', 'twitch-r'), 600);
      }
    });
  }, 400);
  return () => clearInterval(timer);
}
