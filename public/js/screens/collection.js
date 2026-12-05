// Collection: the 10 skins; locked ones are silhouettes.
import { h } from '../ui.js';
import { SKINS, CHAPTER_NAMES, catEl, iconEl } from '../art.js';
import { skinUnlocked, unlockedSkins } from '../levels.js';
import { go } from '../nav.js';

export function collectionScreen() {
  const grid = h('div', { class: 'skin-grid' });
  SKINS.forEach((s, i) => {
    const ok = skinUnlocked(i);
    grid.append(h('div', { class: `skin${ok ? '' : ' locked'}` },
      catEl(s.id, ok ? 'normal' : 'blink', ok ? 'live' : ''),
      h('b', null, ok ? s.name : 'Michi dormido'),
      h('span', null, ok ? (i === 0 ? 'Desde el principio' : `Capítulo ${i}`) : `Completá ${CHAPTER_NAMES[i - 1]}`)));
  });
  const el = h('main', { class: 'screen' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => go('#/home') }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, 'Michis'), h('p', { class: 'sub' }, `${unlockedSkins().length} de ${SKINS.length}`)), h('span')),
    h('div', { class: 'scroll' }, grid));
  return { el, destroy() {} };
}
