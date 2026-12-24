// The rules of the small games around the game: things touched in an order, a cat stroked the right way, four crosses in the corners,
// a lock with wheels.
// Pure functions, no DOM.

/** Taps that only count when they come in this order; a wrong one starts over (and counts itself when it is the first). */
export function inOrder(order) {
  let at = 0;
  return (id) => {
    at = id === order[at] ? at + 1 : id === order[0] ? 1 : 0;
    const step = at;
    if (at === order.length) at = 0;
    return { step, done: step === order.length };
  };
}

/**
 * A hand going slowly from side to side: give it every position (px, ms) and it says how many passes there have been so far. A pass
 * is `span` px one way after having gone the other way; one quicker than `slow` ms, or a pause longer than `rest`, starts over.
 */
export function strokes({ span = 44, slow = 110, rest = 1500 } = {}) {
  let n = 0; let dir = 0; let from = null; let end = 0; let since = 0; let at = 0; let counted = false;
  return (x, t) => {
    if (from === null || t - at > rest) { n = 0; dir = 0; from = end = x; since = at = t; counted = false; return n; }
    if (!dir) { dir = Math.abs(x - from) > 6 ? Math.sign(x - from) : 0; if (!dir) return n; }
    if ((x - end) * dir > 0) { end = x; at = t; } else if ((end - x) * dir > 8) { from = end; since = at; dir = -dir; end = x; at = t; counted = false; }
    if (!counted && Math.abs(end - from) >= span) { counted = true; n = t - since >= slow ? n + 1 : 0; }
    return n;
  };
}

/** A lock with a wheel per number of `answer`, all at 0. Each turn moves one on by one, round after 9; once it opens it stays like that. */
export function dials(answer) {
  const at = answer.map(() => 0);
  const open = () => at.every((v, i) => v === answer[i]);
  return (i) => {
    if (!open()) at[i] = (at[i] + 1) % 10;
    return { at: [...at], open: open() };
  };
}

/** Are the four corners of the board, and nothing else, crossed by hand (mark 1)? */
export function onlyCorners(n, marks) {
  const corners = [0, n - 1, n * (n - 1), n * n - 1];
  return marks.every((v, i) => v === (corners.includes(i) ? 1 : 0));
}
