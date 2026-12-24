// Friends: name step, then one list (me included) sorted by level, invite link and long-press remove.
import { h, btn, openSheet, toast } from '../ui.js';
import { flameEl } from '../badges.js';
import { catEl, iconEl, skinById } from '../art.js';
import { dress } from '../wear.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { todayStr } from '../levels.js';
import { sfx } from '../audio.js';
import { go, back, pending } from '../nav.js';
import { rankToday, cacheFor } from '../daily-rank.js';
import { rankList, avatar } from '../daily-rank-view.js';

const topbar = (title, backTo, sub) => h('header', { class: 'topbar' },
  h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => back(backTo) }, iconEl('back')),
  h('div', { class: 'mid' }, h('h2', null, title), sub ? h('p', { class: 'sub' }, sub) : null), h('span'));

const offlineBox = (retry) => h('div', { class: 'empty' },
  catEl('nube', 'worried'),
  h('p', null, 'No hay conexión. Probá de nuevo en un rato.'),
  h('div', { style: 'margin-top:14px' }, btn('Reintentar', 'sec small', retry)));

const errMsg = (e) => (e && e.offline ? 'Sin conexión' : (e && e.message) || 'Algo salió mal');

function nameForm(onDone) {
  const input = h('input', { class: 'text-input', maxlength: 16, placeholder: 'Tu nombre', autocomplete: 'off', 'aria-label': 'Tu nombre' });
  const err = h('p', { class: 'lead', style: 'color:var(--rose);margin:8px 0 0;min-height:1.4em' });
  const go_ = btn('Seguir', 'primary', async () => {
    const name = input.value.trim().slice(0, 16);
    if (!name) { err.textContent = 'Escribí un nombre'; return; }
    go_.disabled = true;
    try {
      const p = await api.createPlayer(name);
      store.setPlayer({ id: p.id, token: p.token, name: p.name });
      api.syncProfile();
      onDone();
    } catch (e) {
      err.textContent = errMsg(e);
      go_.disabled = false;
    }
  });
  return h('div', { class: 'card hello-card' }, h('div', { class: 'hello', style: `--room:${skinById(store.get().skin).room}` }, dress(catEl(store.get().skin, 'normal', 'live'), store.looks().wear)), h('div', { class: 'stack' },
    h('h3', { style: 'font-size:22px;font-weight:600' }, '¿Cómo te llamás?'),
    h('p', { class: 'lead', style: 'text-align:left;margin:0' }, 'Tus amigos te van a ver con este nombre.'),
    input, err, go_));
}

const LONG_PRESS_MS = 500;

async function invite(code) {
  const url = `${location.origin}/?amigo=${code}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'Michis', text: 'Sumate a mis amigos en Michis', url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch { toast('No se pudo copiar el link'); }
}

export function friendsScreen() {
  const body = h('div', { class: 'scroll' });
  const el = h('main', { class: 'screen' }, topbar('Amigos', '#/home'), body);
  let dead = false;

  async function render() {
    body.replaceChildren();
    if (!store.get().player) { body.append(nameForm(render)); return; }
    if (pending.invite) {
      const code = pending.invite;
      pending.invite = null;
      try {
        const { friend } = await api.addFriend(code);
        toast(`Ahora sos amigo de ${friend.name}`);
      } catch (e) {
        if (e.status === 404) toast('Ese link de amigo no sirve');
        else if (e.offline) { pending.invite = code; toast(errMsg(e)); } // keep it for the next try
        else if (e.status !== 400) toast(errMsg(e)); // 400 is your own link or a full list: stay quiet
      }
      if (dead) return;
    }
    body.append(h('div', { class: 'empty' }, 'Cargando…'));
    try {
      const today = todayStr();
      const mine = store.get().daily[today];
      if (mine) await api.postDaily(today, mine.ms, mine.hints).catch(() => {});
      const data = await api.getFriends(today);
      if (dead) return;
      const fresh = { ...data, date: today };
      store.setFriends(fresh);
      draw(fresh, false);
    } catch (e) {
      if (dead) return;
      const cached = store.get().friends;
      if (cached) draw(cached, true);
      else { body.replaceChildren(offlineBox(render)); }
    }
  }

  function draw(data, offline) {
    body.replaceChildren();
    const meId = store.get().player.id;
    const me = { ...data.me, levelsDone: Math.max(data.me.levelsDone, store.levelsDone()) };
    const all = [me, ...data.friends].sort((a, b) => b.levelsDone - a.levelsDone);
    const inviteBtn = btn('Invitar amigo', 'primary', () => invite(data.me.invite), 'share');
    if (offline) body.append(h('p', { class: 'sub offline-note' }, 'Sin conexión: esto puede estar desactualizado.'));
    if (!data.friends.length) {
      body.append(h('div', { class: 'empty' }, dress(catEl(store.get().skin, 'normal', 'live'), store.looks().wear),
        h('p', null, 'Todavía no tenés amigos. Mandales tu link para jugar juntos.')));
    } else {
      // today's ranking, same component and order as the daily win sheet; only when somebody has a time today
      const today = todayStr();
      const c = cacheFor(data, today);
      const ranked = c ? rankToday({ id: meId, name: data.me.name, catSkin: store.get().skin, daily: null }, c.friends, store.get().daily[today]) : [];
      if (ranked.length) body.append(h('div', { class: 'rank-friends' }, h('h3', null, 'Hoy'), rankList(ranked, ranked.length)));
      const rows = h('div', { class: 'friend-list' });
      if (ranked.length) body.append(h('h3', null, 'Niveles'));
      for (const m of all) rows.append(row(m, m.id === meId));
      body.append(rows);
    }
    body.append(h('div', { class: 'invite-bar' }, inviteBtn));
  }

  function row(m, isMe) {
    const r = h('div', { class: `member${isMe ? ' me' : ''}` },
      avatar(m, 46, isMe),
      h('div', { class: 'name' }, m.name + (isMe ? ' (vos)' : ''),
        m.streak > 0 ? h('small', { class: 'streak-chip' }, flameEl(), m.streak === 1 ? '1 día seguido' : `${m.streak} días seguidos`) : null),
      h('div', { class: 'val' }, m.levelsDone, h('small', null, m.levelsDone === 1 ? 'nivel' : 'niveles')));
    if (!isMe) hold(r, () => removeSheet(m));
    return r;
  }

  function hold(node, fn) {
    let t = null;
    let x = 0;
    let y = 0;
    const stop = () => { clearTimeout(t); t = null; };
    node.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; stop(); t = setTimeout(() => { t = null; fn(); }, LONG_PRESS_MS); });
    node.addEventListener('pointermove', (e) => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(ev, stop);
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); });
  }

  function removeSheet(m) {
    const root = h('div', null,
      h('h2', null, `¿Quitar a ${m.name} de tus amigos?`),
      h('div', { class: 'actions' },
        btn('Quitar', 'primary', async () => {
          sheet.close();
          try { await api.removeFriend(m.id); } catch (e) { toast(errMsg(e)); return; }
          if (!dead) render();
        }),
        btn('Cancelar', 'ghost', () => sheet.close())));
    const sheet = openSheet(root);
  }

  render();
  return { el, destroy() { dead = true; } };
}
