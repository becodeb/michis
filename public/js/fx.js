// Particles and small effects. Only transform and opacity are animated.

export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let layer;
function fxLayer() {
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'fx-layer';
    document.body.appendChild(layer);
  }
  return layer;
}

const rand = (a, b) => a + Math.random() * (b - a);
const COLORS = ['#FFC94A', '#F6AECB', '#7DD3C8', '#79BCEB', '#BCA7EE', '#F7B48E'];

function spawn(el, x, y, keyframes, dur, delay = 0) {
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  fxLayer().appendChild(el);
  const a = el.animate(keyframes, { duration: dur, delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
  a.onfinish = () => el.remove();
}

/** Tiny dust puff of dots at a point (viewport coords). */
export function puff(x, y) {
  if (reduced()) return;
  for (let i = 0; i < 4; i++) {
    const d = document.createElement('span');
    d.className = 'dust';
    const ang = (Math.PI * (i + 0.5)) / 4 + Math.PI;
    const dx = Math.cos(ang) * rand(10, 18);
    const dy = -Math.abs(Math.sin(ang)) * rand(4, 9) + 4;
    spawn(d, x, y, [
      { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0.85 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1)`, opacity: 0 },
    ], 420, 110);
  }
}

/** Burst of paws, hearts and yarn-coloured confetti from a rect. */
export function burst(rect, count = 60) {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const kind = i % 5 === 0 ? 'paw' : i % 5 === 1 ? 'heart' : 'conf';
    const el = document.createElement('span');
    el.className = `particle ${kind}`;
    const color = COLORS[(Math.random() * COLORS.length) | 0];
    el.style.color = color;
    if (kind === 'conf') {
      el.style.background = color;
      el.style.width = `${rand(7, 11)}px`;
      el.style.height = `${rand(11, 16)}px`;
    } else {
      el.style.width = el.style.height = `${rand(18, 28)}px`;
      el.innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-${kind}"/></svg>`;
    }
    const x = rect.left + rect.width * rand(0.15, 0.85);
    const y = rect.top + rect.height * rand(0.45, 0.9);
    const dx = rand(-90, 90);
    const up = rand(150, 340);
    const fall = rand(40, 140);
    const rot = rand(-260, 260);
    spawn(el, x, y, [
      { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% - ${up}px)) scale(1) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% - ${up - fall}px)) scale(.9) rotate(${rot}deg)`, opacity: 0 },
    ], rand(1100, 1700), rand(0, 350));
  }
}

// ---- kill streak: every cat a little more epic, the last one (the ace) the most. Only transform and opacity move. ----

/** A soft ring of `color` growing out of a point (viewport coords); `size` is its starting diameter. */
export function ring(x, y, size, color, { grow = 2.4, dur = 560, delay = 0, width = 4 } = {}) {
  if (reduced()) return;
  const el = document.createElement('span');
  el.className = 'streak-ring';
  el.style.width = el.style.height = `${size}px`;
  el.style.borderWidth = `${width}px`;
  el.style.setProperty('--ring', color);
  spawn(el, x, y, [
    { transform: 'translate(-50%,-50%) scale(.55)', opacity: 0.85 },
    { transform: `translate(-50%,-50%) scale(${grow})`, opacity: 0 },
  ], dur, delay);
}

/** `count` paws and hearts floating out of a point, `reach` px at the most. */
export function sparkles(x, y, count, reach = 70, colors = COLORS) {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const kind = i % 3 === 0 ? 'paw' : 'heart';
    const el = document.createElement('span');
    el.className = `particle ${kind}`;
    el.style.color = colors[(Math.random() * colors.length) | 0];
    el.style.width = el.style.height = `${rand(14, 21)}px`;
    el.innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-${kind}"/></svg>`;
    const ang = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
    const d = rand(reach * 0.45, reach);
    const dx = Math.cos(ang) * d;
    const dy = Math.sin(ang) * d - rand(6, 16); // a little lift
    const rot = rand(-50, 50);
    spawn(el, x, y, [
      { transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)', opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7}px)) scale(1) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + 10}px)) scale(.8) rotate(${rot}deg)`, opacity: 0 },
    ], rand(620, 900), rand(0, 90));
  }
}

/** A tiny scale punch on an element: scale 1 -> s -> 1 in `dur` ms. */
export function punch(el, s, dur = 180) {
  if (reduced() || !el.animate) return;
  el.animate([{ transform: 'scale(1)' }, { transform: `scale(${s})`, offset: 0.35 }, { transform: 'scale(1)' }], { duration: dur, easing: 'ease-out' });
}

/** A brief soft glow over a rect (the board at the ace). */
export function glow(rect, radius = 24) {
  if (reduced()) return;
  const el = document.createElement('span');
  el.className = 'streak-glow';
  el.style.width = `${rect.width}px`;
  el.style.height = `${rect.height}px`;
  el.style.borderRadius = `${radius}px`;
  spawn(el, rect.left + rect.width / 2, rect.top + rect.height / 2, [
    { transform: 'translate(-50%,-50%) scale(.96)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.02)', opacity: 1, offset: 0.3 },
    { transform: 'translate(-50%,-50%) scale(1.04)', opacity: 0 },
  ], 900);
}
