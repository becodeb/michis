// Shared helpers for the headless Chromium checks (Playwright installed outside the repo).
import { createRequire } from 'node:module';
const require = createRequire((process.env.PW_DIR || '/tmp/pw') + '/');
export const { chromium } = require('playwright');

export const BASE = process.env.BASE || 'http://localhost:3000';

/**
 * Pretend the app runs installed (standalone) so the install helper stays quiet in the older checks.
 * A test that wants the browser behaviour sets sessionStorage.browserMode = '1' (it survives reloads).
 */
export function quietInstall(page) {
  return page.addInitScript(() => {
    if (sessionStorage.getItem('browserMode')) return;
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : real(q));
  });
}

export async function launch() {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: process.env.THEME || 'light',
  });
  const page = await context.newPage();
  await quietInstall(page);
  page.addInitScript(() => { window.V = (p) => `/v/${document.querySelector('meta[name="build"]').content}${p}`; });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { browser, context, page, errors };
}

/** Cell centre in viewport coordinates. */
export async function cellCenter(page, i) {
  return page.evaluate((i) => {
    const r = document.querySelectorAll('.cell')[i].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, i);
}

export async function tapCell(page, i) {
  const { x, y } = await cellCenter(page, i);
  await page.touchscreen.tap(x, y);
}

/** Wait until the previous screen has finished leaving, so cell indexes refer to the new board. */
export async function settled(page) {
  await page.waitForFunction(() => document.querySelectorAll('.screen').length === 1);
  await page.waitForTimeout(80);
}

/** Double tap = two taps on the same cell, well under 300 ms apart (places a cat). */
export async function doubleTap(page, i) {
  const { x, y } = await cellCenter(page, i);
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
}
