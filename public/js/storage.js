// localStorage persistence under a versioned key.

const KEY = 'michis.v1';

const defaults = () => ({
  progress: { solved: {} },
  boards: {},
  settings: { sound: true, haptics: true, autoX: false, showTimer: true, theme: 'auto' },
  skin: 'naranja',
  daily: {},
  player: null,
  groups: null,
});

let data;
try {
  data = { ...defaults(), ...(JSON.parse(localStorage.getItem(KEY)) || {}) };
  data.settings = { ...defaults().settings, ...data.settings };
} catch {
  data = defaults();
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

export const solvedMap = () => data.progress.solved;
export const isSolved = (id) => !!data.progress.solved[id];
export function markSolved(id, ms, hints) {
  const prev = data.progress.solved[id];
  const better = !prev || ms < prev.ms;
  data.progress.solved[id] = { ms: better ? ms : prev.ms, hints: better ? hints : Math.min(prev.hints, hints) };
  save();
  return prev || null;
}

export const getBoard = (id) => data.boards[id] || null;
export function putBoard(id, b) { data.boards[id] = b; save(); }
export function dropBoard(id) { delete data.boards[id]; save(); }

export function setSkin(id) { data.skin = id; save(); }
export function setPlayer(p) { data.player = p; save(); }
export function setGroups(g) { data.groups = g; save(); }

export function recordDaily(date, ms, hints) {
  const prev = data.daily[date];
  data.daily[date] = prev && prev.ms <= ms ? prev : { ms, hints };
  save();
}

/** Consecutive days with a finished daily, ending today (or yesterday if today is pending). */
export function streak(today) {
  const dayMs = 86400000;
  const toMs = (d) => Date.parse(`${d}T00:00:00Z`);
  const fmt = (t) => new Date(t).toISOString().slice(0, 10);
  let t = toMs(today);
  if (!data.daily[fmt(t)]) t -= dayMs;
  let n = 0;
  while (data.daily[fmt(t)]) { n++; t -= dayMs; }
  return n;
}
