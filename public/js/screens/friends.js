// Friends: name step, group list, create/join, and the group view.
import { h, btn, openSheet, toast, share } from '../ui.js';
import { catEl, iconEl, SKINS } from '../art.js';
import * as store from '../storage.js';
import * as api from '../api.js';
import { todayStr, fmtTime } from '../levels.js';
import { sfx } from '../audio.js';
import { go, pending } from '../nav.js';

const topbar = (title, backTo, sub) => h('header', { class: 'topbar' },
  h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => go(backTo) }, iconEl('back')),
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
  return h('div', null, h('div', { class: 'hello' }, catEl(store.get().skin, 'normal', 'live')), h('div', { class: 'card stack' },
    h('h3', { style: 'font-size:22px;font-weight:600' }, '¿Cómo te llamás?'),
    h('p', { class: 'lead', style: 'text-align:left;margin:0' }, 'Tus amigos te van a ver con este nombre.'),
    input, err, go_));
}

export function friendsScreen() {
  const body = h('div', { class: 'scroll' });
  const el = h('main', { class: 'screen' }, topbar('Amigos', '#/home'), body);
  let dead = false;

  async function render() {
    body.replaceChildren();
    if (!store.get().player) { body.append(nameForm(render)); return; }
    if (pending.group) {
      const code = pending.group;
      pending.group = null;
      try {
        await api.joinGroup(code);
        go(`#/group/${code}`);
        return;
      } catch (e) { toast(errMsg(e)); }
    }
    body.append(h('div', { class: 'empty' }, 'Cargando…'));
    try {
      const { groups } = await api.myGroups();
      if (dead) return;
      store.setGroups(groups);
      draw(groups);
    } catch (e) {
      if (dead) return;
      body.replaceChildren();
      const cached = store.get().groups;
      if (cached && cached.length) draw(cached);
      body.append(offlineBox(render));
    }
  }

  function draw(groups) {
    body.replaceChildren();
    const list = h('div', { class: 'stack' });
    if (!groups.length) {
      list.append(h('div', { class: 'empty' }, catEl(store.get().skin, 'normal', 'live'), h('p', null, 'Todavía no tenés grupos. Creá uno o unite con un código.')));
    }
    for (const g of groups) {
      list.append(h('button', { class: 'group-row', type: 'button', onclick: () => { sfx.button(); go(`#/group/${g.code}`); } },
        h('div', null, h('b', null, g.name), h('span', null, `${g.members} ${g.members === 1 ? 'integrante' : 'integrantes'}`)),
        iconEl('back')));
    }
    body.append(list, h('div', { class: 'row-between', style: 'margin-top:16px' },
      btn('Crear grupo', 'primary small', createSheet), btn('Unirme con código', 'sec small', joinSheet)));
  }

  function createSheet() {
    const input = h('input', { class: 'text-input', maxlength: 24, placeholder: 'Nombre del grupo', autocomplete: 'off' });
    const err = h('p', { class: 'lead', style: 'color:var(--rose);margin:8px 0 0;min-height:1.4em' });
    const ok = btn('Crear', 'primary', async () => {
      const name = input.value.trim();
      if (!name) { err.textContent = 'Ponele un nombre'; return; }
      ok.disabled = true;
      try { const r = await api.createGroup(name); s.close(); go(`#/group/${r.code}`); } catch (e) { err.textContent = errMsg(e); ok.disabled = false; }
    });
    const s = openSheet(h('div', null, h('h2', null, 'Crear grupo'), h('div', { style: 'margin-top:14px' }, input), err, h('div', { class: 'actions' }, ok)));
    setTimeout(() => input.focus(), 350);
  }

  function joinSheet() {
    const input = h('input', { class: 'text-input', maxlength: 8, placeholder: 'Código', autocomplete: 'off', autocapitalize: 'characters' });
    const err = h('p', { class: 'lead', style: 'color:var(--rose);margin:8px 0 0;min-height:1.4em' });
    const ok = btn('Unirme', 'primary', async () => {
      const code = input.value.trim().toUpperCase();
      if (!code) { err.textContent = 'Escribí el código'; return; }
      ok.disabled = true;
      try { await api.joinGroup(code); s.close(); go(`#/group/${code}`); } catch (e) { err.textContent = e.status === 404 ? 'No existe ese grupo' : errMsg(e); ok.disabled = false; }
    });
    const s = openSheet(h('div', null, h('h2', null, 'Unirme con código'), h('div', { style: 'margin-top:14px' }, input), err, h('div', { class: 'actions' }, ok)));
    setTimeout(() => input.focus(), 350);
  }

  render();
  return { el, destroy() { dead = true; } };
}

export function groupScreen(code) {
  const body = h('div', { class: 'scroll' });
  const title = h('h2', null, 'Grupo');
  const el = h('main', { class: 'screen' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Volver', onclick: () => go('#/friends') }, iconEl('back')),
      h('div', { class: 'mid' }, title), h('span')),
    body);
  let tab = 'hoy';
  let data = null;
  let dead = false;
  const me = store.get().player && store.get().player.id;

  async function load() {
    body.replaceChildren(h('div', { class: 'empty' }, 'Cargando…'));
    if (!store.get().player) { pending.group = code; go('#/friends'); return; }
    try {
      const today = todayStr();
      const mine = store.get().daily[today];
      if (mine) await api.postDaily(today, mine.ms, mine.hints).catch(() => {});
      data = await api.getGroup(code, today);
      if (dead) return;
      title.textContent = data.name;
      draw();
    } catch (e) {
      if (dead) return;
      body.replaceChildren(e.status === 404 ? h('div', { class: 'empty' }, 'No encontramos este grupo.') : offlineBox(load));
    }
  }

  const avatar = (m) => h('div', { class: 'avatar' }, catEl(SKINS.some((s) => s.id === m.catSkin) ? m.catSkin : 'naranja', 'normal'));

  function draw() {
    body.replaceChildren();
    const invite = btn('Invitar', 'primary small', () => {
      const url = `${location.origin}/?grupo=${code}`;
      share({ title: 'Michis', text: `Sumate a mi grupo "${data.name}" en Michis (código ${code})`, url });
    }, 'share');
    const tabs = h('div', { class: 'tabs' },
      h('button', { type: 'button', class: tab === 'hoy' ? 'on' : '', onclick: () => { tab = 'hoy'; draw(); } }, 'Hoy'),
      h('button', { type: 'button', class: tab === 'niveles' ? 'on' : '', onclick: () => { tab = 'niveles'; draw(); } }, 'Niveles'));
    const rows = h('div', null);
    const members = data.members.slice();
    if (tab === 'hoy') {
      const done = members.filter((m) => m.daily).sort((a, b) => a.daily.ms - b.daily.ms);
      const rest = members.filter((m) => !m.daily);
      done.forEach((m, i) => rows.append(row(m, i + 1, fmtTime(m.daily.ms), m.daily.hints === 0 ? 'sin pistas' : `${m.daily.hints} ${m.daily.hints === 1 ? 'pista' : 'pistas'}`)));
      rest.forEach((m) => rows.append(row(m, null, '', 'todavía no jugó', true)));
    } else {
      members.sort((a, b) => b.levelsDone - a.levelsDone || b.streak - a.streak)
        .forEach((m, i) => rows.append(row(m, i + 1, `${m.levelsDone}`, m.streak > 0 ? `racha de ${m.streak}` : 'niveles')));
    }
    body.append(h('div', { class: 'row-between', style: 'align-items:center' }, h('p', { class: 'sub', style: 'color:var(--muted)' }, `Código ${code}`), invite), tabs, rows);
  }

  function row(m, rank, val, note, idle) {
    return h('div', { class: `member${m.id === me ? ' me' : ''}${idle ? ' idle' : ''}` },
      h('span', { class: 'rank' }, rank || ''), avatar(m),
      h('div', { class: 'name' }, m.name + (m.id === me ? ' (vos)' : '')),
      h('div', { class: 'val' }, val, h('small', null, note)));
  }

  load();
  return { el, destroy() { dead = true; } };
}
