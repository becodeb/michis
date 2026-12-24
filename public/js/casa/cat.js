// One cat of the house: a rig of pictures (rig.js) that walks, jumps, sits, sleeps and minds its own business. Only transform and opacity ever change.
import { PAL } from '../art.js';
import { WEAR, wearDoc } from '../wear.js';
import { sfx, haptic } from '../audio.js';
import { EXPRS, headDoc, armDoc, poseDocs } from './rig.js';
import { THINGS, HATS } from './room.js';

// where the head goes in every pose
const HEAD = {
  sit: 'translate(40px,0px) rotate(0deg) scale(1)', back: 'translate(40px,0px) rotate(0deg) scale(1)', loaf: 'translate(20px,60px) rotate(0deg) scale(1)', hang: 'translate(20px,60px) rotate(0deg) scale(1)',
  curl: 'translate(9px,117px) rotate(-9deg) scale(.66)', walk: 'translate(92px,22px) rotate(0deg) scale(.86)', belly: 'translate(96px,180px) rotate(172deg) scale(.8)',
};
const BUBBLE_Y = { sit: 0, back: 0, loaf: 56, hang: 56, curl: 76, belly: 66, walk: 18 };
// the places to climb: x, y, size; and the floor next to each
export const SPOT = { sofaL: [84, 437, 0.47], sofaR: [146, 437, 0.47], shelf: [118, 244, 0.44], sill: [262, 259, 0.42], table: [322, 411, 0.42], box: [64, 726, 0.58] };
const BELOW = { sofaL: [70, 512], sofaR: [160, 512], shelf: [160, 512], sill: [234, 508], table: [254, 518], box: [128, 706] };
const COMFY = ['sofaL', 'sofaR', 'shelf', 'sill'];
const BOX_Z = 746; // between the back and the front of the box
const PURR = [16, 60, 16, 60, 16, 60, 16, 60, 16, 60, 16];
const SQUASH = [{ transform: 'none' }, { transform: 'scale(1.07,.86)' }];

/** How big a cat is on the floor: the nearer, the bigger. */
export const depth = (y) => 0.44 + (Math.max(0, y - 480) / 300) * 0.22;
const rr = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Cat {
  constructor(house, id, voice) {
    const st = house.stage;
    Object.assign(this, { house, st, id, voice, dir: 1, x: 0, y: 0, k: 1, spot: null, asleep: false, claimed: false, waiting: false, pose: null, f: 'normal', poses: {}, faces: {} });
    this.root = st.make('cat', house.world);
    this.shadow = st.make('shadow', this.root);
    this.lift = st.make('lift', this.root);
    this.flip = st.make('flip', this.lift);
    this.rock = st.make('rock', this.flip);
    this.arm = null;
    this.headBox = st.make('headbox', this.rock);
    this.head = st.make('head', this.headBox);
    this.marks = ['eye l', 'eye r'].map((c) => st.make(c, this.head, 'i')); // where the eyes are, for the dark
    this.zz = st.make('zz', this.rock);
    this.zz.innerHTML = '<b>z</b><b>z</b>';
    this.hit = st.make('paw-zone', this.root);
    this.hit.addEventListener('pointerdown', (e) => this.touched(e));
    this.sig = new Promise((r) => { this.sigR = r; });
  }

  // ---- pictures, drawn the first time each one is needed
  picFace(f, soon) {
    if (!this.faces[f]) this.faces[f] = this.st.img('face', this.head, headDoc(this.id, f), 100, 100, { soon, over: 0.72 });
    return this.faces[f].ready;
  }
  picPose(p, soon) {
    if (!this.poses[p]) {
      const box = this.st.make(`pose p-${p}`);
      this.rock.insertBefore(box, this.arm || this.headBox);
      box.ready = Promise.all(poseDocs(this.id, p).map(([cls, svg]) => this.st.img(cls, box, svg, 220, 220, { soon, over: 0.6 }).ready));
      this.poses[p] = box;
    }
    return this.poses[p].ready;
  }
  picArm() {
    if (!this.arm) { this.arm = this.st.img('arm', this.rock, armDoc(this.id), 40, 80, { over: 0.6 }); this.rock.insertBefore(this.arm, this.headBox); }
    return this.arm.ready;
  }

  /** The first appearance: already in place, already in its pose. */
  async appear(pose, face = 'normal') {
    this.show(pose);
    await Promise.all([this.picPose(pose), this.picFace(face)]);
    this.face(face);
    this.root.classList.add('here');
  }
  /** The rest of the pictures it will soon want, in the background: one that is needed before its turn goes first. */
  async stock() {
    await this.picFace('normal');
    for (const f of EXPRS) await this.picFace(f);
    await this.picArm();
    for (const p of ['walk', 'sit', 'curl', 'loaf']) await this.picPose(p);
  }
  /** What the player's cat wears (js/wear.js), in the same box as its head. What is tied at the chin is not seen from behind. */
  async dress(id) {
    this.worn?.remove();
    this.neck = null;
    const i = this.worn = this.st.img('look', this.head, wearDoc(id), 120, 130, { over: 0.72, soon: true });
    if (WEAR[id].chin && !WEAR[id].round) { this.neck = i; i.style.opacity = this.f === 'back' ? 0 : 1; }
    await i.ready;
  }
  async wear(svg) { this.hatted = true; await this.st.img('hat', this.head, svg, 100, 60, { over: 0.72 }).ready; }

  put(x, y, k = depth(y), z = y) { this.x = x; this.y = y; this.k = k; this.root.style.transform = this.tf(x, y, k); this.root.style.zIndex = Math.round(z); }
  tf(x, y, k) { return `translate(${(x - 90).toFixed(1)}px,${(y - 180).toFixed(1)}px) scale(${k.toFixed(3)})`; }
  look(dx, dy = 0) { this.head.style.transform = `translate(${dx * this.dir * 7}px,${dy * 6}px) rotate(${dx * this.dir * 5}deg)`; }
  lookAt(x, y) {
    if (this.asleep || this.pose === 'back' || this.pose === 'belly') return;
    this.look(Math.max(-1, Math.min(1, (x - this.x) / 90)), Math.max(-1, Math.min(1, (y - (this.y - 60)) / 120)));
  }
  face(f) {
    this.f = f;
    this.picFace(f, true);
    if (!this.faces[f].src) { this.faces[f].ready.then(() => { if (this.f === f) this.face(f); }); return; } // until then, the one it had
    for (const k in this.faces) this.faces[k].style.opacity = k === f ? 1 : 0;
    if (this.neck) this.neck.style.opacity = f === 'back' ? 0 : 1;
  }
  async blink() {
    for (;;) {
      await this.st.sleep(rr(1800, 6000));
      if (this.f !== 'normal') continue;
      this.face('blink');
      await this.st.sleep(130);
      if (this.f === 'blink' && !this.asleep) this.face('normal');
    }
  }
  turn(dir) { if (dir === this.dir) return; this.dir = dir; this.flip.style.transform = `scaleX(${dir})`; }

  show(p) {
    this.picPose(p, true);
    for (const k in this.poses) this.poses[k].classList.toggle('on', k === p);
    this.pose = p;
    this.root.dataset.pose = p;
    this.headBox.style.transform = HEAD[p];
    if (p === 'back') this.face('back'); else if (this.f === 'back') this.face('normal');
  }
  /** Pose changes happen inside a squash, and the head travels to its new place: a move, never a cut. */
  async setPose(p) {
    if (p === this.pose) return;
    await this.picPose(p, true);
    this.asleep = false;
    this.zz.style.opacity = 0;
    if (this.arm) this.arm.style.opacity = 0;
    this.head.style.transform = 'none';
    if (this.st.calm) { this.show(p); return; }
    await this.st.run(this.rock, SQUASH, 100, 'ease-in');
    this.show(p);
    await this.st.run(this.rock, [SQUASH[1], { transform: 'scale(.97,1.04)', offset: 0.5 }, { transform: 'none' }], 260, 'ease-out');
  }

  // ---- moving
  async walk(x, y, { run = false, k = depth(y), over = null } = {}) {
    if (this.st.calm) {
      await this.st.run(this.st.clock, [{ opacity: 0 }, { opacity: 0 }], 300);
      this.root.classList.remove('here');
      await this.st.sleep(300);
      this.put(x, y, k, over || y);
      this.root.classList.add('here');
      return;
    }
    const dist = Math.hypot(x - this.x, y - this.y);
    if (dist < 4) return;
    this.turn(x >= this.x ? 1 : -1);
    if (this.pose === 'belly') await this.setPose('loaf');
    await this.setPose('walk');
    this.face(!run && this.f === 'happy' ? 'happy' : 'normal');
    this.root.classList.add(run ? 'running' : 'walking');
    const from = this.root.style.transform;
    const up = y <= this.y;
    this.put(x, y, k, over || (up ? this.y : y));
    await this.st.run(this.root, [{ transform: from }, { transform: this.root.style.transform }], (dist / (run ? 230 : 62)) * 1000, run ? 'cubic-bezier(.3,0,.7,1)' : 'linear');
    this.root.classList.remove('walking', 'running');
    this.root.style.zIndex = Math.round(over || y);
  }
  async jump(x, y, k = depth(y), { z = y, high = 34 } = {}) {
    if (this.st.calm) { await this.walk(x, y, { k, over: z }); return; }
    if (Math.abs(x - this.x) > 3) this.turn(x > this.x ? 1 : -1);
    if (this.pose === 'belly') await this.setPose('loaf');
    await this.setPose('walk');
    const crouch = 'translateY(4px) scale(1.06,.8)';
    await this.st.run(this.rock, [{ transform: 'none' }, { transform: crouch }, { transform: `${crouch} rotate(-2deg)` }], 330, 'ease-out');
    const up = this.y - y;
    const h = (Math.max(0, up) * 0.12 + high) / this.k;
    const ms = 380 + Math.abs(up) * 1.1;
    this.root.classList.add('leaping');
    const from = this.root.style.transform;
    this.put(x, y, k, Math.max(z, this.y, y));
    this.st.run(this.lift, [{ transform: 'none', easing: 'cubic-bezier(.2,.6,.5,1)' }, { transform: `translateY(${-h}px)`, offset: 0.5, easing: 'cubic-bezier(.5,0,.8,.4)' }, { transform: 'none' }], ms);
    this.st.run(this.rock, [{ transform: `rotate(${up > 20 ? -24 : -12}deg)` }, { transform: 'rotate(0deg)', offset: 0.55 }, { transform: `rotate(${up < -20 ? 20 : 9}deg)` }], ms);
    await this.st.run(this.root, [{ transform: from }, { transform: this.root.style.transform }], ms);
    this.root.classList.remove('leaping');
    this.root.style.zIndex = Math.round(z);
    await this.st.run(this.rock, [{ transform: 'scale(1.1,.78)' }, { transform: 'scale(.97,1.05)', offset: 0.55 }, { transform: 'none' }], 300, 'ease-out');
  }
  hop(n = 26) { return this.st.run(this.lift, [{ transform: 'none', easing: 'ease-out' }, { transform: `translateY(${-n}px) scale(.97,1.05)`, easing: 'ease-in' }, { transform: 'scale(1.06,.9)' }, { transform: 'none' }], 460); }
  async doze() { await this.setPose('curl'); this.nap(); }
  nap() { this.face('blink'); this.asleep = true; this.zz.style.opacity = 1; }
  wake() { this.asleep = false; this.zz.style.opacity = 0; if (this.f === 'blink') this.face('normal'); }
  say(t, ms = 1100) {
    this.bub?.remove();
    const b = this.bub = this.st.make('say', this.root);
    b.textContent = t;
    b.style.transform = `translate(-50%,${BUBBLE_Y[this.pose]}px)`;
    this.st.run(b, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], ms).then(() => b.remove());
    if (this.st.calm) b.style.opacity = 1;
  }
  /** A paw goes out and touches something. */
  async bat(reach = -96, ms = 330) {
    await this.picArm();
    if (this.st.calm) { await this.st.sleep(400); return; }
    this.arm.style.opacity = 1;
    this.st.run(this.rock, [{ transform: 'none' }, { transform: 'rotate(5deg)', offset: 0.5 }, { transform: 'none' }], ms * 2);
    await this.st.run(this.arm, [{ transform: 'rotate(0deg)' }, { transform: `rotate(${reach}deg)` }], ms, 'cubic-bezier(.3,0,.2,1.3)');
    this.st.run(this.arm, [{ transform: `rotate(${reach}deg)` }, { transform: 'rotate(0deg)' }], ms, 'ease-in').then(() => { this.arm.style.opacity = 0; });
  }

  // ---- being touched: a tap says hello, a hand that stays gets a purr
  touched(e) {
    e.stopPropagation();
    this.poke();
    if (this.pose === 'walk' || this.petting) return;
    const hold = this.hold = {};
    const end = () => { if (this.hold === hold) this.hold = null; };
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.hit.addEventListener(ev, end, { once: true });
    this.st.sleep(900).then(() => { if (this.hold === hold) this.purr(); });
  }
  async purr() {
    if (this.petting) return;
    this.petting = true;
    const still = this.waiting && !this.claimed; // nobody leaves in the middle of this
    if (still) this.claim();
    this.house.find('mimos');
    const f = this.f;
    if (f === 'normal' || f === 'blink') this.face('happy');
    while (this.hold && this.pose !== 'walk') {
      haptic(PURR);
      this.hearts(2);
      this.st.run(this.rock, [{ transform: 'none' }, { transform: 'scale(1.02,.98)' }, { transform: 'none' }], 700, 'ease-in-out');
      await this.st.sleep(850);
    }
    if (this.f === 'happy') this.face(this.asleep ? 'blink' : 'normal');
    this.petting = false;
    if (still) this.release();
  }
  hearts(n) {
    const { svg, w, h } = THINGS.heart;
    for (let i = 0; i < n; i++) {
      const b = this.st.img('float', this.root, svg, w * 2, h * 2, { soon: true });
      const x = rr(40, 120); const y = BUBBLE_Y[this.pose] + 10;
      b.style.cssText = `width:${w * 2}px;height:${h * 2}px;left:${x}px;top:${y}px`;
      b.ready.then(() => this.st.run(b, [{ opacity: 0, transform: 'translateY(20px) scale(.5)' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(${rr(-24, 24)}px,-70px) scale(1.1)` }], 1500, 'ease-out')).then(() => b.remove());
    }
  }
  async poke() {
    if (this.poking || this.house.hush) return;
    this.poking = true;
    const f = this.f;
    if (this.pose === 'back') {
      this.say('…');
      await this.st.run(this.rock, [{ transform: 'none' }, { transform: 'rotate(3deg)' }, { transform: 'none' }], 400);
    } else if (this.asleep && this.house.now.smallHours) await this.dream();
    else if (this.asleep) {
      this.face('normal');
      this.say('¿Mrr?');
      await this.st.sleep(1300);
      if (this.asleep && !this.petting) this.face('blink');
    } else {
      sfx.meow(this.voice);
      this.face('happy');
      this.say(pick(['¡Miau!', '¡Prrr!', '¡Mrau!', '¡Miu!']));
      if (this.pose === 'belly') this.root.classList.add('tickle'); else this.hop();
      await this.st.sleep(1200);
      this.root.classList.remove('tickle');
      if (this.f === 'happy' && !this.petting) this.face(f === 'happy' ? 'normal' : f);
    }
    this.poking = false;
  }
  /** Deep in the night a touch does not wake it: it shows what it is dreaming of. */
  async dream() {
    const { svg, w, h } = THINGS.dream;
    this.house.find('suenio');
    const b = this.st.img('float', this.root, svg, w * 2, h * 2, { soon: true });
    b.style.cssText = `width:${w * 2}px;height:${h * 2}px;left:64px;top:10px`;
    await b.ready;
    this.st.run(this.rock, [{ transform: 'none' }, { transform: 'rotate(1.5deg)' }, { transform: 'none' }], 500, 'ease-in-out');
    await this.st.run(b, [{ opacity: 0, transform: 'translate(-20px,30px) scale(.5)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, transform: 'translateY(-6px)', offset: 0.85 }, { opacity: 0, transform: 'translateY(-14px)' }], 2600, 'ease-in-out');
    b.remove();
  }

  // ---- turns: the cat's own life, and the house borrowing it for something
  wait(ms) { this.waiting = true; return Promise.race([this.st.sleep(ms), this.sig]).then(() => { this.waiting = false; return !this.claimed && !this.house.hush; }); }
  /** Cuts a wait short. */
  nudge() { const r = this.sigR; if (!this.claimed) this.sig = new Promise((n) => { this.sigR = n; }); r(); }
  claim() { this.claimed = true; const p = new Promise((r) => { this.parked = r; }); this.sigR(); return p; }
  release() { this.claimed = false; this.sig = new Promise((r) => { this.sigR = r; }); this.freeR?.(); }
  async live() {
    for (;;) {
      if (this.claimed) {
        const free = new Promise((r) => { this.freeR = r; });
        this.parked?.();
        await free;
      } else if (this.house.hush) await this.house.inTheDark(this);
      else await this.idle();
    }
  }
  /** Faces forward, awake and out in the open: how the dark finds everybody. */
  async attention() {
    this.root.classList.remove('ducked');
    this.lift.style.transform = 'none';
    if (this.pose === 'back' || this.pose === 'walk') await this.setPose('sit');
    if (this.pose === 'belly') await this.setPose('loaf');
    this.wake();
    this.face('normal');
    this.look(0);
  }

  leaveSpot() { if (this.spot) { delete this.house.spots[this.spot]; this.spot = null; } }
  sitAt(s) { const [x, y, k] = SPOT[s]; this.spot = s; this.house.spots[s] = this; this.put(x, y, k, s === 'box' ? BOX_Z : y); }
  async up(s) {
    this.house.spots[s] = this;
    await this.walk(...BELOW[s]);
    if (s === 'shelf') await this.jump(150, 437, 0.47, { z: 437 });
    this.spot = s;
    const [x, y, k] = SPOT[s];
    await this.jump(x, y, k, { z: s === 'box' ? BOX_Z : y });
  }
  async down() {
    if (!this.spot) return;
    const s = this.spot;
    if (s === 'shelf') await this.jump(150, 437, 0.47, { z: 437 });
    this.root.classList.remove('ducked');
    this.lift.style.transform = 'none';
    await this.jump(...BELOW[s]);
    this.leaveSpot();
  }
  /** A free bit of floor, away from the others and from whatever is going on. */
  free(minD = 66) {
    let best = null;
    const { cats, focus } = this.house;
    for (let i = 0; i < 24; i++) {
      const [x, y] = [rr(46, 314), rr(530, 742)];
      if (x < 150 && y > 670) continue; // the box
      const others = cats.filter((c) => c !== this && !c.spot).map((c) => Math.hypot(c.x - x, (c.y - y) * 1.6));
      const d = Math.min(999, ...others, focus && Math.hypot(focus[0] - x, focus[1] - y) < 125 ? 5 : 999);
      if (!best || d > best[2]) best = [x, y, d];
      if (d > minD * 1.5) break;
    }
    return best.slice(0, 2);
  }

  async rest() { // comfortable where it is
    if (this.spot === 'sill') await this.setPose('back');
    else if (this.spot === 'shelf') { await this.setPose('hang'); if (this.house.now.smallHours || Math.random() < 0.5) this.face('blink'); else this.face('normal'); this.asleep = this.f === 'blink'; } else if (this.spot === 'box' && !this.house.now.smallHours) await this.peek();
    else if (this.spot === 'box') { await this.setPose('loaf'); this.nap(); } else await this.doze();
  }
  async idle() {
    const { spots, now } = this.house;
    let a = Math.random();
    if (this.spot && a < (now.smallHours ? 0.95 : 0.78)) { await this.rest(); await this.wait(rr(9000, 20000)); return; }
    if (now.smallHours && a < 0.92) { await this.doze(); await this.wait(rr(20000, 40000)); return; }
    const empty = COMFY.filter((s) => !spots[s]);
    if (!this.spot && a < 0.1 && empty.length) { await this.up(pick(empty)); await this.rest(); await this.wait(rr(9000, 17000)); return; }
    if (this.spot) { await this.down(); a = 0.3; }
    if (a < 0.46) {
      await this.walk(...this.free());
      await this.setPose('sit');
      this.look(rr(-1, 1), rr(-0.4, 0.4));
      if (await this.wait(rr(2200, 4500))) { this.look(rr(-1, 1), 0); await this.wait(rr(2500, 6000)); }
    } else if (a < 0.6) await this.wash();
    else if (a < 0.7) { await this.setPose('belly'); this.face('happy'); await this.wait(rr(6000, 10000)); } else if (a < 0.84) { await this.setPose('loaf'); await this.wait(rr(7000, 13000)); } else { await this.doze(); await this.wait(rr(12000, 22000)); }
  }
  async wash() {
    await this.setPose('sit');
    await this.picArm();
    this.face('blink');
    this.look(0.7, 0.7);
    if (!this.st.calm) this.arm.style.opacity = 1;
    for (let i = 0; i < 4; i++) await this.st.run(this.arm, [{ transform: 'rotate(-128deg)' }, { transform: 'rotate(-146deg)' }, { transform: 'rotate(-128deg)' }], 420);
    this.arm.style.opacity = 0;
    this.look(0);
    this.face('normal');
    await this.wait(rr(2500, 5000));
  }
  /** Inside the box: down, up, look around. */
  async peek() {
    await this.setPose('loaf');
    for (let i = 0; i < 2; i++) {
      this.look(0);
      this.root.classList.add('ducked');
      await this.st.glide(this.lift, 'translateY(50px)', 420, 'ease-in-out');
      const on = await this.wait(rr(1200, 2200));
      this.root.classList.remove('ducked');
      if (!on) break;
      await this.st.glide(this.lift, 'translateY(0px)', 260, 'cubic-bezier(.3,1.6,.5,1)');
      this.look(rr(-1, 1));
      if (!await this.wait(rr(1500, 2600))) break;
    }
    this.lift.style.transform = 'none';
  }
  get eyes() { const c = PAL[this.id]; return [c.irisL || c.iris || '#FFD98A', c.iris || '#FFD98A']; }
  hat(season) { return this.wear(HATS[season]); }
}
