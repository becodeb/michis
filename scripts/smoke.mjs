// Smoke test: home, level 1, drag stitch, undo, solve by tapping, win sheet, persistence.
// Run: NODE_PATH=/tmp/pw/node_modules node scripts/smoke.mjs   (server on :3000, or BASE=...)
import { launch, BASE, cellCenter, tapCell } from './lib.mjs';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const { browser, page, errors } = await launch();
try {
  await page.goto(BASE + '/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.home .wordmark');
  check('home renders without console errors', errors.length === 0, errors.join(' | '));

  await page.click('text=Jugar nivel 1');
  await page.waitForSelector('.board .cell');
  const n = await page.evaluate(() => +getComputedStyle(document.querySelector('.board')).getPropertyValue('--n'));
  const level = await page.evaluate(async () => (await (await fetch('levels/campaign.json')).json()).levels[0]);
  check('level 1 opens as a 5x5 board', n === 5 && level.id === 'c001', `n=${n}`);

  // drag paints stitches across row 4 (drag starts on an empty cell)
  const a = await cellCenter(page, 4 * n);
  const b = await cellCenter(page, 4 * n + 3);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up();
  const stitched = await page.locator('.cell .st').count();
  check('drag stitches the crossed cells', stitched === 4, `stitches=${stitched}`);

  // undo reverts the whole drag as one step
  await page.click('button[aria-label="Deshacer"]');
  await page.waitForTimeout(250);
  const afterUndo = await page.locator('.cell .st').count();
  check('undo reverts the whole drag', afterUndo === 0, `stitches=${afterUndo}`);

  // drag starting on a stitch erases stitches
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(250);
  check('drag from a stitch erases stitches', (await page.locator('.cell .st').count()) === 0);

  // tap cycles empty -> stitch -> cat -> empty
  await tapCell(page, 0);
  const s1 = await page.locator('.cell').nth(0).locator('.st').count();
  await tapCell(page, 0);
  const s2 = await page.locator('.cell').nth(0).locator('.cat').count();
  await tapCell(page, 0);
  await page.waitForTimeout(250);
  const s3 = await page.locator('.cell').nth(0).locator('.st:not(.leaving), .cat:not(.leaving)').count();
  check('tap cycles stitch, cat, empty', s1 === 1 && s2 === 1 && s3 === 0, `${s1}${s2}${s3}`);

  // two cats in one row show the soft violation (worried face), no penalty
  await tapCell(page, 0); await tapCell(page, 0);
  await tapCell(page, 4); await tapCell(page, 4);
  const worried = await page.locator('.cat[data-expr="worried"]').count();
  check('conflicting cats turn worried', worried === 2, `worried=${worried}`);
  await page.click('button[aria-label="Borrar"]');
  await page.click('.popover .btn.primary');
  await page.waitForTimeout(300);
  check('clear (with confirm) empties the board', (await page.locator('.cell .cat:not(.leaving), .cell .st:not(.leaving)').count()) === 0);

  // play the solution
  for (let r = 0; r < n; r++) { const i = r * n + level.solution[r]; await tapCell(page, i); await tapCell(page, i); }
  await page.waitForSelector('.sheet h2', { timeout: 8000 });
  const title = await page.textContent('.sheet h2');
  check('win sheet appears', /Resuelto/.test(title), title.trim());
  const buttons = await page.locator('.sheet .btn').allTextContents();
  check('win sheet offers next level and challenge', buttons.includes('Siguiente nivel') && buttons.includes('Retar a un amigo'), buttons.join(','));
  await page.screenshot({ path: 'shots/win.png' });

  // persistence
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.reload();
  await page.waitForSelector('.home');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).progress.solved.c001);
  check('progress persisted after reload', !!stored && stored.ms > 0, JSON.stringify(stored));
  const label = await page.textContent('.home-actions .btn.primary');
  check('home continues at level 2', /nivel 2/.test(label), label.trim());

  check('no console errors during the run', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
