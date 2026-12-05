// Gallery for the final cat art (gatos.html): all 10 skins on the real tile palette, light and dark,
// the four expressions, and a size ladder. Uses the same catEl/sprites as the game.
import { SKINS, FABRICS, EXPRESSIONS, catEl, setExpr, installSprites } from './art.js';

installSprites();
const STILL = new URLSearchParams(location.search).has('still');
const rnd = (a, b) => a + Math.random() * (b - a);
const NAMES = { normal: 'normal', blink: 'dormido', happy: 'contento', worried: 'preocupado' };

function idle(el) {
  if (STILL) return;
  const blink = () => {
    if (el.dataset.expr === 'normal') {
      setExpr(el, 'blink');
      setTimeout(() => { if (el.dataset.expr === 'blink') setExpr(el, 'normal'); }, 140);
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

function tile(skinId, expr, color, label, size) {
  const wrap = document.createElement('div');
  wrap.className = 'cellw';
  const t = document.createElement('div');
  t.className = 'tile';
  t.style.setProperty('--t', color);
  if (size) { t.style.width = `${size}px`; t.style.height = `${size}px`; }
  const cat = catEl(skinId, expr, 'live');
  cat.addEventListener('pointerdown', () => {
    cat.classList.remove('drop'); void cat.offsetWidth; cat.classList.add('drop');
    setTimeout(() => cat.classList.remove('drop'), 700);
  });
  t.append(cat);
  idle(cat);
  wrap.append(t);
  if (label) { const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; wrap.append(l); }
  return wrap;
}

function section(title, note, ...rows) {
  const sec = document.createElement('section');
  sec.className = 'card';
  sec.innerHTML = `<h2>${title}</h2>${note ? `<p>${note}</p>` : ''}`;
  sec.append(...rows);
  return sec;
}
const row = (cls = '') => { const r = document.createElement('div'); r.className = `row ${cls}`.trim(); return r; };

const app = document.getElementById('app');

const light = row('grid');
SKINS.forEach((s, i) => light.append(tile(s.id, 'normal', FABRICS[i], s.name)));
app.append(section('Claro', 'Los 10 michis, cada uno sobre un color del tablero.', light));

const dark = row('grid darkstrip');
SKINS.forEach((s, i) => dark.append(tile(s.id, 'normal', FABRICS[(i + 4) % FABRICS.length], '')));
app.append(section('Oscuro', 'Mismos michis con los colores del modo oscuro.', dark));

const expr = [];
for (const id of ['naranja', 'smoking', 'copito']) {
  const r = row('exprs');
  EXPRESSIONS.forEach((e, i) => r.append(tile(id, e, FABRICS[(i * 3 + 1) % FABRICS.length], id === 'naranja' ? NAMES[e] : '')));
  expr.push(r);
}
app.append(section('Caras', 'Normal, dormido (parpadeo), contento y preocupado. Tocá un michi para verlo aparecer.', ...expr));

const sizes = row('sizes');
for (const px of [31, 44, 62]) {
  for (const id of ['naranja', 'smoking', 'nube', 'copito']) sizes.append(tile(id, id === 'nube' ? 'worried' : 'normal', FABRICS[px % 7], '', px));
}
app.append(section('Tamaños del tablero', '31 px es una celda de 10×10.', sizes));
