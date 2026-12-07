// Screenshots of /gatos.html: node scripts/shoot-gatos.mjs  (2x full page, then 3x zoom of each block)
import { launch, BASE } from './lib.mjs';
import fs from 'node:fs';

const { browser, errors } = await launch();
fs.mkdirSync('shots', { recursive: true });
const shoot = async (dsf, fn) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`${BASE}/gatos.html?still`);
  await p.waitForSelector('.card .row');
  await p.waitForTimeout(500);
  await fn(p);
  await ctx.close();
};
await shoot(2, async (p) => { await p.screenshot({ path: 'shots/gatos-full.png', fullPage: true }); });
await shoot(3, async (p) => {
  const rows = await p.$$('.card .row');
  const names = ['light', 'dark', 'faces', 'faces2', 'faces3', 'sizes'];
  for (let j = 0; j < rows.length; j++) await rows[j].screenshot({ path: `shots/gatos-${names[j]}.png` });
});
console.log('errors', errors);
await browser.close();
