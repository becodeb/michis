// Entry point: sprites, settings, level packs, hash router, launch links and, once the first screen is up, sounds and service worker.
import { installSprites } from './art.js';
import { initTheme } from './theme.js';
import { startIdleLife, warmCrosses } from './board.js';
import * as store from './storage.js';
import { loadLevels, levelByNumber, calmLevel, dailyLevel, todayStr, fmtTime, campaignCount } from './levels.js';
import { setEnabled, setMusic, unlock, warmup, soundsSettled } from './audio.js';
import { h, openSheet, btn } from './ui.js';
import { go, pending } from './nav.js';
import * as api from './api.js';
import { initInstall } from './install.js';
import { startUpdates } from './update.js';
import { start as startPlays } from './plays.js';
import { homeScreen } from './screens/home.js';
import { gameScreen } from './screens/game.js';
import { friendsScreen } from './screens/friends.js';
import { collectionScreen } from './screens/collection.js';

initInstall(); // before anything awaits: beforeinstallprompt fires only once
const app = document.getElementById('app');
let current = null;

// settings drive audio and haptics globally
setEnabled(store.settings().sound);
setMusic(store.settings().music);
initTheme();
// calm mode: a class on the page for its bigger text, and a home that is rebuilt (under the open settings sheet) when it flips
let calmWas = store.calmOn();
document.documentElement.classList.toggle('calm', calmWas);
store.subscribe((d) => {
  setEnabled(d.settings.sound);
  setMusic(d.settings.music);
  const calm = !!d.settings.calm;
  document.documentElement.classList.toggle('calm', calm);
  if (calm === calmWas) return; // any other save leaves the screen alone
  calmWas = calm;
  if (current && current.el.classList.contains('home')) render();
});

for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { once: false, passive: true });
for (const ev of ['gesturestart', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault());

async function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [name, arg] = raw.split('/');
  switch (name) {
    case 'play': {
      const num = parseInt(arg, 10);
      const ch = pending.playChallenge && pending.playChallenge.num === num ? pending.playChallenge : null;
      // only the current level (or a friend's challenge) can be played: there is no level selector
      if (!(num >= 1) || (!ch && num > store.nextLevel())) { history.replaceState(history.state, '', '#/home'); return homeScreen(); }
      const level = await levelByNumber(num);
      return gameScreen({ level, mode: 'campaign', challenge: ch });
    }
    case 'calm': {
      const num = parseInt(arg, 10);
      // like 'play': only the current calm level (or one behind it), and only while the mode is on
      const home = () => { history.replaceState(history.state, '', '#/home'); return homeScreen(); };
      if (!store.calmOn() || !(num >= 1) || num > store.calmNext()) return home();
      let level;
      try { level = await calmLevel(num); } catch (e) { console.error(e); return home(); } // offline without the pack: nothing happened here
      return gameScreen({ level, mode: 'calm' });
    }
    case 'daily': return gameScreen({ level: dailyLevel(), mode: 'daily', date: todayStr() });
    case 'friends': return friendsScreen();
    case 'group': return friendsScreen(); // old group links just open the friends list
    case 'collection': return collectionScreen();
    case 'casa':
      try { return await (await import('./screens/casa.js')).casaScreen(); } catch (e) { console.error(e); }
      history.replaceState(history.state, '', '#/home'); // it could not be loaded: nothing happened here
      return homeScreen();
    default: return homeScreen();
  }
}

// another window finished a level: this one's home must not offer it again
store.onOutside(() => { if (current && current.el.classList.contains('home') && !document.querySelector('.sheet-back')) render(); });

/**
 * The app opened on a level that is already finished: it was closed on the win sheet, whose address is still that level's. Playing it
 * again from zero looks like a lost game, so it opens at home, unless that level was being played again and is half way.
 */
function leaveFinished() {
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const num = parseInt(arg, 10);
  const finished = { play: () => num < store.nextLevel(), calm: () => num < store.calmNext(), daily: () => !!store.get().daily[todayStr()] }[name];
  const key = { play: `n:${num}`, calm: `t:${num}`, daily: `d:${todayStr()}` }[name];
  if (finished && finished() && !store.hasGame(key)) history.replaceState(history.state, '', '#/home');
}

let renderToken = 0;
async function render() {
  const token = ++renderToken;
  let next;
  try { next = await route(); } catch (e) { console.error(e); next = homeScreen(); }
  if (token !== renderToken) { next.destroy(); return; } // a newer navigation won
  const prev = current;
  if (prev) {
    prev.el.classList.add('out');
    prev.destroy();
    setTimeout(() => prev.el.remove(), 150);
  }
  current = next;
  app.append(current.el);
}

function challengeSheet(c) {
  const who = c.de || 'Un amigo';
  const root = h('div', null,
    h('h2', null, 'Un reto para vos'),
    h('p', { class: 'lead' }, `${who} resolvió el nivel ${c.num} en ${fmtTime(c.t)}. ¿Le ganás?`),
    h('div', { class: 'actions' },
      btn('Jugar', 'primary', () => { pending.playChallenge = c; sheet.close(); go(`#/play/${c.num}`); }),
      btn('Ahora no', 'ghost', () => sheet.close())));
  const sheet = openSheet(root);
}

function readLaunchLinks() {
  const q = new URLSearchParams(location.search);
  const amigo = q.get('amigo');
  const grupo = q.get('grupo');
  const reto = q.get('reto');
  if (!amigo && !grupo && !reto) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  if (amigo) { pending.invite = amigo.trim().toUpperCase().slice(0, 8); return () => go('#/friends'); }
  if (grupo) return () => go('#/friends');
  const t = parseInt(q.get('t'), 10);
  const num = parseInt(reto, 10);
  if (num >= 1 && t > 0) return () => challengeSheet({ num, t, de: (q.get('de') || '').slice(0, 16) });
  return null;
}

const idle = (fn, timeout) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout }) : setTimeout(fn, 200));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What the first screen does not need waits until it is up and the browser is idle (or the first touch, whichever comes first):
// the sounds, then the service worker, whose precache would otherwise compete with both for the network.
let deferred = false;
function startDeferred() {
  if (deferred) return;
  deferred = true;
  warmup();
  warmCrosses();
  startPlays(); // the queue of finished levels and, once per install, the times the phone already had
  Promise.race([soundsSettled(), sleep(4000)]).then(() => idle(startUpdates, 3000));
  // installed: ask the system not to clear the stored game when the phone runs low on space
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});
}

async function start() {
  installSprites();
  await loadLevels();
  store.migrate(campaignCount(), todayStr());
  const launch = readLaunchLinks();
  window.addEventListener('hashchange', render);
  if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/home');
  leaveFinished();
  window.addEventListener('pointerdown', startDeferred, { once: true, passive: true });
  render().then(() => idle(startDeferred, 1500));
  if (launch) launch();
  startIdleLife();
  api.syncProfile();
}

start();
