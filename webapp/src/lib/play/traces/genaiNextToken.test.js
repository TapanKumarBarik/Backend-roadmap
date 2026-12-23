import test from 'node:test';
import assert from 'node:assert/strict';
import { TABLES, draw, entropyBits, pipeline, softmax } from './genaiNextToken.js';

// The expected numbers were computed apart from this code, in Python (the same pipeline, and a Python copy of the seeded generator). The first table and the top-p numbers
// are also the ones printed in lesson 16 of track 01.
const near = (a, b, eps = 5e-5) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const finals = (opts, table = TABLES.spread) => pipeline(table, opts).rows.map((r) => r.final);

test('temperature 1, nothing cut: the probabilities of lesson 16 (0.3933, 0.2636, 0.1767, 0.0794, 0.0532, 0.0239, 0.0072, 0.0026)', () => {
  finals({ temperature: 1 }).forEach((p, i) => near(p, [0.3933, 0.2636, 0.1767, 0.0794, 0.0532, 0.0239, 0.0072, 0.0026][i]));
  near(finals({ temperature: 1 }).reduce((a, b) => a + b, 0), 1, 1e-12);
});

test('top-p 0.90 keeps 4 tokens and renormalises them to 0.4307, 0.2887, 0.1935, 0.0870, as lesson 16 prints', () => {
  const r = pipeline(TABLES.spread, { temperature: 1, topP: 0.9 });
  assert.equal(r.kept, 4);
  near(r.massP, 0.913, 5e-4);
  r.rows.slice(0, 4).forEach((row, i) => near(row.final, [0.4307, 0.2887, 0.1935, 0.087][i]));
  r.rows.slice(4).forEach((row) => assert.equal(row.final, 0));
  assert.deepEqual(r.rows.slice(0, 4).map((row) => Math.round(row.running * 1e4) / 1e4), [0.3933, 0.6569, 0.8336, 0.913]);
  assert.equal(r.rows[4].running, null, 'the walk stopped before sat');
});

test('top-p 0.95 keeps 5 (sat is kept), and when one token has 0.9963 top-p keeps only that one', () => {
  assert.equal(pipeline(TABLES.spread, { temperature: 1, topP: 0.95 }).kept, 5);
  const sure = pipeline(TABLES.sure, { temperature: 1, topP: 0.9 });
  assert.equal(sure.kept, 1);
  near(softmax([9, 3, 2, 1], 1)[0], 0.9963, 5e-5); // lesson 16's four-token case
  near(sure.rows[0].p, 0.9961, 5e-5); // with eight tokens (the last four are tiny) it is a little less
  assert.equal(sure.rows[0].final, 1);
});

test('top-k 3 keeps the, a, cat and renormalises them to 0.4718, 0.3162, 0.2120', () => {
  const r = pipeline(TABLES.spread, { temperature: 1, topK: 3 });
  assert.equal(r.kept, 3);
  [0.4718, 0.3162, 0.212, 0, 0].forEach((p, i) => near(r.rows[i].final, p));
});

test('temperature 0.5 and 2 reshape the table as numpy says', () => {
  [0.5833, 0.2621, 0.1178, 0.0238, 0.0107, 0.0022, 0.0002, 0].forEach((p, i) => near(finals({ temperature: 0.5 })[i], p));
  [0.2815, 0.2304, 0.1887, 0.1265, 0.1035, 0.0694, 0, 0].forEach((p, i) => near(finals({ temperature: 2, topP: 0.9 })[i], p));
  // lesson 16: for logits [4, 3, 1, 0] the top two probabilities are 0.6964 / 0.2562 at T = 1, 0.8786 / 0.1189 at 0.5 and 0.5089 / 0.3087 at 2
  [[1, 0.6964, 0.2562], [0.5, 0.8786, 0.1189], [2, 0.5089, 0.3087]].forEach(([t, a, b]) => { const p = softmax([4, 3, 1, 0], t); near(p[0], a); near(p[1], b); });
  near(entropyBits(softmax([4, 3, 1, 0], 1)), 1.115, 5e-4);
});

test('both filters together: T 0.7, top-k 5, top-p 0.8 keeps 3 tokens with 0.5309, 0.2998, 0.1693', () => {
  const r = pipeline(TABLES.spread, { temperature: 0.7, topK: 5, topP: 0.8 });
  assert.equal(r.kept, 3);
  [0.5309, 0.2998, 0.1693].forEach((p, i) => near(r.rows[i].final, p));
  near(r.rows[0].p, 0.4842);
  near(r.rows[0].pK, 0.4895);
});

test('temperature 0 is greedy: all the weight on the top token', () => {
  assert.deepEqual(finals({ temperature: 0 }), [1, 0, 0, 0, 0, 0, 0, 0]);
});

test('drawing 1000 with seed 1 and 2 gives the counts the Python copy gives', () => {
  const rows = (opts) => pipeline(TABLES.spread, opts).rows;
  assert.deepEqual(draw(rows({ temperature: 1 }), 1000, 1), [409, 264, 170, 73, 48, 25, 9, 2]);
  assert.deepEqual(draw(rows({ temperature: 1 }), 1000, 2), [393, 244, 189, 87, 54, 25, 7, 1]);
  assert.deepEqual(draw(rows({ temperature: 1, topP: 0.9 }), 1000, 1), [450, 290, 176, 84, 0, 0, 0, 0]);
  assert.deepEqual(draw(rows({ temperature: 2, topP: 0.9 }), 1000, 1), [283, 238, 200, 119, 93, 67, 0, 0]);
  assert.deepEqual(draw(rows({ temperature: 0.7, topK: 5, topP: 0.8 }), 1000, 2), [519, 304, 177, 0, 0, 0, 0, 0]);
  assert.equal(draw(rows({ temperature: 1 }), 1000, 7).reduce((a, b) => a + b, 0), 1000);
});
