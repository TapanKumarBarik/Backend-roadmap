import test from 'node:test';
import assert from 'node:assert/strict';
import { workCounts, trainHead, allocation, capacity, experiments } from './kvWorkshop.js';

test('prefill supplies prediction one, including a single-token reply', () => {
  assert.deepEqual(workCounts(3, 3), { stored: 5, rebuilt: 12, pairs: 31, cachedPairs: 15 });
  assert.deepEqual(workCounts(4, 1), { stored: 4, rebuilt: 4, pairs: 10, cachedPairs: 10 });
});

test('train example agrees with the Python replay', () => {
  const head = trainHead(10, 1), edited = trainHead(20, 1);
  assert.equal(head.output.toFixed(2), '14.45');
  assert.deepEqual(head.weights, edited.weights);
  assert.equal(edited.output.toFixed(2), '16.70');
  assert.notDeepEqual(trainHead(20, 3).weights, head.weights);
});

test('whole blocks are charged separately and reservations include the reply', () => {
  assert.deepEqual(allocation(2, false), { blocks: [3, 2, 1], live: 10, reserved: 12 });
  assert.equal(allocation(2, true).reserved, 8);
  assert.equal(allocation(3, false).reserved, 12);
  assert.equal(allocation(4, false).reserved, 16);
  assert.deepEqual(capacity(8192, 2048, 6), { before: 6, after: 4 });
});

test('workshop defaults and limits are defined for every control', () => {
  for (const { controls, run } of experiments) {
    const values = controls.map(spec => spec[1]);
    for (const [i, [, init, min, max]] of controls.entries()) {
      const limits = typeof init === 'boolean' ? [true, false] : Array.isArray(min) ? min : [min, max];
      for (const value of [init, ...limits]) {
        const result = run(...values.map((n, j) => i === j ? value : n));
        assert.ok(result.answer && result.note);
        assert.doesNotMatch(JSON.stringify(result), /undefined|NaN|Infinity|null/);
      }
    }
  }
  const run = name => experiments.find(lab => lab.name === name).run;
  assert.equal(run('Memory')(16, 4, 64, 2, 2048, 1).lines[1], '32 MiB per request');
  assert.equal(run('Prefix reuse')(3).answer, '2 reusable positions');
  assert.equal(run('Mask check')(4).answer, '5 then 6 visible keys');
  assert.equal(run('Speed test')(320, 11, 50).lines[0], '820 ms to finish');
});
