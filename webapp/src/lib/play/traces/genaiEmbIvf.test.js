import test from 'node:test';
import assert from 'node:assert/strict';
import { K, LISTS, N, NPROBES, NQ, build, listSizes, meanAt, probes } from './genaiEmbIvf.js';
import { dot, pyFixed } from './genaiEmbMath.js';

// Expected values are what lesson 13 printed for the program of Section 4 (random.seed(13), 2,000 vectors, 50 queries, k = 10, 30 lists): the list sizes and the four rows of the recall table.

test('the data has the lesson\'s shape: 2,000 vectors, 50 queries, 30 lists that hold every vector once', () => {
  const { data, queries, cent, lists } = build();
  assert.equal(data.length, N);
  assert.equal(queries.length, NQ);
  assert.equal(new Set(cent).size, LISTS);
  assert.equal([...lists.values()].reduce((s, l) => s + l.length, 0), N);
});

test('list sizes: min 33, max 102', () => {
  assert.deepEqual(listSizes(), { min: 33, max: 102 });
});

test('the recall table: nprobe 1, 2, 4, 8 give mean recall@10 0.270, 0.418, 0.620, 0.820', () => {
  assert.deepEqual(NPROBES.map((n) => pyFixed(meanAt(n).recall, 3)), ['0.270', '0.418', '0.620', '0.820']);
});

test('the recall table: vectors scored 99, 165, 306, 576 and the share of exact 5%, 8%, 15%, 29%', () => {
  assert.deepEqual(NPROBES.map((n) => pyFixed(meanAt(n).scored, 0)), ['99', '165', '306', '576']);
  assert.deepEqual(NPROBES.map((n) => `${pyFixed(meanAt(n).share * 100, 0)}%`), ['5%', '8%', '15%', '29%']);
});

test('the counting shortcut equals the lesson\'s own approx(): score the candidates, keep the top 10, intersect with the exact top 10', () => {
  const { data, queries, cent, lists, per } = build();
  let sum = 0;
  for (let qi = 0; qi < NQ; qi += 1) {
    const cand = per[qi].order.slice(0, 4).flatMap((c) => lists.get(c));
    const top = cand.slice().sort((a, b) => dot(queries[qi], data[b]) - dot(queries[qi], data[a])).slice(0, K);
    const literal = top.filter((id) => per[qi].exact.includes(id)).length / K;
    assert.equal(probes(qi)[3].recall, literal, `query ${qi}`);
    assert.equal(probes(qi)[3].scored, cand.length + cent.length, `query ${qi}`);
    sum += literal;
  }
  assert.equal(pyFixed(sum / NQ, 3), '0.620');
});

test('probing every list finds every true neighbour, scoring all 2,000 vectors and the 30 centre comparisons', () => {
  const all = probes(7);
  assert.equal(all.length, LISTS);
  assert.equal(all.at(-1).recall, 1);
  assert.equal(all.at(-1).scored, N + LISTS);
});

test('recall and cost only rise as more lists are probed', () => {
  for (let qi = 0; qi < NQ; qi += 1) {
    const p = probes(qi);
    for (let i = 1; i < p.length; i += 1) { assert.ok(p[i].hits >= p[i - 1].hits); assert.ok(p[i].scored > p[i - 1].scored); }
  }
});

test('the exact top 10 of a query is 10 distinct vectors', () => {
  assert.equal(new Set(build().per[0].exact).size, K);
});
