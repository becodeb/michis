// Chapters: a quilt strip per chapter with its 20 level buttons.
import { h } from '../ui.js';
import { catEl, iconEl, iconEl as icon, FABRICS } from '../art.js';
import * as store from '../storage.js';
import { chapters, levelUnlocked, chapterDone, firstUnsolvedIndex, skinUnlocked } from '../levels.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';

export function chaptersScreen() {
  const skin = store.get().skin;
  const cur = firstUnsolvedIndex();
  const list = h('div', { class: 'scroll' });
  let curEl = null;
  for (const ch of chapters()) {
    const open = levelUnlocked(ch.start);
    const color = FABRICS[(ch.index * 3) % FABRICS.length];
    const grid = h('div', { class: 'levels' });
    ch.levels.forEach((lv, k) => {
      const idx = ch.start + k;
      const rec = store.get().progress.solved[lv.id];
      const unlocked = levelUnlocked(idx);
      const classes = ['lv'];
      let inner;
      if (rec) {
        inner = [catEl(skin, 'happy'), h('small', null, idx + 1), rec.hints === 0 ? icon('crown', 'crown') : null];
      } else if (idx === cur) {
        classes.push('cur'); inner = [idx + 1];
      } else if (unlocked) {
        inner = [idx + 1];
      } else {
        classes.push('locked'); inner = [icon('lock')];
      }
      const b = h('button', { class: classes.join(' '), type: 'button', 'aria-label': `Nivel ${idx + 1}`, onclick: () => { sfx.button(); go(`#/play/${lv.id}`); } }, ...inner);
      if (idx === cur) curEl = b;
      grid.append(b);
    });
    const unlockSk = ch.skin;
    list.append(h('section', { class: `chapter${open ? '' : ' locked'}`, style: `--ch:${color}` },
      h('div', { class: 'chap-head' },
        h('div', { class: 'chap-num' }, ch.index + 1),
        h('div', null, h('h3', null, ch.name), h('p', null, `${ch.n}×${ch.n}${unlockSk ? `, desbloquea a ${unlockSk.name}` : ''}`)),
        unlockSk ? h('div', { class: `chap-skin${skinUnlocked(ch.index + 1) ? '' : ' lockedskin'}` }, catEl(unlockSk.id)) : null),
      grid));
  }
  const el = h('main', { class: 'screen' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => go('#/home') }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, 'Capítulos')), h('span')),
    list);
  setTimeout(() => curEl && curEl.scrollIntoView({ block: 'center' }), 30);
  return { el, destroy() {} };
}
