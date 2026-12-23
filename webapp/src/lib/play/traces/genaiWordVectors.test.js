import test from 'node:test';
import assert from 'node:assert/strict';
import { ANALOGIES, MAP_DIRECTIONS, MAP_WORDS, GROUPS, analogy, cosine, model, neighbourShare, vectorOf } from './genaiWordVectors.js';

// The expected numbers below were computed apart from this code, in Python with numpy (np.linalg.svd of the same PPMI table, same corpus, same window).

test('the corpus makes 77 words and 1,044 counted pairs, and the 24 map words are all in it', () => {
  const m = model();
  assert.equal(m.vocab.length, 77);
  assert.equal(m.pairs, 1044);
  assert.equal(MAP_WORDS.length, 24);
  assert.ok(GROUPS.every((g) => g.words.length === 6));
  for (const w of MAP_WORDS) assert.ok(m.at.has(w), w);
  assert.equal(m.counts[m.at.get('king')][m.at.get('queen')], 2);
  assert.equal(m.counts[m.at.get('dog')][m.at.get('cat')], 3);
  assert.equal(m.counts.flat().filter((c) => c > 0).length, 709);
  assert.equal(m.table.flat().filter((c) => c > 0).length, 705);
  assert.ok(m.counts.every((row, i) => row.every((c, j) => c === m.counts[j][i])), 'the count table is symmetric');
});

test('the singular values are the ones numpy gives', () => {
  const { values } = model();
  [17.6119, 16.2956, 12.8624, 12.356, 11.9938, 9.2852].forEach((v, i) => assert.ok(Math.abs(values[i] - v) < 5e-4, `value ${i}: ${values[i]}`));
  assert.ok(values.every((v, i) => i === 0 || v <= values[i - 1] + 1e-12), 'sorted, largest first');
});

test('the directions are unit length, at right angles, and rebuild the table', () => {
  const { vectors, values, table } = model();
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  assert.ok(Math.abs(dot(vectors[0], vectors[0]) - 1) < 1e-9);
  assert.ok(Math.abs(dot(vectors[0], vectors[3])) < 1e-9);
  assert.ok(Math.abs(dot(vectors[7], vectors[20])) < 1e-9);
  // all 77 directions together give back the PPMI table: sum over d of (+/-) value * u_d u_d^T (the sign is that of the eigenvalue, which is lost in the SVD's singular value, so check the squares)
  let worst = 0;
  for (let i = 0; i < 77; i += 1) for (let j = 0; j < 77; j += 1) {
    let sum = 0;
    for (let d = 0; d < 77; d += 1) sum += values[d] * values[d] * vectors[d][i] * vectors[d][j];
    let sq = 0;
    for (let k = 0; k < 77; k += 1) sq += table[i][k] * table[k][j];
    worst = Math.max(worst, Math.abs(sum - sq));
  }
  assert.ok(worst < 1e-8, `table squared differs by ${worst}`);
});

test('king - man + woman: with 2 directions it is crown (0.9995), with 8 it is queen (0.9664), as numpy says', () => {
  const two = analogy('king', 'man', 'woman', 2);
  assert.deepEqual(two.ranked.map((r) => r.word), ['crown', 'france', 'italy']);
  assert.ok(Math.abs(two.ranked[0].cosine - 0.9995) < 5e-4);
  const eight = analogy('king', 'man', 'woman', 8);
  assert.deepEqual(eight.ranked.map((r) => r.word), ['queen', 'throne', 'crown']);
  assert.ok(Math.abs(eight.ranked[0].cosine - 0.9664) < 5e-4);
  assert.ok(Math.abs(eight.ranked[1].cosine - 0.8498) < 5e-4);
});

test('where the analogy fails: London - England + France at 8 directions puts Rome (0.988) above Paris (0.9795)', () => {
  const r = analogy('london', 'england', 'france', 8).ranked;
  assert.deepEqual(r.map((x) => x.word), ['rome', 'paris', 'italy']);
  assert.ok(Math.abs(r[0].cosine - 0.988) < 5e-4);
  assert.ok(Math.abs(r[1].cosine - 0.9795) < 5e-4);
});

test('more of the other analogies, against numpy', () => {
  assert.deepEqual(analogy('prince', 'boy', 'girl', 8).ranked.map((r) => r.word), ['princess', 'throne', 'queen']);
  assert.deepEqual(analogy('lion', 'cat', 'dog', 4).ranked.map((r) => r.word), ['wolf', 'girl', 'boy']);
  assert.ok(Math.abs(analogy('lion', 'cat', 'dog', 4).ranked[0].cosine - 0.9919) < 5e-4);
  const f = analogy('father', 'man', 'woman', 16).ranked;
  assert.deepEqual(f.map((r) => r.word), ['mother', 'girl', 'boy']);
  assert.ok(Math.abs(f[0].cosine - 0.6958) < 5e-4);
});

test('how many of the six offered analogies come out right at each number of directions', () => {
  const right = (dims) => ANALOGIES.filter((a) => analogy(a.a, a.b, a.c, dims).ranked[0].word === a.answer).length;
  assert.deepEqual([2, 4, 8, 12, 16].map(right), [2, 3, 5, 4, 6]);
});

test('the input words are never offered as the answer', () => {
  for (const a of ANALOGIES) {
    const words = analogy(a.a, a.b, a.c, 8, 21).ranked.map((r) => r.word);
    assert.equal(words.length, 21);
    for (const w of [a.a, a.b, a.c]) assert.ok(!words.includes(w));
  }
});

test('vectors: the length of a word vector, a few cosines, and the two directions a map uses', () => {
  const k = vectorOf('king', 4);
  assert.deepEqual(k.map((x) => Math.round(Math.abs(x) * 1e4) / 1e4), [0.334, 0.6221, 0.6548, 0.1215]);
  assert.ok(Math.abs(cosine(vectorOf('king', 4), vectorOf('queen', 4)) - 0.99993) < 1e-4);
  assert.ok(Math.abs(cosine(vectorOf('king', 4), vectorOf('dog', 4)) - -0.02914) < 1e-4);
  assert.deepEqual(MAP_DIRECTIONS, [[1, 2], [2, 3], [3, 4]]);
  for (const d of MAP_DIRECTIONS) assert.equal(neighbourShare(d), 24, 'every word has a neighbour from its own group in the 2-D map');
});
