// The background music sets: shape, files on disk, loop lengths.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MUSIC_SETS, DEFAULTS, setOf } from '../public/js/sound-sets.js';

test('MUSIC_SETS: seven sets with a name, a note, a file under music/ and a positive loop', () => {
  assert.deepEqual(MUSIC_SETS.map((s) => s.id), ['g', 'h', 'i', 'c', 'd', 'e', 'f']);
  for (const s of MUSIC_SETS) {
    assert.ok(s.name && s.note, s.id);
    assert.equal(s.file, `music/${s.id}.mp3`);
    assert.ok(s.loop > 0, s.id);
  }
  assert.deepEqual(MUSIC_SETS.map((s) => s.loop), [154.668, 108.567, 124.1, 190, 249.2, 51.6, 41.28]);
  assert.equal(DEFAULTS.music, 'g');
  assert.equal(setOf('music', 'a').id, 'g', 'a phone that had picked a removed track gets the new default');
});

test('every music file exists and is under 2 MB', () => {
  for (const s of MUSIC_SETS) {
    const st = fs.statSync(path.resolve('public/sounds', s.file));
    assert.ok(st.size > 10000 && st.size < 2 * 1024 * 1024, `${s.file}: ${st.size}`);
  }
});
