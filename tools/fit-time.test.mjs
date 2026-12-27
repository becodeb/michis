import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fit, predict, crossValidate, byBand, asTime, trimmed } from './fit-time.mjs';

// synthetic times from a known formula with a little noise and one wild row
function synth(count, seed = 7) {
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: count }, (_, i) => {
    const f = [Math.floor(rnd() * 4) - 1, Math.sqrt(rnd() * 8), Math.sqrt(rnd() * 20)];
    const source = i % 3 ? 'history' : 'live';
    const y = (source === 'live' ? 3.4 : 3.7) + 0.2 * f[0] + 0.5 * f[1] + 0.2 * f[2] + (rnd() - 0.5) * 0.1;
    return { source, f, y: i === 5 ? y + 3 : y, w: source === 'live' ? 2 : 1 };
  });
}

test('fit finds the slopes and one offset per source, whatever one wild time says', () => {
  const rows = synth(200);
  const m = fit(rows);
  assert.ok(Math.abs(m.slope[0] - 0.2) < 0.03, `${m.slope}`);
  assert.ok(Math.abs(m.slope[1] - 0.5) < 0.04, `${m.slope}`);
  assert.ok(Math.abs(m.slope[2] - 0.2) < 0.03, `${m.slope}`);
  assert.ok(Math.abs(m.offset.history - 3.7) < 0.08 && Math.abs(m.offset.live - 3.4) < 0.08, JSON.stringify(m.offset));
  assert.ok(Math.abs(predict(m, [0, 2, 3], 'live') - (3.4 + 1 + 0.6)) < 0.1);
  const t = asTime(m, rows);
  assert.ok(t.base > 3.4 && t.base < 3.7);
});

test('cross validation is deterministic and small on data the model can explain', () => {
  const rows = synth(150);
  const model = (train) => { const m = fit(train); return (r) => predict(m, r.f, r.source); };
  const a = crossValidate(rows, model, 2);
  assert.equal(a, crossValidate(rows, model, 2));
  assert.ok(a < 0.12, `${a}`);
});

test('byBand groups by expected seconds and takes the median of real over expected', () => {
  const rows = [{ expected: 50, seconds: 100 }, { expected: 59, seconds: 59 }, { expected: 60, seconds: 90 }, { expected: 500, seconds: 250 }];
  const b = byBand(rows);
  assert.deepEqual(b.map((x) => x.n), [2, 1, 0, 0, 0, 1]);
  assert.equal(b[0].ratio, 1.5);
  assert.equal(b[2].ratio, null);
  assert.equal(b[5].ratio, 0.5);
});

test('a phone left on is not thinking: only what a wait has over 120 s comes off', () => {
  assert.equal(trimmed([5000, null, 130000, 600000]), 10000 + 480000);
  assert.equal(trimmed(null), 0);
});
