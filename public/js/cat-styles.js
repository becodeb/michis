// Gallery of the final cat art (gatos.html): all 10 skins on light and dark tiles, the four expressions, and sizes.
// It only uses the game's own art module, so what you see here is exactly what ships.
import { FABRICS } from './palette.js';
import { SKINS, EXPRESSIONS, catEl, setExpr, installSprites } from './art.js';

installSprites();
const STILL = new URLSearchParams(location.search).has('still');
const rnd = (a, b) => a + Math.random() * (b - a);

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

function tile(id, expr, color, label, size) {
  const cat = catEl(id, expr, 'live');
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
  idle(cat);
  wrap.append(t);
  if (label) { const l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; wrap.append(l); }
  return wrap;
}

const row = (cls = '', ...kids) => { const r = document.createElement('div'); r.className = `row ${cls}`.trim(); r.append(...kids); return r; };
const h3 = (t) => { const e = document.createElement('h3'); e.textContent = t; return e; };
const NAMES = { normal: 'normal', blink: 'dormido', happy: 'contento', worried: 'preocupado' };

const light = row('grid', ...SKINS.map((s, i) => tile(s.id, 'normal', FABRICS[i % FABRICS.length], s.name, 0)));
const dark = row('grid darkstrip', ...SKINS.map((s, i) => tile(s.id, 'normal', FABRICS[(i + 4) % FABRICS.length], '', 0)));
const faces = row('exprs', ...EXPRESSIONS.map((e, i) => tile('naranja', e, FABRICS[(i * 3 + 1) % FABRICS.length], NAMES[e], 0)));
const faces2 = row('exprs', ...EXPRESSIONS.map((e, i) => tile('smoking', e, FABRICS[(i * 3 + 2) % FABRICS.length], '', 0)));
const faces3 = row('exprs', ...EXPRESSIONS.map((e, i) => tile('tricolor', e, FABRICS[(i * 3 + 5) % FABRICS.length], '', 0)));
const sizes = row('sizes');
for (const px of [31, 48, 80]) {
  for (const [id, e] of [['naranja', 'normal'], ['smoking', 'normal'], ['copito', 'worried']]) sizes.append(tile(id, e, FABRICS[(px + id.length) % 10], '', px));
}

const sec = document.createElement('section');
sec.className = 'card';
sec.append(h3('Claro'), light, h3('Oscuro'), dark, h3('Caras'), faces, faces2, faces3, h3('Tamaños (31 / 48 / 80 px)'), sizes);
document.getElementById('app').append(sec);
