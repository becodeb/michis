// Settings bottom sheet.
import { h, openSheet, toggleRow, toast, btn } from '../ui.js';
import * as store from '../storage.js';
import { setEnabled, sfx, unlock } from '../audio.js';
import * as api from '../api.js';
import { applyTheme } from '../theme.js';
import { diagnostic } from '../telemetry.js';
import { LOOKS, NAME_COLOURS, choices } from '../looks.js';

/** "Versión 1.0.0 · 12/12 18:40": the version and when it was deployed, in Argentina time (UTC-3, no Intl). */
function versionLine() {
  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content || '';
  const version = meta('version');
  const t = Date.parse(meta('build-time'));
  if (!version || version.startsWith('%')) return '';
  if (!Number.isFinite(t)) return `Versión ${version}`;
  const d = new Date(t - 3 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `Versión ${version} · ${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Clipboard API first; a hidden textarea where it is missing or refused (older webviews, no secure context). */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  const ta = h('textarea', { readonly: true, style: 'position:fixed;left:-9999px;top:0;opacity:0' });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
  return ok;
}

/** One of a few: a row of buttons, `items` as [value, label]. */
function segmented(label, items, get, set) {
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = () => seg.replaceChildren(...items.map(([v, text]) => h('button', {
    type: 'button', class: get() === v ? 'on' : '', 'aria-pressed': String(get() === v), onclick: () => { sfx.button(); set(v); draw(); },
  }, text)));
  draw();
  return seg;
}

/** What was come across so far, to change it or take it off. Null until there is something: nothing here tells that there could be. */
function detailsGroup(onName) {
  const looks = store.looks();
  const rows = [];
  if (choices(looks, 'board').length) rows.push(toggleRow('Colcha en el tablero', looks.board === 'colcha', (v) => store.wearLook('board', v ? 'colcha' : null), { icon: 'quilt' }));
  if (choices(looks, 'party').length) rows.push(toggleRow('Pececitos al ganar', looks.party === 'peces', (v) => store.wearLook('party', v ? 'peces' : null), { icon: 'fish' }));
  const wear = choices(looks, 'wear');
  if (wear.length) {
    rows.push(h('div', { class: 'look-row' }, h('span', null, 'Tu michi lleva'),
      segmented('Tu michi lleva', [[null, 'Nada'], ...wear.map((id) => [id, LOOKS[id].name])], () => store.looks().wear, (v) => store.wearLook('wear', v))));
  }
  const colours = choices(looks, 'name');
  if (colours.length) {
    const dots = h('div', { class: 'dots', role: 'group', 'aria-label': 'Color de tu nombre' });
    const draw = () => {
      const on = store.looks().name;
      dots.replaceChildren(...[null, ...colours].map((id) => h('button', {
        type: 'button', class: `dot${id ? ` nc-${id}` : ' none'}${on === id ? ' on' : ''}`, 'aria-pressed': String(on === id), 'aria-label': id ? NAME_COLOURS[id] : 'Sin color',
        onclick: () => { sfx.button(); store.wearLook('name', id); api.syncProfile(); draw(); onName(); },
      }, h('i'))));
    };
    draw();
    rows.push(h('div', { class: 'look-row' }, h('span', null, 'Color de tu nombre'), dots));
  }
  return rows.length ? h('div', { class: 'group looks' }, h('h3', null, 'Detalles'), rows) : null;
}

export function openSettings() {
  const s = store.settings();
  const root = h('div', null, h('h2', null, 'Ajustes'));
  // calm mode makes its own crosses and shows no clock: those two rows have nothing to say while it is on
  const autoX = toggleRow('Cruces automáticas', s.autoX, (v) => store.setSetting('autoX', v), { icon: 'cross', note: 'Cruza por vos lo que no va' });
  const timer = toggleRow('Mostrar tiempo', s.showTimer, (v) => store.setSetting('showTimer', v), { icon: 'clock' });
  const calmHides = (on) => { autoX.hidden = on; timer.hidden = on; };
  calmHides(!!s.calm);
  root.append(h('div', { class: 'group' },
    toggleRow('Modo tranquilo', !!s.calm, (v) => { calmHides(v); store.setSetting('calm', v); }, { icon: 'paw', note: 'Niveles más fáciles, que avanzan de a poco' })));
  root.append(h('div', { class: 'group' },
    toggleRow('Sonido', s.sound, (v) => { store.setSetting('sound', v); setEnabled(v); if (v) sfx.cat(); }, { icon: 'sound' }),
    toggleRow('Vibración', s.haptics, (v) => store.setSetting('haptics', v), { icon: 'buzz' }),
    toggleRow('Música de fondo', s.music === true, (v) => { unlock(); store.setSetting('music', v); }, { icon: 'music' }), // the tap is a gesture: it may start right away
    autoX,
    timer,
  ));

  root.append(h('div', { class: 'field' }, 'Tema', segmented('Tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']], () => store.settings().theme, (v) => { store.setSetting('theme', v); applyTheme(); })));

  const player = store.get().player;
  let paintName = () => {};
  const details = detailsGroup(() => paintName());
  if (details) root.append(details);
  if (player) {
    const input = h('input', { class: 'text-input', maxlength: 16, value: player.name, autocomplete: 'off' });
    paintName = () => { const id = store.looks().name; input.className = `text-input${id ? ` nc nc-${id}` : ''}`; };
    paintName();
    input.addEventListener('change', async () => {
      const name = input.value.trim().slice(0, 16);
      if (!name) { input.value = player.name; return; }
      store.setPlayer({ ...player, name });
      try { await api.patchMe({ name }); } catch { toast('Se guardará cuando haya conexión'); }
    });
    root.append(h('label', { class: 'field' }, 'Tu nombre', input));
  }

  const copy = btn('Copiar diagnóstico', 'sec small', async () => {
    const ok = await copyText(diagnostic());
    const label = copy.querySelector('span');
    label.textContent = ok ? 'Copiado' : 'No se pudo copiar';
    clearTimeout(copy._t);
    copy._t = setTimeout(() => { label.textContent = 'Copiar diagnóstico'; }, 2000);
  });
  root.append(h('div', { class: 'field line' }, 'Diagnóstico', copy));

  const ver = versionLine();
  if (ver) root.append(h('p', { class: 'version' }, ver));

  openSheet(root);
}
