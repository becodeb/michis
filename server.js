// Michis server: static files + small JSON API. Zero dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isNameColour } from './public/js/looks.js';
import { validPlay, summarizePlays, summarizeReasons, inRange, buildBestIndex, bestOf, validBestQuery, MODES } from './plays.mjs';
import { reasonsOf, WHY_VERSION } from './tools/reasons.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(process.env.PUBLIC_DIR || path.join(ROOT, 'public'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const RATE_PER_MIN = Number(process.env.RATE_PER_MIN || 60);
const RATE_BURST = Number(process.env.RATE_BURST || 30);

const MAX_BODY = 4096;
const MAX_PERF_DIAG = 60 * 1024; // a /diag run (kind: 'diag') may be this big
const MAX_PERF_BODY = 20 * 1024; // field telemetry from the phones (public/js/telemetry.js keeps its reports under 16 KB)
const PERF_FILE = path.join(DATA_DIR, 'perf.jsonl');
const PERF_OLD = path.join(DATA_DIR, 'perf.1.jsonl');
const PERF_ROTATE = Number(process.env.PERF_ROTATE_BYTES || 2 * 1024 * 1024);
const PERF_LIMIT = Number(process.env.PERF_LIMIT || 30); // reports per IP per PERF_WINDOW_MS
const PERF_WINDOW_MS = Number(process.env.PERF_WINDOW_MS || 600000);
const PERF_KEY = process.env.PERF_KEY || '';
const MAX_PLAYS_BODY = 48 * 1024; // one run: a level played move by move (public/js/plays.js caps it at 600 moves and 3000 cells in drags, undos and hints)
const PLAYS_FILE = path.join(DATA_DIR, 'plays.jsonl');
const PLAYS_OLD = path.join(DATA_DIR, 'plays.1.jsonl');
const PLAYS_ROTATE = Number(process.env.PLAYS_ROTATE_BYTES || 8 * 1024 * 1024);
const PLAYS_LIMIT = Number(process.env.PLAYS_LIMIT || 120); // runs per IP per PLAYS_WINDOW_MS, apart from the perf reports' own limit
const PLAYS_WINDOW_MS = Number(process.env.PLAYS_WINDOW_MS || 600000);
const PLAYS_CACHE_MS = process.env.PLAYS_CACHE_MS === undefined ? 60000 : Number(process.env.PLAYS_CACHE_MS);
const MAX_FRIENDS = 200;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ---------- persistence ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
let db = { players: {}, groups: {} };
try {
  const loaded = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  db = { players: loaded.players || {}, groups: loaded.groups || {}, friendsMigrated: !!loaded.friendsMigrated };
} catch (e) {
  if (e.code !== 'ENOENT') console.error('could not read db, starting empty:', e.message);
}
const byHash = new Map();
const byInvite = new Map();
for (const p of Object.values(db.players)) byHash.set(p.tokenHash, p.id);

let saveTimer = null;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    try { saveNow(); } catch (e) { console.error('save failed:', e.message); }
  }, 300);
}

// ---------- helpers ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
});
const todayBA = () => dateFmt.format(new Date());
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);
const isDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
};

function cleanName(raw) {
  if (typeof raw !== 'string') throw new HttpError(400, 'name must be a string');
  const name = raw.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 1 || name.length > 16) throw new HttpError(400, 'name must be 1-16 characters');
  return name;
}

function intIn(v, min, max, field) {
  if (!Number.isInteger(v) || v < min || v > max) throw new HttpError(400, `${field} must be an integer ${min}-${max}`);
  return v;
}

function playerFromToken(token) {
  if (typeof token !== 'string' || token.length < 8 || token.length > 128) throw new HttpError(401, 'invalid token');
  const id = byHash.get(sha256(token));
  if (!id) throw new HttpError(401, 'invalid token');
  return db.players[id];
}

// Every player has a private 8-char invite code, created lazily; it is only ever shown to its owner.
function inviteOf(p) {
  if (!p.invite) {
    for (;;) {
      let code = '';
      for (const b of crypto.randomBytes(8)) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
      if (!byInvite.has(code)) { p.invite = code; break; }
    }
    byInvite.set(p.invite, p.id);
    scheduleSave();
  }
  return p.invite;
}
for (const p of Object.values(db.players)) if (p.invite) byInvite.set(p.invite, p.id);

function makeFriends(a, b) {
  for (const [x, y] of [[a, b], [b, a]]) {
    x.friends = x.friends || [];
    if (!x.friends.includes(y.id)) x.friends.push(y.id);
  }
}
// Migration, run once (flagged so removed friends do not come back): everyone who shares a legacy group
// becomes mutual friends. Groups stay in the db, unused.
if (!db.friendsMigrated) {
  for (const g of Object.values(db.groups)) {
    const ms = (g.members || []).map((id) => db.players[id]).filter(Boolean);
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) makeFriends(ms[i], ms[j]);
  }
  db.friendsMigrated = true;
  scheduleSave();
}

// The streak is reported by the client (days in a row with a solved level or daily); it only
// counts while its last day is today or yesterday in Buenos Aires.
function streakOf(player, today) {
  if (!player.streakDate || !player.streak) return 0;
  const age = dayNumber(today) - dayNumber(player.streakDate);
  return age === 0 || age === 1 ? player.streak : 0;
}

const publicPlayer = (p, today) => ({
  id: p.id, name: p.name, catSkin: p.catSkin, levelsDone: p.levelsDone, streak: streakOf(p, today),
  ...(isNameColour(p.nameColor) ? { nameColor: p.nameColor } : {}), // only for who chose one
});

// ---------- field telemetry ----------
// POST /api/perf appends one anonymous report per line to perf.jsonl (rotated to perf.1.jsonl, one old file kept).
// GET /api/perf (latest N) and /api/perf/summary need the x-perf-key header to equal PERF_KEY; without PERF_KEY they are 404.
// GET /api/perf/phones?days=7&version=1.24.0 is public (owner 2026-12-27): the same totals per kind of phone, with no ids, countries or reports.
/** At most `limit` hits per IP in a sliding window of `windowMs`. */
function limiter(limit, windowMs) {
  const hitsOf = new Map();
  setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [ip, hits] of hitsOf) if (!hits.length || hits[hits.length - 1] < cutoff) hitsOf.delete(ip);
  }, 60000).unref();
  return (ip) => {
    const now = Date.now();
    const hits = (hitsOf.get(ip) || []).filter((t) => now - t < windowMs);
    if (hits.length >= limit) { hitsOf.set(ip, hits); return false; }
    hits.push(now);
    hitsOf.set(ip, hits);
    return true;
  };
}
const perfAllow = limiter(PERF_LIMIT, PERF_WINDOW_MS);
const playsAllow = limiter(PLAYS_LIMIT, PLAYS_WINDOW_MS);

const clientIp = (req) => String(req.headers['cf-connecting-ip'] || '').trim() || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';

function perfKeyOk(req) {
  if (!PERF_KEY) throw new HttpError(404, 'not found');
  const got = String(req.headers['x-perf-key'] || '');
  const a = crypto.createHash('sha256').update(got).digest();
  const b = crypto.createHash('sha256').update(PERF_KEY).digest();
  if (!crypto.timingSafeEqual(a, b)) throw new HttpError(401, 'bad key');
}

function recordPerf(body, req) {
  if (body.kind !== undefined && body.kind !== 'diag') throw new HttpError(400, 'unknown kind');
  if (body.v !== 1) throw new HttpError(400, 'unsupported report version');
  if (typeof body.iid !== 'string' || !/^[a-z0-9]{6,40}$/i.test(body.iid)) throw new HttpError(400, 'invalid iid');
  for (const k of ['device', 'level']) if (!body[k] || typeof body[k] !== 'object' || Array.isArray(body[k])) throw new HttpError(400, `${k} must be an object`);
  const country = String(req.headers['cf-ipcountry'] || '').slice(0, 2).toUpperCase();
  const line = JSON.stringify({ ...body, at: Date.now(), country: /^[A-Z]{2}$/.test(country) ? country : undefined }) + '\n';
  try {
    if (fs.existsSync(PERF_FILE) && fs.statSync(PERF_FILE).size + line.length > PERF_ROTATE) fs.renameSync(PERF_FILE, PERF_OLD);
    fs.appendFileSync(PERF_FILE, line);
  } catch (e) { console.error('perf write failed:', e.message); throw new HttpError(500, 'could not store'); }
}

function readPerf(limit, keep = null) {
  const out = [];
  for (const f of [PERF_FILE, PERF_OLD]) { // newest first: the current file, then the old one
    let text = '';
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const lines = text.split('\n');
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i--) {
      if (!lines[i]) continue;
      try { const r = JSON.parse(lines[i]); if (!keep || keep(r)) out.push(r); } catch { /* a torn line */ }
    }
    if (out.length >= limit) break;
  }
  return out;
}

const quantile = (xs, q) => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null; };
function uaFamily(ua = '') {
  const m = [...(/(SamsungBrowser|Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Safari)\/(\d+)/.exec(ua) || [])];
  if (m[1] === 'Safari') m[2] = /Version\/(\d+)/.exec(ua)?.[1] || m[2]; // Safari's own number is the WebKit build
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '?';
  return `${m[1] || '?'} ${m[2] || ''} / ${os}`.replace(/\s+/g, ' ');
}
const attribution = (s) => `${s.i || '-'} ${s.s || '-'}${s.f ? `:${s.f}` : ''}`;

/** Per device model (or UA family): report counts and median / p95 of the key metrics, the worst frames and their usual suspects. */
function summarizePerf(all) {
  const reports = all.filter((r) => r.kind !== 'diag');
  const groups = new Map();
  for (const r of reports) {
    const d = r.device || {};
    const key = d.uad?.model ? `${d.uad.model} (${uaFamily(d.ua)})` : uaFamily(d.ua);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const metric = (rs, ...path_) => {
    const get = (r) => path_.reduce((o, k) => (o == null ? o : o[k]), r.m);
    const items = rs.map(get).filter((x) => x && x.n > 0);
    return items.length ? {
      n: items.reduce((s, x) => s + x.n, 0),
      p50: quantile(items.map((x) => x.p50), 0.5), // median of the reports' medians
      p95: quantile(items.map((x) => x.p95), 0.95), // p95 of the reports' p95s
      max: Math.max(...items.map((x) => x.max)),
    } : null;
  };
  const scalar = (rs, k) => { // metrics the client sends as one number per report (level open, win sheet)
    const xs = rs.map((r) => r.m?.[k]).filter(Number.isFinite);
    return xs.length ? { n: xs.length, p50: quantile(xs, 0.5), p95: quantile(xs, 0.95), max: Math.max(...xs) } : null;
  };
  const out = [];
  for (const [device, rs] of groups) {
    const loafs = rs.flatMap((r) => (r.loaf?.top || []).map((l) => ({ ...l, build: r.build })));
    loafs.sort((a, b) => b.d - a.d);
    const freq = new Map();
    for (const l of loafs) for (const s of (l.sc || []).slice(0, 1)) freq.set(attribution(s), (freq.get(attribution(s)) || 0) + 1);
    const winFrames = rs.map((r) => r.m?.win).filter((w) => w && w.n > 0);
    out.push({
      device,
      reports: rs.length,
      installs: new Set(rs.map((r) => r.iid)).size,
      lite: rs.filter((r) => r.device?.lite?.on).length,
      liteTriggers: rs.reduce((n, r) => n + (r.device?.lite?.n || 0), 0), // times the effects tier went up (or down), summed over the reports
      liteReasons: [...rs.flatMap((r) => (r.device?.lite?.log || []).filter((l) => l.kind !== 'restored').map((l) => `tier ${l.tier} by ${l.kind}${l.n != null ? ` (${l.n} long frames, ${l.big} over 100 ms)` : ''}`)).reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].map(([what, count]) => ({ what, count })).slice(0, 5),
      catVisible: metric(rs, 'cat'),
      xVisible: metric(rs, 'x'),
      xDragVisible: metric(rs, 'xd'),
      levelOpen: scalar(rs, 'open'),
      winSheet: scalar(rs, 'sheet'),
      eventDelay: metric(rs, 'ev', 'delay'),
      eventProcessing: metric(rs, 'ev', 'proc'),
      eventPresentation: metric(rs, 'ev', 'pres'),
      win: winFrames.length ? {
        reports: winFrames.length,
        p50: quantile(winFrames.map((w) => w.p50), 0.5),
        p95: quantile(winFrames.map((w) => w.p95), 0.95),
        max: Math.max(...winFrames.map((w) => w.max)),
        over50: winFrames.reduce((s, w) => s + (w.over50 || 0), 0),
      } : null,
      worstLoaf: loafs.slice(0, 5).map((l) => ({ ms: l.d, blocking: l.b, after: l.k, top: l.sc?.[0] ? attribution(l.sc[0]) : null })),
      loafAttributions: [...freq].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([what, count]) => ({ what, count })),
    });
  }
  out.sort((a, b) => b.reports - a.reports);
  return out;
}

const PHONES_DAYS = 60; // the most days somebody may ask for
const phonesCache = new Map(); // `days|version` -> { at, body }: asking again within PLAYS_CACHE_MS never reads the files
function phones(params) {
  const days = Number(params.get('days') ?? 7);
  if (!Number.isInteger(days) || days < 1 || days > PHONES_DAYS) throw new HttpError(400, `days must be 1-${PHONES_DAYS}`);
  const version = params.get('version') ?? '';
  if (!/^[0-9.]{0,12}$/.test(version)) throw new HttpError(400, 'invalid version');
  const now = Date.now();
  const key = `${days}|${version}`;
  const have = phonesCache.get(key);
  if (have && now - have.at < PLAYS_CACHE_MS) return have.body;
  const recent = readPerf(5000, (r) => r.kind !== 'diag' && r.at >= now - days * 86_400_000);
  const versions = {};
  for (const r of recent) { const v = String(r.device?.version || '?').slice(0, 12); versions[v] = (versions[v] || 0) + 1; }
  const reports = version ? recent.filter((r) => r.device?.version === version) : recent;
  const body = { days, version: version || null, reports: reports.length, versions, devices: summarizePerf(reports) };
  if (phonesCache.size >= 50) phonesCache.clear();
  phonesCache.set(key, { at: now, body });
  return body;
}

function handlePerf(req, url, body) {
  const sub = url.pathname.split('/').filter(Boolean).slice(2); // after "api", "perf"
  if (!sub.length && req.method === 'POST') {
    if (!perfAllow(clientIp(req))) throw new HttpError(429, 'too many reports');
    recordPerf(body, req);
    return { ok: true };
  }
  if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
  if (sub.length === 1 && sub[0] === 'phones') return phones(url.searchParams);
  perfKeyOk(req);
  const asked = Number(url.searchParams.get('n'));
  const limit = Number.isInteger(asked) && asked > 0 ? Math.min(asked, 500) : 50;
  if (!sub.length) return { reports: readPerf(limit) };
  if (sub.length === 1 && sub[0] === 'diag') return { runs: readPerf(Number.isInteger(asked) && asked > 0 ? Math.min(asked, 200) : 20, (r) => r.kind === 'diag') };
  if (sub.length === 1 && sub[0] === 'summary') {
    const reports = readPerf(Number.isInteger(asked) && asked > 0 ? Math.min(asked, 5000) : 2000, (r) => r.kind !== 'diag');
    return { reports: reports.length, devices: summarizePerf(reports) };
  }
  throw new HttpError(404, 'not found');
}

// ---------- plays ----------
// POST /api/plays appends one run (or one history) per line to plays.jsonl with the server time `at` (rotated to plays.1.jsonl, one old
// file kept): no name, token, IP or country goes with it. GET /api/plays/levels is public and gives anonymous totals per level, cached
// in memory (PLAYS_CACHE_MS) so that asking again never reads the files; see plays.mjs. GET /api/plays/reasons is the same for what
// each kind of reasoning costs: when a run is stored, tools/reasons.mjs works out `why` once (never at read time, never sent by clients).
/** What the player worked out in a run, as stored: { v, f: [[by, kind, price, wait, pause, first, hinted, cats, cells]...] }, or null (a history, nothing found, a failure). */
function whyOf(run) {
  if (!run.moves) return null; // a history
  try {
    const f = reasonsOf(run).map((r) => [r.by, r.kind, r.price, r.wait, r.pause, r.first ? 1 : 0, r.hinted ? 1 : 0, r.cats, r.cells]);
    return f.length ? { v: WHY_VERSION, f } : null;
  } catch (e) { console.error('plays reasons failed:', e.message); return null; }
}

function recordPlay(body) {
  let clean;
  try { clean = validPlay(body); } catch (e) { throw new HttpError(400, e.message); }
  const why = whyOf(clean);
  const line = JSON.stringify({ ...clean, ...(why ? { why } : {}), at: Date.now() }) + '\n';
  try {
    if (fs.existsSync(PLAYS_FILE) && fs.statSync(PLAYS_FILE).size + line.length > PLAYS_ROTATE) fs.renameSync(PLAYS_FILE, PLAYS_OLD);
    fs.appendFileSync(PLAYS_FILE, line);
  } catch (e) { console.error('plays write failed:', e.message); throw new HttpError(500, 'could not store'); }
}

function readPlays() {
  const out = [];
  for (const f of [PLAYS_OLD, PLAYS_FILE]) { // oldest first
    let text = '';
    try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { out.push(JSON.parse(line)); } catch { /* a torn line */ }
    }
  }
  return out;
}

// Runs stored by an older way of reading them are worked out again when the totals are made, newest first, a few at a time (REASONS_PER_READ),
// so a change of the model reaches the old runs too; the rest wait for a later refresh and are left out of the reasons until then.
const REASONS_PER_READ = 200;
let whyMemo = new Map(); // run id -> { moves, why } for the runs worked out again
function currentWhy(records) {
  const memo = new Map();
  let budget = REASONS_PER_READ;
  const out = records.slice();
  for (let i = out.length - 1; i >= 0; i--) { // newest first
    const r = out[i];
    if (!r || typeof r !== 'object' || r.kind === 'history' || (r.why && r.why.v === WHY_VERSION) || typeof r.regions !== 'string' || !Array.isArray(r.moves) || typeof r.id !== 'string') continue;
    if (memo.has(r.id) && memo.get(r.id).line !== i) { out[i] = { ...r, why: null }; continue; } // an older line of a run that has a newer one: the last wins
    let hit = whyMemo.get(r.id);
    if (!hit || hit.moves !== r.moves.length) {
      if (budget <= 0) { out[i] = { ...r, why: null }; continue; }
      budget--;
      hit = { moves: r.moves.length, why: whyOf(r) };
    }
    memo.set(r.id, { ...hit, line: i });
    out[i] = { ...r, why: hit.why };
  }
  whyMemo = memo;
  return out;
}

let playsCache = { at: -Infinity, totals: null, reasons: null, best: null };
function playsCached(kind, mode) {
  const now = Date.now();
  if (!playsCache.totals || now - playsCache.at >= PLAYS_CACHE_MS) {
    const records = readPlays();
    playsCache = {
      at: now,
      best: buildBestIndex(records),
      totals: Object.fromEntries(MODES.map((m) => [m, summarizePlays(records, m)])),
      reasons: Object.fromEntries(MODES.map((m) => [m, summarizeReasons(currentWhy(records), m)])),
    };
  }
  return kind === 'best' ? playsCache.best : playsCache[kind][mode];
}

function handlePlays(req, url, body) {
  const sub = url.pathname.split('/').filter(Boolean).slice(2); // after "api", "plays"
  if (!sub.length) {
    if (req.method === 'GET') throw new HttpError(404, 'not found');
    if (req.method !== 'POST') throw new HttpError(405, 'method not allowed');
    if (!playsAllow(clientIp(req))) throw new HttpError(429, 'too many plays');
    recordPlay(body);
    return { ok: true };
  }
  if (sub.length === 1 && sub[0] === 'best') { // the id of the install goes in a header, so that it is in no URL or log
    if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
    let q;
    try { q = validBestQuery({ num: url.searchParams.get('num') ?? undefined, sig: url.searchParams.get('sig') ?? undefined, iid: req.headers['x-install'] }); } catch (e) { throw new HttpError(400, e.message); }
    return bestOf(playsCached('best'), q);
  }
  if (sub.length === 1 && (sub[0] === 'levels' || sub[0] === 'reasons')) {
    if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
    const mode = url.searchParams.get('mode') ?? 'campaign';
    if (!MODES.includes(mode)) throw new HttpError(400, 'unknown mode');
    const bound = (k) => {
      const v = url.searchParams.get(k);
      if (v === null) return null;
      if (!/^\d{1,7}$/.test(v)) throw new HttpError(400, `${k} must be a level number`);
      return Number(v);
    };
    const from = bound('from');
    const to = bound('to');
    if (from !== null && to !== null && from > to) throw new HttpError(400, 'from is after to');
    return inRange(playsCached(sub[0] === 'reasons' ? 'reasons' : 'totals', mode), from, to);
  }
  throw new HttpError(404, 'not found');
}

// ---------- API ----------
function handleApi(method, url, body) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const [a, b, c] = parts;

  // the build the server ships now: the app compares it with its own to learn that an update is waiting
  if (a === 'build' && parts.length === 1) {
    if (method !== 'GET') throw new HttpError(405, 'method not allowed');
    return { build: BUILD };
  }

  if (a === 'players' && parts.length === 1) {
    if (method !== 'POST') throw new HttpError(405, 'method not allowed');
    const name = cleanName(body.name);
    const id = crypto.randomBytes(8).toString('hex');
    const token = crypto.randomBytes(24).toString('hex');
    const tokenHash = sha256(token);
    db.players[id] = { id, tokenHash, name, catSkin: 'default', levelsDone: 0, daily: {}, created: Date.now() };
    byHash.set(tokenHash, id);
    scheduleSave();
    const p = db.players[id];
    return { id, token, name, invite: inviteOf(p) };
  }

  if (a === 'players' && b === 'me' && parts.length === 2) {
    if (method !== 'PATCH') throw new HttpError(405, 'method not allowed');
    const p = playerFromToken(body.token);
    if (body.name !== undefined) p.name = cleanName(body.name);
    if (body.levelsDone !== undefined) {
      p.levelsDone = Math.max(p.levelsDone, intIn(body.levelsDone, 0, 100000, 'levelsDone'));
    }
    if (body.streak !== undefined || body.streakDate !== undefined) {
      const streak = intIn(body.streak, 0, 100000, 'streak');
      if (!isDate(body.streakDate)) throw new HttpError(400, 'streakDate must be YYYY-MM-DD');
      if (Math.abs(dayNumber(body.streakDate) - dayNumber(todayBA())) > 2) throw new HttpError(400, 'streakDate out of range');
      p.streak = streak;
      p.streakDate = body.streakDate;
    }
    if (body.catSkin !== undefined) {
      if (typeof body.catSkin !== 'string' || !/^[a-z0-9_-]{1,24}$/i.test(body.catSkin)) {
        throw new HttpError(400, 'invalid catSkin');
      }
      p.catSkin = body.catSkin;
    }
    // the colour of the name: one of the list the app has, or null for none
    if (body.nameColor !== undefined) {
      if (body.nameColor === null) delete p.nameColor;
      else if (isNameColour(body.nameColor)) p.nameColor = body.nameColor;
      else throw new HttpError(400, 'invalid nameColor');
    }
    scheduleSave();
    return { ok: true };
  }

  if (a === 'daily' && parts.length === 1) {
    if (method !== 'POST') throw new HttpError(405, 'method not allowed');
    const p = playerFromToken(body.token);
    if (!isDate(body.date)) throw new HttpError(400, 'date must be YYYY-MM-DD');
    if (Math.abs(dayNumber(body.date) - dayNumber(todayBA())) > 2) throw new HttpError(400, 'date out of range');
    const ms = intIn(body.ms, 1000, 86_400_000, 'ms');
    const hints = intIn(body.hints === undefined ? 0 : body.hints, 0, 20, 'hints');
    const prev = p.daily[body.date];
    if (!prev || ms < prev.ms) p.daily[body.date] = { ms, hints };
    scheduleSave();
    return { ok: true, best: p.daily[body.date].ms };
  }

  if (a === 'friends' && parts.length === 1 && method === 'GET') {
    const p = playerFromToken(url.searchParams.get('token'));
    const today = todayBA();
    const qd = url.searchParams.get('date');
    if (qd !== null && !isDate(qd)) throw new HttpError(400, 'date must be YYYY-MM-DD');
    const date = qd || today;
    const daily = (q) => (q.daily[date] ? { ...q.daily[date] } : null);
    const friends = (p.friends || []).map((id) => db.players[id]).filter(Boolean)
      .map((q) => ({ ...publicPlayer(q, today), daily: daily(q) }));
    friends.sort((x, y) => y.levelsDone - x.levelsDone);
    return { me: { ...publicPlayer(p, today), invite: inviteOf(p), daily: daily(p) }, friends };
  }

  if (a === 'friends' && parts.length === 1) {
    if (method !== 'POST') throw new HttpError(405, 'method not allowed');
    const p = playerFromToken(body.token);
    const other = typeof body.invite === 'string' ? db.players[byInvite.get(body.invite.trim().toUpperCase())] : null;
    if (!other) throw new HttpError(404, 'invite not found');
    if (other.id === p.id) throw new HttpError(400, 'cannot add yourself');
    if (!(p.friends || []).includes(other.id)) {
      if ((p.friends || []).length >= MAX_FRIENDS || (other.friends || []).length >= MAX_FRIENDS) throw new HttpError(400, 'too many friends');
      makeFriends(p, other);
      scheduleSave();
    }
    return { ok: true, friend: publicPlayer(other, todayBA()) };
  }

  if (a === 'friends' && b && c === 'remove' && parts.length === 3) {
    if (method !== 'POST') throw new HttpError(405, 'method not allowed');
    const p = playerFromToken(body.token);
    const other = db.players[b];
    p.friends = (p.friends || []).filter((id) => id !== b);
    if (other) other.friends = (other.friends || []).filter((id) => id !== p.id);
    scheduleSave();
    return { ok: true };
  }

  throw new HttpError(404, 'not found');
}

function readBody(req, max = MAX_BODY) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET' || req.method === 'HEAD') return resolve({});
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > max) return reject(new HttpError(413, 'body too large'));
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > max) { reject(new HttpError(413, 'body too large')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > max) return;
      if (size === 0) return resolve({});
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
        resolve(v);
      } catch { reject(new HttpError(400, 'invalid JSON body')); }
    });
    req.on('error', () => reject(new HttpError(400, 'request error')));
  });
}

// ---------- rate limit ----------
const buckets = new Map();
function allow(ip) {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b) { b = { tokens: RATE_BURST, at: now }; buckets.set(ip, b); }
  b.tokens = Math.min(RATE_BURST, b.tokens + ((now - b.at) / 60000) * RATE_PER_MIN);
  b.at = now;
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}
setInterval(() => {
  const cutoff = Date.now() - 600000;
  for (const [ip, b] of buckets) if (b.at < cutoff) buckets.delete(ip);
}, 60000).unref();

// ---------- static files ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.txt': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = /^(text\/|application\/json|application\/manifest|image\/svg)/;
const NO_CACHE = new Set(['index.html', 'sonidos.html', 'diag.html', 'sw.js', 'manifest.webmanifest']);
const TEMPLATED = new Set(['index.html', 'sonidos.html', 'diag.html', 'sw.js']); // %BUILD% is replaced in these
const IMMUTABLE = 'public, max-age=31536000, immutable';

let VERSION = '0.0.0'; // package.json is the source of truth; scripts/bump-version.mjs raises it
try { VERSION = String(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || VERSION); } catch { /* keep the default */ }
// BUILD identifies the shipped files: a hash over every path and content under PUBLIC_DIR.
// The version is in it too, so a version bump always gets new URLs (a URL a CDN cached wrongly is left behind with it).
// Static URLs live under /v/<BUILD>/ so a CDN can cache them forever and every deploy gets new URLs.
let newest = 0; // newest mtime under PUBLIC_DIR: Coolify clones on every deploy, so this is when the files were deployed
function computeBuild() {
  const h = crypto.createHash('sha1');
  h.update(`version:${VERSION}\0`);
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) { newest = Math.max(newest, fs.statSync(full).mtimeMs); h.update(path.relative(PUBLIC_DIR, full).split(path.sep).join('/')); h.update('\0'); h.update(fs.readFileSync(full)); h.update('\0'); }
    }
  };
  try { walk(PUBLIC_DIR); } catch { /* missing public dir: hash of nothing */ }
  return h.digest('hex').slice(0, 10);
}
const BUILD = computeBuild();
const BUILD_TIME = new Date(newest || Date.now()).toISOString();
const gzCache = new Map();

function sendJson(res, status, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(data);
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return sendJson(res, 400, { error: 'bad path' }); }
  if (rel.includes('\0')) return sendJson(res, 400, { error: 'bad path' });
  if (rel === '/diag') rel = '/diag.html'; // the on-device benchmark (not linked from the game)
  // /v/<anything>/<path> serves the current PUBLIC_DIR/<path>; the segment is only a cache key
  let versioned = false;
  // A URL of another build is still served (a tab open across a deploy keeps loading), but never cached: while Coolify swaps
  // containers the old one answers requests for the new build, and a CDN must not keep its old files under the new URLs.
  let foreign = false;
  const vm = /^\/v\/([^/]+)\/(.+)$/.exec(rel);
  if (vm) { versioned = true; foreign = vm[1] !== BUILD; rel = vm[2]; }
  let file = path.resolve(PUBLIC_DIR, '.' + path.sep + rel);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) return sendJson(res, 403, { error: 'forbidden' });
  let st = null;
  try { st = fs.statSync(file); if (st.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file); } } catch { st = null; }
  if (!st) {
    const ext = path.extname(rel);
    if (versioned || (ext && ext !== '.html')) return sendJson(res, 404, { error: 'not found' });
    file = path.join(PUBLIC_DIR, 'index.html'); // SPA fallback
    try { st = fs.statSync(file); } catch { return sendJson(res, 404, { error: 'not found' }); }
  }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const base = path.basename(file);
  const headers = {
    'content-type': type,
    'cache-control': versioned && !TEMPLATED.has(base) ? IMMUTABLE : NO_CACHE.has(base) ? 'no-cache' : 'public, max-age=3600',
    vary: 'accept-encoding',
  };
  const templated = TEMPLATED.has(base);
  if (versioned && templated) headers['cache-control'] = IMMUTABLE;
  if (foreign) headers['cache-control'] = 'no-store';
  const gz = COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  let body;
  try {
    const raw = () => (templated ? Buffer.from(fs.readFileSync(file, 'utf8').replaceAll('%BUILD%', BUILD).replaceAll('%BUILD_TIME%', BUILD_TIME).replaceAll('%VERSION%', VERSION)) : fs.readFileSync(file));
    if (gz) {
      const key = `${file}:${st.mtimeMs}:${st.size}`;
      body = gzCache.get(key);
      if (!body) {
        body = zlib.gzipSync(raw());
        if (gzCache.size > 200) gzCache.clear();
        gzCache.set(key, body);
      }
      headers['content-encoding'] = 'gzip';
    } else body = raw();
  } catch { return sendJson(res, 404, { error: 'not found' }); }
  headers['content-length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  const url = new URL(req.url, 'http://localhost');
  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
  if (isApi) {
    res.on('finish', () => console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - t0}ms`));
  }
  try {
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('ok');
    }
    if (isApi) {
      // behind the proxy everyone shares one address: a phone sending its queue of plays has a bucket apart, so it never slows friends or the daily
      const plays = url.pathname === '/api/plays' || url.pathname.startsWith('/api/plays/');
      if (!allow((plays ? 'plays ' : '') + (req.socket.remoteAddress || '?'))) {
        res.setHeader('retry-after', '2');
        return sendJson(res, 429, { error: 'too many requests' });
      }
      if (url.pathname === '/api/perf' || url.pathname.startsWith('/api/perf/')) {
        const body = await readBody(req, MAX_PERF_DIAG);
        if (req.method === 'POST' && body.kind !== 'diag' && Buffer.byteLength(JSON.stringify(body)) > MAX_PERF_BODY) throw new HttpError(413, 'body too large');
        return sendJson(res, 200, handlePerf(req, url, body));
      }
      if (plays) return sendJson(res, 200, handlePlays(req, url, await readBody(req, MAX_PLAYS_BODY)));
      const body = await readBody(req);
      return sendJson(res, 200, handleApi(req.method, url, body));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'method not allowed' });
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error('error:', e);
    if (status === 413) res.setHeader('connection', 'close');
    sendJson(res, status, { error: status === 500 ? 'internal error' : e.message });
  }
});

server.listen(PORT, () => console.log(`listening on ${server.address().port}`));

function shutdown() {
  try { saveNow(); } catch (e) { console.error('final save failed:', e.message); }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
