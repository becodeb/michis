// "Install the app" helper: detection, the browser-only home pill and the install sheet.
// Nothing here ever shows when the app already runs installed (standalone) or after `appinstalled`.
import { h, btn, openSheet, toast } from './ui.js';
import { catEl, setExpr } from './art.js';
import * as store from './storage.js';
import { burst } from './fx.js';
import { sfx } from './audio.js';

const AGAIN_MS = 3 * 24 * 3600 * 1000;
const URL_TO_SHARE = () => `${location.origin}/`;
let deferred = null; // the captured beforeinstallprompt event (Chrome, Edge, Samsung Internet)
let current = null; // the open sheet, so `appinstalled` can close it

const ua = () => navigator.userAgent || '';
const isIos = () => /iPad|iPhone|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
const isIphone = () => /iPhone|iPod/.test(ua());
const isAndroid = () => /Android/i.test(ua());
const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|TikTok|musical_ly|BytedanceWebview|Telegram|Snapchat|Twitter|MicroMessenger|; wv\)/i.test(ua());

export function isInstalled() {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || store.get().install.done;
  } catch { return false; }
}

/** 'prompt' | 'ios' | 'inapp' | 'menu': which flavour of instructions fits this browser. */
export function kind() {
  if (inAppBrowser()) return 'inapp';
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return 'menu';
}

/** Call once at startup, before anything awaits: the browser fires beforeinstallprompt only once. */
export function initInstall() {
  if (window.__bip) deferred = window.__bip;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; window.__bip = e; });
  window.addEventListener('appinstalled', () => {
    deferred = null; window.__bip = null;
    store.setInstall({ done: true });
    document.querySelectorAll('.install-pill').forEach((n) => n.remove());
    if (current) current.close();
  });
}

// ---- small inline icons (drawn like the iOS ones) ----
const NS = 'http://www.w3.org/2000/svg';
function svg(inner, cls = '', vb = '0 0 24 24') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', vb);
  s.setAttribute('class', `ic ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = inner;
  return s;
}
const S = 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const phoneDown = () => svg(`<g ${S}><rect x="6.5" y="2.8" width="11" height="18.4" rx="2.8"/><path d="M12 8v6M9.4 11.7L12 14.3l2.6-2.6"/></g>`);
const shareGlyph = () => svg(`<g ${S}><path d="M12 15V3.5M8.2 7.2L12 3.5l3.8 3.7"/><path d="M8.5 10H7a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V12a2 2 0 0 0-2-2h-1.5"/></g>`, 'big');
const addGlyph = () => svg(`<g ${S}><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></g>`, 'big');
const menuGlyph = () => svg('<g fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></g>', 'big');
const arrowDown = () => svg(`<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M6 13.5l6 6 6-6"/></g>`, 'ins-arrow');

function step(n, glyph, text) {
  return h('li', null, h('span', { class: 'num' }, n), h('span', { class: 'txt' }, ...text), h('span', { class: 'glyph' }, glyph));
}
const b = (t) => h('b', null, t);

async function copyLink() {
  const url = URL_TO_SHARE();
  try { await navigator.clipboard.writeText(url); } catch {
    const t = h('textarea', { style: 'position:fixed;opacity:0' });
    t.value = url; document.body.append(t); t.select();
    try { document.execCommand('copy'); } catch { /* nothing else to try */ }
    t.remove();
  }
  toast('Link copiado');
}

/** Opens the install sheet for this browser. Records the time so the auto-open waits 3 days. */
export function openInstall() {
  if (isInstalled() || current) return null;
  const k = kind();
  const cat = catEl(store.get().skin, 'happy');
  const tile = h('div', { class: 'app-tile' }, h('div', { class: 'face' }, cat));
  const hero = h('div', { class: 'ins-hero' },
    h('span', { class: 'spark s1' }), h('span', { class: 'spark s2' }), h('span', { class: 'spark s3' }), tile);
  const root = h('div', { class: 'install' }, hero,
    h('h2', null, 'Llevá Michis a tu pantalla de inicio'),
    h('p', { class: 'lead' }, 'Pantalla completa, sin barra del navegador y sin necesitar internet.'));

  const actions = h('div', { class: 'actions' });
  const later = btn('Ahora no', 'ghost', () => { store.setInstall({ last: Date.now() }); sheet.close(); });
  let busy = false;

  if (k === 'prompt') {
    actions.append(btn('Instalar', 'primary', async () => {
      if (busy || !deferred) return;
      busy = true;
      const ev = deferred; deferred = null; window.__bip = null;
      let outcome = 'dismissed';
      try { await ev.prompt(); outcome = (await ev.userChoice).outcome; } catch { /* closed or unsupported */ }
      if (outcome !== 'accepted') { busy = false; sheet.close(); return; }
      store.setInstall({ done: true });
      setExpr(cat, 'happy');
      tile.classList.add('yay');
      root.querySelector('h2').textContent = '¡Listo!';
      root.querySelector('.lead').textContent = 'Buscá Michis entre tus apps.';
      actions.replaceChildren();
      sfx.meow();
      burst(tile.getBoundingClientRect(), 80);
      setTimeout(() => sheet.close(), 1900);
    }));
  } else if (k === 'ios') {
    const iphone = isIphone();
    root.append(h('ol', { class: 'ins-steps' },
      step(1, shareGlyph(), ['Tocá ', b('Compartir'), iphone ? ' en la barra de abajo' : ' arriba en Safari']),
      step(2, addGlyph(), ['Elegí ', b('«Agregar a inicio»')])));
    if (iphone) root.append(h('div', { class: 'ins-point' }, arrowDown()));
    actions.append(btn('Entendido', 'primary', () => sheet.close()));
  } else if (k === 'inapp') {
    const ios = isIos();
    root.append(h('p', { class: 'ins-note' }, 'Desde acá no se puede instalar. Copiá el link y abrilo en ', b(ios ? 'Safari' : 'Chrome'), '.'));
    actions.append(btn('Copiar link', 'primary', copyLink, 'share'));
  } else {
    root.append(h('ol', { class: 'ins-steps' },
      step(1, menuGlyph(), ['Abrí el menú ', b('⋮'), ' del navegador']),
      step(2, addGlyph(), ['Tocá ', b('«Instalar»'), ' o ', b('«Agregar a pantalla principal»')])));
    actions.append(btn('Entendido', 'primary', () => sheet.close()));
  }
  if (k === 'prompt' || k === 'inapp') actions.append(later);
  root.append(actions);

  store.setInstall({ last: Date.now() });
  const sheet = openSheet(root, { cls: 'install-sheet', onClose: () => { current = null; } });
  current = sheet;
  return sheet;
}

/** The compact pill for home: only exists in a browser tab. */
export function installPill() {
  if (isInstalled()) return null;
  return h('button', { class: 'install-pill', type: 'button', onclick: () => { sfx.button(); openInstall(); } }, phoneDown(), h('span', null, 'Instalar'));
}

/** Home calls this after it renders: opens the sheet after the first solved level, then every 3 days. */
export function maybeAutoOpen() {
  if (isInstalled() || current) return;
  if (store.levelsDone() < 1) return;
  if (document.querySelector('.sheet-back')) return; // never stack sheets
  if (location.hash && !/^#\/?(home)?$/.test(location.hash)) return;
  if (Date.now() - (store.get().install.last || 0) < AGAIN_MS) return;
  openInstall();
}
