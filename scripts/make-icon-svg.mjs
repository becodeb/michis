// Builds public/icons/icon.svg: the ginger sticker cat (taken from art.js sprites) on the sky tile.
// Run: PW_DIR=/tmp/pw node scripts/make-icon-svg.mjs && PW_DIR=/tmp/pw node scripts/make-icons.mjs
import { launch, BASE } from './lib.mjs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { browser, page } = await launch();
try {
  await page.goto(`${BASE}/gatos.html?still`);
  await page.waitForSelector('#sprites', { state: 'attached' });
  const parts = await page.evaluate(() => ['bg-naranja', 'earL-naranja', 'earR-naranja', 'cat-naranja-happy'].map((id) => document.getElementById(id).innerHTML));
  const cat = parts.join('\n').replace(/\s*\n\s*/g, '\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#F1F4FB"/>
  <g transform="rotate(-4 256 256)">
    <rect x="90" y="98" width="332" height="332" rx="72" fill="#4A3A5C" opacity=".08"/>
    <rect x="90" y="90" width="332" height="332" rx="72" fill="#79BCEB"/>
  </g>
  <g transform="translate(78 80) rotate(3 175 175) scale(3.5)">
${cat}
  </g>
</svg>
`;
  writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons', 'icon.svg'), svg);
  console.log('icon.svg written', svg.length);
} finally { await browser.close(); }
