import test from 'node:test';
import assert from 'node:assert/strict';
import { around, ladderName, ladderOf, placeOf, stepOf, withStatus } from './ladder.js';
import { groupByTopic } from '../codeProgress.js';
import { codeKey } from '../progressKeys.js';

const card = (slug, title, topic = 'lld-change-requests', difficulty = 'intermediate') => ({ slug, title, topic, difficulty });
const CARDS = [
  card('lld-library-3', 'Library Lending, Step 3', 'lld-change-requests', 'advanced'),
  card('lld-library-1', 'Library Lending, Step 1'),
  card('lld-library-2', 'Library Lending, Step 2'),
  card('lld-parking-lot-1', 'Parking Lot, Step 1: Spots and Fees'),
  card('lld-parking-lot-2', 'Parking Lot, Step 2: Swap the Pricing'),
  card('two-sum', 'Two Sum', 'arrays-and-hashing', 'beginner'),
  card('top-k', 'Top K', 'arrays-and-hashing', 'intermediate'),
  card('lonely-2', 'A lone numbered one', 'arrays-and-hashing', 'advanced')
];

test('a slug that ends in a number is a step', () => {
  assert.deepEqual(stepOf('lld-library-3'), { base: 'lld-library', step: 3 });
  assert.equal(stepOf('two-sum'), null);
  assert.equal(ladderName('Parking Lot, Step 2: Swap the Pricing'), 'Parking Lot');
  assert.equal(ladderName('Library Lending, Step 1'), 'Library Lending');
  assert.equal(ladderName('Two Sum'), 'Two Sum');
});

test('a ladder is the steps with the same name in the same topic, in step order', () => {
  const ladder = ladderOf('lld-library-2', CARDS);
  assert.equal(ladder.name, 'Library Lending');
  assert.deepEqual(ladder.steps.map((c) => c.slug), ['lld-library-1', 'lld-library-2', 'lld-library-3']);
  assert.equal(ladder.index, 1);
  assert.equal(ladderOf('two-sum', CARDS), null);
  assert.equal(ladderOf('lonely-2', CARDS), null, 'one step is not a ladder');
  assert.equal(ladderOf('missing-1', CARDS), null);
  assert.equal(ladderOf('lld-library-1', []), null);
});

test('a problem on a ladder is placed on the ladder, any other among the problems of its topic', () => {
  const groups = groupByTopic(CARDS, {}, [{ id: 'arrays-and-hashing', label: 'Arrays & hashing' }], ['beginner', 'intermediate', 'advanced']);
  const onLadder = placeOf('lld-library-3', CARDS, groups);
  assert.equal(onLadder.kind, 'ladder');
  assert.equal(onLadder.index, 2);
  assert.equal(onLadder.total, 3);
  assert.equal(onLadder.next, null);
  assert.equal(onLadder.prev.slug, 'lld-library-2');
  const plain = placeOf('top-k', CARDS, groups);
  assert.equal(plain.kind, 'topic');
  assert.equal(plain.name, 'Arrays & hashing');
  assert.deepEqual([plain.index, plain.total, plain.prev.slug, plain.next.slug], [1, 3, 'two-sum', 'lonely-2']);
  const nowhere = placeOf('nothing', CARDS, groups);
  assert.deepEqual([nowhere.kind, nowhere.index, nowhere.total, nowhere.prev, nowhere.next], ['topic', -1, 0, null, null]);
});

test('around gives the neighbours and nothing past either end', () => {
  const list = [card('a', 'A'), card('b', 'B'), card('c', 'C')];
  assert.deepEqual([around(list, 'a').prev, around(list, 'a').next.slug], [null, 'b']);
  assert.deepEqual([around(list, 'c').prev.slug, around(list, 'c').next], ['b', null]);
});

test('the ticks come from the reader\'s marks', () => {
  const list = withStatus(CARDS.slice(0, 3), { [codeKey('lld-library-1')]: 'done', [codeKey('lld-library-2')]: 'wip' });
  assert.deepEqual(list.map((c) => c.status), ['todo', 'done', 'wip']);
  assert.deepEqual(withStatus(null, {}), []);
});
