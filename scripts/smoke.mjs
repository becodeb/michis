// Smoke test: home, level 1, drag stitch, undo, solve by tapping, win sheet, persistence.
// Run: NODE_PATH=/tmp/pw/node_modules node scripts/smoke.mjs   (server on :3000, or BASE=...)
import { launch, BASE, cellCenter, tapCell, doubleTap } from './lib.mjs';

const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); };

const { browser, page, errors } = await launch();
const unversioned = [];
page.on('request', (r) => { const u = new URL(r.url()); if (/\.(js|css|json|woff2)$/.test(u.pathname) && !u.pathname.startsWith('/v/') && u.pathname !== '/manifest.webmanifest') unversioned.push(u.pathname); });
try {
  await page.goto(BASE + '/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('.home .wordmark');
  check('home renders without console errors', errors.length === 0, errors.join(' | '));

  check('home shows the current level big', (await page.textContent('.level-no b')).trim() === '1');
  await page.click('.home-actions >> text=Jugar');
  await page.waitForSelector('.board .cell');
  const n = await page.evaluate(() => +getComputedStyle(document.querySelector('.board')).getPropertyValue('--n'));
  const level = await page.evaluate(async () => (await (await fetch(V('/levels/campaign.json'))).json()).levels[0]);
  check('level 1 opens as a 5x5 board', n === 5 && level.id === 'c001', `n=${n}`);

  const wait = (ms = 400) => page.waitForTimeout(ms); // keep separate taps outside the 300 ms double-tap window
  const live = (sel) => page.locator(`.cell ${sel}:not(.leaving)`).count();
  const drag = async (from, to, steps = 8) => { // from/to are viewport points
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps }); await page.mouse.up();
  };

  // drag from an empty cell paints X's along the start row
  const a = await cellCenter(page, 4 * n);
  const b = await cellCenter(page, 4 * n + 3);
  await drag(a, b);
  check('drag paints the start cell and every cell crossed', (await live('.st')) === 4, `stitches=${await live('.st')}`);

  // undo reverts the whole drag as one step
  await page.click('button[aria-label="Deshacer"]');
  await wait(250);
  check('undo reverts the whole drag', (await live('.st')) === 0, `stitches=${await live('.st')}`);

  // axis lock: the first move decides the row, then drifting diagonally never leaves it
  const start = await cellCenter(page, 2 * n);
  const drift = await cellCenter(page, 3 * n + 3); // two columns right and one row down
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x + 20, start.y + 3, { steps: 3 });
  await page.mouse.move(drift.x, drift.y, { steps: 6 }); await page.mouse.up();
  const rows = await page.evaluate((n) => [...document.querySelectorAll('.cell')].map((c, i) => (c.querySelector('.st') ? Math.floor(i / n) : -1)).filter((r) => r >= 0), n);
  check('axis-locked drag only marks the start row', rows.length === 4 && rows.every((r) => r === 2), rows.join(','));
  await page.click('button[aria-label="Deshacer"]'); await wait(250);

  // fast swipe: one big jump still fills every cell between
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 1 }); await page.mouse.up();
  check('fast swipe leaves no gaps', (await live('.st')) === 4, `stitches=${await live('.st')}`);

  // drag starting on an X erases along the row
  await drag(a, b, 6);
  await wait(250);
  check('drag from an X erases X\'s', (await live('.st')) === 0);

  // single tap: empty -> X, X -> empty
  await tapCell(page, 0); await wait();
  const s1 = await live('.st');
  await tapCell(page, 0); await wait();
  const s2 = await live('.st');
  check('single tap places an X, a second single tap removes it', s1 === 1 && s2 === 0, `${s1}${s2}`);

  // a settled X is ONE element: no children, nothing animating (steady-state cost must not grow with the marks)
  await tapCell(page, 0); await wait(700);
  const one = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.cell .st:not(.leaving)')];
    const c = els[0] && getComputedStyle(els[0]);
    return { n: els.length, kids: els.reduce((a, e) => a + e.children.length, 0), plain: !!c && c.transform === 'none' && c.opacity === '1' && c.filter === 'none', anims: document.getAnimations().filter((a) => a.playState === 'running').length };
  });
  check('a settled X is one element without children, transform, opacity or filter', one.n === 1 && one.kids === 0 && one.plain, JSON.stringify(one));
  check('nothing keeps animating once the X is settled', one.anims === 0, `${one.anims} running`);
  await tapCell(page, 0); await wait();

  // double tap -> cat as ONE undo step; undo returns to the state before the first tap
  await doubleTap(page, 0); await wait();
  check('double tap places a cat (no X left)', (await live('.cat')) === 1 && (await live('.st')) === 0);
  await page.click('button[aria-label="Deshacer"]'); await wait(250);
  check('double tap is a single undo step', (await live('.cat')) === 0 && (await live('.st')) === 0);

  // double tap on an X also ends in a cat, and undo brings the X back
  await tapCell(page, 0); await wait();
  await doubleTap(page, 0); await wait();
  check('double tap on an X ends with a cat', (await live('.cat')) === 1 && (await live('.st')) === 0);
  await page.click('button[aria-label="Deshacer"]'); await wait(250);
  check('undo of that double tap restores the X', (await live('.cat')) === 0 && (await live('.st')) === 1);

  // single tap on a cat removes it
  await doubleTap(page, 0); await wait();
  await tapCell(page, 0); await wait();
  check('single tap on a cat removes it', (await live('.cat')) === 0 && (await live('.st')) === 0);

  // double tap on a cat removes it too, without leaving an X behind
  await doubleTap(page, 0); await wait();
  await doubleTap(page, 0); await wait();
  check('double tap on a cat removes it (no X)', (await live('.cat')) === 0 && (await live('.st')) === 0);

  // two cats in one row show the soft violation (worried face), no penalty
  await doubleTap(page, 0);
  await doubleTap(page, 4);
  const worried = await page.locator('.cat[data-expr="worried"]').count();
  check('conflicting cats turn worried', worried === 2, `worried=${worried}`);
  // nothing on screen during play needs the browser to re-render an SVG filter, mask, clip or backdrop (T29): marks and cats are bitmaps
  const heavy = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('#sprites')) continue; // symbol definitions are not drawn
      const cs = getComputedStyle(el);
      if ((cs.filter && cs.filter !== 'none') || (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.clipPath && cs.clipPath !== 'none') || (cs.maskImage && cs.maskImage !== 'none')) out.push(`${el.tagName}.${String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className)}`);
    }
    const svgInBoard = document.querySelectorAll('.board svg, .board [filter], .board mask, .board clipPath').length;
    return { out, svgInBoard };
  });
  check('no filter, backdrop-filter, clip-path or mask on screen while playing, and no SVG inside the board', heavy.out.length === 0 && heavy.svgInBoard === 0, JSON.stringify(heavy));
  await page.waitForFunction(() => document.querySelector('.timer').textContent !== '0:00', null, { timeout: 5000 });
  await page.click('button[aria-label="Borrar"]');
  await page.click('.popover .btn.primary');
  await page.waitForTimeout(300);
  check('clear (with confirm) empties the board', (await page.locator('.cell .cat:not(.leaving), .cell .st:not(.leaving)').count()) === 0);
  check('clear starts the clock over at 0:00', (await page.textContent('.timer')).trim() === '0:00', await page.textContent('.timer'));

  // play the solution
  for (let r = 0; r < n; r++) { const i = r * n + level.solution[r]; await doubleTap(page, i); }
  await page.waitForSelector('.sheet h2', { timeout: 8000 });
  const title = await page.textContent('.sheet h2');
  const missed = Number(await page.textContent('.sheet .stat.errors b'));
  check('win sheet appears; the cats misplaced before clearing still count, so it is no perfect win', /Resuelto/.test(title) && missed > 0 && (await page.locator('.sheet .crown-big').count()) === 0, `${title.trim()} ${missed}`);
  const buttons = await page.locator('.sheet .btn').allTextContents();
  check('win sheet offers next level and challenge', buttons.includes('Siguiente nivel') && buttons.includes('Retar a un amigo'), buttons.join(','));
  await page.screenshot({ path: 'shots/win.png' });

  // persistence
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.reload();
  await page.waitForSelector('.home');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('michis.v1')).progress);
  check('progress persisted after reload', stored.next === 2 && stored.best[1].ms > 0, JSON.stringify(stored));
  const big2 = await page.textContent('.level-no b');
  check('home continues at level 2', big2.trim() === '2', big2.trim());

  check('every script, style, font and level file is loaded from /v/<build>/', unversioned.length === 0, unversioned.join(','));
  await page.evaluate(async () => { const m = await import(`/v/${document.querySelector('meta[name="build"]').content}/js/screens/settings.js`); m.openSettings(); });
  const ver = await page.textContent('.sheet .version');
  const pkg = JSON.parse((await import('node:fs')).readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  check('settings shows the version from package.json and the deploy time', ver.startsWith(`Versión ${pkg} · `) && /· \d\d\/\d\d \d\d:\d\d$/.test(ver), ver);
  check('no console errors during the run', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
