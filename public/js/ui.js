// Tiny DOM helpers: element builder, bottom sheets, toasts, popovers.
import { iconEl } from './art.js';
import { sfx, haptic } from './audio.js';
import { UI_HAPTICS } from './haptic-sets.js';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const btn = (label, cls, onclick, icon, tap) => h('button', {
  class: `btn ${cls || ''}`,
  type: 'button',
  onclick: (e) => { sfx.button(tap); onclick(e); },
}, icon ? iconEl(icon) : null, h('span', null, label));

export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 2200);
}

/** Bottom sheet. Returns {el, close}. `content` is a node; `peek` (optional) nodes for the space above it (a cat that comes up from behind). */
export function openSheet(content, { dismissible = true, onClose, cls = '', peek = null } = {}) {
  haptic(UI_HAPTICS.sheet);
  const back = h('div', { class: 'sheet-back' });
  const sheet = h('div', { class: `sheet ${cls}`, role: 'dialog' }, h('div', { class: 'sheet-grip' }), content);
  back.appendChild(peek ? h('div', { class: 'sheet-wrap' }, h('div', { class: 'peek', 'aria-hidden': 'true' }, ...peek), sheet) : sheet);
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('in'));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    back.classList.remove('in');
    setTimeout(() => back.remove(), 260);
    onClose && onClose();
  };
  if (dismissible) back.addEventListener('pointerdown', (e) => { if (!sheet.contains(e.target)) close(); });
  return { el: sheet, close };
}

export function ask(question, yesLabel, onYes, anchor, yesTap) {
  document.querySelector('.popover')?.remove();
  haptic(UI_HAPTICS.sheet);
  const pop = h('div', { class: 'popover' },
    h('p', null, question),
    h('div', { class: 'row' },
      btn('Cancelar', 'ghost small', () => pop.remove()),
      btn(yesLabel, 'primary small', () => { pop.remove(); onYes(); }, null, yesTap)));
  anchor.appendChild(pop);
  const away = (e) => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', away, true); } };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  return pop;
}

/** A switch. `icon` goes before the label, `note` is a small line below it. */
export function toggleRow(label, value, onChange, { icon, note } = {}) {
  const input = h('input', { type: 'checkbox', class: 'switch-input' });
  input.checked = !!value;
  input.addEventListener('change', () => { sfx.button(UI_HAPTICS.toggle); onChange(input.checked); });
  return h('label', { class: 'toggle' }, h('span', { class: 't-name' }, icon ? iconEl(icon) : null, label), note ? h('small', null, note) : null, input, h('span', { class: 'switch' }));
}

export async function share({ title, text, url }) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  try {
    await navigator.clipboard.writeText(url && !text.includes(url) ? `${text} ${url}` : text);
    toast('Copiado al portapapeles');
    return true;
  } catch {
    toast('No se pudo compartir');
    return false;
  }
}
