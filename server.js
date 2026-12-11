// Michis server: static files + small JSON API. Zero dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(process.env.PUBLIC_DIR || path.join(ROOT, 'public'));
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const RATE_PER_MIN = Number(process.env.RATE_PER_MIN || 60);
const RATE_BURST = Number(process.env.RATE_BURST || 30);

const MAX_BODY = 4096;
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
});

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

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.method === 'GET' || req.method === 'HEAD') return resolve({});
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > MAX_BODY) return reject(new HttpError(413, 'body too large'));
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new HttpError(413, 'body too large')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return;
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
const NO_CACHE = new Set(['index.html', 'sonidos.html', 'sw.js', 'manifest.webmanifest']);
const TEMPLATED = new Set(['index.html', 'sonidos.html', 'sw.js']); // %BUILD% is replaced in these
const IMMUTABLE = 'public, max-age=31536000, immutable';

// BUILD identifies the shipped files: a hash over every path and content under PUBLIC_DIR.
// Static URLs live under /v/<BUILD>/ so a CDN can cache them forever and every deploy gets new URLs.
function computeBuild() {
  const h = crypto.createHash('sha1');
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) { h.update(path.relative(PUBLIC_DIR, full).split(path.sep).join('/')); h.update('\0'); h.update(fs.readFileSync(full)); h.update('\0'); }
    }
  };
  try { walk(PUBLIC_DIR); } catch { /* missing public dir: hash of nothing */ }
  return h.digest('hex').slice(0, 10);
}
const BUILD = computeBuild();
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
  // /v/<anything>/<path> serves the current PUBLIC_DIR/<path>; the segment is only a cache key
  let versioned = false;
  const vm = /^\/v\/[^/]+\/(.+)$/.exec(rel);
  if (vm) { versioned = true; rel = vm[1]; }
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
  const gz = COMPRESSIBLE.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  let body;
  try {
    const raw = () => (templated ? Buffer.from(fs.readFileSync(file, 'utf8').replaceAll('%BUILD%', BUILD)) : fs.readFileSync(file));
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
      if (!allow(req.socket.remoteAddress || '?')) {
        res.setHeader('retry-after', '2');
        return sendJson(res, 429, { error: 'too many requests' });
      }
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
