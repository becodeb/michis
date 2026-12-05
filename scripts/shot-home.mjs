// Home, win sheet (normal and milestone) and collection with medals. THEME=dark for the dark theme.
import { launch, BASE, doubleTap, settled } from './lib.mjs';
const { browser, page, errors } = await launch();
const shot = (n) => page.screenshot({ path: `shots/${n}.png` });
async function solveCurrent() {
  const lvl = await page.evaluate(async () => {
    const hash = location.hash.split('/')[2];
    const m = await import(V('/js/levels.js'));
    return m.levelByNumber(+hash);
  });
  const n = lvl.n;
  for (let r = 0; r < n; r++) await doubleTap(page, r * n + lvl.solution[r]);
}
try {
  await page.goto(BASE + '/'); await page.waitForSelector('.home');
  await page.evaluate(() => localStorage.setItem('michis.v1', JSON.stringify({ progress: { next: 128, best: {} }, medals: [50, 100], streak: { cur: 5, best: 9, last: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(Date.now() - 86400000)) }, daily: {} })));
  await page.reload(); await page.waitForSelector('.home'); await page.waitForTimeout(600); await shot('h-home');
  await page.click('text=Jugar'); await page.waitForSelector('.board .cell'); await settled(page);
  await solveCurrent(); await page.waitForSelector('.sheet h2', { timeout: 12000 }); await page.waitForTimeout(1500); await shot('h-win');
  // a medal level
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('michis.v1')); d.progress.next = 500; localStorage.setItem('michis.v1', JSON.stringify(d)); });
  await page.evaluate(() => { location.hash = '#/home'; }); await page.reload(); await page.waitForSelector('.home');
  await page.click('text=Jugar'); await page.waitForSelector('.board .cell'); await settled(page);
  await solveCurrent(); await page.waitForSelector('.sheet h2', { timeout: 12000 }); await page.waitForTimeout(1600); await shot('h-medal');
  await page.evaluate(() => { location.hash = '#/collection'; }); await page.waitForTimeout(700); await page.evaluate(() => { const s = document.querySelector('.scroll'); s.scrollTop = s.scrollHeight; }); await page.waitForTimeout(200); await shot('h-collection');
  console.log('errors', errors);
} finally { await browser.close(); }
