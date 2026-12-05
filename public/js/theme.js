// Theme: "auto" follows the system, "light" and "dark" force it. The inline script in index.html
// does the same resolution before first paint so there is no flash.
import * as store from './storage.js';

const META = { light: '#F1F4FB', dark: '#1C1A2B' };
const mq = window.matchMedia('(prefers-color-scheme: dark)');

export function resolve(setting) {
  const q = /[?&]theme=(dark|light)/.exec(location.search); // preview override, not saved
  if (q) return q[1];
  return setting === 'dark' || setting === 'light' ? setting : (mq.matches ? 'dark' : 'light');
}

export function applyTheme() {
  const theme = resolve(store.settings().theme);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[theme]);
}

export function initTheme() {
  applyTheme();
  mq.addEventListener('change', () => { if (store.settings().theme === 'auto') applyTheme(); });
}
