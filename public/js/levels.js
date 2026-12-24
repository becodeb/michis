// Level packs: the numbered sequence (campaign, then endless laps) and the daily challenge.
import { locate, locateCalm, lapLevel } from './sequence.js';

export const DAILY_EPOCH = '2026-12-01';

const URLS = {
  index: new URL('../levels/index.json', import.meta.url),
  campaign: new URL('../levels/campaign.json', import.meta.url),
  daily: new URL('../levels/daily.json', import.meta.url),
  chunk: (i) => new URL(`../levels/endless-${i}.json`, import.meta.url),
  calm: new URL('../levels/calm.json', import.meta.url),
};

let counts = { campaign: 0, endless: 0, endlessChunk: 250 };
let campaign = [];
let daily = [];
const chunks = new Map();
let fixture = null;

async function loadPack(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    if (!json.levels || !json.levels.length) throw new Error('empty');
    return json.levels;
  } catch {
    return null;
  }
}

const getFixture = async () => fixture || (fixture = (await import('./dev-fixture.js')).default.levels);

export async function loadLevels() {
  // the three files are independent: ask for them together (index.html preloads the same URLs)
  const [index, camp, day] = await Promise.all([
    fetch(URLS.index).then((res) => (res.ok ? res.json() : null)).catch(() => null), // offline without a cached index: fall back below
    loadPack(URLS.campaign),
    loadPack(URLS.daily),
  ]);
  if (index) counts = { ...counts, ...index };
  campaign = camp || (await getFixture());
  daily = day || (await getFixture());
  if (!counts.campaign || counts.campaign > campaign.length) counts = { ...counts, campaign: campaign.length, endless: counts.endless || 0 };
}

/** A short signature of a board (its id and a hash of its regions): a saved game is only loaded for the board it was played on. */
export function boardSig(level) {
  let x = 2166136261;
  for (let i = 0; i < level.regions.length; i++) x = Math.imul(x ^ level.regions.charCodeAt(i), 16777619);
  return `${level.id || ''}:${(x >>> 0).toString(36)}`;
}
/** Endless boards were regenerated once (T37): a saved game of one without a signature belongs to an older board. */
export const isEndless = (level) => /^e\d/.test(level.id || '');

export const campaignCount = () => counts.campaign;
export const dailyLevels = () => daily;

async function chunk(i) {
  if (!chunks.has(i)) {
    const pack = await loadPack(URLS.chunk(i));
    if (!pack) throw new Error('endless pack unavailable');
    chunks.set(i, pack);
  }
  return chunks.get(i);
}

/** The board for level number `num` (1, 2, 3, ...). Same number, same board for everyone. */
export async function levelByNumber(num) {
  if (!counts.endless && num > counts.campaign) {
    // no endless pack available: wrap around the campaign so the game never runs out
    const lap = Math.floor((num - 1) / counts.campaign);
    return { ...lapLevel(campaign[(num - 1) % counts.campaign], lap), num };
  }
  const loc = locate(num, counts);
  if (loc.pack === 'campaign') return { ...campaign[loc.index], num };
  const pack = await chunk(loc.chunk);
  return { ...lapLevel(pack[loc.index], loc.lap), num };
}

/** Board size of a level number without loading its pack when it is not cached yet (best effort). */
export function sizeHint(num) {
  const loc = locate(num, counts);
  if (loc.pack === 'campaign') return campaign[loc.index]?.n;
  return chunks.get(loc.chunk)?.[loc.index]?.n;
}

// ---- calm mode: its own pack, loaded the first time it is played (never by a player who keeps it off) ----
let calmPack = null;

/** The board of calm level `num`: the pack up to its last level, then its last stages again, turned or mirrored. Throws offline without the pack. */
export async function calmLevel(num) {
  if (!calmPack) {
    calmPack = await loadPack(URLS.calm); // a failure is not kept: the next try asks again
    if (!calmPack) throw new Error('calm pack unavailable');
  }
  const { index, lap } = locateCalm(num, calmPack.length);
  return { ...lapLevel(calmPack[index], lap), num };
}

/** Board size of a calm level without loading the pack when it is not there yet (best effort). */
export function calmSizeHint(num) {
  if (!calmPack) return undefined;
  const { index } = locateCalm(num, calmPack.length);
  return calmPack[index]?.n;
}

// ---- daily ----
/** Today's date (YYYY-MM-DD) in Buenos Aires. Argentina is UTC-3 all year, so no time zone database is needed: building an
 *  Intl formatter for a named zone cost ~100 ms of the start on a phone. */
export function todayStr(now = Date.now()) {
  return new Date(now - 3 * 3600 * 1000).toISOString().slice(0, 10);
}
export function dailyIndex(date = todayStr()) {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${DAILY_EPOCH}T00:00:00Z`)) / 86400000);
  const len = daily.length || 1;
  return ((days % len) + len) % len;
}
export const dailyLevel = (date = todayStr()) => daily[dailyIndex(date)];
export const shortDate = (date) => { const [, m, d] = date.split('-'); return `${+d}/${+m}`; };
export function longDate(date) {
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00Z`));
}

/** How the level was solved, in words (the shared text, screen readers): the hints asked for and the cats misplaced. */
export function solveLine(hints, errors) {
  const h = hints === 1 ? 'una pista' : `${hints} pistas`;
  const e = errors === 1 ? 'un error' : `${errors} errores`;
  if (!hints) return errors ? `Sin pistas, con ${e}.` : 'Sin pistas ni errores.';
  return errors ? `Con ${h} y ${e}.` : `Con ${h}, sin errores.`;
}

export function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
