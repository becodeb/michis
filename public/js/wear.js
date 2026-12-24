// What the chosen cat can wear: small stickers over the 100 x 100 box of a head (js/art.js), with room round it for what hangs.
// Every head has its chin at y = 91 and its forehead at y = 29, so one drawing fits them all. Never on the cats of a board.

const VIEW = '-10 -10 120 130';
const f = (v) => +v.toFixed(1);
const flower = (x, y, r, petals, heart) => `<g transform="translate(${x} ${y})"><g fill="${petals}">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f(Math.sin((a * Math.PI) / 180) * r * 0.62)}" cy="${f(-Math.cos((a * Math.PI) / 180) * r * 0.62)}" r="${f(r * 0.52)}"/>`).join('')}</g><circle r="${f(r * 0.4)}" fill="${heart}"/></g>`;
const FLOWERS = [[21, 41, 6.6, '#ffd76a', '#c9772c'], [34.5, 33.5, 7.6, '#ff8fb3', '#ffe9a8'], [50, 30, 8.6, '#ff8a70', '#ffe9a8'], [65.5, 33.5, 7.6, '#a99cf0', '#ffe9a8'], [79, 41, 6.6, '#ff8fb3', '#ffe9a8']];
const LEAVES = 'M26 41C23 36 25 32 30 31C31 36 30 40 26 41ZM40 33C39 27 43 24 47 25C46 30 44 33 40 33ZM60 33C61 27 57 24 53 25C54 30 56 33 60 33ZM74 41C77 36 75 32 70 31C69 36 70 40 74 41ZM14 47C11 43 12 38 16 37C18 41 18 45 14 47ZM86 47C89 43 88 38 84 37C82 41 82 45 86 47Z';
const BAND = 'M19 77C26 87 37 91.500 50 91.500C63 91.500 74 87 81 77C84 78.500 86 82 85 86C78 97 65 102.500 50 102.500C35 102.500 22 97 15 86C14 82 16 78.500 19 77Z';
const TAIL = 'M60 94C64 92 71 91 75 92C75 101 77 109 80 116C76 119 69 120 65 119C61 112 60 103 60 94Z';
const LOOPS = 'M50 92C44 83 33 79 27 82C24 86 24 99 27 103C33 106 44 101 50 92ZM50 92C56 83 67 79 73 82C76 86 76 99 73 103C67 106 56 101 50 92Z';

/** `cut`: the outline of the whole, for the white paper round a sticker. `art`: the drawing. `chin`: it is at the neck (hidden from behind, unless it goes `round`). */
export const WEAR = {
  mono: {
    chin: true,
    cut: `${LOOPS}M43 86H57V98H43Z`,
    art: `<path d="${LOOPS}" fill="#d8435f"/><path d="M50 92C44 87 37 84 31 84.500M50 92C44 96 37 100 31 100M50 92C56 87 63 84 69 84.500M50 92C56 96 63 100 69 100" fill="none" stroke="#a52a49" stroke-width="1.800" stroke-linecap="round"/><path d="M29.500 85C32 83 36 83.500 39 85.500M61 85.500C64 83.500 68 83 70.500 85" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.800" stroke-linecap="round"/><rect x="43.500" y="85.500" width="13" height="13" rx="5" fill="#b93050"/><path d="M46.500 89.500V94.500" stroke="#fff" stroke-opacity=".35" stroke-width="1.800" stroke-linecap="round"/>`,
  },
  flores: {
    cut: `${LEAVES}${FLOWERS.map(([x, y, r]) => `M${f(x - r)} ${y}a${r} ${r} 0 1 0 ${f(r * 2)} 0a${r} ${r} 0 1 0 ${f(-r * 2)} 0`).join('')}`,
    art: `<path d="M17 45C27 33 38 29.500 50 29.500C62 29.500 73 33 83 45" fill="none" stroke="#4d8b57" stroke-width="3" stroke-linecap="round"/><path d="${LEAVES}" fill="#62a86c"/>${FLOWERS.map((a) => flower(...a)).join('')}`,
  },
  bufanda: {
    chin: true,
    round: true,
    cut: `${BAND}${TAIL}`,
    art: `<path d="${TAIL}" fill="#2f6ca3"/><path d="M61.500 104.500C66 105.500 72 105 76.500 103.500L78 108.500C73 110.500 67 111 62.800 110Z" fill="#fff3d6"/><path d="M66 119v3.500M70.500 119.500v3.500M75 118.500v3.500M79 116.500l1 3" stroke="#2f6ca3" stroke-width="2.200" stroke-linecap="round"/><path d="${BAND}" fill="#3c80bd"/><path d="M31 87.500L27.500 98.500L34 100.500L37.500 90ZM47 91.500L46.500 102.500H53.500L53 91.500ZM69 87.500L72.500 98.500L66 100.500L62.500 90Z" fill="#fff3d6"/><path d="M17 84C26 95 38 99.500 50 99.500C62 99.500 74 95 83 84" fill="none" stroke="#1f4d78" stroke-opacity=".3" stroke-width="2.400" stroke-linecap="round"/>`,
  },
};

const doc = (attrs, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW}" ${attrs}>${inner}</svg>`;
/** For the cats that are stickers: on white paper, with its soft shadow. */
const sticker = ({ cut, art }) => `<path d="${cut}" transform="translate(1.200 2.400)" fill="#2b1a3c" stroke="#2b1a3c" stroke-width="7" stroke-linejoin="round" opacity=".12"/><path d="${cut}" fill="#fff" stroke="#fff" stroke-width="6.400" stroke-linejoin="round"/>${art}`;
/** For the cats of the house, which have a body and no paper: the drawing alone. */
export const wearDoc = (id) => doc('', WEAR[id].art);

/** Puts `id` on a cat element (js/art.js), instead of what it wore; null takes it off. */
export function dress(cat, id) {
  const old = cat.querySelector(':scope > .wear');
  if ((old ? old.dataset.wear : null) === (id || null)) return cat;
  old?.remove();
  if (id && Object.hasOwn(WEAR, id)) cat.insertAdjacentHTML('beforeend', doc(`class="wear" data-wear="${id}" aria-hidden="true"`, sticker(WEAR[id])));
  return cat;
}
