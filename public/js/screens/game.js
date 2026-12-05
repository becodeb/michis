// Game screen shared by campaign levels, the daily challenge and friend challenges.
import { h, openSheet, btn, ask, share } from '../ui.js';
import { Board } from '../board.js';
import { catEl, iconEl, CHAPTER_NAMES, SKINS } from '../art.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import {
  campaignLevels, levelNumber, levelUnlocked, firstUnsolvedIndex, chapterOf, chapterDone, fmtTime,
  longDate, shortDate,
} from '../levels.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * opts: { level, mode: 'campaign' | 'daily', date?, challenge?: {t, de} }
 */
export function gameScreen(opts) {
  const { level, mode } = opts;
  const daily = mode === 'daily';
  const key = daily ? `d:${opts.date}` : level.id;
  const idx = daily ? -1 : campaignLevels().findIndex((l) => l.id === level.id);
  const challenge = opts.challenge || null;
  const locked = !daily && idx >= 0 && !levelUnlocked(idx);
  const alreadySolved = daily ? !!store.get().daily[opts.date] : store.isSolved(level.id);

  const title = daily ? 'Desafío del día' : `Nivel ${idx + 1}`;
  const sub = daily ? cap(longDate(opts.date)) : (CHAPTER_NAMES[chapterOf(idx)] || '');
  const timerEl = h('span', { class: 'timer' }, '0:00');
  if (!store.settings().showTimer) timerEl.style.visibility = 'hidden';
  const stage = h('div', { class: 'stage' });

  const undoBtn = tool('undo', 'Deshacer', () => { if (board.undo()) updateUi(); });
  const hintBtn = tool('hint', 'Pista', () => { if (board.hint()) { hintBtn.blur(); } });
  const clearBtn = tool('trash', 'Borrar', () => {
    if (board.isEmpty) return;
    ask('¿Borrar todo el tablero?', 'Borrar', () => { board.clear(); updateUi(); }, toolbar);
  });
  const toolbar = h('div', { class: 'toolbar' }, undoBtn, hintBtn, clearBtn);

  const back = () => go(daily ? '#/home' : '#/chapters');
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
    onChange: () => { save(); updateUi(); if (!finished && board.solved()) finish(); },
  });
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
    const ms = Math.max(1000, Math.round(elapsed));
    const hints = board.hints;
    store.dropBoard(key);
    let prev = null;
    let newSkin = null;
    const countedAsProgress = !challenge || !locked;
    if (daily) {
      prev = store.get().daily[opts.date] || null;
      store.recordDaily(opts.date, ms, hints);
      if (store.get().player) api.postDaily(opts.date, ms, hints).catch(() => {});
    } else if (countedAsProgress) {
      const wasChapterDone = chapterDone(chapterOf(idx));
      prev = store.markSolved(level.id, ms, hints);
      if (!wasChapterDone && chapterDone(chapterOf(idx))) newSkin = SKINS[chapterOf(idx) + 1] || null;
      api.syncProfile();
    }
    await board.celebrate();
    showWin({ ms, hints, prev, newSkin });
  }

  function showWin({ ms, hints, prev, newSkin }) {
    const best = prev ? Math.min(prev.ms, ms) : ms;
    const root = h('div', null,
      h('h2', null, '¡Resuelto!', hints === 0 ? iconEl('crown', 'crown-big') : null),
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
    if (newSkin) {
      const c = catEl(newSkin.id, 'happy');
      root.append(h('div', { class: 'unlock' }, c, h('div', null, h('b', null, `Nuevo michi: ${newSkin.name}`), h('span', null, 'Lo encontrás en tu colección'))));
    }

    const actions = h('div', { class: 'actions' });
    if (daily) {
      actions.append(btn('Compartir resultado', 'primary', () => {
        const text = `Michis · desafío del ${shortDate(opts.date)} · ${fmtTime(ms)} ${hints === 0 ? 'sin pistas' : `con ${hints} ${hints === 1 ? 'pista' : 'pistas'}`} 🐱 https://michis.becode.com.ar`;
        share({ title: 'Michis', text, url: 'https://michis.becode.com.ar' });
      }, 'share'));
    } else {
      const nextIdx = challenge && locked ? firstUnsolvedIndex() : idx + 1;
      const next = campaignLevels()[nextIdx];
      if (next) actions.append(btn(challenge && locked ? `Jugar nivel ${nextIdx + 1}` : 'Siguiente nivel', 'primary', () => { sheet.close(); go(`#/play/${next.id}`); }));
      actions.append(btn('Retar a un amigo', 'rose', () => {
        const de = store.get().player ? store.get().player.name : '';
        const url = `${location.origin}/?reto=${level.id}&t=${ms}${de ? `&de=${encodeURIComponent(de)}` : ''}`;
        share({ title: 'Michis', text: `Resolví el nivel ${idx + 1} en ${fmtTime(ms)}. ¿Me ganás?`, url });
      }, 'share'));
    }
    actions.append(btn('Volver', 'ghost', () => { sheet.close(); back(); }));
    root.append(actions);
    const sheet = openSheet(root, { dismissible: false });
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
