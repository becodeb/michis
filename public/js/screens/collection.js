// Collection = the cat picker: tap an unlocked michi to use it; locked ones are silhouettes.
import { h } from '../ui.js';
import { SKINS, catEl, setExpr, iconEl } from '../art.js';
import { dress } from '../wear.js';
import { medalEl } from '../badges.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { sfx, haptic, hapticPatterns } from '../audio.js';
import { skinUnlocked, unlockedSkins, SKIN_AT, SKIN_ORDER, nextMedalAfter, solvedCount } from '../progress.js';
import { back } from '../nav.js';

export function collectionScreen() {
  const grid = h('div', { class: 'skin-grid' });
  const fresh = new Set(unlockedSkins().map((s) => s.id).filter((id) => !store.seenSkins().includes(id)));
  const cards = [];
  let calm = null;
  let happy = null; // the cat smiling after the last tap
  const done = solvedCount();
  const next = SKIN_ORDER.find((i) => !skinUnlocked(i)); // the one that wakes up next shows how close it is
  SKIN_ORDER.forEach((i) => {
    const s = SKINS[i];
    const ok = skinUnlocked(i);
    const cat = catEl(s.id, ok ? 'normal' : 'blink', ok ? 'live' : 'sil', { px: 80, sil: !ok });
    const sub = h('span', { class: 'sub' });
    const card = h('button', {
      type: 'button', class: `skin${ok ? '' : ' locked'}${i === next ? ' next' : ''}`, style: `--room:${s.room}`,
      'aria-label': ok ? `Usar a ${s.name}` : `Michi dormido, se despierta en el nivel ${SKIN_AT[i]}`,
    }, h('span', { class: 'nook' }, cat), h('b', null, ok ? s.name : `Nivel ${SKIN_AT[i]}`), sub);
    let tag = ok && fresh.has(s.id) ? h('i', { class: 'new-tag' }, 'Nuevo') : null;
    if (tag) card.append(tag);
    cards.push({ s, i, ok, card, sub, cat });
    card.addEventListener('click', () => {
      if (!ok) {
        card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
        return;
      }
      if (store.get().skin !== s.id) { store.setSkin(s.id); api.syncProfile(); }
      sfx.cat();
      haptic(hapticPatterns().cat);
      if (tag) { tag.remove(); tag = null; }
      paint();
      cat.classList.remove('hop'); void cat.offsetWidth; cat.classList.add('hop');
      if (happy && happy !== cat) setExpr(happy, 'normal');
      happy = cat;
      setExpr(cat, 'happy');
      clearTimeout(calm);
      calm = setTimeout(() => setExpr(cat, 'normal'), 1300);
    });
    grid.append(card);
  });
  function paint() {
    const cur = store.get().skin;
    cards.forEach(({ s, i, ok, card, sub, cat }) => {
      const on = ok && s.id === cur;
      dress(cat, on ? store.looks().wear : null); // it goes with the one in use
      card.classList.toggle('on', on);
      card.setAttribute('aria-pressed', ok ? String(on) : 'false');
      sub.replaceChildren(...(on ? [iconEl('check'), 'En uso'] : [!ok ? (SKIN_AT[i] - done === 1 ? 'Falta 1' : `Faltan ${SKIN_AT[i] - done}`) : i === 0 ? 'El primero' : `Nivel ${SKIN_AT[i]}`]));
    });
  }
  paint();
  const el = h('main', { class: 'screen' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => back('#/home') }, iconEl('back')),
      h('div', { class: 'mid' }, h('h2', null, 'Elegí tu michi'), h('p', { class: 'sub' }, `${unlockedSkins().length} de ${SKINS.length}`)), h('span')),
    h('div', { class: 'scroll' }, crownsCard(done), grid, medalsSection()));
  // The "Nuevo" marks stay for the whole visit and are gone after it. Back fires popstate before the next
  // screen is built, so home already sees them as seen; destroy covers every other way out.
  const markAllSeen = () => store.markSeen(unlockedSkins().map((s) => s.id));
  window.addEventListener('popstate', markAllSeen);
  return {
    el,
    destroy() {
      clearTimeout(calm);
      window.removeEventListener('popstate', markAllSeen);
      markAllSeen();
    },
  };
}

/** Crowns so far, and how to win one. */
function crownsCard(done) {
  const k = store.crowns();
  return h('section', { class: `crowns${k ? '' : ' none'}` }, iconEl('crown'),
    h('div', null, h('b', null, k ? `${k} ${k === 1 ? 'corona' : 'coronas'}` : 'Todavía sin coronas'),
      h('span', null, done || k ? 'Ganás una por cada tablero sin pistas ni errores.' : 'Resolvé un tablero sin pistas ni errores y ganás la primera.')));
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
