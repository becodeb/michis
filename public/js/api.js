// API calls with a timeout and graceful offline errors.
import * as store from './storage.js';

const TIMEOUT = 8000;

export class ApiError extends Error {
  constructor(message, { offline = false, status = 0 } = {}) {
    super(message);
    this.offline = offline;
    this.status = status;
  }
}

async function call(method, path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    let json = null;
    try { json = await res.json(); } catch { /* empty body */ }
    // an error page instead of our JSON means a proxy answered for a server that is down
    if (json === null || res.status >= 500) throw new ApiError('server down', { offline: true, status: res.status });
    if (!res.ok) throw new ApiError(json.error || `HTTP ${res.status}`, { status: res.status });
    return json;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('offline', { offline: true });
  } finally {
    clearTimeout(timer);
  }
}

const token = () => store.get().player && store.get().player.token;

export const createPlayer = (name) => call('POST', '/api/players', { name });
export const patchMe = (fields) => call('PATCH', '/api/players/me', { token: token(), ...fields });
export const postDaily = (date, ms, hints) => call('POST', '/api/daily', { token: token(), date, ms, hints });
export const getFriends = (date) => call('GET', `/api/friends?token=${encodeURIComponent(token())}&date=${date}`);
export const addFriend = (invite) => call('POST', '/api/friends', { token: token(), invite });
export const removeFriend = (id) => call('POST', `/api/friends/${encodeURIComponent(id)}/remove`, { token: token() });

const dayNo = (date) => Date.parse(`${date}T00:00:00Z`) / 86400000;
const todayBA = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());

const sent = new Set();
/** Re-sends recent daily times, in case the server was down when they were set (it keeps the best and takes +-2 days). */
function syncDailies() {
  for (const [date, r] of Object.entries(store.get().daily)) {
    const key = `${date}:${r.ms}`;
    if (sent.has(key) || Math.abs(dayNo(date) - dayNo(todayBA())) > 2) continue;
    postDaily(date, r.ms, Math.min(r.hints || 0, 20)).then(() => sent.add(key)).catch(() => {});
  }
}

let timer = null;
/** Debounced push of levelsDone, catSkin, the colour of the name (once there is a choice), the day streak and recent daily times; failures wait for the next sync. */
export function syncProfile() {
  if (!token()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const d = store.get();
    const fields = { levelsDone: Math.max(0, d.progress.next - 1), catSkin: d.skin };
    if (d.streak && d.streak.last) {
      const today = todayBA();
      const age = dayNo(today) - dayNo(d.streak.last);
      // a lapsed streak is reported as 0 so the server never sees a date outside its window
      if (age <= 1) { fields.streak = d.streak.cur; fields.streakDate = d.streak.last; } else { fields.streak = 0; fields.streakDate = today; }
    }
    if (d.looks.found.includes('color')) fields.nameColor = d.looks.name;
    patchMe(fields).catch(() => {});
    syncDailies();
  }, 1500);
}
