import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, LIMITS, clampTo, nudge, percentAt, readPrefs, stepFont } from './prefs.js';

test('nothing stored gives the defaults, and a stored object keeps what is valid', () => {
  assert.deepEqual(readPrefs(null), DEFAULTS);
  assert.deepEqual(readPrefs('nonsense'), DEFAULTS);
  assert.deepEqual(readPrefs([1, 2]), DEFAULTS);
  const kept = readPrefs({ fullscreen: true, leftOpen: false, leftPct: 50, resultsPct: 20, fontSize: 16, tabSize: 2, wrap: true, editorTheme: 'dark' });
  assert.deepEqual(kept, { fullscreen: true, leftOpen: false, leftPct: 50, resultsPct: 20, fontSize: 16, tabSize: 2, wrap: true, editorTheme: 'dark' });
});

test('a value outside its limits is brought inside, and a wrong kind of value is dropped', () => {
  const p = readPrefs({ leftPct: 5, resultsPct: 900, fontSize: 3, tabSize: 3, wrap: 'yes', editorTheme: 'neon', fullscreen: 'true', leftOpen: 0 });
  assert.equal(p.leftPct, LIMITS.leftPct.min);
  assert.equal(p.resultsPct, LIMITS.resultsPct.max);
  assert.equal(p.fontSize, LIMITS.fontSize.min);
  assert.equal(p.tabSize, null, 'a tab size that is not on offer is the language\'s own');
  assert.equal(p.wrap, null, 'neither true nor false: left to the screen');
  assert.equal(p.editorTheme, 'site');
  assert.equal(p.fullscreen, false, 'only true turns full screen on');
  assert.equal(p.leftOpen, true, 'only false closes the statement');
  assert.equal(clampTo('leftPct', NaN), LIMITS.leftPct.fallback);
  assert.equal(clampTo('leftPct', 41.6), 42);
});

test('the arrows move a separator one step, Home and End go to its ends, any other key is left alone', () => {
  assert.equal(nudge('leftPct', 42, 'ArrowRight', 'ArrowRight'), 44);
  assert.equal(nudge('leftPct', 42, 'ArrowLeft', 'ArrowRight'), 40);
  assert.equal(nudge('leftPct', 42, 'Home', 'ArrowRight'), LIMITS.leftPct.min);
  assert.equal(nudge('leftPct', 42, 'End', 'ArrowRight'), LIMITS.leftPct.max);
  assert.equal(nudge('leftPct', LIMITS.leftPct.max, 'ArrowRight', 'ArrowRight'), LIMITS.leftPct.max, 'it stops at the end');
  assert.equal(nudge('resultsPct', 24, 'ArrowUp', 'ArrowUp'), 28, 'raising the divider makes the results taller');
  assert.equal(nudge('resultsPct', 24, 'ArrowDown', 'ArrowUp'), 20);
  assert.equal(nudge('leftPct', 42, 'a', 'ArrowRight'), null);
  assert.equal(nudge('resultsPct', 24, 'ArrowLeft', 'ArrowUp'), null);
});

test('a pointer position becomes a percentage of the pane, from either side', () => {
  assert.equal(percentAt('leftPct', 500, 100, 1000), 40);
  assert.equal(percentAt('leftPct', 0, 100, 1000), LIMITS.leftPct.min);
  assert.equal(percentAt('resultsPct', 700, 0, 1000, true), 30);
  assert.equal(percentAt('leftPct', 10, 0, 0), LIMITS.leftPct.fallback);
});

test('the font size steps and stops', () => {
  assert.equal(stepFont(13, 1), 14);
  assert.equal(stepFont(13, -1), 12);
  assert.equal(stepFont(LIMITS.fontSize.max, 1), LIMITS.fontSize.max);
  assert.equal(stepFont(LIMITS.fontSize.min, -1), LIMITS.fontSize.min);
});
