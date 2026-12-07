// Collection: the 10 skins; locked ones are silhouettes.
import { h } from '../ui.js';
import { SKINS, catEl, iconEl } from '../art.js';
import { medalEl } from '../badges.js';
import * as store from '../storage.js';
import { skinUnlocked, unlockedSkins, SKIN_AT, nextMedalAfter, solvedCount } from '../progress.js';
import { go, back } from '../nav.js';

export function collectionScreen() {
  const grid = h('div', { class: 'skin-grid' });
  SKINS.forEach((s, i) => {
    const ok = skinUnlocked(i);
    grid.append(h('div', { class: `skin${ok ? '' : ' locked'}` },
      catEl(s.id, ok ? 'normal' : 'blink', ok ? 'live' : ''),
      h('b', null, ok ? s.name : 'Michi dormido'),
      h('span', null, ok ? (i === 0 ? 'Desde el principio' : `Nivel ${SKIN_AT[i]}`) : `Resolvé ${SKIN_AT[i]} niveles`)));
  });
  const el = h('main', { class: 'screen' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => back('#/home') }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, 'Michis'), h('p', { class: 'sub' }, `${unlockedSkins().length} de ${SKINS.length}`)), h('span')),
    h('div', { class: 'scroll' }, grid, medalsSection()));
  return { el, destroy() {} };
}

function medalsSection() {
  const medals = store.get().medals.slice().sort((a, b) => a - b);
  const sec = h('section', { class: 'medals' }, h('h3', null, 'Medallas'));
  if (!medals.length) {
    sec.append(h('p', { class: 'empty small' }, `La primera medalla es en el nivel ${nextMedalAfter(solvedCount())}.`));
  } else {
    sec.append(h('div', { class: 'medal-grid' }, medals.map((n) => h('div', { class: 'medal-item' }, medalEl(n), h('span', null, `Nivel ${n}`)))));
  }
  return sec;
}
