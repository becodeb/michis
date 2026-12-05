// Michis: six alternative cat-face aesthetics for the owner to choose from (gatos.html).
// Every style is a pure function draw(skin, expr, uid) -> SVG inner markup (viewBox 0 0 100 100),
// so the chosen one can be ported into art.js. Ears sit in <g class="ear eL|eR"> groups and the
// eyes in <g class="eyes"> so the page can twitch / blink them.
import { skinById } from './art.js';

const PLUM = '#3B2F4F';
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = hex(a); const B = hex(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lighter = (c, t) => mix(c, '#FFFFFF', t);
const darker = (c, t) => mix(c, '#2A1838', t);
const n = (v) => +v.toFixed(2);

export const SKINS = [
  { id: 'naranja', name: 'Naranja', pattern: 'tabby', base: '#F6A04D', mark: '#D9772A', iris: null, art: 'naranja' },
  { id: 'smoking', name: 'Smoking', pattern: 'tuxedo', base: '#3F3A52', mark: '#FFFFFF', iris: '#9BE08A', dark: true, art: 'smoking' },
  { id: 'gris', name: 'Gris', pattern: 'plain', base: '#B3BAC9', mark: '#8A92A6', iris: null, art: 'nube' },
  { id: 'siames', name: 'Siamés', pattern: 'points', base: '#F3E3C8', mark: '#7A5844', iris: '#6EB8F2', art: 'siames' },
];
export const EXPRESSIONS = ['normal', 'blink', 'happy', 'worried'];

// ---------- shared pieces ----------

/** Fur markings, clipped to the head by the caller. g = head geometry, c = colours. */
function pat(s, g, c) {
  const top = g.cy - g.ry;
  const l = g.cx - g.rx;
  const r = g.cx + g.rx;
  const muz = `<ellipse cx="50" cy="${g.cy + 13}" rx="${n(g.rx * 0.4)}" ry="${n(g.ry * 0.32)}" fill="${c.muz}" opacity="${c.muzOp ?? 0.9}"/>`;
  switch (s.pattern) {
    case 'tabby':
      return `${muz}<g stroke="${c.tab}" stroke-width="${c.tw || 4.2}" stroke-linecap="round" fill="none" opacity="${c.tabOp ?? 1}">
        <path d="M43 ${top + 4}v9M50 ${top + 3}v12M57 ${top + 4}v9"/>
        <path d="M${l + 1} ${g.cy - 5}h10M${l + 2} ${g.cy + 2}h8M${r - 1} ${g.cy - 5}h-10M${r - 2} ${g.cy + 2}h-8"/></g>`;
    case 'tuxedo':
      return `<g fill="${c.white}"><path d="M50 ${top - 1}L43.5 ${g.cy + 8}H56.5Z"/><ellipse cx="50" cy="${g.cy + 14}" rx="${n(g.rx * 0.44)}" ry="${n(g.ry * 0.36)}"/></g>`;
    case 'points':
      return `<ellipse cx="50" cy="${top + 8}" rx="11" ry="8" fill="${c.mask}" opacity=".4"/>
        <ellipse cx="50" cy="${g.cy + 11}" rx="${n(g.rx * 0.36)}" ry="${n(g.ry * 0.38)}" fill="${c.mask}" opacity="${c.maskOp ?? 0.92}"/>`;
    default:
      return muz;
  }
}

function eyesMarkup(s, expr, c) {
  const L = c.ex;
  const R = 100 - c.ex;
  const y = c.ey;
  const r = c.er;
  const ec = c.eyeCol || PLUM;
  const lw = c.lw;
  if (expr === 'blink') {
    return `<path d="M${n(L - r * 1.1)} ${y}q${n(r * 1.1)} ${n(r)} ${n(r * 2.2)} 0M${n(R - r * 1.1)} ${y}q${n(r * 1.1)} ${n(r)} ${n(r * 2.2)} 0" stroke="${c.closed || ec}" stroke-width="${n(lw * 1.5)}" stroke-linecap="round" fill="none"/>`;
  }
  if (expr === 'happy') {
    return `<path d="M${n(L - r * 1.1)} ${n(y + r * 0.45)}q${n(r * 1.1)} ${n(-r * 1.7)} ${n(r * 2.2)} 0M${n(R - r * 1.1)} ${n(y + r * 0.45)}q${n(r * 1.1)} ${n(-r * 1.7)} ${n(r * 2.2)} 0" stroke="${c.closed || ec}" stroke-width="${n(lw * 1.6)}" stroke-linecap="round" fill="none"/>`;
  }
  const ball = (cx, k) => {
    const rr = r * k;
    const big = s.iris ? rr * 1.3 : rr;
    let g = s.iris
      ? `<circle cx="${cx}" cy="${y}" r="${n(big)}" fill="${s.iris}"/><ellipse cx="${cx}" cy="${y}" rx="${n(rr * 0.55)}" ry="${n(rr * 1.05)}" fill="${ec}"/>`
      : `<circle cx="${cx}" cy="${y}" r="${n(rr)}" fill="${ec}"/>`;
    g += `<circle cx="${n(cx - big * 0.3)}" cy="${n(y - big * 0.34)}" r="${n(big * (c.gloss ? 0.42 : 0.36))}" fill="#fff"/>`
      + `<circle cx="${n(cx + big * 0.32)}" cy="${n(y + big * 0.36)}" r="${n(big * 0.17)}" fill="#fff" opacity=".85"/>`;
    if (c.gloss) g += `<path d="M${n(cx - big * 0.55)} ${n(y + big * 0.55)}q${n(big * 0.55)} ${n(big * 0.42)} ${n(big * 1.1)} 0" stroke="#fff" stroke-width="${n(big * 0.16)}" stroke-linecap="round" fill="none" opacity=".35"/>`;
    return g;
  };
  if (expr === 'worried') {
    let g;
    if (c.sclera === false) g = ball(L, 1.15) + ball(R, 1.15);
    else {
      const sr = r * (s.iris ? 1.7 : 1.5);
      const sc = (cx) => `<circle cx="${cx}" cy="${y}" r="${n(sr)}" fill="#fff"${c.scl ? ` stroke="${c.scl}" stroke-width="${c.lw}"` : ''}/>`;
      g = sc(L) + sc(R) + ball(L, 0.82) + ball(R, 0.82);
    }
    const b = c.brow;
    g += `<path d="M${n(L - r * 1.7)} ${n(y - r * 2)}L${n(L + r * 0.8)} ${n(y - r * 3.1)}M${n(R + r * 1.7)} ${n(y - r * 2)}L${n(R - r * 0.8)} ${n(y - r * 3.1)}" stroke="${b}" stroke-width="${n(lw * 1.5)}" stroke-linecap="round" fill="none"/>`;
    return g;
  }
  return ball(L, 1) + ball(R, 1);
}

function mouthMarkup(s, expr, c) {
  const ny = c.ny;
  const k = c.ns || 1;
  const w = c.mw;
  const my = n(ny + 2.8 * k + 1.4);
  const nose = `<path d="M${n(50 - 3.6 * k)} ${n(ny - 1.8 * k)}Q50 ${n(ny - 3.2 * k)} ${n(50 + 3.6 * k)} ${n(ny - 1.8 * k)}Q${n(50 + 2.6 * k)} ${n(ny + 1.4 * k)} 50 ${n(ny + 2.8 * k)}Q${n(50 - 2.6 * k)} ${n(ny + 1.4 * k)} ${n(50 - 3.6 * k)} ${n(ny - 1.8 * k)}Z" fill="${c.nose}"/>`;
  const st = `stroke="${c.line}" stroke-width="${c.lw}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  if (expr === 'happy') {
    return `${nose}<path d="M${n(50 - w)} ${my}Q50 ${n(+my + w * 2.1)} ${n(50 + w)} ${my}Z" fill="#6E3052" stroke="#6E3052" stroke-width="${c.lw}" stroke-linejoin="round"/>
      <ellipse cx="50" cy="${n(+my + w * 0.85)}" rx="${n(w * 0.45)}" ry="${n(w * 0.3)}" fill="#F58BA6"/>`;
  }
  if (expr === 'worried') {
    return `${nose}<path d="M${n(50 - w * 0.75)} ${n(+my + 2.6)}q${n(w * 0.75)} ${n(-w * 0.85)} ${n(w * 1.5)} 0" ${st}/>`;
  }
  return `${nose}<path d="M50 ${n(ny + 2.8 * k)}V${my}M${n(50 - w)} ${my}q${n(w / 2)} ${n(w * 0.8)} ${n(w)} 0q${n(w / 2)} ${n(w * 0.8)} ${n(w)} 0" ${st}/>`;
}

function face(s, expr, c) {
  const bo = Math.min(1, expr === 'happy' ? c.bo * 1.3 : c.bo);
  let out = `<g fill="${c.blushFill}" opacity="${n(bo)}"><ellipse cx="${c.bx}" cy="${c.by}" rx="${c.brx}" ry="${c.bry}"/><ellipse cx="${100 - c.bx}" cy="${c.by}" rx="${c.brx}" ry="${c.bry}"/></g>`;
  out += `<g class="eyes">${eyesMarkup(s, expr, c)}</g>`;
  out += mouthMarkup(s, expr, c);
  if (c.whisk) {
    const [wx, wy] = c.whisk;
    out += `<path d="M${wx} ${wy}l-10 -3M${wx} ${wy + 6}l-9 4M${100 - wx} ${wy}l10 -3M${100 - wx} ${wy + 6}l9 4" stroke="${c.line}" stroke-width="${n(c.lw * 0.8)}" stroke-linecap="round" opacity=".7" fill="none"/>`;
  }
  if (expr === 'worried') {
    const [dx, dy] = c.drop;
    out += `<path d="M${dx} ${dy}C${dx + 2} ${dy + 5} ${dx + 6} ${dy + 8} ${dx + 6} ${dy + 12}A6 6 0 0 1 ${dx - 6} ${dy + 12}C${dx - 6} ${dy + 8} ${dx - 2} ${dy + 5} ${dx} ${dy}Z" fill="#8FD0F5" stroke="${c.dropStroke}" stroke-width="1.5" stroke-linejoin="round"/>
      <ellipse cx="${dx - 2}" cy="${dy + 11}" rx="1.6" ry="2.4" fill="#fff" opacity=".85"/>`;
  }
  return out;
}

/** Stacks: shadow, optional halo (rim / sticker border), ears, head, face. */
function assemble(o) {
  let out = o.defs ? `<defs>${o.defs}</defs>` : '';
  out += o.shadow || '';
  if (o.halo) {
    const h = o.halo;
    for (const sd of ['L', 'R']) out += `<g class="ear e${sd}"><path d="${o.earD[sd]}" fill="${h.col}" stroke="${h.col}" stroke-width="${o.earSw + 2 * h.w}" stroke-linejoin="round"/></g>`;
    out += o.headEl(`fill="${h.col}" stroke="${h.col}" stroke-width="${2 * h.w}" stroke-linejoin="round"`);
  }
  out += ['L', 'R'].map((sd) => `<g class="ear e${sd}">${o.ear(sd)}</g>`).join('');
  return out + o.head + o.face;
}

const browOf = (s) => (s.dark ? '#EDE7F5' : s.pattern === 'points' ? '#5E3F3A' : darker(s.base, 0.5));
const lineOf = (s) => (s.pattern === 'points' ? '#F3E3C8' : '#5E3F5E');
const noseOf = (s) => (s.pattern === 'points' ? '#E9A9B5' : '#E5708F');

// ---------- A: the current art.js style (baseline) ----------
function drawA(sk, expr, id) {
  const s = skinById(sk.art);
  const OUT = '#5A4468';
  const DARKEYE = '#3B2F4F';
  const HEAD = '<ellipse cx="50" cy="55" rx="42" ry="37"/>';
  const earFill = s.pattern === 'points' ? s.alt : s.base;
  const ears = {
    L: ['M13 47 L15 9 L47 24 Z', 'M21 39 L22 20 L38 28 Z'],
    R: ['M87 47 L85 9 L53 24 Z', 'M79 39 L78 20 L62 28 Z'],
  };
  const earG = (sd) => `<g class="ear e${sd}"><path d="${ears[sd][0]}" fill="${earFill}" stroke="${OUT}" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="${ears[sd][1]}" fill="${s.ear}" stroke="${s.ear}" stroke-width="2" stroke-linejoin="round"/></g>`;
  const pattern = (() => {
    switch (s.pattern) {
      case 'tabby': return `<g stroke="${s.alt}" stroke-width="4.2" stroke-linecap="round" fill="none"><path d="M42 21 v11 M50 19 v13 M58 21 v11"/><path d="M9 52 h9 M10 59 h8 M91 52 h-9 M90 59 h-8"/></g>`;
      case 'tuxedo': return `<g fill="${s.alt}"><ellipse cx="50" cy="73" rx="18" ry="13"/><path d="M50 20 L43 56 L57 56 Z"/></g>`;
      case 'points': return `<ellipse cx="50" cy="64" rx="23" ry="19" fill="${s.alt}" opacity=".9"/>`;
      default: return `<ellipse cx="50" cy="71" rx="16" ry="12" fill="${s.alt}" opacity=".7"/>`;
    }
  })();
  const Lx = 32; const Rx = 68; const Y = 54;
  const brow = s.dark ? '#F3EEF8' : OUT;
  let eyes;
  if (expr === 'blink') eyes = `<path d="M${Lx - 7} ${Y} q7 6 14 0 M${Rx - 7} ${Y} q7 6 14 0" stroke="${DARKEYE}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`;
  else if (expr === 'happy') eyes = `<path d="M${Lx - 7} ${Y + 3} q7 -10 14 0 M${Rx - 7} ${Y + 3} q7 -10 14 0" stroke="${DARKEYE}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;
  else if (expr === 'worried') {
    eyes = `<g><circle cx="${Lx}" cy="${Y}" r="9.2" fill="#fff" stroke="${OUT}" stroke-width="2"/><circle cx="${Rx}" cy="${Y}" r="9.2" fill="#fff" stroke="${OUT}" stroke-width="2"/>
      <circle cx="${Lx}" cy="${Y - 1}" r="4.2" fill="${DARKEYE}"/><circle cx="${Rx}" cy="${Y - 1}" r="4.2" fill="${DARKEYE}"/>
      <circle cx="${Lx - 1.4}" cy="${Y - 2.4}" r="1.4" fill="#fff"/><circle cx="${Rx - 1.4}" cy="${Y - 2.4}" r="1.4" fill="#fff"/>
      <path d="M${Lx - 9} ${Y - 14} L${Lx + 6} ${Y - 19} M${Rx + 9} ${Y - 14} L${Rx - 6} ${Y - 19}" stroke="${brow}" stroke-width="3" stroke-linecap="round"/></g>`;
  } else {
    const hl = (cx) => `<circle cx="${cx - 2.8}" cy="${Y - 3.2}" r="3" fill="#fff"/><circle cx="${cx + 3.2}" cy="${Y + 3.2}" r="1.5" fill="#fff" opacity=".9"/>`;
    eyes = s.light
      ? `<g><circle cx="${Lx}" cy="${Y}" r="9" fill="${s.eye}"/><circle cx="${Rx}" cy="${Y}" r="9" fill="${s.eye}"/><ellipse cx="${Lx}" cy="${Y}" rx="3.6" ry="6.4" fill="${DARKEYE}"/><ellipse cx="${Rx}" cy="${Y}" rx="3.6" ry="6.4" fill="${DARKEYE}"/>${hl(Lx)}${hl(Rx)}</g>`
      : `<g><circle cx="${Lx}" cy="${Y}" r="8.6" fill="${DARKEYE}"/><circle cx="${Rx}" cy="${Y}" r="8.6" fill="${DARKEYE}"/>${hl(Lx)}${hl(Rx)}</g>`;
  }
  const w = expr === 'worried';
  const mouth = w
    ? `<path d="M44 71.5 q6 -4.5 12 0" stroke="${OUT}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`
    : `<path d="M50 65.5 v2 M41 67.5 Q45.5 74.5 50 67.5 Q54.5 74.5 59 67.5" stroke="${OUT}" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const sweat = w ? `<path d="M87 24 q7 10 0 15 q-7 -5 0 -15 Z" fill="#9FD3F5" stroke="${OUT}" stroke-width="1.8" stroke-linejoin="round"/>` : '';
  return `${earG('L')}${earG('R')}
    <g fill="${s.base}" stroke="${OUT}" stroke-width="3.4">${HEAD}</g>
    <clipPath id="c${id}">${HEAD}</clipPath><g clip-path="url(#c${id})">${pattern}</g>
    <g fill="#FF8FA8" opacity="${expr === 'happy' ? 0.75 : 0.55}"><ellipse cx="19" cy="68" rx="7.5" ry="4.8"/><ellipse cx="81" cy="68" rx="7.5" ry="4.8"/></g>
    <g class="eyes">${eyes}</g>
    <ellipse cx="50" cy="63" rx="4.2" ry="3" fill="#F28AA5"/>${mouth}
    <g stroke="${OUT}" stroke-width="1.8" stroke-linecap="round" opacity=".7"><path d="M13 62 L2 59 M13 68 L3 72 M87 62 L98 59 M87 68 L97 72"/></g>${sweat}`;
}

// ---------- B: flat, no outline ----------
function drawB(s, expr, id) {
  const base = s.base;
  const earC = s.pattern === 'points' ? s.mark : base;
  const earIn = mix(earC, s.dark ? '#E7A7B5' : '#E5708F', s.dark ? 0.55 : 0.4);
  const D = { L: 'M16 48L18 15L46 29Z', R: 'M84 48L82 15L54 29Z' };
  const DI = { L: 'M23 40L24 26L37 32Z', R: 'M77 40L76 26L63 32Z' };
  const g = { cx: 50, cy: 57, rx: 40, ry: 34 };
  const headEl = (a) => `<ellipse cx="50" cy="57" rx="40" ry="34" ${a}/>`;
  const c = {
    ex: 34, ey: 57, er: 6.2, lw: 2, line: lineOf(s), brow: browOf(s), nose: noseOf(s), ny: 66, mw: 5.5,
    blushFill: '#FF8FA8', bo: 0.38, bx: 22, by: 68, brx: 7.5, bry: 4.8, drop: [85, 30], dropStroke: '#fff',
  };
  return assemble({
    halo: s.dark ? { col: '#8A83AA', w: 1.1 } : null,
    earD: D, earSw: 6, headEl,
    ear: (sd) => `<path d="${D[sd]}" fill="${earC}" stroke="${earC}" stroke-width="6" stroke-linejoin="round"/><path d="${DI[sd]}" fill="${earIn}" stroke="${earIn}" stroke-width="3" stroke-linejoin="round"/>`,
    head: `${headEl(`fill="${base}"`)}<clipPath id="c${id}">${headEl('')}</clipPath><g clip-path="url(#c${id})">${pat(s, g, { tab: s.mark, white: '#fff', muz: lighter(base, 0.5), mask: s.mark })}</g>`,
    face: face(s, expr, c),
  });
}

// ---------- C: soft volume ----------
function drawC(s, expr, id) {
  const base = s.base;
  const earC = s.pattern === 'points' ? s.mark : base;
  const earIn = mix(earC, s.dark ? '#E7A7B5' : '#E5708F', s.dark ? 0.6 : 0.42);
  const D = { L: 'M17 47L19 16L46 30Z', R: 'M83 47L81 16L54 30Z' };
  const DI = { L: 'M24 40L25 26L37 32Z', R: 'M76 40L75 26L63 32Z' };
  const g = { cx: 50, cy: 56, rx: 40, ry: 34 };
  const headEl = (a) => `<ellipse cx="50" cy="56" rx="40" ry="34" ${a}/>`;
  const edge = s.dark ? lighter(base, 0.45) : darker(base, 0.28);
  const defs = `<radialGradient id="hg${id}" cx=".34" cy=".28" r=".92"><stop offset="0" stop-color="${lighter(base, s.dark ? 0.22 : 0.34)}"/><stop offset=".5" stop-color="${base}"/><stop offset="1" stop-color="${darker(base, s.dark ? 0.35 : 0.24)}"/></radialGradient>
    <linearGradient id="eg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighter(earC, 0.05)}"/><stop offset="1" stop-color="${darker(earC, 0.08)}"/></linearGradient>
    <linearGradient id="ch${id}" x1="0" y1=".6" x2="0" y2="1"><stop offset="0" stop-color="#3A1B48" stop-opacity="0"/><stop offset="1" stop-color="#3A1B48" stop-opacity=".3"/></linearGradient>
    <radialGradient id="bl${id}"><stop offset="0" stop-color="#FF7F9F" stop-opacity=".85"/><stop offset="1" stop-color="#FF7F9F" stop-opacity="0"/></radialGradient>
    <filter id="bf${id}" x="-40%" y="-100%" width="180%" height="300%"><feGaussianBlur stdDeviation="2.2"/></filter>`;
  const c = {
    ex: 34, ey: 56, er: 6.4, lw: 2, line: s.pattern === 'points' ? '#F3E3C8' : '#6A4868', brow: browOf(s), nose: noseOf(s), ny: 65.5, mw: 5.5, gloss: true,
    blushFill: `url(#bl${id})`, bo: 0.9, bx: 23, by: 68, brx: 10, bry: 7, drop: [85, 30], dropStroke: '#fff',
  };
  return assemble({
    defs,
    shadow: `<ellipse cx="50" cy="92" rx="31" ry="5" fill="#2A1838" opacity=".24" filter="url(#bf${id})"/>`,
    halo: null, earD: D, earSw: 5, headEl,
    ear: (sd) => `<path d="${D[sd]}" fill="url(#eg${id})" stroke="url(#eg${id})" stroke-width="5" stroke-linejoin="round"/><path d="${DI[sd]}" fill="${earIn}" stroke="${earIn}" stroke-width="3" stroke-linejoin="round"/>`,
    head: `${headEl(`fill="url(#hg${id})"`)}<clipPath id="c${id}">${headEl('')}</clipPath>
      <g clip-path="url(#c${id})">${pat(s, g, { tab: s.mark, tabOp: 0.6, white: '#fff', muz: lighter(base, 0.5), muzOp: 0.75, mask: s.mark, maskOp: 0.8 })}
        ${headEl(`fill="url(#ch${id})"`)}
        <ellipse cx="32" cy="32" rx="15" ry="7" transform="rotate(-26 32 32)" fill="#fff" opacity="${s.dark ? 0.16 : 0.26}" filter="url(#bf${id})"/></g>
      ${headEl(`fill="none" stroke="${edge}" stroke-width=".9" stroke-opacity=".5"`)}`,
    face: face(s, expr, c),
  });
}

// ---------- D: colour line (picture book) ----------
function drawD(s, expr, id) {
  const fill = s.dark ? '#5C5773' : s.pattern === 'points' ? s.base : lighter(s.base, 0.28);
  const ol = s.dark ? '#2E2A3F' : mix(fill, '#3A2350', 0.58);
  const earC = s.pattern === 'points' ? lighter(s.mark, 0.25) : fill;
  const earIn = lighter(mix(ol, '#F08AA2', 0.55), 0.35);
  const D = { L: 'M16 47L18 14L46 28Z', R: 'M84 47L82 14L54 28Z' };
  const DI = { L: 'M23 39L24 24L37 31Z', R: 'M77 39L76 24L63 31Z' };
  const g = { cx: 50, cy: 57, rx: 40, ry: 34 };
  const headEl = (a) => `<ellipse cx="50" cy="57" rx="40" ry="34" ${a}/>`;
  const c = {
    ex: 34, ey: 57, er: 5.4, lw: 1.8, eyeCol: darker(ol, 0.35), line: s.pattern === 'points' ? '#FFF4E4' : ol, brow: s.dark ? '#EDE7F5' : ol, nose: '#F29AB0', ny: 66, mw: 5.2,
    blushFill: '#FFA6B8', bo: 0.5, bx: 22, by: 68, brx: 7, bry: 4.4, whisk: [13, 63], drop: [85, 30], dropStroke: ol, scl: ol,
  };
  const sw = 2.2;
  return assemble({
    halo: null, earD: D, earSw: 0, headEl,
    ear: (sd) => `<path d="${D[sd]}" fill="${earC}" stroke="${ol}" stroke-width="${sw}" stroke-linejoin="round"/><path d="${DI[sd]}" fill="${earIn}" stroke="${earIn}" stroke-width="2" stroke-linejoin="round"/>`,
    head: `${headEl(`fill="${fill}"`)}<clipPath id="c${id}">${headEl('')}</clipPath>
      <g clip-path="url(#c${id})">${pat(s, g, { tab: ol, tw: 2.3, tabOp: 0.75, white: '#FFFDF8', muz: lighter(fill, 0.55), mask: mix(s.mark, '#FFFFFF', 0.2), maskOp: 0.85 })}</g>
      ${headEl(`fill="none" stroke="${ol}" stroke-width="${sw}"`)}`,
    face: face(s, expr, c),
  });
}

// ---------- E: mochi ----------
function drawE(s, expr, id) {
  const base = s.base;
  const earC = s.pattern === 'points' ? s.mark : base;
  const earIn = mix(earC, s.dark ? '#E7A7B5' : '#E5708F', s.dark ? 0.55 : 0.4);
  const D = { L: 'M13 46C8 28 17 20 27 22C36 24 40 31 40 38Z', R: 'M87 46C92 28 83 20 73 22C64 24 60 31 60 38Z' };
  const IN = { L: [24, 35, 5.2, 7], R: [76, 35, 5.2, 7] };
  const HD = 'M50 26C77 26 96 41 96 62C96 82 76 94 50 94C24 94 4 82 4 62C4 41 23 26 50 26Z';
  const g = { cx: 50, cy: 60, rx: 46, ry: 34 };
  const headEl = (a) => `<path d="${HD}" ${a}/>`;
  const c = {
    ex: 29, ey: 66, er: 4.7, lw: 1.8, line: lineOf(s), brow: browOf(s), nose: noseOf(s), ny: 72, ns: 0.72, mw: 3.4, sclera: false,
    blushFill: '#FF8FA8', bo: 0.62, bx: 17, by: 75, brx: 9.5, bry: 6, drop: [86, 34], dropStroke: '#fff',
  };
  return assemble({
    halo: s.dark ? { col: '#8A83AA', w: 1.1 } : null, earD: D, earSw: 3, headEl,
    ear: (sd) => `<path d="${D[sd]}" fill="${earC}" stroke="${earC}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="${IN[sd][0]}" cy="${IN[sd][1]}" rx="${IN[sd][2]}" ry="${IN[sd][3]}" fill="${earIn}" transform="rotate(${sd === 'L' ? -28 : 28} ${IN[sd][0]} ${IN[sd][1]})"/>`,
    head: `${headEl(`fill="${base}"`)}<clipPath id="c${id}">${headEl('')}</clipPath>
      <g clip-path="url(#c${id})">${pat(s, g, { tab: s.mark, white: '#fff', muz: lighter(base, 0.5), mask: s.mark })}
        <path d="${HD}" fill="${darker(base, 0.25)}" opacity=".16" transform="translate(0 7)"/>
        <path d="M18 46Q26 34 40 31" stroke="#fff" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="${s.dark ? 0.2 : 0.38}"/></g>`,
    face: face(s, expr, c),
  });
}

// ---------- F: sticker ----------
function drawF(s, expr, id) {
  const base = s.base;
  const earC = s.pattern === 'points' ? s.mark : base;
  const earIn = mix(earC, s.dark ? '#E7A7B5' : '#E5708F', s.dark ? 0.55 : 0.4);
  const D = { L: 'M21 50L23 20L46 33Z', R: 'M79 50L77 20L54 33Z' };
  const DI = { L: 'M28 42L29 28L38 34Z', R: 'M72 42L71 28L62 34Z' };
  const g = { cx: 50, cy: 59, rx: 36, ry: 31 };
  const headEl = (a) => `<ellipse cx="50" cy="59" rx="36" ry="31" ${a}/>`;
  const c = {
    ex: 36, ey: 59, er: 6.4, lw: 2, line: lineOf(s), brow: browOf(s), nose: noseOf(s), ny: 67.5, mw: 5.2,
    blushFill: '#FF8FA8', bo: 0.45, bx: 24, by: 70, brx: 7, bry: 4.4, drop: [80, 33], dropStroke: '#fff',
  };
  return assemble({
    halo: { col: '#FFFFFF', w: 4.4 }, earD: D, earSw: 6, headEl,
    ear: (sd) => `<path d="${D[sd]}" fill="${earC}" stroke="${earC}" stroke-width="6" stroke-linejoin="round"/><path d="${DI[sd]}" fill="${earIn}" stroke="${earIn}" stroke-width="3" stroke-linejoin="round"/>`,
    head: `${headEl(`fill="${base}"`)}<clipPath id="c${id}">${headEl('')}</clipPath><g clip-path="url(#c${id})">${pat(s, g, { tab: s.mark, white: '#fff', muz: lighter(base, 0.5), mask: s.mark })}</g>`,
    face: face(s, expr, c),
  });
}

export const STYLES = [
  { id: 'A', name: 'Actual', note: 'El estilo de ahora, para comparar', draw: drawA },
  { id: 'B', name: 'Plano sin contorno', note: 'Solo color, suave y moderno', draw: drawB },
  { id: 'C', name: 'Volumen suave', note: 'Degradados, brillo y sombra: peluche', draw: drawC },
  { id: 'D', name: 'Línea de color', note: 'Línea fina del color del pelo, de cuento', draw: drawD },
  { id: 'E', name: 'Mochi', note: 'Redondo, achatado y con mucho cachete', draw: drawE },
  { id: 'F', name: 'Sticker', note: 'Borde blanco grueso y sombrita', draw: drawF },
];

let uidCount = 0;
export function catSvg(styleId, skinId, expr = 'normal', uid = `u${++uidCount}`) {
  const st = STYLES.find((x) => x.id === styleId);
  const sk = SKINS.find((x) => x.id === skinId);
  return `<svg class="catsvg" viewBox="0 0 100 100" aria-hidden="true">${st.draw(sk, expr, uid)}</svg>`;
}

// ---------- page ----------
const TILES = ['#EBC35A', '#79BCEB', '#F6AECB', '#A9D99A'];
const FACES = [['normal', 'normal', '#EBC35A'], ['happy', 'contento', '#79BCEB'], ['worried', 'preocupado', '#F6AECB']];
const STILL = new URLSearchParams(location.search).has('still');
const rnd = (a, b) => a + Math.random() * (b - a);

function catEl(styleId, skinId, expr) {
  const el = document.createElement('span');
  el.className = 'cat';
  const uid = `u${++uidCount}`;
  el.innerHTML = catSvg(styleId, skinId, expr, uid);
  const st = STYLES.find((x) => x.id === styleId);
  const sk = SKINS.find((x) => x.id === skinId);
  const pop = () => {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  };
  el.addEventListener('pointerdown', pop);
  if (!STILL) {
    if (expr === 'normal') {
      let open = el.querySelector('.eyes').innerHTML;
      const tpl = document.createElement('template');
      tpl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${st.draw(sk, 'blink', uid)}</svg>`;
      const closed = tpl.content.querySelector('.eyes').innerHTML;
      const blink = () => {
        const eyes = el.querySelector('.eyes');
        eyes.innerHTML = closed;
        setTimeout(() => { eyes.innerHTML = open; }, 150);
        setTimeout(blink, rnd(3000, 7000));
      };
      setTimeout(blink, rnd(1500, 7000));
    }
    const twitch = () => {
      const ear = el.querySelectorAll(Math.random() < 0.5 ? '.eL' : '.eR');
      ear.forEach((e) => { e.classList.remove('twitch'); void e.getBoundingClientRect(); e.classList.add('twitch'); });
      setTimeout(twitch, rnd(4000, 10000));
    };
    setTimeout(twitch, rnd(2000, 9000));
  }
  return el;
}

function tile(styleId, skinId, expr, color, label) {
  const wrap = document.createElement('div');
  wrap.className = 'cell';
  const t = document.createElement('div');
  t.className = 'tile';
  t.style.setProperty('--t', color);
  t.append(catEl(styleId, skinId, expr));
  wrap.append(t);
  if (label) { const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; wrap.append(l); }
  return wrap;
}

function build() {
  const app = document.getElementById('app');
  for (const st of STYLES) {
    const sec = document.createElement('section');
    sec.className = `style s-${st.id}`;
    sec.innerHTML = `<header><b class="letter">${st.id}</b><div><h2>${st.name}</h2><p>${st.note}</p></div></header>`;
    const r1 = document.createElement('div');
    r1.className = 'row';
    SKINS.forEach((sk, i) => r1.append(tile(st.id, sk.id, 'normal', TILES[i], sk.name)));
    const r2 = document.createElement('div');
    r2.className = 'row left';
    FACES.forEach(([ex, label, col]) => r2.append(tile(st.id, 'naranja', ex, col, label)));
    const r3 = document.createElement('div');
    r3.className = 'row darkstrip';
    SKINS.forEach((sk, i) => r3.append(tile(st.id, sk.id, 'normal', TILES[i])));
    sec.append(r1, r2, r3);
    app.append(sec);
  }
}

if (typeof document !== 'undefined' && document.getElementById('app')) build();
