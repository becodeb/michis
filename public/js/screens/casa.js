// The cat house: nothing in the game mentions it. It is loaded when somebody gets here (js/main.js), never before.
import { h } from '../ui.js';
import * as store from '../storage.js';
import { iconEl } from '../art.js';
import { unlockedSkins, isMedalLevel, bestDone } from '../progress.js';
import { setBar } from '../theme.js';
import { sfx } from '../audio.js';
import { back } from '../nav.js';
import { createHouse } from '../casa/house.js';
import { moment } from '../casa/when.js';
import { guests } from '../casa/guests.js';

const css = new URL('../../casa.css', import.meta.url).href;
/** The stylesheet comes with the screen, once, and is there before the screen shows. */
const styled = () => new Promise((done, fail) => {
  if (document.querySelector('link[data-casa]')) { done(); return; }
  const link = h('link', { rel: 'stylesheet', href: css, 'data-casa': '' });
  link.onload = done;
  link.onerror = () => { link.remove(); fail(new Error('casa.css')); };
  document.head.append(link);
});

/** The medals won: the stored ones, or the ones the levels say for an old save (the larger of the two modes' counts). */
function medals() {
  const won = store.get().medals;
  if (won.length) return [...won].sort((a, b) => a - b);
  return Array.from({ length: bestDone() }, (_, i) => i + 1).filter(isMedalLevel);
}

export async function casaScreen() {
  await styled();
  setBar({ light: '#4F8C8B', dark: '#2F5557' });
  const room = h('div', { class: 'casa-room', role: 'img', 'aria-label': 'Tus michis en su casa' });
  const el = h('main', { class: 'screen casa', 'aria-label': 'La casa de los michis' }, room,
    h('button', { class: 'casa-back', type: 'button', 'aria-label': 'Volver', onclick: () => { sfx.button(); back('#/home'); } }, iconEl('back')));
  let made = null;
  // the room measures its box: it has to be on the page
  const frame = requestAnimationFrame(() => {
    made = createHouse(room, {
      cats: guests(unlockedSkins().map((s) => s.id), store.get().skin),
      wear: store.looks().wear,
      medals: medals(),
      now: moment(new Date(), location.search),
      found: store.casaFound(),
      onFind: store.addCasa,
      looks: store.looks().found,
      onLook: store.findLook,
    });
    el.house = made.house; // for the checks
  });
  return { el, destroy() { cancelAnimationFrame(frame); made?.destroy(); setBar(null); } };
}
