// index.html preloads exactly the modules js/main.js imports statically, and the service worker precaches them all.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = path.resolve('public');
const read = (rel) => fs.readFileSync(path.join(PUBLIC, rel), 'utf8');

/** Static import graph (import/export ... from './x.js', import './x.js') reachable from js/main.js, as paths under public/. */
function graph(entry) {
  const seen = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = read(rel);
    for (const m of src.matchAll(/^\s*(?:(?:import|export)\s[^;'"]*?\sfrom|import)\s+'(\.[^']+)'/gm)) walk(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
  };
  walk(entry);
  return seen;
}

test('index.html modulepreloads exactly the static import graph of main.js', () => {
  const html = read('index.html');
  const listed = [...html.matchAll(/<link rel="modulepreload" href="\/v\/%BUILD%\/([^"]+)">/g)].map((m) => m[1]);
  assert.equal(new Set(listed).size, listed.length, 'no module listed twice');
  assert.deepEqual([...listed].sort(), [...graph('js/main.js')].sort());
});

test('index.html preloads the level packs start() awaits, as fetch with crossorigin so the preload is reused', () => {
  const html = read('index.html');
  const levels = read('js/levels.js');
  for (const name of ['index', 'campaign', 'daily']) {
    assert.ok(levels.includes(`'../levels/${name}.json'`), `levels.js loads ${name}.json`);
    assert.match(html, new RegExp(`<link rel="preload" href="/v/%BUILD%/levels/${name}\\.json" as="fetch" crossorigin>`));
  }
});

test('every preloaded module is in the service worker precache', () => {
  const sw = read('sw.js');
  for (const f of graph('js/main.js')) assert.ok(sw.includes(`'${f}'`), `${f} missing from SHELL in sw.js`);
});
