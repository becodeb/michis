// What time and what day it is in the house. Pure: the date comes from outside, so every case can be tested and looked at.

/** The light outside at an hour (0-23). */
export function skyAt(hour) {
  if (hour >= 6 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 18) return 'day';
  if (hour >= 18 && hour < 21) return 'dusk';
  return 'night';
}

/** From midnight to six almost everybody is asleep. */
export const isSmallHours = (hour) => hour >= 0 && hour < 6;

/** The special dates (`date` is YYYY-MM-DD): the tree from December 8 to January 6, Halloween, and the cat day. */
export function seasonOf(date) {
  const [, m, d] = date.split('-').map(Number);
  if ((m === 12 && d >= 8) || (m === 1 && d <= 6)) return 'navidad';
  if (m === 10 && d === 31) return 'brujas';
  if (m === 8 && d === 8) return 'gato';
  return null;
}

const two = (n) => String(n).padStart(2, '0');

/** Everything the house needs to know about now, on the phone's own clock. `?hoy=2026-10-31` and `?hora=23` override it, only to look at it. */
export function moment(now = new Date(), search = '') {
  const q = new URLSearchParams(search);
  const hoy = q.get('hoy');
  const hora = q.get('hora');
  const date = /^\d{4}-\d\d-\d\d$/.test(hoy || '') ? hoy : `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const hour = /^\d{1,2}$/.test(hora || '') && +hora < 24 ? +hora : now.getHours();
  return { date, hour, sky: skyAt(hour), smallHours: isSmallHours(hour), season: seasonOf(date) };
}
