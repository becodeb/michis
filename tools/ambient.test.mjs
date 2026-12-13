import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultsOf, setOf, X_SETS, WIN_SETS, CAT_SETS } from '../public/js/sound-sets.js';
import { AMBIENTS, AMBIENT_DEFAULTS, RELAX, RAIN, RAIN_SETS, MUSIC_SETS, wanderNext, wanderSemis, softHaptic, ambientId, calm } from '../public/js/ambient.js';

test('two ambients, epic first and by default (the stored setting decides, nothing stored = epic)', () => {
  assert.deepEqual(AMBIENTS.map((a) => a.id), ['epic', 'relax']);
  assert.equal(ambientId(), 'epic');
  assert.equal(calm(), false);
});

test('defaults: epic plays cat G, cross Q (ping-pong) and win A; relax plays cat G, cross I (gota) and win C (music box)', () => {
  assert.deepEqual(AMBIENT_DEFAULTS.epic, { cat: 'g', x: 'q', win: 'a', rain: 'n', music: 'n' });
  assert.deepEqual(AMBIENT_DEFAULTS.relax, { cat: 'g', x: 'i', win: 'c', rain: 'a', music: 'a' });
});

test('the calm cat wanders inside +/-2 semitones and never climbs', () => {
  let i = 1; const seen = new Set();
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let k = 0; k < 5000; k++) {
    i = wanderNext(i, rnd);
    assert.ok(i >= 0 && i < RELAX.wander.length);
    seen.add(wanderSemis(i));
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [-2, 0, 2], 'it uses the three notes');
  assert.ok(RELAX.wander.every((s) => Math.abs(s) <= 2));
  assert.equal(wanderNext(0, () => 0), 0, 'the bottom note stays at the bottom');
  assert.equal(wanderNext(2, () => 0.999), 2, 'and the top one at the top');
});

test('relax effects are softer than epic ones', () => {
  assert.ok(RELAX.catGain < 1 && RELAX.xGain < 1 && RELAX.xShift < 0 && RELAX.winGain < 1);
  assert.ok(RELAX.particles <= 1 / 3 + 1e-9 && RELAX.floatTime > 1 && RELAX.floatRise < 1);
});

test('relax vibration is one short pulse', () => {
  assert.equal(softHaptic([25, 40, 25, 40, 90]), RELAX.singleHaptic);
  assert.equal(softHaptic([18, 25, 30]), RELAX.singleHaptic);
  assert.equal(softHaptic(6), 6);
  assert.equal(softHaptic(12), 12);
  assert.equal(softHaptic(40), RELAX.singleHaptic);
});

test('the rain loop is 30 s with a pad on both sides and fades in over 2 s', () => {
  assert.equal(RAIN.loop, undefined, 'the loop length belongs to the set');
  assert.ok(RAIN_SETS.every((s) => s.loop === 30), 'rain loops are 30 s');
  assert.ok(RAIN.pad > 0.1 && RAIN.fade === 2);
  assert.equal(RAIN.file, undefined, 'the file belongs to the chosen set');
});

test('RAIN_SETS: three files with drops plus "Sin fondo"; Relax plays A, Épico none', () => {
  assert.deepEqual(RAIN_SETS.map((s) => s.id), ['a', 'b', 'c', 'n']);
  for (const s of RAIN_SETS) assert.ok(s.name && s.note && 'file' in s, s.id);
  assert.deepEqual(RAIN_SETS.filter((s) => s.file).map((s) => s.file), ['ambient/rain-a.mp3', 'ambient/rain-b.mp3', 'ambient/rain-c.mp3']);
  assert.equal(RAIN_SETS.find((s) => s.id === 'n').file, null);
  assert.equal(AMBIENT_DEFAULTS.relax.rain, 'a');
  assert.equal(AMBIENT_DEFAULTS.epic.rain, 'n');
});

test('MUSIC_SETS: three 60 s melodies plus "Sin música"; Relax plays A, Épico none', () => {
  assert.deepEqual(MUSIC_SETS.map((s) => s.id), ['a', 'b', 'c', 'n']);
  assert.deepEqual(MUSIC_SETS.map((s) => s.name), ['Piano suave', 'Caja de música', 'Kalimba', 'Sin música']);
  for (const s of MUSIC_SETS) assert.ok(s.note && s.loop === 60 && 'file' in s, s.id);
  assert.deepEqual(MUSIC_SETS.filter((s) => s.file).map((s) => s.file), ['ambient/music-a.mp3', 'ambient/music-b.mp3', 'ambient/music-c.mp3']);
  assert.equal(MUSIC_SETS.find((s) => s.id === 'n').file, null);
  assert.equal(AMBIENT_DEFAULTS.relax.music, 'a');
  assert.equal(AMBIENT_DEFAULTS.epic.music, 'n');
  assert.equal(AMBIENTS.find((a) => a.id === 'relax').note, 'Música suave y lluvia de fondo');
});

test('sound-sets follows the ambient: every default exists, an unknown ambient is epic', () => {
  for (const amb of ['epic', 'relax']) {
    const d = defaultsOf(amb);
    assert.equal(d, AMBIENT_DEFAULTS[amb]);
    assert.ok(CAT_SETS.some((s) => s.id === d.cat) && X_SETS.some((s) => s.id === d.x) && WIN_SETS.some((s) => s.id === d.win), amb);
  }
  assert.equal(defaultsOf('nope'), AMBIENT_DEFAULTS.epic);
  assert.equal(setOf('x', 'zzz').id, 'q', 'an unknown cross id falls back to the epic default here (nothing stored = epic)');
  assert.equal(setOf('win', 'a').name, 'Marimba');
});
