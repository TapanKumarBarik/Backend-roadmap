import test from 'node:test';
import assert from 'node:assert/strict';
import { HAND, LLAMA, LLAMA_K, LLAMA_Q, angleRows, compareWithAdded, fullTurns, headScore, headScorePaired, norm, pairScore, pairUp, ropeHalves, ropeInterleaved, speed, wavelength } from './genaiRope.js';

// The expected numbers are the ones lesson 11 of track 02 prints: Section 2 and part 1 of its program (the 2D pair, theta = 0.3), part 5 and 6 (angles at head width 128), Step A
// (two public configs) and Step B (the library's Llama rotary code with the Llama 3 8B config, torch.manual_seed(0), one query and one key of width 128).

test('hand example: q = (1.0, 0.5), k = (0.3, -0.8), theta = 0.3, three positions apart gives 0.6820, the same at (0, 3), (10, 13) and (100, 103)', () => {
  for (const [m, n] of [[0, 3], [10, 13], [100, 103]]) {
    const r = pairScore(m, n);
    assert.equal(r.score.toFixed(6), '0.682000', `(${m}, ${n})`);
    assert.equal(r.fromOffset.toFixed(4), '0.6820');
    assert.equal(r.normRq.toFixed(6), '1.118034');
    assert.ok(Math.abs(r.score - r.fromOffset) < 1e-9);
  }
  assert.deepEqual(HAND, { q: [1.0, 0.5], k: [0.3, -0.8], theta: 0.3 });
});

test('hand example, by hand: R_0.9 k = (0.8131, -0.2623) and the score of q against it is 0.6820', () => {
  const r = pairScore(0, 3);
  assert.equal(r.rk[0].toFixed(4), '0.8131');
  assert.equal(r.rk[1].toFixed(4), '-0.2623');
  assert.equal(r.angleBetween.toFixed(1), '0.9');
});

test('the score changes when the offset changes, and a rotation leaves both lengths alone', () => {
  const near = pairScore(0, 3).score;
  const far = pairScore(0, 4).score;
  assert.notEqual(near.toFixed(4), far.toFixed(4));
  const r = pairScore(37, 52);
  assert.ok(Math.abs(r.normRq - r.normQ) < 1e-12 && Math.abs(r.normRk - r.normK) < 1e-12);
});

test('Step B: the Llama 3 8B head (128 numbers, base 500,000), pairs 7 apart: 4.43793 at (0, 7), (10, 17), (1000, 1007) and (8000, 8007)', () => {
  assert.equal(LLAMA_Q.length, 128);
  assert.equal(LLAMA_K.length, 128);
  assert.equal(LLAMA.base, 500000);
  for (const [m, n] of [[0, 7], [10, 17], [1000, 1007], [8000, 8007], [100, 107]]) assert.equal(headScore(m, n, 'halves').score.toFixed(5), '4.43793', `(${m}, ${n})`);
});

test('Step B: the length of q is 11.76874 before and after rotation to position 8,000', () => {
  const r = headScore(8000, 8007);
  assert.equal(norm(LLAMA_Q).toFixed(5), '11.76874');
  assert.equal(r.normQ.toFixed(5), '11.76874');
  assert.equal(r.normRq.toFixed(5), '11.76874');
});

test('Step B: the interleaved formula on the vectors as they are gives 11.95757 at (100, 107); after pairing i with i + d/2 it gives 4.43793 like the library', () => {
  assert.equal(headScore(100, 107, 'interleaved').score.toFixed(5), '11.95757');
  assert.equal(headScorePaired(100, 107).toFixed(5), '4.43793');
  assert.equal(pairUp([0, 1, 2, 3]).join(), '0,2,1,3', 'coordinates (i, i + d/2) become neighbours');
  assert.equal(ropeInterleaved(pairUp(LLAMA_Q), 5, 500000).length, 128);
});

test('the two layouts are the same mathematics: halves applied to a vector equals interleaved applied to the regrouped vector, up to the regrouping', () => {
  const a = ropeHalves(LLAMA_Q, 9, 500000);
  const b = ropeInterleaved(pairUp(LLAMA_Q), 9, 500000);
  assert.deepEqual(pairUp(a).map((x) => x.toFixed(9)), b.map((x) => x.toFixed(9)));
});

test('Step B: the head has 64 pairs with speeds from 1.0000 down to 2.455e-06 at base 500,000', () => {
  assert.equal(speed(0, 128, 500000), 1);
  assert.equal(speed(63, 128, 500000).toExponential(3), '2.455e-6');
});

test('part 5: at head width 128, 46 of 64 pairs turn fully within 4,096 positions at base 10,000 (longest wavelength 54,410) and 32 at base 500,000 (2,559,196)', () => {
  const a = fullTurns(128, 10000, 4096);
  const b = fullTurns(128, 500000, 4096);
  assert.equal(a.done, 46);
  assert.equal(a.pairs, 64);
  assert.equal(Math.round(a.longest), 54410);
  assert.equal(b.done, 32);
  assert.equal(Math.round(b.longest), 2559196);
});

test('Step A: Llama 3 8B (base 500,000, 8,192 positions) has 35 of 64 pairs turning fully inside its context, Mistral 7B (base 10,000, 32,768) 60 of 64', () => {
  assert.equal(fullTurns(128, 500000, 8192).done, 35);
  assert.equal(fullTurns(128, 10000, 32768).done, 60);
  assert.ok(wavelength(0, 128, 10000) - 2 * Math.PI < 1e-12);
});

test('part 6: head width 128, base 10,000, trained on 4,096 positions run at 8,192: the largest angle of pairs 0, 16, 32, 48, 63 as seen, as is, and with positions halved', () => {
  const rows = angleRows(128, 10000, 4096, 8192);
  assert.deepEqual(rows.map((r) => r.pair), [0, 16, 32, 48, 63]);
  const four = (x) => x.toFixed(4);
  const expected = [
    ['4095.0000', '8191.0000', '4095.5000'],
    ['409.5000', '819.1000', '409.5500'],
    ['40.9500', '81.9100', '40.9550'],
    ['4.0950', '8.1910', '4.0955'],
    ['0.4729', '0.9459', '0.4729']
  ];
  rows.forEach((r, i) => assert.deepEqual([four(r.seen), four(r.asIs), four(r.scaled)], expected[i], `pair ${r.pair}`));
  assert.ok(rows.every((r) => r.beyond));
});

test('with no extension (target no longer than the training length) nothing is beyond training and the scale is 1', () => {
  const rows = angleRows(128, 10000, 8192, 4096);
  assert.ok(rows.every((r) => !r.beyond));
  assert.ok(rows.every((r) => Math.abs(r.scaled - r.asIs) < 1e-12));
});

test('part 2: head width 8, positions 3 apart, the RoPE score is 3.397155 at (0, 3), (10, 13), (100, 103), (1000, 1003); the added-vector score is -3.744333, -2.357111, -1.604994, -3.657666', () => {
  const printed = [[0, 3, '-3.744333'], [10, 13, '-2.357111'], [100, 103, '-1.604994'], [1000, 1003, '-3.657666']];
  for (const [m, n, added] of printed) {
    const r = compareWithAdded(m, n);
    assert.equal(r.rope.toFixed(6), '3.397155', `rope (${m}, ${n})`);
    assert.equal(r.added.toFixed(6), added, `added (${m}, ${n})`);
  }
});

test('Step 4: doubling the base from 10,000 to 20,000 leaves pair 0 at 8,191 and brings pair 63 to 0.4781 (688.7783, 57.9191 and 4.8704 for pairs 16, 32, 48)', () => {
  const rows = angleRows(128, 10000, 4096, 8192);
  assert.deepEqual(rows.map((r) => r.doubled.toFixed(4)), ['8191.0000', '688.7783', '57.9191', '4.8704', '0.4781']);
});
