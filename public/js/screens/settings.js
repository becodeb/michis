// Settings bottom sheet.
import { h, openSheet, toggleRow, toast, btn } from '../ui.js';
import * as store from '../storage.js';
import { setEnabled, sfx, previewAmbient } from '../audio.js';
import { AMBIENTS, ambientId } from '../ambient.js';
import * as api from '../api.js';
import { applyTheme } from '../theme.js';
import { diagnostic } from '../telemetry.js';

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

export function openSettings() {
  const s = store.settings();
  const root = h('div', null, h('h2', null, 'Ajustes'));
  root.append(
    toggleRow('Sonido', s.sound, (v) => { store.setSetting('sound', v); setEnabled(v); if (v) sfx.cat(); }),
    toggleRow('Vibración', s.haptics, (v) => store.setSetting('haptics', v)),
    toggleRow('Cruces automáticas', s.autoX, (v) => store.setSetting('autoX', v)),
    toggleRow('Mostrar tiempo', s.showTimer, (v) => store.setSetting('showTimer', v)),
  );

  // Ambiente: Épico (every cat more epic than the last) or Relax (soft sounds, rain in the background). Switching plays a short preview.
  const ambSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Ambiente' });
  const ambNote = h('p', { class: 'ambient-note', style: 'margin:2px 2px 0;font-size:13px;color:var(--muted)' });
  const drawAmb = () => {
    const now = ambientId();
    ambSeg.replaceChildren(...AMBIENTS.map((a) => h('button', {
      type: 'button', class: now === a.id ? 'on' : '', 'aria-pressed': String(now === a.id), 'data-ambient': a.id,
      onclick: () => { if (ambientId() === a.id) return; sfx.button(); store.setSetting('ambient', a.id); drawAmb(); previewAmbient(); },
    }, a.name)));
    ambNote.textContent = AMBIENTS.find((a) => a.id === now).note;
  };
  drawAmb();
  root.append(h('div', { class: 'field' }, 'Ambiente', ambSeg, ambNote));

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

  const copy = btn('Copiar diagnóstico', 'ghost small', async () => {
    const ok = await copyText(diagnostic());
    const label = copy.querySelector('span');
    label.textContent = ok ? 'Copiado' : 'No se pudo copiar';
    clearTimeout(copy._t);
    copy._t = setTimeout(() => { label.textContent = 'Copiar diagnóstico'; }, 2000);
  });
  copy.style.alignSelf = 'flex-start';
  root.append(h('div', { class: 'field' }, 'Diagnóstico', copy));

  const ver = versionLine();
  if (ver) root.append(h('p', { class: 'version', style: 'margin:14px 0 2px;font-size:12px;color:var(--muted);text-align:center' }, ver));

  openSheet(root);
}
