// Home: wordmark, a napping cat, and the three entry points.
import { h, btn } from '../ui.js';
import * as store from '../storage.js';
import { catEl, setExpr, iconEl, SKINS } from '../art.js';
import { firstUnsolvedIndex, campaignLevels, todayStr, solvedCount, unlockedSkins } from '../levels.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';
import { openSettings } from './settings.js';

const SVGNS = 'http://www.w3.org/2000/svg';

/** "Michis" as an appliqué: wool letters with a dashed rose stitch along the edge. */
function wordmark() {
  const title = h('h1', { class: 'wordmark', 'aria-label': 'Michis' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 270 86');
  svg.setAttribute('aria-hidden', 'true');
  const attrs = 'x="135" y="68" text-anchor="middle" font-size="76" font-weight="700" letter-spacing="1"';
  svg.innerHTML = `<g font-family="Fredoka, ui-rounded, system-ui, sans-serif">
    <text ${attrs} fill="#FFF4E0" stroke="#FFF4E0" stroke-width="7" stroke-linejoin="round" opacity=".96">Michis</text>
    <text ${attrs} fill="none" stroke="#F47C9C" stroke-width="1.8" stroke-dasharray="4 4.5" stroke-linecap="round">Michis</text></g>`;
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
    h('div', { class: 'patch p1' }), cat, h('span', { class: 'zz' }, 'z'), h('span', { class: 'zz b' }, 'z'));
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
        svg.setAttribute('viewBox', '0 0 214 14');
        svg.innerHTML = '<path d="M4 8 C30 2 50 13 80 7 S130 2 160 8 S196 11 210 6" fill="none" stroke="#F47C9C" stroke-width="3" stroke-linecap="round" stroke-dasharray="7 8"/>';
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
