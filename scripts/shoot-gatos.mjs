// Screenshots of /gatos.html: node scripts/shoot-gatos.mjs  (per-style sections + 4x zoom rows)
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
  await p.waitForSelector('.style');
  await p.waitForTimeout(500);
  await fn(p);
  await ctx.close();
};

await shoot(2, async (p) => {
  const secs = await p.$$('.style');
  for (let i = 0; i < secs.length; i++) await secs[i].screenshot({ path: `shots/gatos-${'ABCDEF'[i]}.png` });
  await p.screenshot({ path: 'shots/gatos-full.png', fullPage: true });
});
await shoot(4, async (p) => {
  const secs = await p.$$('.style');
  for (let i = 0; i < secs.length; i++) {
    const rows = await secs[i].$$('.row');
    await rows[0].screenshot({ path: `shots/gatos-zoom-${'ABCDEF'[i]}.png` });
    await rows[1].screenshot({ path: `shots/gatos-faces-${'ABCDEF'[i]}.png` });
  }
});
console.log('errors', errors);
await browser.close();
