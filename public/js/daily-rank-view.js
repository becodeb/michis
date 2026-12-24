// Render of today's ranking (logic in js/daily-rank.js): the compact list of the win sheet and the friends screen.
import { h } from './ui.js';
import { catEl, iconEl, skinById } from './art.js';
import { dress } from './wear.js';
import { looks } from './storage.js';
import { isNameColour } from './looks.js';
import { visibleRows, mss, headline } from './daily-rank.js';

/** Somebody's cat on the colour of its room (a cat this version does not know yet shows as the free one). Mine, with what it wears. */
export function avatar(m, px = 32, mine = false) {
  const s = skinById(m.catSkin);
  const cat = catEl(s.id, 'normal', '', { px });
  return h('div', { class: 'avatar', style: `--room:${s.room}` }, mine ? dress(cat, looks().wear) : cat);
}

/** Somebody's name in the colour they chose, when it is one this version knows. Mine is always what this device has. */
export function nameEl(m, mine = false) {
  const colour = mine ? looks().name : m.nameColor;
  const text = m.name + (mine ? ' (vos)' : '');
  return isNameColour(colour) ? h('span', { class: `nc nc-${colour}` }, text) : text;
}

/** Up to three rows (plus mine when further down): position, small cat, name, time. */
export function rankList(rows, max = 3) {
  const list = h('div', { class: 'rank-list' });
  for (const r of visibleRows(rows, max)) {
    list.append(h('div', { class: `member rank-row${r.isMe ? ' me' : ''}` },
      h('span', { class: 'rank' }, r.pos === 1 ? iconEl('crown', 'rank-crown') : r.pos),
      avatar(r, 32, r.isMe),
      h('div', { class: 'name' }, nameEl(r, r.isMe)),
      h('div', { class: 'val' }, mss(r.ms))));
  }
  return list;
}

/**
 * The "Hoy entre amigos" block of the daily win sheet. It reserves its height up front, so the update that follows the
 * network never moves what is below it much. `show({ rows, beaten })` fills it in place; `placeholder()` is the neutral line.
 */
export function dailyBlock() {
  const body = h('div', { class: 'rank-body' });
  const el = h('div', { class: 'rank-block' }, h('p', { class: 'rank-title' }, 'Hoy entre amigos'), body);
  return {
    el,
    placeholder() { body.replaceChildren(h('p', { class: 'rank-wait' }, 'Mirando cómo les fue a tus amigos…')); },
    show({ rows, beaten = null }) {
      const me = rows.find((r) => r.isMe);
      const text = headline(rows);
      if (!text) { body.replaceChildren(); return; }
      body.replaceChildren(
        h('p', { class: 'rank-head' }, text, me && me.pos === 1 && rows.length > 1 ? iconEl('crown', 'rank-crown') : null),
        rankList(rows),
        beaten ? h('p', { class: 'who rank-beat' }, `¡Le ganaste a ${beaten}!`) : null);
    },
    remove() { el.remove(); },
  };
}
