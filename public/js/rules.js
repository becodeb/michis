// Pure game logic: level parsing, rule violations, region colouring and seams.

export function parseLevel(lv) {
  const n = lv.n;
  const reg = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) reg[i] = lv.regions.charCodeAt(i) - 97;
  return { id: lv.id, n, reg, solution: lv.solution.slice() };
}

/** A cat in cell `i` is a mistake when the level's (only) solution has none there, whether or not it clashes with another one. */
export const isMistake = (n, solution, i) => solution[(i / n) | 0] !== i % n;

/** Violations for the cats in `marks` (value 2 = cat). */
export function violations(n, reg, marks) {
  const cats = [];
  for (let i = 0; i < marks.length; i++) if (marks[i] === 2) cats.push(i);
  const bad = new Set();
  const rows = new Set();
  const cols = new Set();
  const regions = new Set();
  for (let a = 0; a < cats.length; a++) {
    for (let b = a + 1; b < cats.length; b++) {
      const i = cats[a];
      const j = cats[b];
      const ri = (i / n) | 0;
      const rj = (j / n) | 0;
      const ci = i % n;
      const cj = j % n;
      let hit = false;
      if (ri === rj) { rows.add(ri); hit = true; }
      if (ci === cj) { cols.add(ci); hit = true; }
      if (reg[i] === reg[j]) { regions.add(reg[i]); hit = true; }
      if (Math.abs(ri - rj) <= 1 && Math.abs(ci - cj) <= 1) hit = true;
      if (hit) { bad.add(i); bad.add(j); }
    }
  }
  return { cats, bad, rows, cols, regions };
}

export function isSolved(n, reg, marks) {
  const v = violations(n, reg, marks);
  return v.cats.length === n && v.bad.size === 0;
}

/** Cells sharing row, column, region or touching the cell `i`. */
export function relatedCells(n, reg, i) {
  const r = (i / n) | 0;
  const c = i % n;
  const out = [];
  for (let k = 0; k < n * n; k++) {
    if (k === i) continue;
    const kr = (k / n) | 0;
    const kc = k % n;
    if (kr === r || kc === c || reg[k] === reg[i] || (Math.abs(kr - r) <= 1 && Math.abs(kc - c) <= 1)) out.push(k);
  }
  return out;
}

/**
 * Why the cat in cell `i` is in conflict: the cats it clashes with, and the cells that explain it (the stretch of row or column
 * between the two cats, the region they share, or just the two cells when they touch). Only rule conflicts, never the solution.
 */
export function clashCells(n, reg, marks, i) {
  const partners = [];
  const cells = new Set();
  const ri = (i / n) | 0;
  const ci = i % n;
  for (let j = 0; j < marks.length; j++) {
    if (j === i || marks[j] !== 2) continue;
    const rj = (j / n) | 0;
    const cj = j % n;
    const touch = Math.abs(ri - rj) <= 1 && Math.abs(ci - cj) <= 1;
    const sameRow = ri === rj;
    const sameCol = ci === cj;
    const sameReg = reg[i] === reg[j];
    if (!touch && !sameRow && !sameCol && !sameReg) continue;
    partners.push(j);
    cells.add(i);
    cells.add(j);
    if (sameRow) for (let c = Math.min(ci, cj); c <= Math.max(ci, cj); c++) cells.add(ri * n + c);
    if (sameCol) for (let r = Math.min(ri, rj); r <= Math.max(ri, rj); r++) cells.add(r * n + ci);
    if (sameReg) for (let k = 0; k < n * n; k++) if (reg[k] === reg[i]) cells.add(k);
  }
  return { partners, cells: [...cells] };
}

/** Region adjacency as an array of Sets. */
export function adjacency(n, reg) {
  const adj = Array.from({ length: n }, () => new Set());
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const a = reg[r * n + c];
      if (c + 1 < n && reg[r * n + c + 1] !== a) { adj[a].add(reg[r * n + c + 1]); adj[reg[r * n + c + 1]].add(a); }
      if (r + 1 < n && reg[(r + 1) * n + c] !== a) { adj[a].add(reg[(r + 1) * n + c]); adj[reg[(r + 1) * n + c]].add(a); }
    }
  }
  return adj;
}

/**
 * Greedy graph colouring so neighbouring regions never share a fabric. `similar[c]` lists
 * palette indices that look too close to colour c; they are avoided next to it when possible.
 */
export function colorRegions(n, reg, paletteSize, offset = 0, similar = []) {
  const adj = adjacency(n, reg);
  const order = [...Array(n).keys()].sort((a, b) => adj[b].size - adj[a].size || a - b);
  const color = new Array(n).fill(-1);
  for (const r of order) {
    const taken = new Set([...adj[r]].map((x) => color[x]).filter((c) => c >= 0));
    const strict = new Set(taken);
    taken.forEach((c) => (similar[c] || []).forEach((o) => strict.add(o)));
    for (const banned of [strict, taken]) {
      for (let k = 0; k < paletteSize && color[r] < 0; k++) {
        const cand = (k + offset) % paletteSize;
        if (!banned.has(cand)) color[r] = cand;
      }
      if (color[r] >= 0) break;
    }
    if (color[r] < 0) color[r] = r % paletteSize;
  }
  return color;
}

/**
 * Boundary segments in cell units. `seams` are interior edges between two regions
 * (listed once), `outline[k]` holds every edge around region k, board edges included.
 */
export function boundaries(n, reg) {
  const seams = [];
  const outline = Array.from({ length: n }, () => []);
  const at = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? -1 : reg[r * n + c]);
  for (let r = 0; r <= n; r++) {
    for (let c = 0; c <= n; c++) {
      // horizontal edge above cell (r, c)
      if (c < n) {
        const a = at(r - 1, c);
        const b = at(r, c);
        if (a !== b) {
          const seg = [c, r, c + 1, r];
          if (a >= 0 && b >= 0) seams.push(seg);
          if (a >= 0) outline[a].push(seg);
          if (b >= 0) outline[b].push(seg);
        }
      }
      // vertical edge left of cell (r, c)
      if (r < n) {
        const a = at(r, c - 1);
        const b = at(r, c);
        if (a !== b) {
          const seg = [c, r, c, r + 1];
          if (a >= 0 && b >= 0) seams.push(seg);
          if (a >= 0) outline[a].push(seg);
          if (b >= 0) outline[b].push(seg);
        }
      }
    }
  }
  return { seams, outline };
}

/** Regions where the player has no correct cat yet. */
export function missingRegions(level, marks) {
  const { n, reg, solution } = level;
  const out = [];
  for (let r = 0; r < n; r++) {
    const idx = r * n + solution[r];
    if (marks[idx] !== 2) out.push({ region: reg[idx], idx });
  }
  return out;
}
