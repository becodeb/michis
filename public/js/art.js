// Original SVG art: round cat faces (10 skins x 4 expressions) and UI icons.

const OUT = '#5A4468';
const DARKEYE = '#3B2F4F';

export const SKINS = [
  { id: 'naranja', name: 'Naranja', pattern: 'tabby', base: '#F6A04D', alt: '#D9772A', ear: '#FFB7B0', eye: DARKEYE },
  { id: 'carbon', name: 'Carbón', pattern: 'plain', base: '#4A4458', alt: '#635C7A', ear: '#D8909F', eye: '#FFD84A', light: true, dark: true },
  { id: 'siames', name: 'Siamés', pattern: 'points', base: '#F3E3C8', alt: '#7A5844', ear: '#9A7660', eye: '#6EB8F2', light: true },
  { id: 'tricolor', name: 'Tricolor', pattern: 'calico', base: '#FFF6EA', alt: '#F2A04A', alt2: '#3B3548', ear: '#FFB7B0', eye: DARKEYE },
  { id: 'nube', name: 'Nube', pattern: 'plain', base: '#B9BFCC', alt: '#D9DDE7', ear: '#F2B8C6', eye: DARKEYE },
  { id: 'copito', name: 'Copito', pattern: 'plain', base: '#FFFFFF', alt: '#EEE6F4', ear: '#FFC2CF', eye: DARKEYE },
  { id: 'smoking', name: 'Smoking', pattern: 'tuxedo', base: '#3A3548', alt: '#FFFFFF', ear: '#E7A7B5', eye: '#9BE08A', light: true, dark: true },
  { id: 'tigre', name: 'Tigre', pattern: 'tabby', base: '#9AA3B5', alt: '#5E6678', ear: '#F2B8C6', eye: DARKEYE },
  { id: 'carey', name: 'Carey', pattern: 'tortie', base: '#4B3A3E', alt: '#E58A3C', alt2: '#C95F2B', ear: '#D8909F', eye: '#F7D154', light: true, dark: true },
  { id: 'miel', name: 'Miel', pattern: 'plain', base: '#F2C25B', alt: '#FFE3A0', ear: '#FFB59F', eye: DARKEYE },
];
export const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];

export const EXPRESSIONS = ['normal', 'blink', 'happy', 'worried'];

const HEAD = '<ellipse cx="50" cy="55" rx="42" ry="37"/>';
const EAR_L = 'M13 47 L15 9 L47 24 Z';
const EAR_R = 'M87 47 L85 9 L53 24 Z';
const INNER_L = 'M21 39 L22 20 L38 28 Z';
const INNER_R = 'M79 39 L78 20 L62 28 Z';

function earSymbol(s, side) {
  const fill = s.pattern === 'points' ? s.alt : s.base;
  const outer = side === 'L' ? EAR_L : EAR_R;
  const inner = side === 'L' ? INNER_L : INNER_R;
  return `<symbol id="ear${side}-${s.id}" viewBox="0 0 100 100">
    <path d="${outer}" fill="${fill}" stroke="${OUT}" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="${inner}" fill="${s.ear}" stroke="${s.ear}" stroke-width="2" stroke-linejoin="round"/></symbol>`;
}

function patternLayer(s) {
  switch (s.pattern) {
    case 'tabby':
      return `<g stroke="${s.alt}" stroke-width="4.2" stroke-linecap="round" fill="none">
        <path d="M42 21 v11 M50 19 v13 M58 21 v11"/><path d="M9 52 h9 M10 59 h8 M91 52 h-9 M90 59 h-8"/></g>`;
    case 'tuxedo':
      return `<g fill="${s.alt}"><ellipse cx="50" cy="73" rx="18" ry="13"/><path d="M50 20 L43 56 L57 56 Z"/></g>`;
    case 'calico':
      return `<g><ellipse cx="27" cy="32" rx="17" ry="14" fill="${s.alt}" transform="rotate(-25 27 32)"/>
        <ellipse cx="76" cy="36" rx="15" ry="12" fill="${s.alt2}"/><ellipse cx="80" cy="76" rx="12" ry="9" fill="${s.alt}"/></g>`;
    case 'points':
      return `<ellipse cx="50" cy="64" rx="23" ry="19" fill="${s.alt}" opacity=".9"/>`;
    case 'tortie':
      return `<g><ellipse cx="28" cy="33" rx="16" ry="13" fill="${s.alt}" transform="rotate(-20 28 33)"/>
        <ellipse cx="78" cy="70" rx="14" ry="12" fill="${s.alt}"/><ellipse cx="72" cy="32" rx="11" ry="9" fill="${s.alt2}"/>
        <ellipse cx="22" cy="74" rx="10" ry="8" fill="${s.alt2}"/></g>`;
    default:
      return `<ellipse cx="50" cy="71" rx="16" ry="12" fill="${s.alt}" opacity=".7"/>`;
  }
}

function eyes(s, expr) {
  const L = 32;
  const R = 68;
  const Y = 54;
  const brow = s.dark ? '#F3EEF8' : OUT;
  if (expr === 'blink') {
    return `<path d="M${L - 7} ${Y} q7 6 14 0 M${R - 7} ${Y} q7 6 14 0" stroke="${DARKEYE}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
  }
  if (expr === 'happy') {
    return `<path d="M${L - 7} ${Y + 3} q7 -10 14 0 M${R - 7} ${Y + 3} q7 -10 14 0" stroke="${DARKEYE}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
  }
  if (expr === 'worried') {
    return `<g><circle cx="${L}" cy="${Y}" r="9.2" fill="#fff" stroke="${OUT}" stroke-width="2"/><circle cx="${R}" cy="${Y}" r="9.2" fill="#fff" stroke="${OUT}" stroke-width="2"/>
      <circle cx="${L}" cy="${Y - 1}" r="4.2" fill="${DARKEYE}"/><circle cx="${R}" cy="${Y - 1}" r="4.2" fill="${DARKEYE}"/>
      <circle cx="${L - 1.4}" cy="${Y - 2.4}" r="1.4" fill="#fff"/><circle cx="${R - 1.4}" cy="${Y - 2.4}" r="1.4" fill="#fff"/>
      <path d="M${L - 9} ${Y - 14} L${L + 6} ${Y - 19} M${R + 9} ${Y - 14} L${R - 6} ${Y - 19}" stroke="${brow}" stroke-width="3" stroke-linecap="round"/></g>`;
  }
  const hl = (cx) => `<circle cx="${cx - 2.8}" cy="${Y - 3.2}" r="3" fill="#fff"/><circle cx="${cx + 3.2}" cy="${Y + 3.2}" r="1.5" fill="#fff" opacity=".9"/>`;
  if (s.light) {
    return `<g><circle cx="${L}" cy="${Y}" r="9" fill="${s.eye}"/><circle cx="${R}" cy="${Y}" r="9" fill="${s.eye}"/>
      <ellipse cx="${L}" cy="${Y}" rx="3.6" ry="6.4" fill="${DARKEYE}"/><ellipse cx="${R}" cy="${Y}" rx="3.6" ry="6.4" fill="${DARKEYE}"/>${hl(L)}${hl(R)}</g>`;
  }
  return `<g><circle cx="${L}" cy="${Y}" r="8.6" fill="${DARKEYE}"/><circle cx="${R}" cy="${Y}" r="8.6" fill="${DARKEYE}"/>${hl(L)}${hl(R)}</g>`;
}

function face(s, expr) {
  const worried = expr === 'worried';
  const mouth = worried
    ? `<path d="M44 71.5 q6 -4.5 12 0" stroke="${OUT}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
    : `<path d="M50 65.5 v2 M41 67.5 Q45.5 74.5 50 67.5 Q54.5 74.5 59 67.5" stroke="${OUT}" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const sweat = worried
    ? `<path d="M87 24 q7 10 0 15 q-7 -5 0 -15 Z" fill="#9FD3F5" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/>`
    : '';
  const blush = expr === 'happy' ? 0.75 : 0.55;
  return `${eyes(s, expr)}
    <g fill="#FF8FA8" opacity="${blush}"><ellipse cx="19" cy="68" rx="7.5" ry="4.8"/><ellipse cx="81" cy="68" rx="7.5" ry="4.8"/></g>
    <ellipse cx="50" cy="63" rx="4.2" ry="3" fill="#F28AA5"/>
    ${mouth}
    <g stroke="${OUT}" stroke-width="1.8" stroke-linecap="round" opacity=".7"><path d="M13 62 L2 59 M13 68 L3 72 M87 62 L98 59 M87 68 L97 72"/></g>${sweat}`;
}

function headSymbol(s, expr) {
  const id = `${s.id}-${expr}`;
  return `<symbol id="cat-${id}" viewBox="0 0 100 100">
    <g fill="${s.base}" stroke="${OUT}" stroke-width="3.4">${HEAD}</g>
    <clipPath id="clip-${id}">${HEAD}</clipPath>
    <g clip-path="url(#clip-${id})">${patternLayer(s)}</g>
    ${face(s, expr)}
  </symbol>`;
}

export const ICONS = {
  back: '<path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9L18 18M18 6l-2.1 2.1M8.1 15.9L6 18"/></g>',
  undo: '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H11"/></g>',
  hint: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></g>',
  trash: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5"/></g>',
  lock: '<g fill="currentColor"><rect x="6" y="11" width="12" height="9" rx="2.4"/></g><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  crown: '<path d="M3.5 17.5L2.5 7.5l5 4 4.5-7 4.5 7 5-4-1 10z" fill="currentColor" stroke="#2B2440" stroke-width="1.4" stroke-linejoin="round"/>',
  yarn: '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11.5" r="8" fill="currentColor" fill-opacity=".28"/><g transform="rotate(-38 11 11.5)"><path d="M3.5 8.5c4.5 2 10.5 2 15 0M3 12c5 2.4 11 2.4 16 0M4 15.6c4 1.6 10 1.6 14 0"/></g><path d="M17.5 17.5c2.5.6 3.6 2.2 3 3.8"/></g>',
  heart: '<path d="M12 20.5C5 15.5 3 12 3 8.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.6c0 3.4-2 6.9-9 11.9z" fill="currentColor"/>',
  paw: '<g fill="currentColor"><ellipse cx="12" cy="16.2" rx="5" ry="4.2"/><ellipse cx="5.2" cy="11" rx="2.1" ry="2.8" transform="rotate(-18 5.2 11)"/><ellipse cx="9.5" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="14.5" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="18.8" cy="11" rx="2.1" ry="2.8" transform="rotate(18 18.8 11)"/></g>',
  friends: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.5-3.4 2.7-5 5.5-5s5 1.6 5.5 5"/><circle cx="17" cy="10" r="2.5"/><path d="M16 14.2c2.6-.2 4.2 1.1 4.7 4"/></g>',
  share: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></g>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
};

export function installSprites() {
  if (document.getElementById('sprites')) return;
  let defs = '';
  for (const s of SKINS) {
    for (const e of EXPRESSIONS) defs += headSymbol(s, e);
    defs += earSymbol(s, 'L') + earSymbol(s, 'R');
  }
  for (const [k, v] of Object.entries(ICONS)) defs += `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`;
  const svg = `<svg id="sprites" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${defs}</defs></svg>`;
  document.body.insertAdjacentHTML('afterbegin', svg);
}

const NS = 'http://www.w3.org/2000/svg';
function useSvg(cls, href) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', href);
  svg.appendChild(u);
  return svg;
}

/** A cat face element: ears behind (each can twitch on its own), head in front. */
export function catEl(skinId, expr = 'normal', extra = '') {
  const el = document.createElement('span');
  el.className = `cat ${extra}`.trim();
  el.dataset.skin = skinId;
  el.dataset.expr = expr;
  el.append(useSvg('el', `#earL-${skinId}`), useSvg('er', `#earR-${skinId}`), useSvg('cb', `#cat-${skinId}-${expr}`));
  return el;
}

export function setExpr(el, expr) {
  if (el.dataset.expr === expr) return;
  el.dataset.expr = expr;
  el.querySelector('.cb use').setAttribute('href', `#cat-${el.dataset.skin}-${expr}`);
}

export function setSkin(el, skinId) {
  el.dataset.skin = skinId;
  el.querySelector('.el use').setAttribute('href', `#earL-${skinId}`);
  el.querySelector('.er use').setAttribute('href', `#earR-${skinId}`);
  el.querySelector('.cb use').setAttribute('href', `#cat-${skinId}-${el.dataset.expr}`);
}

export function iconEl(name, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', `ic ${cls}`.trim());
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', `#i-${name}`);
  svg.appendChild(u);
  return svg;
}

// ---- tile palette: one distinct flat colour per region ----
export const FABRICS = ['#EBC35A', '#F6AECB', '#79BCEB', '#A9D99A', '#BCA7EE', '#F7B48E', '#7DD3C8', '#EF8E8E', '#DCC7A8', '#D3E58A'];

// Skin k (k >= 1) unlocks when chapter k is finished; skin 0 is free.
export const CHAPTER_NAMES = ['Canasto', 'Sillón', 'Alféizar', 'Cajón de medias', 'Biblioteca', 'Lavadero', 'Tejado', 'Jardín', 'Cocina', 'La cama grande'];
