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
    if (!res.ok) throw new ApiError((json && json.error) || `HTTP ${res.status}`, { status: res.status });
    if (json === null) throw new ApiError('bad response', { offline: true });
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
export const createGroup = (name) => call('POST', '/api/groups', { token: token(), name });
export const joinGroup = (code) => call('POST', `/api/groups/${encodeURIComponent(code)}/join`, { token: token() });
export const leaveGroup = (code) => call('POST', `/api/groups/${encodeURIComponent(code)}/leave`, { token: token() });
export const getGroup = (code, date) => call('GET', `/api/groups/${encodeURIComponent(code)}?date=${date}`);
export const myGroups = () => call('GET', `/api/players/me/groups?token=${encodeURIComponent(token())}`);

let timer = null;
/** Debounced push of levelsDone, catSkin and the day streak; failures are ignored. */
export function syncProfile() {
  if (!token()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const d = store.get();
    const fields = { levelsDone: Math.max(0, d.progress.next - 1), catSkin: d.skin };
    if (d.streak && d.streak.last) {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
      const age = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d.streak.last}T00:00:00Z`)) / 86400000);
      // a lapsed streak is reported as 0 so the server never sees a date outside its window
      if (age <= 1) { fields.streak = d.streak.cur; fields.streakDate = d.streak.last; } else { fields.streak = 0; fields.streakDate = today; }
    }
    patchMe(fields).catch(() => {});
  }, 1500);
}
