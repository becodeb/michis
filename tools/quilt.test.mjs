// The quilt look (public/js/quilt.js) must say which region a tile is as clearly as the plain board: a print is always closer to its
// own colour than to any other, and every line between two regions is a seam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FABRICS, difference, regionColours } from '../public/js/palette.js';
import { INK_HEX, quiltMarkup, threads } from '../public/js/quilt.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const over = (base, top, a) => `#${rgb(base).map((v, k) => Math.round(v * (1 - a) + rgb(top)[k] * a).toString(16).padStart(2, '0')).join('')}`;

test('the darkest and the lightest thread of a print stay clearly nearer to their own colour than to any other', () => {
  for (const n of [5, 7, 9, 10]) {
    const { dark, light } = threads(n);
    for (const theme of ['#f1f4fb', '#1c1a2b']) {
      const seen = FABRICS.map((c) => (theme === '#1c1a2b' ? over(c, theme, 0.08) : c));
      for (const [i, c] of seen.entries()) {
        for (const thread of [over(c, INK_HEX, dark), over(c, '#ffffff', light)]) {
          const own = difference(c, thread);
          const other = Math.min(...seen.filter((_, j) => j !== i).map((o) => difference(o, thread)));
          assert.ok(own < 6.5 && own * 1.3 < other, `${FABRICS[i]} at ${n}: ${own.toFixed(1)} from its own, ${other.toFixed(1)} from the nearest`);
        }
      }
    }
  }
});

test('the picture has every region in its own colour variable and a seam between different ones only', () => {
  const n = 5;
  const reg = [0, 0, 1, 1, 1, 0, 0, 1, 2, 2, 3, 3, 3, 2, 2, 3, 4, 4, 4, 2, 4, 4, 4, 4, 2];
  const svg = quiltMarkup(n, reg, regionColours('t', reg, n), 60, 4);
  for (let k = 0; k < n; k++) assert.ok(svg.includes(`var(--c${k})`));
  let borders = 0;
  for (let i = 0; i < 25; i++) { if (i % 5 < 4 && reg[i] !== reg[i + 1]) borders++; if (i < 20 && reg[i] !== reg[i + 5]) borders++; }
  const groove = svg.match(/<path d="([^"]*)"[^>]*stroke-linecap="square"/)[1];
  assert.equal(groove.match(/M/g).length, borders);
});

test('two pictures on one page never share an id', () => {
  const ids = () => [...quiltMarkup(1, [0], [FABRICS[0]], 40, 2).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const [a, b] = [ids(), ids()];
  assert.ok(a.length && !a.some((id) => b.includes(id)));
});
