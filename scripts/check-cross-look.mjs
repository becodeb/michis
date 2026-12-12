// A settled cross (one element with the shadow and strokes baked into one picture) must look like the layered drawing it replaces
// (the animated boxes, kept for the hint ghost): same variants, same cell, rendered side by side at DPR 2 and 3, light and dark,
// compared pixel by pixel in the page (on 100 px cells: the layered boxes snap to whole device pixels, which on odd cell sizes
// moves their edges by a fraction of a pixel that the baked picture does not have). Also writes shots/t27-cross-*.png (old | new, enlarged) to look at.
// Usage: BASE=http://localhost:3122 NODE_PATH=/tmp/pw/node_modules node scripts/check-cross-look.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium, BASE } from './lib.mjs';

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
let bad = 0;
mkdirSync('shots', { recursive: true });
for (const dpr of [2, 3]) for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: dpr, colorScheme: theme, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
  await page.goto(`${BASE}/#/home`); await page.waitForSelector('button');
  await page.evaluate(async () => {
    const m = await import(V('/js/board.js'));
    m.warmCrosses();
    document.body.innerHTML = '';
    document.body.style.cssText = 'margin:0;background:var(--bg)';
    const wrap = document.createElement('div');
    wrap.id = 'lab';
    wrap.style.cssText = 'display:grid;grid-template-columns:repeat(8,100px);gap:6px;padding:8px;width:max-content';
    const bgs = ['#EBC35A', '#F6AECB', '#79BCEB', '#A9D99A'];
    for (const mode of ['old', 'new']) for (const auto of [false, true]) for (let v = 0; v < 8; v++) {
      const i = Array.from({ length: 400 }, (_, k) => k).find((k) => { const x = m.settledX(k, false); return x.className.includes(` v${v} `) && !x.dataset.used; });
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.cssText = `position:relative;width:100px;height:100px;border-radius:14px;background:${bgs[(v + (auto ? 1 : 0)) % 4]};--cell:100px`;
      cell.append(mode === 'old' ? m.stitchSvg(i, auto, true, false) : m.settledX(i, auto));
      wrap.append(cell);
    }
    document.body.append(wrap);
  });
  await page.waitForTimeout(600);
  const grid = await page.locator('#lab').screenshot();
  const info = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const px = (gx, gy, w, h) => x.getImageData(gx, gy, w, h).data;
    const d = img.width / document.getElementById('lab').getBoundingClientRect().width; // device px per css px
    const cells = [...document.querySelectorAll('#lab .cell')].map((e) => { const r = e.getBoundingClientRect(), g = document.getElementById('lab').getBoundingClientRect(); return [Math.round((r.left - g.left) * d), Math.round((r.top - g.top) * d), Math.round(r.width * d)]; });
    const res = [];
    for (let k = 0; k < 16; k++) { // old ones are cells 0-15, the new ones 16-31, same order
      const [ox, oy, w] = cells[k], [nx, ny] = cells[k + 16];
      const a = px(ox, oy, w, w), b = px(nx, ny, w, w);
      // the layered boxes are snapped to whole device pixels and the baked picture is not: compare at the best of the 3x3 shifts
      let best = null;
      for (let sy = -1; sy <= 1; sy++) for (let sx = -1; sx <= 1; sx++) {
        let sum = 0, max = 0, over = 0, count = 0;
        for (let y = 2; y < w - 2; y++) for (let xx = 2; xx < w - 2; xx++) {
          const p = (y * w + xx) * 4, q = ((y + sy) * w + xx + sx) * 4;
          for (let c = 0; c < 3; c++) { const e = Math.abs(a[p + c] - b[q + c]); sum += e; if (e > max) max = e; if (e > 24) over++; count++; }
        }
        const r = { mean: sum / count, max, over: over / count };
        if (!best || r.mean < best.mean) best = r;
      }
      res.push(best);
    }
    return res;
  }, grid.toString('base64'));
  const worst = info.reduce((a, r) => ({ mean: Math.max(a.mean, r.mean), max: Math.max(a.max, r.max), over: Math.max(a.over, r.over) }), { mean: 0, max: 0, over: 0 });
  // "the same to the eye": what is left is anti-aliasing along the stroke edges (the layered boxes are rotated bitmaps snapped to
  // device pixels, the baked picture is vector), about 1.5/255 of mean error and 1.5% of samples off by more than 24; a missing
  // shadow, a wrong angle or a wrong colour would be several times that
  const ok = worst.mean < 2.5 && worst.over < 0.03;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  settled == layered at DPR ${dpr}, ${theme}: worst mean diff ${worst.mean.toFixed(2)}/255 (best 1 px shift), worst max ${worst.max}, worst share of samples off by >24: ${(worst.over * 100).toFixed(2)}%`);
  writeFileSync(`shots/t27-cross-dpr${dpr}-${theme}.png`, grid);
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
