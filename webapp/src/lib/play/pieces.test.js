import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PIECES, SHEET_NAMES } from './pieces.js';
import { PLAYS } from './registry.js';
import { BLURBS } from './blurbs.js';

test('every piece has the sentence a reader without scripts gets, and no sentence is left without a piece', () => {
  assert.deepEqual(Object.keys(BLURBS).sort(), Object.keys(PLAYS).sort(), 'registry.js and blurbs.js list the same pieces');
});

test('every piece a lecture can name has a script that exports mount, and no script is left out of the map', async () => {
  assert.deepEqual(Object.keys(PIECES).sort(), Object.keys(PLAYS).sort(), 'the registry (the names a lecture may use) and pieces.js (the scripts) list the same pieces');
  for (const [name, load] of Object.entries(PIECES)) {
    const piece = await load();
    assert.equal(typeof piece.mount, 'function', `${name} has no mount`);
    if (piece.SHEET) assert.ok(SHEET_NAMES.includes(piece.SHEET), `${name} asks for a stylesheet group that pieces.js does not list`);
  }
  // a script nobody loads is a piece somebody forgot to register
  const used = Object.values(PIECES).map((load) => /import\('\.\/widgets\/([A-Za-z0-9]+)\.js'\)/.exec(String(load))?.[1]).filter(Boolean);
  used.push('divisorScan'); // the factor and the prime pieces share one script, behind a helper
  const files = fs.readdirSync(new URL('./widgets/', import.meta.url)).map((f) => f.replace(/\.js$/, ''));
  assert.deepEqual(files.filter((f) => !used.includes(f)), [], 'a script in widgets/ that no piece loads');
});

test('every group of styles a piece can ask for has its file in mount.js, and no file there is left unlisted', () => {
  const source = fs.readFileSync(new URL('./mount.js', import.meta.url), 'utf8');
  const lines = source.split('\n');
  const start = lines.findIndex((line) => line.startsWith('const SHEETS = {'));
  assert.ok(start >= 0, 'mount.js lists its stylesheets in `const SHEETS = {`');
  const block = lines.slice(start + 1, lines.findIndex((line, i) => i > start && line.startsWith('};')));
  const keys = block.map((line) => /^\s*([a-z]+):/.exec(line)?.[1]).filter((key) => key && key !== 'base');
  assert.deepEqual(keys.sort(), [...SHEET_NAMES].sort());
});
