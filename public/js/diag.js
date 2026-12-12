// /diag: an on-device benchmark for controlled A/B runs on a real phone. It plays a scripted, deterministic sequence on a real Board
// (a fixed 9x9 level, sound and vibration off) with nobody touching it: 20 X taps, a drag of 8, 9 cats, then the win with the full
// celebration and its sheet, every step paced like a person (350 ms). The whole sequence is repeated under several variants,
// each a switch in flags.js (bitmaps vs the old SVG, the cat's punch, the fx canvas resolution, particles, light mode), twice, in
// alternating order so drift (heat, the battery saver, a background job) does not favour one. Per variant it measures frame
// times, the time from each step to the frame that shows it, long animation frames, the win frames and the time to the win sheet.
// The result is shown as a table and sent to POST /api/perf as kind "diag". Not linked from the game, not precached.
import { h, openSheet } from './ui.js';
import { Board } from './board.js';
import { catEl, iconEl, installSprites } from './art.js';
import { loadLevels, levelByNumber } from './levels.js';
import { setEnabled } from './audio.js';
import { initTheme } from './theme.js';
import { flags } from './flags.js';
import { refresh, bakedCount } from './bitmaps.js';
import { setTier, freeze } from './perf.js';
import { stats, deviceInfo, installId } from './telemetry.js';

const LEVEL = 92; // 9x9, the one the field data came from
const STEP_MS = 350;
const MAX_BYTES = 58000;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const r1 = (x) => Math.round(x * 10) / 10;

const BASE = { bitmaps: true, punch: true, fxDpr: 2, particles: 1, light: false };
export const VARIANTS = [
  ['base', 'Todo nuevo', {}],
  ['svg', 'SVG viejo (máscaras y blur)', { bitmaps: false }],
  ['nopunch', 'Sin el golpe del gatito', { punch: false }],
  ['dpr1', 'Efectos a 1x', { fxDpr: 1 }],
  ['dprn', 'Efectos a la densidad del celu', { fxDpr: 0 }],
  ['nopart', 'Sin partículas', { particles: 0 }],
  ['light', 'Modo liviano', { light: true }],
];

function apply(cfg) {
  const c = { ...BASE, ...cfg };
  Object.assign(flags, { bitmaps: c.bitmaps, punch: c.punch, fxDpr: c.fxDpr, particles: c.particles, adaptive: false, haptics: false });
  refresh();
  setTier(c.light ? 2 : 0, { kind: 'forced' });
  return c;
}

/** Time from `t0` to the second frame after now: when the change made now is on screen. */
const present = (t0) => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame((t) => res(t - t0))));

function gpuInfo() {
  const out = { webgl: null, renderer: null, vendor: null, maxTexture: null };
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    if (!gl) return out;
    out.webgl = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 2 : 1;
    out.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    out.renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 120);
    out.vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)).slice(0, 80);
  } catch { /* no WebGL */ }
  return out;
}

const state = { hidden: false };
document.addEventListener('visibilitychange', () => { if (document.hidden) state.hidden = true; });

/** Frame gaps for `ms` of an idle page (also tells the screen's refresh rate). */
function idleFrames(ms) {
  return new Promise((res) => {
    const gaps = [];
    let last = performance.now();
    const end = last + ms;
    const f = (t) => { gaps.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else res(gaps); };
    requestAnimationFrame(f);
  });
}

/** Waits until the bitmaps stop appearing (they are made while idle), at most `max` ms. */
async function settleBake(max) {
  const t0 = performance.now();
  let n = -1;
  let same = 0;
  while (performance.now() - t0 < max) {
    await sleep(150);
    const now = bakedCount();
    same = now === n ? same + 1 : 0;
    n = now;
    if (same >= 3 && now > 0) return;
  }
}

async function runVariant(level, [id, label, cfg], order, round, ui) {
  const c = apply(cfg);
  state.hidden = document.hidden;
  const res = { id, label, round, order, cfg: c, aborted: false };
  const { n, solution: sol } = level;
  const gaps = []; // [t, gap]
  let stop = false;
  let last = performance.now();
  const loop = (t) => { gaps.push([t, t - last]); last = t; if (!stop) requestAnimationFrame(loop); };
  const loafs = [];
  let obs = null;
  try {
    if ((PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame')) {
      obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) loafs.push({ d: Math.round(e.duration), b: Math.round(e.blockingDuration || 0), rs: Math.round(e.renderStart - e.startTime) || 0, sl: Math.round(e.styleAndLayoutStart - e.startTime) || 0, at: Math.round(e.startTime) }); });
      obs.observe({ type: 'long-animation-frame', buffered: false });
    }
  } catch { obs = null; }

  const stage = ui.stage;
  stage.replaceChildren();
  let won = false;
  let winT = 0;
  const board = new Board(stage, level, { skin: 'naranja', settings: () => ({ autoX: false }), onChange: () => { if (!won && board.solved()) { won = true; winT = performance.now(); } } });
  const fit = () => { const r = stage.getBoundingClientRect(); board.fit(r.width - 8, r.height - 8); };
  fit();
  if (c.bitmaps) await settleBake(5000); else await sleep(700);
  requestAnimationFrame(loop);
  const t0 = performance.now();
  const xs = []; const xds = []; const cs = [];
  const step = async (list, action, wait = STEP_MS) => {
    if (state.hidden) throw new Error('hidden');
    const t = performance.now();
    action();
    const [p] = await Promise.all([present(t), sleep(wait)]);
    list.push(p);
  };
  const tapOnce = (i) => { board.tapT = performance.now(); board.begin(); board.tap(i); board.commit(); };
  try {
    ui.say(`${label}: cruces`);
    // 20 X taps on cells that hold no cat of the solution (and not in the row of the drag)
    const solSet = new Set(sol.map((col, r) => r * n + col));
    const dragRow = n - 1;
    const spots = [];
    for (let i = 0; i < n * (n - 1); i++) if (!solSet.has(i)) spots.push(i);
    const picks = Array.from({ length: 20 }, (_, k) => spots[Math.floor((k * spots.length) / 20)]);
    for (const i of picks) await step(xs, () => tapOnce(i));
    ui.say(`${label}: arrastre`);
    board.begin();
    for (let k = 0; k < 8; k++) {
      const i = dragRow * n + k;
      await step(xds, () => { board.fast = true; board.put(i, 1); board.fast = false; board.crossed(i, 0); }, 60);
    }
    board.commit();
    await sleep(STEP_MS);
    ui.say(`${label}: gatitos`);
    for (let r = 0; r < n; r++) {
      const i = r * n + sol[r];
      tapOnce(i);
      await sleep(60); // the second tap of a double tap
      await step(cs, () => tapOnce(i), STEP_MS - 60);
      if (won) break;
    }
    // the win: the full celebration, then the sheet, with the frames of the 3 s after the winning tap
    ui.say(`${label}: victoria`);
    if (!won) { await sleep(300); }
    if (won) {
      await board.celebrate();
      const root = h('div', null, h('h2', null, '¡Resuelto!', iconEl('crown', 'crown-big')),
        h('div', { class: 'unlock' }, catEl('siames', 'happy', '', { px: 92 }), h('div', { class: 'unlock-text' }, h('small', null, '¡Michi nuevo!'), h('b', null, 'Siamés'))),
        h('p', { class: 'lead' }, 'Sin pistas, bien ahí.'));
      const sheet = openSheet(root, { dismissible: false });
      res.sheet = Math.round(await present(winT));
      await sleep(Math.max(0, winT + 3100 - performance.now()));
      sheet.close();
    }
  } catch (e) {
    if (String(e.message) === 'hidden') res.aborted = true; else { res.error = String(e.message).slice(0, 80); res.aborted = true; }
  }
  stop = true;
  if (obs) obs.disconnect();
  await sleep(100);
  if (state.hidden) res.aborted = true;
  board.destroy();
  const play = gaps.filter(([t]) => t >= t0 && (!won || t < winT)).map(([, g]) => g);
  const win = won ? gaps.filter(([t]) => t >= winT && t <= winT + 3000).map(([, g]) => g) : [];
  const over = (a) => a.filter((g) => g > 50).length;
  res.frames = { ...stats(play), over50: over(play) };
  res.x = stats(xs);
  res.xd = stats(xds);
  res.cat = stats(cs);
  res.win = won ? { ...stats(win), over50: over(win) } : null;
  if (res.sheet == null) res.sheet = null;
  loafs.sort((a, b) => b.d - a.d);
  res.loaf = { api: !!obs, n: loafs.length, max: loafs[0] ? loafs[0].d : 0, top: loafs.slice(0, 5) };
  await sleep(500); // let the effects of this run die down before the next one
  return res;
}

const mean = (a) => { const v = a.filter(Number.isFinite); return v.length ? r1(v.reduce((x, y) => x + y, 0) / v.length) : null; };
/** One row per variant: the mean of its runs. */
export function table(runs) {
  const rows = [];
  for (const [id, label] of VARIANTS) {
    const rs = runs.filter((r) => r.id === id && !r.aborted);
    if (!rs.length) { rows.push({ id, label, runs: 0 }); continue; }
    rows.push({
      id, label, runs: rs.length,
      catP50: mean(rs.map((r) => r.cat.p50)), catP95: mean(rs.map((r) => r.cat.p95)), xP95: mean(rs.map((r) => r.x.p95)),
      winP95: mean(rs.map((r) => r.win && r.win.p95)), winMax: mean(rs.map((r) => r.win && r.win.max)), sheet: mean(rs.map((r) => r.sheet)),
    });
  }
  return rows;
}

function fitBody(body) {
  let s = JSON.stringify(body);
  const steps = [() => body.diag.runs.forEach((r) => { r.loaf.top = r.loaf.top.slice(0, 2); }), () => body.diag.runs.forEach((r) => { r.loaf.top = []; })];
  for (const f of steps) { if (s.length <= MAX_BYTES) break; f(); s = JSON.stringify(body); }
  return s;
}

async function send(body) {
  try {
    const res = await fetch('/api/perf', { method: 'POST', headers: { 'content-type': 'application/json' }, body: fitBody(body), keepalive: false });
    return res.ok ? 'ok' : `error ${res.status}`;
  } catch { return 'sin conexión'; }
}

export async function start() {
  initTheme();
  installSprites();
  setEnabled(false);
  freeze(true);
  flags.ambient = 'epic'; // the runs measure the full celebration, whatever this phone has chosen
  const app = document.getElementById('app');
  const cell = (v, d = 0) => (v == null ? '–' : Number(v).toFixed(d));
  const showIntro = () => {
    const go = (rounds) => run(rounds);
    app.replaceChildren(h('main', { class: 'screen dg' },
      h('div', { class: 'dg-body' },
        h('h1', null, 'Medir el celu'),
        h('p', { class: 'lead' }, 'Juega solo un tablero de prueba, una y otra vez, y mide qué tan fluido anda. Tarda unos 4 minutos. No toques nada, no cambies de app y dejá la pantalla prendida.'),
        h('p', { class: 'note' }, 'No cambia tu progreso ni hace ruido. Al final manda los números sin datos personales.')),
      h('div', { class: 'dg-actions' },
        h('button', { class: 'btn primary big', type: 'button', id: 'go', onclick: () => go(2) }, 'Medir'),
        h('button', { class: 'btn ghost', type: 'button', id: 'go1', onclick: () => go(1) }, 'Una sola vuelta (la mitad)'))));
  };
  const run = async (rounds) => {
    const status = h('p', { class: 'sub', id: 'dg-status' }, 'Preparando…');
    const stage = h('div', { class: 'stage' });
    app.replaceChildren(h('main', { class: 'screen game' }, h('header', { class: 'topbar' }, h('span'), h('div', { class: 'mid' }, h('h2', null, 'Midiendo…'), status), h('span')), stage));
    const ui = { stage, say: (t) => { status.textContent = t; } };
    let lock = null;
    try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ }
    await loadLevels();
    const level = await levelByNumber(LEVEL);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const idle = stats(await idleFrames(1200));
    const runs = [];
    const order = [];
    for (let r = 0; r < rounds; r++) order.push(...(r % 2 ? [...VARIANTS].reverse() : VARIANTS).map((v) => [v, r]));
    let k = 0;
    for (const [v, r] of order) {
      k++;
      ui.say(`${k}/${order.length}: ${v[1]}`);
      while (document.hidden) await sleep(500); // a hidden page is not measured: wait for it
      state.hidden = false;
      runs.push(await runVariant(level, v, k, r, ui));
    }
    setTier(0, { kind: 'forced' });
    freeze(false);
    Object.assign(flags, { bitmaps: true, punch: true, fxDpr: 2, particles: 1, adaptive: true, haptics: true, ambient: 'epic' });
    refresh();
    try { await lock?.release(); } catch { /* ignore */ }
    const body = {
      v: 1, kind: 'diag', iid: installId(), reason: 'diag', build: document.querySelector('meta[name="build"]')?.content || '', t: Math.round(performance.now()),
      device: deviceInfo(), level: { mode: 'diag', num: LEVEL, n: level.n },
      diag: { v: 1, rounds, stepMs: STEP_MS, idleFrame: idle, gpu: gpuInfo(), aborted: runs.filter((x) => x.aborted).length, runs },
    };
    const rows = table(runs);
    const sent = await send(body);
    app.replaceChildren(h('main', { class: 'screen dg' },
      h('div', { class: 'dg-body' },
        h('h1', null, 'Listo'),
        h('p', { class: 'lead', id: 'dg-sent' }, sent === 'ok' ? 'Se mandaron los números. Ya podés cerrar esta página.' : `No se pudieron mandar (${sent}). Tocá "Copiar" y pasáselos a Ezequiel.`),
        h('div', { class: 'dg-scroll' }, h('table', { class: 'dg-table', id: 'dg-table' },
          h('thead', null, h('tr', null, ...['Variante', 'Gatito p50', 'p95', 'X p95', 'Victoria p95', 'máx', 'Cartel'].map((t) => h('th', null, t)))),
          h('tbody', null, ...rows.map((r) => h('tr', { 'data-id': r.id }, h('td', null, r.label, r.runs < rounds ? ` (${r.runs}/${rounds})` : ''), ...(r.runs ? [r.catP50, r.catP95, r.xP95, r.winP95, r.winMax, r.sheet].map((v) => h('td', null, cell(v))) : [h('td', { colspan: 6 }, 'interrumpida')]))))),
          h('p', { class: 'note' }, 'Todo en milisegundos; cada fila es el promedio de sus vueltas.'))),
      h('div', { class: 'dg-actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(JSON.stringify(body)); e.target.textContent = 'Copiado'; } catch { e.target.textContent = 'No se pudo copiar'; } } }, 'Copiar'),
        h('button', { class: 'btn ghost', type: 'button', onclick: showIntro }, 'Medir de nuevo'))));
    window.__diag = { body, rows, sent };
  };
  showIntro();
}
