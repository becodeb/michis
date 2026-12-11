// Updates. The installed app opens its cached shell at once (sw.js never waits for the network), so a new deploy is found
// here: once the app is up the page asks the server for its build and, when it is not the page's own, registers that
// build's service worker (the URL carries the build because Cloudflare caches sw.js itself for hours). When the new worker
// takes over, the page reloads ONCE, at a safe moment: at home with no sheet open, or on another screen while the page is
// hidden; never in the middle of a level.

const RECHECK_MS = 10 * 60 * 1000; // coming back to the foreground after this long looks for a new build again
const GUARD = 'michis.reloadFrom'; // sessionStorage: the build this tab already reloaded away from

const pageBuild = () => document.querySelector('meta[name="build"]')?.content || '';
const buildOfWorker = (reg) => {
  const w = reg.active || reg.waiting || reg.installing;
  return w ? new URL(w.scriptURL).searchParams.get('b') : null;
};

/** The build the server ships now, or null when it cannot be reached. */
async function serverBuild() {
  try {
    const res = await fetch('/api/build', { cache: 'no-store' });
    const b = res.ok ? (await res.json()).build : null;
    return typeof b === 'string' && /^[\w-]{1,40}$/.test(b) ? b : null;
  } catch { return null; }
}

/** Registers the service worker of the build the server ships (the page's own when the server cannot be reached the first time). */
async function ensureWorker() {
  const reg = await navigator.serviceWorker.getRegistration();
  const want = (await serverBuild()) || (reg ? null : pageBuild());
  if (!want || (reg && buildOfWorker(reg) === want)) return;
  try { await navigator.serviceWorker.register(`/sw.js?b=${encodeURIComponent(want)}`); } catch { /* try again at the next check */ }
}

/** Pure: is this a moment a reload would lose nothing? Home (or no route yet) with no sheet open, or any screen but a level while the page is hidden. */
export function isSafeMoment({ route, sheetOpen, hidden }) {
  if (sheetOpen) return false;
  if (route === 'play' || route === 'daily') return false;
  return route === '' || route === 'home' || hidden;
}

/** Pure: what to do about a swap that is waiting. `from` is the build this tab already reloaded away from (null: never reloaded). */
export function swapDecision({ from, build, safe }) {
  if (from === build) return 'drop'; // reloaded already and the page still shows this build: never loop
  return safe ? 'go' : 'wait';
}

const safeNow = () => isSafeMoment({
  route: location.hash.replace(/^#\/?/, '').split('/')[0],
  sheetOpen: !!document.querySelector('.sheet-back, .popover'),
  hidden: document.hidden,
});

let swapPending = false;
let poll = 0;
const drop = () => { swapPending = false; clearInterval(poll); };
function trySwap() {
  if (!swapPending) return;
  let from;
  try { from = sessionStorage.getItem(GUARD); } catch { return drop(); } // storage blocked: cannot guard, so never reload
  const verdict = swapDecision({ from, build: pageBuild(), safe: safeNow() });
  if (verdict === 'wait') return;
  drop();
  if (verdict === 'drop') return;
  try { sessionStorage.setItem(GUARD, pageBuild()); } catch { return; }
  location.reload();
}

let started = false;
let lastCheck = 0;
const check = () => { lastCheck = Date.now(); return ensureWorker(); };

/** Call once the app is up and the browser is idle: registers the worker, looks for a newer build, and keeps looking. */
export function startUpdates() {
  if (started || !('serviceWorker' in navigator)) return;
  started = true;
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; } // the first visit: the worker only took control of this very page
    swapPending = true;
    trySwap();
    if (swapPending) { clearInterval(poll); poll = setInterval(trySwap, 2000); } // a sheet may close, a level may end
  });
  window.addEventListener('hashchange', trySwap);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) trySwap();
    else if (Date.now() - lastCheck >= RECHECK_MS) check();
  });
  check();
}
