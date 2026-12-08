// Teaching hints: the next logical deduction from the player's CURRENT board, with the evidence to look at.
// Pure logic (no DOM). marks: 0 empty, 1 X, 2 cat, 3 auto X.
import { parseLevel, relatedCells } from './rules.js';

const popcount = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };
const plural = (k, one, many) => (k === 1 ? one : many);

/** All index subsets of size k of `items` whose union of `masks` has exactly k bits. */
function* confinedSets(items, masks, k) {
  const chosen = [];
  function* rec(start, union) {
    if (popcount(union) > k) return;
    if (chosen.length === k) { if (popcount(union) === k) yield { set: chosen.slice(), union }; return; }
    for (let t = start; t < items.length; t++) {
      chosen.push(items[t]);
      yield* rec(t + 1, union | masks[items[t]]);
      chosen.pop();
    }
  }
  yield* rec(0, 0);
}

const bitsOf = (mask, n) => { const out = []; for (let b = 0; b < n; b++) if ((mask >> b) & 1) out.push(b); return out; };
const focusOf = (f = {}) => ({ rows: f.rows || [], cols: f.cols || [], regions: f.regions || [], cells: f.cells || [] });

/**
 * @param level parsed level ({n, reg, solution}) or the raw pack entry
 * @param marks the player's board
 * @returns {kind, text, focus, targets: [{i, mark: 'x'|'cat'|'remove'}]} or null when the board is solved
 */
export function nextHint(level, marks) {
  const lv = typeof level.regions === 'string' ? parseLevel(level) : level;
  const { n, reg, solution } = lv;
  const N = n * n;
  const row = (i) => (i / n) | 0;
  const col = (i) => i % n;

  // 0. mistakes (opt-in help, so the stored solution may be consulted)
  for (let i = 0; i < N; i++) {
    if (marks[i] === 2 && solution[row(i)] !== col(i)) {
      return { kind: 'mistake', text: 'Este gato no va acá.', focus: focusOf({ cells: [i] }), targets: [{ i, mark: 'remove' }] };
    }
  }
  for (let i = 0; i < N; i++) {
    if ((marks[i] === 1 || marks[i] === 3) && solution[row(i)] === col(i)) {
      return { kind: 'mistake', text: 'Acá no va una cruz.', focus: focusOf({ cells: [i] }), targets: [{ i, mark: 'remove' }] };
    }
  }

  const cats = [];
  for (let i = 0; i < N; i++) if (marks[i] === 2) cats.push(i);
  if (cats.length === n) return null;
  const rowDone = new Uint8Array(n);
  const colDone = new Uint8Array(n);
  const regDone = new Uint8Array(n);
  for (const c of cats) { rowDone[row(c)] = 1; colDone[col(c)] = 1; regDone[reg[c]] = 1; }

  // 1. cells a placed cat already rules out but the player has not crossed
  const attacked = new Uint8Array(N);
  let best = null;
  for (const c of cats) {
    const rel = relatedCells(n, reg, c);
    const pending = [];
    for (const k of rel) { attacked[k] = 1; if (marks[k] === 0) pending.push(k); }
    if (pending.length && (!best || pending.length > best.pending.length)) best = { c, pending };
  }
  if (best) {
    const { c, pending } = best;
    const rows = new Set(); const cols = new Set(); const regions = new Set(); const cells = [c];
    for (const k of pending) {
      if (row(k) === row(c)) rows.add(row(k));
      else if (col(k) === col(c)) cols.add(col(k));
      else if (reg[k] === reg[c]) regions.add(reg[k]);
      else cells.push(k); // touching cells
    }
    return {
      kind: 'pending',
      text: 'Este gato ya tacha estas casillas.',
      focus: focusOf({ rows: [...rows], cols: [...cols], regions: [...regions], cells }),
      targets: pending.map((i) => ({ i, mark: 'x' })),
    };
  }

  // from here on, candidates are exactly the empty cells
  const cand = new Uint8Array(N);
  for (let i = 0; i < N; i++) cand[i] = marks[i] === 0 && !attacked[i] ? 1 : 0;
  const xs = (list) => list.map((i) => ({ i, mark: 'x' }));

  // 2. a line or region with one place left
  const cnt = { row: new Array(n).fill(0), col: new Array(n).fill(0), reg: new Array(n).fill(0) };
  const last = { row: new Array(n).fill(-1), col: new Array(n).fill(-1), reg: new Array(n).fill(-1) };
  for (let i = 0; i < N; i++) {
    if (!cand[i]) continue;
    cnt.row[row(i)]++; last.row[row(i)] = i;
    cnt.col[col(i)]++; last.col[col(i)] = i;
    cnt.reg[reg[i]]++; last.reg[reg[i]] = i;
  }
  const singleHint = (kind, k, text, focus) => ({ kind: 'single', text, focus: focusOf(focus), targets: [{ i: last[kind][k], mark: 'cat' }] });
  for (let k = 0; k < n; k++) if (!rowDone[k] && cnt.row[k] === 1) return singleHint('row', k, 'Solo queda un lugar en esta fila.', { rows: [k] });
  for (let k = 0; k < n; k++) if (!colDone[k] && cnt.col[k] === 1) return singleHint('col', k, 'Solo queda un lugar en esta columna.', { cols: [k] });
  for (let k = 0; k < n; k++) if (!regDone[k] && cnt.reg[k] === 1) return singleHint('reg', k, 'Solo queda un lugar en este color.', { regions: [k] });

  // 3 + 4. k colours confined to k lines, and k lines confined to k colours
  const regRows = new Array(n).fill(0); const regCols = new Array(n).fill(0);
  const rowRegs = new Array(n).fill(0); const colRegs = new Array(n).fill(0);
  for (let i = 0; i < N; i++) {
    if (!cand[i]) continue;
    regRows[reg[i]] |= 1 << row(i); regCols[reg[i]] |= 1 << col(i);
    rowRegs[row(i)] |= 1 << reg[i]; colRegs[col(i)] |= 1 << reg[i];
  }
  const undone = (done) => [...Array(n).keys()].filter((k) => !done[k]);
  const dirs = [
    { from: 'reg', to: 'row', masks: regRows, items: undone(regDone), lineOf: row },
    { from: 'reg', to: 'col', masks: regCols, items: undone(regDone), lineOf: col },
    { from: 'row', to: 'reg', masks: rowRegs, items: undone(rowDone), lineOf: row },
    { from: 'col', to: 'reg', masks: colRegs, items: undone(colDone), lineOf: col },
  ];
  let found = null;
  for (let k = 1; k <= 4 && !found; k++) {
    for (const d of dirs) {
      if (k >= d.items.length) continue;
      for (const { set, union } of confinedSets(d.items, d.masks, k)) {
        const inSet = new Set(set);
        const targets = []; let involved = 0;
        for (let i = 0; i < N; i++) {
          if (!cand[i]) continue;
          if (d.from === 'reg') {
            const inRegs = inSet.has(reg[i]); const inLines = (union >> d.lineOf(i)) & 1;
            if (inRegs) involved++;
            else if (inLines) targets.push(i);
          } else {
            const inLines = inSet.has(d.lineOf(i)); const inRegs = (union >> reg[i]) & 1;
            if (inLines) involved++;
            else if (inRegs) targets.push(i);
          }
        }
        if (!targets.length) continue;
        if (!found || involved < found.involved || (involved === found.involved && targets.length > found.targets.length)) {
          found = { k, d, set, union, targets, involved };
        }
      }
    }
  }
  if (found) {
    const { k, d, set, union, targets } = found;
    const other = bitsOf(union, n);
    const lines = d.from === 'reg' ? other : set; // rows or columns involved
    const regions = d.from === 'reg' ? set : other;
    const lineKey = (d.from === 'reg' ? d.to : d.from) === 'row' ? 'rows' : 'cols';
    const lineWord = lineKey === 'rows' ? 'fila' : 'columna';
    let text;
    if (k === 1) {
      text = d.from === 'reg'
        ? `Este color solo entra en esta ${lineWord}: el resto de la ${lineWord} se tacha.`
        : `Esta ${lineWord} solo tiene este color: el resto del color se tacha.`;
    } else {
      text = d.from === 'reg'
        ? `Estos ${k} colores solo entran en estas ${k} ${lineWord === 'fila' ? 'filas' : 'columnas'}: el resto se tacha.`
        : `Estas ${k} ${lineWord === 'fila' ? 'filas' : 'columnas'} solo tienen estos ${k} colores: el resto se tacha.`;
    }
    return { kind: k === 1 ? 'confine' : 'group', text, focus: focusOf({ [lineKey]: lines, regions }), targets: xs(targets) };
  }

  // 5. a cat here would leave some line or colour without room
  const units = [];
  for (let k = 0; k < n; k++) {
    if (!rowDone[k]) units.push({ type: 'rows', k, cells: [] });
  }
  for (let k = 0; k < n; k++) if (!colDone[k]) units.push({ type: 'cols', k, cells: [] });
  for (let k = 0; k < n; k++) if (!regDone[k]) units.push({ type: 'regions', k, cells: [] });
  for (let i = 0; i < N; i++) {
    if (!cand[i]) continue;
    for (const u of units) {
      if ((u.type === 'rows' && row(i) === u.k) || (u.type === 'cols' && col(i) === u.k) || (u.type === 'regions' && reg[i] === u.k)) u.cells.push(i);
    }
  }
  let kill = null;
  const gone = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!cand[i]) continue;
    gone.fill(0);
    const r = row(i); const c = col(i);
    for (let j = 0; j < N; j++) {
      if (!cand[j]) continue;
      if (row(j) === r || col(j) === c || reg[j] === reg[i] || (Math.abs(row(j) - r) <= 1 && Math.abs(col(j) - c) <= 1)) gone[j] = 1;
    }
    for (const u of units) {
      if ((u.type === 'rows' && u.k === r) || (u.type === 'cols' && u.k === c) || (u.type === 'regions' && u.k === reg[i])) continue;
      if (u.cells.length && u.cells.every((j) => gone[j])) {
        if (!kill || u.cells.length < kill.u.cells.length) kill = { i, u };
      }
    }
  }
  if (kill) {
    const { i, u } = kill;
    const what = u.type === 'rows' ? 'esta fila' : u.type === 'cols' ? 'esta columna' : 'este color';
    return {
      kind: 'lookahead',
      text: `Un gato acá dejaría ${what} sin lugar.`,
      focus: focusOf({ cells: [i], [u.type]: [u.k] }),
      targets: xs([i]),
    };
  }

  // 6. rare fallback: just show a cat
  for (let r = 0; r < n; r++) {
    const i = r * n + solution[r];
    if (marks[i] === 0) return { kind: 'reveal', text: 'Acá va un gato.', focus: focusOf({ cells: [i] }), targets: [{ i, mark: 'cat' }] };
  }
  return null;
}

/** Applies a hint's targets to a plain marks array (used by tests and the simulator). */
export function applyTargets(marks, targets) {
  for (const t of targets) marks[t.i] = t.mark === 'cat' ? 2 : t.mark === 'x' ? 1 : 0;
}
