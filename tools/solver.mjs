// Solver for the "one cat per row, column and region, no touching cats" puzzle.
// - countSolutions: exact backtracking solution counter.
// - logicalSolve: human-style deduction engine (techniques T1..T5).
// - grade: turns a logicalSolve result into a difficulty float.

/** Maps a regions string (letters a..) to an Int8Array of region indices. */
export function regionIndices(n, regions) {
  const out = new Int8Array(n * n);
  for (let i = 0; i < n * n; i++) out[i] = regions.charCodeAt(i) - 97;
  return out;
}

/**
 * Counts solutions (stops as soon as `limit` is reached).
 * Rows are filled top to bottom; columns and regions are tracked as bitmasks and
 * adjacency only needs the column of the previous row.
 */
export function countSolutions(n, regions, limit = 2) {
  const reg = regionIndices(n, regions);
  let count = 0;
  const rec = (r, cols, regs, prev) => {
    if (r === n) {
      count++;
      return count >= limit;
    }
    const base = r * n;
    for (let c = 0; c < n; c++) {
      if ((cols >> c) & 1) continue;
      if (c - prev <= 1 && prev - c <= 1) continue;
      const g = reg[base + c];
      if ((regs >> g) & 1) continue;
      if (rec(r + 1, cols | (1 << c), regs | (1 << g), c)) return true;
    }
    return false;
  };
  rec(0, 0, 0, -10);
  return count;
}

const popcount = (x) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/**
 * Deduction engine. Techniques, in increasing cost:
 *  T1 placing a cat clears its row, column, region and 8 neighbours.
 *  T2 a row/column/region with a single candidate gets its cat.
 *  T3 a region confined to one line clears that line elsewhere (and the reverse).
 *  T4 k regions confined to k lines (k=2..4) clear those lines elsewhere (and the reverse).
 *  T5 one-step lookahead: a cell whose cat would leave some line/region without
 *     candidates is eliminated.
 * Returns { solved, steps: [{technique}], maxTechnique }.
 * With `rnd` (a random source) T5 rules out ONE cell at a time, any of those it could, and its step also says how many there were
 * among how many open cells: the way a person goes, see humanEffort.
 */
export function logicalSolve(n, regions, rnd = null) {
  const N = n * n;
  const reg = regionIndices(n, regions);
  const cand = new Uint8Array(N).fill(1);
  const rowDone = new Uint8Array(n);
  const colDone = new Uint8Array(n);
  const regDone = new Uint8Array(n);
  const steps = [];
  let placed = 0;
  let failed = false;

  const eliminate = (i) => {
    if (!cand[i]) return false;
    cand[i] = 0;
    return true;
  };

  const place = (i) => {
    const r = (i / n) | 0;
    const c = i % n;
    const g = reg[i];
    rowDone[r] = colDone[c] = regDone[g] = 1;
    placed++;
    for (let j = 0; j < N; j++) {
      const jr = (j / n) | 0;
      const jc = j % n;
      if (jr === r || jc === c || reg[j] === g || (Math.abs(jr - r) <= 1 && Math.abs(jc - c) <= 1)) cand[j] = 0;
    }
    steps.push({ technique: 1 });
  };

  // Candidate masks of the unresolved lines and regions.
  const buildMasks = () => {
    const regRows = new Array(n).fill(0);
    const regCols = new Array(n).fill(0);
    const rowRegs = new Array(n).fill(0);
    const colRegs = new Array(n).fill(0);
    for (let i = 0; i < N; i++) {
      if (!cand[i]) continue;
      const r = (i / n) | 0;
      const c = i % n;
      const g = reg[i];
      regRows[g] |= 1 << r;
      regCols[g] |= 1 << c;
      rowRegs[r] |= 1 << g;
      colRegs[c] |= 1 << g;
    }
    return { regRows, regCols, rowRegs, colRegs };
  };

  // T2: any row, column or region with exactly one candidate.
  const singles = () => {
    const cnt = { row: new Array(n).fill(0), col: new Array(n).fill(0), reg: new Array(n).fill(0) };
    const last = { row: new Array(n).fill(-1), col: new Array(n).fill(-1), reg: new Array(n).fill(-1) };
    for (let i = 0; i < N; i++) {
      if (!cand[i]) continue;
      const r = (i / n) | 0;
      const c = i % n;
      const g = reg[i];
      cnt.row[r]++; last.row[r] = i;
      cnt.col[c]++; last.col[c] = i;
      cnt.reg[g]++; last.reg[g] = i;
    }
    for (let k = 0; k < n; k++) {
      if (!rowDone[k] && cnt.row[k] === 0) failed = true;
      if (!colDone[k] && cnt.col[k] === 0) failed = true;
      if (!regDone[k] && cnt.reg[k] === 0) failed = true;
    }
    if (failed) return false;
    for (let k = 0; k < n; k++) {
      let cell = -1;
      if (!rowDone[k] && cnt.row[k] === 1) cell = last.row[k];
      else if (!colDone[k] && cnt.col[k] === 1) cell = last.col[k];
      else if (!regDone[k] && cnt.reg[k] === 1) cell = last.reg[k];
      if (cell >= 0) {
        steps.push({ technique: 2 });
        place(cell);
        return true;
      }
    }
    return false;
  };

  // Enumerates subsets of size k of `items`, pruning when the union of masks exceeds k bits.
  const forEachConfined = (items, masks, k, fn) => {
    const chosen = [];
    const rec = (start, union) => {
      if (popcount(union) > k) return false;
      if (chosen.length === k) return popcount(union) === k ? fn(chosen, union) : false;
      for (let t = start; t < items.length; t++) {
        chosen.push(items[t]);
        if (rec(t + 1, union | masks[items[t]])) return true;
        chosen.pop();
      }
      return false;
    };
    return rec(0, 0);
  };

  // T3 (k=1) and T4 (k=2..4): k regions confined to k lines, and k lines confined to k regions.
  const confinement = (k) => {
    const { regRows, regCols, rowRegs, colRegs } = buildMasks();
    const undoneRegs = [];
    const undoneRows = [];
    const undoneCols = [];
    for (let k2 = 0; k2 < n; k2++) {
      if (!regDone[k2]) undoneRegs.push(k2);
      if (!rowDone[k2]) undoneRows.push(k2);
      if (!colDone[k2]) undoneCols.push(k2);
    }
    if (k >= undoneRegs.length) return false;
    const tech = k === 1 ? 3 : 4;
    const apply = (test) => {
      let any = false;
      for (let i = 0; i < N; i++) if (cand[i] && test(i)) any = eliminate(i) || any;
      if (any) steps.push({ technique: tech });
      return any;
    };
    // regions -> rows / columns
    for (const [masks, undone, lineOf] of [
      [regRows, undoneRows, (i) => (i / n) | 0],
      [regCols, undoneCols, (i) => i % n],
    ]) {
      void undone;
      const hit = forEachConfined(undoneRegs, masks, k, (set, union) => {
        const inSet = new Set(set);
        return apply((i) => ((union >> lineOf(i)) & 1) === 1 && !inSet.has(reg[i]));
      });
      if (hit) return true;
    }
    // rows / columns -> regions
    for (const [masks, undone, lineOf] of [
      [rowRegs, undoneRows, (i) => (i / n) | 0],
      [colRegs, undoneCols, (i) => i % n],
    ]) {
      const hit = forEachConfined(undone, masks, k, (set, union) => {
        const inSet = new Set(set);
        return apply((i) => ((union >> reg[i]) & 1) === 1 && !inSet.has(lineOf(i)));
      });
      if (hit) return true;
    }
    return false;
  };

  // T5: eliminate cells whose cat would leave a line or region with no candidates.
  const lookahead = () => {
    const killed = new Uint8Array(N);
    const rowCells = [], colCells = [], regCells = [];
    for (let k = 0; k < n; k++) { rowCells.push([]); colCells.push([]); regCells.push([]); }
    for (let i = 0; i < N; i++) {
      if (!cand[i]) continue;
      rowCells[(i / n) | 0].push(i);
      colCells[i % n].push(i);
      regCells[reg[i]].push(i);
    }
    const wiped = (cells, gone) => cells.length > 0 && cells.every((j) => gone[j]);
    let any = false;
    const gone = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!cand[i]) continue;
      const r = (i / n) | 0;
      const c = i % n;
      const g = reg[i];
      gone.fill(0);
      for (const j of rowCells[r]) gone[j] = 1;
      for (const j of colCells[c]) gone[j] = 1;
      for (const j of regCells[g]) gone[j] = 1;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < n && cc >= 0 && cc < n) gone[rr * n + cc] = 1;
        }
      }
      let dead = false;
      for (let k = 0; k < n && !dead; k++) {
        if (k !== r && !rowDone[k] && wiped(rowCells[k], gone)) dead = true;
        else if (k !== c && !colDone[k] && wiped(colCells[k], gone)) dead = true;
        else if (k !== g && !regDone[k] && wiped(regCells[k], gone)) dead = true;
      }
      if (dead) killed[i] = 1;
    }
    if (rnd) {
      const dead = [];
      let open = 0;
      for (let i = 0; i < N; i++) { open += cand[i]; if (killed[i]) dead.push(i); }
      if (!dead.length) return false;
      eliminate(dead[(rnd() * dead.length) | 0]);
      steps.push({ technique: 5, dead: dead.length, open });
      return true;
    }
    for (let i = 0; i < N; i++) {
      if (killed[i]) {
        eliminate(i);
        steps.push({ technique: 5 });
        any = true;
      }
    }
    return any;
  };

  while (placed < n && !failed) {
    if (singles()) continue;
    if (failed) break;
    if (confinement(1)) continue;
    let progressed = false;
    for (let k = 2; k <= 4 && !progressed; k++) progressed = confinement(k);
    if (progressed) continue;
    if (lookahead()) continue;
    break;
  }
  const solved = placed === n && !failed;
  let maxTechnique = 0;
  for (const s of steps) if (s.technique > maxTechnique) maxTechnique = s.technique;
  return { solved, steps, maxTechnique };
}

const BASE = [0, 1, 1.5, 3, 4.5, 6];

/** Difficulty float: hardest technique dominates, repeated expensive steps add to it. */
export function grade(result) {
  const counts = [0, 0, 0, 0, 0, 0];
  for (const s of result.steps) counts[s.technique]++;
  let g = BASE[result.maxTechnique] || 0;
  g += 0.05 * counts[3] + 0.12 * counts[4] + 0.3 * counts[5];
  return g;
}

/**
 * What a board asks of a person, which `grade` misses: it adds up every cell one look rules out, so a look that gives ten cells away
 * counts as ten hard steps. Here cells go one at a time and a look costs what it takes to find it (open cells / cells that would do),
 * averaged over a few seeded games. { score, looks }: score 1 is about one look, a pair or trio (T4) half of it, a T3 a tenth.
 */
export function humanEffort(n, regions, games = 10) {
  let seed = 1;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x80000000; };
  let score = 0;
  let looks = 0;
  for (let k = 0; k < games; k++) {
    for (const s of logicalSolve(n, regions, rnd).steps) {
      if (s.technique === 5) { looks++; score += 0.2 * (s.open / s.dead); } else if (s.technique === 4) score += 0.5; else if (s.technique === 3) score += 0.1;
    }
  }
  return { score: Math.round((score / games) * 100) / 100, looks: Math.round((looks / games) * 100) / 100 };
}
