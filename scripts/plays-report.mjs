// How real play compares with the difficulty model: node scripts/plays-report.mjs [BASE] [mode] [from] [to]
// Reads the anonymous totals of GET /api/plays/levels (BASE defaults to $BASE or http://localhost:3000, mode to campaign) and prints
// them per level (`idle`: the clean runs with a gap over two minutes between moves, which the server counts as two minutes) next to what tools/human.mjs predicts for the board in public/levels (expected seconds, worst step, opening step, knots, hard mark),
// then the Spearman correlation between the pace of the players and the expected seconds, and the levels where they disagree most.
// Then GET /api/plays/reasons: for every kind of reasoning, what the model expected it to cost and how much longer than a plain cat
// the players took to find it, the Spearman between the two, and a block per player (anonymous numbers).
// A record whose sig is not the one of today's board is looked up in the packs of the commits of OLD_BOARDS (read with `git show`,
// skipped if git fails), and skipped if it is in none: it was played on a board nobody has any more. The History section (the best
// times phones already had) is always predicted from the first of them: it was played on the boards before the change.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { humanEffort } from '../tools/human.mjs';
import { boardSig } from '../public/js/levels.js';
import { locate, locateCalm, lapLevel } from '../public/js/sequence.js';

const MIN_LEVELS = 8; // fewer levels than this say nothing about a correlation
const LEVELS_URL = new URL('../public/levels/', import.meta.url);
export const OLD_BOARDS = ['16199ce', 'cef7e90', '8c4f502']; // 8c4f502: the packs before the timing experiment replaced levels 121-180 and 331-390
const pack = (file) => JSON.parse(fs.readFileSync(new URL(file, LEVELS_URL), 'utf8'));
const oldPack = (commit) => (file) => JSON.parse(execFileSync('git', ['show', `${commit}:public/levels/${file}`], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }));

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

/** The board of a level number (campaign, calm) or of a sig (daily), as the game builds it, from the packs `pack` reads. */
export function lookup(mode, pack) {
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

/** The same, from the packs of an older commit; nothing is found when git cannot give them. */
export function lookupOld(mode, commit) {
  let found = null;
  return { of: (num, sig) => { try { found ||= lookup(mode, oldPack(commit)); return found.of(num, sig); } catch { return null; } } };
}

/** The board a record was played on: today's, else the one of the first old commit that has it (a sig that is in none gives null). `old(num)` is the board of OLD_BOARDS[0]. */
export function finder(mode) {
  const boards = lookup(mode, pack);
  const before = OLD_BOARDS.map((commit) => lookupOld(mode, commit));
  return { find: (num, sig) => [boards, ...before].map((packs) => packs.of(num, sig)).find((l) => l && boardSig(l) === sig) || null, old: (num) => before[0].of(num) };
}

const fixed = (x, d = 1) => (x == null ? '-' : Number(x).toFixed(d));
const secs = (ms) => (ms == null ? '-' : (ms / 1000).toFixed(1));
const pad = (s, n) => String(s).padStart(n);

function line(cols) { return cols.map(([v, n]) => pad(v, n)).join(' '); }

function printLevels(rows) {
  console.log(line([['level', 6], ['n', 2], ['clean', 5], ['idle', 4], ['pl', 3], ['plays', 5], ['win', 3], ['lost', 4], ['left', 4], ['secs', 6], ['pace', 5], ['hint', 4], ['err', 4], ['1stcat', 6], ['slowest', 11], ['exp s', 5], ['worst', 5], ['open', 5], ['knots', 5], ['hard', 4]]));
  for (const r of rows) {
    const slow = r.slowest ? `${r.slowest.at}c ${secs(r.slowest.ms)}s` : '-';
    console.log(line([[r.label, 6], [r.n, 2], [r.clean, 5], [r.idle ?? '-', 4], [r.players, 3], [r.plays, 5], [r.wins, 3], [r.lost, 4], [r.left, 4], [secs(r.ms), 6], [fixed(r.pace, 2), 5], [fixed(r.hints), 4], [fixed(r.errors), 4], [secs(r.firstCat), 6], [slow, 11], [fixed(r.score, 0), 5], [fixed(r.worst, 2), 5], [fixed(r.opening, 2), 5], [r.knots ?? '-', 5], [r.hard ? '*'.repeat(r.hard) : '', 4]]));
  }
}

function correlation(title, rows) {
  const r = rows.filter((x) => Number.isFinite(x.pace) && Number.isFinite(x.score));
  if (r.length < MIN_LEVELS) { console.log(`${title}: ${r.length} levels with a pace and an expected time; at least ${MIN_LEVELS} are needed for a correlation.`); return; }
  const rho = spearman(r.map((x) => x.pace), r.map((x) => x.score));
  console.log(`${title}: Spearman between pace and expected seconds ${rho == null ? 'undefined (one of them never changes)' : rho.toFixed(3)} over ${r.length} levels.`);
  const { slower, faster } = disagreements(r);
  const show = (x) => `  ${x.label}: pace ${fixed(x.pace, 2)}, expected ${fixed(x.score, 0)} s, ${x.gap > 0 ? '+' : ''}${x.gap} places`;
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
  const { find, old } = finder(mode);
  const predict = (level) => {
    const e = level && humanEffort(level.n, level.regions);
    return e ? { ...e, hard: level.hard || 0 } : {};
  };
  let skipped = 0;
  const live = [];
  for (const t of totals.levels) {
    const level = find(t.num, t.sig);
    if (!level) { skipped++; continue; }
    live.push({ ...t, label: mode === 'daily' ? t.sig.split(':')[0] : String(t.num), ...predict(level) });
  }
  console.log(`${mode}: ${live.length} levels played${skipped ? `, ${skipped} skipped (a board that is in no pack)` : ''}.`);
  if (live.length) printLevels(live);
  console.log('');
  correlation('Live play', live);
  const past = totals.history.map((h) => ({ ...h, label: String(h.num), ...predict(old(h.num)) }));
  if (past.length) {
    console.log('');
    console.log(`History (best times the phones already had, predicted from the boards of ${OLD_BOARDS[0]}): ${past.length} levels, ${past.reduce((s, h) => s + h.players, 0)} times.`);
    correlation('History', past);
  }
  await reasons(base, mode, new Map(live.map((l) => [mode === 'daily' ? l.sig : l.num, l.ms])));
}

/** What each kind of reasoning is, in a few words. */
const GLOSS = {
  'one-colour': 'a colour with one cell left', 'one-line': 'a row or column with one cell left',
  line: 'a colour that fits in one row or column', 'line-one-colour': 'a row or column whose cells are all of one colour',
  'room-colour': 'a cat there would leave a colour without room', 'room-line': 'a cat there would leave a row or column without room',
};
for (const k of [2, 3, 4]) { GLOSS[`set${k}`] = `${k} colours that only fit in ${k} lines`; GLOSS[`sets${k}`] = `${k} lines that only hold ${k} colours`; }
const MIN_KIND = 5; // timed cats a kind needs to count in the correlation

/** The section of the reasonings: a row per kind, the correlation between its price and the extra time, and a block per player. */
export function printReasons(data, ms = new Map()) {
  console.log('');
  const rows = data?.reasons || [];
  if (!rows.length) { console.log('Deductions: no analysed run yet (a run needs its board and, for a drag, an undo or a hint, the cells it changed: records of 1.20 and 1.21 have only some of it).'); return; }
  const part = (b) => (b && b.n ? `${b.n}/${secs(b.wait)}s` : '-');
  const show = (r) => line([[r.kind + (r.first ? ' (1st)' : ''), 17], [fixed(r.price, 2), 5], [secs(r.extra), 6], [secs(r.pause), 6], [r.hinted == null ? '-' : `${Math.round(r.hinted * 100)}%`, 5], [r.n, 4], [r.players, 3], [part(r.x), 10], [part(r.c), 10], [GLOSS[r.kind] || '', 0]]);
  console.log(`Deductions (${data.mode}): for each kind, the price the model expected, the median seconds over a plain cat (extra), the longest pause inside the wait, the share with a hint, timed findings and players, and how many ended in crosses (x) and in cats (c) with their median seconds.`);
  console.log(line([['kind', 17], ['price', 5], ['extra', 6], ['pause', 6], ['hint', 5], ['n', 4], ['pl', 3], ['x n/secs', 10], ['c n/secs', 10], ['what', 0]]));
  rows.forEach((r) => console.log(show(r)));
  const kinds = rows.filter((r) => !r.first && r.n >= MIN_KIND && Number.isFinite(r.extra) && Number.isFinite(r.price));
  if (kinds.length < 3) console.log(`Spearman between price and extra: ${kinds.length} kinds with at least ${MIN_KIND} cats and an extra time; at least 3 are needed.`);
  else {
    const rho = spearman(kinds.map((r) => r.price), kinds.map((r) => r.extra));
    console.log(`Spearman between price and extra: ${rho == null ? 'undefined (one of them never changes)' : rho.toFixed(3)} over ${kinds.length} kinds.`);
    const { slower, faster } = disagreements(kinds.map((r) => ({ label: r.kind, pace: r.extra, score: r.price })));
    const say = (x) => `  ${x.label}: extra ${secs(x.pace)} s, price ${fixed(x.score, 2)}, ${x.gap > 0 ? '+' : ''}${x.gap} places`;
    if (slower.length) console.log(`Costs the players more than the model says:\n${slower.map(say).join('\n')}`);
    if (faster.length) console.log(`Costs the players less than the model says:\n${faster.map(say).join('\n')}`);
  }
  const knotted = (data.levels || []).filter((l) => l.knots.length);
  if (knotted.length) {
    console.log('');
    console.log('Knots by level: the deductions that took longest (median seconds of the finding, by crosses or cat, the price the model expected, the cats already on the board).');
    for (const l of knotted) {
      const name = data.mode === 'daily' ? l.sig.split(':')[0] : String(l.num);
      const total = ms.get(data.mode === 'daily' ? l.sig : l.num);
      console.log(`level ${name}${total == null ? '' : `, ${secs(total)} s`}, ${l.runs} runs:`);
      for (const k of l.knots) console.log(`  ${secs(k.wait)}s ${k.by} ${k.kind} (${fixed(k.price, 2)}) after ${k.cats} cats${k.n > 1 ? `, ${k.n} times` : ''}`);
    }
  }
  for (const p of data.people || []) {
    console.log('');
    console.log(`Player ${p.who}: ${p.runs} runs${p.top == null ? '' : `, up to level ${p.top}`}, ${p.easy == null ? 'no easy time yet (fewer than 5 plain cats)' : `${secs(p.easy)} s for a plain cat`}`);
    for (const r of p.reasons) console.log(`  ${r.kind.padEnd(16)} price ${fixed(r.price, 2)}  extra ${secs(r.extra)} s  wait ${secs(r.wait)} s  hint ${r.hinted == null ? '-' : `${Math.round(r.hinted * 100)}%`}  n ${r.n}`);
  }
}

async function reasons(base, mode, ms) {
  let data = null;
  try {
    const res = await fetch(`${base}/api/plays/reasons?${new URLSearchParams({ mode })}`);
    if (res.ok) data = await res.json();
    else { console.log(`\n${base}/api/plays/reasons answered ${res.status}: the reasonings are not available there.`); return; }
  } catch (e) { console.log(`\nThe reasonings could not be read: ${e.message}`); return; }
  printReasons(data, ms);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base = process.env.BASE || 'http://localhost:3000', mode = 'campaign', from, to] = process.argv.slice(2);
  report(base.replace(/\/$/, ''), mode, from, to).catch((e) => { console.error(e.message); process.exit(1); });
}
