// Shows a teaching hint on the board: dims what does not matter, outlines the evidence,
// ghosts the move to make and says one short sentence. Pure presentation over hints.js.
import { nextHint } from './hints.js';
import { ghostX } from './board.js';
import { catEl } from './art.js';
import { sfx } from './audio.js';
import { burst, reduced } from './fx.js';
import { h } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const sat = (hint, marks, i) => {
  const t = hint.targets.find((x) => x.i === i);
  return t.mark === 'remove' ? marks[i] === 0 : t.mark === 'cat' ? marks[i] === 2 : marks[i] === 1 || marks[i] === 3;
};

export class HintView {
  /** @param stage the element holding the board (positioned); opts.onShown fires once per hint shown, opts.onClosed when the person closes the bubble */
  constructor(board, stage, opts = {}) {
    this.board = board;
    this.stage = stage;
    this.opts = opts;
    this.hint = null;
    this.layer = null;
    this.bubble = null;
    this.snap = null;
  }

  get active() { return !!this.hint; }

  /** Press on the hint button: show the next hint, or do it when one is already up. */
  press() {
    if (this.hint) { this.apply(); return true; }
    return this.show();
  }

  /** `auto`: the screen brought it up (calm mode), nobody asked: it is not counted among the hints the person asked for. */
  show({ auto = false } = {}) {
    const b = this.board;
    if (b.locked) return false;
    const hint = nextHint(b.level, b.marks);
    if (!hint) return false;
    this.dismiss();
    this.hint = hint;
    this.snap = Uint8Array.from(b.marks);
    if (!auto) b.hints++;
    this.draw();
    this.opts.onShown && this.opts.onShown();
    return true;
  }

  apply() {
    const hint = this.hint;
    if (!hint) return;
    const targets = hint.targets.filter((t) => !sat(hint, this.board.marks, t.i));
    this.clear();
    this.board.applyMoves(targets);
  }

  dismiss() { this.clear(); }

  /** Board changed (a move, undo, clear): the hint resolves, survives partial progress or goes away. */
  notify() {
    const hint = this.hint;
    if (!hint) return;
    const marks = this.board.marks;
    const touched = hint.targets.some((t) => marks[t.i] !== this.snap[t.i]);
    const others = marks.some((v, i) => v !== this.snap[i] && !hint.targets.some((t) => t.i === i));
    if (hint.targets.every((t) => sat(hint, marks, t.i))) {
      const last = this.board.cells[hint.targets[hint.targets.length - 1].i];
      this.clear();
      if (!reduced()) { const r = last.getBoundingClientRect(); burst({ left: r.left, top: r.top, width: r.width, height: r.height }, 14); }
      return;
    }
    if (touched && !others) {
      this.snap = Uint8Array.from(marks);
      this.layer.querySelectorAll('.hg').forEach((g) => { if (sat(hint, marks, +g.dataset.i)) g.remove(); });
      return;
    }
    this.clear();
  }

  clear() {
    this.hint = null;
    this.board.cells.forEach((c) => c.classList.remove('hint-shake'));
    this.board.board.classList.remove('hinting');
    if (this.layer) { this.layer.remove(); this.layer = null; }
    if (this.bubble) { this.bubble.remove(); this.bubble = null; }
  }

  // ---- drawing ----
  cellSet(f) {
    const { n, reg } = this.board.level;
    const sets = [];
    for (const r of f.rows) sets.push({ kind: 'line', row: r, cells: new Set(Array.from({ length: n }, (_, c) => r * n + c)) });
    for (const c of f.cols) sets.push({ kind: 'line', col: c, cells: new Set(Array.from({ length: n }, (_, r) => r * n + c)) });
    for (const g of f.regions) sets.push({ kind: 'region', cells: new Set([...Array(n * n).keys()].filter((i) => reg[i] === g)) });
    if (f.cells.length) sets.push({ kind: 'region', cells: new Set(f.cells) });
    return sets;
  }

  draw() {
    const { board, hint } = this;
    const n = board.n;
    const el = board.board;
    const gap = parseFloat(el.style.getPropertyValue('--gap')) || 0;
    const cell = board.cellPx;
    const pitch = cell + gap;
    const size = n * pitch - gap;
    const sets = this.cellSet(hint.focus);
    const lit = new Set(hint.targets.map((t) => t.i));
    sets.forEach((s) => s.cells.forEach((i) => lit.add(i)));

    const layer = h('div', { class: 'hint-layer', 'aria-hidden': 'true' });
    for (let i = 0; i < n * n; i++) {
      if (lit.has(i)) continue;
      const d = h('div', { class: 'hs' });
      d.style.cssText = `left:${(i % n) * pitch}px;top:${((i / n) | 0) * pitch}px;width:${cell}px;height:${cell}px`;
      layer.append(d);
    }
    // outlines that follow the shape of each piece of evidence
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'hint-ring');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    const edge = (c) => c * pitch - gap / 2;
    const sets2 = hint.kind === 'mistake' ? [] : sets;
    const mixed = sets.some((x) => x.kind === 'line') && sets.some((x) => x.kind === 'region');
    const paths = sets2.map(({ kind, row, col, cells: s }) => {
      let d = '';
      if (kind === 'line') {
        // bars in the margin on both ends of the row or column
        const a = row != null ? edge(row) + 3 : edge(col) + 3; const z = row != null ? edge(row + 1) - 3 : edge(col + 1) - 3;
        const far = size + 8;
        d += row != null ? `M-8 ${a}V${z}M${far} ${a}V${z}` : `M${a} -8H${z}M${a} ${far}H${z}`;
        if (mixed) return { kind: 'bar', d };
      }
      for (const i of s) {
        const r = (i / n) | 0; const c = i % n;
        const out = (rr, cc) => rr < 0 || cc < 0 || rr >= n || cc >= n || !s.has(rr * n + cc);
        if (out(r - 1, c)) d += `M${edge(c)} ${edge(r)}H${edge(c + 1)}`;
        if (out(r + 1, c)) d += `M${edge(c)} ${edge(r + 1)}H${edge(c + 1)}`;
        if (out(r, c - 1)) d += `M${edge(c)} ${edge(r)}V${edge(r + 1)}`;
        if (out(r, c + 1)) d += `M${edge(c + 1)} ${edge(r)}V${edge(r + 1)}`;
      }
      return { kind, d };
    });
    // halos first, then the strokes, so crossing outlines never cut each other
    for (const [cls, pick] of [['under', () => 'under'], ['over', (k) => `over ${k}`]]) {
      for (const { kind, d } of paths) {
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('class', pick(kind));
        p.setAttribute('d', d);
        svg.append(p);
      }
    }
    layer.append(svg);
    // ghost moves
    for (const t of hint.targets) {
      const g = h('div', { class: `hg ${t.mark}`, 'data-i': t.i });
      g.style.cssText = `left:${(t.i % n) * pitch}px;top:${((t.i / n) | 0) * pitch}px;width:${cell}px;height:${cell}px`;
      if (t.mark === 'x') g.append(ghostX(t.i));
      else if (t.mark === 'cat') g.append(catEl(board.skin, 'normal', 'ghost', { px: board.catPx }));
      else board.cells[t.i].classList.add('hint-shake');
      layer.append(g);
    }
    el.append(layer);
    el.classList.add('hinting');
    this.layer = layer;
    this.bubbleUp(lit);
  }

  bubbleUp(lit) {
    const { hint, stage, board } = this;
    const bubble = h('div', { class: 'hint-bubble', role: 'status' },
      h('p', null, hint.text),
      h('button', { class: 'go', type: 'button', onclick: () => { sfx.button(); this.apply(); } }, hint.kind === 'mistake' ? 'Sacarlo' : 'Hacerlo'),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Cerrar pista', onclick: () => { sfx.button(); this.dismiss(); this.opts.onClosed && this.opts.onClosed(); } }, '✕'));
    stage.append(bubble);
    // above or below the board, whichever is farther from the evidence and has room
    const q = board.wrap.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    let mid = 0;
    lit.forEach((i) => { mid += ((i / board.n) | 0) + 0.5; });
    mid /= lit.size * board.n;
    const room = { below: s.bottom - q.bottom, above: q.top - s.top };
    const need = bubble.offsetHeight + 14;
    let side = mid < 0.5 ? 'below' : 'above';
    if (room[side] < need) side = side === 'below' ? 'above' : 'below';
    bubble.classList.add(side);
    if (room[side] < need) bubble.classList.add(side === 'below' ? 'inside-bottom' : 'inside-top');
    bubble.style[side === 'below' ? 'top' : 'bottom'] = room[side] >= need
      ? `${side === 'below' ? q.bottom - s.top + 10 : s.bottom - q.top + 10}px` : '8px';
    this.bubble = bubble;
  }
}
