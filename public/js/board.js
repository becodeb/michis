// The quilt board: rendering, pointer interaction, undo, hints, violations, win celebration.
import { parseLevel, violations, isSolved, relatedCells, colorRegions, boundaries, missingRegions } from './rules.js';
import { catEl, setExpr, FABRICS, shade } from './art.js';
import { sfx, haptic } from './audio.js';
import { puff, burst, reduced } from './fx.js';

const NS = 'http://www.w3.org/2000/svg';
const EMPTY = 0;
const STITCH = 1;
const CAT = 2;
const AUTO = 3; // stitch placed by the "cruces automáticas" option

// fabrics that read as nearly the same colour: peach/apricot, lilac/heather, mint/aqua/sage, rose/peach
const SIMILAR = { 0: [7, 5], 7: [0, 1], 4: [9], 9: [4], 2: [8, 6], 8: [2, 6, 3], 6: [2, 8], 5: [0], 1: [7], 3: [8] };

const hash = (i, k) => { let x = (i + 1) * 374761393 + k * 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967295; };

function stitchSvg(i, auto, still) {
  const j = (k) => (hash(i, k) - 0.5) * 2.4;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', `st${auto ? ' auto' : ''}${still ? ' still' : ''}`);
  const rot = (hash(i, 9) - 0.5) * 14;
  svg.style.transform = `rotate(${rot.toFixed(1)}deg)`;
  const mk = (d) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('pathLength', '1');
    svg.appendChild(p);
  };
  mk(`M${4.6 + j(1)} ${4.8 + j(2)} L${15.2 + j(3)} ${15.1 + j(4)}`);
  mk(`M${15.4 + j(5)} ${4.6 + j(6)} L${4.7 + j(7)} ${15.3 + j(8)}`);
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
    const offset = [...raw.id].reduce((a, c) => a + c.charCodeAt(0), 0) % FABRICS.length;
    const colors = colorRegions(n, reg, FABRICS.length, offset, SIMILAR);
    colors.forEach((c, k) => {
      board.style.setProperty(`--c${k}`, FABRICS[c]);
      board.style.setProperty(`--d${k}`, shade(FABRICS[c], 0.5));
    });
    for (let i = 0; i < n * n; i++) {
      const k = reg[i];
      const cell = document.createElement('div');
      cell.className = `cell p${k % 10}`;
      cell.style.setProperty('--c', `var(--c${k})`);
      cell.style.setProperty('--d', `var(--d${k})`);
      cell.dataset.i = i;
      if (i === 0) cell.classList.add('tl');
      if (i === n - 1) cell.classList.add('tr');
      if (i === n * (n - 1)) cell.classList.add('bl');
      if (i === n * n - 1) cell.classList.add('br');
      board.appendChild(cell);
      this.cells.push(cell);
    }
    // seams and stitched borders between regions, plus per-region violation outlines
    const b = boundaries(n, reg);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'seams');
    svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const d = (segs) => segs.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join('');
    const mkPath = (cls, dd, extra = {}) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('class', cls);
      p.setAttribute('d', dd);
      for (const [kk, v] of Object.entries(extra)) p.setAttribute(kk, v);
      svg.appendChild(p);
      return p;
    };
    mkPath('seam', d(b.seams));
    mkPath('thread', d(b.seams));
    this.regOutlines = b.outline.map((segs, k) => mkPath('rout', d(segs), { 'data-r': k }));
    board.appendChild(svg);
    wrap.appendChild(board);
    host.appendChild(wrap);
    this.wrap = wrap;
    this.board = board;
    this.bindPointer();
  }

  fit(w, h) {
    const pad = 20; // binding + stitched edge
    const size = Math.min(w, h, 540) - pad;
    this.cellPx = Math.max(24, Math.floor(size / this.n));
    this.board.style.setProperty('--cell', `${this.cellPx}px`);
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
      cell.appendChild(stitchSvg(i, now === AUTO, !animate));
      if (animate && !reduced()) { cell.classList.remove('bump'); void cell.offsetWidth; cell.classList.add('bump'); }
    } else if (now === CAT) {
      const cat = catEl(this.skin, 'normal', `live${animate && !reduced() ? ' drop' : ''}`);
      cell.appendChild(cat);
      this.catEls.set(i, cat);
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
    this.refresh(false);
    this.opts.onChange && this.opts.onChange();
    return true;
  }

  clear() {
    if (this.locked || this.isEmpty) return;
    this.begin();
    for (let i = 0; i < this.marks.length; i++) this.put(i, EMPTY);
    sfx.remove();
    this.commit();
  }

  // ---- hint ----
  hint() {
    if (this.locked) return false;
    const miss = missingRegions(this.level, this.marks);
    if (!miss.length) return false;
    const pick = miss[(Math.random() * miss.length) | 0];
    const { reg, n } = this.level;
    const cells = [];
    for (let i = 0; i < n * n; i++) if (reg[i] === pick.region) cells.push(i);
    this.hints++;
    this.locked = true;
    cells.forEach((i) => { const c = this.cells[i]; c.classList.remove('pulse'); void c.offsetWidth; c.classList.add('pulse'); });
    setTimeout(() => {
      this.locked = false;
      this.begin();
      for (const i of cells) this.put(i, i === pick.idx ? CAT : STITCH);
      sfx.cat();
      haptic(12);
      this.commit();
      cells.forEach((i) => this.cells[i].classList.remove('pulse'));
    }, reduced() ? 80 : 520);
    return true;
  }

  // ---- violations ----
  refresh(sound) {
    const { n, reg } = this.level;
    const v = violations(n, reg, this.marks);
    const hatch = new Set();
    v.rows.forEach((r) => { for (let c = 0; c < n; c++) hatch.add(r * n + c); });
    v.cols.forEach((c) => { for (let r = 0; r < n; r++) hatch.add(r * n + c); });
    for (let i = 0; i < n * n; i++) {
      this.cells[i].classList.toggle('hx', hatch.has(i));
      const cat = this.catEls.get(i);
      if (cat) {
        const isBad = v.bad.has(i);
        cat.classList.toggle('bad', isBad);
        if (cat.dataset.expr !== 'happy') setExpr(cat, isBad ? 'worried' : 'normal');
      }
    }
    this.regOutlines.forEach((p, k) => p.classList.toggle('on', v.regions.has(k)));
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
    const idxAt = (e) => {
      const r = drag.rect;
      const c = Math.floor((e.clientX - r.left) / (r.width / this.n));
      const rr = Math.floor((e.clientY - r.top) / (r.height / this.n));
      if (c < 0 || rr < 0 || c >= this.n || rr >= this.n) return -1;
      return rr * this.n + c;
    };
    const paintCell = (i) => {
      if (i < 0) return;
      const cur = this.marks[i];
      if (drag.mode === 'paint' && cur === EMPTY) {
        this.put(i, STITCH);
        sfx.tick(drag.count++);
        haptic(6);
      } else if (drag.mode === 'erase' && (cur === STITCH || cur === AUTO)) {
        this.put(i, EMPTY);
        sfx.tick(Math.max(0, 6 - drag.count++));
      }
    };
    board.addEventListener('pointerdown', (e) => {
      if (this.locked || drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, rect: board.getBoundingClientRect(), count: 0, mode: null, moved: false, last: -1 };
      drag.start = idxAt(e);
      drag.last = drag.start;
      if (drag.start < 0) { drag = null; return; }
      drag.startVal = this.marks[drag.start];
      this.begin();
    });
    board.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const i = idxAt(e);
      if (i < 0 || i === drag.last) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.mode = drag.startVal === EMPTY ? 'paint' : drag.startVal === CAT ? null : 'erase';
        if (drag.mode) paintCell(drag.start);
      }
      if (drag.mode) {
        // walk the straight line from the last cell so fast swipes do not skip cells
        const a = drag.last;
        const steps = Math.max(Math.abs(((i / this.n) | 0) - ((a / this.n) | 0)), Math.abs((i % this.n) - (a % this.n)));
        for (let s = 1; s <= steps; s++) {
          const r = Math.round(((a / this.n) | 0) + ((((i / this.n) | 0) - ((a / this.n) | 0)) * s) / steps);
          const c = Math.round((a % this.n) + (((i % this.n) - (a % this.n)) * s) / steps);
          paintCell(r * this.n + c);
        }
      }
      drag.last = i;
    });
    const end = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.moved && !cancelled) this.tap(d.start);
      this.commit();
    };
    board.addEventListener('pointerup', (e) => end(e, false));
    board.addEventListener('pointercancel', (e) => end(e, true));
  }

  tap(i) {
    const cur = this.marks[i];
    if (cur === EMPTY) {
      this.put(i, STITCH);
      sfx.stitch();
      haptic(6);
    } else if (cur === STITCH || cur === AUTO) {
      this.put(i, CAT);
      sfx.cat();
      haptic(12);
      if (this.opts.settings && this.opts.settings().autoX) {
        for (const k of relatedCells(this.n, this.level.reg, i)) if (this.marks[k] === EMPTY) this.put(k, AUTO);
      }
    } else {
      this.put(i, EMPTY);
      sfx.remove();
    }
  }

  // ---- win ----
  celebrate() {
    this.locked = true;
    const { n, reg } = this.level;
    const cats = [...this.catEls.entries()].sort((a, b) => a[0] - b[0]);
    const anim = !reduced();
    sfx.win();
    haptic([20, 40, 20, 40, 60]);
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

/** Idle life: random blinks every 3-7 s and an occasional tail swish on every `.cat.live`. */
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
        el.classList.add('swish');
        setTimeout(() => el.classList.remove('swish'), 1000);
      }
    });
  }, 400);
  return () => clearInterval(timer);
}
