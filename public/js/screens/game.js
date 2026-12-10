// Game screen shared by campaign levels, the daily challenge and friend challenges.
import { h, openSheet, btn, ask, share } from '../ui.js';
import { Board } from '../board.js';
import { HintView } from '../hint-view.js';
import { catEl, iconEl } from '../art.js';
import { flameEl, medalEl } from '../badges.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { fmtTime, longDate, shortDate, todayStr } from '../levels.js';
import { recordSolve, nextTarget } from '../progress.js';
import { burst } from '../fx.js';
import { sfx } from '../audio.js';
import { go, back } from '../nav.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * opts: { level, mode: 'campaign' | 'daily', date?, challenge?: {t, de} }
 */
export function gameScreen(opts) {
  const { level, mode } = opts;
  const daily = mode === 'daily';
  const num = level.num;
  const key = daily ? `d:${opts.date}` : `n:${num}`;
  const challenge = opts.challenge || null;
  // a level already behind us (replayed from a challenge link) never moves progress
  const alreadySolved = daily ? !!store.get().daily[opts.date] : num < store.nextLevel();

  const title = daily ? 'Desafío del día' : `Nivel ${num}`;
  const sub = daily ? cap(longDate(opts.date)) : `Tablero ${level.n}×${level.n}`;
  const timerEl = h('span', { class: 'timer' }, '0:00');
  if (!store.settings().showTimer) timerEl.style.visibility = 'hidden';
  const stage = h('div', { class: 'stage' });

  const undoBtn = tool('undo', 'Deshacer', () => { hintView.dismiss(); if (board.undo()) updateUi(); });
  const hintBtn = tool('hint', 'Pista', () => { if (hintView.press()) hintBtn.blur(); });
  const clearBtn = tool('trash', 'Borrar', () => {
    if (board.isEmpty) return;
    ask('¿Borrar todo el tablero?', 'Borrar', () => { hintView.dismiss(); board.clear(); updateUi(); }, toolbar);
  });
  const toolbar = h('div', { class: 'toolbar' }, undoBtn, hintBtn, clearBtn);

  const el = h('main', { class: 'screen game' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => { sfx.button(); back(); } }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, title), h('p', { class: 'sub' }, sub)),
      timerEl),
    stage, toolbar);

  // ---- board and state ----
  let elapsed = 0;
  let last = performance.now();
  let running = true;
  let finished = false;
  const board = new Board(stage, level, {
    skin: store.get().skin,
    settings: store.settings,
    onChange: () => { hintView.notify(); save(); updateUi(); if (!finished && board.solved()) finish(); },
  });
  const hintView = new HintView(board, stage, { onShown: () => save() });
  const saved = alreadySolved ? null : store.getBoard(key);
  if (saved) { elapsed = saved.ms || 0; board.load(saved.marks, saved.hints || 0); }

  function save() {
    if (finished) return;
    store.putBoard(key, { marks: board.serialize(), ms: Math.round(elapsed), hints: board.hints });
  }
  function updateUi() {
    undoBtn.disabled = !board.canUndo;
    clearBtn.disabled = board.isEmpty;
  }
  updateUi();

  const tick = () => {
    const now = performance.now();
    if (running && !document.hidden && !finished) elapsed += now - last;
    last = now;
    timerEl.textContent = fmtTime(elapsed);
  };
  const timer = setInterval(tick, 250);
  const onVis = () => { last = performance.now(); if (document.hidden) save(); };
  document.addEventListener('visibilitychange', onVis);
  tick();

  // ---- fit ----
  const fit = () => {
    const r = stage.getBoundingClientRect();
    board.fit(r.width - 8, r.height - 8);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  requestAnimationFrame(fit);

  // ---- win ----
  async function finish() {
    finished = true;
    hintView.dismiss();
    const ms = Math.max(1000, Math.round(elapsed));
    const hints = board.hints;
    store.dropBoard(key);
    let res;
    if (daily) {
      const prev = store.get().daily[opts.date] || null;
      store.recordDaily(opts.date, ms, hints);
      if (store.get().player) api.postDaily(opts.date, ms, hints).catch(() => {});
      res = { prev, advanced: false, newSkin: null, milestone: null, streak: store.touchStreak(todayStr()) };
    } else {
      res = recordSolve(num, ms, hints);
    }
    api.syncProfile();
    await board.celebrate();
    showWin({ ms, hints, ...res });
  }

  function showWin({ ms, hints, prev, advanced, newSkin, milestone, streak }) {
    const best = prev ? Math.min(prev.ms, ms) : ms;
    const root = h('div', null,
      h('h2', null, '¡Resuelto!', hints === 0 ? iconEl('crown', 'crown-big') : null));
    let count = null;
    if (!daily && advanced) {
      count = h('b', null, num);
      root.append(h('div', { class: 'lvl-count' }, h('span', null, 'Nivel'), count));
      setTimeout(() => { count.textContent = num + 1; count.classList.add('bump'); sfx.button(); }, 650);
    }
    if (milestone === 'tenth') root.append(h('div', { class: 'tenth' }, `¡Nivel ${num}!`));
    if (milestone === 'medal') root.append(h('div', { class: 'medal-card' }, medalEl(num), h('div', null, h('b', null, `Medalla: nivel ${num}`), h('span', null, 'Quedó guardada en tu colección'))));
    root.append(
      h('div', { class: 'win-stats' },
        h('div', null, h('b', null, fmtTime(ms)), h('span', null, 'Tu tiempo')),
        h('div', null, h('b', null, fmtTime(best)), h('span', null, best === ms && !(prev && prev.ms === ms) ? 'Récord' : 'Mejor tiempo'))),
      h('p', { class: 'lead' }, hints === 0 ? 'Sin pistas, bien ahí.' : hints === 1 ? 'Con una pista.' : `Con ${hints} pistas.`));

    if (challenge) {
      const they = challenge.de || 'Tu amigo';
      const diff = Math.abs(ms - challenge.t);
      const msg = ms < challenge.t ? `¡Le ganaste a ${they} por ${Math.max(1, Math.round(diff / 1000))} s!`
        : ms === challenge.t ? `Empate con ${they}.` : `${they} ganó esta vez por ${Math.max(1, Math.round(diff / 1000))} s.`;
      root.append(h('p', { class: 'who' }, msg));
    }
    if (streak && streak.extended) {
      root.append(h('div', { class: 'streak-line' }, flameEl('bump'), h('b', null, `Racha: ${streak.cur} ${streak.cur === 1 ? 'día' : 'días'}`)));
    }
    if (newSkin) {
      const c = catEl(newSkin.id, 'happy');
      const use = h('button', { class: 'use-btn', type: 'button' });
      const paint = (on) => {
        use.classList.toggle('on', on);
        use.replaceChildren(...(on ? [iconEl('check'), 'En uso'] : [iconEl('paw'), 'Usar este michi']));
        use.setAttribute('aria-pressed', String(on));
      };
      paint(store.get().skin === newSkin.id);
      use.addEventListener('click', () => {
        if (use.classList.contains('on')) return;
        store.setSkin(newSkin.id); api.syncProfile(); sfx.cat(); paint(true);
        c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop');
      });
      root.append(h('div', { class: 'unlock' }, c,
        h('div', { class: 'unlock-text' }, h('small', null, '¡Michi nuevo!'), h('b', null, newSkin.name), use)));
    } else if (!daily && advanced) {
      const t = nextTarget();
      root.append(h('div', { class: 'next-bar static' },
        h('span', { class: 'sil-wrap' }, t.kind === 'skin' ? catEl(t.skin.id, 'blink', 'sil') : medalEl(t.medal, 'sil-medal')),
        h('span', { class: 'next-text' },
          h('span', null, `${t.kind === 'skin' ? 'Próximo michi' : 'Próxima medalla'} en ${t.remaining} ${t.remaining === 1 ? 'nivel' : 'niveles'}`),
          h('span', { class: 'meter' }, h('i', { style: `width:${Math.max(4, Math.round(t.ratio * 100))}%` })))));
    }

    const actions = h('div', { class: 'actions' });
    if (daily) {
      actions.append(btn('Compartir resultado', 'primary', () => {
        const text = `Michis · desafío del ${shortDate(opts.date)} · ${fmtTime(ms)} ${hints === 0 ? 'sin pistas' : `con ${hints} ${hints === 1 ? 'pista' : 'pistas'}`} 🐱 https://michis.becode.com.ar`;
        share({ title: 'Michis', text, url: 'https://michis.becode.com.ar' });
      }, 'share'));
    } else {
      const nextNum = advanced ? num + 1 : store.nextLevel();
      actions.append(btn(advanced ? 'Siguiente nivel' : `Jugar nivel ${nextNum}`, 'primary', () => { sheet.close(); go(`#/play/${nextNum}`, { replace: true }); }));
      actions.append(btn('Retar a un amigo', 'rose', () => {
        const de = store.get().player ? store.get().player.name : '';
        const url = `${location.origin}/?reto=${num}&t=${ms}${de ? `&de=${encodeURIComponent(de)}` : ''}`;
        share({ title: 'Michis', text: `Resolví el nivel ${num} en ${fmtTime(ms)}. ¿Me ganás?`, url });
      }, 'share'));
    }
    actions.append(btn('Volver', 'ghost', () => { sheet.close(); back(); }));
    root.append(actions);
    const sheet = openSheet(root, { dismissible: false });
    if (milestone === 'medal') burst({ left: 0, top: innerHeight * 0.35, width: innerWidth, height: innerHeight * 0.4 }, 140);
  }

  return {
    el,
    destroy() {
      clearInterval(timer);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      if (!finished) save();
      document.querySelectorAll('.popover, .sheet-back').forEach((n) => n.remove());
    },
  };
}

function tool(icon, label, onclick) {
  const b = h('button', { class: 'tool', type: 'button', 'aria-label': label, onclick: () => { sfx.button(); onclick(); } },
    h('span', { class: 'round' }, iconEl(icon)), h('span', null, label));
  return b;
}
