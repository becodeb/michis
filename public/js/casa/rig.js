// The cats of the house, with a body: every pose is a small set of pictures (body, tail, legs...) drawn from the same fur and the same
// head as the stickers (js/art.js). A part is an SVG string in the 180 x 180 box of a cat, feet at y = 180; life.js moves the parts.
import { PAL, headParts, spline, leaf, mix } from '../art.js';

export const EXPRS = ['normal', 'blink', 'happy', 'worried', 'back'];

let uid = 0;
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const clipped = (d, fill, inner) => { const u = `b${uid++}`; return `<clipPath id="${u}"><path d="${d}"/></clipPath>${P(d, fill)}<g clip-path="url(#${u})">${inner}</g>`; };

// ---- what each fur does away from the face
const TABBY = { naranja: 1, tigre: 1, nube: 0.55, miel: 0.6, canela: 0.45 }; // how strong the stripes are
const DARK_LEGS = ['smoking', 'carbon', 'carey'];
const tailCol = (id, c) => ({ siames: c.dk, tricolor: c.dk, carey: c.or, canela: c.dk }[id] || c.fur);
const tailTip = (id, c) => ({ smoking: c.lt, naranja: c.lt, carey: c.dk, nube: c.dk, tigre: c.dk, miel: c.dk, bengala: c.dk, luna: c.lt }[id]);
const pawCol = (id, c) => ({ siames: c.dk, tricolor: '#FFFFFF', copito: '#FFFFFF', carbon: c.fur, carey: c.dk, canela: c.dk, bengala: c.fur }[id] || c.lt);
const shadeOf = (c) => (c.dark ? '#120C16' : mix(c.fur, '#4B2E63', 0.45));
const lineOf = (c) => (c.dark ? '#17101B' : mix(c.fur, '#3A2140', 0.55));
const bib = (id, c) => (id === 'smoking' ? 1 : c.dark ? 0.35 : 0.8);

/** Markings on a torso, clipped by the caller. `box` = [x0, y0, x1, y1]; `side` = seen from the front or the back, else along the back. */
function marks(id, c, [x0, y0, x1, y1], { back = false, side = false } = {}) {
  const w = x1 - x0; const h = y1 - y0;
  const X = (t) => x0 + w * t; const Y = (t) => y0 + h * t;
  const blob = (fill, pts, x = '') => P(spline(pts.map(([a, b]) => [X(a), Y(b)])), fill, x);
  if (TABBY[id]) {
    const r = [];
    if (side) {
      for (let k = 0; k < 4; k++) { const t = 0.26 + k * 0.17; r.push(leaf(X(-0.03), Y(t), X(0.27), Y(t + 0.07), w * 0.06, 3), leaf(X(1.03), Y(t), X(0.73), Y(t + 0.07), w * 0.06, -3)); }
      if (back) for (let k = 0; k < 4; k++) r.push(leaf(X(0.36), Y(0.2 + k * 0.17), X(0.64), Y(0.2 + k * 0.17), w * 0.05, 5));
    } else for (let k = 0; k < 5; k++) { const t = 0.3 + k * 0.14; r.push(leaf(X(t), Y(-0.05), X(t + 0.05), Y(0.42), w * 0.045, 3)); }
    return P(r.join(''), c.dk, `opacity="${TABBY[id] * 0.9}"`);
  }
  switch (id) {
    case 'tricolor': return blob(c.or, [[-0.05, 0.3], [0.24, 0.2], [0.32, 0.5], [0.2, 0.72], [-0.05, 0.7]]) + blob(c.dk, [[0.72, 0.12], [1.05, 0.2], [1.05, 0.62], [0.8, 0.56]]) + blob(c.or, [[0.62, 0.7], [0.86, 0.68], [0.9, 0.9], [0.68, 0.95]]);
    case 'carey': return blob(c.or, [[0, 0.2], [0.3, 0.12], [0.34, 0.42], [0.1, 0.56]]) + blob(c.or, [[0.62, 0.34], [1, 0.3], [0.96, 0.6], [0.7, 0.66]]) + blob(c.or2, [[0.12, 0.7], [0.36, 0.66], [0.4, 0.9], [0.16, 0.95]]) + blob(c.or2, [[0.46, 0.2], [0.6, 0.16], [0.62, 0.32], [0.5, 0.36]]);
    case 'siames': return blob(c.dk, [[-0.1, 0.7], [0.2, 0.62], [0.5, 0.8], [0.8, 0.62], [1.1, 0.7], [1.1, 1.2], [-0.1, 1.2]], 'opacity=".28"');
    case 'bengala': {
      const spots = side && !back ? [[0.12, 0.34], [0.08, 0.56], [0.9, 0.34], [0.94, 0.56], [0.16, 0.76], [0.86, 0.76]] : [[0.18, 0.2], [0.4, 0.1], [0.62, 0.16], [0.84, 0.24], [0.28, 0.44], [0.52, 0.38], [0.74, 0.46], [0.14, 0.6], [0.92, 0.56]];
      return spots.map(([a, b], k) => `<g transform="translate(${X(a).toFixed(1)} ${Y(b).toFixed(1)}) rotate(${k * 70})"><circle r="6" fill="${c.or}"/><path d="M4 -4.500A6 6 0 1 0 6 1.500" fill="none" stroke="${c.dk}" stroke-width="3" stroke-linecap="round"/></g>`).join('');
    }
    case 'esfinge': return `<g fill="none" stroke="${c.dk}" stroke-width="2" stroke-linecap="round" opacity=".7">${[0.3, 0.44, 0.58].map((t, k) => `<path d="M${X(0.02)} ${Y(t)}q${w * 0.1} ${4 + k} ${w * 0.2} 0M${X(0.78)} ${Y(t)}q${w * 0.1} ${4 + k} ${w * 0.2} 0"/>`).join('')}</g>`;
    default: return '';
  }
}

function tail(d, id, c, w) {
  const tip = tailTip(id, c);
  const line = (stroke, width, x = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${x}/>`;
  return line(tailCol(id, c), w, 'stroke-linecap="round"')
    + (TABBY[id] || id === 'bengala' ? line(c.dk, w, `stroke-dasharray="4 10" opacity="${(TABBY[id] || 1) * 0.8}"`) : '')
    + (tip ? line(tip, w, 'stroke-linecap="round" pathLength="100" stroke-dasharray="20 300" stroke-dashoffset="-82"') : '')
    + line('#fff', w * 0.22, `stroke-linecap="round" opacity="${c.dark ? 0.12 : 0.22}" transform="translate(-${w * 0.16} -${w * 0.18})"`);
}

/** A head, 100 x 100. `back` is the same head seen from behind. */
export function headSvg(id, expr) {
  const c = PAL[id];
  const d = headParts(id, expr === 'back' ? 'normal' : expr);
  const s = P(d.earL, d.ears[0]) + P(d.earR, d.ears[1]);
  if (expr !== 'back') return s + P(d.innerL, c.ein) + P(d.innerR, c.ein) + d.face;
  const shade = shadeOf(c);
  let m = '';
  if (TABBY[id]) m = P([[30, 0.3], [40, 0.1], [50, 0], [60, -0.1], [70, -0.3]].map(([x, b]) => leaf(x, 26, x + (x - 50) * 0.1, 56, 4.6, b)).join(''), c.dk, `opacity="${TABBY[id]}"`);
  if (id === 'tricolor') m = P(spline([[8, 40], [34, 24], [48, 34], [42, 60], [20, 70]]), c.or) + P(spline([[62, 26], [92, 40], [94, 66], [72, 60]]), c.dk);
  if (id === 'carey') m = P(spline([[20, 34], [44, 26], [46, 48], [26, 62]]), c.or) + P(spline([[62, 50], [84, 44], [88, 70], [66, 74]]), c.or);
  if (id === 'siames') m = P(spline([[50, 26], [70, 30], [62, 50], [50, 56], [38, 50], [30, 30]]), c.dk, 'opacity=".35"');
  if (id === 'bengala') m = marks(id, c, [14, 34, 86, 90], { back: true });
  return s + P(d.earL, shade, 'opacity=".16"') + P(d.earR, shade, 'opacity=".16"') + clipped(d.head, c.fur, m);
}

/** One raised front leg, 40 x 80, shoulder at 20, 12. */
export function armSvg(id) {
  const c = PAL[id];
  return `<rect x="11.500" y="4" width="17" height="60" rx="8.500" fill="${c.fur}"/><ellipse cx="20" cy="62" rx="10.500" ry="9" fill="${pawCol(id, c)}"/><path d="M16.500 62v6M23.500 62v6" stroke="${lineOf(c)}" stroke-width="1.800" stroke-linecap="round" opacity=".6"/>`;
}

function sit(id, back) {
  const c = PAL[id];
  const body = 'M46 74C38 96 22 118 20 148C19 168 27 180 46 180H94C113 180 121 168 120 148C118 118 102 96 94 74Z';
  const line = `fill="none" stroke="${lineOf(c)}" stroke-width="2.200" stroke-linecap="round"`;
  let s = marks(id, c, [20, 74, 120, 180], { back, side: true });
  if (back) {
    s += `<path d="M70 96V150" stroke="${shadeOf(c)}" stroke-width="3" opacity=".18" stroke-linecap="round"/><g ${line} opacity=".4"><path d="M28 152C36 136 52 146 50 172"/><path d="M112 152C104 136 88 146 90 172"/></g>`;
  } else {
    const leg = DARK_LEGS.includes(id) ? c.fur : mix(c.fur, c.lt, 0.35);
    s += P('M52 78C46 100 48 128 58 150H82C92 128 94 100 88 78Z', c.lt, `opacity="${bib(id, c)}"`)
      + P('M20 150C22 128 44 126 50 148C53 162 50 180 40 184H10Z', c.fur) + P('M120 150C118 128 96 126 90 148C87 162 90 180 100 184H130Z', c.fur)
      + `<g ${line} opacity=".55"><path d="M30 138C42 130 52 142 51 162"/><path d="M110 138C98 130 88 142 89 162"/></g>`
      + `<rect x="53" y="118" width="16" height="64" rx="8" fill="${leg}"/><rect x="71" y="118" width="16" height="64" rx="8" fill="${leg}"/>`
      + `<g fill="${pawCol(id, c)}"><ellipse cx="60" cy="174" rx="10.500" ry="8"/><ellipse cx="80" cy="174" rx="10.500" ry="8"/><ellipse cx="38" cy="176" rx="13" ry="7"/><ellipse cx="102" cy="176" rx="13" ry="7"/></g>`
      + `<g stroke="${lineOf(c)}" stroke-width="1.800" stroke-linecap="round" opacity=".6"><path d="M57 173v5M63 173v5M77 173v5M83 173v5M34 175v4M41 175v4M99 175v4M106 175v4M70 124V166"/></g>`;
  }
  s += `<ellipse cx="70" cy="86" rx="36" ry="13" fill="${shadeOf(c)}" opacity=".3"/><path d="M104 88C118 116 124 140 118 186H150V80Z" fill="${shadeOf(c)}" opacity=".18"/>`;
  return { tail: tail(back ? 'M96 168C124 176 140 160 130 142C124 130 136 120 132 106' : 'M112 166C136 168 142 148 130 134C122 124 128 112 136 110', id, c, 13), body: clipped(body, c.fur, s) };
}

function loaf(id, hang) {
  const c = PAL[id];
  const body = 'M22 126C8 126 6 110 10 94C16 68 40 54 76 54C116 54 142 66 150 92C155 110 150 126 136 126Z';
  let s = marks(id, c, [10, 54, 152, 126]) + `<path d="M96 126C92 100 118 86 138 100" fill="none" stroke="${lineOf(c)}" stroke-width="2.200" stroke-linecap="round" opacity=".45"/>`;
  if (id === 'smoking' || TABBY[id]) s += P('M34 82H86L78 130H42Z', c.lt, `opacity="${id === 'smoking' ? 1 : 0.7}"`);
  s += `<ellipse cx="60" cy="90" rx="40" ry="14" fill="${shadeOf(c)}" opacity=".3"/><rect x="0" y="112" width="160" height="20" fill="${shadeOf(c)}" opacity=".16"/>`;
  const paws = `<g fill="${pawCol(id, c)}"><rect x="34" y="112" width="25" height="14" rx="7"/><rect x="61" y="112" width="25" height="14" rx="7"/></g><g stroke="${lineOf(c)}" stroke-width="1.700" stroke-linecap="round" opacity=".55"><path d="M43 120v5M50 120v5M70 120v5M77 120v5"/></g>`;
  const round = hang ? '' : tail('M140 104C160 112 152 124 128 122C112 121 104 121 98 121', id, c, 12);
  return { tail: tail('M136 114C158 116 156 140 152 158C149 174 160 180 166 174', id, c, 13), body: clipped(body, c.fur, s) + round + paws };
}

function curl(id) {
  const c = PAL[id];
  const body = 'M10 74C8 34 44 8 88 8C130 8 154 34 153 66C152 94 126 106 82 106C40 106 12 100 10 74Z';
  return clipped(body, c.fur, `${marks(id, c, [24, 6, 156, 100])}<path d="M106 98C92 70 112 46 142 54" fill="none" stroke="${lineOf(c)}" stroke-width="2.400" stroke-linecap="round" opacity=".45"/>
<path d="M10 80C30 116 130 116 156 64V120H0Z" fill="${shadeOf(c)}" opacity=".2"/><ellipse cx="50" cy="76" rx="42" ry="30" fill="${shadeOf(c)}" opacity=".24"/>`)
    + tail('M146 72C150 98 120 104 92 101C78 99.500 70 98 64 95', id, c, 15)
    + `<ellipse cx="72" cy="98" rx="12" ry="7" fill="${pawCol(id, c)}"/><path d="M69 98v5M75 98v5" stroke="${lineOf(c)}" stroke-width="1.700" stroke-linecap="round" opacity=".55"/>`;
}

/** Side view, walking right. The legs are parts of their own, so they really step. */
function walk(id) {
  const c = PAL[id];
  const far = mix(c.fur, shadeOf(c), 0.3); const paw = pawCol(id, c); const farPaw = mix(paw, shadeOf(c), 0.3);
  const leg = (x, f, p) => `<path d="M${x - 11} 120C${x - 12} 146 ${x - 9} 160 ${x - 9} 172H${x + 9}C${x + 9} 160 ${x + 12} 146 ${x + 11} 120Z" fill="${f}"/><path d="M${x - 9} 166H${x + 9}V171C${x + 15} 172 ${x + 15} 180 ${x + 8} 180H${x - 7}C${x - 11} 180 ${x - 11} 172 ${x - 9} 166Z" fill="${p}"/>`;
  const belly = id === 'smoking' ? [c.lt, 0.9] : [c.dark ? shadeOf(c) : c.lt, 0.4];
  return {
    tail: tail('M34 104C14 100 8 82 16 66C22 54 14 44 8 40', id, c, 13),
    fb: leg(58, far, farPaw), ff: leg(110, far, farPaw), nb: leg(44, c.fur, paw), nf: leg(126, c.fur, paw),
    body: clipped('M26 114C24 92 42 82 66 85C90 88 104 88 122 84C142 86 150 104 144 126C139 143 120 148 104 145C86 141 74 143 58 147C36 150 28 136 26 114Z', c.fur,
      `${marks(id, c, [22, 84, 148, 160])}<path d="M20 132C60 126 110 128 150 118V160H20Z" fill="${belly[0]}" opacity="${belly[1]}"/><path d="M30 128C30 108 52 100 62 118" fill="none" stroke="${lineOf(c)}" stroke-width="2.200" stroke-linecap="round" opacity=".35"/>`),
  };
}

/** On its back, belly up. */
function belly(id) {
  const c = PAL[id];
  const leg = (x, y, r, l) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-9" y="-${l}" width="18" height="${l + 8}" rx="9" fill="${c.fur}"/><ellipse cy="-${l - 5}" rx="10" ry="8.500" fill="${pawCol(id, c)}"/><g fill="${c.ein}"><ellipse cy="-${l - 6}" rx="4" ry="3"/><circle cx="-5" cy="-${l}" r="1.700"/><circle cx="0" cy="-${l + 1.6}" r="1.700"/><circle cx="5" cy="-${l}" r="1.700"/></g></g>`;
  return {
    tail: tail('M146 90C166 96 174 84 170 72', id, c, 13),
    body: clipped('M26 78C24 54 52 42 92 42C132 42 154 58 152 80C150 100 124 106 88 106C50 106 28 100 26 78Z', c.fur,
      `${marks(id, c, [26, 42, 152, 106], { side: true })}<ellipse cx="92" cy="60" rx="42" ry="22" fill="${c.lt}" opacity="${id === 'smoking' ? 1 : c.dark ? 0.45 : 0.85}"/><path d="M20 92C60 108 120 108 156 88V112H20Z" fill="${shadeOf(c)}" opacity=".22"/>`),
    p1: leg(76, 58, -14, 26), p2: leg(94, 54, 10, 27), p3: leg(122, 60, 6, 25), p4: leg(140, 70, 30, 24),
  };
}

const AIR = 20; // room around the 180 box, so a tail is never cut
const doc = (w, h, inner, dx = 0, dy = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><g transform="translate(${dx} ${dy})">${inner}</g></svg>`;
const part = (cls, inner, dx, dy) => [cls, doc(180 + AIR * 2, 180 + AIR * 2, inner, dx + AIR, dy + AIR)];

export const headDoc = (id, expr) => doc(100, 100, headSvg(id, expr));
export const armDoc = (id) => doc(40, 80, armSvg(id));

const POSES = {
  sit: (id) => { const s = sit(id, false); return [part('tail', s.tail, 20, 0), part('bd', s.body, 20, 0)]; },
  back: (id) => { const s = sit(id, true); return [part('tail', s.tail, 20, 0), part('bd', s.body, 20, 0)]; },
  loaf: (id) => [part('bd', loaf(id, false).body, 10, 54)],
  hang: (id) => { const s = loaf(id, true); return [part('tail', s.tail, 10, 54), part('bd', s.body, 10, 54)]; },
  curl: (id) => [part('bd', curl(id), 8, 74)],
  walk: (id) => { const w = walk(id); return [part('tail', w.tail, 0, 0), part('leg fb', w.fb, 0, 0), part('leg ff', w.ff, 0, 0), part('bd', w.body, 0, 0), part('leg nb', w.nb, 0, 0), part('leg nf', w.nf, 0, 0)]; },
  belly: (id) => { const b = belly(id); return [part('tail', b.tail, 10, 74), part('bd', b.body, 10, 74), part('pw p1', b.p1, 10, 74), part('pw p2', b.p2, 10, 74), part('pw p3', b.p3, 10, 74), part('pw p4', b.p4, 10, 74)]; },
};
/** The parts of a pose, back to front: [[class, svg]...]. */
export const poseDocs = (id, pose) => POSES[pose](id);
export const POSE_NAMES = Object.keys(POSES);
