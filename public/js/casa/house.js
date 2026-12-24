// The house: the room, its things and the cats that are home today. createHouse() starts it, `destroy()` leaves nothing behind.
import { Stage } from './stage.js';
import { Cat, SPOT, depth } from './cat.js';
import { director } from './scenes.js';
import { secrets } from './touch.js';
import { BUILDING, SPINES, frameDoc } from './secrets.js';
import { CLOSE, CUSHIONS, GLASS, LOCK, ROOM, SAFE, THINGS, buildingDoc, facadeDoc, litDoc, medalsDoc, pageDoc, roomDoc, safeDoc, safeDoorDoc, safeOnWallDoc, skyDoc, windowDoc } from './room.js';

const VOICES = [0, -3, 2, 5, -5, 3, -2];
// how the cats are found on arrival: where, how, with which face
const MORNING = [['rug', 'sit', 'happy'], ['sofaR', 'curl', 'blink'], ['sill', 'back', 'back'], ['shelf', 'hang', 'normal'], ['box', 'loaf', 'normal'], ['near', 'belly', 'happy'], ['left', 'loaf', 'normal']];
const SMALL_HOURS = [['rug', 'curl', 'blink'], ['sofaR', 'curl', 'blink'], ['sofaL', 'curl', 'blink'], ['shelf', 'hang', 'blink'], ['box', 'loaf', 'blink'], ['near', 'curl', 'blink'], ['sill', 'back', 'back']];
const FLOOR = { rug: [180, 640], near: [262, 722], left: [92, 588] };
const CANVAS = { w: 360, h: 780 };

/**
 * `el` is the box it fills, `cats` the ids of who is home (the chosen one first, wearing `wear`), `medals` the ones won, `now` a moment (when.js),
 * `found` the ids of the secrets known so far, and `onFind(id)` hears about each one, known or not. `looks` are the ids of the looks found so far
 * (looks.js), and `onLook(id)` hears about one found here.
 */
export function createHouse(el, { cats: ids, wear = null, medals, now, found, onFind, looks = [], onLook = () => {} }) {
  const box = el.getBoundingClientRect();
  const scale = Math.min(box.width / CANVAS.w, box.height / CANVAS.h);
  const world = document.createElement('div');
  world.className = `casa-stage sky-${now.sky}`;
  world.style.transform = `translate(${(box.width - CANVAS.w * scale) / 2}px,${(box.height - CANVAS.h * scale) / 2}px) scale(${scale})`;
  el.append(world);
  const stage = new Stage(world, scale);

  const cats = [];
  const things = {};
  const out = (box.width / scale - CANVAS.w) / 2 + 60; // how far to the side nothing is seen any more
  const house = { out, stage, world, cats, things, now, spots: {}, focus: null, hush: false };
  const known = new Set(found);

  // ---- the room and its things. `x, y` is where a thing stands: the middle of its base
  const layer = (cls, svg, { x, y, w, h }, z, parent) => { const i = stage.img(cls, parent, svg, w, h); i.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z}`; return i; };
  const place = (kind, x, y, z = y, { cls = '', parent } = {}) => {
    const { svg, w, h } = typeof kind === 'string' ? THINGS[kind] : kind;
    const t = { w, h, box: stage.make(`thing ${cls}`.trim(), parent) };
    t.box.style.cssText = `width:${w}px;height:${h}px`;
    t.img = stage.img('', t.box, svg, w, h);
    const to = (px, py) => `translate(${(px - w / 2).toFixed(1)}px,${(py - h).toFixed(1)}px)`;
    t.at = (px, py, pz = py) => { t.x = px; t.y = py; t.box.style.transform = to(px, py); t.box.style.zIndex = Math.round(pz); return t; };
    t.go = (px, py, ms, easing, pz) => { t.x = px; t.y = py; if (pz) t.box.style.zIndex = Math.round(pz); return stage.glide(t.box, to(px, py), ms, easing); };
    return t.at(x, y, z);
  };
  const roomPic = layer('room', roomDoc(), ROOM, 0);

  const sky = stage.make('sky');
  sky.style.cssText = `left:${GLASS.x}px;top:${GLASS.y}px;width:${GLASS.w}px;height:${GLASS.h}px`;
  const pane = { x: 0, y: 0, w: GLASS.w, h: GLASS.h };
  layer('', skyDoc(now.sky), pane, 0, sky);
  things.disc = place(['dawn', 'day'].includes(now.sky) ? 'sun' : 'moon', 32, now.sky === 'dawn' ? 62 : 50, 1, { parent: sky });
  things.star = place('star', 26, 20, 2, { cls: 'gone', parent: sky });
  things.cloud = place('cloud', 31, 44, 2, { cls: 'gone', parent: sky });
  const nightSky = stage.make('night-pane', sky);
  layer('', skyDoc('night'), pane, 0, nightSky);
  place('moon', 32, 50, 1, { parent: nightSky });
  // the building across the street, with its lights as they were left tonight (all four, for who has seen them)
  house.lit = new Set(looks.includes('colcha') ? [1, 7, 8, 14] : [BUILDING.first]);
  let street = [];
  house.lightStreet = () => {
    const old = street;
    street = [now.sky === 'dusk' || now.sky === 'night' ? sky : null, nightSky].filter(Boolean).map((p) => layer('', buildingDoc(house.lit), { x: 60, y: 7, w: 48, h: 138 }, 2, p));
    street.forEach((p, i) => p.ready.then(() => old[i]?.remove()));
  };
  house.lightStreet();
  layer('window', windowDoc(), { x: 170, y: 70, w: 190, h: 220 }, 2);
  things.fish = place('fish', 228, 308, 3, { cls: 'odd-fish' });
  if (medals.length) layer('medals', medalsDoc(medals), { x: 14, y: 92, w: 140, h: 48 }, 1);
  things.leaves = place('leaves', 320, 236, 4);
  things.flower = place('flower', 321, 226, 3, { cls: 'flower' });
  things.pot = place('pot', 320, 256, 5);
  let bx = 15;
  for (const b of Object.keys(SPINES)) { things[b] = place(b, bx + THINGS[b].w / 2, 244, 243); bx += THINGS[b].w + 1; }
  [things.cushion] = CUSHIONS.map(([x, y]) => place('cushion', x, y, 436));
  things.mug = place('mug', 278, 412, 412);
  things.spill = place('spill', 238, 520, 481, { cls: 'gone' });
  things.boxBack = place('boxBack', 64, 752, 745);
  things.boxFront = place('boxFront', 64, 752, 748);
  things.boxOver = place('boxOver', 64, 746, 746, { cls: 'gone' });
  things.boxPaws = [0, 1, 2, 3].map((i) => place('boxPaw', 64, 746, 745, { cls: `gone step s${i % 2}` }));
  things.yarn = place('yarn', -out, 700);
  things.moth = place('moth', -out, 300, 900, { cls: 'flap' });
  things.mouse = place('mouse', 52, 420, 435, { cls: 'gone' });
  house.hangOrnament = () => things.ornament.at(248, 468, 507);
  if (now.season === 'navidad') {
    things.tree = place('tree', 226, 512, 505);
    things.lights = place('lights', 226, 512, 506, { cls: 'twinkle' });
    things.ornament = place('ornament', 248, 468, 507);
  } else if (now.season === 'brujas') {
    things.pumpkin = place('pumpkin', 230, 512, 505);
    things.pumpkinLit = place('pumpkinLit', 230, 512, 506, { cls: 'gone' });
    things.bats = [0, 1, 2, 3].map(() => place('bat', 230, 480, 950, { cls: 'gone flap' }));
  } else if (now.season === 'gato') {
    things.cake = place('cake', 230, 514, 505);
    things.flame = place('flame', 230, 480, 506, { cls: 'flicker' });
  }

  // ---- what can be looked at from close, one at a time: `touch(x, y)` gets the touches on it, and one it does not take puts it back
  let near = null;
  const veil = stage.make('veil');
  house.bring = (pic, touch = null) => {
    if (near) { near.pic.classList.remove('near'); near.pic.style.zIndex = near.z; }
    near = pic && { pic, touch, z: pic.style.zIndex };
    if (pic) { pic.classList.add('near'); pic.style.zIndex = 3000; }
    veil.classList.toggle('on', !!pic);
  };
  veil.addEventListener('pointerdown', (e) => {
    const r = world.getBoundingClientRect();
    if (!near?.touch?.((e.clientX - r.left) / scale, (e.clientY - r.top) / scale)) house.bring(null);
  });

  // ---- the frame with the drawings
  let frame = null;
  let garland = looks.includes('flores');
  house.drawn = () => [...known];
  house.frame = () => frame;
  const hangFrame = () => {
    const old = frame;
    const pic = stage.img('frame', world, frameDoc([...known], garland), 92, 66, { over: 2.4, soon: !!old }); // it is also seen from close; a new drawing does not wait for the cats'
    pic.style.zIndex = 5;
    frame = pic;
    return pic.ready.then(() => { old?.remove(); });
  };
  hangFrame();
  house.page = stage.img('page', world, pageDoc(), 32, 33.5, { over: 5 });
  house.page.style.zIndex = 5;

  // ---- the building, close: made the first time somebody looks
  house.facade = null;
  house.makeFacade = () => {
    if (house.facade) return house.facade;
    const wall = house.facade = stage.make('facade');
    wall.style.cssText = `width:${CLOSE.w}px;height:${CLOSE.h}px`;
    stage.img('', wall, facadeDoc(), CLOSE.w, CLOSE.h, { soon: true }).style.cssText = `left:0;top:0;width:${CLOSE.w}px;height:${CLOSE.h}px`;
    const lamp = stage.draw(litDoc(), CLOSE.c, CLOSE.c, true);
    wall.panes = BUILDING.reg.map((_, i) => {
      const w = stage.make('pane', wall, 'img');
      w.alt = '';
      w.style.cssText = `left:${CLOSE.x + (i % 4) * CLOSE.c}px;top:${CLOSE.y + ((i / 4) | 0) * CLOSE.c}px;width:${CLOSE.c}px;height:${CLOSE.c}px`;
      w.classList.toggle('lit', house.lit.has(i));
      lamp.then((url) => { w.src = url; });
      return w;
    });
    return wall;
  };

  // ---- the small cupboard: on the wall, and close, made the first time too
  let onWall = null;
  house.opened = looks.includes('peces');
  const hangSafe = () => {
    const old = onWall;
    const pic = onWall = stage.img('cupboard', world, safeOnWallDoc(house.opened), 32, 34.6, { over: 1.5, soon: !!old });
    pic.style.zIndex = 5;
    pic.ready.then(() => old?.remove());
  };
  hangSafe();
  house.safe = null;
  house.makeSafe = () => {
    if (house.safe) return house.safe;
    const box = house.safe = stage.make('safe');
    const fill = `left:0;top:0;width:${SAFE.w}px;height:${SAFE.h}px`;
    stage.img('', box, safeDoc(), SAFE.w, SAFE.h, { soon: true }).style.cssText = fill;
    const door = stage.make('door', box);
    stage.img('', door, safeDoorDoc(false), SAFE.w, SAFE.h, { soon: true }).style.cssText = fill;
    box.wheels = LOCK.map((_, i) => {
      const w = stage.make('wheel', door);
      w.style.cssText = `left:${SAFE.x + i * SAFE.c + 5}px;top:${SAFE.y + 5}px;width:${SAFE.wheel - 10}px;height:${SAFE.tall - 10}px;line-height:${SAFE.tall - 10}px`;
      const n = stage.make('', w, 'b');
      n.textContent = '0';
      return n;
    });
    box.classList.toggle('open', house.opened);
    return box;
  };
  house.openSafe = () => { house.opened = true; house.safe.classList.add('open'); hangSafe(); };

  /** A secret was found. The house says nothing: there is one more drawing on the wall. */
  house.find = (id) => {
    onFind(id);
    if (known.has(id)) return;
    known.add(id);
    hangFrame().then(() => { if (!near) stage.run(frame, [{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '3deg' }, { rotate: '0deg' }], 700, 'ease-in-out'); });
  };
  /** Something to wear was found. The flowers go on the frame and on the chosen cat; the rest is told at home. */
  house.look = (id) => {
    onLook(id);
    if (id !== 'flores' || garland) return;
    garland = true;
    hangFrame();
    if (cats[0] && !cats[0].hatted) cats[0].dress('flores');
  };

  /** An invisible place to touch. */
  house.zone = (x, y, w, h, z, fn) => {
    const e = stage.make('zone');
    e.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;z-index:${z}`;
    e.addEventListener('pointerdown', fn);
    return e;
  };

  // ---- borrowing cats
  const shuffled = (list) => list.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const resting = () => cats.filter((c) => c.waiting && !c.claimed);
  async function lend(cs, fn) {
    await Promise.all(cs.map((c) => c.claim()));
    await fn(cs);
    house.focus = null;
    for (const c of cs) c.release();
  }
  /** Exactly `n` cats that are free now and fit, or nothing happens (false). */
  house.borrow = async (n, fits, fn) => {
    if (house.hush) return false;
    const cs = shuffled(resting().filter(fits)).slice(0, n);
    if (cs.length < n) return false;
    await lend(cs, fn);
    return true;
  };
  /** Up to `n` cats, also the ones that are up somewhere; it waits up to `patience` ms for the first to be free. False when nobody came. */
  house.fetch = async (n, fn, still = () => true, patience = 9000) => {
    for (let left = patience; ; left -= 400) {
      const free = shuffled(resting()).sort((a, b) => !!a.spot - !!b.spot);
      const cs = free.filter((c, i) => i === 0 || !c.spot).slice(0, n);
      if (cs.length && !house.hush && still()) { await lend(cs, async () => { await Promise.all(cs.map((c) => { c.wake(); return c.down(); })); await fn(cs); }); return true; }
      if (left <= 0) return false;
      await stage.sleep(400);
    }
  };
  house.everybody = (x, y, except = []) => { for (const c of cats) if (!except.includes(c) && ['sit', 'loaf', 'hang'].includes(c.pose)) c.lookAt(x, y); };

  // ---- the dark: every cat stops where it is, and its eyes shine above it
  stage.make('dim'); // the hour, over everything
  stage.make('film'); // the dark, under the eyes
  let lightOn = [];
  house.setHush = (on) => {
    house.hush = on;
    world.classList.toggle('hush', on);
    if (on) for (const c of cats) c.nudge();
    else { for (const r of lightOn) r(); lightOn = []; }
  };
  house.inTheDark = async (c) => {
    await c.attention();
    await stage.sleep(380); // the head settles
    if (!house.hush) return;
    const r0 = world.getBoundingClientRect();
    const at = (e) => { const r = e.getBoundingClientRect(); return [(r.left + r.width / 2 - r0.left) / scale, (r.top + r.height / 2 - r0.top) / scale]; };
    let [[ax, ay], [bx2, by]] = c.marks.map(at);
    let colours = c.eyes;
    if (ax > bx2) { [ax, ay, bx2, by] = [bx2, by, ax, ay]; colours = [...colours].reverse(); } // looking the other way
    const size = Math.hypot(bx2 - ax, by - ay) / 34;
    const eyes = stage.make('eyes');
    eyes.style.transform = `translate(${(ax + bx2) / 2}px,${(ay + by) / 2}px) rotate(${Math.atan2(by - ay, bx2 - ax)}rad) scale(${size.toFixed(3)})`;
    eyes.style.animationDelay = `-${(Math.random() * 5).toFixed(2)}s`;
    eyes.innerHTML = `<svg viewBox="-50 -20 100 40">${[-17, 17].map((x, k) => `<g transform="translate(${x} 0)"><ellipse rx="15" ry="14" fill="${colours[k]}" opacity=".18"/><ellipse rx="8.500" ry="8.500" fill="${colours[k]}"/><ellipse rx="2.600" ry="7.500" fill="#1A1430"/></g>`).join('')}</svg>`;
    const lit = new Promise((r) => { lightOn.push(r); });
    await lit;
    eyes.remove();
    await stage.sleep(300 + Math.random() * 900);
  };

  // ---- who is home
  const plan = now.smallHours ? SMALL_HOURS : MORNING;
  const alone = ids.length === 1;
  const begin = async () => {
    await roomPic.ready;
    el.classList.add('ready');
    await Promise.all(ids.map((id, i) => {
      const c = new Cat(house, id, VOICES[i % VOICES.length]);
      const [where, pose, face] = plan[i % plan.length];
      if (SPOT[where]) c.sitAt(where); else c.put(...FLOOR[where], depth(FLOOR[where][1]));
      cats.push(c);
      return c.appear(pose, face).then(() => { if (face === 'blink') c.nap(); });
    }));
    cats.forEach(async (c, i) => {
      c.blink();
      const hat = now.season && (now.season === 'gato' || i === 0);
      if (hat) c.hat(now.season);
      if (i === 0 && wear && !(hat && wear === 'flores')) c.dress(wear); // one thing on a head at a time
      c.stock();
      if (await c.wait(alone ? 2500 : 1500 + i * 700) && c.f === 'happy') c.face('normal');
      c.live();
    });
    if (!stage.calm) director(house);
  };
  secrets(house);
  begin();

  const onHide = () => stage.hold(document.hidden);
  document.addEventListener('visibilitychange', onHide);
  onHide();

  return {
    house,
    destroy() {
      document.removeEventListener('visibilitychange', onHide);
      stage.destroy();
      world.remove();
    },
  };
}
