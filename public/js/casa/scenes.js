// The little plays the house puts on by itself, borrowing cats that were doing nothing.
import { depth } from './cat.js';

const rr = (a, b) => a + Math.random() * (b - a);
const onFloor = (c) => !c.spot;

export function scenes(house) {
  const { stage, things, cats, spots, out } = house;
  const { yarn, moth } = things;
  const sleep = (ms) => stage.sleep(ms);

  async function roll(x, y, ms) {
    const r0 = yarn.r || 0;
    yarn.r = r0 + ((x - yarn.x) / 12.5) * 57.3;
    const ease = 'cubic-bezier(.2,.6,.4,1)';
    yarn.img.style.transform = `rotate(${yarn.r}deg)`;
    stage.run(yarn.img, [{ transform: `rotate(${r0}deg)` }, { transform: `rotate(${yarn.r}deg)` }], ms, ease);
    await yarn.go(x, y, ms, ease, y);
  }

  return {
    ovillo: () => house.borrow(1, onFloor, async ([c]) => {
      yarn.at(-out, 700);
      const first = roll(250, 706, 1900);
      house.everybody(200, 700, [c]);
      await sleep(350);
      await Promise.all([first, c.walk(188, 710, { run: true })]);
      await c.jump(222, 712, depth(712), { high: 30 });
      const second = roll(118, 660, 1300);
      await sleep(220);
      await Promise.all([second, c.walk(166, 666, { run: true })]);
      await c.setPose('sit'); c.turn(-1); c.look(-1, 1);
      await c.bat(-70); roll(92, 664, 700); await sleep(500);
      await c.bat(-78, 240); await roll(-out, 690, 1600);
      c.look(0); c.face('happy'); await sleep(1200); c.face('normal');
    }),
    taza: () => (spots.table || things.mug.busy ? false : house.borrow(1, onFloor, ([c]) => house.pushMug(c))),
    pared: () => house.borrow(3, onFloor, async ([a, b, d]) => { // three cats looking at a wall. Nobody knows what they see
      house.focus = [226, 512];
      await a.walk(230, 490); await a.setPose('back'); await sleep(1500);
      const next = (async () => { await b.walk(186, 514); await b.setPose('back'); })();
      await sleep(1700);
      await Promise.all([next, (async () => { await d.walk(268, 518); await d.setPose('back'); })()]);
      await sleep(2600); b.say('…', 1600); await sleep(2800);
    }),
    pila: () => house.borrow(4, onFloor, async ([a, b, c, d]) => {
      house.focus = [180, 650];
      await Promise.all([[a, 142, 640], [b, 212, 642], [c, 176, 662]].map(async ([k, x, y], i) => { await sleep(i * 500 + 1); await k.walk(x, y); await k.doze(); }));
      await d.walk(268, 640); await d.jump(180, 606, depth(640), { z: 663, high: 40 });
      for (const k of [a, b, c]) stage.run(k.rock, [{ transform: 'none' }, { transform: 'scale(1.05,.9)' }, { transform: 'none' }], 350);
      c.face('normal'); await sleep(700); await d.doze(); c.face('blink'); await sleep(9000);
      await d.jump(278, 610);
    }),
    encima: () => house.borrow(2, onFloor, async ([a, b]) => {
      house.focus = a.asleep ? [a.x, a.y] : [180, 640];
      if (!a.asleep) { await a.walk(180, 640); await a.doze(); await sleep(900); }
      const s = a.x > 180 ? -1 : 1;
      await b.walk(Math.max(80, Math.min(280, a.x)) - 74 * s, a.y);
      await b.jump(a.x, a.y - 40, depth(a.y), { z: a.y + 2, high: 22 });
      a.wake(); a.face('worried');
      stage.run(a.rock, [{ transform: 'none' }, { transform: 'scale(1.09,.78)' }, { transform: 'scale(1.04,.92)' }], 300);
      a.say('¡Eh!'); await b.setPose('sit'); b.look(0); await sleep(1900);
      await b.jump(a.x + 76 * s, a.y + 4); a.face('normal'); a.lookAt(b.x, b.y); await sleep(900);
      const away = b.walk(...b.free());
      await a.doze(); await away;
    }),
    caja: () => (spots.box ? false : house.borrow(1, onFloor, async ([c]) => { await c.up('box'); await c.peek(); })),
    loco: () => house.borrow(1, onFloor, async ([c]) => { // three in the morning, any time of the day
      const right = 360 + out;
      await c.setPose('walk'); await sleep(500);
      const dash = async (x, y) => { house.everybody(x, y, [c]); await c.walk(x, y, { run: true }); };
      await dash(right, 600); await sleep(500); c.put(right, 690);
      await dash(-out, 690); await sleep(350); c.put(-out, 560);
      await dash(right, 575); await sleep(900); c.put(right, 640);
      await c.walk(300, 640); await c.setPose('sit'); c.look(0); c.say('…', 1500); await sleep(1300);
    }),
    polilla: () => house.borrow(1, onFloor, async ([c]) => {
      moth.at(-out, 420, 900);
      await c.setPose('sit');
      for (const [x, y] of [[70, 520], [130, 470], [190, 540], [240, 500], [200, 560]]) { house.everybody(x, y); await moth.go(x, y, rr(900, 1200), 'ease-in-out'); }
      const side = moth.x > c.x ? 1 : -1;
      c.turn(side);
      const flown = moth.go(300, 470, 700, 'ease-out');
      await c.jump(c.x + 34 * side, c.y, c.k, { high: 74 });
      await flown; await c.setPose('sit'); house.everybody(300, 470);
      await moth.go(360 + out, 380, 1800, 'ease-in'); c.look(0); await sleep(500);
    }),
  };
}

/** Puts the plays on one after another, in a different order every time, with quiet in between. */
export async function director(house) {
  const all = scenes(house);
  let bag = [];
  await house.stage.sleep(3500);
  for (;;) {
    if (!bag.length) bag = Object.keys(all).sort(() => Math.random() - 0.5);
    const name = bag.pop();
    const played = !house.hush && !house.now.smallHours && await all[name]() !== false;
    await house.stage.sleep(played ? rr(3500, 9000) : 700);
  }
}
