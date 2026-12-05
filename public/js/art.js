// Original SVG art: loaf cats (10 skins x 5 expressions), tails and UI icons.

const OUT = '#2B2440';

export const SKINS = [
  { id: 'naranja', name: 'Naranja', pattern: 'tabby', base: '#F6A04D', alt: '#D9772A', ear: '#FFB7B0', eye: '#2B2440' },
  { id: 'carbon', name: 'Carbón', pattern: 'plain', base: '#4A4458', alt: '#625B78', ear: '#D8909F', eye: '#FFD84A', light: true },
  { id: 'siames', name: 'Siamés', pattern: 'points', base: '#F3E3C8', alt: '#7A5844', ear: '#7A5844', eye: '#6EB8F2', light: true },
  { id: 'tricolor', name: 'Tricolor', pattern: 'calico', base: '#FFF6EA', alt: '#F2A04A', alt2: '#3B3548', ear: '#FFB7B0', eye: '#2B2440' },
  { id: 'nube', name: 'Nube', pattern: 'plain', base: '#B9BFCC', alt: '#D9DDE7', ear: '#F2B8C6', eye: '#2B2440' },
  { id: 'copito', name: 'Copito', pattern: 'plain', base: '#FFF9F0', alt: '#EDE2D4', ear: '#FFC2CF', eye: '#2B2440' },
  { id: 'smoking', name: 'Smoking', pattern: 'tuxedo', base: '#3A3548', alt: '#FFFFFF', ear: '#E7A7B5', eye: '#9BE08A', light: true },
  { id: 'tigre', name: 'Tigre', pattern: 'tabby', base: '#9AA3B5', alt: '#5E6678', ear: '#F2B8C6', eye: '#2B2440' },
  { id: 'carey', name: 'Carey', pattern: 'tortie', base: '#4B3A3E', alt: '#E58A3C', alt2: '#C95F2B', ear: '#D8909F', eye: '#F7D154', light: true },
  { id: 'miel', name: 'Miel', pattern: 'plain', base: '#F2C25B', alt: '#FFE3A0', ear: '#FFB59F', eye: '#2B2440' },
];
export const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];

export const EXPRESSIONS = ['normal', 'blink', 'happy', 'worried'];

const EARS = [
  '<path d="M23 40 L25 9 L50 25 Z"/>',
  '<path d="M77 40 L75 9 L50 25 Z"/>',
];
const shapes = (fill, stroke) => {
  const a = stroke ? ` stroke="${OUT}" stroke-width="7" stroke-linejoin="round"` : '';
  return `<g fill="${fill}"${a}>${EARS.join('')}<ellipse cx="50" cy="71" rx="33" ry="23"/><ellipse cx="50" cy="46" rx="29" ry="24"/></g>`;
};

function patternLayer(s) {
  switch (s.pattern) {
    case 'tabby':
      return `<g stroke="${s.alt}" stroke-width="4" stroke-linecap="round" fill="none">
        <path d="M43 24 v8 M50 22 v9 M57 24 v8"/>
        <path d="M17 64 h12 M17 73 h10 M71 64 h12 M73 73 h10 M20 82 h9 M71 82 h9"/>
        <path d="M22 44 h6 M72 44 h6" opacity=".8"/></g>`;
    case 'tuxedo':
      return `<g fill="${s.alt}"><ellipse cx="50" cy="76" rx="15" ry="17"/><ellipse cx="50" cy="55" rx="11" ry="9"/></g>`;
    case 'calico':
      return `<g><ellipse cx="33" cy="33" rx="15" ry="12" fill="${s.alt}" transform="rotate(-20 33 33)"/>
        <ellipse cx="72" cy="40" rx="11" ry="9" fill="${s.alt2}"/>
        <ellipse cx="72" cy="78" rx="15" ry="13" fill="${s.alt2}"/>
        <ellipse cx="28" cy="82" rx="12" ry="9" fill="${s.alt}"/></g>`;
    case 'points':
      return `<g fill="${s.alt}"><ellipse cx="50" cy="52" rx="13" ry="11" opacity=".92"/>
        <path d="M23 40 L25 9 L50 25 Z M77 40 L75 9 L50 25 Z"/></g>`;
    case 'tortie':
      return `<g><ellipse cx="34" cy="34" rx="14" ry="12" fill="${s.alt}" transform="rotate(-15 34 34)"/>
        <ellipse cx="74" cy="76" rx="15" ry="14" fill="${s.alt}"/>
        <ellipse cx="68" cy="38" rx="9" ry="8" fill="${s.alt2}"/>
        <ellipse cx="30" cy="80" rx="11" ry="9" fill="${s.alt2}"/></g>`;
    default:
      return `<ellipse cx="50" cy="80" rx="19" ry="14" fill="${s.alt}" opacity=".75"/>`;
  }
}

function eyes(s, expr) {
  const L = 38;
  const R = 62;
  const Y = 47;
  const stroke = (s.light || s.pattern === 'points') && expr !== 'normal' ? OUT : OUT;
  if (expr === 'blink') {
    return `<path d="M${L - 5} ${Y + 1} q5 4 10 0 M${R - 5} ${Y + 1} q5 4 10 0" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
  }
  if (expr === 'happy') {
    return `<path d="M${L - 5} ${Y + 2} q5 -7 10 0 M${R - 5} ${Y + 2} q5 -7 10 0" stroke="${OUT}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
      <ellipse cx="29" cy="55" rx="4.5" ry="3" fill="#FF8FA8" opacity=".55"/><ellipse cx="71" cy="55" rx="4.5" ry="3" fill="#FF8FA8" opacity=".55"/>`;
  }
  if (expr === 'worried') {
    return `<g><circle cx="${L}" cy="${Y}" r="6.4" fill="#fff" stroke="${OUT}" stroke-width="2.2"/><circle cx="${R}" cy="${Y}" r="6.4" fill="#fff" stroke="${OUT}" stroke-width="2.2"/>
      <circle cx="${L + 0.5}" cy="${Y + 0.8}" r="2.6" fill="${OUT}"/><circle cx="${R + 0.5}" cy="${Y + 0.8}" r="2.6" fill="${OUT}"/>
      <path d="M${L - 7} ${Y - 10} l9 3 M${R + 7} ${Y - 10} l-9 3" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round"/></g>`;
  }
  if (s.light) {
    return `<g><circle cx="${L}" cy="${Y}" r="6.2" fill="${s.eye}"/><circle cx="${R}" cy="${Y}" r="6.2" fill="${s.eye}"/>
      <ellipse cx="${L}" cy="${Y}" rx="2" ry="4.8" fill="${OUT}"/><ellipse cx="${R}" cy="${Y}" rx="2" ry="4.8" fill="${OUT}"/>
      <circle cx="${L - 1.8}" cy="${Y - 2.5}" r="1.4" fill="#fff"/><circle cx="${R - 1.8}" cy="${Y - 2.5}" r="1.4" fill="#fff"/></g>`;
  }
  return `<g fill="${OUT}"><ellipse cx="${L}" cy="${Y}" rx="4.2" ry="5.2"/><ellipse cx="${R}" cy="${Y}" rx="4.2" ry="5.2"/></g>
    <g fill="#fff"><circle cx="${L - 1.4}" cy="${Y - 2}" r="1.5"/><circle cx="${R - 1.4}" cy="${Y - 2}" r="1.5"/></g>`;
}

function face(s, expr) {
  const sweat = expr === 'worried'
    ? '<path d="M82 30 q5 8 0 11 q-5 -3 0 -11 Z" fill="#9FD3F5" stroke="#2B2440" stroke-width="1.6" stroke-linejoin="round"/>'
    : '';
  const mouth = expr === 'worried'
    ? `<path d="M44 61 q3 -3 6 0 q3 -3 6 0" stroke="${OUT}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
    : `<path d="M50 57.5 q-3 3.4 -6.4 1 M50 57.5 q3 3.4 6.4 1" stroke="${OUT}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  return `${eyes(s, expr)}
    <path d="M46.5 53 h7 l-3.5 4 Z" fill="#F08AA3" stroke="#F08AA3" stroke-width="1.6" stroke-linejoin="round"/>
    ${mouth}
    <g stroke="${OUT}" stroke-width="1.8" stroke-linecap="round" opacity=".75">
      <path d="M23 52 L10 49 M23 56 L11 59 M77 52 L90 49 M77 56 L89 59"/></g>${sweat}`;
}

function bodySymbol(s, expr) {
  const paws = s.pattern === 'tuxedo' ? s.alt : s.pattern === 'points' ? s.alt : s.pattern === 'plain' ? s.base : s.pattern === 'calico' ? '#FFF6EA' : s.base;
  const earInner = `<g fill="${s.ear}"><path d="M30 33 L31 18 L43 26 Z"/><path d="M70 33 L69 18 L57 26 Z"/></g>`;
  return `<symbol id="cat-${s.id}-${expr}" viewBox="0 0 100 100">
    <ellipse cx="50" cy="94" rx="33" ry="5.5" fill="#1A1438" opacity=".28"/>
    ${shapes(OUT, true)}
    ${shapes(s.base, false)}
    <clipPath id="clip-${s.id}-${expr}"><path d="M23 40 L25 9 L50 25 Z M77 40 L75 9 L50 25 Z"/><ellipse cx="50" cy="71" rx="33" ry="23"/><ellipse cx="50" cy="46" rx="29" ry="24"/></clipPath>
    <g clip-path="url(#clip-${s.id}-${expr})">${patternLayer(s)}</g>
    ${earInner}
    <g fill="${paws}" stroke="${OUT}" stroke-width="2.4"><ellipse cx="40" cy="88" rx="9" ry="6"/><ellipse cx="60" cy="88" rx="9" ry="6"/></g>
    ${face(s, expr)}
  </symbol>`;
}

function tailSymbol(s) {
  const tip = s.pattern === 'points' || s.pattern === 'tabby' ? s.alt : s.pattern === 'calico' ? s.alt : s.base;
  const d = 'M76 86 C99 90 100 56 84 58';
  return `<symbol id="tail-${s.id}" viewBox="0 0 100 100">
    <path d="${d}" stroke="${OUT}" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="${d}" stroke="${s.base}" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M90 66 C88 60 86 58 84 58" stroke="${tip}" stroke-width="7" fill="none" stroke-linecap="round"/>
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
    for (const e of EXPRESSIONS) defs += bodySymbol(s, e);
    defs += tailSymbol(s);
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

/** A cat element: tail layer behind, body layer in front. */
export function catEl(skinId, expr = 'normal', extra = '') {
  const el = document.createElement('span');
  el.className = `cat ${extra}`.trim();
  el.dataset.skin = skinId;
  el.dataset.expr = expr;
  el.append(useSvg('ct', `#tail-${skinId}`), useSvg('cb', `#cat-${skinId}-${expr}`));
  return el;
}

export function setExpr(el, expr) {
  if (el.dataset.expr === expr) return;
  el.dataset.expr = expr;
  el.querySelector('.cb use').setAttribute('href', `#cat-${el.dataset.skin}-${expr}`);
}

export function setSkin(el, skinId) {
  el.dataset.skin = skinId;
  el.querySelector('.ct use').setAttribute('href', `#tail-${skinId}`);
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

// ---- fabric palette ----
export const FABRICS = ['#FFB8A1', '#FFE38A', '#A8E6C3', '#9FD3F5', '#C9B6F2', '#F7B2CF', '#CFE3A0', '#FFD0A0', '#96E3DF', '#D8CFEA'];

/** Darker, richer shade of a hex colour (same hue, lower lightness, a touch more saturation). */
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hh = 0;
  const l = (max + min) / 2;
  const d = max - min;
  let s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) hh = ((g - b) / d) % 6;
    else if (max === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
    hh *= 60;
    if (hh < 0) hh += 360;
  }
  s = Math.min(1, s * 1.15 + 0.1);
  return `hsl(${hh.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100 * f).toFixed(0)}%)`;
}

// ---- skins as unlock order ----
// skin 0 is free; skin k (k >= 1) unlocks when chapter k is finished.
export const CHAPTER_NAMES = ['Canasto', 'Sillón', 'Alféizar', 'Cajón de medias', 'Biblioteca', 'Lavadero', 'Tejado', 'Jardín', 'Cocina', 'La cama grande'];
