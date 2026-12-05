// Settings bottom sheet.
import { h, openSheet, toggleRow, toast } from '../ui.js';
import * as store from '../storage.js';
import { SKINS, catEl } from '../art.js';
import { unlockedSkins } from '../progress.js';
import { setEnabled, sfx } from '../audio.js';
import * as api from '../api.js';
import { applyTheme } from '../theme.js';

export function openSettings() {
  const s = store.settings();
  const root = h('div', null, h('h2', null, 'Ajustes'));
  root.append(
    toggleRow('Sonido', s.sound, (v) => { store.setSetting('sound', v); setEnabled(v); if (v) sfx.cat(); }),
    toggleRow('Vibración', s.haptics, (v) => store.setSetting('haptics', v)),
    toggleRow('Cruces automáticas', s.autoX, (v) => store.setSetting('autoX', v)),
    toggleRow('Mostrar tiempo', s.showTimer, (v) => store.setSetting('showTimer', v)),
  );

  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Tema' });
  const drawSeg = () => {
    seg.replaceChildren();
    for (const [v, label] of [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']]) {
      seg.append(h('button', {
        type: 'button', class: store.settings().theme === v ? 'on' : '', 'aria-pressed': String(store.settings().theme === v),
        onclick: () => { sfx.button(); store.setSetting('theme', v); applyTheme(); drawSeg(); },
      }, label));
    }
  };
  drawSeg();
  root.append(h('div', { class: 'field' }, 'Tema', seg));

  const player = store.get().player;
  if (player) {
    const input = h('input', { class: 'text-input', maxlength: 16, value: player.name, autocomplete: 'off' });
    input.addEventListener('change', async () => {
      const name = input.value.trim().slice(0, 16);
      if (!name) { input.value = player.name; return; }
      store.setPlayer({ ...player, name });
      try { await api.patchMe({ name }); } catch { toast('Se guardará cuando haya conexión'); }
    });
    root.append(h('label', { class: 'field' }, 'Tu nombre', input));
  }

  const pick = h('div', { class: 'skin-pick' });
  const draw = () => {
    pick.replaceChildren();
    for (const sk of unlockedSkins()) {
      const b = h('button', { type: 'button', class: sk.id === store.get().skin ? 'sel' : '', 'aria-label': sk.name, onclick: () => { store.setSkin(sk.id); sfx.cat(); api.syncProfile(); draw(); } }, catEl(sk.id));
      pick.append(b);
    }
  };
  draw();
  root.append(h('div', { class: 'field' }, 'Tu michi', pick));
  openSheet(root);
}
