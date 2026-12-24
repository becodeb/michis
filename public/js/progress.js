// Progression rules: skins by milestones, medals, next target and what a solve changes.
import * as store from './storage.js';
import { SKINS } from './art.js';
import { todayStr } from './levels.js';

/** Levels solved needed for skin k (naranja is free). */
export const SKIN_AT = [0, 4, 10, 20, 35, 60, 100, 150, 250, 400];
const MEDALS = [50, 100, 200, 300, 500, 750, 1000];

export const isMedalLevel = (n) => MEDALS.includes(n) || (n > 1000 && n % 500 === 0);
export const isTenth = (n) => n % 10 === 0;
export const nextMedalAfter = (done) => MEDALS.find((m) => m > done) || (Math.floor(done / 500) + 1) * 500;

export const solvedCount = () => store.levelsDone();
export const skinUnlocked = (i) => i === 0 || store.get().unlocked.includes(i) || solvedCount() >= SKIN_AT[i];
export const unlockedSkins = () => SKINS.filter((_, i) => skinUnlocked(i));

/** Unlocked cats the player has not looked at yet (the "Nuevo" marks). */
export const unseenSkins = () => unlockedSkins().filter((s) => !store.seenSkins().includes(s.id));

/** What the progress bar on home aims at: the next skin, then (after 400) the next medal. */
export function nextTarget() {
  const done = solvedCount();
  for (let i = 1; i < SKIN_AT.length; i++) {
    if (done < SKIN_AT[i]) {
      const from = SKIN_AT[i - 1];
      return { kind: 'skin', skin: SKINS[i], remaining: SKIN_AT[i] - done, ratio: (done - from) / (SKIN_AT[i] - from) };
    }
  }
  const to = nextMedalAfter(done);
  const from = to > 1000 ? to - 500 : [0, ...MEDALS].filter((m) => m <= done).pop();
  return { kind: 'medal', medal: to, remaining: to - done, ratio: (done - from) / (to - from) };
}

/** Records a finished level (called once per solve) and reports everything the win sheet shows. */
export function recordSolve(num, ms, hints, errors = 0) {
  const before = solvedCount();
  const { prev, advanced } = store.recordLevel(num, ms, hints, errors);
  const out = { prev, advanced, newSkin: null, milestone: null };
  if (advanced) {
    SKIN_AT.forEach((t, i) => { if (i > 0 && t === num) out.newSkin = SKINS[i]; });
    if (isMedalLevel(num)) { store.addMedal(num); out.milestone = 'medal'; } else if (isTenth(num)) out.milestone = 'tenth';
  }
  out.streak = store.touchStreak(todayStr());
  out.before = before;
  return out;
}
