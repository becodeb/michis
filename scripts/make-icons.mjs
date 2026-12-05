// Renders public/icons/icon.svg into the PNG sizes the PWA needs, using headless Chromium.
// Run: PW_DIR=/tmp/pw node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire((process.env.PW_DIR || '/tmp/pw') + '/');
const { chromium } = require('playwright');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const svg = readFileSync(path.join(root, 'icon.svg'), 'utf8');

const jobs = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512], // artwork already keeps a safe zone, so the same render works
  ['apple-touch-icon.png', 180],
];

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
try {
  for (const [name, size] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:#F1F4FB}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    writeFileSync(path.join(root, name), await page.screenshot({ type: 'png' }));
    await page.close();
    console.log('wrote', name);
  }
} finally {
  await browser.close();
}
