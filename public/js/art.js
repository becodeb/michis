// Original SVG art: hand-drawn cat stickers (10 skins x 4 expressions) and UI icons.
// Every skin has its own silhouette (head, ears, cheek tufts), eyes, nose and fur markings. A cat is
// four stacked layers so the ears can still twitch on their own: bg (paper shadow + white head cut),
// ear L, ear R (each with its own white cut) and the head with its face.

const f = (v) => +v.toFixed(1);
const DARK = '#2E2438';
const BW = 4.2; // sticker border, in viewBox units

/** Closed/open smooth path through points; a third value of 1 makes that point a sharp corner. */
function spline(pts, closed = true, t = 1) {
  const n = pts.length;
  const at = (i) => pts[closed ? (i + n) % n : Math.min(Math.max(i, 0), n - 1)];
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1); const p1 = at(i); const p2 = at(i + 1); const p3 = at(i + 2);
    const c1 = p1[2] ? p1 : [p1[0] + ((p2[0] - p0[0]) * t) / 6, p1[1] + ((p2[1] - p0[1]) * t) / 6];
    const c2 = p2[2] ? p2 : [p2[0] - ((p3[0] - p1[0]) * t) / 6, p2[1] - ((p3[1] - p1[1]) * t) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

/** A tapered brush stroke (pointed at both ends, widest at `skew`), for stripes and fur ticks. */
function leaf(x1, y1, x2, y2, w, bend = 0, skew = 0.5) {
  const dx = x2 - x1; const dy = y2 - y1; const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L; const ny = dx / L;
  const mx = x1 + dx * skew; const my = y1 + dy * skew;
  const a = w / 2 + bend; const b = w / 2 - bend;
  return `M${f(x1)} ${f(y1)}Q${f(mx + nx * a * 2)} ${f(my + ny * a * 2)} ${f(x2)} ${f(y2)}Q${f(mx - nx * b * 2)} ${f(my - ny * b * 2)} ${f(x1)} ${f(y1)}Z`;
}
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
/** Scale a point list about a centre (used for the soft halo around a marking). */
const grow = (pts, k, cx, cy) => pts.map(([x, y, s]) => [cx + (x - cx) * k, cy + (y - cy) * k, s]);

// Ear polygons run base-inner -> tip -> base-outer; the first and last points are the sharp base corners.
const earInner = (pts, k = 0.58) => {
  const bx = (pts[0][0] + pts[pts.length - 1][0]) / 2;
  const by = (pts[0][1] + pts[pts.length - 1][1]) / 2 + 2;
  return spline(pts.map(([x, y, s]) => [bx + (x - bx) * k, by + (y - by) * k, s]));
};

const CATS = {
  // ---- ginger tabby: classic head, nicked left ear, tilted right ear, one cheek tuft ----
  naranja: {
    fur: '#E8914B', edge: '#B8622B', edgeOp: 0.35, earIn: '#EDA796', mouthCol: '#6A3B45', brow: '#7A4020', closed: '#4A2A2A',
    head: [[49, 29], [64, 29.5], [78, 36], [86, 49], [86, 60], [92, 65.5, 1], [84.5, 70], [78, 80], [64, 87.5], [50, 89], [36, 88], [23, 82], [15, 70], [13, 56], [18, 43], [30, 33]],
    earL: [[45, 37, 1], [34, 24], [25, 14, 1], [22.5, 19, 1], [18.5, 13.5, 1], [14, 30], [15, 47, 1]],
    earR: [[56, 36, 1], [67, 24], [79, 12.5, 1], [85, 25], [87, 47, 1]],
    eyes: { L: [35, 56.5, 6.3, 6.9, 0], R: [65.5, 55.5, 5.9, 6.5, 0], iris: '#D9A33A', pu: [1.9, 5.4], hl: 1 },
    nose: { x: 50.5, y: 64.3, w: 3.5, t: 'tri', col: '#D9737D' }, mouth: { x: 50.5, y: 67.8, wl: 5, wr: 4.3 },
    muz: '<ellipse cx="50.5" cy="71.5" rx="13" ry="9" fill="#F8E3C0"/><ellipse cx="46" cy="77" rx="7" ry="4" fill="#F8E3C0" opacity=".7"/>',
    marks: () => path([leaf(41, 43, 44.5, 31, 3.2, 0.5), leaf(50.5, 45, 50, 30.5, 4.2, -0.3, 0.4), leaf(59, 42, 56.5, 32, 3, 0.6),
      leaf(14, 51, 27, 54, 3.4, 0.4), leaf(16, 60, 26, 60.5, 2.6), leaf(87, 50, 74, 53.5, 3.8, -0.3, 0.35), leaf(86, 58, 76, 59.5, 2.8),
      leaf(85, 66, 78, 66.5, 2), leaf(33, 40, 36, 35, 1.8), leaf(66, 38, 64.5, 34, 2)].join(''), '#B05A28', 'opacity=".88"'),
    whisk: [[37, 70, 22, 67], [37, 73, 23, 76], [64, 70, 80, 66], [63, 73, 78, 77.5]], wh: '#7A4A3A', drop: [77, 39], rot: -2,
  },
  // ---- warm black: sleek angular head, tall ears, round yellow eyes ----
  carbon: {
    fur: '#38303A', edge: '#7A6C80', edgeOp: 0.5, earIn: '#8E6671', mouthCol: '#D9C7C9', brow: '#D6CADC', closed: '#E6C23E', dark: true,
    head: [[50, 30], [66, 31], [79, 38], [85, 50], [82, 63], [74, 76], [62, 86], [50, 89.5], [39, 86], [26, 77], [17, 64], [14.5, 50], [21, 38], [34, 31]],
    earL: [[44, 37, 1], [33, 21], [23.5, 8.5, 1], [18, 22], [14, 45, 1]],
    earR: [[56, 37, 1], [67, 20], [76, 10.5, 1], [83, 24], [86, 46, 1]],
    eyes: { L: [35, 56, 6.6, 7.2, 0], R: [65, 56.5, 6.6, 6.9, 0], iris: '#E6C23E', pu: [1.7, 5.6], hl: 1 },
    nose: { x: 50, y: 65, w: 3, t: 'tri', col: '#9A6070' }, mouth: { x: 50, y: 68.3, wl: 4.6, wr: 4.6 },
    muz: '<ellipse cx="50" cy="72" rx="11" ry="7.5" fill="#5E525B" opacity=".8"/>',
    marks: () => path([leaf(40, 38, 36, 47, 2.2), leaf(60, 37, 64, 45, 2), leaf(48, 34, 50, 42, 1.8), leaf(20, 56, 26, 58, 1.8)].join(''), '#51454F', 'opacity=".9"'),
    whisk: [[36, 70, 24, 66], [36, 73, 25, 76], [64, 70, 76, 66.5], [64, 73, 75, 77]], wh: '#B9AEC0', drop: [76, 40], rot: 1.5,
  },
  // ---- seal-point siamese: wedge face, wide ears, almond blue eyes, dark mask ----
  siames: {
    fur: '#EFDFC5', edge: '#B89B7E', edgeOp: 0.3, earIn: '#A87A74', earFill: '#6B4E43', mouthCol: '#EAD9C6', brow: '#5E3F3A', closed: '#4A3028',
    head: [[50, 31], [63, 32], [76, 38], [84, 48], [84, 58], [78, 72], [66, 84], [50, 90], [34, 84], [22, 72], [16, 58], [16, 48], [24, 38], [37, 32]],
    earL: [[42, 38, 1], [26, 23], [12, 10, 1], [10.5, 27], [16, 48, 1]],
    earR: [[58, 38, 1], [72, 22], [87.5, 9.5, 1], [89, 27.5], [84, 48, 1]],
    eyes: { L: [34, 55, 7.4, 4.9, 14], R: [66.5, 54.5, 7.1, 4.7, -12], iris: '#6DB2E8', pu: [1.4, 4.3], hl: 1 },
    nose: { x: 50, y: 64.5, w: 3.2, t: 'tri', col: '#B07880' }, mouth: { x: 50, y: 68, wl: 5, wr: 4.6 },
    muz: '',
    marks: () => {
      const mask = [[50, 51], [58, 55], [66, 63], [63, 75], [56, 83], [50, 85], [44, 83], [37, 75], [34, 63], [42, 55]];
      return path(spline(grow(mask, 1.3, 50, 68)), '#8B6A58', 'opacity=".4"')
        + path(spline(mask), '#684B41', 'opacity=".93"')
        + path(spline([[50, 31], [57, 36], [53, 46], [50, 50], [46.5, 45], [43, 36]]), '#7B5C4D', 'opacity=".45"');
    },
    whisk: [[38, 69, 24, 64], [38, 73, 25, 76], [62, 69, 77, 65], [62, 73, 76, 77.5]], wh: '#9C8672', drop: [74, 41], rot: -2,
    tint: { col: '#E7A8A0', op: 0.22, L: [27, 68], R: [73, 68], rx: 6, ry: 4 },
  },
  // ---- calico: round fluffy head, soft irregular patches, one orange ear, one black ear ----
  tricolor: {
    fur: '#FBF3E6', edge: '#D2BFA6', edgeOp: 0.45, earIn: '#F0B3AA', earFill: ['#E39339', '#3B343E'], mouthCol: '#6A4A52', brow: '#4A3340', closed: '#4A3340',
    head: [[50, 29], [65, 30], [79, 37], [87, 50], [85, 64], [80, 74], [68, 84], [50, 89], [32, 85], [20, 76], [17, 69], [9, 66.5, 1], [14, 59], [13, 50], [20, 38], [34, 31]],
    earL: [[43, 37, 1], [30, 25], [21, 14, 1], [14, 27], [15, 47, 1]],
    earR: [[57, 37, 1], [69, 24], [78.5, 13, 1], [87, 25], [86, 47, 1]],
    eyes: { L: [35.5, 57, 6.6, 7, 0], R: [64.5, 56, 6.2, 6.6, 0], hl: 1 },
    nose: { x: 50, y: 65, w: 3.4, t: 'tri', col: '#E58A98' }, mouth: { x: 50, y: 68.5, wl: 4.8, wr: 5 },
    muz: '',
    marks: () => path(spline([[16, 36], [30, 30], [44, 31], [50, 40], [46, 48], [43, 57], [34, 62], [24, 56], [15, 47]]), '#E39339')
      + path(spline([[60, 32], [74, 31], [90, 46], [87, 62], [79, 65], [73, 56], [66, 51], [62, 42]]), '#3B343E')
      + path(spline([[65, 77], [76, 73], [82, 80], [73, 87], [64, 85]]), '#E39339', 'opacity=".95"')
      + path(spline([[26, 82], [31, 79], [35, 84], [28, 88]]), '#3B343E', 'opacity=".9"'),
    whisk: [[37, 70, 22, 67.5], [37, 73, 23, 77], [63, 70, 79, 66], [63, 73, 78, 75]], wh: '#9C8A8A', drop: [78, 40], rot: 2,
  },
  // ---- blue-grey: broad jowly head, small low ears, sleepy half-lidded eyes ----
  nube: {
    fur: '#A9B2C5', edge: '#7F89A0', edgeOp: 0.4, earIn: '#D6A3B3', mouthCol: '#5A4660', brow: '#5B6478', closed: '#4A4862',
    head: [[50, 31], [66, 31], [80, 37], [88, 48], [89, 60], [94, 67, 1], [85, 75], [74, 85], [58, 89.5], [42, 89.5], [27, 85], [16, 75], [7, 67, 1], [11, 60], [12, 48], [20, 37], [34, 31]],
    earL: [[40, 37, 1], [30, 26], [23.5, 17, 1], [16.5, 28], [14, 46, 1]],
    earR: [[60, 37, 1], [70, 26], [77, 16, 1], [84.5, 28], [87, 46, 1]],
    eyes: { L: [33, 57.5, 7, 6.4, 0], R: [66.5, 58, 7, 6.2, 0], iris: '#D8B65E', pu: [3.2, 3.9], hl: 0, lid: 0.4 },
    nose: { x: 50, y: 66, w: 3.6, t: 'wide', col: '#C98C9A' }, mouth: { x: 50, y: 69.5, wl: 5.2, wr: 5.6 },
    muz: '<ellipse cx="50" cy="72.5" rx="14" ry="9.5" fill="#D8DEE9" opacity=".92"/>',
    marks: () => path([leaf(44, 37, 43, 45, 2.4), leaf(51, 35.5, 51.5, 46, 2.8), leaf(58, 37, 59.5, 44, 2.2), leaf(88, 56, 79, 59, 2), leaf(12, 57, 21, 59.5, 2.2)].join(''), '#8993A9', 'opacity=".6"'),
    whisk: [[36, 71, 20, 69], [36, 74, 21, 78], [64, 71, 80.5, 68.5], [64, 74, 79, 78.5]], wh: '#6C7690', drop: [78, 41], rot: 0,
  },
  // ---- white kitten: small round head, big tipped ears, wide-set eyes, pink nose ----
  copito: {
    fur: '#F6F1EA', edge: '#C9BDDA', edgeOp: 0.5, edgeW: 3, earIn: '#F7BCC8', mouthCol: '#6A4A5A', brow: '#7C6A8A', closed: '#5A4668',
    head: [[50, 31], [64, 31.5], [77, 38], [85, 50], [84, 64], [76, 78], [63, 86], [50, 88], [37, 86], [24, 78], [16, 64], [15, 50], [23, 38], [36, 32]],
    earL: [[43, 38, 1], [31, 22], [19, 9.5, 1], [13, 24], [16, 47, 1]],
    earR: [[57, 38, 1], [69, 21], [78.5, 7.5, 1], [86, 22], [85, 47, 1]],
    eyes: { L: [32.5, 58, 7.3, 7.6, 0], R: [67.5, 57.5, 7, 7.4, 0], hl: 1 },
    nose: { x: 50, y: 66.5, w: 2.8, t: 'round', col: '#F29AAC' }, mouth: { x: 50, y: 69.5, wl: 4.2, wr: 4.5 },
    muz: '',
    marks: () => path(spline([[50, 34], [55, 40], [50, 47], [45, 40]]), '#E9E2F0', 'opacity=".7"'),
    whisk: [[36, 70, 23, 68], [36, 73, 24, 76], [64, 70, 78, 67], [64, 73, 77, 77]], wh: '#A89BB8', drop: [76, 40], rot: -1.5,
    tint: { col: '#F3A9AE', op: 0.4, L: [24, 71], R: [76, 70], rx: 7, ry: 4.6 },
  },
  // ---- tuxedo: warm black, fluffy cheek tufts both sides, off-centre white blaze, green eyes ----
  smoking: {
    fur: '#37313C', edge: '#76688A', edgeOp: 0.5, earIn: '#E0A0AE', mouthCol: '#6A4A5A', brow: '#E1D8EA', closed: '#9BCB62', dark: true,
    head: [[50, 29], [65, 30], [79, 37], [86, 50], [87, 60], [93.5, 66, 1], [85, 71], [78, 80], [64, 87], [50, 89], [36, 88], [22, 81], [15, 71], [6.5, 65, 1], [14, 60], [14, 50], [20, 39], [33, 32]],
    earL: [[44, 37, 1], [33, 21], [26, 9, 1], [18.5, 22], [14, 45, 1]],
    earR: [[56, 37, 1], [67, 20], [75.5, 10.5, 1], [83.5, 23], [87, 46, 1]],
    eyes: { L: [35, 56, 6.4, 6.8, 0], R: [65, 56, 6.4, 6.8, 0], iris: '#8FBF5A', pu: [3, 3.6], hl: 1 },
    nose: { x: 51.5, y: 65, w: 3.3, t: 'tri', col: '#E58D9B' }, mouth: { x: 51.5, y: 68.6, wl: 4.8, wr: 4.4 },
    muz: '',
    marks: () => path(spline([[47, 29, 1], [52, 30, 1], [53.5, 44], [58, 58], [66, 66], [64, 79], [51, 85], [37, 80], [34, 68], [42, 60], [45, 45]]), '#FBF8F4')
      + path([leaf(18, 55, 25, 57, 1.8), leaf(82, 54, 76, 57, 2), leaf(26, 75, 31, 72, 1.6)].join(''), '#51485A', 'opacity=".9"'),
    whisk: [[38, 70, 24, 67], [38, 74, 25, 77], [64, 70, 77, 66], [64, 74, 76, 77]], wh: '#C9BFD4', drop: [77, 39], rot: 2,
  },
  // ---- silver tabby: angular head with sharp cheek ruffs, big ears, right ear bent, serious hazel eyes ----
  tigre: {
    fur: '#A3A8B7', edge: '#6B7185', edgeOp: 0.4, earIn: '#D8A2B0', mouthCol: '#5A4452', brow: '#40465A', closed: '#40465A',
    head: [[50, 29], [64, 29], [78, 34], [85, 45], [85, 55], [93, 61, 1], [86, 66], [91, 77, 1], [78, 78], [66, 88], [50, 90], [34, 88], [22, 78], [9, 76, 1], [14, 66], [7, 61, 1], [15, 55], [15, 45], [22, 34], [36, 29]],
    earL: [[44, 36, 1], [32, 19], [24, 6.5, 1], [16.5, 22], [13, 45, 1]],
    earR: [[56, 36, 1], [68, 24], [78, 14, 1], [88.5, 19.5, 1], [86, 31], [87, 47, 1]],
    eyes: { L: [34.5, 56, 6.6, 6.2, 7], R: [65.5, 56, 6.6, 6.2, -7], iris: '#BDB04A', pu: [1.8, 5], hl: 1 },
    nose: { x: 50, y: 65, w: 3.4, t: 'tri', col: '#B87880' }, mouth: { x: 50, y: 68.4, wl: 5, wr: 5 },
    muz: '<ellipse cx="50" cy="72" rx="12.5" ry="8.5" fill="#DADDE5"/>',
    marks: () => path([leaf(38, 43, 43, 30, 3.6, 0.6), leaf(46, 45, 48, 29.5, 3.8, -0.4), leaf(54, 45, 53, 29.5, 3.8, 0.5), leaf(62, 43, 57.5, 31, 3.4, -0.6),
      leaf(20, 54, 31, 57, 3.6, 1.2), leaf(18, 62, 29, 62.5, 3, -1), leaf(80, 53, 69, 57, 3.6, -1.2), leaf(82, 62, 71, 62.5, 3, 1),
      leaf(22, 71, 31, 68, 2.6, 0.8), leaf(78, 71, 69, 68, 2.8, -0.8), leaf(26, 40, 30, 35, 2.2), leaf(73, 40, 70, 35, 2.4)].join(''), '#4F566A', 'opacity=".9"'),
    whisk: [[37, 70, 20, 67], [37, 73, 21, 77], [63, 70, 80, 66], [63, 73, 79, 78]], wh: '#5A6176', drop: [78, 40], rot: -1,
  },
  // ---- tortoiseshell: dark base, organic orange patches, split face, one tufted cheek ----
  carey: {
    fur: '#3A2F35', edge: '#8A7280', edgeOp: 0.5, earIn: '#C98A8C', earFill: ['#3A2F35', '#D9822F'], mouthCol: '#EBD6C8', brow: '#E8D4C2', closed: '#E3A53A', dark: true,
    head: [[50, 29], [66, 30], [79, 37], [86, 50], [85, 62], [79, 73], [68, 84], [50, 89], [33, 86], [21, 77], [14, 66], [6.5, 60.5, 1], [15, 54], [14, 45], [21, 36], [34, 30]],
    earL: [[44, 37, 1], [32, 22], [22, 10, 1], [15, 24], [14, 45, 1]],
    earR: [[56, 37, 1], [68, 21], [78, 11, 1], [86, 25], [86, 46, 1]],
    eyes: { L: [35, 57, 6.7, 7.1, 0], R: [65, 56, 6.1, 6.6, 0], iris: '#E3A53A', pu: [2, 5.2], hl: 1 },
    nose: { x: 49.5, y: 65.5, w: 3.2, t: 'tri', col: '#CF8A92' }, mouth: { x: 49.5, y: 69, wl: 4.7, wr: 4.9 },
    muz: '<ellipse cx="50" cy="72.5" rx="11.5" ry="8" fill="#B88D70" opacity=".55"/>',
    marks: () => path(spline([[34, 29], [46, 29], [52, 34], [48, 43], [45, 52], [41, 64], [30, 66], [22, 57], [17, 44], [24, 35]]), '#D9822F')
      + path(spline([[70, 55], [83, 53], [89, 62], [84, 73], [74, 77], [67, 68]]), '#D9822F', 'opacity=".95"')
      + path(spline([[27, 71], [36, 68], [39, 77], [31, 82], [23, 78]]), '#B8561C')
      + path(spline([[60, 33], [68, 32], [66, 40], [60, 38]]), '#B8561C', 'opacity=".85"'),
    whisk: [[37, 71, 22, 69], [37, 74, 23, 78], [63, 71, 78, 67.5], [63, 74, 77, 77]], wh: '#C7B5B0', drop: [77, 39], rot: -2,
  },
  // ---- honey: round chubby face, little folded ears, soft dark eyes ----
  miel: {
    fur: '#E9B96B', edge: '#B98A3E', edgeOp: 0.35, earIn: '#F1A58C', mouthCol: '#6A4048', brow: '#7A4F28', closed: '#4A3028',
    head: [[50, 31], [66, 31.5], [80, 39], [87, 52], [85, 66], [88.5, 71, 1], [80, 76], [71, 84], [58, 88.5], [42, 88.5], [29, 84], [20, 77], [15, 66], [13, 52], [20, 39], [34, 32]],
    earL: [[40, 37, 1], [30, 29], [21, 24.5, 1], [15.5, 33], [14, 46, 1]],
    earR: [[60, 37, 1], [71, 28], [82, 22.5, 1], [87, 31.5], [86, 46, 1]],
    eyes: { L: [35.5, 57.5, 6.9, 7.3, 0], R: [64, 57, 6.6, 7, 0], hl: 1 },
    nose: { x: 50, y: 65.5, w: 3.4, t: 'round', col: '#D68A8A' }, mouth: { x: 50, y: 69, wl: 5, wr: 4.6 },
    muz: '<ellipse cx="50" cy="72.5" rx="13" ry="9" fill="#FAE8C2"/>',
    marks: () => path([leaf(44, 38, 43, 46, 2.6), leaf(51, 36, 51.5, 47, 3), leaf(58, 38, 59, 45, 2.4), leaf(14, 56, 23, 58.5, 2.4), leaf(87, 55, 78, 58, 2.6)].join(''), '#C8924A', 'opacity=".55"')
      + '<path d="M17 36 Q24 33 30 34" stroke="#C8924A" stroke-width="1.4" fill="none" opacity=".6" stroke-linecap="round"/>',
    whisk: [[37, 71, 21, 68], [37, 74, 22, 77], [63, 71, 79, 67.5], [63, 74, 78, 77.5]], wh: '#9A6E3A', drop: [77, 40], rot: 1,
    tint: { col: '#F29A7A', op: 0.24, L: [25, 70], R: [75, 69.5], rx: 6.5, ry: 4.2 },
  },
};

// ---------------------------------------------------------------- drawing

function noseMarkup(n) {
  const { x, y, w, t, col } = n;
  if (t === 'round') return `<ellipse cx="${x}" cy="${y}" rx="${f(w * 0.95)}" ry="${f(w * 0.72)}" fill="${col}"/>`;
  if (t === 'wide') return `<path d="M${f(x - w * 1.25)} ${f(y - w * 0.5)}Q${x} ${f(y - w * 1)} ${f(x + w * 1.25)} ${f(y - w * 0.5)}Q${f(x + w * 0.9)} ${f(y + w * 0.7)} ${x} ${f(y + w * 0.85)}Q${f(x - w * 0.9)} ${f(y + w * 0.7)} ${f(x - w * 1.25)} ${f(y - w * 0.5)}Z" fill="${col}"/>`;
  return `<path d="M${f(x - w)} ${f(y - w * 0.5)}Q${x} ${f(y - w * 0.9)} ${f(x + w)} ${f(y - w * 0.5)}Q${f(x + w * 0.7)} ${f(y + w * 0.45)} ${x} ${f(y + w * 0.9)}Q${f(x - w * 0.7)} ${f(y + w * 0.45)} ${f(x - w)} ${f(y - w * 0.5)}Z" fill="${col}"/>`;
}

function eyeMarkup(c, e, expr, i) {
  const [x, y, rx0, ry0, rot] = e;
  const E = c.eyes;
  const tr = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';
  if (expr === 'blink') {
    return `<path d="M${f(x - rx0)} ${f(y - ry0 * 0.05)}q${f(rx0)} ${f(ry0 * 0.95)} ${f(rx0 * 2)} 0" stroke="${c.closed}" stroke-width="2.4" stroke-linecap="round" fill="none"${tr}/>`;
  }
  if (expr === 'happy') {
    return `<path d="M${f(x - rx0)} ${f(y + ry0 * 0.35)}q${f(rx0)} ${f(-ry0 * 1.5)} ${f(rx0 * 2)} 0" stroke="${c.closed}" stroke-width="2.6" stroke-linecap="round" fill="none"${tr}/>`;
  }
  const k = expr === 'worried' ? 1.1 : 1;
  const rx = rx0 * k; const ry = ry0 * k;
  let s = '';
  if (E.iris) {
    s += `<ellipse cx="${x}" cy="${y}" rx="${f(rx)}" ry="${f(ry)}" fill="${E.iris}" stroke="${DARK}" stroke-width="1.1"${tr}/>`;
    s += `<ellipse cx="${x}" cy="${y}" rx="${E.pu[0] * k}" ry="${E.pu[1] * k}" fill="${DARK}"${tr}/>`;
  } else {
    s += `<ellipse cx="${x}" cy="${y}" rx="${f(rx)}" ry="${f(ry)}" fill="${DARK}"${tr}/>`;
  }
  if (E.hl !== 0) {
    const side = i === 0 ? -1 : 1;
    s += `<circle cx="${f(x + side * rx * 0.2 - rx * 0.16)}" cy="${f(y - ry * 0.4)}" r="${f(Math.max(1.15, rx * 0.19))}" fill="#fff" opacity=".92"/>`;
  }
  if (E.lid) {
    const yl = y - ry + 2 * ry * E.lid;
    s += `<path d="M${f(x - rx - 2)} ${f(y - ry - 4)}H${f(x + rx + 2)}V${f(yl)}Q${x} ${f(yl + 1.8)} ${f(x - rx - 2)} ${f(yl)}Z" fill="${c.fur}"${tr}/>`
      + `<path d="M${f(x - rx - 1)} ${f(yl + 0.2)}Q${x} ${f(yl + 2.4)} ${f(x + rx + 1)} ${f(yl + 0.2)}" stroke="${DARK}" stroke-width="1.5" stroke-linecap="round" fill="none"${tr}/>`;
  }
  return s;
}

function faceMarkup(c, expr) {
  const { L, R } = c.eyes;
  let s = '';
  if (c.tint) s += `<g fill="${c.tint.col}" opacity="${c.tint.op}"><ellipse cx="${c.tint.L[0]}" cy="${c.tint.L[1]}" rx="${c.tint.rx}" ry="${c.tint.ry}"/><ellipse cx="${c.tint.R[0]}" cy="${c.tint.R[1]}" rx="${c.tint.rx}" ry="${c.tint.ry}"/></g>`;
  s += eyeMarkup(c, L, expr, 0) + eyeMarkup(c, R, expr, 1);
  if (expr === 'worried') {
    const [lx, ly, lrx, lry] = L; const [rx, ry, rrx, rry] = R;
    s += `<path d="M${f(lx - lrx * 1.5)} ${f(ly - lry * 1.9)}L${f(lx + lrx * 0.8)} ${f(ly - lry * 2.8)}M${f(rx + rrx * 1.6)} ${f(ry - rry * 2.1)}L${f(rx - rrx * 0.7)} ${f(ry - rry * 2.9)}" stroke="${c.brow}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
  }
  s += noseMarkup(c.nose);
  const { x, y, wl, wr } = c.mouth;
  const ny = c.nose.y + c.nose.w * 0.85;
  const line = `stroke="${c.mouthCol}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  if (expr === 'happy') {
    const w = (wl + wr) / 2 * 1.05;
    s += `<path d="M${x} ${f(ny)}V${f(y)}" ${line}/><path d="M${f(x - w)} ${f(y)}Q${x} ${f(y + w * 2.1)} ${f(x + w)} ${f(y)}Z" fill="#5E2E48" stroke="#5E2E48" stroke-width="1.6" stroke-linejoin="round"/>`
      + `<ellipse cx="${x}" cy="${f(y + w * 0.85)}" rx="${f(w * 0.42)}" ry="${f(w * 0.28)}" fill="#F58BA6"/>`;
  } else if (expr === 'worried') {
    s += `<path d="M${f(x - wl * 0.75)} ${f(y + 3)}q${f(wl * 0.75)} ${f(-wl * 0.9)} ${f((wl + wr) * 0.72)} ${f(wr * 0.1)}" ${line}/>`;
  } else {
    s += `<path d="M${x} ${f(ny)}V${f(y)}M${f(x - wl)} ${f(y)}q${f(wl / 2)} ${f(wl * 0.8)} ${f(wl)} 0q${f(wr / 2)} ${f(wr * 0.8)} ${f(wr)} 0" ${line}/>`;
  }
  // whiskers: a little curved, never mirrored, kept inside the head so the sticker border stays clean
  s += `<g stroke="${c.wh}" stroke-width="1.1" stroke-linecap="round" fill="none" opacity=".7">${c.whisk.map(([x1, y1, x2, y2]) => {
    const cx = (x1 + x2) / 2; const cy = (y1 + y2) / 2 - 1.6;
    return `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}"/>`;
  }).join('')}</g>`;
  if (expr === 'worried') {
    const [dx, dy] = c.drop;
    s += `<path d="M${dx} ${dy}C${dx + 1.5} ${dy + 4} ${dx + 5} ${dy + 6.5} ${dx + 5} ${dy + 10}A5 5 0 0 1 ${dx - 5} ${dy + 10}C${dx - 5} ${dy + 6.5} ${dx - 1.5} ${dy + 4} ${dx} ${dy}Z" fill="#8CCBF0" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>`
      + `<ellipse cx="${dx - 1.7}" cy="${dy + 9.5}" rx="1.2" ry="1.9" fill="#fff" opacity=".85"/>`;
  }
  return `<g transform="rotate(${c.rot} 50 62)">${s}</g>`;
}

const earFillOf = (c, side) => (Array.isArray(c.earFill) ? c.earFill[side === 'L' ? 0 : 1] : c.earFill || c.fur);

function bgSymbol(s) {
  const c = CATS[s.id];
  const hd = c.headD;
  const sil = (extra) => `<path d="${hd}" ${extra}/><path d="${c.earLD}" ${extra}/><path d="${c.earRD}" ${extra}/>`;
  const sh = (dx, dy, op, w) => `<g transform="translate(${dx} ${dy})" fill="#2B1A3C" stroke="#2B1A3C" stroke-linejoin="round" stroke-width="${w}" opacity="${op}">${sil('')}</g>`;
  const cut = (dx, dy) => `<path d="${hd}" transform="translate(${dx} ${dy})" fill="#fff" stroke="#fff" stroke-width="${BW * 2}" stroke-linejoin="round"/>`;
  return `<symbol id="bg-${s.id}" viewBox="0 0 100 100">${sh(2.4, 3.8, 0.1, BW * 2 + 2.4)}${sh(1.8, 2.8, 0.14, BW * 2 + 1.2)}`
    + `<path d="${hd}" fill="none" stroke="#2B1A3C" stroke-opacity=".12" stroke-width="${BW * 2 + 1}" stroke-linejoin="round"/>${cut(0, 0)}${cut(0.8, 0.5)}${cut(-0.5, 0.8)}</symbol>`;
}

function earSymbol(s, side) {
  const c = CATS[s.id];
  const d = side === 'L' ? c.earLD : c.earRD;
  const inner = side === 'L' ? c.earLIn : c.earRIn;
  const fill = earFillOf(c, side);
  const cut = (dx, dy) => `<path d="${d}" transform="translate(${dx} ${dy})" fill="#fff" stroke="#fff" stroke-width="${BW * 2 + 3}" stroke-linejoin="round"/>`;
  return `<symbol id="ear${side}-${s.id}" viewBox="0 0 100 100">${cut(0, 0)}${side === 'L' ? cut(-0.4, 0.7) : cut(0.6, 0.6)}`
    + `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="${inner}" fill="${c.earIn}" stroke="${c.earIn}" stroke-width="1.6" stroke-linejoin="round" opacity="${s.dark && fill === c.fur ? 0.85 : 1}"/></symbol>`;
}

function headSymbol(s, expr) {
  const c = CATS[s.id];
  const id = `${s.id}-${expr}`;
  const edgeW = (c.edgeW || 3.2) * 2;
  return `<symbol id="cat-${id}" viewBox="0 0 100 100">
    <path d="${c.headD}" fill="${c.fur}"/>
    <clipPath id="clip-${id}"><path d="${c.headD}"/></clipPath>
    <g clip-path="url(#clip-${id})">${c.muz}${c.marks()}<path d="${c.headD}" fill="none" stroke="${c.edge}" stroke-opacity="${f(c.edgeOp * 0.4)}" stroke-width="${edgeW}"/><path d="${c.headD}" fill="none" stroke="${c.edge}" stroke-opacity="${f(c.edgeOp * 0.4)}" stroke-width="${f(edgeW * 0.5)}"/></g>
    ${faceMarkup(c, expr)}</symbol>`;
}

for (const k of Object.keys(CATS)) {
  const c = CATS[k];
  c.headD = spline(c.head);
  c.earLD = spline(c.earL);
  c.earRD = spline(c.earR);
  c.earLIn = earInner(c.earL);
  c.earRIn = earInner(c.earR);
}

export const SKINS = [
  { id: 'naranja', name: 'Naranja', base: '#E8914B', alt: '#B05A28', ear: '#EDA796', eye: '#D9A33A' },
  { id: 'carbon', name: 'Carbón', base: '#38303A', alt: '#51454F', ear: '#8E6671', eye: '#E6C23E', light: true, dark: true },
  { id: 'siames', name: 'Siamés', base: '#EFDFC5', alt: '#684B41', ear: '#A87A74', eye: '#6DB2E8', light: true },
  { id: 'tricolor', name: 'Tricolor', base: '#FBF3E6', alt: '#E39339', alt2: '#3B343E', ear: '#F0B3AA', eye: DARK },
  { id: 'nube', name: 'Nube', base: '#A9B2C5', alt: '#D8DEE9', ear: '#D6A3B3', eye: '#D8B65E' },
  { id: 'copito', name: 'Copito', base: '#F6F1EA', alt: '#E9E2F0', ear: '#F7BCC8', eye: DARK },
  { id: 'smoking', name: 'Smoking', base: '#37313C', alt: '#FBF8F4', ear: '#E0A0AE', eye: '#8FBF5A', light: true, dark: true },
  { id: 'tigre', name: 'Tigre', base: '#A3A8B7', alt: '#4F566A', ear: '#D8A2B0', eye: '#BDB04A' },
  { id: 'carey', name: 'Carey', base: '#3A2F35', alt: '#D9822F', alt2: '#B8561C', ear: '#C98A8C', eye: '#E3A53A', light: true, dark: true },
  { id: 'miel', name: 'Miel', base: '#E9B96B', alt: '#C8924A', ear: '#F1A58C', eye: DARK },
];
export const skinById = (id) => SKINS.find((s) => s.id === id) || SKINS[0];

export const EXPRESSIONS = ['normal', 'blink', 'happy', 'worried'];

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
    defs += bgSymbol(s);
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

// Every sticker sits a few degrees off-axis, never the same way twice in a row (seeded, so reloads repeat).
let tiltSeq = 0;
function tilt() {
  tiltSeq += 1;
  const r = Math.abs(Math.sin(tiltSeq * 127.1 + 311.7) * 43758.5453) % 1;
  const sign = (Math.abs(Math.sin(tiltSeq * 269.5 + 183.3) * 43758.5453) % 1) < 0.5 ? -1 : 1;
  return +(sign * (1.6 + r * 2.4)).toFixed(1);
}

/** A cat sticker element: paper shadow + white cut behind, ears as their own layers, head in front. */
export function catEl(skinId, expr = 'normal', extra = '') {
  const el = document.createElement('span');
  el.className = `cat ${extra}`.trim();
  el.dataset.skin = skinId;
  el.dataset.expr = expr;
  el.style.rotate = `${tilt()}deg`;
  el.append(useSvg('bgl', `#bg-${skinId}`), useSvg('el', `#earL-${skinId}`), useSvg('er', `#earR-${skinId}`), useSvg('cb', `#cat-${skinId}-${expr}`));
  return el;
}

export function setExpr(el, expr) {
  if (el.dataset.expr === expr) return;
  el.dataset.expr = expr;
  el.querySelector('.cb use').setAttribute('href', `#cat-${el.dataset.skin}-${expr}`);
}

export function setSkin(el, skinId) {
  el.dataset.skin = skinId;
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

// ---- tile palette: one distinct flat colour per region ----
export const FABRICS = ['#EBC35A', '#F6AECB', '#79BCEB', '#A9D99A', '#BCA7EE', '#F7B48E', '#7DD3C8', '#EF8E8E', '#DCC7A8', '#D3E58A'];

// Skin k (k >= 1) unlocks when chapter k is finished; skin 0 is free.
export const CHAPTER_NAMES = ['Canasto', 'Sillón', 'Alféizar', 'Cajón de medias', 'Biblioteca', 'Lavadero', 'Tejado', 'Jardín', 'Cocina', 'La cama grande'];
