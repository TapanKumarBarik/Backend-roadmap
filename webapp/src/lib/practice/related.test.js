import test from 'node:test';
import assert from 'node:assert/strict';
import { relatedProblems, relatedRefs } from './related.js';
import { codeKey } from './progressKeys.js';

const LEVELS = ['beginner', 'intermediate', 'advanced'];
const card = (slug, topic, difficulty, title = slug) => ({ slug, title, topic, difficulty, description: `${slug} in one line` });
const CARDS = [
  card('base62', 'backend', 'beginner'),
  card('snowflake', 'distributed', 'intermediate'),
  card('lru', 'backend', 'intermediate'),
  card('queue', 'backend', 'intermediate'),
  card('pool', 'backend', 'advanced'),
  card('event-bus', 'backend', 'beginner'),
  card('bloom', 'distributed', 'intermediate')
];
const base62 = (related) => ({ slug: 'base62', topic: 'backend', difficulty: 'beginner', related });
const slugs = (list) => list.map((p) => p.slug);

test('a related problem is written as its slug, or as { slug, why }', () => {
  assert.deepEqual(relatedRefs(['a', { slug: 'b', why: 'Same idea.' }, { slug: 'c' }, null, 7]), [{ slug: 'a', why: '' }, { slug: 'b', why: 'Same idea.' }, { slug: 'c', why: '' }]);
  assert.deepEqual(relatedRefs(undefined), []);
});

test('the picked problems come first, in the file\'s order and with their reasons, even from another topic', () => {
  const list = relatedProblems(base62([{ slug: 'bloom', why: 'Is a code taken?' }, 'snowflake']), CARDS, {}, LEVELS);
  assert.deepEqual(slugs(list).slice(0, 2), ['bloom', 'snowflake']);
  assert.equal(list[0].why, 'Is a code taken?');
  assert.equal(list[0].picked, true);
  assert.equal(list[1].why, '');
  assert.equal(list.length, 4, 'the topic fills the rest');
  assert.ok(list.slice(2).every((p) => !p.picked && p.topic === 'backend'));
});

test('the topic fills in unsolved first, then nearest in difficulty; never the problem itself, never one twice', () => {
  const marks = { [codeKey('event-bus')]: 'done', [codeKey('pool')]: 'wip' };
  const list = relatedProblems(base62(['lru']), CARDS, marks, LEVELS);
  assert.deepEqual(slugs(list), ['lru', 'pool', 'queue', 'event-bus'], 'tried (pool) before new (queue) before solved (event-bus)');
  assert.deepEqual(list.map((p) => p.status), ['todo', 'wip', 'todo', 'done']);
  assert.deepEqual(slugs(relatedProblems(base62(), CARDS, {}, LEVELS)), ['event-bus', 'lru', 'queue', 'pool'], 'nothing picked: same level first, then the next one up');
});

test('every picked problem shows, even past the usual four; a slug the catalog does not have is skipped', () => {
  const list = relatedProblems(base62(['snowflake', 'bloom', 'lru', 'queue', 'pool', 'gone', 'base62']), CARDS, {}, LEVELS);
  assert.deepEqual(slugs(list), ['snowflake', 'bloom', 'lru', 'queue', 'pool']);
  assert.deepEqual(relatedProblems(null, CARDS, {}, LEVELS), []);
  assert.deepEqual(relatedProblems(base62(), null, {}, LEVELS), []);
});
