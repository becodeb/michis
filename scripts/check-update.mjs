// The update flow, end to end: an installed build A opens its cached shell at once, learns on its own that the server now ships
// build B, and ends up on B by itself, once, at home; inside a level it never reloads. The server runs on a scratch copy of
// public/ (PUBLIC_DIR) that is edited between "deploys". Run: DATA_DIR=<scratch dir> PORT=3140 node scripts/check-update.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, quietInstall } from './lib.mjs';

const PORT = Number(process.env.PORT || 3140);
const BASE = `http://localhost:${PORT}`;
if (!process.env.DATA_DIR) throw new Error('set DATA_DIR to a scratch directory');

let failed = 0;
const check = (name, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${extra}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) { const v = await fn().catch(() => null); if (v) return v; } return null; };

fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
const pub = fs.mkdtempSync(path.join(path.resolve(process.env.DATA_DIR), 'public-')); // a scratch copy that gets edited
fs.cpSync(path.resolve('public'), pub, { recursive: true });
let child = null;
async function serve() {
  child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), PUBLIC_DIR: pub }, stdio: 'ignore' });
  if (!await until(async () => (await fetch(`${BASE}/health`)).ok)) throw new Error('server did not start');
  return (await (await fetch(`${BASE}/api/build`)).json()).build;
}
async function stop() {
  if (!child) return;
  const gone = new Promise((r) => child.once('exit', r));
  child.kill();
  await gone;
  child = null;
}
/** A deploy: change a shipped file, restart the server (it hashes public/ at start). */
async function deploy(tag) {
  await stop();
  fs.appendFileSync(path.join(pub, 'styles.css'), `\n/* ${tag} */\n`);
  return serve();
}
process.on('exit', () => { if (child) child.kill(); fs.rmSync(pub, { recursive: true, force: true }); });

const A = await serve();
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const metaBuild = (page) => page.evaluate(() => document.querySelector('meta[name="build"]').content);
const workerBuild = (page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const w = r && r.active; return w ? new URL(w.scriptURL).searchParams.get('b') : null; });

/** Opens the app; counts every navigation of the page and whether its document came from the service worker. */
async function open(hash = '') {
  const page = await context.newPage();
  await quietInstall(page);
  const nav = { count: 0, fromSw: null };
  page.on('load', () => { nav.count++; }); // a full load; the app's own #/hash changes do not fire it
  page.on('response', (r) => { if (r.request().isNavigationRequest() && nav.fromSw === null) nav.fromSw = r.fromServiceWorker(); });
  await page.goto(`${BASE}/${hash}`);
  return { page, nav };
}

// 1. first visit to build A: the worker installs by itself and takes control
{
  const { page, nav } = await open();
  await page.waitForSelector('.screen button');
  check('first visit: the page is build A', (await metaBuild(page)) === A);
  check('first visit: the service worker of A is installed', !!(await until(async () => (await workerBuild(page)) === A)));
  await sleep(4000);
  check('first visit: it does not reload (nothing to swap)', nav.count === 1, `navigations: ${nav.count}`);
  await page.close();
}

// 2. deploy B, reopen: shell A at once, then B by itself at home, once
const B = await deploy('B');
check('a deploy changes the build', A !== B, `${A} -> ${B}`);
{
  const { page, nav } = await open();
  check('reopen: the document comes from the service worker, no network wait', nav.fromSw === true);
  check('reopen: it shows the cached shell A', (await metaBuild(page)) === A);
  check('reopen: the home screen is there', (await page.locator('.home .btn.primary').count()) === 1 || !!(await page.waitForSelector('.home .btn.primary', { timeout: 5000 }).catch(() => null)));
  const onB = await until(async () => (await metaBuild(page)) === B, 25000);
  check('then it ends on build B by itself', !!onB, onB ? '' : `still ${await metaBuild(page)}`);
  await page.waitForSelector('.home .btn.primary');
  check('it was at home and reloaded exactly once', nav.count === 2, `navigations: ${nav.count}`);
  check('the new worker serves B', (await workerBuild(page)) === B);
  await sleep(9000);
  check('and it does not loop: still one reload after 9 s', nav.count === 2, `navigations: ${nav.count}`);
  check('the app still works after the swap', (await page.locator('.home .btn.primary').count()) === 1);
  await page.close();
}

// 3. deploy C while the player is inside a level: no reload; at home afterwards, one
const C = await deploy('C');
{
  const { page, nav } = await open('#/play/1'); // straight into a level, so the player is never at home while the update lands
  check('inside a level: opens the cached shell B', (await metaBuild(page)) === B);
  await page.waitForSelector('.board .cell');
  const swapped = await until(async () => (await workerBuild(page)) === C, 25000);
  check('inside a level: the worker of C took over in the background', !!swapped);
  await sleep(6000);
  check('inside a level: the page did not reload', nav.count === 1 && (await page.locator('.board .cell').count()) > 0 && (await metaBuild(page)) === B, `navigations: ${nav.count}`);
  // the old page keeps working although the new worker threw its cache away: files of build B are answered from C's copy
  const get = () => page.evaluate((b) => fetch(`/v/${b}/js/levels.js`).then((r) => r.status).catch(() => 0), B);
  check('inside a level: a file of the old build is still served (network)', (await get()) === 200);
  await stop();
  check('inside a level: and with the server down, from the new cache', (await get()) === 200);
  await serve();
  await page.click('button[aria-label="Volver"]');
  const onC = await until(async () => (await metaBuild(page)) === C, 15000);
  check('back at home it reloads onto C', !!onC, onC ? '' : `still ${await metaBuild(page)}`);
  await sleep(6000);
  check('inside a level then home: exactly one reload', nav.count === 2, `navigations: ${nav.count}`);
  await page.close();
}

await browser.close();
await stop();
console.log(failed ? `${failed} FAILED` : 'all checks passed');
process.exit(failed ? 1 : 0);
