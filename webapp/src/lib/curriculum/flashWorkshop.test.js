import test from 'node:test';
import assert from 'node:assert/strict';
import { experiments, mergeTrace } from './flashWorkshop.js';

test('online summaries reproduce a full masked prefix including short tiles and extreme scores', () => {
  const v = [2, 5, 8, 4];
  for (const offset of [-1000, 0, 1000]) {
    for (let last = -4; last <= 6; last += 0.25) {
      const s = [0, Math.log(2), Math.log(4), last].map(x => x + offset);
      for (let keep = 1; keep <= 4; keep++) {
        const logits = s.slice(0, keep);
        const w = logits.map(x => Math.exp(x - Math.max(...logits)));
        const expected = w.reduce((a, x, i) => a + x * v[i], 0) / w.reduce((a, x) => a + x, 0);
        for (let width = 1; width <= 4; width++) {
          const trace = mergeTrace(s, v, width, keep);
          assert.equal(trace.length, Math.ceil(keep / width));
          assert.ok(Math.abs(trace.at(-1).output - expected) < 1e-12);
        }
      }
    }
  }
  assert.deepEqual(mergeTrace([2], [5], 1, 0), []);
});

test('four incident reports match the two notes, including rescaling', () => {
  const s = [0, Math.log(2), Math.log(4), 0], v = [2, 5, 8, 4];
  const [a, b] = mergeTrace(s, v, 2);
  assert.deepEqual([a.mass, a.numerator, a.output], [1.5, 6, 4]);
  assert.deepEqual([b.scale, b.mass, b.numerator, b.output], [0.5, 2, 12, 6]);
  assert.notEqual(mergeTrace(s, v, 2, 4, false)[1].output, 6);
});

test('workshop results and edge cases remain readable', () => {
  const byName = Object.fromEntries(experiments.map(x => [x.name, x.run]));
  assert.match(byName['Local trap'](3).answer, /gap 0$/);
  assert.equal(byName['Causal mask'](3, true).answer, 'No valid distribution');
  assert.match(byName['Tile order'](3, false, true).answer, /0 allowed/);
  assert.match(byName.Latency(40, 5).answer, /68 ms · 1.47/);
  for (const lab of experiments) {
    for (const side of [2, 3]) {
      const params = lab.controls.map(spec => typeof spec[1] === 'boolean' ? side === 2 :
        Array.isArray(spec[2]) ? spec[2].at(side === 2 ? 0 : -1) : spec[side]);
      assert.doesNotMatch(JSON.stringify(lab.run(...params)), /NaN|Infinity|null|undefined/);
    }
  }
});
