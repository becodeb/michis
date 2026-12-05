import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SERVER = path.resolve('server.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'michis-'));
const pub = path.join(tmp, 'public');
fs.mkdirSync(path.join(pub, 'levels'), { recursive: true });
fs.writeFileSync(path.join(pub, 'index.html'), '<!doctype html><title>michis</title><meta name="build" content="%BUILD%"><script src="/v/%BUILD%/app.js"></script>');
fs.writeFileSync(path.join(pub, 'sw.js'), "const VERSION = 'michis-%BUILD%'; const V = '/v/%BUILD%/';");
fs.writeFileSync(path.join(pub, 'app.js'), 'console.log(1);'.repeat(50));
fs.writeFileSync(path.join(pub, 'levels', 'x.json'), '{"a":1}');
fs.writeFileSync(path.join(tmp, 'secret.txt'), 'TOPSECRET');

function start(dataDir, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], {
      env: { ...process.env, PORT: '0', DATA_DIR: dataDir, PUBLIC_DIR: pub, RATE_BURST: '100000', RATE_PER_MIN: '100000', ...env },
    });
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
test.after(async () => { await stop(S); fs.rmSync(tmp, { recursive: true, force: true }); });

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

test('/v/<key>/ serves current files as immutable, whatever the key', async () => {
  const a = await rawGet(S.port, '/v/xyz/app.js');
  assert.equal(a.status, 200); assert.match(a.headers['content-type'], /javascript/);
  assert.equal(a.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.ok(a.body.startsWith('console.log(1);'));
  const j = await rawGet(S.port, '/v/old123/levels/x.json');
  assert.equal(j.status, 200); assert.equal(j.headers['cache-control'], 'public, max-age=31536000, immutable');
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

let code;
test('groups: create, join, get, list, limits', async () => {
  const c = await call('POST', '/api/groups', { token: ana.token, name: 'Familia' });
  assert.equal(c.status, 200);
  code = c.json.code;
  assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  assert.equal((await call('POST', '/api/groups', { token: ana.token, name: '' })).status, 400);

  const j = await call('POST', `/api/groups/${code.toLowerCase()}/join`, { token: beto.token });
  assert.equal(j.json.ok, true); assert.equal(j.json.group.code, code);
  assert.equal((await call('POST', `/api/groups/${code}/join`, { token: beto.token })).json.group.members, 2); // idempotent
  assert.equal((await call('POST', '/api/groups/ZZZZZZ/join', { token: beto.token })).status, 404);
  await call('PATCH', '/api/players/me', { token: beto.token, levelsDone: 30 });

  const g = await call('GET', `/api/groups/${code}`);
  assert.equal(g.json.name, 'Familia');
  assert.deepEqual(g.json.members.map((m) => m.name), ['Beto', 'Anita']); // levelsDone desc
  const am = g.json.members[1];
  assert.deepEqual(am.daily, { ms: 45000, hints: 1 });
  assert.equal(am.levelsDone, 10); assert.equal(am.catSkin, 'tux');
  assert.equal(g.json.members[0].daily, null);
  const old = await call('GET', `/api/groups/${code}?date=${baDate(-1)}`);
  assert.equal(old.json.members[1].daily, null);
  assert.equal((await call('GET', `/api/groups/${code}?date=oops`)).status, 400);

  const mine = await call('GET', `/api/players/me/groups?token=${beto.token}`);
  assert.deepEqual(mine.json.groups, [{ code, name: 'Familia', members: 2 }]);
  assert.equal((await call('GET', '/api/players/me/groups?token=nope')).status, 401);
});

test('tokens and hashes never leak', async () => {
  const g = await call('GET', `/api/groups/${code}`);
  const text = JSON.stringify(g.json);
  assert.ok(!text.includes(ana.token) && !text.includes(beto.token));
  assert.ok(!/token/i.test(text));
  assert.ok(!S.logs().includes(ana.token));
  assert.ok(!S.logs().includes('token='));
});

test('streak is reported by the client and only counts while fresh', async () => {
  const c = (await call('POST', '/api/players', { name: 'Streaky' })).json;
  assert.equal((await call('PATCH', '/api/players/me', { token: c.token, streak: 6, streakDate: baDate(0) })).json.ok, true);
  await call('POST', `/api/groups/${code}/join`, { token: c.token });
  const streakOfMember = async (id) => (await call('GET', `/api/groups/${code}`)).json.members.find((m) => m.id === id).streak;
  assert.equal(await streakOfMember(c.id), 6);
  const y = (await call('POST', '/api/players', { name: 'Yday' })).json;
  await call('PATCH', '/api/players/me', { token: y.token, streak: 3, streakDate: baDate(-1) });
  await call('POST', `/api/groups/${code}/join`, { token: y.token });
  assert.equal(await streakOfMember(y.id), 3);
  const old = (await call('POST', '/api/players', { name: 'Old' })).json;
  await call('PATCH', '/api/players/me', { token: old.token, streak: 9, streakDate: baDate(-2) });
  await call('POST', `/api/groups/${code}/join`, { token: old.token });
  assert.equal(await streakOfMember(old.id), 0);
  const none = (await call('POST', '/api/players', { name: 'None' })).json;
  await call('POST', `/api/groups/${code}/join`, { token: none.token });
  assert.equal(await streakOfMember(none.id), 0);
  // validation
  for (const bad of [{ streak: -1, streakDate: baDate(0) }, { streak: 1.5, streakDate: baDate(0) }, { streak: 100001, streakDate: baDate(0) },
    { streak: 2 }, { streak: 2, streakDate: 'nope' }, { streak: 2, streakDate: baDate(-5) }, { streak: 2, streakDate: baDate(5) }]) {
    assert.equal((await call('PATCH', '/api/players/me', { token: c.token, ...bad })).status, 400, JSON.stringify(bad));
  }
});

test('leave removes member; empty group disappears', async () => {
  const solo = (await call('POST', '/api/players', { name: 'Solo' })).json;
  const { code: c2 } = (await call('POST', '/api/groups', { token: solo.token, name: 'Solo club' })).json;
  assert.equal((await call('POST', `/api/groups/${c2}/leave`, { token: solo.token })).json.ok, true);
  assert.equal((await call('GET', `/api/groups/${c2}`)).status, 404);
  assert.equal((await call('POST', `/api/groups/${code}/leave`, { token: beto.token })).json.ok, true);
  const g = await call('GET', `/api/groups/${code}`);
  assert.ok(!g.json.members.some((m) => m.name === 'Beto'));
});

test('limits: 30 groups per player, 50 members per group', async () => {
  const p = (await call('POST', '/api/players', { name: 'Many' })).json;
  for (let i = 0; i < 30; i++) assert.equal((await call('POST', '/api/groups', { token: p.token, name: `g${i}` })).status, 200);
  assert.equal((await call('POST', '/api/groups', { token: p.token, name: 'one more' })).status, 400);
  const owner = (await call('POST', '/api/players', { name: 'Owner' })).json;
  const { code: full } = (await call('POST', '/api/groups', { token: owner.token, name: 'Full' })).json;
  for (let i = 0; i < 49; i++) {
    const m = (await call('POST', '/api/players', { name: `m${i}` })).json;
    assert.equal((await call('POST', `/api/groups/${full}/join`, { token: m.token })).status, 200);
  }
  const extra = (await call('POST', '/api/players', { name: 'late' })).json;
  assert.equal((await call('POST', `/api/groups/${full}/join`, { token: extra.token })).status, 400);
});

test('persistence across restart (SIGTERM flushes)', async () => {
  await stop(S);
  const raw = fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8');
  assert.ok(!raw.includes(ana.token)); // only hashes stored
  S = await start(dataDir); call = api(S);
  const g = await call('GET', `/api/groups/${code}`);
  assert.equal(g.status, 200);
  assert.ok(g.json.members.some((m) => m.name === 'Anita' && m.levelsDone === 10));
  assert.equal((await call('PATCH', '/api/players/me', { token: ana.token, levelsDone: 11 })).json.ok, true);
});

test('rate limit returns 429', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'rl-'));
  const R = await start(dir, { RATE_BURST: '5', RATE_PER_MIN: '1' });
  const rc = api(R);
  const statuses = [];
  for (let i = 0; i < 8; i++) statuses.push((await rc('GET', '/api/groups/AAAAAA')).status);
  await stop(R);
  assert.ok(statuses.includes(429), statuses.join());
  assert.equal(statuses[0], 404);
});
