import test from 'node:test';
import assert from 'node:assert/strict';
import { traces } from './dpTables.js';

test('both variants of each DP table reach the independently calculated answer', () => {
  const answers = [[8, 2], [2, 6], [9, 12], [2, 1], [3, 2], [4500, 104]];
  for (const [index, trace] of traces.entries()) {
    for (const alternate of [false, true]) {
      const frames = trace(alternate).steps;
      const last = frames.at(-1);
      const result = index === 4
        ? last.cells[1].filter((v) => v !== '').length
        : last.cells[last.r][last.c];
      assert.equal(result, answers[index][Number(alternate)]);
      for (const step of frames) {
        for (const [r,c] of step.sources) assert.notEqual(step.cells[r][c], '');
      }
    }
  }
});

test('revisiting an earlier matrix split leaves its original cost intact', () => {
  const { steps } = traces[5](false);
  assert.equal(steps[0].cells[0][2], '');
  assert.deepEqual(steps.slice(-2).map((s) => s.cells[0][2]), [27000, 4500]);
});
