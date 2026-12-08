import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesFilters, filtersFromQuery, queryFromFilters, noFilters, anyFilter } from './filter.js';

const row = { topic: 'graphs-and-backtracking', status: 'todo', difficulty: 'Hard', kind: 'code', text: 'word ladder find the shortest transformation between two words google' };

test('a row passes when every choice matches it, and the search words may come in any order', () => {
  assert.equal(matchesFilters(row, noFilters()), true);
  assert.equal(matchesFilters(row, { ...noFilters(), topic: 'graphs-and-backtracking', status: 'todo', difficulty: 'Hard', kind: 'code' }), true);
  assert.equal(matchesFilters(row, { ...noFilters(), topic: 'dynamic-programming' }), false);
  assert.equal(matchesFilters(row, { ...noFilters(), status: 'exists' }), false);
  assert.equal(matchesFilters(row, { ...noFilters(), difficulty: 'Easy' }), false);
  assert.equal(matchesFilters(row, { ...noFilters(), kind: 'quiz' }), false);
  assert.equal(matchesFilters(row, { ...noFilters(), search: 'shortest GOOGLE' }), true, 'case does not matter');
  assert.equal(matchesFilters(row, { ...noFilters(), search: 'google  ladder' }), true, 'nor does order, nor extra spaces');
  assert.equal(matchesFilters(row, { ...noFilters(), search: 'ladder amazon' }), false, 'every word must be there');
});

test('the filters live in the address and come back out of it', () => {
  assert.equal(queryFromFilters(noFilters()), '');
  assert.equal(queryFromFilters({ ...noFilters(), topic: 'arrays-and-hashing', status: 'exists' }), '?topic=arrays-and-hashing&status=exists');
  assert.equal(queryFromFilters({ ...noFilters(), search: 'two sum & more' }), '?q=two+sum+%26+more');
  assert.deepEqual(filtersFromQuery('?topic=arrays-and-hashing&status=exists&q=two+sum'), { search: 'two sum', topic: 'arrays-and-hashing', status: 'exists', difficulty: '', kind: '' });
  assert.deepEqual(filtersFromQuery(''), noFilters());
  const mine = { search: 'a b', topic: 't', status: 'todo', difficulty: 'Easy', kind: 'quiz' };
  assert.deepEqual(filtersFromQuery(queryFromFilters(mine)), mine, 'what goes in comes out');
  assert.equal(anyFilter(noFilters()), false);
  assert.equal(anyFilter({ ...noFilters(), kind: 'code' }), true);
});
