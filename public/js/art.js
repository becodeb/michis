// Cat art: "Ilustrado" sticker cats. Every cat is four stacked SVG layers (viewBox 0 0 100 100):
//   bgl = paper shadow + white die-cut, el/er = ears (own layers so they can twitch), cb = head + face.
// The die-cut follows ONE smooth silhouette path (spline through the head/ear points), so the outline has no
// tufts, nicks or bumps: all the personality (markings, eyes, muzzle) lives inside it.
import { flags } from './flags.js';
import { pic } from './bitmaps.js';
const f = (v) => +(+v).toFixed(1);
const CUT = 4.2; // die-cut border width
const CUT_SMALL = 3.4; // and on the reduced face, which is also drawn larger in its box
const SMALL_PX = 44; // below this size on screen a cat uses the reduced face: bigger eyes and nose, no whiskers, no shading
const DARK = '#2E2438';
const PLUM = '#5E2E48';
// ---------------------------------------------------------------- colour + geometry helpers
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = hx(a); const B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
export const lighter = (c, t) => mix(c, '#FFFFFF', t);
export const darker = (c, t) => mix(c, '#2A1838', t);

/** Smooth closed path through points (a third value of 1 makes a sharp corner). */
export function spline(pts, closed = true) {
  const n = pts.length;
  const at = (i) => pts[closed ? (i + n) % n : Math.min(Math.max(i, 0), n - 1)];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1); const p1 = at(i); const p2 = at(i + 1); const p3 = at(i + 2);
    const c1 = p1[2] ? p1 : [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = p2[2] ? p2 : [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

/** Tapered brush stroke, widest at `skew`. */
export function leaf(x1, y1, x2, y2, w, bend = 0, skew = 0.5) {
  const dx = x2 - x1; const dy = y2 - y1; const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L; const ny = dx / L;
  const mx = x1 + dx * skew; const my = y1 + dy * skew;
  const a = w / 2 + bend; const b = w / 2 - bend;
  return `M${f(x1)} ${f(y1)}Q${f(mx + nx * a * 2)} ${f(my + ny * a * 2)} ${f(x2)} ${f(y2)}Q${f(mx - nx * b * 2)} ${f(my - ny * b * 2)} ${f(x1)} ${f(y1)}Z`;
}
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const shrink = (pts, k, ax, ay) => pts.map(([x, y, r]) => [ax + (x - ax) * k, ay + (y - ay) * k, (r || 0) * k]);
const mirror = (pts) => pts.map(([x, y, s]) => [100 - x, y, s]);

// ---------------------------------------------------------------- skins (natural fur tones)
export const PAL = {
  naranja: { fur: '#E8914B', dk: '#B8602C', lt: '#F8E3C0', ein: '#EDA796', iris: '#D9A33A', nose: '#D9737D', line: '#6A3B45', brow: '#7A4020', closed: '#4A2A2A' },
  carbon: { fur: '#38303A', dk: '#2A242C', lt: '#554A54', ein: '#8E6671', iris: '#E6C23E', nose: '#9A6070', line: '#D9C7C9', brow: '#D6CADC', closed: '#E6C23E', dark: 1 },
  siames: { fur: '#EFDFC5', dk: '#6B4E43', lt: '#F8EEDC', ein: '#A87A74', iris: '#6DB2E8', nose: '#B07880', line: '#EAD9C6', brow: '#5E3F3A', closed: '#4A3028' },
  tricolor: { fur: '#FBF3E6', dk: '#3B343E', or: '#E39339', lt: '#FFFFFF', ein: '#F0B3AA', nose: '#E58A98', line: '#6A4A52', brow: '#4A3340', closed: '#4A3340' },
  nube: { fur: '#A9B2C5', dk: '#8993A9', lt: '#D8DEE9', ein: '#D6A3B3', iris: '#D8B65E', nose: '#C98C9A', line: '#5A4660', brow: '#5B6478', closed: '#4A4862' },
  copito: { fur: '#F3EEF4', dk: '#D9CFE3', lt: '#FFFFFF', ein: '#F7BCC8', nose: '#F29AAC', line: '#6A4A5A', brow: '#7C6A8A', closed: '#5A4668' },
  smoking: { fur: '#37313C', dk: '#2A242E', lt: '#FBF8F4', ein: '#E0A0AE', iris: '#8FBF5A', nose: '#E58D9B', line: '#6A4A5A', brow: '#E1D8EA', closed: '#9BCB62', dark: 1 },
  tigre: { fur: '#A3A8B7', dk: '#4F566A', lt: '#DADDE5', ein: '#D8A2B0', iris: '#BDB04A', nose: '#B87880', line: '#5A4452', brow: '#40465A', closed: '#40465A' },
  carey: { fur: '#3A2F35', dk: '#2A2125', or: '#D9822F', or2: '#B8561C', lt: '#B88D70', ein: '#C98A8C', iris: '#E3A53A', nose: '#CF8A92', line: '#EBD6C8', brow: '#E8D4C2', closed: '#E3A53A', dark: 1 },
  miel: { fur: '#E9B96B', dk: '#C8924A', lt: '#FAE8C2', ein: '#F1A58C', nose: '#D68A8A', line: '#6A4048', brow: '#7A4F28', closed: '#4A3028' },
  bengala: { fur: '#E0AC6A', dk: '#5B3722', lt: '#FCEFD8', or: '#B4713A', ein: '#EDAE98', iris: '#86BF6E', nose: '#C9716E', line: '#5E3A38', brow: '#5B3722', closed: '#4A2C1E' },
  esfinge: { fur: '#EBC6B8', dk: '#C8958A', lt: '#F8E2D8', ein: '#E39C98', iris: '#8ACBC0', nose: '#D98088', line: '#80505A', brow: '#9A6460', closed: '#7A4A50' },
  canela: { fur: '#A8633E', dk: '#6E3A24', lt: '#F0D2AE', ein: '#DE9C84', iris: '#D3D06C', nose: '#8E4A48', line: '#5A2E2A', brow: '#5A2E1E', closed: '#4A2218' },
  luna: { fur: '#5D6282', dk: '#454A68', lt: '#E9ECF7', ein: '#C99AB4', iris: '#F0B23E', irisL: '#7CC8F2', nose: '#E39AAC', line: '#4A4666', brow: '#DDE2F2', closed: '#E9ECF7', dark: 1 },
};
// ear colours: [left, right]; default is the fur
const earCols = (id, c) => ({ siames: [c.dk, c.dk], tricolor: [c.or, c.dk], carey: [c.dk, c.or], canela: [c.dk, c.dk] }[id] || [c.fur, c.fur]);
const EYE = {
  naranja: { t: 'almond', w: 7, h: 5.6, pup: 'slit' }, carbon: { t: 'round', w: 6.2, h: 6.6, pup: 'slit' },
  siames: { t: 'almond', w: 7.8, h: 4.8, rot: 14, pup: 'slit' }, tricolor: { t: 'round', w: 5.6, h: 6 },
  nube: { t: 'round', w: 6.8, h: 6.2, lid: 0.42, pup: 'round' }, copito: { t: 'round', w: 6.6, h: 7, gap: -2 },
  smoking: { t: 'round', w: 6.2, h: 6.6, pup: 'round' }, tigre: { t: 'almond', w: 7, h: 5.2, rot: 8, pup: 'slit' },
  carey: { t: 'round', w: 6.2, h: 6.6, pup: 'slit' }, miel: { t: 'round', w: 5.8, h: 6.2 },
  bengala: { t: 'almond', w: 7.4, h: 5.6, rot: 6, pup: 'slit' }, esfinge: { t: 'almond', w: 8.4, h: 6.4, rot: 10, pup: 'slit' },
  canela: { t: 'almond', w: 7.4, h: 5.4, rot: 4, pup: 'round' }, luna: { t: 'round', w: 6.6, h: 6.8, pup: 'round' },
};

// ---------------------------------------------------------------- shared face pieces
const lens = (x, y, w, h) => `M${f(x - w)} ${f(y)}Q${f(x)} ${f(y - h * 2)} ${f(x + w)} ${f(y)}Q${f(x)} ${f(y + h * 2)} ${f(x - w)} ${f(y)}Z`;
const dropMarkup = (x, y, s, stroke = '#fff') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0C1.5 4 5 6.5 5 10A5 5 0 0 1 -5 10C-5 6.5 -1.5 4 0 0Z" fill="#8CCBF0" stroke="${stroke}" stroke-width="${f(1.3 / s)}" stroke-linejoin="round"/>`;

/** One eye. side = -1 left, 1 right. */
function eye(id, c, x, y, side, expr, scale = 1, lw = 2.4) {
  const E = EYE[id];
  const iris = (side < 0 && c.irisL) || c.iris; // Luna's eyes differ
  const w0 = E.w * scale; const h0 = E.h * scale;
  const rot = (E.rot || 0) * -side;
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  if (expr === 'blink') return `<path d="M${f(x - w0)} ${f(y - 0.4)}q${f(w0)} ${f(h0 * 0.95)} ${f(w0 * 2)} 0" stroke="${c.closed}" stroke-width="${lw}" stroke-linecap="round" fill="none"${tr}/>`;
  if (expr === 'happy') return `<path d="M${f(x - w0)} ${f(y + h0 * 0.35)}q${f(w0)} ${f(-h0 * 1.55)} ${f(w0 * 2)} 0" stroke="${c.closed}" stroke-width="${lw + 0.3}" stroke-linecap="round" fill="none"${tr}/>`;
  const k = expr === 'worried' ? 1.1 : 1;
  const w = w0 * k; const h = h0 * k;
  const body = E.t === 'almond' ? `<path d="${lens(x, y, w, h)}" fill="${iris || DARK}"${tr}/>` : `<ellipse cx="${x}" cy="${y}" rx="${f(w)}" ry="${f(h)}" fill="${iris || DARK}"${tr}/>`;
  let s = body;
  if (c.iris) {
    s += E.pup === 'round'
      ? `<ellipse cx="${x}" cy="${y}" rx="${f(w * 0.5)}" ry="${f(h * 0.55)}" fill="${DARK}"${tr}/>`
      : `<ellipse cx="${x}" cy="${y}" rx="${f(w * 0.24)}" ry="${f(h * 0.88)}" fill="${DARK}"${tr}/>`;
  }
    s += `<circle cx="${f(x + w * 0.3)}" cy="${f(y - h * 0.34)}" r="${f(1.15 * scale)}" fill="#fff"${tr}/>`;
    const lid = c.dark ? lighter(c.fur, 0.1) : DARK;
    s += `<path d="M${f(x - w - 0.3)} ${f(y + 0.4)}A${f(w + 0.3)} ${f(h + 0.4)} 0 0 1 ${f(x + w + 0.3)} ${f(y + 0.4)}" stroke="${c.dark ? '#14101A' : lid}" stroke-width="2.1" stroke-linecap="round" fill="none"${tr}/>`;
    s += `<path d="M${f(x - side * (w + 0.3))} ${f(y + 0.4)}l${f(-side * 2.2)} -1.7" stroke="${c.dark ? '#14101A' : lid}" stroke-width="1.8" stroke-linecap="round"${tr}/>`;
  if (E.lid) {
    const yl = y - h + 2 * h * E.lid;
    s += `<path d="M${f(x - w - 2)} ${f(y - h - 3)}H${f(x + w + 2)}V${f(yl)}H${f(x - w - 2)}Z" fill="${c.fur}"/>`
      + `<path d="M${f(x - w - 1)} ${f(yl)}H${f(x + w + 1)}" stroke="${DARK}" stroke-width="2" stroke-linecap="round"/>`;
  }
  return s;
}

function browsMarkup(c, lx, rx, y, w) {
  const col = c.brow;
  return `<path d="${leaf(lx - w * 1.4, y - 6.5, lx + w * 0.7, y - 10.5, 2.8, 0.4)}${leaf(rx + w * 1.4, y - 6.5, rx - w * 0.7, y - 10.5, 2.8, -0.4)}" fill="${col}"/>`;
}

function mouthMarkup(c, expr, x, y, lw = 1.9) {
  const st = `stroke="${c.line}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  if (expr === 'happy') {
    return `<path d="M${x - 4.8} ${y}A4.8 4.8 0 0 0 ${x + 4.8} ${y}Z" fill="${PLUM}" stroke="${PLUM}" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="${x}" cy="${y + 3.4}" rx="2.3" ry="1.3" fill="#F58BA6"/>`;
  }
  if (expr === 'worried') return `<path d="M${x - 3.8} ${y + 2.6}q3.8 -3.4 7.6 0" ${st}/>`;
  return `<path d="M${x} ${y - 3}V${y}M${x - 5} ${y - 0.4}q2.5 3.6 5 0.4q2.5 3.2 5 -0.4" ${st}/>`;
}

const noseMarkup = (c, x, y, s = 1) => `<path d="M${f(x - 4.6 * s)} ${f(y - 1.8 * s)}Q${x} ${f(y - 4.4 * s)} ${f(x + 4.6 * s)} ${f(y - 1.8 * s)}Q${f(x + 3.6 * s)} ${f(y + 2.6 * s)} ${x} ${f(y + 3.6 * s)}Q${f(x - 3.6 * s)} ${f(y + 2.6 * s)} ${f(x - 4.6 * s)} ${f(y - 1.8 * s)}Z" fill="${c.nose}"/>`;

/** Eyes + brows + nose + mouth + sweat drop. L = layout. */
function faceMarkup(id, c, expr, L) {
  const ex = L.ex + (EYE[id].gap || 0);
  const lx = ex; const rx = 100 - ex; const y = L.ey;
  let s = eye(id, c, lx, y, -1, expr, L.es || 1, L.lw) + eye(id, c, rx, y, 1, expr, L.es || 1, L.lw);
  if (expr === 'worried') {
    s += browsMarkup(c, lx, rx, y - (EYE[id].h || 6) * 0.2, EYE[id].w * 0.8);
  }
  s += noseMarkup(c, 50, L.ny, L.ns || 1) + mouthMarkup(c, expr, 50, L.ny + (L.my || 6.2), L.lw && L.lw * 0.75);
  if (L.whisk) {
    s += `<g stroke="${c.dark ? '#B9AEC0' : darker(c.fur, 0.4)}" stroke-width="1" stroke-linecap="round" fill="none" opacity=".55">${L.whisk.map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 1.4} ${x2} ${y2}"/>`).join('')}</g>`;
  }
  if (expr === 'worried') s += dropMarkup(L.dx, L.dy, L.ds || 0.75);
  return s;
}

// ---------------------------------------------------------------- layer assembly
function layers(o) {
  const { S, uid, small } = o;
  const BW = small ? CUT_SMALL : CUT;
  const sh = (dx, dy, op, w) => `<path d="${S}" transform="translate(${dx} ${dy})" fill="#2B1A3C" stroke="#2B1A3C" stroke-linejoin="round" stroke-width="${w}" opacity="${op}"/>`;
  const cut = (dx, dy) => `<path d="${S}" transform="translate(${dx} ${dy})" fill="#fff" stroke="#fff" stroke-width="${BW * 2}" stroke-linejoin="round"/>`;
  const bg = sh(2.4, 3.8, 0.1, BW * 2 + 2.4) + sh(1.8, 2.8, 0.14, BW * 2 + 1.2)
    + `<path d="${S}" fill="none" stroke="#2B1A3C" stroke-opacity=".12" stroke-width="${BW * 2 + 1}" stroke-linejoin="round"/>${cut(0, 0)}${cut(0.8, 0.5)}${cut(-0.5, 0.8)}`;
  const ear = (side) => {
    const d = side === 'L' ? o.earL : o.earR;
    const fill = o.earFill[side === 'L' ? 0 : 1];
    return `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="${BW * 2 + 0.6}" stroke-linejoin="round"/>`
      + `<path d="${d}" fill="${fill}"/>${side === 'L' ? o.innerL : o.innerR}`;
  };
  const head = `<clipPath id="h${uid}"><path d="${o.head}"/></clipPath>`
    + `<path d="${o.head}" fill="${o.fur}"/><g clip-path="url(#h${uid})">${o.under || ''}${o.marks}</g>`
    + `<g class="face">${o.face}</g>`;
  return { bg, el: ear('L'), er: ear('R'), cb: head, face: o.face };
}
// ---------------------------------------------------------------- variant 2: Ilustrado
const G2 = {
  naranja: {}, carbon: { eh: -3, ex: 1 }, siames: { eh: -3, ex: 3, w: 0.94 }, tricolor: { eh: 2 }, nube: { eh: 3, ex: -3, w: 1.04 },
  copito: { eh: -3, ex: -1, w: 0.95 }, smoking: { eh: -1 }, tigre: { eh: -2, ex: 3, w: 1.02 }, carey: { eh: 1 }, miel: { eh: 4, ex: -2, w: 1.02 },
  bengala: { eh: 2, ex: 1 }, esfinge: { eh: -5, ex: 5, w: 0.92 }, canela: { eh: -3, ex: 2, w: 0.96 }, luna: { eh: -1, w: 1.02 },
};
// right half, going up the inner edge, round the tip, and down the outer edge ('e' = ear point), then the cheek
const ER2 = [[60, 25.5, 'e'], [70, 18, 'e'], [77, 12, 'e'], [81, 9.5, 'e'], [84.5, 13, 'e'], [87.5, 25, 'e'], [89.5, 38, 'e'], [91, 49, 'e']];
const CR2 = [[92, 60], [88, 73], [77, 84], [63, 89.5]];
function v2Geo(id) {
  const p = { eh: 0, ex: 0, w: 1, ...G2[id] };
  const tf = (q) => {
    const [x, y, t] = q;
    if (t === 'e') return [50 + (x - 50) + p.ex, y + (p.eh * (48 - y)) / 38.5 * 1, 'e'];
    return [50 + (x - 50) * p.w, y];
  };
  const er = ER2.map(tf); const cr = CR2.map(tf);
  const el = er.map(([x, y]) => [100 - x, y]);
  const S = spline([[50, 29.2], ...er.map(([x, y]) => [x, y]), ...cr, [50, 91], ...mirror(cr).reverse(), ...el.slice().reverse()]);
  const hd = [[50, 29], [64, 30.5], [78, 35], [88, 46], [92, 60], [88, 73], [77, 84], [63, 89.5], [50, 91], [37, 89.5], [23, 84], [12, 73], [8, 60], [12, 46], [22, 35], [36, 30.5]].map(([x, y]) => [50 + (x - 50) * p.w, y]);
  const closeR = [[86, 58], [72, 50], [60, 40]];
  const eRpts = [[50, 29.2, 1], ...er, ...closeR];
  const eLpts = [[50, 29.2, 1], ...er.map(([x, y]) => [100 - x, y]), ...closeR.map(([x, y]) => [100 - x, y])];
  const inR = shrink([...er, ...closeR.slice(0, 2)], 0.55, 74, 44);
  const inL = inR.map(([x, y]) => [100 - x, y]);
  return { S, head: spline(hd), earL: spline(eLpts), earR: spline(eRpts), innerL: spline(inL), innerR: spline(inR), hd };
}

function marks2(id, c, uid) {
  const bean = (x, y, s = 1) => spline([[38, 65], [46, 60.5], [54, 60.5], [62, 65], [63, 73], [56, 79], [50, 80.5], [44, 79], [37, 73]].map(([a, b]) => [50 + (a - 50) * s, y + (b - 70) * s + 0]));
  const mz = (fill, op = 1) => P(bean(50, 70), fill, `opacity="${op}"`);
  switch (id) {
    case 'naranja': return mz(c.lt) + P([leaf(50, 46, 50.5, 30.5, 4.2, -0.3, 0.4), leaf(41, 44, 36, 33.5, 3.2, 0.6), leaf(59, 42, 65, 33, 3, -0.5), leaf(45, 37, 43, 31.5, 2), leaf(56, 37, 59, 31.5, 2.2),
      leaf(9, 51, 26, 55, 3.6, 0.5), leaf(10, 60, 24, 61, 2.8), leaf(91, 50, 74, 54, 3.8, -0.4), leaf(90, 59, 76, 60.5, 2.8), leaf(88, 68, 79, 67.5, 2)].join(''), c.dk, 'opacity=".9"');
    case 'carbon': return mz(c.lt, 0.7) + P([leaf(40, 38, 36, 47, 2.2), leaf(60, 37, 64, 45, 2), leaf(48, 33, 50, 42, 1.8)].join(''), '#51454F');
    case 'siames': return P(spline([[50, 31], [57, 36], [53, 46], [50, 50], [46.5, 45], [43, 36]]), c.dk, 'opacity=".42"')
      + P(spline([[50, 52], [58, 56], [66, 63], [64, 75], [56, 83], [50, 85], [44, 83], [36, 75], [34, 63], [42, 56]]), '#8B6A58', 'opacity=".45"')
      + P(spline([[50, 55], [57, 59], [63, 65], [60, 75], [54, 81], [50, 82], [46, 81], [40, 75], [37, 65], [43, 59]]), c.dk);
    case 'tricolor': return P(spline([[14, 36], [30, 29], [46, 31], [52, 41], [46, 49], [43, 58], [34, 62], [24, 56], [13, 47]]), c.or)
      + P(spline([[60, 30], [76, 29], [92, 46], [88, 62], [79, 65], [73, 56], [66, 51], [62, 42]]), c.dk)
      + P(spline([[65, 77], [76, 73], [83, 80], [73, 88], [64, 85]]), c.or) + P(spline([[25, 82], [31, 79], [36, 85], [28, 89]]), c.dk);
    case 'nube': return mz(c.lt, 0.9) + P([leaf(44, 37, 43, 45, 2.4), leaf(51, 35.5, 51.5, 46, 2.8), leaf(58, 37, 59.5, 44, 2.2), leaf(90, 56, 78, 59, 2.2), leaf(10, 57, 22, 59.5, 2.4)].join(''), c.dk, 'opacity=".6"');
    case 'copito': return mz('#fff', 0.7) + P(spline([[50, 34], [55, 40], [50, 47], [45, 40]]), c.dk, 'opacity=".5"');
    case 'smoking': return P(spline([[47, 28, 1], [52, 29, 1], [53.5, 44], [58, 58], [66, 66], [64, 79], [51, 86], [37, 80], [34, 68], [42, 60], [45, 45]]), c.lt);
    case 'tigre': return mz(c.lt, 0.95) + P([leaf(38, 44, 43, 30, 3.8, 0.6), leaf(46, 46, 48, 29.5, 4, -0.4), leaf(54, 46, 53, 29.5, 4, 0.5), leaf(62, 44, 57.5, 31, 3.6, -0.6),
      leaf(10, 54, 31, 57, 3.8, 1.2), leaf(9, 63, 29, 63, 3.2, -1), leaf(90, 53, 69, 57, 3.8, -1.2), leaf(91, 62, 71, 63, 3.2, 1), leaf(14, 72, 31, 68, 2.8, 0.8), leaf(86, 72, 69, 68, 2.8, -0.8)].join(''), c.dk, 'opacity=".92"');
    case 'carey': return P(spline([[32, 28], [48, 28], [53, 35], [48, 43], [45, 53], [41, 65], [30, 67], [21, 57], [15, 44], [22, 34]]), c.or)
      + P(spline([[70, 55], [84, 53], [91, 62], [86, 73], [75, 77], [67, 68]]), c.or) + P(spline([[27, 72], [36, 69], [39, 78], [31, 83], [23, 79]]), c.or2)
      + P(spline([[60, 33], [68, 32], [66, 40], [60, 38]]), c.or2, 'opacity=".85"') + mz(c.lt, 0.45);
    case 'miel': return mz(c.lt) + P([leaf(44, 38, 43, 46, 2.6), leaf(51, 36, 51.5, 47, 3), leaf(58, 38, 59, 45, 2.4), leaf(10, 56, 23, 58.5, 2.4), leaf(90, 55, 77, 58, 2.6)].join(''), c.dk, 'opacity=".55"');
    case 'bengala': {
      // rosettes: a dark ring, open on one side, round a warmer centre
      const ros = (x, y, r, a = 0) => `<g transform="rotate(${a} ${x} ${y})"><circle cx="${x}" cy="${y}" r="${r}" fill="${c.or}"/><path d="M${f(x + r * 0.7)} ${f(y - r * 0.7)}A${r} ${r} 0 1 0 ${f(x + r)} ${f(y + r * 0.3)}" fill="none" stroke="${c.dk}" stroke-width="2.4" stroke-linecap="round"/></g>`;
      return mz(c.lt) + ros(39, 39, 3.6, 20) + ros(61, 39, 3.6, 200) + ros(50, 43.5, 3, 100) + ros(18, 64, 3.6, 60) + ros(82, 64, 3.6, 240) + ros(26, 76.5, 3, 0) + ros(74, 76.5, 3, 160)
        + P([leaf(46, 37, 45, 30, 3), leaf(54, 37, 55, 30, 3), leaf(10, 54, 22, 55, 3.4, 0.4), leaf(90, 54, 78, 55, 3.4, -0.4)].join(''), c.dk);
    }
    case 'esfinge': return mz(c.lt, 0.8) + `<g fill="none" stroke="${c.dk}" stroke-width="1.9" stroke-linecap="round" opacity=".85"><path d="M39 38q5.5 3 11 0t11 0M41 43.5q4.500 2.400 9 0t9 0M44.500 33.500q2.800 1.600 5.500 0t5.500 0M14 66q5 1.500 7 6M86 66q-5 1.500 -7 6M12.500 58q4 .5 6 3M87.500 58q-4 .5 -6 3"/></g>`;
    case 'canela': return P(spline([[20, 55], [27, 46.5], [38, 48], [45, 57], [38, 64.5], [25, 63.5]]), c.lt, 'opacity=".38"') + P(spline([[80, 55], [73, 46.5], [62, 48], [55, 57], [62, 64.5], [75, 63.5]]), c.lt, 'opacity=".38"')
      + mz(c.lt) + P([leaf(50, 48, 50, 30, 4.4), leaf(42, 43, 38, 33, 3, 0.4), leaf(58, 43, 62, 33, 3, -0.4)].join(''), c.dk, 'opacity=".8"');
    case 'luna': return mz(c.lt) + `<path d="M53.500 32.500A7 7 0 1 0 56.800 43.500A5.700 5.700 0 0 1 53.500 32.500Z" fill="${c.lt}"/>` + P([leaf(9, 57, 21, 60, 2.6), leaf(91, 57, 79, 60, 2.6)].join(''), c.dk);
    default: return '';
  }
}

function draw2(id, expr, uid, small = false) {
  const c = PAL[id]; const g = v2Geo(id);
  const L = small ? { ex: 31, ey: 56, ny: 70, ns: 1.35, my: 7, dx: 80, dy: 34, ds: 1, es: c.iris ? 1.6 : 1.3, lw: 3.6 } : { ex: 33, ey: 56, ny: 66, my: 6.4, dx: 78, dy: 38, ds: 0.75, whisk: id === 'esfinge' ? null : [[36, 70, 18, 67], [36, 73, 19, 77], [64, 70, 82, 66], [64, 73, 81, 76]], es: 1.1 };
  const shadeCol = c.dark ? darker(c.fur, 0.45) : mix(c.fur, '#4B2E63', 0.2);
  const hiCol = c.dark ? lighter(c.fur, 0.22) : '#fff';
  const under = `<mask id="m${uid}"><path d="${g.head}" fill="#fff"/><path d="${g.head}" transform="translate(-3.4 -3.8)" fill="#000"/></mask>`;
  const shade = `${under}<rect width="100" height="100" fill="${shadeCol}" opacity="${c.dark ? 0.55 : 0.55}" mask="url(#m${uid})"/>`;
  const hi = P(leaf(27, 40, 38, 32, 3.6, 0.8), hiCol, `opacity="${c.dark ? 0.35 : 0.3}"`);
  const ec = earCols(id, c);
  return layers({
    S: g.S, uid, small, head: g.head, earL: g.earL, earR: g.earR, earFill: ec, fur: c.fur,
    innerL: P(g.innerL, c.ein), innerR: P(g.innerR, c.ein),
    marks: marks2(id, c, uid) + (small ? '' : shade + hi), face: faceMarkup(id, c, expr, L),
  });
}

const DRAW = (id, expr, small) => draw2(id, expr, `${id}-${expr}`, small);
function installSymbolsFor(s) {
  const base = DRAW(s.id, 'normal');
  return `<symbol id="bg-${s.id}" viewBox="0 0 100 100">${base.bg}</symbol>`
    + `<symbol id="earL-${s.id}" viewBox="0 0 100 100">${base.el}</symbol>`
    + `<symbol id="earR-${s.id}" viewBox="0 0 100 100">${base.er}</symbol>`
    + `<symbol id="cat-${s.id}-normal" viewBox="0 0 100 100">${base.cb}</symbol>`;
}

/** `room` is the colour of the cat's scene on home and of its card in the collection: a soft colour that sets its fur off. */
export const SKINS = [
  { id: 'naranja', name: 'Naranja', room: '#79BCEB', base: '#E8914B', alt: '#B05A28', ear: '#EDA796', eye: '#D9A33A' },
  { id: 'carbon', name: 'Carbón', room: '#F7B48E', base: '#38303A', alt: '#51454F', ear: '#8E6671', eye: '#E6C23E', light: true, dark: true },
  { id: 'siames', name: 'Siamés', room: '#BCA7EE', base: '#EFDFC5', alt: '#684B41', ear: '#A87A74', eye: '#6DB2E8', light: true },
  { id: 'tricolor', name: 'Tricolor', room: '#7DD3C8', base: '#FBF3E6', alt: '#E39339', alt2: '#3B343E', ear: '#F0B3AA', eye: DARK },
  { id: 'nube', name: 'Nube', room: '#F6AECB', base: '#A9B2C5', alt: '#D8DEE9', ear: '#D6A3B3', eye: '#D8B65E' },
  { id: 'copito', name: 'Copito', room: '#EF8E8E', base: '#F6F1EA', alt: '#E9E2F0', ear: '#F7BCC8', eye: DARK },
  { id: 'smoking', name: 'Smoking', room: '#EBC35A', base: '#37313C', alt: '#FBF8F4', ear: '#E0A0AE', eye: '#8FBF5A', light: true, dark: true },
  { id: 'tigre', name: 'Tigre', room: '#A9D99A', base: '#A3A8B7', alt: '#4F566A', ear: '#D8A2B0', eye: '#BDB04A' },
  { id: 'carey', name: 'Carey', room: '#79BCEB', base: '#3A2F35', alt: '#D9822F', alt2: '#B8561C', ear: '#C98A8C', eye: '#E3A53A', light: true, dark: true },
  { id: 'miel', name: 'Miel', room: '#BCA7EE', base: '#E9B96B', alt: '#C8924A', ear: '#F1A58C', eye: DARK },
  // new cats go at the end, whatever their level: saves store positions in this list (progress.js has the levels)
  { id: 'bengala', name: 'Bengala', room: '#7DD3C8', base: '#E0AC6A', alt: '#5B3722', ear: '#EDAE98', eye: '#86BF6E' },
  { id: 'esfinge', name: 'Esfinge', room: '#A9D99A', base: '#EBC6B8', alt: '#C8958A', ear: '#E39C98', eye: '#8ACBC0' },
  { id: 'canela', name: 'Canela', room: '#F6AECB', base: '#A8633E', alt: '#6E3A24', ear: '#DE9C84', eye: '#D3D06C' },
  { id: 'luna', name: 'Luna', room: '#EBC35A', base: '#5D6282', alt: '#E9ECF7', ear: '#C99AB4', eye: '#7CC8F2', light: true, dark: true },
];
/** The two paws of a cat that leans on an edge (the win sheet). */
export function pawsEl(skinId) {
  const c = PAL[skinId] || PAL.naranja;
  const fill = { siames: c.dk, smoking: c.lt }[skinId] || c.fur;
  const paw = (x) => `<rect x="${x}" y="4" width="30" height="24" rx="12" fill="${fill}" stroke="#fff" stroke-width="4"/><path d="M${x + 11} 19v6M${x + 19} 19v6" stroke="${c.dark && fill === c.fur ? '#8d8090' : darker(fill, 0.45)}" stroke-width="2" stroke-linecap="round"/>`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 32');
  svg.setAttribute('class', 'paws');
  svg.innerHTML = paw(8) + paw(82);
  return svg;
}
export const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];

export const EXPRESSIONS = ['normal', 'blink', 'happy', 'worried'];

export const ICONS = {
  back: '<path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<g fill="none" stroke="currentColor"><circle cx="12" cy="12" r="6.3" stroke-width="2.2"/><circle cx="12" cy="12" r="2.3" stroke-width="2"/><path d="M12.0 4.6L12.0 3.1M17.2 6.8L18.3 5.7M19.4 12.0L20.9 12.0M17.2 17.2L18.3 18.3M12.0 19.4L12.0 20.9M6.8 17.2L5.7 18.3M4.6 12.0L3.1 12.0M6.8 6.8L5.7 5.7" stroke-width="3.4" stroke-linecap="round"/></g>',
  sound: '<path d="M4 9.500v5h3.200L12 18.500v-13L7.2 9.500z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  buzz: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="4" width="8" height="16" rx="2.2"/><path d="M4.5 9v6M19.5 9v6M1.8 10.800v2.400M22.2 10.800v2.4"/></g>',
  music: '<path d="M9 17.500V6l10-2v11.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.8" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.8" fill="currentColor"/>',
  cross: '<path d="M6.5 6.500l11 11M17.5 6.500l-11 11" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>',
  clock: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.500V12l3 2"/></g>',
  undo: '<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H11"/></g>',
  hint: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></g>',
  trash: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5"/></g>',
  fish: '<path d="M7.500 12C10.500 6 18.500 5.500 22 12C18.500 18.500 10.500 18 7.500 12L2.500 7C3.700 10.500 3.700 13.500 2.500 17Z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/><circle cx="17" cy="11" r="1.400" fill="currentColor"/>',
  quilt: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 5.500v13M5.500 12h13" stroke-width="1.900" stroke-linecap="round" stroke-dasharray="2.600 2.600"/></g>',
  lock: '<g fill="currentColor"><rect x="6" y="11" width="12" height="9" rx="2.4"/></g><path d="M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  crown: '<path d="M3.5 17.5L2.5 7.5l5 4 4.5-7 4.5 7 5-4-1 10z" fill="currentColor" stroke="#2B2440" stroke-width="1.4" stroke-linejoin="round"/>',
  yarn: '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11.5" r="8" fill="currentColor" fill-opacity=".28"/><g transform="rotate(-38 11 11.5)"><path d="M3.5 8.5c4.5 2 10.5 2 15 0M3 12c5 2.4 11 2.4 16 0M4 15.6c4 1.6 10 1.6 14 0"/></g><path d="M17.5 17.5c2.5.6 3.6 2.2 3 3.8"/></g>',
  heart: '<path d="M12 20.5C5 15.5 3 12 3 8.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.6c0 3.4-2 6.9-9 11.9z" fill="currentColor"/>',
  paw: '<g fill="currentColor"><ellipse cx="12" cy="16.2" rx="5" ry="4.2"/><ellipse cx="5.2" cy="11" rx="2.1" ry="2.8" transform="rotate(-18 5.2 11)"/><ellipse cx="9.5" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="14.5" cy="6.6" rx="2.1" ry="2.9"/><ellipse cx="18.8" cy="11" rx="2.1" ry="2.8" transform="rotate(18 18.8 11)"/></g>',
  friends: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.5-3.4 2.7-5 5.5-5s5 1.6 5.5 5"/><circle cx="17" cy="10" r="2.5"/><path d="M16 14.2c2.6-.2 4.2 1.1 4.7 4"/></g>',
  share: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></g>',
  miss: '<path d="M5 20.2C3.6 18.6 3 16.7 3 14.4V5.2L8 8.4a10.6 10.6 0 0 1 8 0l5-3.2v9.2c0 2.3-.6 4.2-2 5.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 13.4l6 6M15 13.4l-6 6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  calendar: '<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5.5" width="16" height="14.5" rx="3.4"/><path d="M8.5 3.5v4M15.5 3.5v4M8.8 14l2.3 2.2 4.2-4.4"/></g>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
};


/** The icon sprites. Cat symbols are drawn when a cat is first made (ensureSkin): drawing them all up front costs more than the rest of the start. */
export function installSprites() {
  if (document.getElementById('sprites')) return;
  let defs = '';
  for (const [k, v] of Object.entries(ICONS)) defs += `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`;
  const svg = `<svg id="sprites" xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${defs}</defs></svg>`;
  document.body.insertAdjacentHTML('afterbegin', svg);
}

const drawn = new Set(); // skins, and "skin-expression" faces, whose symbols are in the sprite sheet
function addSymbols(key, markup) {
  const defs = document.querySelector('#sprites defs');
  if (drawn.has(key) || !defs) return;
  drawn.add(key);
  defs.insertAdjacentHTML('beforeend', markup());
}
function ensureSkin(id) {
  const s = SKINS.find((k) => k.id === id);
  if (s) addSymbols(id, () => installSymbolsFor(s));
}
function ensureFace(id, expr) {
  if (expr !== 'normal' && SKINS.some((k) => k.id === id)) addSymbols(`${id}-${expr}`, () => `<symbol id="cat-${id}-${expr}" viewBox="0 0 100 100">${DRAW(id, expr).cb}</symbol>`);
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

// Every sticker sits a few degrees off-axis, never the same way twice in a row (seeded, so reloads repeat).
let tiltSeq = 0;
function tilt() {
  tiltSeq += 1;
  const r = Math.abs(Math.sin(tiltSeq * 127.1 + 311.7) * 43758.5453) % 1;
  const sign = (Math.abs(Math.sin(tiltSeq * 269.5 + 183.3) * 43758.5453) % 1) < 0.5 ? -1 : 1;
  return +(sign * (1.6 + r * 2.4)).toFixed(1);
}

/** The whole cat (die-cut, ears, face) as one standalone SVG document, with a little room around it (viewBox -4..104; the reduced face has none to spare). */
export function faceSvg(skinId, expr, small = false) {
  const d = DRAW(skinId, expr, small);
  return `<svg xmlns="${NS}" viewBox="${small ? '1 0 98 98' : '-4 -4 108 108'}">${d.bg}${d.el}${d.er}${d.cb}</svg>`;
}

/** The pieces of a head without its die-cut, for the cats with a body of the house (js/casa/rig.js). */
export function headParts(skinId, expr) {
  const g = v2Geo(skinId);
  return { S: g.S, head: g.head, earL: g.earL, earR: g.earR, innerL: g.innerL, innerR: g.innerR, face: DRAW(skinId, expr).cb, ears: earCols(skinId, PAL[skinId]) };
}

/** The cat's outline in one flat colour (a cat still to come). Drawn as such, so it never shows the cat before its bitmap is ready. */
const silSvg = (skinId, colour) => `<svg xmlns="${NS}" viewBox="-4 -4 108 108"><g opacity="${colour.opacity}"><path d="${v2Geo(skinId).S}" fill="${colour.fill}" stroke="${colour.fill}" stroke-width="${CUT * 2}" stroke-linejoin="round"/></g></svg>`;

// A face picture per (skin, expression, size, silhouette): its class and the rule that gives it a bitmap (see bitmaps.js).
const faces = new Map();
function faceClass(skinId, expr, px, sil) {
  const colour = sil ? (document.documentElement.dataset.theme === 'dark' ? { fill: '#fff', opacity: 0.12 } : { fill: '#000', opacity: 0.15 }) : null;
  const key = colour ? `${skinId}|sil|${px}|${colour.fill}` : `${skinId}|${expr}|${px}`;
  let id = faces.get(key);
  if (id == null) {
    id = faces.size;
    faces.set(key, id);
    const box = px * 1.08;
    pic(`f${id}`, `.fc.f${id}`, colour ? silSvg(skinId, colour) : faceSvg(skinId, expr, px < SMALL_PX), box, box);
  }
  return `f${id}`;
}
/** The cat that looks over the win sheet: its size on screen (CSS px) and expression, shared by the sheet and the board's warm-up. */
export const WIN_CAT = { px: 112, expr: 'happy' };
/** Registers the win sheet's cat, so its picture is made (or found) while the board is played, not when the level is won. */
export function warmWinCat(skinId) {
  if (flags.bitmaps) faceClass(skinId, WIN_CAT.expr, WIN_CAT.px, false);
}
/** Registers the faces of a skin that the board swaps between, so their bitmaps are made while idle. */
export function warmFaces(skinId, px) {
  if (!flags.bitmaps) return;
  for (const e of EXPRESSIONS) faceClass(skinId, e, px, false);
}

/**
 * A cat sticker element. With `px` (its size on screen, CSS px) and bitmaps on, it is ONE picture (a bitmap made once, see
 * bitmaps.js) in a box: nothing inside it animates, so only transform and opacity ever move. Otherwise it is paper shadow +
 * white cut behind, ears as their own layers, head in front (SVG `use` layers, ears can twitch).
 */
export function catEl(skinId, expr = 'normal', extra = '', opts = {}) {
  const el = document.createElement('span');
  el.className = `cat ${extra}`.trim();
  el.dataset.skin = skinId;
  el.dataset.expr = expr;
  el.style.rotate = `${tilt()}deg`;
  if (opts.px && flags.bitmaps) {
    el.classList.add('bm');
    el.dataset.px = opts.px;
    if (opts.sil) el.dataset.sil = '1';
    const face = document.createElement('i');
    face.className = `fc ${faceClass(skinId, expr, opts.px, opts.sil)}`;
    el.appendChild(face);
    return el;
  }
  ensureSkin(skinId);
  ensureFace(skinId, expr);
  el.append(useSvg('bgl', `#bg-${skinId}`), useSvg('el', `#earL-${skinId}`), useSvg('er', `#earR-${skinId}`), useSvg('cb', `#cat-${skinId}-${expr}`));
  return el;
}

export function setExpr(el, expr) {
  if (el.dataset.expr === expr) return;
  el.dataset.expr = expr;
  if (el.classList.contains('bm')) { el.firstChild.className = `fc ${faceClass(el.dataset.skin, expr, +el.dataset.px, !!el.dataset.sil)}`; return; }
  ensureFace(el.dataset.skin, expr);
  el.querySelector('.cb use').setAttribute('href', `#cat-${el.dataset.skin}-${expr}`);
}

export function setSkin(el, skinId) {
  el.dataset.skin = skinId;
  if (el.classList.contains('bm')) { el.firstChild.className = `fc ${faceClass(skinId, el.dataset.expr, +el.dataset.px, !!el.dataset.sil)}`; return; }
  ensureSkin(skinId);
  ensureFace(skinId, el.dataset.expr);
  el.querySelector('.bgl use').setAttribute('href', `#bg-${skinId}`);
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

// Skin k (k >= 1) unlocks when chapter k is finished; skin 0 is free.
export const CHAPTER_NAMES = ['Canasto', 'Sillón', 'Alféizar', 'Cajón de medias', 'Biblioteca', 'Lavadero', 'Tejado', 'Jardín', 'Cocina', 'La cama grande'];
