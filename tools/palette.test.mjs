import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SKINS } from '../public/js/art.js';
import { NAME_COLOURS } from '../public/js/looks.js';
import { FABRICS, difference, differenceDeutan, neighbours, regionColours } from '../public/js/palette.js';

const css = fs.readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));
const mix = (hex, bg, keep) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * keep + parseInt(bg.slice(i, i + 2), 16) * (1 - keep)).toString(16).padStart(2, '0')).join('');
const levels = JSON.parse(fs.readFileSync(new URL('../public/levels/campaign.json', import.meta.url), 'utf8')).levels
  .map((l) => ({ id: l.id, n: l.n, reg: [...l.regions].map((c) => c.charCodeAt(0) - 97) }));

test('any two region colours can be told apart, in both themes as the tiles paint them', () => {
  const themes = [...css.matchAll(/--tile-keep: (\d+)%; --tile-bg: (#[0-9a-f]{6})/g)].map((m) => [m[1] / 100, m[2]]);
  assert.equal(themes.length, 2);
  for (const [keep, bg] of themes) for (const [a, b] of pairs(FABRICS)) assert.ok(difference(mix(a, bg, keep), mix(b, bg, keep)) >= 11, `${a} ${b} at ${keep}`);
});

test('and with deuteranopia', () => {
  for (const [a, b] of pairs(FABRICS)) assert.ok(differenceDeutan(a, b) >= 7, `${a} ${b}`);
});

test('no cat is the colour of a tile, and a white cross shows on all of them', () => {
  for (const s of SKINS) for (const c of FABRICS) assert.ok(difference(s.base, c) >= 6.9, `${s.id} on ${c}`);
  for (const c of FABRICS) assert.ok(difference('#FFFFFF', c) >= 20, c);
});

test('a crossed tile keeps the colour of its region', () => {
  assert.doesNotMatch(css, /\.cell\.mk\b|--tile-crossed/);
});

const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test('every name colour reads on a card and on my own row, in both themes', () => {
  const blocks = css.split('--name-rosa:').length - 1;
  assert.equal(blocks, 2);
  const value = (name) => [...css.matchAll(new RegExp(`--${name}: (#[0-9a-f]{6})`, 'g'))].map((m) => m[1]);
  for (const id of Object.keys(NAME_COLOURS)) {
    const [light, dark] = value(`name-${id}`);
    for (const [c, i] of [[light, 0], [dark, 1]]) for (const bg of ['card', 'hl']) assert.ok(contrast(c, value(bg)[i]) >= 4.5, `${id} on ${bg} ${i}: ${contrast(c, value(bg)[i]).toFixed(2)}`);
  }
});

test('regions that touch', () => {
  assert.deepEqual(neighbours([0, 0, 1, 0, 0, 1, 2, 2, 2], 3).sort(), [[0, 1], [0, 2], [1, 2]]);
});

test('every level gets distinct colours, always the same ones, and the boards do not all look alike', () => {
  const looks = new Set();
  for (const { id, n, reg } of levels) {
    const c = regionColours(id, reg, n);
    assert.equal(new Set(c).size, n);
    assert.deepEqual(c, regionColours(id, reg, n));
    looks.add([...c].sort().join());
    for (const [i, j] of neighbours(reg, n)) assert.ok(difference(c[i], c[j]) >= 12, `${id}: ${c[i]} touches ${c[j]}`);
  }
  assert.ok(looks.size >= 12, `${looks.size} colour sets`);
});
