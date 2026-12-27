// The best time anybody made on a board, as the win sheet of a normal level tells it (owner 2026-12-27). Pure: no DOM, no network.
// The answer of GET /api/plays/best is { others, best }: how many other installs finished this board, and the fastest clean first win
// among them (ms, or null when every one of them used a hint).

/** A time of the clock that may stand as a record: the first win on the level, no hint, and the clock never sent back to 0:00 by Borrar. */
export const validTry = ({ first, hints, cleared }) => !!first && hints === 0 && !cleared;

/**
 * What the sheet says: one of
 *   { kind: 'first' }            nobody else has finished this board and this is my first win (hints or not)
 *   { kind: 'fastest' }          a valid try, faster than the best of the others
 *   { kind: 'best', best }       the best of the others, as a plain line
 *   null                         nothing: no answer, nothing to compare, or what I did before was already faster than all of them
 * `answer` is { others, best } (anything else, or null, means it never came). `mine` is my own best time before this win (null on a first win).
 */
export function bestTimeNote({ answer, ms, hints, first, cleared, mine = null }) {
  if (!answer || !Number.isInteger(answer.others) || answer.others < 0) return null;
  if (answer.others === 0) return first ? { kind: 'first' } : null;
  const best = answer.best;
  if (!Number.isFinite(best) || best <= 0) return null;
  if (validTry({ first, hints, cleared }) && ms < best) return { kind: 'fastest' };
  if (mine !== null && mine < best) return null; // I was already the fastest: nothing to claim, nothing wrong to say
  return { kind: 'best', best };
}
