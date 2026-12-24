// The room and its things, as SVG strings. The stage is 360 x 780; the room is painted wider and taller than that, so a phone of
// any shape sees wall and floor to its edges. Whatever can be touched or moves is a picture of its own.

import { BUILDING, SECRETS, SPINES } from './secrets.js';

const R = (x, y, w, h, r, f, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${extra}/>`;
const doc = (x, y, w, h, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}">${inner}</svg>`;
const FONT = 'font-family="ui-rounded,system-ui,sans-serif"';

export const ROOM = { x: -180, y: -60, w: 720, h: 900 }; // what the picture of the room covers, in stage units
const FISH = 'M4 9q6-6 12 0q-6 6-12 0l-3-3m3 3l-3 3';
const PAW = '<ellipse cx="12" cy="16.200" rx="5" ry="4.200"/><ellipse cx="5.200" cy="11" rx="2.100" ry="2.800" transform="rotate(-18 5.200 11)"/><ellipse cx="9.500" cy="6.600" rx="2.100" ry="2.900"/><ellipse cx="14.500" cy="6.600" rx="2.100" ry="2.900"/><ellipse cx="18.800" cy="11" rx="2.100" ry="2.800" transform="rotate(18 18.800 11)"/>';

/** Everything that never moves, behind the window's glass and the cats. */
export function roomDoc() {
  const { x, y, w, h } = ROOM;
  let s = `<defs>
<linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4F8C8B"/><stop offset=".7" stop-color="#68A7A1"/></linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BF8350"/><stop offset="1" stop-color="#E6B077"/></linearGradient>
<radialGradient id="lamp"><stop offset="0" stop-color="#FFE7A8" stop-opacity=".75"/><stop offset="1" stop-color="#FFE7A8" stop-opacity="0"/></radialGradient>
<pattern id="paper" width="36" height="36" patternUnits="userSpaceOnUse"><g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="2" stroke-linecap="round"><path d="${FISH}"/><path d="M22 27q6-6 12 0q-6 6-12 0l-3-3m3 3l-3 3"/></g></pattern></defs>`;
  s += R(x, y, w, 500, 0, 'url(#wall)') + R(x, y, w, 500, 0, 'url(#paper)');
  s += R(x, 330, w, 100, 0, '#447C7D') + R(x, 326, w, 8, 0, '#7DB9B0');
  for (let k = -3; k < 9; k++) s += R(8 + k * 60, 346, 46, 66, 6, 'none', 'stroke="#386C6E" stroke-width="2.500"');
  s += R(x, 430, w, y + h - 430, 0, 'url(#floor)') + R(x, 422, w, 12, 0, '#EAF1EC') + R(x, 434, w, 5, 0, '#7A4B2C', 'opacity=".4"');
  for (let k = 0; k < 14; k++) {
    const fy = 452 + k * 19 + k * k * 1.6;
    if (fy > y + h) break;
    s += `<path d="M${x} ${fy}H${x + w}" stroke="#9E6539" stroke-width="1.600" opacity=".45"/>`;
    for (let j = 0; j < 5; j++) s += `<path d="M${x + ((j * 140 + k * 67 + 180) % 720)} ${fy}v${19 + k * 3.2}" stroke="#9E6539" stroke-width="1.600" opacity=".4"/>`;
  }
  // the mouse's door, in the skirting
  s += '<path d="M221 434V420a9 9 0 0 1 18 0V434Z" fill="#2B4A4C"/><path d="M224 434V421a6 6 0 0 1 12 0V434Z" fill="#1A2C31"/>';
  // the shelf, the lamp and the light it throws
  s += `${R(14, 244, 160, 10, 4, '#B97A45')}${R(14, 251, 160, 5, 2, '#8E5730')}<path d="M34 256v14l-12-14zM154 256v14l12-14z" fill="#8E5730"/>`;
  s += '<circle cx="30" cy="316" r="84" fill="url(#lamp)"/><path d="M30 318V470" stroke="#C98F2E" stroke-width="4"/><path d="M16 290h28l10 34H6z" fill="#FFE9B5"/><path d="M6 324h48l-1.500-5H7.500zM16 290h28l1 4H15z" fill="#E9A33B"/>';
  s += '<path d="M30 326v16" stroke="#C98F2E" stroke-width="1.600"/><circle cx="30" cy="344" r="2.600" fill="#E9A33B"/><path d="M196 440H330L250 640H30Z" fill="#FFE3B0" opacity=".2"/>';
  // the sofa
  s += `<ellipse cx="104" cy="488" rx="104" ry="9" fill="#5E3820" opacity=".35"/>${R(22, 474, 12, 14, 3, '#6A4028')}${R(176, 474, 12, 14, 3, '#6A4028')}${R(14, 360, 182, 96, 26, '#A83E63')}${R(26, 370, 76, 70, 16, '#BC4F74')}${R(108, 370, 76, 70, 16, '#BC4F74')}
${R(20, 424, 170, 36, 14, '#D2668A')}${R(20, 446, 170, 32, 10, '#A83E63')}<path d="M105 426v32" stroke="#A83E63" stroke-width="2.500"/>${R(2, 402, 32, 78, 15, '#C2557B')}${R(176, 402, 32, 78, 15, '#C2557B')}${R(6, 406, 24, 14, 7, '#fff', 'opacity=".14"')}${R(180, 406, 24, 14, 7, '#fff', 'opacity=".14"')}`;
  // the little table and the rug
  s += `<ellipse cx="302" cy="500" rx="46" ry="6" fill="#5E3820" opacity=".35"/>${R(264, 418, 8, 82, 3, '#8E5730')}${R(332, 418, 8, 82, 3, '#8E5730')}${R(268, 462, 68, 6, 2, '#8E5730')}${R(252, 410, 100, 12, 5, '#C98A52')}${R(252, 418, 100, 5, 2, '#9A6237')}`;
  s += '<ellipse cx="178" cy="640" rx="150" ry="50" fill="#6A4028" opacity=".25"/><ellipse cx="178" cy="636" rx="148" ry="48" fill="#3E5C94"/><ellipse cx="178" cy="636" rx="132" ry="41" fill="none" stroke="#F6EFE2" stroke-width="3" stroke-dasharray="9 7"/><ellipse cx="178" cy="636" rx="106" ry="31" fill="#5377B4"/>';
  return doc(x, y, w, h, s);
}

// ---- the window: a sky per time of day, its sun or moon, and the frame with the curtains in front
export const GLASS = { x: 212, y: 104, w: 112, h: 146 };
const SKIES = {
  dawn: { stops: ['#8FA8DC', '#F3B9C0', '#FFDFA8'], far: '#9A86B8', near: '#7C6AA0', lit: 2 },
  day: { stops: ['#7CC4F2', '#B5E0F7', '#E6F4EA'], far: '#8FB6C9', near: '#6F9BB3', lit: 0 },
  dusk: { stops: ['#5C6BB0', '#C98BB6', '#FFC08A'], far: '#6A4A7C', near: '#54396A', lit: 6 },
  night: { stops: ['#141A3C', '#28305F', '#4A4A86'], far: '#232348', near: '#181836', lit: 4 },
};
export function skyDoc(phase) {
  const k = SKIES[phase];
  let s = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${k.stops.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join('')}</linearGradient></defs>${R(0, 0, 112, 146, 0, 'url(#g)')}`;
  if (phase === 'night') s += `<g fill="#FFF3CF">${[[14, 40, 1.2], [70, 14, 1.4], [98, 30, 1], [84, 52, 1.2], [44, 62, 1], [8, 76, 1], [100, 78, 1.3], [62, 84, 1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
  if (phase === 'day') s += '<g fill="#fff" opacity=".85"><path d="M64 40a8 8 0 0 1 15-4a7 7 0 0 1 11 6a5 5 0 0 1-1 10H66a6 6 0 0 1-2-12z"/><path d="M4 76a6 6 0 0 1 11-3a5 5 0 0 1 8 4a4 4 0 0 1 0 8H6a5 5 0 0 1-2-9z" opacity=".8"/></g>';
  s += `<path d="M-6 114l18-16 18 16v40h-36zM34 106h24v50h-24zM56 120l20-18 20 18v36h-40zM92 108h30v50h-30z" fill="${k.far}"/><path d="M-6 132h130v30H-6z" fill="${k.near}"/>`;
  s += [[6, 120], [48, 116], [72, 126], [100, 118], [40, 116], [100, 128]].slice(0, k.lit).map(([x, y]) => R(x, y, 5, 6, 1, '#FFD98A')).join('');
  return doc(0, 0, 112, 146, s);
}

// ---- the building across the street: small in the window at night, and close
const WALLS = ['#C0607A', '#4E9C93', '#D3A046', '#6C82C8'];
const { n: FLOORS, reg: PAINT } = BUILDING;
/** The painted wall behind the windows, cells of `c`, with a joint where two colours meet. */
const painted = (x, y, c) => PAINT.map((k, i) => R(x + (i % FLOORS) * c, y + ((i / FLOORS) | 0) * c, c + 0.3, c + 0.3, 0, WALLS[k])).join('');
/** What is seen from the room, 48 x 138: the windows are up where nobody sits in front. */
export function buildingDoc(lit) {
  const windows = PAINT.map((_, i) => R(6.500 + (i % 4) * 10, 17 + ((i / 4) | 0) * 10, 5, 6, 0.8, lit.has(i) ? '#FFE08F' : '#232348')).join('');
  return doc(0, 0, 48, 138, `${R(8, 4, 6, 10, 0, '#2B2A50')}${R(1, 10, 46, 5, 1, '#3A3866')}${R(3, 13, 42, 125, 0, '#33325C')}${painted(4, 15, 10)}${R(4, 15, 40, 40, 0, '#1B1740', 'opacity=".28"')}${windows}${[64, 78, 92, 106].map((y) => R(8, y, 32, 5, 1, '#232348')).join('')}`);
}
/** Close, 268 x 330; the first window's cell starts at (10, 46) and each is 62. */
export const CLOSE = { x: 10, y: 46, c: 62, w: 268, h: 330 };
export function facadeDoc() {
  const { x, y, c, w, h } = CLOSE;
  let s = `${R(40, 0, 26, 34, 3, '#2B2A50')}${R(36, 0, 34, 8, 3, '#3A3866')}${R(4, 34, w - 8, h - 34, 4, '#3A3866')}${R(0, 28, w, 14, 5, '#514E86')}${painted(x, y, c)}`;
  for (let i = 0; i < 16; i++) { // the joints
    const cx = x + (i % 4) * c; const cy = y + ((i / 4) | 0) * c;
    if (i % 4 < 3 && PAINT[i] !== PAINT[i + 1]) s += `<path d="M${cx + c} ${cy}v${c}" stroke="#2B2A50" stroke-width="4" stroke-linecap="round"/>`;
    if (i < 12 && PAINT[i] !== PAINT[i + 4]) s += `<path d="M${cx} ${cy + c}h${c}" stroke="#2B2A50" stroke-width="4" stroke-linecap="round"/>`;
    s += `${R(cx + 12, cy + 8, 38, 44, 5, '#F6EFE2')}${R(cx + 15, cy + 11, 32, 38, 3, '#232348')}<path d="M${cx + 31} ${cy + 11}v38M${cx + 15} ${cy + 28}h32" stroke="#4A4A86" stroke-width="2"/>${R(cx + 9, cy + 51, 44, 5, 2, '#FFFAF0')}`;
  }
  s += `${R(x, y + 4 * c, 4 * c, h - y - 4 * c, 0, '#2B2A50')}${R(116, h - 28, 36, 28, 4, '#1B1740')}<circle cx="145" cy="${h - 13}" r="2" fill="#FFD98A"/>`;
  return doc(0, 0, w, h, s);
}
/** One window with the light on and somebody at it, a cell of 62. */
export const litDoc = () => doc(0, 0, 62, 62, `${R(15, 11, 32, 38, 3, '#FFDF8E')}${R(15, 11, 32, 14, 3, '#FFF0BF')}<path d="M20 49v-9c0-3 1-5 3-7l-1-9 6 4h6l6-4-1 9c2 2 3 4 3 7v9z" fill="#3A2F4A"/><circle cx="27.500" cy="35" r="1.700" fill="#FFE08F"/><circle cx="34.500" cy="35" r="1.700" fill="#FFE08F"/>`);

/** A page pinned to the wall: a board, and somebody who began by its corners. */
export function pageDoc() {
  const cell = (i) => { const x = 11 + (i % 5) * 13; const y = 16 + ((i / 5) | 0) * 13; const corner = [0, 4, 20, 24].includes(i); return R(x, y, 12, 12, 2.5, corner ? '#F2B8C6' : '#E9E0F2') + (corner ? `<path d="M${x + 3} ${y + 3}l6 6M${x + 9} ${y + 3}l-6 6" stroke="#B53A60" stroke-width="2.200" stroke-linecap="round"/>` : ''); };
  return doc(0, 0, 88, 92, `<g transform="rotate(-3 44 46)"><path d="M5 7h76v68l-9 10H5z" fill="#FFFAF0"/><path d="M81 75l-9 10V75z" fill="#DDD0BA"/>${Array.from({ length: 25 }, (_, i) => cell(i)).join('')}</g><circle cx="43" cy="8" r="4.500" fill="#E8587F"/><circle cx="41.500" cy="6.500" r="1.400" fill="#fff" opacity=".7"/>`);
}

const CURTAINS = ['M184 86H226C222 130 206 160 196 196C200 230 200 250 198 284H182Z', 'M350 86H320C322 130 334 160 342 196C338 230 340 250 342 284H354Z'];
/** Where the cushions with a paw are. */
export const CUSHIONS = [[52, 428]];
/** The three wheels of the small cupboard, each with what is drawn over it and how many of those there are in the room: always, whatever the hour, the date and the player. */
export const LOCK = [['book', Object.keys(SPINES).length], ['cushion', CUSHIONS.length], ['curtain', CURTAINS.length]];

export function windowDoc() {
  return doc(170, 70, 190, 220, `<path d="M212 92h112a12 12 0 0 1 12 12v146a12 12 0 0 1-12 12h-112a12 12 0 0 1-12-12v-146a12 12 0 0 1 12-12zM212 104v146h112v-146z" fill="#F6EFE2" fill-rule="evenodd"/><path d="M268 104v146M212 172h112" stroke="#F6EFE2" stroke-width="6"/>
${R(190, 254, 156, 14, 5, '#FFFAF0')}${R(190, 264, 156, 5, 2, '#CDBFA6')}${R(178, 82, 176, 6, 3, '#C98F2E')}<circle cx="178" cy="85" r="6" fill="#E0A728"/><circle cx="354" cy="85" r="6" fill="#E0A728"/>
${CURTAINS.map((d) => `<path d="${d}" fill="#E9A33B"/>`).join('')}
<g stroke="#B97716" stroke-width="2" opacity=".5" fill="none"><path d="M196 90C196 130 190 160 188 196M210 90C206 130 198 160 193 192M340 90C342 130 346 160 348 196"/></g>${R(184, 192, 16, 6, 3, '#FFF1CE')}${R(338, 192, 16, 6, 3, '#FFF1CE')}`);
}

// ---- the small cupboard on the wall, 268 x 290: what is inside, and its door with a wheel under each drawing
export const SAFE = { w: 268, h: 290, x: 25, y: 128, c: 74, wheel: 70, tall: 82 };
const swim = (x, y, k, f, deg = 0) => `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${k})"><path d="M8 12C11 5.500 19 5 23 12C19 19 11 18.500 8 12L1.500 5.500C3 10 3 14 1.500 18.500Z" fill="${f}"/><circle cx="18.600" cy="10.600" r="1.400" fill="#3A2F35"/></g>`;
const OVER = {
  book: '<rect x="13" y="4" width="26" height="46" rx="4" fill="#C8506A"/><path d="M13 12h26M13 42h26" stroke="#fff" stroke-opacity=".5" stroke-width="3"/><rect x="17" y="19" width="18" height="16" rx="2.500" fill="#FFF8EA"/><path d="M21 24.500h10M21 29.500h7" stroke="#C8506A" stroke-width="2.200" stroke-linecap="round"/>',
  cushion: `<g transform="rotate(-10 26 28)"><rect x="6" y="8" width="40" height="40" rx="9" fill="#F0C04C"/><g transform="translate(15 17) scale(.92)" fill="#A8720F">${PAW}</g></g>`,
  curtain: '<path d="M8 4h36v5H8z" fill="#8E5730"/><path d="M12 9h29C39 20 28 26 23 32C26 38 26 44 25 50H12Z" fill="#E9A33B"/><path d="M19 9c0 10-2 16-4 22M29 9c-2 9-6 14-10 21" fill="none" stroke="#B97716" stroke-width="2.200"/><rect x="11" y="30" width="15" height="5" rx="2.500" fill="#FFF1CE"/>',
};
export function safeDoc() {
  const { w, h } = SAFE;
  return doc(0, 0, w, h, `${R(4, 10, w - 4, h - 10, 20, '#1B2A33', 'opacity=".28"')}${R(0, 0, w, h - 6, 20, '#8E5730')}${R(4, 4, w - 8, h - 16, 17, '#B97A45')}${R(16, 16, w - 32, h - 40, 9, '#4A2E1C')}${R(16, 16, w - 32, 16, 9, '#2F1C10', 'opacity=".55"')}
${R(16, 150, w - 32, 10, 0, '#8E5730')}${R(16, 158, w - 32, 5, 0, '#2F1C10', 'opacity=".5"')}
<g transform="translate(43 0)"><path d="M92 92c-14 6-16 16-16 26v20a12 12 0 0 0 12 12h92a12 12 0 0 0 12-12v-20c0-10-2-20-16-26z" fill="#D9F0F7" opacity=".28"/>${swim(98, 112, 1.500, '#F3C246', -14)}${swim(132, 98, 1.400, '#FF9DBB', 12)}${swim(138, 122, 1.300, '#79BCEB', -6)}${swim(82, 96, 1.150, '#7DD3C8', 18)}
${R(86, 74, 96, 20, 8, '#E8587F')}${R(86, 87, 96, 7, 3, '#B53A60')}<path d="M88 104c-4 8-4 18-3 28" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="5" stroke-linecap="round"/></g>
${swim(36, 216, 1.900, '#79BCEB', 8)}${swim(88, 226, 1.600, '#F3C246', -10)}${swim(136, 212, 1.900, '#FF9DBB', 4)}${swim(188, 220, 1.900, '#7DD3C8', -14)}`);
}
/** The door. `numbers` paints the wheels with a 0, for the small one on the wall; close, the numbers are really there. */
export function safeDoorDoc(numbers) {
  const { w, h, x, y, c, wheel, tall } = SAFE;
  let s = `${R(8, 8, w - 16, h - 24, 14, '#35507F')}${R(8, 8, w - 16, h - 28, 14, '#5377B4')}${R(17, 17, w - 34, h - 46, 9, 'none', 'stroke="#fff" stroke-opacity=".22" stroke-width="2.500"')}${R(2, 46, 12, 34, 5, '#E0A728')}${R(2, 202, 12, 34, 5, '#E0A728')}`;
  LOCK.forEach(([pic], i) => {
    const wx = x + i * c;
    s += `${R(wx + 2, 44, wheel - 4, 72, 12, '#FFFAF0')}<g transform="translate(${wx + wheel / 2 - 29.1} 50) scale(1.12)">${OVER[pic]}</g>${R(wx, y, wheel, tall, 12, '#263A5E')}${R(wx + 5, y + 5, wheel - 10, tall - 10, 8, '#F6EFE2')}`;
    if (numbers) s += `<text x="${wx + wheel / 2}" y="${y + tall / 2 + 17}" text-anchor="middle" ${FONT} font-weight="700" font-size="48" fill="#4A3A5C">0</text>`;
  });
  return doc(0, 0, w, h, `${s}${R(w / 2 - 24, 228, 48, 14, 7, '#35507F')}${R(w / 2 - 24, 225, 48, 13, 6.500, '#E0A728')}${R(w / 2 - 19, 227.500, 38, 4, 2, '#fff', 'opacity=".45"')}`);
}
/** On the wall: shut, or as it was left. */
export function safeOnWallDoc(open) {
  const { w, h } = SAFE;
  const inner = (svg) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  return doc(0, 0, w, h, inner(safeDoc()) + (open ? `<path d="M8 8L46-4V282L8 262Z" fill="#35507F"/><path d="M8 8L40-2V276L8 258Z" fill="#5377B4"/>` : inner(safeDoorDoc(true))));
}

// ---- the medals the player really has, on their strip
export function medalsDoc(list) {
  const shown = list.slice(-3);
  const one = (n, x) => { const z = String(n).length > 3 ? 11 : String(n).length > 2 ? 14 : 17; return `<g transform="translate(${x} 7) scale(.708)"><path d="M14 2h8l4 14h-8zM34 2h-8l-4 14h8z" fill="#E8587F"/><circle cx="24" cy="34" r="19" fill="#E0A728"/><circle cx="24" cy="34" r="15" fill="#FFD76A" stroke="#D08F12" stroke-width="2"/><text x="24" y="${34 + z * 0.36}" text-anchor="middle" ${FONT} font-weight="700" font-size="${z}" fill="#8A5A00">${n}</text></g>`; };
  return doc(0, 0, 140, 48, `${shown.map((n, k) => one(n, 70 - shown.length * 20 + k * 40 + 3)).join('')}<path d="M4 7H136" stroke="#F6EFE2" stroke-width="4" stroke-linecap="round"/>`);
}

// ---- things: [picture, width, height] in stage units
const thing = (vw, vh, w, inner) => ({ svg: doc(0, 0, vw, vh, inner), w, h: (w * vh) / vw });
const book = (name, w, h, f) => thing(w, h, w, `${R(0, 0, w, h, 2, f)}${R(0, 5, w, 2, 0, '#fff', 'opacity=".4"')}${R(0, h - 6, w, 2, 0, '#fff', 'opacity=".4"')}${R(1.2, h - 25, w - 2.4, 14, 1.5, '#FFF8EA')}<g transform="translate(${w / 2 - 5.6} ${h - 23.6}) scale(.56)">${SECRETS[SPINES[name]][2]}</g>`);
const mouse = '<path d="M4 15C-1 12 2 6 0 3" fill="none" stroke="#C98C9A" stroke-width="1.800" stroke-linecap="round"/><path d="M4 16C4 8 12 5 20 6C27 7 32 11 34 15C34 18 30 19 26 19H8C5 19 4 18 4 16Z" fill="#9A93A6"/><circle cx="21" cy="6.500" r="4.200" fill="#9A93A6"/><circle cx="21" cy="6.800" r="2.400" fill="#E3AEB8"/><circle cx="27.500" cy="11.500" r="1.300" fill="#2E2438"/><circle cx="33.600" cy="15" r="1.500" fill="#D9737D"/>';
const boxUp = '<path d="M8 26h114l-8 48H16z" fill="#D9A56B"/><path d="M8 26h114l-1.500 9H9.500z" fill="#E8BC86"/><path d="M54 26h22v22H54z" fill="#F3E3C4" opacity=".75"/>';
export const THINGS = {
  boxBack: thing(130, 80, 117, '<ellipse cx="65" cy="72" rx="58" ry="7" fill="#5E3820" opacity=".35"/><path d="M12 16L-2 34l22 9zM118 16l14 18-22 9z" fill="#B98450"/><path d="M12 16h106v20H12z" fill="#8C5C33"/>'),
  boxFront: thing(130, 80, 117, `${boxUp}<text x="65" y="66" text-anchor="middle" ${FONT} font-weight="800" font-size="11" fill="#9A6637">FRÁGIL</text>`),
  // the same box the other way up, with somebody under it
  boxOver: thing(130, 80, 117, `<g transform="translate(0 84) scale(1 -1)"><path d="M8 10h114l-8 60H16z" fill="#D9A56B"/><path d="M8 10h114l-1.500 9H9.500z" fill="#C68F56"/><path d="M54 46h22v24H54z" fill="#F3E3C4" opacity=".75"/></g><text x="65" y="-22" text-anchor="middle" ${FONT} font-weight="800" font-size="11" fill="#9A6637" transform="scale(-1 -1) translate(-130 0)">FRÁGIL</text><rect x="44" y="44" width="42" height="17" rx="8.500" fill="#3A2418"/><g fill="#FFD98A"><ellipse cx="56" cy="52.500" rx="5" ry="5.500"/><ellipse cx="74" cy="52.500" rx="5" ry="5.500"/></g><g fill="#2E2438"><ellipse cx="57" cy="52.500" rx="1.500" ry="4.500"/><ellipse cx="75" cy="52.500" rx="1.500" ry="4.500"/></g>`),
  boxPaw: thing(24, 16, 21, '<path d="M4 0h15v8c4 1 4 8-1 8H5c-4 0-4-7-1-8z" fill="#8C6A52"/><path d="M9 11v4M14 11v4" stroke="#5E3820" stroke-width="1.500" stroke-linecap="round"/>'),
  yarn: thing(34, 34, 25, '<circle cx="17" cy="17" r="15" fill="#E8587F"/><g fill="none" stroke="#B53A60" stroke-width="2.100"><path d="M4 12c10-4 19 0 25 10M7 7c10-3 17 1 23 9M5 23c7-3 15 0 20 6M17 2c-7 8-8 20-1 30"/></g>'),
  mug: thing(30, 30, 21, '<path d="M22 9h3a4.500 4.500 0 0 1 0 12h-4" fill="none" stroke="#D9E2EF" stroke-width="3.200"/><path d="M4 5h19v17a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#fff"/><path d="M4 11h19v5H4z" fill="#79BCEB"/><ellipse cx="13.500" cy="5" rx="9.500" ry="2.500" fill="#7A4B2C" stroke="#fff" stroke-width="1.200"/>'),
  spill: thing(60, 18, 54, '<path d="M4 10C2 4 16 5 24 4C36 1 58 4 55 11C52 17 38 14 28 16C16 17 6 16 4 10Z" fill="#7A4B2C" opacity=".75"/>'),
  moth: thing(26, 20, 21, '<path d="M13 10C7 0 0 2 2 9C3 14 10 14 13 10ZM13 10C19 0 26 2 24 9C23 14 16 14 13 10Z" fill="#FFF1CE"/><path d="M13 5v9" stroke="#8A6A3A" stroke-width="2.200" stroke-linecap="round"/>'),
  cushion: thing(52, 52, 52, `<g transform="rotate(-10 26 26)">${R(6, 6, 40, 40, 9, '#F0C04C')}<g transform="translate(15 15) scale(.92)" fill="#C98F1E">${PAW}</g></g>`),
  mouse: thing(36, 20, 27, mouse),
  bookRed: book('bookRed', 15, 44, '#C8506A'), bookYellow: book('bookYellow', 14, 38, '#E2AC2E'), bookBlue: book('bookBlue', 16, 48, '#3E5C94'), bookWhite: book('bookWhite', 14, 34, '#CDBBA0'),
  // the pot in front of its leaves; the flower only comes out for who insists
  leaves: thing(36, 40, 36, '<g fill="#3F7D54"><path d="M18 40C8 32 4 18 8 10C16 16 19 28 18 40Z"/><path d="M18 40C28 34 34 22 30 12C21 17 16 28 18 40Z"/></g><path d="M18 40C13 26 15 10 19 4C24 14 23 28 18 40Z" fill="#57A06C"/>'),
  pot: thing(28, 24, 28, '<path d="M4 6h20l-3 18H7z" fill="#D86A4A"/><path d="M2 1h24v7H2z" fill="#EB8160"/>'),
  flower: thing(40, 60, 30, '<path d="M20 60C18 46 21 36 20 22" fill="none" stroke="#57A06C" stroke-width="3" stroke-linecap="round"/><g fill="#FF9DBB">' + [0, 72, 144, 216, 288].map((a) => `<ellipse cx="20" cy="9" rx="6" ry="8" transform="rotate(${a} 20 18)"/>`).join('') + '</g><circle cx="20" cy="18" r="5.500" fill="#FFD76A"/>'),
  fish: thing(40, 24, 20, '<path d="M10 12C16 3 28 3 34 12C28 21 16 21 10 12L3 5V19Z" fill="#FFCF6B"/><path d="M20 6C23 9 23 15 20 18" fill="none" stroke="#E0A02E" stroke-width="2"/><circle cx="28.500" cy="10.500" r="1.800" fill="#3A2F35"/>'),
  sun: thing(40, 40, 32, '<circle cx="20" cy="20" r="13" fill="#FFD76A"/><g stroke="#FFD76A" stroke-width="3" stroke-linecap="round"><path d="M20 1v3M20 36v3M1 20h3M36 20h3M6.500 6.500l2 2M31.500 31.500l2 2M33.500 6.500l-2 2M8.500 31.500l-2 2"/></g>'),
  moon: thing(40, 40, 32, '<path d="M24 4a16 16 0 1 0 13 21a13 13 0 0 1-13-21z" fill="#FFF3CF"/>'),
  star: thing(70, 20, 52, '<defs><linearGradient id="t" x1="0" x2="1"><stop offset="0" stop-color="#FFF3CF" stop-opacity="0"/><stop offset="1" stop-color="#FFF3CF"/></linearGradient></defs><path d="M0 10L58 7.500V12.500Z" fill="url(#t)"/><path d="M60 1l2.500 6 6.500.6-5 4.200 1.600 6.400-5.600-3.500-5.600 3.500 1.600-6.400-5-4.200 6.500-.6z" fill="#FFF3CF"/>'),
  cloud: thing(80, 44, 62, '<path d="M10 40a10 10 0 0 1 1-20L12 5l10 7a16 16 0 0 1 10 0l10-7 1 15a12 12 0 0 1 14 3a9 9 0 0 1 12 9a5 5 0 0 1-2 8z" fill="#fff"/><g fill="none" stroke="#9BB9CC" stroke-width="1.800" stroke-linecap="round"><path d="M18 22q2.500 2 5 0M31 22q2.500 2 5 0M24.500 28q1.200 1.600 2.500 0q1.200 1.600 2.500 0"/></g>'),
  heart: thing(24, 22, 16, '<path d="M12 21C4 15 1 11 1 7a5.500 5.500 0 0 1 11-1.500A5.500 5.500 0 0 1 23 7c0 4-3 8-11 14z" fill="#FF7F9F"/>'),
  dream: thing(70, 56, 58, '<g fill="#fff"><ellipse cx="38" cy="22" rx="30" ry="20"/><circle cx="12" cy="42" r="5"/><circle cx="5" cy="51" r="3"/></g><path d="M22 22C29 13 42 13 49 22C42 31 29 31 22 22L15 15V29Z" fill="#79BCEB"/><circle cx="43" cy="20" r="1.800" fill="#3A2F35"/>'),
  // the special dates
  tree: thing(100, 180, 88, `<ellipse cx="50" cy="172" rx="36" ry="6" fill="#5E3820" opacity=".35"/>${R(43, 146, 14, 14, 2, '#7A4B2C')}<path d="M32 156h36l-4 18H36z" fill="#C8506A"/><path d="M50 18L76 66H64L88 110H72L98 152H2L28 110H12L36 66H24Z" fill="#3F7D54"/><path d="M50 18L76 66H64L88 110H72L98 152H50Z" fill="#35694A"/>
<g fill="none" stroke="#FFE9B5" stroke-width="2" opacity=".75"><path d="M33 72C46 82 58 80 68 70M22 112C42 126 64 122 80 108M12 146C36 158 70 156 90 144"/></g><path d="M50 2l5 10.500 11.500 1.300-8.500 7.800 2.300 11.400L50 27.300 39.700 33l2.300-11.400-8.500-7.800L45 12.500z" fill="#FFD76A"/>
<g><circle cx="42" cy="56" r="4.500" fill="#F0C04C"/><circle cx="60" cy="92" r="5" fill="#E8587F"/><circle cx="32" cy="100" r="5" fill="#79BCEB"/><circle cx="26" cy="136" r="5.500" fill="#E8587F"/><circle cx="54" cy="134" r="5" fill="#F0C04C"/></g>`),
  lights: thing(100, 180, 88, `<g>${[[38, 77, '#FFF3B0'], [52, 80, '#FF9DBB'], [64, 74, '#A8E0FF'], [30, 118, '#A8E0FF'], [46, 122, '#FFF3B0'], [62, 120, '#FF9DBB'], [76, 112, '#FFF3B0'], [22, 150, '#FF9DBB'], [42, 155, '#A8E0FF'], [62, 155, '#FFF3B0'], [82, 148, '#A8E0FF']].map(([x, y, f]) => `<circle cx="${x}" cy="${y}" r="3" fill="${f}"/>`).join('')}</g>`),
  ornament: thing(20, 28, 14, '<path d="M10 0v8" stroke="#FFE9B5" stroke-width="1.500"/><rect x="7.500" y="6" width="5" height="4" rx="1" fill="#E0A728"/><circle cx="10" cy="18" r="9" fill="#C8506A"/><path d="M4 14a7 7 0 0 1 6-4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/>'),
  pumpkin: thing(60, 54, 46, '<ellipse cx="30" cy="50" rx="24" ry="4" fill="#5E3820" opacity=".35"/><path d="M28 14c-1-6 1-9 6-11l3 3c-4 2-4 4-4 8z" fill="#57A06C"/><g fill="#E5792A"><ellipse cx="17" cy="31" rx="15" ry="18"/><ellipse cx="43" cy="31" rx="15" ry="18"/></g><ellipse cx="30" cy="31" rx="15" ry="19" fill="#F28F3B"/><path d="M15 28l7-8 5 8zM33 28l5-8 7 8zM13 35c10 5 24 5 34 0c-3 9-9 12-17 12s-14-3-17-12z" fill="#5A2A12"/>'),
  pumpkinLit: thing(60, 54, 46, '<path d="M15 28l7-8 5 8zM33 28l5-8 7 8zM13 35c10 5 24 5 34 0c-3 9-9 12-17 12s-14-3-17-12z" fill="#FFE27A"/>'),
  bat: thing(44, 22, 34, '<path d="M22 8l-3-5-1 5C12 2 6 2 0 5c5 1 6 5 6 9c4-3 8-2 10 2c3-2 9-2 12 0c2-4 6-5 10-2c0-4 1-8 6-9c-6-3-12-3-18 3l-1-5z" fill="#3A2F4A"/>'),
  cake: thing(60, 56, 48, '<ellipse cx="30" cy="51" rx="27" ry="5" fill="#EAF1EC"/><path d="M8 30h44v18a22 6 0 0 1-44 0z" fill="#F3D2A2"/><path d="M8 30a22 7 0 0 1 44 0v7c-3 5-7 5-9 0c-2 6-8 6-10 1c-3 5-8 5-10 0c-3 4-7 4-9-1c-2 3-5 2-6-1z" fill="#FF9DBB"/><path d="M28 12h4v18h-4z" fill="#79BCEB"/><g transform="translate(37 25) scale(.55)" fill="#E8587F">' + PAW + '</g>'),
  flame: thing(10, 14, 8, '<path d="M5 0C6 4 9 6 9 9.500a4 4 0 0 1-8 0C1 6 4 4 5 0z" fill="#FFB03A"/><path d="M5 6c.5 2 2 2.500 2 4a2 2 0 0 1-4 0c0-1.500 1.500-2 2-4z" fill="#FFF3B0"/>'),
};

/** What a cat wears on a special date, over a head of 100 x 100 (the box starts 24 units above it). */
export const HATS = {
  navidad: doc(0, -24, 100, 60, '<path d="M26 32C28 10 46-10 78-12C70-4 72 6 76 32Z" fill="#D2455F"/><path d="M58 2C68-6 74-10 78-12C70-4 72 6 76 32H66C68 18 66 8 58 2Z" fill="#A8324C"/><circle cx="80" cy="-11" r="7.500" fill="#fff"/><rect x="21" y="25" width="59" height="11" rx="5.500" fill="#fff"/>'),
  brujas: doc(0, -24, 100, 60, '<path d="M30 30C38 14 44-4 60-20C62-8 64 12 72 30Z" fill="#4A3A6A"/><path d="M33 23h36l3 7H30z" fill="#F28F3B"/><ellipse cx="51" cy="31" rx="38" ry="6" fill="#4A3A6A"/>'),
  gato: doc(0, -24, 100, 60, '<path d="M50-16L68 32H32Z" fill="#79BCEB"/><path d="M42 6l17-3 4 11-25 5zM36 22l29-5 3 9-36 6z" fill="#fff" opacity=".75"/><circle cx="50" cy="-16" r="6" fill="#FF9DBB"/>'),
};
