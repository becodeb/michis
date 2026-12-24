// The colours of the regions. Which colour a tile has is part of the puzzle, so they are chosen to be told apart (open, crossed,
// in both themes and with the common colour blindness), to stay away from every cat's fur and to be deep enough for the white crosses.
// tools/palette.test.mjs keeps the floors.

export const FABRICS = ['#F5CB38', '#F99FDD', '#6DBBEB', '#62B896', '#8A85E5', '#F77F6F', '#3195A6', '#C9617F', '#C4BAA2', '#97DE78'];

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linear = (hex) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
/** Linear RGB to OKLab, where a distance means about the same difference to the eye anywhere. */
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Linear RGB as seen with deuteranopia (Machado 2009). */
const deutan = ([r, g, b]) => [0.367322 * r + 0.860646 * g - 0.227968 * b, 0.280085 * r + 0.672501 * g + 0.047413 * b, -0.01182 * r + 0.04294 * g + 0.968881 * b].map((v) => Math.min(1, Math.max(0, v)));
const gap = (a, b) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** How different two colours look (OKLab distance x 100: under 8 they get confused on a small tile). */
export const difference = (a, b) => gap(oklab(linear(a)), oklab(linear(b)));
export const differenceDeutan = (a, b) => gap(oklab(deutan(linear(a))), oklab(deutan(linear(b))));

const APART = FABRICS.map((a) => FABRICS.map((b) => Math.min(difference(a, b), 1.6 * differenceDeutan(a, b))));
const TRIES = 80;
const hash = (i, k) => { let x = (i + 1) * 374761393 + k * 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

/** The pairs of regions that touch by a side. */
export function neighbours(reg, n) {
  const seen = new Set();
  for (let i = 0; i < n * n; i++) {
    if (i % n < n - 1 && reg[i] !== reg[i + 1]) seen.add(Math.min(reg[i], reg[i + 1]) * n + Math.max(reg[i], reg[i + 1]));
    if (i + n < n * n && reg[i] !== reg[i + n]) seen.add(Math.min(reg[i], reg[i + n]) * n + Math.max(reg[i], reg[i + n]));
  }
  return [...seen].map((p) => [Math.floor(p / n), p % n]);
}

/** One colour per region: of a few shuffles fixed by the level's id, the one whose closest colours are furthest apart, above all between regions that touch. */
export function regionColours(id, reg, n) {
  const seed = [...id].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const touching = neighbours(reg, n);
  let best = null; let top = -1;
  for (let t = 0; t < TRIES; t++) {
    const pick = FABRICS.map((_, i) => [hash(i, (seed + t * 7919) >>> 0), i]).sort((a, b) => a[0] - b[0]).slice(0, n).map((p) => p[1]);
    let any = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) any = Math.min(any, APART[pick[i]][pick[j]]);
    let near = Infinity;
    for (const [i, j] of touching) near = Math.min(near, APART[pick[i]][pick[j]]);
    if (any + near > top) { top = any + near; best = pick; }
  }
  return best.map((i) => FABRICS[i]);
}
