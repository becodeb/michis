// Game screen shared by campaign levels, the daily challenge and friend challenges.
import { h, openSheet, btn, ask, share } from '../ui.js';
import { Board } from '../board.js';
import { parseLevel } from '../rules.js';
import { regionColours } from '../palette.js';
import { HintView } from '../hint-view.js';
import { catEl, iconEl, pawsEl, setSkin } from '../art.js';
import { WEAR, dress } from '../wear.js';
import { flameEl, medalEl } from '../badges.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { fmtTime, solveLine, longDate, shortDate, todayStr, boardSig, isEndless } from '../levels.js';
import { recordSolve, nextTarget } from '../progress.js';
import { tipFor, isStuck, livesLabel, validMissed, LIVES } from '../calm.js';
import { burst, reduced } from '../fx.js';
import { sfx, haptic, hapticPatterns } from '../audio.js';
import { UI_HAPTICS } from '../haptic-sets.js';
import { go, back } from '../nav.js';
import * as tele from '../telemetry.js';
import * as plays from '../plays.js';
import { bestTimeNote } from '../best-time.js';
import { rankToday, beatenBy, cacheFor } from '../daily-rank.js';
import { dailyBlock } from '../daily-rank-view.js';

const SAVE_MS = 400;
const STRIP_H = 36; // the cat strip over the board (styles.css)
const NUDGE_MS = 25000; // calm mode: this long without a change on the board and the hint button calls for attention
const AUTO_HINT_MS = 45000; // calm mode: this long without a change and the hint comes up by itself (owner 2026-12-27), once until the next change
const LOST_MS = 1200; // calm mode: from the last life going to the sheet that offers another go
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * opts: { level, mode: 'campaign' | 'daily' | 'calm', date?, challenge?: {t, de} }
 */
export function gameScreen(opts) {
  const { level, mode } = opts;
  const daily = mode === 'daily';
  const calm = mode === 'calm'; // its own cursor, no clock, no crowns, no challenge
  const num = level.num;
  const key = daily ? `d:${opts.date}` : calm ? `t:${num}` : `n:${num}`;
  const challenge = opts.challenge || null;
  // a level already behind us (replayed from a challenge link) never moves progress
  const alreadySolved = daily ? !!store.get().daily[opts.date] : num < (calm ? store.calmNext() : store.nextLevel());

  const teleLevel = tele.level({ num: daily ? 0 : num, mode, n: level.n });
  const title = daily ? 'Desafío del día' : `Nivel ${num}`;
  const sub = daily ? cap(longDate(opts.date)) : `Tablero ${level.n}×${level.n}`;
  const hearts = calm ? livesEl() : null;
  const timerEl = calm ? hearts.el : h('span', { class: 'timer' }, '0:00'); // calm mode shows no clock: the third column of the bar holds the lives
  if (!calm && !store.settings().showTimer) timerEl.style.visibility = 'hidden';
  const strip = catStrip(level);
  const stage = h('div', { class: 'stage' }, strip.el);

  const undoBtn = tool('undo', 'Deshacer', () => { hintView.dismiss(); if (board.undo()) updateUi(); }, UI_HAPTICS.undo);
  const hintBtn = tool('hint', 'Pista', () => { nudgeOff(); if (hintView.press()) hintBtn.blur(); }, UI_HAPTICS.hint);
  const clearBtn = tool('trash', 'Borrar', () => {
    if (board.isEmpty) return;
    // Borrar starts the level over, clock included: the time saved and shown goes back to 0:00
    ask('¿Borrar todo el tablero?', 'Borrar', () => {
      if (calm) { restart(); return; } // calm mode: the same level over, with its three lives
      hintView.dismiss();
      rec && rec.clockReset(); // the record goes on from where the clock was
      cleared = true; // and this time is no record: the server counts all of it, the visible clock does not
      elapsed = 0;
      last = performance.now();
      board.clear();
      updateUi();
      clearTimeout(timer);
      shown = '';
      tick();
      save(true);
    }, toolbar, UI_HAPTICS.clear);
  });
  const toolbar = h('div', { class: 'toolbar' }, undoBtn, hintBtn, clearBtn);

  const el = h('main', { class: 'screen game' },
    h('header', { class: `topbar${calm ? ' has-lives' : ''}` },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => { sfx.button(); back(); } }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, title, hardChip(level.hard)), h('p', { class: 'sub' }, sub)),
      timerEl),
    tipFor(num) && calm ? h('p', { class: 'calm-tip' }, tipFor(num)) : null,
    stage, toolbar);

  // ---- board and state ----
  let elapsed = 0;
  let rec = null; // the record plays.js keeps of this time the level is played (null under automation)
  let last = performance.now();
  let running = true;
  let finished = false;
  const { wear } = store.looks(); // what is found in this level is for the next time
  const board = new Board(stage, level, {
    skin: store.get().skin,
    settings: store.settings,
    quilt: store.looks().board === 'colcha',
    // calm mode: one tap per cat and the crosses always drawn; the corners trick belongs to the hard game
    ...(calm ? { calm: true, settings: () => ({ ...store.settings(), autoX: true }) } : { onCorners: () => store.findLook('mono') }), // home tells, never the board
    onChange: () => { hintView.notify(); save(); updateUi(); nudgeArm(); if (!finished && board.solved()) finish(); },
    // a wrong cat in calm mode changes no step, so the board tells the screen itself
    onStep: (step) => rec && rec.step(step),
    onMiss: () => { hintView.dismiss(); save(true); updateUi(); nudgeArm(); if (!board.lives) lose(); },
  });
  const hintView = new HintView(board, stage, { onShown: () => { save(true); rec && rec.step({ what: 'h', cell: hintView.hint.targets[0].i }); }, onClosed: () => nudgeArm() });
  // a saved game is only loaded for the board it was played on (endless boards were regenerated once; a changed board drops it)
  const sig = boardSig(level);
  let saved = alreadySolved ? null : store.getBoard(key);
  if (saved && (saved.sig ? saved.sig !== sig : isEndless(level))) { store.dropBoard(key); saved = null; }
  // a calm save with no lives left opens as a fresh board
  if (saved && calm && validMissed(board.n, board.level.solution, saved.missed).length >= LIVES) { store.dropBoard(key); saved = null; }
  if (saved) { elapsed = saved.ms || 0; board.load(saved.marks, saved.hints || 0, saved.errors || 0, saved.missed); }

  // The board is written to localStorage (the whole store, as JSON) at most once per burst of marks, never on every one: a
  // drag or a quick run of taps costs one write. It is flushed at once when the page is hidden or left, and for a hint.
  let saveTimer = 0;
  function save(now = false) {
    if (finished) return;
    if (!now) { if (!saveTimer) saveTimer = setTimeout(flush, SAVE_MS); return; }
    flush();
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (finished) return;
    sync();
    store.putBoard(key, { sig, marks: board.serialize(), ms: Math.round(elapsed), hints: board.hints, errors: board.errors, ...(calm ? { missed: [...board.missed] } : {}) });
  }
  let out = false; // calm mode: no lives left, the board is locked until "Probar de nuevo"
  function updateUi() {
    undoBtn.disabled = out || !board.canUndo;
    hintBtn.disabled = out;
    clearBtn.disabled = out || board.isEmpty;
    strip.set(board.goodRegions);
    if (calm) hearts.set(board.lives);
  }
  updateUi();

  // Calm mode, the last life: the board locks and, a moment after the cat has left, a kind sheet offers the same level again.
  let lostT = 0;
  let lostSheet = null;
  let losses = 0; // calm mode: lives lost in a row on this level, counted by this screen
  function lose() {
    out = true;
    losses++;
    rec && rec.finish('lost');
    board.locked = true;
    nudgeOff();
    updateUi();
    lostT = setTimeout(openLost, LOST_MS);
  }
  function openLost() {
    lostT = 0;
    const root = h('div', { class: 'lost' },
      h('h2', null, 'Se terminaron las vidas'),
      h('p', { class: 'lead' }, 'No pasa nada. Empezá este nivel otra vez, con tres vidas.'),
      h('div', { class: 'actions' },
        btn('Probar de nuevo', 'primary', () => restart(losses >= 2)),
        btn('Volver', 'ghost', () => { lostSheet.close(); back(); })));
    lostSheet = openSheet(root, { dismissible: false, cls: 'lost-sheet' });
  }
  /** Calm mode, "Probar de nuevo" and Borrar: this level over in place, with three lives and nothing to undo. After two losses in a row (`help`) the new try opens with the hint up. */
  function restart(help = false) {
    clearTimeout(lostT);
    lostT = 0;
    if (lostSheet) { lostSheet.close(); lostSheet = null; }
    out = false;
    hintView.dismiss();
    board.restart();
    if (!rec || rec.closed) rec = openRec(false); // after the last life "Probar de nuevo" is a new record; Borrar goes on with the same
    updateUi();
    save(true);
    nudgeArm();
    if (help) hintView.show({ auto: true });
  }

  // Calm mode: the hint button asks for a tap after a while without a change, or at once when a colour, row or column has no room left or one life is left.
  // A cat off the solution is told by the lives (see Board.miss); this nudge is for a board that is stuck anyway, or a player who stopped. It goes away on the next change or when the hint is pressed.
  let nudgeT = 0;
  let autoT = 0;
  function nudgeOff() { clearTimeout(nudgeT); nudgeT = 0; clearTimeout(autoT); autoT = 0; hintBtn.classList.remove('nudge-hint'); }
  // the hint itself comes up after AUTO_HINT_MS without a change, under the same conditions as the nudge and only once: the next change, or the person closing it, starts the wait again
  function autoHint() {
    autoT = 0;
    if (finished || out || document.hidden || hintView.active || !board.lives) return;
    hintView.show({ auto: true });
  }
  function nudgeArm() {
    if (!calm) return;
    nudgeOff();
    if (finished || out || document.hidden) return;
    if (board.lives === 1 || isStuck(board.n, board.level.reg, board.marks)) hintBtn.classList.add('nudge-hint');
    else nudgeT = setTimeout(() => hintBtn.classList.add('nudge-hint'), NUDGE_MS);
    autoT = setTimeout(autoHint, AUTO_HINT_MS); // stuck or on the last life the nudge was at once, the hint still waits
  }
  nudgeArm();

  // `elapsed` is brought up to date from the clock only when somebody needs it (the label, a save, the win), so a hidden timer
  // costs nothing; the label wakes once per displayed second, not four times a second.
  let away = document.hidden;
  const sync = () => {
    const now = performance.now();
    if (running && !away && !finished) elapsed += now - last;
    last = now;
  };
  let shown = '';
  let timer = 0;
  const tick = () => {
    timer = 0;
    sync();
    const text = fmtTime(elapsed);
    if (text !== shown) { shown = text; timerEl.textContent = text; }
    if (timerOn && !away && !finished) timer = setTimeout(tick, 1000 - (elapsed % 1000) + 20);
  };
  const timerOn = !calm && store.settings().showTimer;
  const onVis = () => {
    if (document.hidden) { sync(); away = true; clearTimeout(timer); timer = 0; nudgeOff(); flush(); return; }
    away = false;
    nudgeArm(); // the wait starts over when the page comes back
    last = performance.now();
    if (timerOn && !timer) tick();
  };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', flush);
  if (timerOn) tick(); else sync();
  const activeMs = () => { sync(); return elapsed; };
  const openRec = (resumed) => plays.begin({
    mode, num, date: opts.date, sig, n: level.n, regions: level.regions, resumed, marksAtStart: board.filled, clock: activeMs, totals: () => ({ hints: board.hints, errors: board.errors }),
  });
  rec = openRec(!!saved);
  // Normal levels: the best time anybody made on this board, asked once after the first paint. If it has not come when the sheet opens, the sheet is as ever.
  let cleared = false; // Borrar sent the visible clock back to 0:00 during this run
  let others = null;
  if (!daily && !calm) requestAnimationFrame(() => plays.fetchBest({ num, sig }).then((a) => { others = a; }));

  // ---- fit ----
  const fit = () => {
    const r = stage.getBoundingClientRect();
    board.fit(r.width - 8, r.height - 8 - STRIP_H);
  };
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  requestAnimationFrame(() => { fit(); tele.shown(); });

  // ---- win ----
  async function finish() {
    sync();
    rec && rec.finish('win');
    tele.solved();
    clearTimeout(saveTimer);
    clearTimeout(timer);
    finished = true;
    nudgeOff();
    hintView.dismiss();
    const ms = Math.max(1000, Math.round(elapsed));
    const { hints, errors } = board;
    store.dropBoard(key);
    let res;
    let posted = null; // the daily time on its way to the server (the friends block waits for it, never the sheet)
    if (daily) {
      const prev = store.get().daily[opts.date] || null;
      store.recordDaily(opts.date, ms, hints, errors);
      if (store.get().player) posted = api.postDaily(opts.date, ms, hints).catch(() => {});
      res = { prev, advanced: false, newSkin: null, milestone: null, streak: store.touchStreak(todayStr()) };
    } else {
      res = recordSolve(num, ms, hints, errors, calm);
    }
    api.syncProfile();
    await board.celebrate();
    showWin({ ms, hints, errors, posted, ...res });
  }

  function showWin({ ms, hints, errors, posted, prev, advanced, newSkin, milestone, streak }) {
    const perfect = !calm && store.isPerfect(hints, errors); // calm mode has no crowns
    const root = h('div', { class: 'win' },
      h('h2', null, calm ? '¡Muy bien!' : perfect ? '¡Perfecto!' : '¡Resuelto!', perfect ? iconEl('crown', 'crown-big') : null));
    // the cat in use looks over the sheet
    const me = dress(catEl(store.get().skin, 'happy', '', { px: 112 }), wear);
    let paws = pawsEl(store.get().skin);
    let count = null;
    if (!daily && advanced) {
      count = h('b', null, num);
      root.append(h('div', { class: 'lvl-count' }, h('span', null, 'Nivel'), count));
      setTimeout(() => { count.textContent = num + 1; count.classList.add('bump'); sfx.button(); }, 650);
    }
    if (!daily && !calm && level.hard) root.append(h('div', { class: 'hard-win' }, flameEl(), h('b', null, level.hard === 2 ? '¡Superaste un nivel muy difícil!' : '¡Superaste un nivel difícil!')));
    // time, hints and errors at a glance: a zero is good news (green, with a check), more than that is just a number
    const stat = (kind, value, label, icon) => h('div', { class: `stat ${kind}${icon && !value ? ' zero' : ''}` },
      h('b', null, icon ? iconEl(icon) : null, h('span', null, value), icon && !value ? h('i', null, iconEl('check')) : null), h('small', null, label));
    const record = prev && ms < prev.ms;
    // what the others did on this board (only if the answer was here before the sheet opened: nothing is added to it later)
    const note = !daily && !calm ? bestTimeNote({ answer: others, ms, hints, first: !prev, cleared, mine: prev ? prev.ms : null }) : null;
    const noteText = note ? (note.kind === 'first' ? '¡Sos el primero en pasarlo!' : note.kind === 'fastest' ? '¡El más rápido!' : `Más rápido: ${fmtTime(note.best)}`) : '';
    if (!calm) {
      root.append(h('div', { class: 'win-stats', role: 'group', 'aria-label': `Tiempo ${fmtTime(ms)}. ${solveLine(hints, errors)}${noteText ? ` ${noteText}.` : ''}` },
        stat(note && note.kind === 'fastest' ? 'time fastest' : 'time', fmtTime(ms), note && note.kind === 'fastest' ? '¡El más rápido!' : record ? '¡Récord!' : 'Tiempo'),
        prev && !record ? stat('best', fmtTime(prev.ms), 'Mejor') : null,
        stat('hints', hints, hints === 1 ? 'Pista' : 'Pistas', 'hint'),
        stat('errors', errors, errors === 1 ? 'Error' : 'Errores', 'miss')));
    }
    if (note && note.kind !== 'fastest') root.append(h('div', { class: `best-line ${note.kind}` }, note.kind === 'first' ? iconEl('paw') : null, noteText));
    const extras = h('div', { class: 'extras' });
    if (perfect && !store.hasCrown(prev)) { const k = store.crowns(); extras.append(h('div', { class: 'crown-line' }, iconEl('crown'), k === 1 ? '¡Tu primera corona!' : `¡${k} coronas!`)); }
    if (streak && streak.extended) extras.append(h('div', { class: 'streak-line' }, flameEl('bump'), `Racha: ${streak.cur} ${streak.cur === 1 ? 'día' : 'días'}`));
    if (milestone === 'tenth') extras.append(h('div', { class: 'tenth' }, `¡Nivel ${num}!`));
    if (extras.childElementCount) root.append(extras);
    if (milestone === 'medal') root.append(h('div', { class: 'medal-card' }, medalEl(num), h('div', null, h('b', null, `Medalla: nivel ${num}`), h('span', null, 'Quedó guardada en tu colección'))));

    if (challenge) {
      const they = challenge.de || 'Tu amigo';
      const diff = Math.abs(ms - challenge.t);
      const msg = ms < challenge.t ? `¡Le ganaste a ${they} por ${Math.max(1, Math.round(diff / 1000))} s!`
        : ms === challenge.t ? `Empate con ${they}.` : `${they} ganó esta vez por ${Math.max(1, Math.round(diff / 1000))} s.`;
      root.append(h('p', { class: 'who' }, msg));
    }
    if (newSkin) {
      const c = catEl(newSkin.id, 'happy', '', { px: 92 });
      const use = h('button', { class: 'use-btn', type: 'button' });
      const paint = (on) => {
        use.classList.toggle('on', on);
        use.replaceChildren(...(on ? [iconEl('check'), 'En uso'] : [iconEl('paw'), 'Usar este michi']));
        use.setAttribute('aria-pressed', String(on));
      };
      paint(store.get().skin === newSkin.id);
      use.addEventListener('click', () => {
        if (use.classList.contains('on')) return;
        store.setSkin(newSkin.id); api.syncProfile(); sfx.cat(); haptic(hapticPatterns().cat); paint(true); setSkin(me, newSkin.id); const p = pawsEl(newSkin.id); paws.replaceWith(p); paws = p;
        c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop');
      });
      root.append(h('div', { class: 'unlock' }, c,
        h('div', { class: 'unlock-text' }, h('small', null, '¡Michi nuevo!'), h('b', null, newSkin.name), use)));
    } else if (!daily && advanced) {
      const t = nextTarget();
      root.append(h('div', { class: 'next-bar static' },
        h('span', { class: 'sil-wrap' }, t.kind === 'skin' ? catEl(t.skin.id, 'blink', 'sil', { px: 38, sil: true }) : medalEl(t.medal, 'sil-medal')),
        h('span', { class: 'next-text' },
          h('span', null, `${t.kind === 'skin' ? 'Próximo michi' : 'Próxima medalla'} en ${t.remaining} ${t.remaining === 1 ? 'nivel' : 'niveles'}`),
          h('span', { class: 'meter' }, h('i', { style: `width:${Math.max(4, Math.round(t.ratio * 100))}%` })))));
    }

    if (daily && store.get().player) attachDailyBlock(root, prev, posted);

    const actions = h('div', { class: 'actions' });
    const side = h('div', { class: 'side' });
    if (daily) {
      actions.append(btn('Compartir resultado', 'primary', () => {
        const text = `Michis · desafío del ${shortDate(opts.date)} · ${fmtTime(ms)} ${errors ? solveLine(hints, errors).slice(0, -1).toLowerCase() : hints === 0 ? 'sin pistas' : `con ${hints} ${hints === 1 ? 'pista' : 'pistas'}`} 🐱 https://michis.becode.com.ar`;
        share({ title: 'Michis', text, url: 'https://michis.becode.com.ar' });
      }, 'share'));
    } else {
      const nextNum = advanced ? num + 1 : calm ? store.calmNext() : store.nextLevel();
      actions.append(btn(advanced ? 'Siguiente nivel' : `Jugar nivel ${nextNum}`, 'primary', () => { sheet.close(); go(`#/${calm ? 'calm' : 'play'}/${nextNum}`, { replace: true }); }));
      if (!calm) {
        side.append(btn('Retar a un amigo', 'sec', () => {
          const de = store.get().player ? store.get().player.name : '';
          const url = `${location.origin}/?reto=${num}&t=${ms}${de ? `&de=${encodeURIComponent(de)}` : ''}`;
          share({ title: 'Michis', text: `Resolví el nivel ${num} en ${fmtTime(ms)}. ¿Me ganás?`, url });
        }, 'share'));
      }
    }
    side.append(btn('Volver', 'ghost', () => { sheet.close(); back(); }));
    actions.append(side);
    root.append(actions);
    const sheet = openSheet(root, { dismissible: false, cls: 'win-sheet', peek: [h('div', { class: `peeker${wear && WEAR[wear].chin ? ' tall' : ''}` }, me), paws] });
    tele.winSheet();
    if (!daily && !calm && level.hard) burst({ left: 0, top: innerHeight * 0.35, width: innerWidth, height: innerHeight * 0.4 }, level.hard === 2 ? 110 : 70);
    if (milestone === 'medal') burst({ left: 0, top: innerHeight * 0.35, width: innerWidth, height: innerHeight * 0.4 }, 140);
  }

  /**
   * "Hoy entre amigos" in the daily win sheet. It renders at once from the cached friends merged with my fresh local time (or a
   * neutral line without a cache); the network only updates it in place afterwards, and a slow answer (4 s) keeps the cached view.
   */
  function attachDailyBlock(root, prev, posted) {
    const date = opts.date;
    const player = store.get().player;
    const cached = cacheFor(store.get().friends, date);
    if (cached && !cached.friends.length) return;
    const build = (data) => {
      const me = { id: player.id, name: player.name, catSkin: store.get().skin, daily: null };
      const after = rankToday(me, data.friends, store.get().daily[date]);
      return { rows: after, beaten: beatenBy(rankToday(me, data.friends, prev), after) };
    };
    const block = dailyBlock();
    root.append(block.el);
    if (cached) block.show(build(cached)); else block.placeholder();
    (async () => {
      let data = null;
      try {
        data = await Promise.race([
          Promise.resolve(posted).then(() => api.getFriends(date)),
          new Promise((r) => setTimeout(() => r(null), 4000)),
        ]);
      } catch { /* offline: keep the cached view */ }
      if (!block.el.isConnected) return;
      if (data) {
        store.setFriends({ ...data, date });
        if (data.friends.length) block.show(build(data)); else block.remove();
      } else if (!cached) block.remove();
    })();
  }

  return {
    el,
    destroy() {
      clearTimeout(timer);
      clearTimeout(nudgeT);
      clearTimeout(lostT);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
      tele.end('leave', teleLevel);
      rec && rec.finish('leave');
      if (!finished) flush();
      clearTimeout(saveTimer);
      document.querySelectorAll('.popover, .sheet-back').forEach((n) => n.remove());
    },
  };
}

/**
 * One small tile per colour of the board: it shows its colour while the cat is missing and turns into the cat once it lands (the ones
 * in conflict do not count). The tiles follow the board as it is read; the packs number the colours by the row of their cat, so that
 * order would give rows away.
 */
function catStrip(level) {
  const px = 24;
  const { n, reg } = parseLevel(level);
  const order = [...new Set(reg)];
  const colours = regionColours(level.id, reg, n);
  const slots = order.map((g) => h('span', { style: `--c:${colours[g]}` },
    catEl(store.get().skin, 'blink', 'sil', { px, sil: true }), catEl(store.get().skin, 'normal', '', { px })));
  const el = h('div', { class: 'cat-strip', role: 'img' }, slots);
  let shown = '';
  return {
    el,
    set(found) {
      const now = order.map((g) => (found.has(g) ? 1 : 0)).join('');
      if (now === shown) return;
      shown = now;
      slots.forEach((s, i) => s.classList.toggle('on', found.has(order[i])));
      el.setAttribute('aria-label', `${found.size} de ${n} michis`);
    },
  };
}

/** Calm mode: the lives as hearts in the third column of the top bar. The one just lost shakes (nothing moves under reduced motion). */
function livesEl() {
  const beats = Array.from({ length: LIVES }, () => h('span', { class: 'life' }, iconEl('heart')));
  const el = h('div', { class: 'lives', role: 'img' }, beats);
  let shown = -1;
  return {
    el,
    set(k) {
      if (k === shown) return;
      const lost = shown >= 0 ? beats[k] : null; // the heart that was full and is not any more
      beats.forEach((b, i) => b.classList.toggle('lost', i >= k));
      if (lost && k < shown && !reduced()) lost.animate([{ transform: 'scale(1.5) rotate(-12deg)' }, { transform: 'scale(0.8) rotate(8deg)', offset: 0.45 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
      shown = k;
      el.setAttribute('aria-label', livesLabel(k));
    },
  };
}

/** The small "Difícil" / "Muy difícil" chip next to a hard endless level's title (null for the others). */
function hardChip(hard) {
  if (!hard) return null;
  return h('span', { class: `hard-chip h${hard}` }, flameEl(), hard === 2 ? 'Muy difícil' : 'Difícil');
}

function tool(icon, label, onclick, tap) {
  const b = h('button', { class: `tool ${icon}`, type: 'button', 'aria-label': label, onclick: () => { sfx.button(tap); onclick(); } },
    h('span', { class: 'round' }, iconEl(icon)), h('span', null, label));
  return b;
}
