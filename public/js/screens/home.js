// Home: wordmark, a napping cat, and the three entry points.
import { h, btn } from '../ui.js';
import * as store from '../storage.js';
import { catEl, setExpr, iconEl, SKINS } from '../art.js';
import { firstUnsolvedIndex, campaignLevels, todayStr, solvedCount, unlockedSkins } from '../levels.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';
import { openSettings } from './settings.js';

const SVGNS = 'http://www.w3.org/2000/svg';

/** "Michis" wordmark in plum Fredoka with a little cat-ear dot on the i. */
function wordmark() {
  const title = h('h1', { class: 'wordmark', 'aria-label': 'Michis' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 250 80');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<text x="125" y="64" text-anchor="middle" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-size="74" font-weight="700" letter-spacing="1" fill="currentColor">Michis</text>';
  title.append(svg);
  return title;
}

export function homeScreen() {
  const levels = campaignLevels();
  const idx = firstUnsolvedIndex();
  const today = todayStr();
  const doneToday = !!store.get().daily[today];
  const streak = store.streak(today);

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

  const dailyBadge = doneToday
    ? h('span', { class: 'badge done' }, iconEl('check'), streak > 1 ? `${streak}` : null, streak > 1 ? iconEl('yarn') : null)
    : (streak > 0 ? h('span', { class: 'badge' }, `${streak}`, iconEl('yarn')) : null);

  const dailyBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/daily'); } },
    h('span', null, 'Desafío del día'), dailyBadge);
  const friendsBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/friends'); } },
    h('span', null, 'Amigos'), iconEl('friends'));

  const el = h('main', { class: 'screen home' },
    h('button', { class: 'icon-btn gear', type: 'button', 'aria-label': 'Ajustes', onclick: () => { sfx.button(); openSettings(); } }, iconEl('gear')),
    h('div', { class: 'home-top' },
      wordmark(),
      (() => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'wordmark-thread');
        svg.setAttribute('viewBox', '0 0 150 10');
        svg.innerHTML = '<path d="M4 5 C24 -1 40 11 64 5 S110 -1 146 5" fill="none" stroke="#FFC94A" stroke-width="4.5" stroke-linecap="round"/>';
        return svg;
      })(),
      nap),
    h('div', { class: 'home-actions' },
      btn(`Jugar nivel ${idx + 1}`, 'primary', () => go(`#/play/${levels[idx].id}`)),
      dailyBtn,
      friendsBtn),
    h('div', { class: 'home-foot' },
      h('button', { class: 'link', type: 'button', onclick: () => { sfx.button(); go('#/collection'); } },
        `${unlockedSkins().length} de ${SKINS.length} michis`)));
  return { el, destroy() { clearTimeout(t); } };
}
