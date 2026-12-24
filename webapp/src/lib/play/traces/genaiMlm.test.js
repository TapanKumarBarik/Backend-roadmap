import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_RATE, LESSON_SEED, LESSON_SENTENCE, drawsFor, expectedScored, framed, streamCounts, VOCAB } from './genaiMlm.js';

// The expected text is what the program of lesson 01 of the landmark-models track (bert_masking.py, Section 4) printed, run with Python 3.13: three corruptions of one
// sentence at rate 0.30 from random.Random(7), and the counts over a stream of 100,000 words from random.Random(0).

test('the vocabulary has 30 words, as the lesson\'s program', () => {
  assert.equal(VOCAB.length, 30);
});

test('the three corruptions of the lesson\'s sentence with seed 7 at rate 0.30 are the three the lesson prints', () => {
  const tokens = framed(LESSON_SENTENCE);
  assert.equal(tokens.join(' '), '[CLS] the capital of france is paris and its largest river is the seine [SEP]');
  const draws = drawsFor(tokens, LESSON_SEED, LESSON_RATE, 3);
  assert.deepEqual(draws.map((d) => d.text), [
    '[CLS] the [MASK] [MASK] france [MASK] [MASK] [MASK] its largest [MASK] is the seine [SEP]',
    '[CLS] the capital river france is paris and its [MASK] [MASK] is the seine [SEP]',
    '[CLS] the capital of france is paris [MASK] its [MASK] river is the seine [SEP]'
  ]);
  assert.deepEqual(draws.map((d) => d.list), [
    "[(2, 'capital'), (3, 'of'), (5, 'is'), (6, 'paris'), (7, 'and'), (10, 'river')]",
    "[(3, 'of'), (9, 'largest'), (10, 'river')]",
    "[(7, 'and'), (9, 'largest')]"
  ]);
  assert.equal(draws[1].scored[0].kind, 'random', 'in the second input place 3 shows river where the sentence has of: a random replacement');
  assert.equal(draws[1].scored[0].shown, 'river');
  assert.equal(drawsFor(tokens, LESSON_SEED, LESSON_RATE, 8).slice(0, 3).map((d) => d.text).join('|'), draws.map((d) => d.text).join('|'), 'more draws continue the same stream');
});

test('[CLS] and [SEP] are never chosen, whatever the seed', () => {
  const tokens = framed('a b c d e f g h');
  for (let seed = 0; seed < 50; seed += 1) {
    for (const d of drawsFor(tokens, seed, 0.9, 3)) {
      assert.equal(d.inputs[0], '[CLS]');
      assert.equal(d.inputs.at(-1), '[SEP]');
      assert.ok(d.scored.every((s) => s.index > 0 && s.index < tokens.length - 1));
    }
  }
});

test('over 100,000 words from seed 0: 14,997 chosen (15.0%), 11,990 masked (79.9%), 1,436 random (9.6%), 1,571 unchanged (10.5%), 12.0% of the text a literal [MASK]', () => {
  const c = streamCounts(100000);
  assert.deepEqual([c.chosen, c.masked, c.random, c.unchanged], [14997, 11990, 1436, 1571]);
  assert.equal((100 * c.chosenShare).toFixed(1), '15.0');
  assert.deepEqual([c.maskedShare, c.randomShare, c.unchangedShare].map((x) => (100 * x).toFixed(1)), ['79.9', '9.6', '10.5']);
  assert.equal((100 * c.literalShare).toFixed(1), '12.0');
  assert.equal(c.masked + c.random + c.unchanged, c.chosen);
});

test('smaller streams are their own runs and drift toward 15% and 80/10/10 as they grow', () => {
  const sizes = [100, 1000, 10000, 100000];
  const runs = sizes.map((n) => streamCounts(n));
  assert.deepEqual(runs.map((r) => r.size), sizes);
  assert.deepEqual(streamCounts(1000), streamCounts(1000), 'the same seed, the same run');
  assert.notDeepEqual(streamCounts(1000, 1), streamCounts(1000), 'another seed, another run');
  const off = (r) => Math.abs(r.maskedShare - 0.8) + Math.abs(r.randomShare - 0.1) + Math.abs(r.unchangedShare - 0.1);
  assert.ok(off(runs[3]) < off(runs[0]), 'the 100,000-word run is closer to 80/10/10 than the 100-word one');
  assert.ok(Math.abs(runs[3].chosenShare - 0.15) < 0.005);
});

test('a 512-token sequence has 76.8 scored places on average', () => {
  assert.equal(expectedScored(512).toFixed(1), '76.8');
});
