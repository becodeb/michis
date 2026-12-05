// Level packs, chapters, skins unlock rules and the daily index.
import * as store from './storage.js';
import { CHAPTER_NAMES, SKINS } from './art.js';

export const PER_CHAPTER = 20;
export const DAILY_EPOCH = '2026-12-01';

let campaign = [];
let daily = [];
const byId = new Map();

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

export async function loadLevels() {
  let fixture = null;
  const getFixture = async () => fixture || (fixture = (await import('./dev-fixture.js')).default.levels);
  campaign = (await loadPack(new URL('../levels/campaign.json', import.meta.url))) || (await getFixture());
  daily = (await loadPack(new URL('../levels/daily.json', import.meta.url))) || (await getFixture());
  byId.clear();
  daily.forEach((l) => byId.set(l.id, l));
  campaign.forEach((l) => byId.set(l.id, l));
}

export const campaignLevels = () => campaign;
export const dailyLevels = () => daily;
export const levelById = (id) => byId.get(id) || null;
export const levelNumber = (id) => campaign.findIndex((l) => l.id === id) + 1;

export function chapters() {
  const out = [];
  for (let c = 0; c * PER_CHAPTER < campaign.length; c++) {
    const levels = campaign.slice(c * PER_CHAPTER, (c + 1) * PER_CHAPTER);
    out.push({
      index: c,
      name: CHAPTER_NAMES[c] || `Capítulo ${c + 1}`,
      levels,
      start: c * PER_CHAPTER,
      n: levels[0].n,
      skin: SKINS[c + 1] || null,
    });
  }
  return out;
}

export const chapterOf = (idx) => Math.floor(idx / PER_CHAPTER);
export const chapterDone = (c) => {
  const ch = chapters()[c];
  return !!ch && ch.levels.every((l) => store.isSolved(l.id));
};

/** Sequential unlock: a level is open when the previous one is solved. */
export function levelUnlocked(idx) {
  return idx === 0 || (idx < campaign.length && store.isSolved(campaign[idx - 1].id));
}

export function firstUnsolvedIndex() {
  const i = campaign.findIndex((l) => !store.isSolved(l.id));
  return i < 0 ? campaign.length - 1 : i;
}

export const solvedCount = () => campaign.filter((l) => store.isSolved(l.id)).length;

/** Skin k (k >= 1) unlocks with the end of chapter k. */
export function skinUnlocked(skinIdx) {
  return skinIdx === 0 || chapterDone(skinIdx - 1);
}
export const unlockedSkins = () => SKINS.filter((_, i) => skinUnlocked(i));

// ---- daily ----
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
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

export function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
