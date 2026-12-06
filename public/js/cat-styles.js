// Gallery of three refined sticker-cat variants (gatos.html), shown next to the art that is in the game now.
// Every variant draws four layers per cat (bg: paper shadow + white die-cut, ear L, ear R, head + face), so
// the ears can still twitch. The die-cut follows one smooth silhouette `S` (rounded polygon or spline), so
// the outline has no tufts, nicks or bumps: all the personality lives inside it.
import { SKINS, FABRICS, catEl as gameCat, setExpr as gameSetExpr, installSprites } from './art.js';

installSprites();
const STILL = new URLSearchParams(location.search).has('still');
const rnd = (a, b) => a + Math.random() * (b - a);
const f = (v) => +(+v).toFixed(1);
const BW = 4.2; // die-cut border width
const DARK = '#2E2438';
const PLUM = '#5E2E48';

// ---------------------------------------------------------------- colour + geometry helpers
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hx(a); const B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lighter = (c, t) => mix(c, '#FFFFFF', t);
const darker = (c, t) => mix(c, '#2A1838', t);

/** Closed polygon with a corner radius per vertex ([x, y, r], clockwise); concave corners get fillets too. */
function rp(pts) {
  const n = pts.length;
  const segs = pts.map((P, i) => {
    const A = pts[(i - 1 + n) % n]; const B = pts[(i + 1) % n]; const r = P[2] || 0;
    if (!r) return { a: P, b: P, r: 0 };
    const v1 = [A[0] - P[0], A[1] - P[1]]; const v2 = [B[0] - P[0], B[1] - P[1]];
    const l1 = Math.hypot(...v1); const l2 = Math.hypot(...v2);
    const u1 = [v1[0] / l1, v1[1] / l1]; const u2 = [v2[0] / l2, v2[1] / l2];
    const ang = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    let t = r / Math.tan(ang / 2); let rr = r;
    const tm = Math.min(l1, l2) * 0.5;
    if (t > tm) { t = tm; rr = t * Math.tan(ang / 2); }
    const cr = (P[0] - A[0]) * (B[1] - P[1]) - (P[1] - A[1]) * (B[0] - P[0]);
    return { a: [P[0] + u1[0] * t, P[1] + u1[1] * t], b: [P[0] + u2[0] * t, P[1] + u2[1] * t], r: rr, sw: cr > 0 ? 1 : 0 };
  });
  let d = `M${f(segs[0].b[0])} ${f(segs[0].b[1])}`;
  for (let i = 1; i <= n; i++) {
    const s = segs[i % n];
    d += `L${f(s.a[0])} ${f(s.a[1])}`;
    if (s.r) d += `A${f(s.r)} ${f(s.r)} 0 0 ${s.sw} ${f(s.b[0])} ${f(s.b[1])}`;
  }
  return d + 'Z';
}

/** Smooth closed path through points (a third value of 1 makes a sharp corner). */
function spline(pts, closed = true) {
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
function leaf(x1, y1, x2, y2, w, bend = 0, skew = 0.5) {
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
const PAL = {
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
};
// ear colours: [left, right]; default is the fur
const earCols = (id, c) => ({ siames: [c.dk, c.dk], tricolor: [c.or, c.dk], carey: [c.dk, c.or] }[id] || [c.fur, c.fur]);
const EYE = {
  naranja: { t: 'almond', w: 7, h: 5.6, pup: 'slit' }, carbon: { t: 'round', w: 6.2, h: 6.6, pup: 'slit' },
  siames: { t: 'almond', w: 7.8, h: 4.8, rot: 14, pup: 'slit' }, tricolor: { t: 'round', w: 5.6, h: 6 },
  nube: { t: 'round', w: 6.8, h: 6.2, lid: 0.42, pup: 'round' }, copito: { t: 'round', w: 6.6, h: 7, gap: -2 },
  smoking: { t: 'round', w: 6.2, h: 6.6, pup: 'round' }, tigre: { t: 'almond', w: 7, h: 5.2, rot: 8, pup: 'slit' },
  carey: { t: 'round', w: 6.2, h: 6.6, pup: 'slit' }, miel: { t: 'round', w: 5.8, h: 6.2 },
};

// ---------------------------------------------------------------- shared face pieces
const lens = (x, y, w, h) => `M${f(x - w)} ${f(y)}Q${f(x)} ${f(y - h * 2)} ${f(x + w)} ${f(y)}Q${f(x)} ${f(y + h * 2)} ${f(x - w)} ${f(y)}Z`;
const dropMarkup = (x, y, s, stroke = '#fff') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0C1.5 4 5 6.5 5 10A5 5 0 0 1 -5 10C-5 6.5 -1.5 4 0 0Z" fill="#8CCBF0" stroke="${stroke}" stroke-width="${f(1.3 / s)}" stroke-linejoin="round"/>`;

/** One eye. v = variant (1 geometric, 2 illustrated, 3 minimal). side = -1 left, 1 right. */
function eye(v, id, c, x, y, side, expr, scale = 1) {
  const E = EYE[id];
  const w0 = E.w * scale; const h0 = E.h * scale;
  const rot = (E.rot || 0) * -side;
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  const lw = v === 3 ? 3 : 2.4;
  if (expr === 'blink') return `<path d="M${f(x - w0)} ${f(y - 0.4)}q${f(w0)} ${f(h0 * 0.95)} ${f(w0 * 2)} 0" stroke="${c.closed}" stroke-width="${lw}" stroke-linecap="round" fill="none"${tr}/>`;
  if (expr === 'happy') return `<path d="M${f(x - w0)} ${f(y + h0 * 0.35)}q${f(w0)} ${f(-h0 * 1.55)} ${f(w0 * 2)} 0" stroke="${c.closed}" stroke-width="${lw + 0.3}" stroke-linecap="round" fill="none"${tr}/>`;
  const k = expr === 'worried' ? 1.1 : 1;
  const w = w0 * k; const h = h0 * k;
  const body = E.t === 'almond' ? `<path d="${lens(x, y, w, h)}" fill="${c.iris || DARK}"${tr}/>` : `<ellipse cx="${x}" cy="${y}" rx="${f(w)}" ry="${f(h)}" fill="${c.iris || DARK}"${tr}/>`;
  let s = body;
  if (c.iris) {
    s += E.pup === 'round' || v === 3 && E.pup !== 'slit'
      ? `<ellipse cx="${x}" cy="${y}" rx="${f(w * 0.5)}" ry="${f(h * 0.55)}" fill="${DARK}"${tr}/>`
      : `<ellipse cx="${x}" cy="${y}" rx="${f(w * 0.24)}" ry="${f(h * 0.88)}" fill="${DARK}"${tr}/>`;
  }
  if (v === 2) {
    s += `<circle cx="${f(x + w * 0.3)}" cy="${f(y - h * 0.34)}" r="1.15" fill="#fff"${tr}/>`;
    const lid = c.dark ? lighter(c.fur, 0.1) : DARK;
    s += `<path d="M${f(x - w - 0.3)} ${f(y + 0.4)}A${f(w + 0.3)} ${f(h + 0.4)} 0 0 1 ${f(x + w + 0.3)} ${f(y + 0.4)}" stroke="${c.dark ? '#14101A' : lid}" stroke-width="2.1" stroke-linecap="round" fill="none"${tr}/>`;
    s += `<path d="M${f(x - side * (w + 0.3))} ${f(y + 0.4)}l${f(-side * 2.2)} -1.7" stroke="${c.dark ? '#14101A' : lid}" stroke-width="1.8" stroke-linecap="round"${tr}/>`;
  }
  if (E.lid) {
    const yl = y - h + 2 * h * E.lid;
    s += `<path d="M${f(x - w - 2)} ${f(y - h - 3)}H${f(x + w + 2)}V${f(yl)}H${f(x - w - 2)}Z" fill="${c.fur}"/>`
      + `<path d="M${f(x - w - 1)} ${f(yl)}H${f(x + w + 1)}" stroke="${DARK}" stroke-width="${v === 3 ? 2.6 : 2}" stroke-linecap="round"/>`;
  }
  return s;
}

function browsMarkup(v, c, lx, rx, y, w) {
  const col = c.brow;
  if (v === 2) {
    return `<path d="${leaf(lx - w * 1.4, y - 6.5, lx + w * 0.7, y - 10.5, 2.8, 0.4)}${leaf(rx + w * 1.4, y - 6.5, rx - w * 0.7, y - 10.5, 2.8, -0.4)}" fill="${col}"/>`;
  }
  return `<path d="M${f(lx - w * 1.4)} ${f(y - 6.5)}L${f(lx + w * 0.7)} ${f(y - 10.5)}M${f(rx + w * 1.4)} ${f(y - 6.5)}L${f(rx - w * 0.7)} ${f(y - 10.5)}" stroke="${col}" stroke-width="${v === 3 ? 3.4 : 2.8}" stroke-linecap="round" fill="none"/>`;
}

function mouthMarkup(v, c, expr, x, y) {
  const st = `stroke="${c.line}" stroke-width="${v === 3 ? 2 : 1.9}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  if (v === 3 && expr === 'normal') return '';
  if (expr === 'happy') {
    return `<path d="M${x - 4.8} ${y}A4.8 4.8 0 0 0 ${x + 4.8} ${y}Z" fill="${PLUM}" stroke="${PLUM}" stroke-width="1.4" stroke-linejoin="round"/><ellipse cx="${x}" cy="${y + 3.4}" rx="2.3" ry="1.3" fill="#F58BA6"/>`;
  }
  if (expr === 'worried') return `<path d="M${x - 3.8} ${y + 2.6}q3.8 -3.4 7.6 0" ${st}/>`;
  if (v === 2) return `<path d="M${x} ${y - 3}V${y}M${x - 5} ${y - 0.4}q2.5 3.6 5 0.4q2.5 3.2 5 -0.4" ${st}/>`;
  return `<path d="M${x} ${y - 3}V${y}M${x - 4.4} ${y}q2.2 3 4.4 0q2.2 3 4.4 0" ${st}/>`;
}

const noseMarkup = (v, c, x, y, s = 1) => (v === 2
  ? `<path d="M${f(x - 4.6 * s)} ${f(y - 1.8 * s)}Q${x} ${f(y - 4.4 * s)} ${f(x + 4.6 * s)} ${f(y - 1.8 * s)}Q${f(x + 3.6 * s)} ${f(y + 2.6 * s)} ${x} ${f(y + 3.6 * s)}Q${f(x - 3.6 * s)} ${f(y + 2.6 * s)} ${f(x - 4.6 * s)} ${f(y - 1.8 * s)}Z" fill="${c.nose}"/>`
  : `<path d="${rp([[x - 3.8 * s, y - 2.2 * s, 1.1], [x + 3.8 * s, y - 2.2 * s, 1.1], [x, y + 2.6 * s, 1.3]])}" fill="${c.nose}"/>`);

/** Eyes + brows + nose + mouth + sweat drop for a variant. L = layout. */
function faceMarkup(v, id, c, expr, L) {
  const ex = L.ex + (EYE[id].gap || 0);
  const lx = ex; const rx = 100 - ex; const y = L.ey;
  let s = eye(v, id, c, lx, y, -1, expr, L.es || 1) + eye(v, id, c, rx, y, 1, expr, L.es || 1);
  if (expr === 'worried') {
    s += browsMarkup(v, c, lx, rx, y - (EYE[id].h || 6) * 0.2, EYE[id].w * 0.8);
  }
  s += noseMarkup(v, c, 50, L.ny, L.ns || 1) + mouthMarkup(v, c, expr, 50, L.ny + (L.my || 6.2));
  if (L.whisk && v !== 3) {
    s += `<g stroke="${c.dark ? '#B9AEC0' : darker(c.fur, 0.4)}" stroke-width="1" stroke-linecap="round" fill="none" opacity=".55">${L.whisk.map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 1.4} ${x2} ${y2}"/>`).join('')}</g>`;
  }
  if (expr === 'worried') s += dropMarkup(L.dx, L.dy, L.ds || 0.75);
  return s;
}

// ---------------------------------------------------------------- layer assembly
function layers(o) {
  const { S, uid } = o;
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

// ---------------------------------------------------------------- variant 1: Geometrico
const G1 = {
  naranja: {}, carbon: { tipY: 6, tipX: 19, chX: 72 }, siames: { tipX: 15, tipY: 7, valX: 44, chX: 70, chY: 90, shX: 88 },
  tricolor: { tipY: 12 }, nube: { tipY: 14, tipX: 23, shX: 93, chX: 78, shR: 10 }, copito: { tipY: 6, tipX: 21, shX: 88, chX: 72, chY: 87 },
  smoking: { tipY: 8 }, tigre: { tipX: 14, tipY: 10, shX: 93, shY: 56, shR: 5, chR: 8 }, carey: { tipY: 10, tipX: 21 },
  miel: { tipY: 14, tipX: 22, shR: 12, chR: 17, shX: 90 },
};
function v1Geo(id) {
  const p = { tipX: 20, tipY: 9, valX: 42, valY: 30, shX: 91, shY: 52, shR: 6, chX: 74, chY: 88, chR: 10, tipR: 3.5, valR: 6, ...G1[id] };
  const S = rp([[p.tipX, p.tipY, p.tipR], [p.valX, p.valY, p.valR], [100 - p.valX, p.valY, p.valR], [100 - p.tipX, p.tipY, p.tipR], [p.shX, p.shY, p.shR], [p.chX, p.chY, p.chR], [100 - p.chX, p.chY, p.chR], [100 - p.shX, p.shY, p.shR]]);
  const head = rp([[24, 30, 8], [76, 30, 8], [p.shX, p.shY, p.shR], [p.chX, p.chY, p.chR], [100 - p.chX, p.chY, p.chR], [100 - p.shX, p.shY, p.shR]]);
  const eL = [[p.tipX, p.tipY, p.tipR], [p.valX, p.valY, 0], [100 - p.shX, p.shY, p.shR]];
  const eR = [[100 - p.tipX, p.tipY, p.tipR], [p.shX, p.shY, p.shR], [100 - p.valX, p.valY, 0]];
  const inner = (e, side) => rp(shrink(e, 0.62, side === 'L' ? 28 : 72, 46));
  return { S, head, earL: rp(eL), earR: rp(eR), innerL: inner(eL, 'L'), innerR: inner(eR, 'R'), p };
}

function marks1(id, c) {
  const shield = (cx, cy, w, h, r) => rp([[cx - w * 0.7, cy - h * 0.4, r], [cx + w * 0.7, cy - h * 0.4, r], [cx + w, cy + h * 0.25, r], [cx, cy + h * 0.55, r], [cx - w, cy + h * 0.25, r]]);
  const facet = `<path d="M70 28L110 28L110 110L52 110L64 70Z" fill="#2A1838" opacity="${c.dark ? 0.09 : 0.04}"/>`;
  const mz = (fill, op = 1) => P(shield(50, 76, 17, 26, 6), fill, `opacity="${op}"`);
  switch (id) {
    case 'naranja': return mz(c.lt) + `<path d="M36.5 44L38 31.5L44.5 38.5L50 31.5L55.5 38.5L62 31.5L63.5 44" stroke="${c.dk}" stroke-width="3.2" stroke-linejoin="miter" fill="none"/>`
      + P('M0 49L27 53L0 58Z', c.dk) + P('M0 61L24 63L0 67Z', c.dk) + P('M100 48L72 53L100 59Z', c.dk) + P('M100 62L76 64L100 68Z', c.dk) + facet;
    case 'carbon': return mz(c.lt, 0.85) + facet;
    case 'siames': return P(rp([[50, 47, 3], [67, 61, 8], [62, 82, 8], [50, 89, 8], [38, 82, 8], [33, 61, 8]]), c.dk) + P(rp([[50, 30, 2], [57, 43, 2], [43, 43, 2]]), c.dk, 'opacity=".4"') + facet;
    case 'tricolor': return P(rp([[0, 14, 0], [48, 14, 0], [41, 44, 4], [29, 64, 6], [0, 64, 0]]), c.or) + `<circle cx="84" cy="40" r="22" fill="${c.dk}"/><circle cx="76" cy="86" r="9" fill="${c.or}"/>` + facet;
    case 'nube': return mz(c.lt, 0.9) + `<path d="M43 37L50 32L57 37" stroke="${c.dk}" stroke-width="2.6" fill="none"/>` + facet;
    case 'copito': return facet + P(rp([[50, 31, 2], [55, 40, 2], [45, 40, 2]]), c.dk, 'opacity=".6"');
    case 'smoking': return P(rp([[47, 29, 3], [55, 29, 3], [58, 47, 4], [67, 62, 6], [62, 80, 8], [50, 87, 8], [36, 80, 8], [34, 64, 6], [44, 52, 4]]), c.lt) + facet;
    case 'tigre': return mz(c.lt, 0.95) + `<g stroke="${c.dk}" stroke-width="3.2" fill="none"><path d="M35 46L50 33L65 46"/><path d="M40 33L50 30L60 33"/><path d="M0 49L22 56L0 63"/><path d="M0 66L16 70L0 73"/><path d="M100 49L78 56L100 63"/><path d="M100 66L84 70L100 73"/></g>` + facet;
    case 'carey': return P(rp([[0, 14, 0], [50, 14, 0], [57, 40, 4], [40, 58, 6], [24, 82, 6], [0, 82, 0]]), c.or) + `<circle cx="86" cy="68" r="11" fill="${c.or}"/>` + P(rp([[30, 70, 3], [42, 66, 3], [42, 80, 3], [30, 80, 3]]), c.or2) + facet;
    case 'miel': return mz(c.lt) + `<path d="M40 40L50 32L60 40" stroke="${c.dk}" stroke-width="3" stroke-opacity=".7" fill="none"/>` + facet;
    default: return facet;
  }
}

function draw1(id, expr, uid) {
  const c = PAL[id]; const g = v1Geo(id);
  const L = { ex: 33, ey: 56, ny: 66, my: 6, dx: 79, dy: 38, ds: 0.75, whisk: null, es: 1 };
  const ec = earCols(id, c);
  const earInnerFill = (d) => `<path d="${d}" fill="${c.ein}"/>`;
  return layers({
    S: g.S, uid, head: g.head, earL: g.earL, earR: g.earR, earFill: ec, fur: c.fur,
    innerL: earInnerFill(g.innerL), innerR: earInnerFill(g.innerR),
    marks: marks1(id, c), face: faceMarkup(1, id, c, expr, L),
  });
}

// ---------------------------------------------------------------- variant 2: Ilustrado
const G2 = {
  naranja: {}, carbon: { eh: -3, ex: 1 }, siames: { eh: -3, ex: 3, w: 0.94 }, tricolor: { eh: 2 }, nube: { eh: 3, ex: -3, w: 1.04 },
  copito: { eh: -3, ex: -1, w: 0.95 }, smoking: { eh: -1 }, tigre: { eh: -2, ex: 3, w: 1.02 }, carey: { eh: 1 }, miel: { eh: 4, ex: -2, w: 1.02 },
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
    default: return '';
  }
}

function draw2(id, expr, uid) {
  const c = PAL[id]; const g = v2Geo(id);
  const L = { ex: 33, ey: 56, ny: 66, my: 6.4, dx: 78, dy: 38, ds: 0.75, whisk: [[36, 70, 18, 67], [36, 73, 19, 77], [64, 70, 82, 66], [64, 73, 81, 76]], es: 1 };
  const shadeCol = c.dark ? darker(c.fur, 0.45) : mix(c.fur, '#4B2E63', 0.2);
  const hiCol = c.dark ? lighter(c.fur, 0.22) : '#fff';
  const under = `<mask id="m${uid}"><path d="${g.head}" fill="#fff"/><path d="${g.head}" transform="translate(-3.4 -3.8)" fill="#000"/></mask>`;
  const shade = `${under}<rect width="100" height="100" fill="${shadeCol}" opacity="${c.dark ? 0.55 : 0.55}" mask="url(#m${uid})"/>`;
  const hi = P(leaf(27, 40, 38, 32, 3.6, 0.8), hiCol, `opacity="${c.dark ? 0.35 : 0.3}"`);
  const ec = earCols(id, c);
  return layers({
    S: g.S, uid, head: g.head, earL: g.earL, earR: g.earR, earFill: ec, fur: c.fur,
    innerL: P(g.innerL, c.ein), innerR: P(g.innerR, c.ein),
    marks: marks2(id, c, uid) + shade + hi, face: faceMarkup(2, id, c, expr, L),
  });
}

// ---------------------------------------------------------------- variant 3: Minimal
const G3 = {
  naranja: {}, carbon: { tipY: 9, chX: 70 }, siames: { tipX: 18, tipY: 9, shX: 89 }, tricolor: {}, nube: { tipY: 15, shX: 93, chX: 78 },
  copito: { tipY: 8, tipX: 24, shX: 90 }, smoking: {}, tigre: { tipX: 18, tipY: 13, shX: 92 }, carey: {}, miel: { tipY: 16, tipX: 25, chX: 76 },
};
function v3Geo(id) {
  const p = { tipX: 22, tipY: 12, valX: 41, valY: 31, shX: 92, shY: 56, shR: 22, chX: 72, chY: 90, chR: 22, tipR: 6.5, valR: 9, ...G3[id] };
  const S = rp([[p.tipX, p.tipY, p.tipR], [p.valX, p.valY, p.valR], [100 - p.valX, p.valY, p.valR], [100 - p.tipX, p.tipY, p.tipR], [p.shX, p.shY, p.shR], [p.chX, p.chY, p.chR], [100 - p.chX, p.chY, p.chR], [100 - p.shX, p.shY, p.shR]]);
  const head = rp([[24, 31, 12], [76, 31, 12], [p.shX, p.shY, p.shR], [p.chX, p.chY, p.chR], [100 - p.chX, p.chY, p.chR], [100 - p.shX, p.shY, p.shR]]);
  const eL = [[p.tipX, p.tipY, p.tipR], [p.valX, p.valY, 0], [100 - p.shX, p.shY, p.shR]];
  const eR = [[100 - p.tipX, p.tipY, p.tipR], [p.shX, p.shY, p.shR], [100 - p.valX, p.valY, 0]];
  return { S, head, earL: rp(eL), earR: rp(eR), innerL: rp(shrink(eL, 0.5, 28, 46)), innerR: rp(shrink(eR, 0.5, 72, 46)) };
}
function marks3(id, c) {
  const blob = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"`;
  const mz = (fill) => `${blob(50, 74, 17, 13)} fill="${fill}"/>`;
  switch (id) {
    case 'naranja': return mz(c.lt) + `<path d="M35 45L40 32L50 41L60 32L65 45" stroke="${c.dk}" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    case 'carbon': return '';
    case 'siames': return `${blob(50, 72, 18, 17)} fill="${c.dk}"/>`;
    case 'tricolor': return P(rp([[0, 10, 0], [46, 10, 0], [40, 40, 12], [20, 62, 12], [0, 62, 0]]), c.or) + P(rp([[62, 10, 0], [100, 10, 0], [100, 56, 0], [74, 56, 10], [64, 38, 8]]), c.dk);
    case 'nube': return mz(c.lt);
    case 'copito': return mz('#fff');
    case 'smoking': return P(rp([[45, 30, 2], [56, 30, 2], [60, 54, 8], [50, 60, 4], [42, 54, 8]]), c.lt) + mz(c.lt);
    case 'tigre': return mz(c.lt) + `<path d="M36 45L50 33L64 45" stroke="${c.dk}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
    case 'carey': return P(rp([[0, 10, 0], [52, 10, 0], [46, 44, 10], [30, 66, 12], [0, 66, 0]]), c.or) + `<circle cx="84" cy="70" r="13" fill="${c.or}"/>`;
    case 'miel': return mz(c.lt) + P(leaf(50, 46, 50, 31, 6, 0, 0.45), c.dk, 'opacity=".75"');
    default: return '';
  }
}
function draw3(id, expr, uid) {
  const c = PAL[id]; const g = v3Geo(id);
  const L = { ex: 31, ey: 58, ny: 68, my: 6, dx: 79, dy: 40, ds: 0.8, whisk: null, es: 0.95, ns: 0.9 };
  const ec = earCols(id, c);
  return layers({
    S: g.S, uid, head: g.head, earL: g.earL, earR: g.earR, earFill: ec, fur: c.fur,
    innerL: P(g.innerL, c.ein), innerR: P(g.innerR, c.ein),
    marks: marks3(id, c), face: faceMarkup(3, id, c, expr, L),
  });
}

export const VARIANTS = [
  { n: 1, name: 'Geométrico', note: 'Cabeza hexagonal, orejas triangulares, marcas de bordes nítidos.', draw: draw1 },
  { n: 2, name: 'Ilustrado', note: 'Curvas suaves, sombra plana, párpado en el ojo y pinceladas.', draw: draw2 },
  { n: 3, name: 'Minimal', note: 'Silueta, ojos, nariz y manchas grandes. Ícono puro.', draw: draw3 },
];

// ---------------------------------------------------------------- DOM
const NS = 'http://www.w3.org/2000/svg';
let uidN = 0;
let tiltN = 0;
function tilt() {
  tiltN += 1;
  const r = Math.abs(Math.sin(tiltN * 127.1 + 311.7) * 43758.5453) % 1;
  const sign = (Math.abs(Math.sin(tiltN * 269.5 + 183.3) * 43758.5453) % 1) < 0.5 ? -1 : 1;
  return +(sign * (1.6 + r * 2.4)).toFixed(1);
}
function layerSvg(cls, inner) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = inner;
  return svg;
}
function variantCat(variant, id, expr) {
  const uid = `u${++uidN}`;
  const L = variant.draw(id, expr, uid);
  const el = document.createElement('span');
  el.className = 'cat live';
  el.dataset.expr = expr;
  el.style.rotate = `${tilt()}deg`;
  el.append(layerSvg('bgl', L.bg), layerSvg('el', L.el), layerSvg('er', L.er), layerSvg('cb', L.cb));
  el._redraw = (e) => {
    if (el.dataset.expr === e) return;
    el.dataset.expr = e;
    el.querySelector('.cb .face').innerHTML = variant.draw(id, e, uid).face;
  };
  return el;
}

function idle(el, setE) {
  if (STILL) return;
  const blink = () => {
    if (el.dataset.expr === 'normal') {
      setE('blink');
      setTimeout(() => { if (el.dataset.expr === 'blink') setE('normal'); }, 140);
    }
    setTimeout(blink, rnd(3000, 7000));
  };
  setTimeout(blink, rnd(1500, 7000));
  const twitch = () => {
    el.classList.add(Math.random() < 0.5 ? 'twitch-l' : 'twitch-r');
    setTimeout(() => el.classList.remove('twitch-l', 'twitch-r'), 600);
    setTimeout(twitch, rnd(4000, 10000));
  };
  setTimeout(twitch, rnd(2000, 9000));
}

function tile(cat, setE, color, label, size) {
  const wrap = document.createElement('div');
  wrap.className = 'cellw';
  const t = document.createElement('div');
  t.className = 'tile';
  t.style.setProperty('--t', color);
  if (size) { t.style.width = `${size}px`; t.style.height = `${size}px`; wrap.style.width = `${size}px`; }
  cat.addEventListener('pointerdown', () => {
    cat.classList.remove('drop'); void cat.offsetWidth; cat.classList.add('drop');
    setTimeout(() => cat.classList.remove('drop'), 700);
  });
  t.append(cat);
  idle(cat, setE);
  wrap.append(t);
  if (label) { const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; wrap.append(l); }
  return wrap;
}
const vTile = (variant, id, expr, color, label, size) => { const c = variantCat(variant, id, expr); return tile(c, (e) => c._redraw(e), color, label, size); };
const aTile = (id, expr, color, label, size) => { const c = gameCat(id, expr, 'live'); return tile(c, (e) => gameSetExpr(c, e), color, label, size); };

const row = (cls = '', ...kids) => { const r = document.createElement('div'); r.className = `row ${cls}`.trim(); r.append(...kids); return r; };
const h3 = (t) => { const e = document.createElement('h3'); e.textContent = t; return e; };
const app = document.getElementById('app');
const NAMES = { normal: 'normal', blink: 'dormido', happy: 'contento', worried: 'preocupado' };

// "Actual": what the game ships today, small, for comparison
{
  const sec = document.createElement('section');
  sec.className = 'card actual';
  sec.innerHTML = '<h2>Actual (en el juego)</h2><p>Para comparar: los michis de ahora, con las mechas del costado.</p>';
  sec.append(row('grid', ...SKINS.map((s, i) => aTile(s.id, 'normal', FABRICS[i], '', 0))));
  app.append(sec);
}

for (const v of VARIANTS) {
  const sec = document.createElement('section');
  sec.className = `card variant v${v.n}`;
  sec.innerHTML = `<header><b class="num">${v.n}</b><div><h2>${v.name}</h2><p>${v.note}</p></div></header>`;
  const light = row('grid', ...SKINS.map((s, i) => vTile(v, s.id, 'normal', FABRICS[i], s.name, 0)));
  const dark = row('grid darkstrip', ...SKINS.map((s, i) => vTile(v, s.id, 'normal', FABRICS[(i + 4) % FABRICS.length], '', 0)));
  const faces = row('exprs', ...['normal', 'blink', 'happy', 'worried'].map((e, i) => vTile(v, 'naranja', e, FABRICS[(i * 3 + 1) % FABRICS.length], NAMES[e], 0)));
  const faces2 = row('exprs', ...['normal', 'blink', 'happy', 'worried'].map((e, i) => vTile(v, 'smoking', e, FABRICS[(i * 3 + 2) % FABRICS.length], '', 0)));
  const sizes = row('sizes');
  for (const px of [31, 48, 80]) {
    for (const [id, e] of [['naranja', 'normal'], ['smoking', 'normal'], ['copito', 'worried']]) sizes.append(vTile(v, id, e, FABRICS[(px + id.length) % 10], '', px));
  }
  sec.append(h3('Claro'), light, h3('Oscuro'), dark, h3('Caras'), faces, faces2, h3('Tamaños (31 / 48 / 80 px)'), sizes);
  app.append(sec);
}
