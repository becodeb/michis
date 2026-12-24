// What everything in the house runs on: one clock that can be paused and thrown away, and pictures that are drawn once.
// Nothing here uses timers: every wait is an animation, so pausing or leaving stops all of it at once. After destroy() no promise
// of the stage ever resolves again, so whatever was going on simply ends where it was waiting.
import { reduced } from '../fx.js';
import { dprCap } from '../bitmaps.js';

const never = new Promise(() => {});

export class Stage {
  /** `scale`: CSS pixels per stage unit. */
  constructor(el, scale) {
    this.el = el;
    this.calm = reduced();
    this.dead = false;
    this.held = false;
    this.anims = new Set();
    this.urls = new Set();
    this.jobs = [];
    this.drawing = false;
    this.density = scale * dprCap();
    this.clock = this.make('clock');
  }

  make(cls, parent = this.el, tag = 'div') {
    const e = document.createElement(tag);
    e.className = cls;
    parent.append(e);
    return e;
  }

  /** Plays an animation; the promise resolves when it ends, and never if the stage goes away first. With reduced motion things do not move, they only take their time. */
  run(e, frames, ms, easing = 'linear', delay = 0) {
    if (this.dead) return never;
    const still = this.calm && e !== this.clock;
    const a = still ? this.clock.animate([{ opacity: 0 }, { opacity: 0 }], Math.min(ms + delay, 300)) : e.animate(frames, { duration: ms, easing, delay, fill: delay ? 'backwards' : 'none' });
    this.anims.add(a);
    if (this.held) a.pause();
    return new Promise((done) => { a.onfinish = () => { this.anims.delete(a); if (!this.dead) done(); }; });
  }

  sleep(ms) { return this.run(this.clock, [{ opacity: 0 }, { opacity: 0 }], ms); }

  /** Moves an element from its transform to `to` and leaves it there as plain style, so finished animations never pile up. */
  glide(e, to, ms, easing) {
    const from = e.style.transform || 'none';
    e.style.transform = to;
    return this.run(e, [{ transform: from }, { transform: to }], ms, easing);
  }
  fade(e, to, ms) {
    const from = getComputedStyle(e).opacity;
    e.style.opacity = to;
    return this.run(e, [{ opacity: from }, { opacity: to }], ms);
  }

  /** An <img> of a picture `w` x `h` units on the stage, drawn once at its real size. `soon` goes before the pictures already waiting. Its `ready` resolves when it can be shown. */
  img(cls, parent, svg, w, h, { soon = false, over = 1 } = {}) {
    const i = this.make(cls, parent, 'img');
    i.alt = '';
    i.draggable = false;
    i.ready = this.draw(svg, w * over, h * over, soon).then((url) => { i.src = url; return i.decode().catch(() => {}); }).then(() => (this.dead ? never : i));
    return i;
  }

  draw(svg, w, h, soon) {
    return new Promise((done) => {
      this.jobs[soon ? 'unshift' : 'push']({ svg, w: Math.max(2, Math.round(w * this.density)), h: Math.max(2, Math.round(h * this.density)), done });
      this.drawAll();
    });
  }
  async drawAll() {
    if (this.drawing) return;
    this.drawing = true;
    while (this.jobs.length && !this.dead) {
      const { svg, w, h, done } = this.jobs.shift();
      const src = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${w}" height="${h}" `)], { type: 'image/svg+xml' }));
      const im = new Image();
      im.src = src;
      await im.decode().catch(() => {});
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(src);
      const blob = await new Promise((r) => { cv.toBlob(r, 'image/png'); });
      if (this.dead || !blob) continue;
      const url = URL.createObjectURL(blob);
      this.urls.add(url);
      done(url);
    }
    this.drawing = false;
  }

  hold(on) {
    this.held = on;
    this.el.classList.toggle('held', on); // the CSS loops
    for (const a of this.anims) { if (on) a.pause(); else a.play(); }
  }

  destroy() {
    this.dead = true;
    this.jobs = [];
    for (const a of this.anims) { a.onfinish = null; a.cancel(); }
    this.anims.clear();
    for (const u of this.urls) URL.revokeObjectURL(u);
    this.urls.clear();
  }
}
