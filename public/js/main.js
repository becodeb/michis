// Entry point: sprites, settings, level packs, hash router, launch links and service worker.
import { installSprites } from './art.js';
import { initTheme } from './theme.js';
import { startIdleLife } from './board.js';
import * as store from './storage.js';
import { loadLevels, levelById, levelNumber, dailyLevel, todayStr, fmtTime, campaignLevels, levelUnlocked } from './levels.js';
import { setEnabled, unlock } from './audio.js';
import { h, openSheet, btn } from './ui.js';
import { go, pending } from './nav.js';
import * as api from './api.js';
import { homeScreen } from './screens/home.js';
import { chaptersScreen } from './screens/chapters.js';
import { gameScreen } from './screens/game.js';
import { friendsScreen, groupScreen } from './screens/friends.js';
import { collectionScreen } from './screens/collection.js';

const app = document.getElementById('app');
let current = null;

// settings drive audio and haptics globally
setEnabled(store.settings().sound);
initTheme();
store.subscribe((d) => setEnabled(d.settings.sound));

for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { once: false, passive: true });
for (const ev of ['gesturestart', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault());

function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [name, arg] = raw.split('/');
  const level = (id) => levelById(id);
  switch (name) {
    case 'chapters': return chaptersScreen();
    case 'play': {
      const lv = level(arg);
      if (!lv) return homeScreen();
      const ch = pending.playChallenge && pending.playChallenge.id === lv.id ? pending.playChallenge : null;
      const at = campaignLevels().findIndex((l) => l.id === lv.id);
      if (!ch && at >= 0 && !levelUnlocked(at)) { history.replaceState(null, '', '#/chapters'); return chaptersScreen(); }
      return gameScreen({ level: lv, mode: 'campaign', challenge: ch });
    }
    case 'daily': return gameScreen({ level: dailyLevel(), mode: 'daily', date: todayStr() });
    case 'friends': return friendsScreen();
    case 'group': return groupScreen(arg);
    case 'collection': return collectionScreen();
    default: return homeScreen();
  }
}

function render() {
  const prev = current;
  if (prev) {
    prev.el.classList.add('out');
    prev.destroy();
    setTimeout(() => prev.el.remove(), 150);
  }
  current = route();
  app.append(current.el);
}

function challengeSheet(c) {
  const lv = levelById(c.id);
  if (!lv) return;
  const who = c.de || 'Un amigo';
  const root = h('div', null,
    h('h2', null, 'Un reto para vos'),
    h('p', { class: 'lead' }, `${who} resolvió el nivel ${levelNumber(c.id)} en ${fmtTime(c.t)}. ¿Le ganás?`),
    h('div', { class: 'actions' },
      btn('Jugar', 'primary', () => { pending.playChallenge = c; sheet.close(); go(`#/play/${c.id}`); }),
      btn('Ahora no', 'ghost', () => sheet.close())));
  const sheet = openSheet(root);
}

function readLaunchLinks() {
  const q = new URLSearchParams(location.search);
  const grupo = q.get('grupo');
  const reto = q.get('reto');
  if (!grupo && !reto) return null;
  history.replaceState(null, '', location.pathname + location.hash);
  if (grupo) { pending.group = grupo.trim().toUpperCase().slice(0, 8); return () => go('#/friends'); }
  const t = parseInt(q.get('t'), 10);
  if (reto && t > 0) return () => challengeSheet({ id: reto, t, de: (q.get('de') || '').slice(0, 16) });
  return null;
}

async function start() {
  installSprites();
  await loadLevels();
  const launch = readLaunchLinks();
  window.addEventListener('hashchange', render);
  if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/home');
  render();
  if (launch) launch();
  startIdleLife();
  api.syncProfile();
  if ('serviceWorker' in navigator) {
    // the build id comes from the server-templated <meta name="build">; sw.js is re-fetched per build
    const build = document.querySelector('meta[name="build"]')?.content || '';
    navigator.serviceWorker.register(`/sw.js?b=${encodeURIComponent(build)}`).catch(() => {});
  }
}

start();
