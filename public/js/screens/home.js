// Home: the current level number, one big "Jugar", streak, next-michi progress and a friends nudge.
import { h, btn } from '../ui.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { catEl, setExpr, iconEl } from '../art.js';
import { flameEl, medalEl } from '../badges.js';
import { todayStr, levelByNumber, sizeHint } from '../levels.js';
import { nextTarget } from '../progress.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';
import { openSettings } from './settings.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function wordmark() {
  const title = h('h1', { class: 'wordmark', 'aria-label': 'Michis' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 250 80');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<text x="125" y="64" text-anchor="middle" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-size="74" font-weight="700" letter-spacing="1" fill="currentColor">Michis</text>';
  title.append(svg);
  return title;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function homeScreen() {
  const num = store.nextLevel();
  const today = todayStr();
  const doneToday = !!store.get().daily[today];
  const streak = store.streakNow(today);
  let dead = false;

  // sleeping hero; tap to wake it
  const cat = catEl(store.get().skin, 'blink');
  const nap = h('div', { class: 'nap', role: 'button', 'aria-label': 'Despertar al michi' },
    h('div', { class: 'patch' }), cat, h('span', { class: 'zz' }, 'z'), h('span', { class: 'zz b' }, 'z'));
  let t = null;
  nap.addEventListener('pointerdown', () => {
    clearTimeout(t);
    nap.querySelector('.bubble')?.remove();
    nap.classList.remove('awake');
    void nap.offsetWidth;
    nap.classList.add('awake');
    setExpr(cat, 'happy');
    sfx.meow();
    nap.append(h('span', { class: 'bubble' }, '¡Miau!'));
    t = setTimeout(() => {
      nap.querySelector('.bubble')?.remove();
      nap.classList.remove('awake');
      setExpr(cat, 'blink');
    }, 2400);
  });

  const size = h('p', { class: 'board-hint' }, ' ');
  const setSize = () => { const n = sizeHint(num); size.textContent = n ? `Tablero ${n}×${n}` : ' '; };
  setSize();
  levelByNumber(num).then((lv) => { if (!dead) size.textContent = `Tablero ${lv.n}×${lv.n}`; }).catch(() => {});

  const streakRow = streak.cur > 0
    ? h('div', { class: 'streak' },
      h('div', { class: 'streak-count' }, flameEl(), h('b', null, streak.cur), h('span', null, streak.cur === 1 ? 'día de racha' : 'días de racha')),
      streak.playedToday ? null : h('p', null, 'Jugá hoy para no perder tu racha'))
    : null;

  // progress toward the next michi (or medal after the last one)
  const target = nextTarget();
  const sil = target.kind === 'skin' ? catEl(target.skin.id, 'blink', 'sil') : medalEl(target.medal, 'sil-medal');
  const bar = h('button', { class: 'next-bar', type: 'button', onclick: () => { sfx.button(); go('#/collection'); } },
    h('span', { class: 'sil-wrap' }, sil),
    h('span', { class: 'next-text' },
      h('span', null, `${target.kind === 'skin' ? 'Próximo michi' : 'Próxima medalla'} en ${plural(target.remaining, 'nivel', 'niveles')}`),
      h('span', { class: 'meter' }, h('i', { style: `width:${Math.max(4, Math.round(target.ratio * 100))}%` }))));

  const nudge = h('button', { class: 'nudge', type: 'button', hidden: true });
  const showNudge = (n) => {
    if (!n || dead) return;
    nudge.textContent = n.text;
    nudge.hidden = false;
    nudge.onclick = () => { sfx.button(); go(`#/group/${n.code}`); };
  };
  showNudge(store.get().nudge);
  computeNudge().then(showNudge).catch(() => {});

  const dailyBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/daily'); } },
    h('span', null, 'Desafío del día'), doneToday ? h('span', { class: 'badge done' }, iconEl('check')) : null);
  const friendsBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/friends'); } },
    h('span', null, 'Amigos'), iconEl('friends'));

  const el = h('main', { class: 'screen home' },
    h('button', { class: 'icon-btn gear', type: 'button', 'aria-label': 'Ajustes', onclick: () => { sfx.button(); openSettings(); } }, iconEl('gear')),
    h('div', { class: 'home-top' },
      wordmark(),
      nap,
      h('div', { class: 'level-no' }, h('span', null, 'Nivel'), h('b', null, num)),
      size,
      streakRow,
      nudge),
    h('div', { class: 'home-actions' },
      bar,
      btn('Jugar', 'primary', () => go(`#/play/${num}`)),
      dailyBtn,
      friendsBtn));
  return { el, destroy() { dead = true; clearTimeout(t); } };
}

/** The closest member ahead in any of my groups, or "first" when nobody is. Cached for offline. */
async function computeNudge() {
  const d = store.get();
  if (!d.player) return null;
  let groups = d.groups;
  try { groups = (await api.myGroups()).groups; store.setGroups(groups); } catch { return d.nudge; }
  if (!groups || !groups.length) { store.setNudge(null); return null; }
  const mine = store.levelsDone();
  const today = todayStr();
  let ahead = null;
  let first = null;
  for (const g of groups.slice(0, 5)) {
    let data;
    try { data = await api.getGroup(g.code, today); } catch { return d.nudge; }
    const others = data.members.filter((m) => m.id !== d.player.id);
    if (!others.length) continue;
    const better = others.filter((m) => m.levelsDone > mine).sort((a, b) => a.levelsDone - b.levelsDone)[0];
    if (better) {
      const gap = better.levelsDone - mine;
      if (!ahead || gap < ahead.gap) ahead = { gap, code: g.code, text: `${better.name} va por el nivel ${better.levelsDone + 1}, te lleva ${gap}` };
    } else if (!first) first = { code: g.code, text: `Vas primero en ${data.name}` };
  }
  const result = ahead || first || null;
  store.setNudge(result);
  return result;
}
