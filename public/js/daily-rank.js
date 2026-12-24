// Today's "Desafío del día" among me and my friends: ranking and text, pure functions (no DOM), shared by the daily win
// sheet, the home button and the friends screen (their render is js/daily-rank-view.js). Only players with a time today count.

/** m:ss, as the rest of the game shows a time. */
export const mss = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * The players with a time today, best first: by ms, then fewer hints; equal ms and hints share a position (1, 1, 3).
 * `me` is { id, name, catSkin, daily? } (the server's copy of me); `meDaily` is my time from the local store and always wins
 * over a stale server time (it falls back to the server's when this device has none). `friends` is the server list.
 */
export function rankToday(me, friends, meDaily = null) {
  const colour = (p) => (p.nameColor ? { nameColor: p.nameColor } : {});
  const list = [];
  const mine = meDaily || (me && me.daily) || null;
  if (me && mine) list.push({ id: me.id, name: me.name, catSkin: me.catSkin, ms: mine.ms, hints: mine.hints || 0, isMe: true, ...colour(me) });
  for (const f of friends || []) if (f && f.daily && f.daily.ms > 0) list.push({ id: f.id, name: f.name, catSkin: f.catSkin, ms: f.daily.ms, hints: f.daily.hints || 0, isMe: false, ...colour(f) });
  list.sort((a, b) => a.ms - b.ms || a.hints - b.hints || (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0));
  let pos = 0;
  return list.map((r, i) => {
    if (i === 0 || r.ms !== list[i - 1].ms || r.hints !== list[i - 1].hints) pos = i + 1;
    return { ...r, pos };
  });
}

/** The win-sheet headline, or null when I have no time. */
export function headline(rows) {
  const me = rows.find((r) => r.isMe);
  if (!me) return null;
  if (rows.length === 1) return 'Sos el primero en jugar hoy';
  if (me.pos === 1) return '¡Vas primero hoy!';
  return `Vas ${me.pos}.º de ${rows.length} · ${rows[0].name} hizo ${mss(rows[0].ms)}`;
}

/** The second line of the home button: { text, invite } or null when there is nothing to say. */
export function homeLine(rows) {
  const me = rows.find((r) => r.isMe);
  if (me) return me.pos === 1 ? { text: 'Vas primero hoy', invite: false } : { text: `Gana ${rows[0].name} · ${mss(rows[0].ms)}`, invite: false };
  const lead = rows.find((r) => !r.isMe);
  return lead ? { text: `${lead.name} hizo ${mss(lead.ms)} · ¿le ganás?`, invite: true } : null;
}

/** The rows to show: the top `max`, plus my row after them when I am further down. */
export function visibleRows(rows, max = 3) {
  const top = rows.slice(0, max);
  const me = rows.find((r) => r.isMe);
  return me && !top.includes(me) ? [...top, me] : top;
}

/** The friend I just passed: the one right above my previous position who is now behind me (names or null). */
export function beatenBy(before, after) {
  const now = after.find((r) => r.isMe);
  if (!now) return null;
  const was = before.find((r) => r.isMe);
  const above = before.filter((r) => !r.isMe && (!was || r.pos < was.pos));
  const behind = above.filter((r) => { const a = after.find((x) => x.id === r.id); return a && a.pos > now.pos; });
  if (!behind.length) return null;
  return behind.reduce((best, r) => (r.pos > best.pos ? r : best)).name;
}

/** The cached friends answer only counts for the day it was fetched for (a cache from yesterday has yesterday's times). */
export const cacheFor = (cached, date) => (cached && cached.date === date && Array.isArray(cached.friends) ? cached : null);
