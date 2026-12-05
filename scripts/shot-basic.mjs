import { launch, BASE } from './lib.mjs';
const { browser, page, errors } = await launch();
try {
  await page.goto(BASE + '/#/home');
  await page.waitForSelector('.home');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'shots/home.png' });
  await page.goto(BASE + '/#/chapters'); await page.waitForTimeout(500);
  await page.screenshot({ path: 'shots/chapters.png' });
  console.log('errors', errors);
} finally { await browser.close(); }
