// Who is home today. Pure.
const MOST = 7; // more would crowd the room, and a mid phone

/** The chosen cat always, first; the others change from visit to visit. */
export function guests(unlocked, chosen, random = Math.random) {
  const others = unlocked.filter((id) => id !== chosen).map((id) => [random(), id]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  return [chosen, ...others].slice(0, MOST);
}
