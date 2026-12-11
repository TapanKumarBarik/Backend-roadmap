import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { conceptMapProblems, connectionsOf, degreeOf, learnFirst } from './graph.js';

const map = {
  kinds: { 'builds-on': 'builds on', needs: 'needs', 'works-with': 'works with', helps: 'helps with' },
  groups: [{ id: 'g' }],
  nodes: ['http', 'headers', 'caching', 'cdn', 'saga', 'idem'].map((id) => ({ id, group: 'g', label: id, summary: `${id}.`, lesson: `x/${id}` })),
  edges: [
    { from: 'headers', kind: 'builds-on', to: 'http', why: 'Headers are in every message.' },
    { from: 'caching', kind: 'builds-on', to: 'headers', why: 'Cache-Control is a header.' },
    { from: 'cdn', kind: 'works-with', to: 'caching', why: 'A CDN is a cache.' },
    { from: 'saga', kind: 'needs', to: 'idem', why: 'Steps are retried.' }
  ]
};

test('what to learn first is everything a concept builds on, the most basic first, and not the concept itself', () => {
  assert.deepEqual(learnFirst(map, 'caching'), ['http', 'headers']);
  assert.deepEqual(learnFirst(map, 'http'), []);
  assert.deepEqual(learnFirst(map, 'cdn'), [], 'works with is not a prerequisite');
  assert.deepEqual(learnFirst(map, 'saga'), [], 'needs is not a prerequisite either');
});

test('a concept\'s connections are grouped by kind and by which way round they are, and works-with reads the same from both ends', () => {
  const caching = connectionsOf(map, 'caching');
  assert.deepEqual(caching.map((s) => s.title), ['Builds on', 'Works with']);
  assert.deepEqual(caching[1].items.map((i) => i.id), ['cdn']);
  assert.deepEqual(connectionsOf(map, 'cdn').map((s) => [s.title, s.items[0].id]), [['Works with', 'caching']]);
  assert.deepEqual(connectionsOf(map, 'http').map((s) => [s.title, s.items[0].id]), [['Learn next', 'headers']]);
  assert.deepEqual(connectionsOf(map, 'idem').map((s) => [s.title, s.items[0].id]), [['Needed by', 'saga']]);
  assert.equal(degreeOf(map, 'caching'), 2);
});

test('a sound map has no problems, and each kind of mistake is named', () => {
  assert.deepEqual(conceptMapProblems(map, () => true), []);
  const bad = (change) => conceptMapProblems(change(structuredClone(map)), () => true);
  assert.match(bad((m) => { m.edges.push({ from: 'http', kind: 'builds-on', to: 'caching', why: 'A loop.' }); return m; }).join(), /cycle/);
  assert.match(bad((m) => { m.edges.push({ from: 'cdn', kind: 'works-with', to: 'nowhere', why: 'Nothing.' }); return m; }).join(), /not on the map/);
  assert.match(bad((m) => { m.edges.push({ from: 'caching', kind: 'works-with', to: 'cdn', why: 'Again.' }); return m; }).join(), /written twice/);
  assert.match(bad((m) => { m.nodes.push({ id: 'alone', group: 'g', label: 'alone', summary: 'x.', lesson: 'x/alone' }); return m; }).join(), /joined to no other/);
  assert.match(bad((m) => { m.edges[0].why = 'no full stop'; return m; }).join(), /reason must be a sentence/);
  assert.match(conceptMapProblems(map, (l) => l !== 'x/cdn').join(), /x\/cdn is not a written lesson/);
});

test('the real map: every concept is on it once, joined to another, with a short label, and learning orders exist for all of them', () => {
  const real = JSON.parse(fs.readFileSync(new URL('../../../../content/concept-map.json', import.meta.url), 'utf8'));
  assert.deepEqual(conceptMapProblems(real, () => true), []);
  assert.ok(real.nodes.length >= 40 && real.edges.length >= 45);
  assert.deepEqual(learnFirst(real, 'caching'), []);
  assert.deepEqual(learnFirst(real, 'cache-invalidation'), ['caching']);
  assert.deepEqual(learnFirst(real, 'http-caching'), ['http', 'http-headers']);
  assert.deepEqual(learnFirst(real, 'delivery-semantics'), ['pub-sub', 'kafka']);
});
