// Theme: "auto" follows the system, "light" and "dark" force it. The inline script in index.html
// does the same resolution before first paint so there is no flash.
import * as store from './storage.js';

const META = { light: '#F1F4FB', dark: '#1C1A2B' };
let bar = null; // a screen's own colour for the phone's status bar ({ light, dark }), while it is shown
const mq = window.matchMedia('(prefers-color-scheme: dark)');

export function resolve(setting) {
  const q = /[?&]theme=(dark|light)/.exec(location.search); // preview override, not saved
  if (q) return q[1];
  return setting === 'dark' || setting === 'light' ? setting : (mq.matches ? 'dark' : 'light');
}

export function applyTheme() {
  const theme = resolve(store.settings().theme);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', (bar || META)[theme]);
}

/** The status bar continues the screen under it: home passes its scene's colours and gives them back (null) when it leaves. */
export function setBar(colours) { bar = colours; applyTheme(); }

export function initTheme() {
  applyTheme();
  mq.addEventListener('change', () => { if (store.settings().theme === 'auto') applyTheme(); });
}
