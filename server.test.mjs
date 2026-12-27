import test from 'node:test';
import assert from 'node:assert/strict';
import { WHY_VERSION } from './tools/reasons.mjs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { modelSolution } from './tools/human.mjs';

const SERVER = path.resolve('server.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'michis-'));
const pub = path.join(tmp, 'public');
fs.mkdirSync(path.join(pub, 'levels'), { recursive: true });
fs.writeFileSync(path.join(pub, 'index.html'), '<!doctype html><title>michis</title><meta name="build" content="%BUILD%"><meta name="build-time" content="%BUILD_TIME%"><meta name="version" content="%VERSION%"><script src="/v/%BUILD%/app.js"></script>');
fs.writeFileSync(path.join(pub, 'sw.js'), "const VERSION = 'michis-%BUILD%'; const V = '/v/%BUILD%/';");
fs.writeFileSync(path.join(pub, 'sonidos.html'), '<!doctype html><title>sonidos</title><meta name="build" content="%BUILD%"><script src="/v/%BUILD%/app.js"></script>');
fs.writeFileSync(path.join(pub, 'diag.html'), '<!doctype html><title>diag</title><meta name="build" content="%BUILD%">');
fs.writeFileSync(path.join(pub, 'app.js'), 'console.log(1);'.repeat(50));
fs.writeFileSync(path.join(pub, 'levels', 'x.json'), '{"a":1}');
fs.writeFileSync(path.join(tmp, 'secret.txt'), 'TOPSECRET');

const live = new Set(); // a failed assertion must not leave a server running (node:test would wait for it forever)
function start(dataDir, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], {
      env: { ...process.env, PORT: '0', DATA_DIR: dataDir, PUBLIC_DIR: pub, RATE_BURST: '100000', RATE_PER_MIN: '100000', PERF_KEY: '', ...env },
    });
    live.add(child);
    child.on('exit', () => live.delete(child));
    let out = '';
    child.stdout.on('data', (d) => {
      out += d;
      const m = out.match(/listening on (\d+)/);
      if (m) resolve({ child, port: Number(m[1]), logs: () => out });
    });
    child.on('error', reject);
    child.on('exit', (c) => reject(new Error(`exited early ${c}`)));
  });
}
const stop = (s) => new Promise((r) => { s.child.removeAllListeners('exit'); s.child.on('exit', r); s.child.kill('SIGTERM'); });

const api = (s) => async (method, url, body, raw) => {
  const r = await fetch(`http://127.0.0.1:${s.port}${url}`, {
    method, headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : (raw ? body : JSON.stringify(body)),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
};

const rawGet = (port, p) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: p }, (res) => {
    let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve({ status: res.statusCode, body: b, headers: res.headers }));
  }).on('error', reject);
});

const baDate = (offset = 0) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' });
  const d = new Date(Date.now() + offset * 86400000);
  return f.format(d);
};

const dataDir = path.join(tmp, 'data');
let S, call;
test.before(async () => { S = await start(dataDir); call = api(S); });
test.after(async () => { for (const c of live) if (c !== S.child) c.kill('SIGKILL'); await stop(S); fs.rmSync(tmp, { recursive: true, force: true }); });

let ana, beto;

test('health and static', async () => {
  const h = await rawGet(S.port, '/health');
  assert.equal(h.status, 200); assert.equal(h.body, 'ok');
  const idx = await rawGet(S.port, '/');
  assert.match(idx.body, /michis/); assert.equal(idx.headers['cache-control'], 'no-cache');
  const js = await rawGet(S.port, '/app.js');
  assert.match(js.headers['content-type'], /javascript/);
  assert.equal(js.headers['cache-control'], 'public, max-age=3600');
  const lv = await rawGet(S.port, '/levels/x.json');
  assert.match(lv.headers['content-type'], /json/);
});

test('index.html carries the deploy time (newest file mtime) as an ISO date', async () => {
  const idx = await rawGet(S.port, '/');
  const t = /name="build-time" content="([^"]+)"/.exec(idx.body)[1];
  assert.equal(new Date(t).toISOString(), t);
  assert.ok(Math.abs(Date.parse(t) - Date.now()) < 120000, t);
  assert.equal(/name="version" content="([^"]+)"/.exec(idx.body)[1], JSON.parse(fs.readFileSync('package.json', 'utf8')).version);
});

const buildOf = (html) => /name="build" content="([0-9a-f]+)"/.exec(html)[1];

test('index.html and sw.js are templated with BUILD and never cached', async () => {
  const idx = await rawGet(S.port, '/');
  assert.ok(!idx.body.includes('%BUILD%'));
  const b = buildOf(idx.body);
  assert.match(b, /^[0-9a-f]{10}$/);
  assert.ok(idx.body.includes(`/v/${b}/app.js`));
  assert.equal(idx.headers['cache-control'], 'no-cache');
  const spa = await rawGet(S.port, '/amigos/xyz');
  assert.equal(buildOf(spa.body), b); assert.equal(spa.headers['cache-control'], 'no-cache');
  const sw = await rawGet(S.port, '/sw.js?b=' + b);
  assert.ok(!sw.body.includes('%BUILD%')); assert.ok(sw.body.includes(`michis-${b}`));
  assert.equal(sw.headers['cache-control'], 'no-cache');
});

test('/api/build tells the current build, uncached, and only to GET', async () => {
  const b = buildOf((await rawGet(S.port, '/')).body);
  const res = await rawGet(S.port, '/api/build');
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { build: b });
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal((await api(S)('POST', '/api/build', {})).status, 405);
});

test('sonidos.html is templated with BUILD and never cached', async () => {
  const r = await rawGet(S.port, '/sonidos.html');
  assert.equal(r.status, 200); assert.ok(!r.body.includes('%BUILD%'));
  const b = buildOf(r.body);
  assert.ok(r.body.includes(`/v/${b}/app.js`));
  assert.equal(r.headers['cache-control'], 'no-cache');
});

test('/diag serves diag.html, templated and never cached', async () => {
  const r = await rawGet(S.port, '/diag');
  assert.equal(r.status, 200); assert.match(r.headers['content-type'], /html/);
  assert.ok(r.body.includes('<title>diag</title>') && !r.body.includes('%BUILD%'));
  assert.equal(r.headers['cache-control'], 'no-cache');
});

test('/v/<BUILD>/ serves current files as immutable; another key still serves them but never cached', async () => {
  const b = (await rawGet(S.port, '/api/build')).body.match(/"build":"([^"]+)"/)[1];
  const a = await rawGet(S.port, `/v/${b}/app.js`);
  assert.equal(a.status, 200); assert.match(a.headers['content-type'], /javascript/);
  assert.equal(a.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.ok(a.body.startsWith('console.log(1);'));
  const j = await rawGet(S.port, `/v/${b}/levels/x.json`);
  assert.equal(j.status, 200); assert.equal(j.headers['cache-control'], 'public, max-age=31536000, immutable');
  // during a deploy the old container answers for the new build: a CDN must not keep those bytes
  const f = await rawGet(S.port, '/v/old123/app.js');
  assert.equal(f.status, 200); assert.equal(f.headers['cache-control'], 'no-store');
  assert.equal((await rawGet(S.port, '/v/xyz/nope.js')).status, 404);
  const t = await rawGet(S.port, '/v/xyz/../../secret.txt');
  assert.ok(!t.body.includes('TOPSECRET'));
  const t2 = await rawGet(S.port, '/v/xyz/%2e%2e/%2e%2e/secret.txt');
  assert.ok(!t2.body.includes('TOPSECRET'));
});

test('BUILD changes when a file changes and is stable otherwise', async () => {
  const pub2 = path.join(tmp, 'public2');
  fs.cpSync(pub, pub2, { recursive: true });
  const dd = fs.mkdtempSync(path.join(tmp, 'd-'));
  const run = async () => { const s = await start(dd, { PUBLIC_DIR: pub2 }); const r = await rawGet(s.port, '/'); await stop(s); return buildOf(r.body); };
  const b1 = await run();
  assert.equal(await run(), b1);
  fs.writeFileSync(path.join(pub2, 'app.js'), 'console.log(2);');
  const b2 = await run();
  assert.notEqual(b2, b1);
  fs.writeFileSync(path.join(pub2, 'newfile.txt'), 'x');
  assert.notEqual(await run(), b2);
});

test('gzip for text when accepted', async () => {
  const r = await new Promise((resolve) => http.get({ host: '127.0.0.1', port: S.port, path: '/app.js', headers: { 'accept-encoding': 'gzip' } }, resolve));
  assert.equal(r.headers['content-encoding'], 'gzip'); r.resume();
});

test('SPA fallback and traversal blocked', async () => {
  const spa = await rawGet(S.port, '/amigos/xyz');
  assert.equal(spa.status, 200); assert.match(spa.body, /michis/);
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/%2e%2e%2f%2e%2e%2fetc/passwd']) {
    const r = await rawGet(S.port, p);
    assert.ok(!r.body.includes('TOPSECRET') && !r.body.includes('root:'), p);
    assert.notEqual(r.status, 200, p);
  }
  assert.equal((await rawGet(S.port, '/missing.png')).status, 404);
});

test('create player validation and token handling', async () => {
  assert.equal((await call('POST', '/api/players', {})).status, 400);
  assert.equal((await call('POST', '/api/players', { name: '   ' })).status, 400);
  assert.equal((await call('POST', '/api/players', { name: 'x'.repeat(17) })).status, 400);
  assert.equal((await call('POST', '/api/players', { name: 5 })).status, 400);
  const r = await call('POST', '/api/players', { name: '  Ana \t  Maria\u0001 ' });
  assert.equal(r.status, 200);
  assert.equal(r.json.name, 'Ana Maria');
  assert.match(r.json.token, /^[0-9a-f]{48}$/);
  ana = r.json;
  beto = (await call('POST', '/api/players', { name: 'Beto' })).json;
});

test('invalid JSON -> 400, oversized -> 413, unknown -> 404', async () => {
  const bad = await call('POST', '/api/players', '{nope', true);
  assert.equal(bad.status, 400); assert.ok(bad.json.error);
  const big = await call('POST', '/api/players', { name: 'a', pad: 'x'.repeat(5000) });
  assert.equal(big.status, 413);
  assert.equal((await call('GET', '/api/nothing')).status, 404);
  assert.equal((await call('PATCH', '/api/players/me', { token: 'f'.repeat(48) })).status, 401);
});

test('PATCH me: levelsDone only increases, validation', async () => {
  const patch = (b) => call('PATCH', '/api/players/me', { token: ana.token, ...b });
  assert.equal((await patch({ levelsDone: 10, catSkin: 'tux' })).json.ok, true);
  assert.equal((await patch({ levelsDone: 4 })).json.ok, true); // ignored, stays 10
  assert.equal((await patch({ levelsDone: 100001 })).status, 400);
  assert.equal((await patch({ levelsDone: 1.5 })).status, 400);
  assert.equal((await patch({ levelsDone: -1 })).status, 400);
  assert.equal((await patch({ name: '' })).status, 400);
  assert.equal((await patch({ catSkin: '../x' })).status, 400);
  assert.equal((await patch({ name: 'Anita' })).json.ok, true);
});

test('daily: range, validation, best kept', async () => {
  const post = (b) => call('POST', '/api/daily', { token: ana.token, hints: 0, ...b });
  const today = baDate();
  assert.equal((await post({ date: today, ms: 999 })).status, 400);
  assert.equal((await post({ date: today, ms: 86_400_001 })).status, 400);
  assert.equal((await post({ date: today, ms: 5000.5 })).status, 400);
  assert.equal((await post({ date: today, ms: 5000, hints: 21 })).status, 400);
  assert.equal((await post({ date: '2026-13-40', ms: 5000 })).status, 400);
  assert.equal((await post({ date: baDate(-3), ms: 5000 })).status, 400);
  assert.equal((await post({ date: baDate(3), ms: 5000 })).status, 400);
  assert.equal((await call('POST', '/api/daily', { token: 'bad', date: today, ms: 5000 })).status, 401);
  assert.deepEqual((await post({ date: today, ms: 60000, hints: 2 })).json, { ok: true, best: 60000 });
  assert.equal((await post({ date: today, ms: 90000 })).json.best, 60000);
  assert.equal((await post({ date: today, ms: 45000, hints: 1 })).json.best, 45000);
});

const baseFriends = (p, extra = '') => call('GET', `/api/friends?token=${p.token}${extra}`);
test('friends: invite is private, adding is mutual, instant and idempotent', async () => {
  assert.match(ana.invite, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.notEqual(ana.invite, beto.invite);
  const empty = await baseFriends(beto);
  assert.deepEqual(empty.json.friends, []);
  assert.equal(empty.json.me.invite, beto.invite);
  assert.equal(empty.json.me.name, 'Beto');
  const r = await call('POST', '/api/friends', { token: beto.token, invite: ana.invite.toLowerCase() });
  assert.equal(r.status, 200); assert.equal(r.json.ok, true);
  assert.equal(r.json.friend.id, ana.id); assert.equal(r.json.friend.name, 'Anita');
  assert.ok(!('invite' in r.json.friend));
  assert.equal((await call('POST', '/api/friends', { token: beto.token, invite: ana.invite })).status, 200); // idempotent
  assert.equal((await call('POST', '/api/friends', { token: ana.token, invite: beto.invite })).status, 200); // other direction too
  await call('PATCH', '/api/players/me', { token: beto.token, levelsDone: 30 });
  const fa = await baseFriends(ana);
  assert.deepEqual(fa.json.friends.map((f) => f.name), ['Beto']);
  const fb = await baseFriends(beto);
  assert.deepEqual(fb.json.friends.map((f) => f.name), ['Anita']);
  assert.deepEqual(fb.json.friends[0].daily, { ms: 45000, hints: 1 });
  assert.equal(fb.json.friends[0].levelsDone, 10); assert.equal(fb.json.friends[0].catSkin, 'tux');
  assert.equal(fb.json.me.levelsDone, 30); assert.equal(fb.json.me.daily, null);
  assert.equal((await baseFriends(beto, `&date=${baDate(-1)}`)).json.friends[0].daily, null);
  assert.equal((await baseFriends(beto, '&date=oops')).status, 400);
  assert.equal((await call('GET', '/api/friends?token=nope')).status, 401);
});

test('name colour: from the list only, seen by friends, taken off with null, absent for whoever has none', async () => {
  const s = await start(fs.mkdtempSync(path.join(tmp, 'nc-')));
  const c = api(s);
  const a = (await c('POST', '/api/players', { name: 'Ana' })).json;
  const b = (await c('POST', '/api/players', { name: 'Beto' })).json;
  const patch = (body) => c('PATCH', '/api/players/me', { token: a.token, ...body });
  const seen = async () => (await c('GET', `/api/friends?token=${b.token}`)).json.friends[0];
  await c('POST', '/api/friends', { token: b.token, invite: a.invite });
  assert.equal('nameColor' in await seen(), false);
  assert.equal((await patch({ nameColor: 'verde' })).status, 200);
  assert.equal((await seen()).nameColor, 'verde');
  const mine = (await c('GET', `/api/friends?token=${a.token}`)).json;
  assert.equal(mine.me.nameColor, 'verde');
  assert.equal('nameColor' in mine.friends[0], false);
  for (const bad of ['red', '#ff0000', '', 'toString', '__proto__', 'verde ', 7, true, {}, ['verde']]) assert.equal((await patch({ nameColor: bad })).status, 400, JSON.stringify(bad));
  assert.equal((await seen()).nameColor, 'verde');
  assert.equal((await patch({ levelsDone: 3 })).status, 200); // an app without colours leaves it alone
  assert.equal((await seen()).nameColor, 'verde');
  assert.equal((await patch({ nameColor: null })).status, 200);
  assert.equal('nameColor' in await seen(), false);
  await stop(s);
});

test('friends: self-invite, unknown invite, bad token', async () => {
  assert.equal((await call('POST', '/api/friends', { token: ana.token, invite: ana.invite })).status, 400);
  assert.equal((await call('POST', '/api/friends', { token: ana.token, invite: 'ZZZZZZZZ' })).status, 404);
  assert.equal((await call('POST', '/api/friends', { token: ana.token })).status, 404);
  assert.equal((await call('POST', '/api/friends', { token: 'bad', invite: beto.invite })).status, 401);
});

test('friends: you only see your own friends, and nothing private leaks', async () => {
  const pedro = (await call('POST', '/api/players', { name: 'Pedro' })).json;
  await call('POST', '/api/friends', { token: pedro.token, invite: beto.invite }); // Pedro-Beto; Ana does not see Pedro
  assert.deepEqual((await baseFriends(ana)).json.friends.map((f) => f.name), ['Beto']);
  assert.deepEqual((await baseFriends(beto)).json.friends.map((f) => f.name).sort(), ['Anita', 'Pedro']);
  for (const who of [ana, beto, pedro]) {
    const f = (await baseFriends(who)).json;
    const text = JSON.stringify(f.friends);
    assert.ok(!/token|invite/i.test(text));
    for (const other of [ana, beto, pedro]) {
      assert.ok(!text.includes(other.token));
      if (other !== who) assert.ok(!text.includes(other.invite));
    }
    assert.ok(!JSON.stringify(f.me).includes('token'));
  }
  assert.ok(!S.logs().includes(ana.token));
  assert.ok(!S.logs().includes('token='));
  // removal is mutual and idempotent, and only affects that pair
  assert.equal((await call('POST', `/api/friends/${pedro.id}/remove`, { token: beto.token })).json.ok, true);
  assert.equal((await call('POST', `/api/friends/${pedro.id}/remove`, { token: beto.token })).json.ok, true);
  assert.deepEqual((await baseFriends(pedro)).json.friends, []);
  assert.deepEqual((await baseFriends(beto)).json.friends.map((f) => f.name), ['Anita']);
});

test('groups routes are gone', async () => {
  assert.equal((await call('POST', '/api/groups', { token: ana.token, name: 'x' })).status, 404);
  assert.equal((await call('GET', '/api/groups/ABCDEF')).status, 404);
});

test('streak is reported by the client and only counts while fresh', async () => {
  const mk = async (name, patch) => {
    const p = (await call('POST', '/api/players', { name })).json;
    if (patch) await call('PATCH', '/api/players/me', { token: p.token, ...patch });
    await call('POST', '/api/friends', { token: ana.token, invite: p.invite });
    return p;
  };
  const streakOfFriend = async (id) => (await baseFriends(ana)).json.friends.find((m) => m.id === id).streak;
  const c = (await call('POST', '/api/players', { name: 'Streaky' })).json;
  assert.equal((await call('PATCH', '/api/players/me', { token: c.token, streak: 6, streakDate: baDate(0) })).json.ok, true);
  await call('POST', '/api/friends', { token: ana.token, invite: c.invite });
  assert.equal(await streakOfFriend(c.id), 6);
  const y = await mk('Yday', { streak: 3, streakDate: baDate(-1) });
  assert.equal(await streakOfFriend(y.id), 3);
  const old = await mk('Old', { streak: 9, streakDate: baDate(-2) });
  assert.equal(await streakOfFriend(old.id), 0);
  const none = await mk('None');
  assert.equal(await streakOfFriend(none.id), 0);
  for (const bad of [{ streak: -1, streakDate: baDate(0) }, { streak: 1.5, streakDate: baDate(0) }, { streak: 100001, streakDate: baDate(0) },
    { streak: 2 }, { streak: 2, streakDate: 'nope' }, { streak: 2, streakDate: baDate(-5) }, { streak: 2, streakDate: baDate(5) }]) {
    assert.equal((await call('PATCH', '/api/players/me', { token: c.token, ...bad })).status, 400, JSON.stringify(bad));
  }
});

test('limit: 200 friends per player', async () => {
  const p = (await call('POST', '/api/players', { name: 'Popular' })).json;
  for (let i = 0; i < 200; i++) {
    const m = (await call('POST', '/api/players', { name: `m${i}` })).json;
    assert.equal((await call('POST', '/api/friends', { token: p.token, invite: m.invite })).status, 200);
  }
  const extra = (await call('POST', '/api/players', { name: 'late' })).json;
  assert.equal((await call('POST', '/api/friends', { token: p.token, invite: extra.invite })).status, 400);
  assert.equal((await call('POST', '/api/friends', { token: extra.token, invite: p.invite })).status, 400);
});

test('migration: group co-members become friends once; old data kept; removal sticks', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'mig-'));
  const mkp = (id, name) => ({ id, tokenHash: id.repeat(64).slice(0, 64), name, catSkin: 'default', levelsDone: 0, daily: {}, created: 1 });
  const db = {
    players: { a: mkp('a', 'A'), b: mkp('b', 'B'), c: mkp('c', 'C'), d: mkp('d', 'D') },
    groups: { GGGGGG: { code: 'GGGGGG', name: 'G', members: ['a', 'b', 'c'], created: 1 } },
  };
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(db));
  let M = await start(dir);
  await stop(M); // flush
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.deepEqual(saved.players.a.friends.sort(), ['b', 'c']);
  assert.deepEqual(saved.players.c.friends.sort(), ['a', 'b']);
  assert.equal(saved.players.d.friends, undefined);
  assert.ok(saved.groups.GGGGGG); // untouched
  // remove a-b by hand in the db, restart: must not come back
  saved.players.a.friends = ['c']; saved.players.b.friends = ['c'];
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify(saved));
  M = await start(dir); await stop(M);
  const again = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
  assert.deepEqual(again.players.a.friends, ['c']);
});

test('lazy invite for players that predate invites', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'lazy-'));
  const tok = 'x'.repeat(24);
  const crypto = await import('node:crypto');
  const hash = crypto.createHash('sha256').update(tok).digest('hex');
  fs.writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ players: { o: { id: 'o', tokenHash: hash, name: 'Old', catSkin: 'default', levelsDone: 1, daily: {}, created: 1 } }, groups: {} }));
  const L = await start(dir);
  const r = await api(L)('GET', `/api/friends?token=${tok}`);
  await stop(L);
  assert.match(r.json.me.invite, /^[A-Z2-9]{8}$/);
});

test('persistence across restart (SIGTERM flushes)', async () => {
  await stop(S);
  const raw = fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8');
  assert.ok(!raw.includes(ana.token)); // only hashes stored
  S = await start(dataDir); call = api(S);
  const g = await baseFriends(beto);
  assert.equal(g.status, 200);
  assert.ok(g.json.friends.some((m) => m.name === 'Anita' && m.levelsDone === 10));
  assert.equal(g.json.me.invite, beto.invite); // invite survives restart
  assert.equal((await call('PATCH', '/api/players/me', { token: ana.token, levelsDone: 11 })).json.ok, true);
});

test('rate limit returns 429', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'rl-'));
  const R = await start(dir, { RATE_BURST: '5', RATE_PER_MIN: '1' });
  const rc = api(R);
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await rc('GET', '/api/friends?token=nope')).status);
  await stop(R);
  assert.ok(statuses.includes(429), statuses.join());
  assert.equal(statuses[0], 401);
});

// ---------- field telemetry (POST/GET /api/perf) ----------
const report = (over = {}) => ({
  v: 1, iid: 'abc123def456', reason: 'win', build: 'b1', t: 1000,
  device: { ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36', uad: { model: 'SM-G986B' }, dpr: 3 },
  level: { num: 5, mode: 'campaign', n: 6 },
  m: { cat: { n: 4, p50: 60, p95: 120, max: 140 }, x: { n: 6, p50: 30, p95: 50, max: 60 }, win: { n: 100, p50: 16.7, p95: 50, max: 120, over50: 4 }, open: 400 },
  loaf: { n: 1, top: [{ d: 180, b: 130, k: 'cat', sc: [{ i: 'BUTTON.onpointerup', s: 'board.js', f: 'meow', d: 90 }] }] },
  ...over,
});
const perfCall = (s) => async (method, url, body, headers = {}) => {
  const r = await fetch(`http://127.0.0.1:${s.port}${url}`, {
    method, headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const perfLines = (dir, f = 'perf.jsonl') => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('perf: reports are validated, size-limited and stored with server time and country', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perf-'));
  const P = await start(dir, { PERF_KEY: 'k' });
  const pc = perfCall(P);
  assert.equal((await pc('POST', '/api/perf', report(), { 'cf-ipcountry': 'ar' })).status, 200);
  const [row] = perfLines(dir);
  assert.equal(row.country, 'AR');
  assert.ok(Math.abs(row.at - Date.now()) < 10000);
  assert.equal(row.device.uad.model, 'SM-G986B');
  for (const bad of ['[]', '"x"', '12', 'null', '{nope']) assert.equal((await pc('POST', '/api/perf', bad)).status, 400, bad);
  assert.equal((await pc('POST', '/api/perf', report({ v: 2 }))).status, 400);
  assert.equal((await pc('POST', '/api/perf', report({ iid: 'bad id!' }))).status, 400);
  assert.equal((await pc('POST', '/api/perf', report({ device: 'x' }))).status, 400);
  assert.equal((await pc('POST', '/api/perf', report({ level: [] }))).status, 400);
  // 20 KB is the ceiling: just under is stored, over is refused and nothing is written
  const pad = (n) => report({ pad: 'x'.repeat(n) });
  const under = 20 * 1024 - JSON.stringify(pad(0)).length - 20;
  assert.equal((await pc('POST', '/api/perf', pad(under))).status, 200);
  assert.equal((await pc('POST', '/api/perf', pad(under + 200))).status, 413);
  assert.equal(perfLines(dir).length, 2);
  assert.equal((await pc('PUT', '/api/perf', report())).status, 405);
  await stop(P);
});

test('perf: the file rotates to perf.1.jsonl and only one old file is kept', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perfrot-'));
  const P = await start(dir, { PERF_KEY: 'k', PERF_ROTATE_BYTES: '2500' });
  const pc = perfCall(P);
  for (let i = 0; i < 25; i++) assert.equal((await pc('POST', '/api/perf', report({ t: i }))).status, 200);
  await stop(P);
  const names = fs.readdirSync(dir).filter((n) => n.startsWith('perf')).sort();
  assert.deepEqual(names, ['perf.1.jsonl', 'perf.jsonl']);
  assert.ok(fs.statSync(path.join(dir, 'perf.jsonl')).size <= 2500);
  const all = [...perfLines(dir, 'perf.1.jsonl'), ...perfLines(dir)].map((r) => r.t);
  assert.ok(all.length < 25 && all.length >= 4, `kept ${all.length}`); // older ones were dropped
  assert.equal(all[all.length - 1], 24); // the newest is in the current file
});

test('perf: GET needs x-perf-key; without PERF_KEY it does not exist', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perfkey-'));
  const P = await start(dir, { PERF_KEY: 'sesame' });
  const pc = perfCall(P);
  for (let i = 0; i < 3; i++) await pc('POST', '/api/perf', report({ t: i }));
  await pc('POST', '/api/perf', report({ iid: 'zzzzzz111111', device: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17 Safari/605.1.15' } }));
  for (const url of ['/api/perf', '/api/perf/summary']) {
    assert.equal((await pc('GET', url)).status, 401);
    assert.equal((await pc('GET', url, undefined, { 'x-perf-key': 'wrong' })).status, 401);
    assert.equal((await pc('GET', `${url}?key=sesame`)).status, 401); // the key travels in the header only
  }
  const key = { 'x-perf-key': 'sesame' };
  const all = await pc('GET', '/api/perf', undefined, key);
  assert.equal(all.status, 200);
  assert.equal(all.json.reports.length, 4);
  assert.equal(all.json.reports[0].iid, 'zzzzzz111111'); // newest first
  assert.equal((await pc('GET', '/api/perf?n=2', undefined, key)).json.reports.length, 2);
  assert.equal((await pc('GET', '/api/perf?n=99999', undefined, key)).json.reports.length, 4); // capped at 500, here only 4 exist
  const sum = (await pc('GET', '/api/perf/summary', undefined, key)).json;
  assert.equal(sum.reports, 4);
  const s20 = sum.devices.find((d) => d.device.startsWith('SM-G986B'));
  assert.equal(s20.reports, 3);
  assert.equal(s20.catVisible.p50, 60);
  assert.equal(s20.catVisible.p95, 120);
  assert.equal(s20.win.max, 120);
  assert.equal(s20.win.over50, 12);
  assert.equal(s20.levelOpen.p50, 400);
  assert.equal(s20.worstLoaf[0].ms, 180);
  assert.equal(s20.loafAttributions[0].count, 3);
  assert.match(s20.loafAttributions[0].what, /board\.js:meow/);
  assert.ok(sum.devices.some((d) => /Safari 17 \/ iOS/.test(d.device)));
  assert.equal((await pc('GET', '/api/perf/nope', undefined, key)).status, 404);
  await stop(P);
  const N = await start(fs.mkdtempSync(path.join(tmp, 'perfnokey-')), { PERF_KEY: '' });
  const nc = perfCall(N);
  assert.equal((await nc('POST', '/api/perf', report())).status, 200); // collecting still works
  assert.equal((await nc('GET', '/api/perf', undefined, { 'x-perf-key': '' })).status, 404);
  assert.equal((await nc('GET', '/api/perf/summary', undefined, { 'x-perf-key': 'anything' })).status, 404);
  await stop(N);
});

test('perf: /api/perf/phones is public, by days and version, and tells nothing about who', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perfphones-'));
  const old = { ...report({ iid: 'olderphone11' }), at: Date.now() - 20 * 86_400_000 };
  fs.writeFileSync(path.join(dir, 'perf.jsonl'), JSON.stringify(old) + '\n');
  const P = await start(dir, { PERF_KEY: 'sesame', PLAYS_CACHE_MS: '0' });
  const pc = perfCall(P);
  const at = (version) => ({ device: { ...report().device, version } });
  for (const v of ['1.23.0', '1.24.0', '1.24.0']) await pc('POST', '/api/perf', report(at(v)), { 'cf-ipcountry': 'ar' });
  const week = await pc('GET', '/api/perf/phones');
  assert.equal(week.status, 200);
  assert.deepEqual([week.json.days, week.json.reports, week.json.versions], [7, 3, { '1.23.0': 1, '1.24.0': 2 }]);
  assert.equal(week.json.devices[0].catVisible.p50, 60);
  assert.equal(week.json.devices[0].installs, 1);
  assert.equal((await pc('GET', '/api/perf/phones?version=1.24.0')).json.reports, 2);
  assert.equal((await pc('GET', '/api/perf/phones?days=30')).json.reports, 4);
  assert.doesNotMatch(JSON.stringify(week.json), /abc123def456|"iid"|"AR"|country/);
  for (const q of ['days=0', 'days=61', 'days=x', 'version=%3Cb%3E']) assert.equal((await pc('GET', `/api/perf/phones?${q}`)).status, 400, q);
  assert.equal((await pc('GET', '/api/perf')).status, 401, 'the reports themselves still need the key');
  await stop(P);
});

test('perf: per-IP limit of reports (client address from cf-connecting-ip)', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perfrl-'));
  const P = await start(dir, { PERF_KEY: 'k', PERF_LIMIT: '3' });
  const pc = perfCall(P);
  const st = [];
  for (let i = 0; i < 5; i++) st.push((await pc('POST', '/api/perf', report(), { 'cf-connecting-ip': '1.2.3.4' })).status);
  assert.deepEqual(st, [200, 200, 200, 429, 429]);
  assert.equal((await pc('POST', '/api/perf', report(), { 'cf-connecting-ip': '5.6.7.8' })).status, 200);
  await stop(P);
  assert.equal(perfLines(dir).length, 4);
});

test('perf: a diag report may be 60 KB, others stay at 20 KB; /api/perf/diag lists the diag runs; an unknown kind is refused', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'perfdiag-'));
  const P = await start(dir, { PERF_KEY: 'sesame' });
  const pc = perfCall(P);
  const key = { 'x-perf-key': 'sesame' };
  const diag = (n, over = {}) => report({ kind: 'diag', level: { mode: 'diag' }, diag: { runs: [], pad: 'x'.repeat(n) }, ...over });
  assert.equal((await pc('POST', '/api/perf', diag(40 * 1024))).status, 200);
  assert.equal((await pc('POST', '/api/perf', diag(70 * 1024))).status, 413);
  assert.equal((await pc('POST', '/api/perf', report({ pad: 'x'.repeat(30 * 1024) }))).status, 413); // not a diag: 20 KB
  assert.equal((await pc('POST', '/api/perf', report({ kind: 'other' }))).status, 400);
  assert.equal((await pc('POST', '/api/perf', report())).status, 200);
  const runs = (await pc('GET', '/api/perf/diag', undefined, key)).json.runs;
  assert.equal(runs.length, 1);
  assert.equal(runs[0].kind, 'diag');
  assert.equal((await pc('GET', '/api/perf/diag')).status, 401);
  const sum = (await pc('GET', '/api/perf/summary', undefined, key)).json;
  assert.equal(sum.reports, 1); // the summary leaves diag runs out
  await stop(P);
});

// ---------- how levels are played (POST /api/plays, GET /api/plays/levels) ----------
let runSeq = 0;
const play = (over = {}) => ({
  v: 1, id: (++runSeq).toString(16).padStart(16, '0'), iid: 'abc123def456', mode: 'campaign', num: 7, sig: 'c007:abc', n: 5, end: 'win', ms: 20000, hints: 0, errors: 0,
  resumed: false, marksAtStart: 0, moves: [[2000, 3, 'c', 1], [5000, 9, 'x', 1], [9000, 12, 'c', 2], [20000, 20, 'c', 3]], ...over,
});
const playsCall = (s) => async (method, url, body, headers = {}) => {
  const r = await fetch(`http://127.0.0.1:${s.port}${url}`, {
    method, headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  return { status: r.status, json: await r.json().catch(() => null), headers: r.headers };
};
const playLines = (dir, f = 'plays.jsonl') => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('plays: a run is validated, cleaned, size-limited and stored with the server time and nothing else about who sent it', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'plays-'));
  const P = await start(dir);
  const pc = playsCall(P);
  const headers = { 'cf-ipcountry': 'ar', 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': '8.8.8.8' };
  assert.equal((await pc('POST', '/api/plays', { ...play(), name: 'Eze', token: 'secret-token', ip: '1.1.1.1' }, headers)).status, 200);
  const [row] = playLines(dir);
  assert.ok(Math.abs(row.at - Date.now()) < 10000);
  assert.equal(row.name, undefined);
  assert.equal(row.token, undefined);
  assert.equal(row.ip, undefined);
  assert.equal(row.country, undefined);
  assert.ok(!/9\.9\.9\.9|8\.8\.8\.8|127\.0\.0\.1|secret|Eze|AR"/.test(JSON.stringify(row)));
  assert.deepEqual(row.moves, play().moves);
  for (const bad of ['[]', '"x"', '12', 'null', '{nope']) assert.equal((await pc('POST', '/api/plays', bad)).status, 400, bad);
  for (const over of [{ v: 2 }, { id: 'nope' }, { iid: 'bad id!' }, { mode: 'x' }, { num: 0 }, { end: 'won' }, { ms: -5 }, { n: 99 }, { moves: [[5, 0, 'x', 1], [4, 0, 'x', 1]] }, { moves: [[1, 99, 'x', 1]] }, { kind: 'x' }]) {
    assert.equal((await pc('POST', '/api/plays', play(over))).status, 400, JSON.stringify(over));
  }
  assert.equal((await pc('POST', '/api/plays', { v: 1, kind: 'history', iid: 'abc123def456', times: [[1, 30000, 0, 0], [2, 40000, 1, 0]] })).status, 200);
  assert.equal((await pc('POST', '/api/plays', { v: 1, kind: 'history', iid: 'abc123def456', times: [[231, 30000, 0, 0]] })).status, 400);
  // 48 KB is the ceiling: 600 moves fit well under it (even the worst legal run, below), a padded body over it is refused and nothing is written
  // the worst legal record: 600 moves of a 14x14 board, the latest times, 3000 cells in the lists of the first 15, each with a long code
  const wide = Array.from({ length: 600 }, (_, i) => (i < 15 ? [86_400_000, 195, 'u', 196, Array.from({ length: 196 }, (_, k) => 780 + (k % 4))].slice(0, 5) : [86_400_000, 195, 'x', 196]));
  const worst = play({ n: 14, regions: 'abcdefghijklmn'.repeat(14), marksAtStart: 0, ms: 86_400_000, moves: wide });
  assert.ok(JSON.stringify(worst).length < 40 * 1024, `${JSON.stringify(worst).length} bytes`);
  assert.equal((await pc('POST', '/api/plays', worst)).status, 200);
  const full = play({ moves: Array.from({ length: 600 }, (_, i) => [i * 1000, i % 25, 'x', 1]), cut: true });
  assert.ok(JSON.stringify(full).length < 48 * 1024);
  assert.equal((await pc('POST', '/api/plays', full)).status, 200);
  assert.equal((await pc('POST', '/api/plays', { ...play(), pad: 'x'.repeat(49 * 1024) })).status, 413);
  assert.equal(playLines(dir).length, 4);
  await stop(P);
});

test('plays: only POST on /api/plays, only GET on /api/plays/levels, and the bare GET is not there', async () => {
  const P = await start(fs.mkdtempSync(path.join(tmp, 'playsm-')));
  const pc = playsCall(P);
  assert.equal((await pc('GET', '/api/plays')).status, 404);
  for (const m of ['PUT', 'PATCH', 'DELETE']) assert.equal((await pc(m, '/api/plays', play())).status, 405, m);
  for (const m of ['POST', 'PUT', 'DELETE']) assert.equal((await pc(m, '/api/plays/levels', play())).status, 405, m);
  assert.equal((await pc('GET', '/api/plays/nope')).status, 404);
  assert.equal((await pc('GET', '/api/plays/levels/x')).status, 404);
  assert.equal((await pc('GET', '/api/plays/levels')).status, 200); // no data yet: empty totals, no key needed
  await stop(P);
});

test('plays: its own limit per IP, apart from the perf reports', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsrl-'));
  const P = await start(dir, { PLAYS_LIMIT: '3', PERF_LIMIT: '2', PERF_KEY: 'k' });
  const pc = playsCall(P);
  const ip = (a) => ({ 'cf-connecting-ip': a });
  const st = [];
  for (let i = 0; i < 5; i++) st.push((await pc('POST', '/api/plays', play(), ip('1.2.3.4'))).status);
  assert.deepEqual(st, [200, 200, 200, 429, 429]);
  assert.equal((await pc('POST', '/api/plays', play(), ip('5.6.7.8'))).status, 200);
  assert.equal((await pc('POST', '/api/perf', report(), ip('1.2.3.4'))).status, 200); // plays used none of perf's
  assert.equal((await pc('POST', '/api/perf', report(), ip('1.2.3.4'))).status, 200);
  assert.equal((await pc('POST', '/api/perf', report(), ip('1.2.3.4'))).status, 429);
  assert.equal((await pc('POST', '/api/plays', play(), ip('1.2.3.4'))).status, 429); // perf used none of plays' either way
  assert.equal((await pc('GET', '/api/plays/levels', undefined, ip('1.2.3.4'))).status, 200); // reading is not limited by it
  await stop(P);
  assert.equal(playLines(dir).length, 4);
});

test('plays: a phone sending its queue takes no quota from the rest of the API (one address behind the proxy)', async () => {
  const P = await start(fs.mkdtempSync(path.join(tmp, 'playsq-')), { RATE_BURST: '5', RATE_PER_MIN: '1' });
  const pc = playsCall(P);
  const st = [];
  for (let i = 0; i < 7; i++) st.push((await pc('POST', '/api/plays', play())).status);
  assert.deepEqual(st, [200, 200, 200, 200, 200, 429, 429]); // still limited, in its own bucket
  assert.equal((await pc('GET', '/api/friends?token=nope')).status, 401);
  await stop(P);
});

test('plays: the file rotates to plays.1.jsonl and only one old file is kept', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsrot-'));
  const P = await start(dir, { PLAYS_ROTATE_BYTES: '4000' });
  const pc = playsCall(P);
  for (let i = 0; i < 30; i++) assert.equal((await pc('POST', '/api/plays', play({ ms: 1000 + i }))).status, 200);
  await stop(P);
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.startsWith('plays')).sort(), ['plays.1.jsonl', 'plays.jsonl']);
  assert.ok(fs.statSync(path.join(dir, 'plays.jsonl')).size <= 4000);
  const ms = playLines(dir).map((r) => r.ms);
  assert.ok(ms.length < 30 && ms.length >= 1, `${ms.length} lines kept`);
  assert.equal(ms[ms.length - 1], 1029); // the newest is always kept
  // the totals read both files, the old one first
  const P2 = await start(dir);
  const t = (await playsCall(P2)('GET', '/api/plays/levels')).json;
  assert.ok(t.levels[0].plays > playLines(dir).length);
  await stop(P2);
});

test('plays: GET /api/plays/levels gives anonymous totals, per mode and range, and never an iid, a run id or a record', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playslv-'));
  const P = await start(dir, { PLAYS_CACHE_MS: '0' });
  const pc = playsCall(P);
  const players = ['pl1pl1pl1', 'pl2pl2pl2', 'pl3pl3pl3'];
  const sent = [];
  for (const [k, iid] of players.entries()) {
    for (const num of [3, 7, 12]) { const r = play({ iid, num, sig: `c0${num}:a`, ms: 10000 * (k + 1) * (num === 12 ? 2 : 1) }); sent.push(r); await pc('POST', '/api/plays', r); }
  }
  const calm = play({ iid: players[0], mode: 'calm', num: 2, sig: 't002:z' });
  const daily = play({ iid: players[1], mode: 'daily', num: 0, date: '2026-12-26', sig: 'd001:x' });
  for (const r of [calm, daily]) await pc('POST', '/api/plays', r);
  await pc('POST', '/api/plays', { v: 1, kind: 'history', iid: players[0], times: [[1, 5000, 0, 0], [2, 6000, 0, 0], [3, 9000, 0, 0]] });

  const all = await pc('GET', '/api/plays/levels');
  assert.equal(all.status, 200);
  assert.equal(all.headers.get('cache-control'), 'no-store');
  assert.deepEqual(all.json.levels.map((l) => l.num), [3, 7, 12]);
  const seven = all.json.levels.find((l) => l.num === 7);
  assert.equal(seven.players, 3);
  assert.equal(seven.plays, 3);
  assert.equal(seven.wins, 3);
  assert.equal(seven.ms, 20000);
  assert.equal(seven.pace, 1); // each player's level 7 is their own median
  assert.equal(all.json.levels.find((l) => l.num === 12).pace, 2);
  assert.deepEqual(seven.waits.slice(0, 3), [2000, 7000, 11000]);
  assert.deepEqual(all.json.history.map((h) => h.num), [1, 2, 3]);
  const text = JSON.stringify(all.json);
  for (const r of [...sent, calm, daily]) assert.ok(!text.includes(r.id) && !text.includes(r.iid));
  assert.ok(!/iid|"id"|2026-12|moves/.test(text));
  assert.deepEqual((await pc('GET', '/api/plays/levels?mode=calm')).json.levels.map((l) => l.sig), ['t002:z']);
  const d = (await pc('GET', '/api/plays/levels?mode=daily')).json;
  assert.deepEqual(d.levels.map((l) => [l.num, l.sig]), [[0, 'd001:x']]);
  assert.ok(!JSON.stringify(d).includes('2026-12'));
  assert.deepEqual((await pc('GET', '/api/plays/levels?from=5&to=10')).json.levels.map((l) => l.num), [7]);
  assert.deepEqual((await pc('GET', '/api/plays/levels?from=7')).json.levels.map((l) => l.num), [7, 12]);
  assert.deepEqual((await pc('GET', '/api/plays/levels?mode=campaign&to=3')).json.history.map((h) => h.num), [1, 2, 3]);
  for (const q of ['mode=hard', 'mode=', 'from=x', 'to=-1', 'from=1.5', 'from=9&to=3', 'from=99999999']) assert.equal((await pc('GET', `/api/plays/levels?${q}`)).status, 400, q);
  await stop(P);
});

test('plays: the totals are cached, so asking again does not read the files', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playscache-'));
  const P = await start(dir); // the default minute
  const pc = playsCall(P);
  await pc('POST', '/api/plays', play());
  const first = (await pc('GET', '/api/plays/levels')).json;
  assert.equal(first.levels[0].plays, 1);
  await pc('POST', '/api/plays', play({ iid: 'other1other1' }));
  fs.rmSync(path.join(dir, 'plays.jsonl')); // nothing left to read: an answer that still has the run came from memory
  assert.deepEqual((await pc('GET', '/api/plays/levels')).json, first);
  assert.deepEqual((await pc('GET', '/api/plays/levels?mode=calm')).json.levels, []); // every mode is in the same cache
  await stop(P);
  // a short life: the next ask after it reads the files again
  const dir2 = fs.mkdtempSync(path.join(tmp, 'playscache2-'));
  const Q = await start(dir2, { PLAYS_CACHE_MS: '300' });
  const qc = playsCall(Q);
  await qc('POST', '/api/plays', play());
  assert.equal((await qc('GET', '/api/plays/levels')).json.levels[0].plays, 1);
  await qc('POST', '/api/plays', play({ iid: 'other1other1' }));
  assert.equal((await qc('GET', '/api/plays/levels')).json.levels[0].plays, 1);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal((await qc('GET', '/api/plays/levels')).json.levels[0].plays, 2);
  await stop(Q);
});

// ---------- what each kind of reasoning costs (GET /api/plays/reasons) ----------
// level 15 of the campaign (7x7, never changed by the later boards): the cats in the model's order, a long wait before the third one
const L15 = JSON.parse(fs.readFileSync('public/levels/campaign.json', 'utf8')).levels[14];
const solved = (over = {}) => {
  const sol = modelSolution(L15.n, L15.regions);
  const at = [3000, 5000, 35000, 37000, 39000, 41000, 43000];
  return play({ num: 15, sig: 'c015:x', n: L15.n, regions: L15.regions, ms: 44000, moves: sol.map((c, i) => [at[i], c, 'c', i + 1]), ...over });
};

test('plays: the server works out why a run took what it took, stores it with the board, and a client cannot send it', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playswhy-'));
  const P = await start(dir);
  const pc = playsCall(P);
  const bad = ['abc', 'a'.repeat(48), 'a'.repeat(50), 'h'.repeat(49), 5, null];
  for (const regions of bad) assert.equal((await pc('POST', '/api/plays', solved({ regions }))).status, 400, String(regions));
  assert.equal((await pc('POST', '/api/plays', { ...solved(), why: { v: 2, f: [['c', 'one-colour', 0, 1, 1, 0, 0, 0, 0]] }, reasons: 'mine' })).status, 200);
  assert.equal((await pc('POST', '/api/plays', play())).status, 200); // 1.20.0: no board, no why
  assert.equal((await pc('POST', '/api/plays', solved({ resumed: true }))).status, 200); // a resumed run has no why
  assert.equal((await pc('POST', '/api/plays', { v: 1, kind: 'history', iid: 'abc123def456', times: [[1, 30000, 0, 0]] })).status, 200);
  const [ok, old, resumed, hist] = playLines(dir);
  assert.equal(ok.regions, L15.regions);
  assert.equal(ok.why.v, WHY_VERSION);
  assert.equal(ok.why.f.length, 7);
  assert.deepEqual(ok.why.f.map((w) => w.length), Array(7).fill(9));
  assert.deepEqual(ok.why.f.map((w) => w[3]), [3000, 2000, 30000, 2000, 2000, 2000, 2000]);
  assert.deepEqual(ok.why.f[2], ['c', 'room-colour', 0.8, 30000, 30000, 0, 0, 2, 0]);
  assert.deepEqual(ok.why.f[0].slice(5), [1, 0, 0, 0]);
  assert.equal(ok.reasons, undefined);
  assert.ok(!('regions' in old) && !('why' in old) && !('why' in resumed) && !('why' in hist));
  await stop(P);
});

test('plays: GET /api/plays/reasons gives the cost of each reasoning, anonymous, in its own method, mode and cache rules', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsrs-'));
  const P = await start(dir, { PLAYS_CACHE_MS: '0' });
  const pc = playsCall(P);
  assert.deepEqual((await pc('GET', '/api/plays/reasons')).json, { mode: 'campaign', reasons: [], people: [], levels: [] });
  const sent = [];
  for (const iid of ['rp1rp1rp1rp1', 'rp2rp2rp2rp2']) for (let k = 0; k < 6; k++) { const r = solved({ iid }); sent.push(r); await pc('POST', '/api/plays', r); }
  await pc('POST', '/api/plays', solved({ iid: 'rp3rp3rp3rp3', mode: 'calm', num: 4, sig: 't004:z' }));
  const all = await pc('GET', '/api/plays/reasons');
  assert.equal(all.status, 200);
  assert.equal(all.headers.get('cache-control'), 'no-store');
  assert.equal(all.json.mode, 'campaign');
  const room = all.json.reasons.find((r) => r.kind === 'room-colour');
  assert.deepEqual(room, { kind: 'room-colour', first: false, n: 12, players: 2, price: 0.8, wait: 30000, pause: 30000, extra: 28000, hinted: 0, x: { n: 0, wait: null }, c: { n: 12, wait: 30000 } });
  assert.deepEqual(all.json.levels.map((l) => [l.num, l.sig, l.runs]), [[15, 'c015:x', 12]]);
  assert.deepEqual(all.json.levels[0].knots[0], { kind: 'room-colour', by: 'c', cats: 2, price: 0.8, wait: 30000, extra: 28000, n: 12 });
  assert.equal(all.json.people.length, 2);
  assert.deepEqual(all.json.people.map((p) => [p.who, p.top, p.runs, p.easy]), [[1, 15, 6, 2000], [2, 15, 6, 2000]]);
  const text = JSON.stringify(all.json);
  for (const r of sent) assert.ok(!text.includes(r.id) && !text.includes(r.iid));
  assert.ok(!/iid|"id"|date|moves|regions|rp[123]rp|"at"/.test(text), text);
  assert.deepEqual((await pc('GET', '/api/plays/reasons?from=16')).json.levels, []); // a range keeps the levels it asks for
  assert.equal((await pc('GET', '/api/plays/reasons?from=15&to=15')).json.levels.length, 1);
  for (const q of ['from=x', 'to=-1', 'from=9&to=3']) assert.equal((await pc('GET', `/api/plays/reasons?${q}`)).status, 400, q);
  assert.equal((await pc('GET', '/api/plays/reasons?mode=calm')).json.people.length, 1);
  assert.equal((await pc('GET', '/api/plays/reasons?mode=daily')).json.people.length, 0);
  for (const q of ['mode=hard', 'mode=']) assert.equal((await pc('GET', `/api/plays/reasons?${q}`)).status, 400, q);
  for (const m of ['POST', 'PUT', 'DELETE']) assert.equal((await pc(m, '/api/plays/reasons', solved())).status, 405, m);
  assert.equal((await pc('GET', '/api/plays/reasons/x')).status, 404);
  await stop(P);
});

test('plays: the reasons are cached with the totals, and are not worked out when they are read', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsrc-'));
  const P = await start(dir); // the default minute
  const pc = playsCall(P);
  await pc('POST', '/api/plays', solved());
  const first = (await pc('GET', '/api/plays/reasons')).json;
  assert.equal(first.people.length, 1);
  await pc('POST', '/api/plays', solved({ iid: 'other1other1' }));
  fs.rmSync(path.join(dir, 'plays.jsonl'));
  assert.deepEqual((await pc('GET', '/api/plays/reasons')).json, first);
  assert.equal((await pc('GET', '/api/plays/levels')).json.levels[0].plays, 1); // the same read fed both
  await stop(P);
});

test('plays: the reasons endpoint has the same own rate bucket as the totals', async () => {
  const P = await start(fs.mkdtempSync(path.join(tmp, 'playsrr-')), { RATE_BURST: '5', RATE_PER_MIN: '1' });
  const pc = playsCall(P);
  const st = [];
  for (let i = 0; i < 7; i++) st.push((await pc('GET', '/api/plays/reasons')).status);
  assert.deepEqual(st, [200, 200, 200, 200, 200, 429, 429]);
  assert.equal((await pc('GET', '/api/plays/levels')).status, 429); // one bucket for all of /api/plays
  assert.equal((await pc('GET', '/api/friends?token=nope')).status, 401); // the rest of the API is untouched
  await stop(P);
});

test('plays: runs stored by an older way of reading them are worked out again in memory, newest first, a few at a time', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsre-'));
  const lines = [];
  // 205 runs with a version 1 why (the way of 1.21), one player each; the oldest 5 wait for a second read
  for (let i = 0; i < 205; i++) {
    const r = solved({ id: (0x1000 + i).toString(16).padStart(16, '0'), iid: `old${String(i).padStart(4, '0')}pl` });
    lines.push(JSON.stringify({ ...r, why: [['one-colour', 0, 1, 1, 0, 0, 0]], at: 1000 + i }));
  }
  lines.push(JSON.stringify({ ...solved({ id: 'f'.repeat(16), iid: 'nowwayplayer' }), why: { v: WHY_VERSION, f: [['x', 'sets4', 9, 12345, 12345, 0, 0, 3, 1]] }, at: 5000 })); // already the current way: taken as it is
  lines.push(JSON.stringify({ ...play({ id: 'e'.repeat(16), iid: 'noregions1' }), at: 6000 })); // no board: nothing to work out
  fs.writeFileSync(path.join(dir, 'plays.jsonl'), lines.join('\n') + '\n');
  const P = await start(dir, { PLAYS_CACHE_MS: '0' });
  const pc = playsCall(P);
  const first = (await pc('GET', '/api/plays/reasons')).json;
  assert.equal(first.people.length, 201); // 200 worked out and the current one
  assert.ok(first.reasons.some((r) => r.kind === 'sets4' && r.wait === 12345));
  const room = first.reasons.find((r) => r.kind === 'room-colour');
  assert.equal(room.n, 200);
  assert.equal(room.wait, 30000);
  const second = (await pc('GET', '/api/plays/reasons')).json;
  assert.equal(second.people.length, 206); // the other 5 are in now (the run without a board never is)
  await stop(P);
  // the lines on disk are what they were: it was all in memory
  assert.equal(fs.readFileSync(path.join(dir, 'plays.jsonl'), 'utf8').split('\n').filter(Boolean).length, 207);
});

test('plays: GET /api/plays/best says how many other installs finished a board and the fastest clean time, and nothing else', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'playsbest-'));
  const P = await start(dir, { PLAYS_CACHE_MS: '0' });
  const pc = playsCall(P);
  const board = { num: 58, sig: 'c058:z1' };
  for (const [iid, ms, over] of [['aaaaaa111111', 90000], ['bbbbbb222222', 70000], ['cccccc333333', 20000, { hints: 1 }]]) assert.equal((await pc('POST', '/api/plays', play({ iid, ms, ...board, ...(over || {}) }))).status, 200);
  const ask = (q, headers = {}) => pc('GET', `/api/plays/best?${q}`, undefined, headers);
  const who = (iid) => ({ 'x-install': iid });
  let r = await ask('num=58&sig=c058:z1', who('zzzzzz999999'));
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { others: 3, best: 70000 });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await ask('num=58&sig=c058:z1', who('bbbbbb222222'))).json, { others: 2, best: 90000 }, 'the asker is left out');
  assert.deepEqual((await ask('num=58&sig=c058:z1')).json, { others: 3, best: 70000 }, 'no id leaves nobody out');
  assert.deepEqual((await ask('num=58&sig=c058:other', who('zzzzzz999999'))).json, { others: 0, best: null });
  assert.doesNotMatch(JSON.stringify((await ask('num=58&sig=c058:z1')).json), /aaaaaa|bbbbbb|iid|at/);
  for (const q of ['', 'num=58', 'sig=c058:z1', 'num=x&sig=c058:z1', 'num=0&sig=c058:z1', 'num=58&sig=../../etc']) assert.equal((await ask(q)).status, 400, q);
  assert.equal((await ask('num=58&sig=c058:z1', who('no'))).status, 400);
  assert.equal((await pc('POST', '/api/plays/best?num=58&sig=c058:z1', {})).status, 405);
  await stop(P);
});
