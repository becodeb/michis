// localStorage persistence under a versioned key.
import { choose, cleanLooks, discover } from './looks.js';

const KEY = 'michis.v1';

const defaults = () => ({
  progress: { next: 1, best: {} },
  calm: { next: 1 }, // the calm mode's own cursor: the normal progress, the ranking and the server never see it
  medals: [],
  unlocked: [],
  streak: { cur: 0, best: 0, last: null },
  nudge: null,
  boards: {},
  settings: { sound: true, haptics: true, autoX: false, showTimer: true, theme: 'auto', music: false, calm: false },
  skin: 'naranja',
  seen: null, // skin ids the player has already looked at (null = old save: start from the free cat + the one in use)
  daily: {},
  player: null,
  friends: null, // cached { me, friends } for offline
  install: { last: 0, done: false }, // last time the install sheet opened; done once installed
  casa: [], // ids of the secrets found in the cat house (js/casa/secrets.js); this phone only
  looks: cleanLooks(), // what was come across and what is worn (js/looks.js)
  ahead: [], // ids of friends who were ahead of me at the last check (to spot a pass)
});

let data;
try {
  data = { ...defaults(), ...(JSON.parse(localStorage.getItem(KEY)) || {}) };
  data.settings = { ...defaults().settings, ...data.settings };
  data.progress = { ...defaults().progress, ...data.progress };
  data.streak = { ...defaults().streak, ...data.streak };
  data.calm = { ...defaults().calm, ...data.calm };
  data.install = { ...defaults().install, ...data.install };
  if (!Array.isArray(data.seen)) data.seen = [...new Set(['naranja', data.skin])];
  if (!Array.isArray(data.casa)) data.casa = [];
  data.looks = cleanLooks(data.looks);
} catch {
  data = defaults();
  data.seen = ['naranja'];
}

const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* quota or private mode */ }
  listeners.forEach((fn) => fn(data));
}

export const get = () => data;
export const settings = () => data.settings;
export function setSetting(k, v) { data.settings[k] = v; save(); }

// ---- progress: one endless sequence of level numbers ----
export const nextLevel = () => data.progress.next;
export const levelsDone = () => data.progress.next - 1;
export const bestOf = (num) => data.progress.best[num] || null;

// ---- calm mode: its own cursor, never sent anywhere (api.js, friends and the ranking only know the normal progress) ----
export const calmOn = () => !!data.settings.calm;
export const calmNext = () => data.calm.next;
export const calmDone = () => data.calm.next - 1;
/** Records a finished calm level. Only solving the current one advances the cursor. */
export function recordCalm(num) {
  const advanced = num === data.calm.next;
  if (advanced) data.calm.next = num + 1;
  save();
  return { prev: null, advanced };
}

// ---- crowns: a level or a daily solved without hints and without a misplaced cat ----
export const isPerfect = (hints, errors) => !hints && !errors;
/** Does a stored solve ({ ms, hints, errors?, crown? }) have its crown? Before errors were counted the sheet gave it for zero hints: those keep it. */
export const hasCrown = (solve) => !!solve && (solve.crown === undefined ? solve.errors === undefined && solve.hints === 0 : solve.crown);
export const countCrowns = (d) => [...Object.values(d.progress.best), ...Object.values(d.daily)].filter(hasCrown).length;
export const crowns = () => countCrowns(data);
/** The stored solve after a new one: the best time wins, and a crown can be gained on a replay but is never lost. */
export function mergeSolve(prev, ms, hints, errors) {
  const crown = hasCrown(prev) || isPerfect(hints, errors);
  return prev && prev.ms <= ms ? { ...prev, crown } : { ms, hints, errors, crown };
}

/** Records a finished level. Only solving the current level advances `next`. */
export function recordLevel(num, ms, hints, errors = 0) {
  const prev = data.progress.best[num] || null;
  data.progress.best[num] = mergeSolve(prev, ms, hints, errors);
  const advanced = num === data.progress.next;
  if (advanced) data.progress.next = num + 1;
  save();
  return { prev, advanced };
}

export function addMedal(n) { if (!data.medals.includes(n)) { data.medals.push(n); save(); } }
export function addUnlocked(idx) { if (!data.unlocked.includes(idx)) { data.unlocked.push(idx); save(); } }

/** Day streak: days in a row with a solved level or daily. Returns { cur, extended }. */
export function touchStreak(today) {
  const st = data.streak;
  if (st.last === today) return { cur: st.cur, extended: false };
  const day = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
  st.cur = st.last && day(today) - day(st.last) === 1 ? st.cur + 1 : 1;
  st.best = Math.max(st.best, st.cur);
  st.last = today;
  save();
  return { cur: st.cur, extended: true };
}

/** The streak as it stands today: alive when last played today or yesterday. */
export function streakNow(today) {
  const st = data.streak;
  if (!st.last || !st.cur) return { cur: 0, playedToday: false };
  const age = Math.round(Date.parse(`${today}T00:00:00Z`) / 86400000) - Math.round(Date.parse(`${st.last}T00:00:00Z`) / 86400000);
  if (age === 0) return { cur: st.cur, playedToday: true };
  if (age === 1) return { cur: st.cur, playedToday: false };
  return { cur: 0, playedToday: false };
}

/** This week (Monday to Sunday) for the streak strip: which days belong to the streak that is alive, and which one is today. */
export function streakWeek(today) {
  const num = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
  const now = num(today);
  const monday = now - ((now + 3) % 7); // day 0 (1970-01-01) was a Thursday
  const { cur } = streakNow(today);
  const last = cur ? num(data.streak.last) : 0;
  return Array.from({ length: 7 }, (_, k) => {
    const d = monday + k;
    return { played: cur > 0 && d <= last && d > last - cur, today: d === now, future: d > now };
  });
}

/**
 * One-time upgrade of saves from the 200-level campaign: K solved old ids -> next = min(K, campaign) + 1.
 * Skins that were unlocked by finishing old chapters (20 levels each) are kept.
 */
export function migrate(campaignCount, today) {
  if (data.progress.migrated) return;
  const old = data.progress.solved || {};
  const ids = Object.keys(old).filter((k) => /^c\d{3}$/.test(k));
  {
    const K = ids.length;
    if (K) {
      data.progress.next = Math.min(K, campaignCount) + 1;
      for (let k = 1; k <= 9; k++) {
        let all = true;
        for (let i = 1; i <= 20 * k && all; i++) all = !!old[`c${String(i).padStart(3, '0')}`];
        if (all) addUnlockedQuiet(k);
      }
    }
  }
  if (!data.streak.last) {
    // seed the day streak from the daily history of the old version
    const days = Object.keys(data.daily || {}).sort();
    if (days.length) {
      const last = days[days.length - 1];
      const day = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
      let n = 1;
      for (let i = days.length - 1; i > 0 && day(days[i]) - day(days[i - 1]) === 1; i--) n++;
      data.streak = { cur: n, best: n, last };
    }
  }
  delete data.progress.solved;
  data.boards = Object.fromEntries(Object.entries(data.boards).filter(([k]) => !/^c\d{3}$/.test(k)));
  data.progress.migrated = true;
  save();
}
function addUnlockedQuiet(idx) { if (!data.unlocked.includes(idx)) data.unlocked.push(idx); }

export const getBoard = (id) => data.boards[id] || null;
export function putBoard(id, b) { data.boards[id] = b; save(); }
export function dropBoard(id) { delete data.boards[id]; save(); }

export function setSkin(id) { data.skin = id; if (!data.seen.includes(id)) data.seen.push(id); save(); }
export const seenSkins = () => data.seen;
export function markSeen(ids) {
  const add = ids.filter((id) => !data.seen.includes(id));
  if (add.length) { data.seen.push(...add); save(); }
}
export const casaFound = () => data.casa;
export function addCasa(id) { if (!data.casa.includes(id)) { data.casa.push(id); save(); } }
// ---- looks: only what things look like ----
export const looks = () => data.looks;
const setLooks = (next) => { if (next === data.looks) return false; data.looks = next; save(); return true; };
/** Somebody came across a look: true the first time. */
export const findLook = (id) => setLooks(discover(data.looks, id));
export const wearLook = (slot, value) => setLooks(choose(data.looks, slot, value));
/** The next find home has not told yet (null: none); asking for it counts as telling it. */
export function takeNews() {
  const [id = null, ...news] = data.looks.news;
  if (id) setLooks({ ...data.looks, news });
  return id;
}
export function setPlayer(p) { data.player = p; save(); }
export function setFriends(f) { data.friends = f; save(); }
export function setAhead(ids) { data.ahead = ids; save(); }
export function setInstall(p) { data.install = { ...data.install, ...p }; save(); }
export function setNudge(n) { data.nudge = n; save(); }

export function recordDaily(date, ms, hints, errors = 0) {
  data.daily[date] = mergeSolve(data.daily[date], ms, hints, errors);
  save();
}
