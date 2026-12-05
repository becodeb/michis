// Screenshots of /gatos.html: node scripts/shoot-gatos.mjs  (each card at 4x, plus a full page at 2x)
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
  await p.waitForSelector('.card');
  await p.waitForTimeout(400);
  await fn(p);
  await ctx.close();
};
await shoot(2, async (p) => { await p.screenshot({ path: 'shots/gatos-full.png', fullPage: true }); });
await shoot(4, async (p) => {
  const cards = await p.$$('.card');
  const names = ['light', 'dark', 'faces', 'sizes'];
  for (let i = 0; i < cards.length; i++) await cards[i].screenshot({ path: `shots/gatos-${names[i]}.png` });
});
console.log('errors', errors);
await browser.close();
