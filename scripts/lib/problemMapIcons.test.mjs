import test from 'node:test';
import assert from 'node:assert/strict';
import { iconKeyFor, iconSvg, iconUse, iconSprite, ICON_KEYS } from './problemMapIcons.mjs';
import { loadProgram } from './problemMap.mjs';

test('a lecture gets the icon of what it is about, and the more specific word wins', () => {
  const key = (title) => iconKeyFor(title);
  assert.equal(key('Binary Search 2'), 'search');
  assert.equal(key('Binary Search Trees 1'), 'tree', 'a binary search tree is a tree, not a search');
  assert.equal(key('Dynamic Programming 3'), 'grid');
  assert.equal(key('SQL 5: Window Functions'), 'database');
  assert.equal(key('Apache Kafka 2'), 'pipeline');
  assert.equal(key('Operating Systems 2'), 'cpu');
  assert.equal(key('CN: Protocols (HTTP, TCP, IP, DNS)'), 'network');
  assert.equal(key('Design Patterns: Builder'), 'puzzle');
  assert.equal(key('Code a Parking Lot (MVC)'), 'blueprint');
  assert.equal(key('Case Study: Design Uber'), 'server');
  assert.equal(key('Something nobody has named yet'), 'book', 'the plain book when no word matches');
});

test('every icon is a real shape, drawn once in the sprite and pointed at everywhere else', () => {
  assert.ok(ICON_KEYS.length >= 30);
  const sprite = iconSprite();
  for (const key of ICON_KEYS) {
    assert.match(sprite, new RegExp(`<symbol id="pmi-${key}" viewBox="0 0 24 24"><(path|circle|rect|ellipse)`), `${key} is in the sprite`);
    assert.match(iconSvg(key), /^<svg viewBox="0 0 24 24"[^>]*><(path|circle|rect|ellipse)/);
  }
  assert.equal(iconUse('tree'), '<svg class="pm-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#pmi-tree"/></svg>');
  assert.match(iconUse('not-an-icon'), /#pmi-book/, 'an unknown key draws the book, never a hole');
});

test('the real program: every lecture has an icon, and a plain book is the rare exception', () => {
  const { blueprint } = loadProgram();
  const titles = blueprint.tracks.flatMap((t) => (t.modules || []).map((m) => m.title));
  assert.ok(titles.length > 100, 'the blueprint is there');
  const plain = titles.filter((t) => iconKeyFor(t) === 'book');
  assert.ok(plain.length / titles.length < 0.1, `${plain.length} of ${titles.length} lectures fall back to the plain book: ${plain.slice(0, 5).join(' | ')}. Add a rule to scripts/lib/problemMapIcons.mjs`);
  for (const t of titles) assert.ok(ICON_KEYS.includes(iconKeyFor(t)), t);
});
