// Home: the current level number, one big "Jugar", streak, next-michi progress and a friends nudge.
import { h, btn } from '../ui.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { catEl, setExpr, iconEl } from '../art.js';
import { flameEl, medalEl } from '../badges.js';
import { todayStr, levelByNumber, sizeHint } from '../levels.js';
import { nextTarget, unseenSkins } from '../progress.js';
import { sfx } from '../audio.js';
import { go } from '../nav.js';
import { burst } from '../fx.js';
import { openSettings } from './settings.js';
import { installPill, maybeAutoOpen } from '../install.js';
import { rankToday, homeLine, cacheFor } from '../daily-rank.js';

const SVGNS = 'http://www.w3.org/2000/svg';

function wordmark() {
  const title = h('h1', { class: 'wordmark', 'aria-label': 'Michis' });
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 250 80');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<text x="125" y="64" text-anchor="middle" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-size="74" font-weight="700" letter-spacing="1" fill="currentColor">Michis</text>';
  title.append(svg);
  return title;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function homeScreen() {
  const num = store.nextLevel();
  const today = todayStr();
  const doneToday = !!store.get().daily[today];
  const streak = store.streakNow(today);
  let dead = false;

  // sleeping hero: a tap wakes it (cute meow) and then opens the collection, where the michi is picked
  const cat = catEl(store.get().skin, 'blink');
  const fresh = unseenSkins().length > 0;
  const swap = h('button', {
    class: `swap-badge${fresh ? ' fresh' : ''}`, type: 'button', 'aria-label': fresh ? 'Cambiar de michi, hay uno nuevo' : 'Cambiar de michi',
    onclick: () => { sfx.button(); go('#/collection'); },
  }, h('span', { class: 'disc' }, iconEl('paw')), fresh ? h('i', { class: 'dot' }) : null);
  const nap = h('div', { class: 'nap' },
    h('div', { class: 'patch' }), cat, h('span', { class: 'zz' }, 'z'), h('span', { class: 'zz b' }, 'z'), swap);
  let t = null;
  let opening = null;
  nap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.swap-badge') || opening) return;
    clearTimeout(t);
    nap.querySelector('.bubble')?.remove();
    nap.classList.remove('awake');
    void nap.offsetWidth;
    nap.classList.add('awake');
    setExpr(cat, 'happy');
    sfx.meow();
    nap.append(h('span', { class: 'bubble' }, '¡Miau!'));
    opening = setTimeout(() => go('#/collection'), 300);
  });

  const size = h('p', { class: 'board-hint' }, ' ');
  const setSize = () => { const n = sizeHint(num); size.textContent = n ? `Tablero ${n}×${n}` : ' '; };
  setSize();
  levelByNumber(num).then((lv) => {
    if (dead) return;
    size.textContent = `Tablero ${lv.n}×${lv.n}`;
    if (lv.hard) size.append(' · ', h('span', { class: `hard-tag h${lv.hard}` }, 'Próximo: ', lv.hard === 2 ? 'Muy difícil' : 'Difícil'));
  }).catch(() => {});

  const streakRow = streak.cur > 0
    ? h('div', { class: 'streak' },
      h('div', { class: 'streak-count' }, flameEl(), h('b', null, streak.cur), h('span', null, streak.cur === 1 ? 'día de racha' : 'días de racha')),
      streak.playedToday ? null : h('p', null, 'Jugá hoy para no perder tu racha'))
    : null;

  // progress toward the next michi (or medal after the last one)
  const target = nextTarget();
  const sil = target.kind === 'skin' ? catEl(target.skin.id, 'blink', 'sil') : medalEl(target.medal, 'sil-medal');
  const bar = h('button', { class: 'next-bar', type: 'button', onclick: () => { sfx.button(); go('#/collection'); } },
    h('span', { class: 'sil-wrap' }, sil),
    h('span', { class: 'next-text' },
      h('span', null, `${target.kind === 'skin' ? 'Próximo michi' : 'Próxima medalla'} en ${plural(target.remaining, 'nivel', 'niveles')}`),
      h('span', { class: 'meter' }, h('i', { style: `width:${Math.max(4, Math.round(target.ratio * 100))}%` }))));

  const nudge = h('button', { class: 'nudge', type: 'button', hidden: true });
  const showNudge = (n) => {
    if (!n || dead) return;
    nudge.textContent = n.text;
    nudge.classList.toggle('win', !!n.passed);
    nudge.hidden = false;
    nudge.onclick = () => { sfx.button(); go('#/friends'); };
    if (n.passed) burst(nudge.getBoundingClientRect(), 24);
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

  const dailyBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/daily'); } },
    h('span', null, 'Desafío del día'), doneToday ? h('span', { class: 'badge done' }, iconEl('check')) : null, dailyLine);
  const friendsBtn = h('button', { class: 'btn sec', type: 'button', onclick: () => { sfx.button(); go('#/friends'); } },
    h('span', null, 'Amigos'), iconEl('friends'));

  paintDaily();
  const el = h('main', { class: 'screen home' },
    installPill(),
    h('button', { class: 'icon-btn gear', type: 'button', 'aria-label': 'Ajustes', onclick: () => { sfx.button(); openSettings(); } }, iconEl('gear')),
    h('div', { class: 'home-top' },
      wordmark(),
      nap,
      h('div', { class: 'level-no' }, h('span', null, 'Nivel'), h('b', null, num)),
      size,
      streakRow,
      nudge),
    h('div', { class: 'home-actions' },
      bar,
      btn('Jugar', 'primary', () => go(`#/play/${num}`)),
      dailyBtn,
      friendsBtn));
  const autoT = setTimeout(maybeAutoOpen, 700); // after the win sheet has gone, never on top of another sheet
  return { el, destroy() { dead = true; clearTimeout(t); clearTimeout(opening); clearTimeout(autoT); } };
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
