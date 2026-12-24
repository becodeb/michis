// What happens when the things of the house are touched: the secrets.
import { sfx, haptic } from '../audio.js';
import { burst } from '../fx.js';
import { SPINES, doodleAt, inOrder, insist, windows } from './secrets.js';
import { CLOSE, LOCK, SAFE } from './room.js';
import { dials } from '../puzzles.js';
import { depth } from './cat.js';

const BOOKS = ['bookWhite', 'bookYellow', 'bookRed', 'bookBlue']; // from the shortest to the tallest
const NOTES = [0, 4, 7, 12];
const TUNE = [0, 7, 12, 7, 4, 7, 16, 12, 5, 9, 12, 9, 7, 11, 14, 19];
const sway = (deg) => [{ transform: 'none' }, { transform: `rotate(${deg}deg)` }, { transform: `rotate(${-deg * 0.7}deg)` }, { transform: `rotate(${deg * 0.35}deg)` }, { transform: 'none' }];

export function secrets(house) {
  const { stage, things, cats, spots } = house;
  const sleep = (ms) => stage.sleep(ms);
  const T = things;

  // ---- the lamp: out goes the light, and there they are
  house.zone(0, 284, 62, 150, 300, () => {
    sfx.note(house.hush ? 7 : 0);
    house.setHush(!house.hush);
    if (house.hush) house.find('luz');
  });

  // ---- one fish of the wallpaper is not like the others
  let swimming = false;
  house.zone(214, 290, 40, 32, 290, async () => {
    if (swimming) return;
    swimming = true;
    house.find('pez');
    const f = T.fish;
    f.img.style.opacity = 1;
    sfx.note(12); sfx.note(16, 0.12);
    await stage.glide(f.img, 'scale(1.7)', 450, 'cubic-bezier(.3,1.6,.5,1)');
    for (const [x, y] of [[318, 300], [346, 210], [300, 74], [190, 64], [162, 150], [90, 170], [64, 280], [140, 316], [228, 308]]) {
      f.img.style.transform = `scale(${x < f.x ? -1.7 : 1.7}, 1.7)`;
      house.everybody(x, y);
      await f.go(x, y, Math.hypot(x - f.x, y - f.y) * 9, 'ease-in-out');
    }
    await stage.glide(f.img, 'none', 500, 'ease-in-out');
    f.img.style.opacity = '';
    for (const c of cats) if (!c.asleep) c.look(0);
    swimming = false;
  });

  // ---- a mug at the edge of a table, and a cat
  house.pushMug = async (c) => {
    const { mug, spill } = T;
    mug.busy = true;
    await c.up('table'); await c.setPose('sit'); c.turn(-1); c.look(0); await sleep(700); c.look(-1, 0.8); await sleep(500);
    for (let i = 0; i < 3; i++) {
      const paw = c.bat(-92, 260);
      await sleep(180); mug.go(mug.x - 6, 412, 160, 'ease-out');
      await paw; await sleep(250); c.look(0, -0.1); await sleep(i === 2 ? 1000 : 700); c.look(-1, 0.8); await sleep(300);
    }
    c.bat(-98, 220); await sleep(150);
    mug.img.style.transform = 'rotate(-90deg)';
    stage.run(mug.img, [{ transform: 'none' }, { transform: 'rotate(-250deg)' }], 560, 'ease-in');
    await mug.go(248, 418, 130, 'ease-out'); await mug.go(236, 520, 430, 'cubic-bezier(.5,0,.9,.6)', 520);
    sfx.boop();
    if (mug.asked) house.find('taza');
    spill.box.style.opacity = 1;
    for (const o of cats) if (o !== c && !o.asleep && ['sit', 'loaf', 'hang'].includes(o.pose)) { o.lookAt(238, 520); o.face('worried'); o.hop(14); }
    c.look(-0.6, 1); await sleep(1100);
    for (const o of cats) if (o.f === 'worried') o.face('normal');
    c.look(1, -0.6); c.face('blink'); await sleep(1500); c.face('normal'); c.look(0); // it was not me
    sleep(11000).then(async () => {
      await Promise.all([stage.fade(mug.box, 0, 600), stage.fade(spill.box, 0, 600)]);
      mug.img.style.transform = 'none'; mug.at(278, 412, 412);
      await stage.fade(mug.box, 1, 600);
      mug.busy = mug.asked = false;
    });
    await c.down();
  };
  house.zone(262, 384, 42, 34, 500, async () => {
    const { mug } = T;
    stage.run(mug.box, [{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '7deg' }, { rotate: '0deg' }], 420);
    sfx.note(14, 0, 0.4);
    if (mug.asked) return;
    mug.asked = true; // if a cat is already on its way to push it, that one counts
    if (!mug.busy && !await house.fetch(1, ([c]) => house.pushMug(c), () => !spots.table)) mug.asked = false;
  });

  // ---- the books, from the shortest to the tallest
  const read = inOrder(BOOKS);
  let party = false;
  for (const [k, name] of BOOKS.entries()) {
    const b = T[name];
    house.zone(b.x - b.w / 2, 192, b.w + 1, 54, 245, async () => {
      if (party) return;
      const { step, done } = read(name);
      sfx.note(step ? NOTES[step - 1] : NOTES[k] - 5, 0, step ? 0.6 : 0.35);
      stage.run(b.box, [{ translate: '0 0' }, { translate: `0 -${step ? 12 : 4}px` }, { translate: '0 0' }], step ? 420 : 260, 'ease-out');
      if (!done) return;
      party = true;
      house.find('libros');
      await dance();
      party = false;
    });
  }
  async function dance() {
    const spotlights = ['pink', 'blue', 'gold'].map((c) => stage.make(`party ${c}`, house.world));
    for (const s of spotlights) s.style.opacity = 1;
    house.world.classList.add('partying');
    let music = true;
    for (const [i, c] of cats.entries()) dancer(c, i, () => music);
    await Promise.all([
      (async () => { // note by note, on the stage's clock: whoever leaves takes the music along
        for (let i = 0; i < 24; i++) { await sleep(250); sfx.note(TUNE[i % 16], 0, i % 4 ? 0.3 : 0.5); }
      })(),
      ...spotlights.map((s, i) => stage.run(s, [0, 1, 2, 3].map((j) => ({ transform: `translate(${[40, 220, 120, 300][(i + j) % 4]}px,${[520, 640, 470, 700][(i * 2 + j) % 4]}px)` })), 6000, 'ease-in-out')),
    ]);
    music = false;
    house.world.classList.remove('partying');
    await Promise.all(spotlights.map((s) => stage.fade(s, 0, 500)));
    for (const s of spotlights) s.remove();
  }

  /** Each cat joins when it can drop what it was doing, if the music is still on by then. */
  async function dancer(c, i, music) {
    if (c.claimed) return; // busy in a play
    await c.claim();
    if (music()) {
      c.wake();
      if (c.pose === 'curl' || c.pose === 'back') await c.setPose('sit');
      c.look(0);
      c.face('happy');
      for (let j = i; music(); j++) {
        const lean = j % 2 ? 9 : -9;
        await stage.run(c.rock, [{ transform: 'none' }, { transform: `translateY(-14px) rotate(${lean}deg)`, offset: 0.3 }, { transform: 'scale(1.05,.92)', offset: 0.55 }, { transform: `translateY(-8px) rotate(${-lean}deg)`, offset: 0.8 }, { transform: 'none' }], 1000, 'ease-in-out');
      }
      c.face('normal');
    }
    c.release();
  }

  // ---- the moon (or the sun), for who insists
  const ask = insist(3);
  const night = ['dusk', 'night'].includes(house.now.sky);
  let crossing = false;
  house.zone(222, 112, 44, 50, 255, async (e) => {
    const k = ask(e.timeStamp);
    sfx.note(7 + k * 2, 0, 0.4);
    stage.run(T.disc.img, sway(10), 500, 'ease-in-out');
    if (k < 3 || crossing) return;
    crossing = true;
    house.find('cielo');
    const c = night ? T.star : T.cloud;
    house.everybody(300, 150);
    if (night) {
      await sleep(250); sfx.note(19, 0, 0.4); sfx.note(24, 0.12, 0.35);
      c.box.style.opacity = 1;
      await stage.run(c.box, [{ transform: 'translate(-60px,6px) rotate(24deg)' }, { transform: 'translate(130px,92px) rotate(24deg)' }], 1300, 'cubic-bezier(.3,0,.8,1)');
    } else {
      c.box.style.opacity = 1;
      await stage.run(c.box, [{ transform: 'translate(-66px,26px)' }, { transform: 'translate(120px,20px)' }], 9000);
    }
    c.box.style.opacity = 0;
    for (const o of cats) if (!o.asleep) o.look(0);
    crossing = false;
  });

  // ---- the box says FRÁGIL. The third shake is one too many
  const shake = insist(3);
  let outForAWalk = false;
  house.zone(6, 696, 116, 60, 747, async (e) => {
    if (outForAWalk) return;
    const k = shake(e.timeStamp);
    const inside = spots.box;
    sfx.untick();
    for (const b of [T.boxBack, T.boxFront]) stage.run(b.img, sway(3 + k), 420, 'ease-in-out');
    if (inside && inside.spot === 'box') { inside.root.classList.remove('ducked'); inside.say(k < 2 ? '¿Mrr?' : '¡Ocupado!'); }
    if (k < 3 || (inside && (inside.claimed || inside.spot !== 'box'))) return;
    outForAWalk = true;
    house.find('caja');
    if (inside) await inside.claim(); else spots.box = 'busy';
    const { boxOver } = T;
    const show = (on) => {
      for (const b of [T.boxBack, T.boxFront]) b.box.style.opacity = on ? 0 : 1;
      if (inside) inside.root.classList.toggle('here', !on);
      boxOver.box.style.opacity = on ? 1 : 0;
      for (const p of T.boxPaws) p.box.style.opacity = on ? 1 : 0;
    };
    const stroll = async (x, y, ms) => {
      house.everybody(x, y);
      T.boxPaws.forEach((p, i) => { p.go(x + [-34, 34, -18, 18][i], y + [2, 2, 5, 5][i], ms, 'linear', y + (i < 2 ? -1 : 1)); });
      boxOver.box.classList.add('strolling');
      await boxOver.go(x, y, ms, 'linear', y);
      boxOver.box.classList.remove('strolling');
    };
    boxOver.at(64, 746); T.boxPaws.forEach((p, i) => p.at(64 + [-34, 34, -18, 18][i], 746 + [2, 2, 5, 5][i], 746 + (i < 2 ? -1 : 1)));
    show(true); sfx.meow(3);
    await stage.run(boxOver.box, [{ translate: '0 0' }, { translate: '0 -22px' }, { translate: '0 0' }], 420, 'ease-out');
    await stroll(270, 700, 4200); await sleep(900); sfx.meow(5);
    await stage.run(boxOver.img, sway(5), 500); await sleep(500);
    await stroll(64, 746, 4200); await sleep(300);
    show(false);
    if (inside) { inside.release(); inside.face('happy'); inside.say('¡Miau!'); } else delete spots.box;
    outForAWalk = false;
  });

  // ---- something lives under the cushion
  const lift = insist(2, 2500);
  let chase = false;
  house.zone(26, 378, 54, 52, 436, async (e) => {
    if (chase) return;
    stage.run(T.cushion.img, sway(9), 420, 'ease-in-out');
    if (lift(e.timeStamp) < 2) { sfx.untick(); return; }
    chase = true;
    house.find('raton');
    const m = T.mouse;
    m.at(52, 420, 438); m.box.style.opacity = 1; m.img.style.transform = 'none';
    [24, 26, 23, 27].forEach((s, i) => sfx.note(s, i * 0.09, 0.25));
    house.everybody(52, 420);
    const scurry = async (points) => {
      for (const [x, y] of points) {
        m.img.style.transform = x < m.x ? 'scaleX(-1)' : 'none';
        house.everybody(x, y);
        await m.go(x, y, Math.hypot(x - m.x, y - m.y) * 5.2, 'linear', Math.max(y, 482));
      }
    };
    await scurry([[84, 442], [120, 444]]); await sleep(260);
    const run = scurry([[118, 506], [70, 560], [190, 600], [310, 640], [300, 540], [230, 470], [230, 438]]);
    house.fetch(3, async (cs) => {
      await Promise.all(cs.map(async (c, i) => {
        await sleep(i * 160 + 1);
        await c.walk(110 + i * 34, 600 + i * 26, { run: true });
        await c.walk(286 - i * 20, 596 + i * 24, { run: true });
        await c.walk([204, 262, 232][i], [508, 512, 534][i], { run: true });
        await c.setPose('sit'); c.lookAt(230, 420);
      }));
      await sleep(1600); cs[0].say('…', 1500); await sleep(1700);
    }, () => true, 0);
    await run;
    await stage.fade(m.box, 0, 160);
    chase = false;
  });

  // ---- a plant that only blooms for who comes back to it
  const water = insist(3, 4000);
  let bloomed = false;
  house.zone(302, 186, 36, 74, 262, async (e) => {
    const k = water(e.timeStamp);
    sfx.note([0, 4, 7][k - 1], 0, 0.4);
    stage.run(T.leaves.img, sway(6 + k * 2), 600, 'ease-in-out');
    if (bloomed) stage.run(T.flower.img, sway(10), 700, 'ease-in-out');
    if (k < 3 || bloomed) return;
    bloomed = true;
    house.find('planta');
    sfx.note(12, 0.15, 0.5); sfx.note(16, 0.3, 0.4);
    T.flower.img.style.transform = 'none';
    stage.run(T.flower.img, [{ transform: 'scale(0)' }, { transform: 'scale(1.18)', offset: 0.7 }, { transform: 'none' }], 900, 'ease-out');
  });

  // ---- the frame comes closer to be looked at, and its drawings sound: the ones on the spines of the books, in the order of the shelf, are a tune
  const hum = inOrder(Object.values(SPINES));
  const glow = async (x, y) => {
    const g = stage.make('glow');
    g.style.transform = `translate(${x}px,${y}px)`;
    await sleep(20); g.style.opacity = 1; await sleep(420); g.style.opacity = 0; await sleep(300);
    g.remove();
  };
  // close, the picture (116 x 84) is 313 wide around (180, 373)
  const PIC = (92 / 116) * 3.4;
  house.zone(76, 270, 92, 66, 330, () => house.bring(house.frame(), (x, y) => {
    const [px, py] = [(x - 180) / PIC + 58, (y - 373) / PIC + 42];
    if (px < 0 || py < 0 || px > 116 || py > 84) return false;
    const id = doodleAt(house.drawn(), px, py);
    if (!id) return true;
    glow(x, y);
    const { step, done } = hum(id);
    sfx.note(step ? NOTES[step - 1] : -5, 0, step ? 0.6 : 0.3);
    if (done) sleep(700).then(async () => { [12, 16, 19, 24].forEach((s, i) => sfx.note(s, i * 0.11, 0.4)); house.bring(null); await sleep(380); house.look('flores'); });
    return true;
  }));

  // ---- so does the page on the wall
  house.zone(282, 276, 50, 52, 331, () => house.bring(house.page, () => false));

  // ---- the small cupboard: a wheel per drawing, and each number is how many of those there are in the room
  const turn = dials(LOCK.map(([, n]) => n));
  house.zone(171, 282, 42, 46, 331, () => {
    sfx.note(-5, 0, 0.3);
    const box = house.makeSafe();
    box.getBoundingClientRect(); // it starts from the wall
    house.bring(box, (x, y) => {
      const [px, py] = [x - 46, y - 228];
      if (px < 0 || py < 0 || px > SAFE.w || py > SAFE.h) return false;
      const i = Math.floor((px - SAFE.x + 2) / SAFE.c);
      if (house.opened || i < 0 || i >= LOCK.length || py < 40 || py > SAFE.y + SAFE.tall + 6) return true;
      const { at, open } = turn(i);
      const n = box.wheels[i];
      n.textContent = at[i];
      sfx.untick();
      haptic(8);
      stage.run(n, [{ transform: 'translateY(-46px)' }, { transform: 'none' }], 130, 'ease-out');
      if (!open) return true;
      house.openSafe();
      house.look('peces');
      sleep(350).then(async () => {
        [12, 16, 19, 24].forEach((s, j) => sfx.note(s, j * 0.11, 0.45));
        burst(box.getBoundingClientRect(), 40);
        await sleep(2400);
        if (box.classList.contains('near')) house.bring(null);
      });
      return true;
    });
  });

  // ---- the building across the street, at night: its windows are a small board, with the rules of all of them
  const dark = ['dusk', 'night'].includes(house.now.sky);
  let watching = false;
  house.zone(270, 108, 54, 64, 256, () => {
    if (!dark && !house.hush) return;
    sfx.note(-5, 0, 0.3);
    const f = house.makeFacade();
    f.getBoundingClientRect(); // it starts from the window
    house.bring(f, (x, y) => {
      const [c, r] = [Math.floor((x - 46 - CLOSE.x) / CLOSE.c), Math.floor((y - 176 - CLOSE.y) / CLOSE.c)];
      if (c < 0 || c > 3 || r < 0 || r > 3) return x > 46 && x < 46 + CLOSE.w && y > 176 && y < 176 + CLOSE.h;
      if (watching) return true;
      const i = r * 4 + c;
      const on = !house.lit.has(i);
      house.lit[on ? 'add' : 'delete'](i);
      f.panes[i].classList.toggle('lit', on);
      if (!on) { sfx.untick(); return true; }
      const { solved, bad } = windows(house.lit);
      sfx.note(bad.has(i) ? -7 : NOTES[house.lit.size - 1] ?? 0, 0, 0.45);
      // two neighbours that do not get along: their lights tremble
      if (bad.has(i)) for (const k of bad) stage.run(f.panes[k], [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }], 460);
      if (!solved) return true;
      watching = true;
      sleep(450).then(async () => {
        [12, 16, 19, 24].forEach((s, j) => sfx.note(s, j * 0.11, 0.45));
        [...house.lit].sort((a, b) => a - b).forEach((k, j) => stage.run(f.panes[k], [{ transform: 'none' }, { transform: 'translateY(-7px)' }, { transform: 'none' }], 320, 'ease-out', j * 110));
        house.look('colcha');
        await sleep(1700);
        house.lightStreet();
        house.bring(null);
        watching = false;
      });
      return true;
    });
  });

  // ---- the special dates
  const S = house.now.season;
  let festive = false;
  if (S) house.zone(200, S === 'navidad' ? 372 : 460, 56, S === 'navidad' ? 136 : 56, 506, async () => {
    if (festive) return;
    festive = true;
    house.find(S);
    await { navidad: ornament, brujas: bats, gato: candle }[S]();
    festive = false;
  });
  async function ornament() {
    const o = T.ornament;
    [12, 16, 19, 24, 19, 24].forEach((s, i) => sfx.note(s, i * 0.13, 0.35));
    T.lights.box.classList.add('fast');
    stage.run(o.img, sway(22), 900, 'ease-in-out');
    await house.fetch(1, async ([c]) => {
      await c.walk(284, 516, { run: true }); await c.setPose('sit'); c.turn(-1); c.look(-1, -0.2); await sleep(500);
      await c.bat(-104, 240); stage.run(o.img, sway(26), 800, 'ease-in-out'); await sleep(700);
      c.bat(-104, 200); await sleep(160);
      await o.go(242, 524, 380, 'cubic-bezier(.5,0,.9,.6)', 524); sfx.note(24, 0, 0.3);
      stage.run(o.img, [{ transform: 'none' }, { transform: 'rotate(-540deg)' }], 1500, 'ease-out');
      await o.go(150, 560, 1500, 'cubic-bezier(.2,.6,.4,1)', 560);
      c.look(0); c.face('happy'); await sleep(1400); c.face('normal');
    }, () => true, 5000);
    await sleep(2500);
    await stage.fade(o.box, 0, 400); house.hangOrnament(); await stage.fade(o.box, 1, 400);
    T.lights.box.classList.remove('fast');
  }
  async function bats() {
    [0, -1, -5, 7].forEach((s, i) => sfx.note(s, i * 0.16, 0.45));
    T.pumpkinLit.box.style.opacity = 1;
    house.everybody(200, 260);
    await Promise.all(T.bats.map(async (b, i) => {
      await sleep(i * 220 + 1);
      b.at(232, 480, 950); b.box.style.opacity = 1;
      await b.go([120, 300, 180, 60][i], [330, 260, 200, 420][i], 900, 'ease-out');
      await b.go([-60, 440, 420, -60][i], [160, 120, 40, 220][i], 1500, 'ease-in');
      b.box.style.opacity = 0;
    }));
    await sleep(2500);
    await stage.fade(T.pumpkinLit.box, 0, 700);
  }
  async function candle() {
    sfx.win();
    stage.fade(T.flame.box, 0, 200);
    burst(T.cake.box.getBoundingClientRect(), 40);
    for (const c of cats) if (c.pose !== 'walk') { c.wake(); if (c.pose === 'back') c.show('sit'); c.face('happy'); c.hop(); }
    await sleep(2600);
    for (const c of cats) if (c.f === 'happy') c.face('normal');
    await stage.fade(T.flame.box, 1, 600);
  }
}
