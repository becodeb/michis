import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  progress, meowSemis, meowGain, noteSemis, layers, plan, ACE, MEOW_JITTER, MEOW_LOW, MEOW_HIGH,
  sparkleCount, punchScale, hapticFor, WIN_HAPTIC, CLASH_HAPTIC,
} from '../public/js/streak.js';

const sizes = [4, 5, 6, 7, 8, 9, 10, 11, 12];
const ks = (n) => Array.from({ length: n }, (_, i) => i + 1);
const rising = (a) => a.every((v, i) => i === 0 || v > a[i - 1]);

test('progress runs 0..1 and is clamped', () => {
  for (const n of sizes) {
    assert.equal(progress(1, n), 0);
    assert.equal(progress(n, n), 1);
    assert.equal(progress(n + 3, n), 1);
    assert.equal(progress(0, n), 0);
  }
});

test('the meow rises strictly with every cat, even with the worst jitter', () => {
  for (const n of sizes) {
    const rate = ks(n).map((k) => 2 ** (meowSemis(progress(k, n)) / 12));
    assert.ok(rising(rate), `n=${n}`);
    const worstPrev = rate.map((r) => r * (1 + MEOW_JITTER));
    const worstNext = rate.map((r) => r * (1 - MEOW_JITTER));
    for (let i = 1; i < n; i++) assert.ok(worstNext[i] > worstPrev[i - 1], `n=${n} cat ${i + 1} could sound lower`);
    assert.equal(meowSemis(0), MEOW_LOW);
    assert.equal(meowSemis(1), MEOW_HIGH);
  }
  assert.ok(MEOW_JITTER <= 0.005);
});

test('the meow gets louder by about 2 dB', () => {
  assert.equal(meowGain(0), 1);
  assert.ok(Math.abs(20 * Math.log10(meowGain(1)) - 2) < 1e-9);
});

test('mallet notes: none for the first cat, strictly rising, pentatonic, the last on the tonic', () => {
  const penta = new Set([0, 2, 4, 7, 9]); // G A B D E over the tonic
  for (const n of sizes) {
    assert.equal(noteSemis(1, n), null);
    const notes = ks(n).slice(1).map((k) => noteSemis(k, n));
    assert.ok(rising(notes), `n=${n}: ${notes}`);
    assert.equal(notes.at(-1), 0, 'the last cat plays the tonic G');
    for (const s of notes) assert.ok(penta.has(((s % 12) + 12) % 12), `${s} is not in G major pentatonic`);
  }
});

test('layers enter later and only grow', () => {
  const ps = Array.from({ length: 101 }, (_, i) => i / 100);
  for (const key of Object.keys(layers(0))) {
    const v = ps.map((p) => layers(p)[key]);
    assert.ok(v.every((x, i) => i === 0 || x >= v[i - 1] - 1e-12), key);
  }
  assert.equal(layers(0.44).octave, 0);
  assert.ok(layers(0.45).octave > 0);
  assert.equal(layers(0.59).boom, 0);
  assert.ok(layers(0.6).boom > 0);
  assert.equal(layers(0).reverb, 0);
  assert.ok(layers(1).reverb > 0.5);
  assert.ok(layers(1).boom < ACE.boom, 'the ace boom is the full one');
});

test('a cat in conflict is a plain low meow without layers', () => {
  const bad = plan(5, 6, true);
  assert.equal(bad.p, 0);
  assert.equal(bad.semis, MEOW_LOW);
  assert.equal(bad.note, null);
  assert.equal(bad.layers, null);
  assert.equal(plan(1, 6).p, 0);
  // no k/n (settings, collection): plain too
  const bare = plan();
  assert.equal(bare.layers, null);
  assert.equal(bare.note, null);
  // a normal cat does escalate
  const last = plan(6, 6);
  assert.equal(last.p, 1);
  assert.equal(last.note, 0);
  assert.ok(last.layers.boom > 0);
});

test('the ace chord is the tonic major chord and its meow stack stays warm', () => {
  assert.ok(MEOW_HIGH <= 4, 'the last cat is at most +4 semitones (+7 sounded shrill)');
  assert.deepEqual(ACE.chord, [0, 4, 7, 12]);
  for (const c of ACE.stack) {
    assert.ok(c.semis < 0, 'the ace stack only adds copies below the last meow');
    assert.ok(MEOW_HIGH + c.semis <= MEOW_HIGH);
    assert.ok(c.gain < 1);
    assert.ok(c.delay >= 0.02 && c.delay <= 0.04);
  }
});

test('visuals and vibration escalate', () => {
  assert.equal(sparkleCount(0), 0);
  assert.equal(sparkleCount(1), 14);
  assert.ok(Math.abs(punchScale(0) - 1.004) < 1e-9 && Math.abs(punchScale(1) - 1.018) < 1e-9);
  // taps, not a notification buzz: no pulse over 55 ms, the cat a double knock that firms up, the last cat a triple knock
  const pulses = (pat) => (Array.isArray(pat) ? pat.filter((_, k) => k % 2 === 0) : [pat]);
  for (const pat of [hapticFor(0), hapticFor(0.5), hapticFor(1), WIN_HAPTIC, CLASH_HAPTIC]) assert.ok(pulses(pat).every((d) => d >= 12 && d <= 55), String(pat));
  assert.equal(pulses(hapticFor(0)).length, 2);
  assert.equal(pulses(hapticFor(1)).length, 3);
  assert.deepEqual(hapticFor(0), [28, 40, 34], 'the first cat is the plain double knock');
  assert.ok(Math.max(...pulses(hapticFor(1))) >= Math.max(...pulses(hapticFor(0))));
});
