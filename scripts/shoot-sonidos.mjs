// Screenshots of /sonidos.html (390x844, 2x, light and dark, full page): BASE=http://localhost:3122 node scripts/shoot-sonidos.mjs
import { launch, BASE } from './lib.mjs';
import fs from 'node:fs';

const { browser, errors } = await launch();
fs.mkdirSync('shots', { recursive: true });
for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: theme });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`${BASE}/sonidos.html?theme=${theme}`);
  await p.waitForSelector('.set');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `shots/t19-sonidos-${theme}.png`, fullPage: true });
  await p.screenshot({ path: `shots/t19-sonidos-${theme}-top.png` });
  await ctx.close();
}
console.log('errors', errors);
await browser.close();
