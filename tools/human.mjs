// How hard a board feels to a person. The first try (T5 looks counted one by one) was wrong and players said so (2026-12-26): level 240,
// marked hard, was easy, and 241, unmarked, much harder. 240 gives a cat away at once and then has many steps, each easy to see; 241
// is an empty 10x10 where the first cat needs three colours that fill three lines. So: take the easiest deduction in sight, price it by
// how hard it is to SEE, and let the worst moments weigh more than the number of steps.
import { regionIndices } from './solver.mjs';

/** Price of "a cat here would leave this group without room", by the open cells of the group (a colour, or a row or column). */
const COLOUR = [0, 0, 0.4, 0.8, 1.5, 2.5, 4, 6];
const LINE = [0, 0, 0.8, 1.4, 2.5, 4, 5.5, 7];
/** k groups that only fit in k others. Colours that fill lines are seen on the board; lines that hold only some colours have to be counted. */
const SETS = { 2: [1.5, 2.5], 3: [3.5, 5], 4: [6, 8] };
const EMPTY_BOARD = 1.3; // everything is harder to see before the first cat

/** { score, worst, opening }: the whole board, its hardest step, and the hardest one before the first cat. */
export function humanEffort(n, regions) {
  const N = n * n;
  const reg = regionIndices(n, regions);
  const row = (i) => (i / n) | 0;
  const col = (i) => i % n;
  const of = [(i) => reg[i], row, col]; // the three ways to group cells: colour, row, column
  const sees = (i, j) => i !== j && (reg[i] === reg[j] || row(i) === row(j) || col(i) === col(j) || (Math.abs(row(i) - row(j)) <= 1 && Math.abs(col(i) - col(j)) <= 1));
  const open = new Uint8Array(N).fill(1);
  const done = of.map(() => new Uint8Array(n));
  const costs = [];
  let opening = 0;
  for (let cats = 0; cats < n;) {
    const cells = of.map(() => Array.from({ length: n }, () => []));
    for (let i = 0; i < N; i++) if (open[i]) of.forEach((f, g) => cells[g][f(i)].push(i));
    const left = done.map((d) => [...d.keys()].filter((k) => !d[k]));
    if (left.some((ks, g) => ks.some((k) => !cells[g][k].length))) return null;
    let single = -1;
    for (let g = 0; g < 3 && single < 0; g++) for (const k of left[g]) if (cells[g][k].length === 1) { single = cells[g][k][0]; break; }
    if (single >= 0) {
      of.forEach((f, g) => { done[g][f(single)] = 1; });
      for (let j = 0; j < N; j++) if (j === single || sees(single, j)) open[j] = 0;
      cats++;
      continue;
    }
    let best = null;
    const offer = (cost, gone) => { if ((!best || cost < best.cost) && gone().length) best = { cost, gone: gone() }; };
    for (let g = 0; g < 3; g++) {
      for (const k of left[g]) {
        const group = cells[g][k];
        const inOne = of.some((f, o) => o !== g && group.every((i) => f(i) === f(group[0]))); // a colour inside one line, or a line of one colour
        const cost = inOne ? (g === 0 ? 0.2 + 0.05 * group.length : 0.8) : (g === 0 ? COLOUR : LINE)[Math.min(7, group.length)];
        offer(cost, () => { const out = []; for (let i = 0; i < N; i++) if (open[i] && of[g](i) !== k && group.every((j) => sees(i, j))) out.push(i); return out; });
      }
    }
    for (const [a, b] of [[0, 1], [0, 2], [1, 0], [2, 0]]) {
      const homes = new Map(left[a].map((k) => [k, cells[a][k].reduce((m, i) => m | (1 << of[b](i)), 0)]));
      const pick = (from, chosen, union, size) => {
        let bits = 0;
        for (let u = union; u; u &= u - 1) bits++;
        if (bits > size) return;
        if (chosen.length === size) {
          if (bits !== size) return;
          const crowd = chosen.reduce((s, k) => s + cells[a][k].length, 0);
          offer(SETS[size][a === 0 ? 0 : 1] + 0.05 * crowd, () => { const out = []; for (let i = 0; i < N; i++) if (open[i] && (union >> of[b](i)) & 1 && !chosen.includes(of[a](i))) out.push(i); return out; });
          return;
        }
        for (let t = from; t < left[a].length; t++) pick(t + 1, [...chosen, left[a][t]], union | homes.get(left[a][t]), size);
      };
      for (const size of [2, 3, 4]) if (size < left[a].length && (!best || best.cost > SETS[size][a === 0 ? 0 : 1])) pick(0, [], 0, size);
    }
    if (!best) return null;
    const cost = best.cost * (cats ? 1 : EMPTY_BOARD);
    costs.push(cost);
    if (!cats) opening = Math.max(opening, cost);
    for (const i of best.gone) open[i] = 0;
  }
  const round = (x) => Math.round(x * 100) / 100;
  return { score: round(Math.sqrt(costs.reduce((s, c) => s + c * c, 0)) + 0.05 * costs.reduce((s, c) => s + c, 0)), worst: round(Math.max(0, ...costs)), opening: round(opening) };
}
