// Progression rules: skins by milestones, medals, next target and what a solve changes.
import * as store from './storage.js';
import { SKINS } from './art.js';
import { todayStr } from './levels.js';

/** Levels solved needed for skin k of SKINS (naranja is free). Not sorted: cats added later sit at the end of the list. */
export const SKIN_AT = [0, 4, 10, 20, 35, 60, 100, 150, 250, 400, 200, 300, 350, 500];
/** Positions in SKINS in the order the cats wake up: what the collection and the next target follow. */
export const SKIN_ORDER = SKIN_AT.map((_, i) => i).sort((a, b) => SKIN_AT[a] - SKIN_AT[b]);
const MEDALS = [50, 100, 200, 300, 500, 750, 1000];

export const isMedalLevel = (n) => MEDALS.includes(n) || (n > 1000 && n % 500 === 0);
export const isTenth = (n) => n % 10 === 0;
export const nextMedalAfter = (done) => MEDALS.find((m) => m > done) || (Math.floor(done / 500) + 1) * 500;

/** What the bars and the collection count from: the levels of the mode being played (the two modes keep their own cursor). */
export const solvedCount = () => (store.calmOn() ? store.calmDone() : store.levelsDone());
/** The most levels either mode has solved: cats and medals are earned in one and kept in the other. */
export const bestDone = () => Math.max(store.levelsDone(), store.calmDone());
export const skinUnlocked = (i) => i === 0 || store.get().unlocked.includes(i) || bestDone() >= SKIN_AT[i];
export const unlockedSkins = () => SKINS.filter((_, i) => skinUnlocked(i));

/** Unlocked cats the player has not looked at yet (the "Nuevo" marks). */
export const unseenSkins = () => unlockedSkins().filter((s) => !store.seenSkins().includes(s.id));

/** What the progress bar on home aims at: the next skin, then (when all are awake) the next medal. */
export function nextTarget() {
  const done = solvedCount();
  const k = SKIN_ORDER.findIndex((i) => !skinUnlocked(i));
  if (k > 0) {
    const i = SKIN_ORDER[k];
    const from = SKIN_AT[SKIN_ORDER[k - 1]];
    // a cat the other mode already woke is skipped above, and this one is still asleep in both, so at least one level is missing
    return { kind: 'skin', skin: SKINS[i], remaining: Math.max(1, SKIN_AT[i] - done), ratio: Math.min(1, Math.max(0, (done - from) / (SKIN_AT[i] - from))) };
  }
  const to = nextMedalAfter(done);
  const from = to > 1000 ? to - 500 : [0, ...MEDALS].filter((m) => m <= done).pop();
  return { kind: 'medal', medal: to, remaining: to - done, ratio: Math.min(1, Math.max(0, (done - from) / (to - from))) };
}

/** Records a finished level (called once per solve) and reports everything the win sheet shows. */
export function recordSolve(num, ms, hints, errors = 0, calm = false) {
  const before = calm ? store.calmDone() : store.levelsDone();
  const other = calm ? store.levelsDone() : store.calmDone();
  const { prev, advanced } = calm ? store.recordCalm(num) : store.recordLevel(num, ms, hints, errors);
  const out = { prev, advanced, newSkin: null, milestone: null };
  if (advanced) {
    // a cat or a medal the other mode already gave is not news again
    SKIN_AT.forEach((t, i) => { if (i > 0 && t === num && other < t) out.newSkin = SKINS[i]; });
    if (isMedalLevel(num) && !store.get().medals.includes(num)) { store.addMedal(num); out.milestone = 'medal'; } else if (isTenth(num)) out.milestone = 'tenth';
  }
  out.streak = store.touchStreak(todayStr());
  out.before = before;
  return out;
}
