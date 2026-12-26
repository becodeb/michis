// Home: the cat in its room, the path of five levels with the current one, the week's streak and the next michi, one big "Jugar", and the
// daily challenge and friends as two tiles.
import { h, btn } from '../ui.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { catEl, setExpr, iconEl, skinById, mix } from '../art.js';
import { dress } from '../wear.js';
import { wordmark, lap, teller } from '../home-toys.js';
import { flameEl, medalEl } from '../badges.js';
import { todayStr, levelByNumber, calmLevel, sizeHint, calmSizeHint, fmtTime } from '../levels.js';
import { setBar } from '../theme.js';
import { nextTarget, unseenSkins } from '../progress.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';
import { burst } from '../fx.js';
import { openSettings } from './settings.js';
import { installPill, maybeAutoOpen } from '../install.js';
import { rankToday, homeLine, cacheFor } from '../daily-rank.js';

const ROOM_DARK = 0.4; // how much of the room colour the dark theme keeps (--room-keep in styles.css)
const PATH = 5; // levels come in blocks of five; the hard one of every ten closes a block, so it is seen coming

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function homeScreen() {
  const calm = store.calmOn(); // calm mode: its own level, and no daily challenge or friends (both are for the hard game)
  const num = calm ? store.calmNext() : store.nextLevel();
  const today = todayStr();
  const doneToday = !!store.get().daily[today];
  const streak = store.streakNow(today);
  let dead = false;

  const room = skinById(store.get().skin).room;
  setBar({ light: room, dark: mix('#1C1A2B', room, ROOM_DARK) });

  // sleeping hero: a tap wakes it (cute meow) and then opens the collection, where the michi is picked
  const cat = dress(catEl(store.get().skin, 'blink'), store.looks().wear);
  const undress = store.subscribe(() => dress(cat, store.looks().wear)); // changed in the settings, over this screen
  const fresh = unseenSkins().length > 0;
  const swap = h('button', {
    class: `swap-badge${fresh ? ' fresh' : ''}`, type: 'button', 'aria-label': fresh ? 'Cambiar de michi, hay uno nuevo' : 'Cambiar de michi',
    onclick: () => { sfx.button(); go('#/collection'); },
  }, h('span', { class: 'disc' }, iconEl('paw')), fresh ? h('i', { class: 'dot' }) : null);
  const nap = h('div', { class: 'nap' },
    h('div', { class: 'patch' }), cat, h('span', { class: 'zz' }, 'z'), h('span', { class: 'zz b' }, 'z'), swap);
  let opening = null;
  const wake = () => {
    if (opening) return;
    nap.querySelector('.bubble')?.remove();
    nap.classList.remove('awake');
    void nap.offsetWidth;
    nap.classList.add('awake');
    setExpr(cat, 'happy');
    sfx.meow();
    nap.append(h('span', { class: 'bubble' }, '¡Miau!'));
    opening = setTimeout(() => go('#/collection'), 300);
  };
  const news = teller(nap);
  const letGo = lap(nap, cat, { onTap: wake, onPurr: () => { if (store.findLook('bufanda')) news.tell(1700); } });
  const name = wordmark(() => { if (store.findLook('color')) { api.syncProfile(); news.tell(1100); } });

  const flap = catFlap();

  const size = h('p', { class: 'board-hint' }, ' ');
  const setSize = () => { const n = calm ? calmSizeHint(num) : sizeHint(num); size.textContent = n ? `Tablero ${n}×${n}` : ' '; };
  setSize();

  // the path: the block of five levels the current one belongs to
  const first = num - ((num - 1) % PATH);
  const steps = Array.from({ length: PATH }, (_, k) => first + k);
  const nodes = steps.map((n) => {
    if (n === num) return h('li', { class: 'now' }, h('div', { class: 'level-no' }, h('span', null, 'Nivel'), h('b', { class: String(n).length > 3 ? 'long' : '' }, n)));
    return h('li', { class: n < num ? 'done' : '' }, n < num ? iconEl('check') : h('span', null, n));
  });
  const path = h('ol', { class: 'path', 'aria-label': `Niveles ${first} a ${first + PATH - 1}` }, nodes);
  // which ones are hard: the packs may not be there (offline), then the path simply does not tell
  steps.forEach((n, k) => {
    if (n < num) return;
    (calm ? calmLevel(n) : levelByNumber(n)).then((lv) => {
      if (dead) return;
      if (n === num) size.textContent = `Tablero ${lv.n}×${lv.n}`;
      if (!lv.hard) return;
      nodes[k].classList.add('hard', `h${lv.hard}`);
      nodes[k].append(flameEl());
      if (n === num) size.append(' · ', h('span', { class: `hard-tag h${lv.hard}` }, lv.hard === 2 ? 'Nivel muy difícil' : 'Nivel difícil'));
      else nodes[k].setAttribute('aria-label', `Nivel ${n}, ${lv.hard === 2 ? 'muy difícil' : 'difícil'}`);
    }).catch(() => {});
  });

  // the streak: how many days, and this week day by day
  const week = h('div', { class: 'week', 'aria-hidden': 'true' }, store.streakWeek(today).map((d, k) => h('span', { class: `${d.played ? 'on' : ''}${d.today ? ' today' : ''}` },
    h('small', null, 'LMMJVSD'[k]), h('i', null, d.played ? iconEl('paw') : null))));
  const streakRow = h('div', { class: `streak${streak.cur ? '' : ' none'}`, role: 'group', 'aria-label': streak.cur ? `Racha de ${plural(streak.cur, 'día', 'días')}` : 'Racha' },
    flameEl(),
    h('div', { class: 'streak-count' },
      h('p', null, h('b', null, streak.cur || ''), h('span', null, streak.cur ? (streak.cur === 1 ? 'día' : 'días') : 'Tu racha')),
      h('small', { class: streak.playedToday ? '' : 'todo' }, !streak.cur ? 'Empieza hoy' : streak.playedToday ? 'de racha' : 'Jugá hoy para seguir la racha')),
    week);

  // progress toward the next michi (or medal after the last one)
  const target = nextTarget();
  const sil = target.kind === 'skin' ? catEl(target.skin.id, 'blink', 'sil') : medalEl(target.medal, 'sil-medal');
  const bar = h('button', { class: 'next-bar', type: 'button', onclick: () => { sfx.button(); go('#/collection'); } },
    h('span', { class: 'sil-wrap' }, sil),
    h('span', { class: 'next-text' },
      h('span', null, `${target.kind === 'skin' ? 'Próximo michi' : 'Próxima medalla'} en ${plural(target.remaining, 'nivel', 'niveles')}`),
      h('span', { class: 'meter' }, h('i', { style: `width:${Math.max(4, Math.round(target.ratio * 100))}%` }))));

  /** The daily challenge and friends tiles: only in the normal game. */
  function makeTiles() {
    const nudge = h('span', { class: 'nudge', hidden: true });
    const friendsBtn = h('button', { class: 'btn tile friends', type: 'button', onclick: () => { sfx.button(); go('#/friends'); } },
      h('span', { class: 'tile-ic' }, iconEl('friends')), h('b', null, 'Amigos'), h('span', { class: 'tile-sub' }, store.get().player ? 'Mirá cómo van' : 'Jugá contra ellos'), nudge);
    const showNudge = (n) => {
      if (!n || dead) return;
      nudge.textContent = n.text;
      friendsBtn.classList.toggle('win', !!n.passed);
      friendsBtn.classList.add('has-line');
      nudge.hidden = false;
      if (n.passed) burst(friendsBtn.getBoundingClientRect(), 24);
    };
    showNudge(store.get().nudge);

    // the second line of the daily button comes from the cached friends at once; the fetch the nudge already makes updates it in place
    const dailyLine = h('span', { class: 'daily-line', hidden: true });
    const paintDaily = () => {
      const d = store.get();
      const c = d.player ? cacheFor(d.friends, today) : null;
      const me = d.player ? { id: d.player.id, name: d.player.name, catSkin: d.skin, daily: null } : null;
      const line = c && c.friends.length ? homeLine(rankToday(me, c.friends, d.daily[today])) : null;
      dailyLine.hidden = !line;
      dailyLine.textContent = line ? line.text : '';
      dailyLine.classList.toggle('invite', !!(line && line.invite));
      dailyBtn.classList.toggle('has-line', !!line);
      dailyBtn.classList.toggle('has-invite', !!(line && line.invite));
    };
    computeNudge().then((n) => { showNudge(n); if (!dead) paintDaily(); }).catch(() => {});

    const myTime = store.get().daily[today];
    const dailyBtn = h('button', { class: 'btn tile daily', type: 'button', onclick: () => { sfx.button(); go('#/daily'); } },
      h('span', { class: 'tile-ic' }, iconEl(doneToday ? 'check' : 'calendar')), h('b', null, 'Desafío del día'),
      h('span', { class: 'tile-sub' }, doneToday ? `Listo en ${fmtTime(myTime.ms)}` : 'El mismo para todos'), dailyLine);

    paintDaily();
    return h('div', { class: 'tiles' }, dailyBtn, friendsBtn);
  }

  const el = h('main', { class: 'screen home', style: `--room:${room}` },
    h('div', { class: 'scene' }, name.el, flap, nap),
    installPill(),
    calm ? null : crownChip(),
    h('button', { class: 'icon-btn gear', type: 'button', 'aria-label': 'Ajustes', onclick: () => { sfx.button(); openSettings(); } }, iconEl('gear')),
    path, size,
    h('div', { class: 'home-actions' },
      h('div', { class: 'goals' }, streakRow, bar),
      btn(`Jugar nivel ${num}`, 'primary', () => go(`#/${calm ? 'calm' : 'play'}/${num}`)),
      calm ? null : makeTiles()));
  const autoT = setTimeout(maybeAutoOpen, 700); // after the win sheet has gone, never on top of another sheet
  news.tell(1000);
  return { el, destroy() { dead = true; undress(); setBar(null); news.stop(); letGo(); name.stop(); clearTimeout(opening); clearTimeout(autoT); } };
}

/** The cat's own door, in a corner of the wall. It is just there: the first touch swings it, the second wakes somebody up, the third... */
function catFlap() {
  let touches = 0;
  const el = h('button', { class: 'cat-flap', type: 'button', 'aria-label': 'Gatera' }, h('span', { class: 'hole' }, h('i'), h('i')), h('span', { class: 'leaf' }, iconEl('paw')));
  el.onclick = () => {
    touches += 1;
    if (touches > 2) { sfx.button(); go('#/casa'); return; }
    if (touches === 1) sfx.button(); else sfx.meow(4);
    el.classList.remove('swing', 'awake');
    void el.offsetWidth;
    el.classList.add(touches === 1 ? 'swing' : 'awake');
  };
  return el;
}

/** How many crowns so far (a level without hints or errors is one); it opens the collection. Nothing until the first. */
function crownChip() {
  const k = store.crowns();
  return k ? h('button', { class: 'crown-chip', type: 'button', 'aria-label': plural(k, 'corona', 'coronas'), onclick: () => { sfx.button(); go('#/collection'); } }, iconEl('crown'), h('b', null, k)) : null;
}

/**
 * From my friends: "¡Pasaste a X!" once when I overtook a friend since the last check, else how far the
 * closest friend ahead is. Cached for offline (the "passed" message is never cached, so it shows once).
 */
async function computeNudge() {
  const d = store.get();
  if (!d.player) return null;
  let data;
  try { data = await api.getFriends(todayStr()); store.setFriends({ ...data, date: todayStr() }); } catch { return d.nudge; }
  const mine = Math.max(store.levelsDone(), data.me.levelsDone);
  const friends = data.friends;
  const better = friends.filter((f) => f.levelsDone > mine).sort((a, b) => a.levelsDone - b.levelsDone)[0];
  const passed = friends.filter((f) => f.levelsDone < mine && (d.ahead || []).includes(f.id)).sort((a, b) => b.levelsDone - a.levelsDone)[0];
  store.setAhead(friends.filter((f) => f.levelsDone > mine).map((f) => f.id));
  const base = better ? { text: `Te faltan ${better.levelsDone - mine + 1} para pasar a ${better.name}` }
    : friends.length ? { text: 'Vas primero entre tus amigos' } : null;
  store.setNudge(base);
  return passed ? { text: `¡Pasaste a ${passed.name}!`, passed: true } : base;
}
