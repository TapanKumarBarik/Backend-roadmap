import assert from 'node:assert/strict';
import test from 'node:test';
import { experiments, fork, mappedRow, slot } from './pagedWorkshop.js';

const lab = Object.fromEntries(experiments.map(x => [x.name, x.run]));

test('physical placement preserves offsets and attention with nonuniform scores', () => {
  assert.equal(slot([5, 1, 7], 4, 9), 29);
  assert.equal(slot([5, 1, 7, 3], 4, 12), 12);
  for (const size of [1, 2, 4, 8, 16]) {
    for (let n = 1; n <= 65; n++) {
      const records = Array.from({ length: n }, (_, i) => [1000 + i % 7, i - 3]);
      const weights = records.map(([x]) => Math.exp(x - 1006));
      const ref = records.reduce((a, [, v], i) => a + weights[i] * v, 0) / weights.reduce((a, x) => a + x);
      const table = Array.from({ length: Math.ceil(n / size) }, (_, i) => (i * 13 + n) % 71);
      assert.ok(Math.abs(mappedRow(table, size, records, 1).output - ref) < 1e-10);
    }
  }
});

test('tail masking and fork protection reproduce the two deliberate bugs', () => {
  for (let p = 1; p <= 4; p++) {
    assert.equal(lab['Mask test'](p, false).answer, 'Attention output 5.5');
    assert.equal(lab['Mask test'](p, true).answer, 'Attention output 21.25');
  }
  assert.deepEqual(fork(true), [[7, 'D'], [1, 'T']]);
  assert.deepEqual(fork(false), [[1, 'T'], [1, 'T']]);
});

test('admission, scheduling and cache reuse honor resource boundaries', () => {
  for (let n = 1; n <= 10; n++) {
    assert.equal(lab['Free space'](n, false).answer.startsWith('Admitted'), n <= 4);
    assert.equal(lab['Free space'](n, true).answer.startsWith('Admitted'), n <= 8);
  }
  assert.match(lab.Pressure(13, false).answer, /must wait/);
  assert.match(lab.Pressure(13, true).answer, /4 free/);
  assert.match(lab.Batching(true).answer, /5 rounds/);
  assert.match(lab.Prefix(10, true).answer, /^8 reusable/);
  assert.match(lab.Prefix(10, false).answer, /^0 reusable/);
  assert.match(lab.Capacity(200, false).answer, /over capacity/);
  assert.match(lab.Capacity(200, true).answer, /fits/);
  for (const item of experiments) {
    for (const side of [2, 3]) {
      const params = item.controls.map(spec => typeof spec[1] === 'boolean' ? side === 2 :
        Array.isArray(spec[2]) ? spec[2].at(side === 2 ? 0 : -1) : spec[side]);
      assert.doesNotMatch(JSON.stringify(item.run(...params)), /NaN|Infinity|null|undefined/);
    }
  }
});
