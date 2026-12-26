// How real play compares with the difficulty model: node scripts/plays-report.mjs [BASE] [mode] [from] [to]
// Reads the anonymous totals of GET /api/plays/levels (BASE defaults to $BASE or http://localhost:3000, mode to campaign) and prints
// them per level next to what tools/human.mjs predicts for the board in public/levels (score, worst step, opening step, hard mark),
// then the Spearman correlation between the pace of the players and the score, and the levels where they disagree most.
// Levels whose sig is not the one of today's board are skipped: their plays were of another board.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { humanEffort } from '../tools/human.mjs';
import { boardSig } from '../public/js/levels.js';
import { locate, locateCalm, lapLevel } from '../public/js/sequence.js';

const MIN_LEVELS = 8; // fewer levels than this say nothing about a correlation
const LEVELS_URL = new URL('../public/levels/', import.meta.url);
const pack = (file) => JSON.parse(fs.readFileSync(new URL(file, LEVELS_URL), 'utf8'));

/** Average ranks (1 = smallest), ties share the mean of their places. */
export function ranks(xs) {
  const order = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(xs.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

/** Spearman's rho of two equally long lists (null when one of them never changes, or there are fewer than 2 pairs). */
export function spearman(xs, ys) {
  if (xs.length !== ys.length || xs.length < 2) return null;
  const a = ranks(xs);
  const b = ranks(ys);
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let ab = 0; let aa = 0; let bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : null;
}

/** Rows with a `pace` and a `score`: the ones that are much slower than the model says, and much faster (by how many places they differ, at least a sixth of the levels and 2). */
export function disagreements(rows, count = 5) {
  const r = rows.filter((x) => Number.isFinite(x.pace) && Number.isFinite(x.score));
  const rp = ranks(r.map((x) => x.pace));
  const rs = ranks(r.map((x) => x.score));
  const least = Math.max(2, Math.ceil(r.length / 6));
  const gap = r.map((x, i) => ({ ...x, gap: Math.round(rp[i] - rs[i]) }));
  return {
    slower: gap.filter((x) => x.gap >= least).sort((a, b) => b.gap - a.gap).slice(0, count),
    faster: gap.filter((x) => -x.gap >= least).sort((a, b) => a.gap - b.gap).slice(0, count),
  };
}

/** The board of a level number (campaign, calm) or of a sig (daily), as the game builds it. */
function lookup(mode) {
  if (mode === 'daily') {
    const bySig = new Map(pack('daily.json').levels.map((l) => [boardSig(l), l]));
    return { of: (num, sig) => bySig.get(sig) || null };
  }
  if (mode === 'calm') {
    const calm = pack('calm.json').levels;
    return { of: (num) => { const { index, lap } = locateCalm(num, calm.length); return lapLevel(calm[index], lap); } };
  }
  const counts = { campaign: 0, endless: 0, endlessChunk: 250, ...pack('index.json') };
  const campaign = pack('campaign.json').levels;
  const chunks = new Map();
  return {
    of: (num) => {
      const loc = locate(num, counts);
      if (loc.pack === 'campaign') return campaign[loc.index];
      if (!chunks.has(loc.chunk)) chunks.set(loc.chunk, pack(`endless-${loc.chunk}.json`).levels);
      return lapLevel(chunks.get(loc.chunk)[loc.index], loc.lap);
    },
  };
}

const fixed = (x, d = 1) => (x == null ? '-' : Number(x).toFixed(d));
const secs = (ms) => (ms == null ? '-' : (ms / 1000).toFixed(1));
const pad = (s, n) => String(s).padStart(n);

function line(cols) { return cols.map(([v, n]) => pad(v, n)).join(' '); }

function printLevels(rows) {
  console.log(line([['level', 6], ['n', 2], ['clean', 5], ['pl', 3], ['plays', 5], ['win', 3], ['lost', 4], ['left', 4], ['secs', 6], ['pace', 5], ['hint', 4], ['err', 4], ['1stcat', 6], ['slowest', 11], ['score', 5], ['worst', 5], ['open', 5], ['hard', 4]]));
  for (const r of rows) {
    const slow = r.slowest ? `${r.slowest.at}c ${secs(r.slowest.ms)}s` : '-';
    console.log(line([[r.label, 6], [r.n, 2], [r.clean, 5], [r.players, 3], [r.plays, 5], [r.wins, 3], [r.lost, 4], [r.left, 4], [secs(r.ms), 6], [fixed(r.pace, 2), 5], [fixed(r.hints), 4], [fixed(r.errors), 4], [secs(r.firstCat), 6], [slow, 11], [fixed(r.score, 2), 5], [fixed(r.worst, 2), 5], [fixed(r.opening, 2), 5], [r.hard ? '*'.repeat(r.hard) : '', 4]]));
  }
}

function correlation(title, rows) {
  const r = rows.filter((x) => Number.isFinite(x.pace) && Number.isFinite(x.score));
  if (r.length < MIN_LEVELS) { console.log(`${title}: ${r.length} levels with a pace and a prediction; at least ${MIN_LEVELS} are needed for a correlation.`); return; }
  const rho = spearman(r.map((x) => x.pace), r.map((x) => x.score));
  console.log(`${title}: Spearman between pace and score ${rho == null ? 'undefined (one of them never changes)' : rho.toFixed(3)} over ${r.length} levels.`);
  const { slower, faster } = disagreements(r);
  const show = (x) => `  ${x.label}: pace ${fixed(x.pace, 2)}, score ${fixed(x.score, 2)}, ${x.gap > 0 ? '+' : ''}${x.gap} places`;
  if (slower.length) console.log(`Much slower than predicted:\n${slower.map(show).join('\n')}`);
  if (faster.length) console.log(`Much faster than predicted:\n${faster.map(show).join('\n')}`);
}

export async function report(base, mode = 'campaign', from, to) {
  const query = new URLSearchParams({ mode });
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  const res = await fetch(`${base}/api/plays/levels?${query}`);
  if (!res.ok) throw new Error(`${base}/api/plays/levels answered ${res.status}`);
  const totals = await res.json();
  const boards = lookup(mode);
  const predict = (level) => {
    const e = level && humanEffort(level.n, level.regions);
    return e ? { ...e, hard: level.hard || 0 } : {};
  };
  let skipped = 0;
  const live = [];
  for (const t of totals.levels) {
    const level = boards.of(t.num, t.sig);
    if (!level || boardSig(level) !== t.sig) { skipped++; continue; }
    live.push({ ...t, label: mode === 'daily' ? t.sig.split(':')[0] : String(t.num), ...predict(level) });
  }
  console.log(`${mode}: ${live.length} levels played${skipped ? `, ${skipped} skipped (a board that is not today's)` : ''}.`);
  if (live.length) printLevels(live);
  console.log('');
  correlation('Live play', live);
  const past = totals.history.map((h) => ({ ...h, label: String(h.num), ...predict(boards.of(h.num)) }));
  if (past.length) {
    console.log('');
    console.log(`History (best times the phones already had): ${past.length} levels, ${past.reduce((s, h) => s + h.players, 0)} times.`);
    correlation('History', past);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base = process.env.BASE || 'http://localhost:3000', mode = 'campaign', from, to] = process.argv.slice(2);
  report(base.replace(/\/$/, ''), mode, from, to).catch((e) => { console.error(e.message); process.exit(1); });
}
