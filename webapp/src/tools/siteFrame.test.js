// The frame the pages that are not the app draw (siteFrame.js) must stay the app's frame: the same places, in the same groups and order,
// the same icons, and the same five main links. These tests read the app's own files, so a change there that is not made here fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PLACES, GROUP_LABELS, railGroups, mainLinks, isHere } from './siteFrame.js';
import { FILLED } from './siteFrameIcons.js';
import { MAIN_NAV } from '../config/nav.js';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(src, file), 'utf8');

test('every icon the frame draws is the path the app draws', () => {
  const icons = read('components/common/icons.jsx');
  const names = { search: 'SearchIcon', today: 'TodayIcon', flame: 'FlameIcon', sun: 'SunIcon', moon: 'MoonIcon', auto: 'AutoIcon', saved: 'StarIcon', admin: 'GearIcon' };
  for (const [key, name] of Object.entries(names)) {
    const found = icons.match(new RegExp(`export const ${name} = svg\\('([^']+)'\\);`));
    assert.ok(found, `${name} is in icons.jsx`);
    assert.equal(FILLED[key], found[1], `${key} is the app's ${name}`);
  }
});

test('the rail has the app\'s places, in the app\'s order and groups', () => {
  const rail = read('components/layout/DestinationRail.jsx');
  const items = rail.slice(rail.indexOf('const items = ['), rail.indexOf('].filter('));
  const groups = [...items.matchAll(/group: '(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(PLACES.map((p) => p.group), groups, 'the group of each place, in order');
  const labels = [...items.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  const plain = PLACES.filter((p) => !['tracker', 'lab', 'packs'].includes(p.id)).map((p) => p.label);
  assert.deepEqual(plain, labels, 'the places that have a plain label');
  assert.deepEqual(PLACES.map((p) => p.id).filter((id) => ['tracker', 'lab', 'packs'].includes(id)), ['tracker', 'lab', 'packs']);
  assert.deepEqual(Object.keys(GROUP_LABELS), ['learn', 'community', 'you', 'admin']);
  // The ones the phone's bottom bar keeps are the ones the app keeps.
  const rows = items.split('\n').filter((line) => line.includes('group: '));
  const primary = PLACES.filter((_, i) => rows[i].includes('primary: true')).map((p) => p.label);
  assert.deepEqual(PLACES.filter((p) => p.primary).map((p) => p.label), primary);
});

test('the top bar\'s five main places are the app\'s, and the rail leaves exactly those out when they are in the top bar', () => {
  assert.deepEqual(mainLinks().map((l) => l.label), MAIN_NAV.items.map((i) => i.label));
  const mainPlaces = PLACES.filter((p) => p.main).map((p) => p.label);
  assert.deepEqual(mainPlaces, ['Learn', 'Roadmaps', 'Practice', 'Community', 'My Learning']);
  for (const link of mainLinks()) assert.match(link.href, /^\//, `${link.label} goes to an address on this site`);
});

test('a wide screen shows the app\'s rail: the places the top bar does not carry', () => {
  const labels = (opts) => railGroups(opts).flatMap((g) => g.items.map((p) => p.label));
  assert.deepEqual(labels({ wide: true }), ['Explore', 'Videos', 'Interview', 'Resources', 'Prep tracker', 'Labs', 'Packs', 'Blogs']);
  assert.deepEqual(labels({ wide: false }), ['Learn', 'Roadmaps', 'Explore', 'Videos', 'Practice', 'Interview', 'Resources', 'Prep tracker', 'Labs', 'Packs', 'Blogs', 'Community', 'My Learning']);
});

test('Saved and Workspace are for someone signed in, and Admin only for the admin', () => {
  const labels = (opts) => railGroups(opts).flatMap((g) => g.items.map((p) => p.label));
  assert.ok(!labels({ wide: true, user: null }).includes('Saved'));
  assert.deepEqual(labels({ wide: true, user: { isAdmin: false } }).slice(-3), ['Blogs', 'Saved', 'Workspace']);
  assert.ok(!labels({ wide: true, user: { isAdmin: false } }).includes('Admin'));
  assert.deepEqual(labels({ wide: true, user: { isAdmin: true } }), ['Explore', 'Videos', 'Interview', 'Resources', 'Prep tracker', 'Labs', 'Packs', 'Blogs', 'Saved', 'Workspace', 'Admin']);
});

test('a place is the current one when the address is inside it', () => {
  assert.equal(isHere('/tools/', '/tools/subnet/'), true);
  assert.equal(isHere('/practice/', '/practice/problem-map/'), true);
  assert.equal(isHere('/tools/', '/about/'), false);
  assert.equal(isHere(null, '/about/'), false);
});
