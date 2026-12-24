// The looks somebody can come across while playing: what they are, where each one goes and what is kept of them. Pure data and
// functions, no DOM: storage.js keeps the state, and server.js reads the list of name colours from here.
// Only looks: nothing in this file may ever change a level, a time, a hint or a ranking.

/** `slot`: where it goes. `line`: what home says the first time, once. */
export const LOOKS = {
  colcha: { slot: 'board', name: 'Colcha', line: 'Encontraste una colcha para el tablero' },
  mono: { slot: 'wear', name: 'Moño', line: 'Encontraste un moño' },
  flores: { slot: 'wear', name: 'Flores', line: 'Encontraste una coronita de flores' },
  bufanda: { slot: 'wear', name: 'Bufanda', line: 'Encontraste una bufanda' },
  color: { slot: 'name', name: 'Color', line: 'Encontraste colores para tu nombre' },
  peces: { slot: 'party', name: 'Pececitos', line: 'Encontraste confeti de pececitos' },
};

/** The colours a name can have, id -> label. The colours themselves are `--name-<id>` in styles.css, one per theme. */
export const NAME_COLOURS = { rosa: 'Rosa', violeta: 'Violeta', azul: 'Azul', verde: 'Verde', naranja: 'Naranja' };
export const isNameColour = (id) => typeof id === 'string' && Object.hasOwn(NAME_COLOURS, id);

export const SLOTS = ['board', 'wear', 'name', 'party'];
const known = (id) => typeof id === 'string' && Object.hasOwn(LOOKS, id);

/** Can `value` go in `slot`, with these looks found? Nothing (null) always can. */
export function allowed(found, slot, value) {
  if (value === null) return true;
  if (slot === 'name') return found.includes('color') && isNameColour(value);
  return known(value) && LOOKS[value].slot === slot && found.includes(value);
}

/** A stored state made whole: whatever is missing, broken or not found yet becomes nothing. Ids of a newer version stay in `found`. */
export function cleanLooks(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((id) => typeof id === 'string'))] : []);
  const found = ids(src.found);
  const out = { found, news: ids(src.news).filter((id) => known(id) && found.includes(id)) };
  for (const slot of SLOTS) out[slot] = src[slot] !== undefined && allowed(found, slot, src[slot]) ? src[slot] : null;
  return out;
}

/** The state after coming across `id`: it is put on right away, and home has something to say. The same state when it was known. */
export function discover(looks, id) {
  if (!known(id) || looks.found.includes(id)) return looks;
  const { slot } = LOOKS[id];
  return { ...looks, found: [...looks.found, id], news: [...looks.news, id], [slot]: slot === 'name' ? Object.keys(NAME_COLOURS)[0] : id };
}

/** The state after choosing what goes in a slot (null: nothing). The same state when that cannot be. */
export const choose = (looks, slot, value) => (SLOTS.includes(slot) && allowed(looks.found, slot, value) ? { ...looks, [slot]: value } : looks);

/** What can be chosen for a slot, in the order of the list: only what was found, so nothing tells that there is more. */
export function choices(looks, slot) {
  if (slot === 'name') return looks.found.includes('color') ? Object.keys(NAME_COLOURS) : [];
  return Object.keys(LOOKS).filter((id) => LOOKS[id].slot === slot && looks.found.includes(id));
}
