// Web Audio synth: every sound is generated, no files. Respects the mute setting.

import { settings } from './storage.js';

let ctx = null;
let master = null;
let enabled = true;

export function setEnabled(v) { enabled = !!v; }

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone({ f, f2, dur = 0.1, type = 'sine', vol = 0.3, delay = 0, attack = 0.006 }) {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.03);
}

const jitter = (v) => v * (0.95 + Math.random() * 0.1);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const hz = (base, semis) => base * 2 ** (semis / 12);

export const sfx = {
  stitch() { tone({ f: jitter(1250), f2: jitter(760), dur: 0.05, type: 'triangle', vol: 0.22 }); },
  tick(step = 0) { tone({ f: hz(520, PENTA[Math.min(step, PENTA.length - 1)]), dur: 0.07, vol: 0.2 }); },
  cat() {
    tone({ f: jitter(520), f2: jitter(820), dur: 0.1, type: 'triangle', vol: 0.3 });
    tone({ f: jitter(640), f2: jitter(980), dur: 0.13, type: 'sine', vol: 0.28, delay: 0.1 });
  },
  remove() { tone({ f: 320, f2: 150, dur: 0.09, vol: 0.2 }); },
  boop() { tone({ f: 200, f2: 150, dur: 0.2, vol: 0.2, attack: 0.02 }); },
  button() { tone({ f: 820, dur: 0.03, vol: 0.1, type: 'triangle' }); },
  win() {
    PENTA.slice(0, 7).forEach((s, i) => tone({ f: hz(523.25, s), dur: 0.22, type: 'triangle', vol: 0.26, delay: i * 0.085 }));
    for (let i = 0; i < 6; i++) tone({ f: 2000 + Math.random() * 2200, dur: 0.1, vol: 0.06, delay: 0.5 + i * 0.07 });
  },
  meow() {
    tone({ f: 420, f2: 880, dur: 0.18, type: 'sawtooth', vol: 0.09, attack: 0.03 });
    tone({ f: 440, f2: 900, dur: 0.18, type: 'triangle', vol: 0.26, attack: 0.03 });
    tone({ f: 880, f2: 540, dur: 0.3, type: 'triangle', vol: 0.22, delay: 0.16, attack: 0.02 });
  },
};

export function haptic(pattern) {
  if (settings().haptics && navigator.vibrate) try { navigator.vibrate(pattern); } catch { /* ignore */ }
}
