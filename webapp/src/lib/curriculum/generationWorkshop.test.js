import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, experiments } from './generationWorkshop.js';

test('the robot follows the chapter predictions and half-open boundaries', () => {
  for (const [u, expected] of [[0, 'door'], [.5, 'box'], [.63, 'box'], [.75, 'gate'],
    [.82, 'gate'], [.875, 'book'], [.9375, 'hatch'], [.999, 'hatch']]) {
    assert.equal(sample(u).token, expected);
  }
  assert.equal(sample(.82, 1, 2).token, 'box');
  assert.equal(sample(.63, 1, 3, .8).token, 'door');
  assert.equal(sample(.63, 1, 3, .8, true).token, 'box');
  assert.equal(sample(.99, 1, 5, .75).bars.length, 2);
});

test('temperature, ties and extreme scores', () => {
  assert.deepEqual([0, .5, 1, 2].map(t => sample(.63, t).token), ['door', 'door', 'box', 'gate']);
  assert.equal(sample(.9, 0, 5, 1, false, [0, 1001, 1001, 0, 0]).token, 'box');
  assert.equal(sample(.1, 1, 5, 1, false, [0, 1001, 1000, 0, 0]).token, 'box');
  for (const args of [[1], [-1], [0, -1], [0, 1, 0], [0, 1, 6], [0, 1, 1, 0]]) {
    assert.throws(() => sample(...args), RangeError);
  }
});

test('the selection stays normalized over the control range', () => {
  for (const t of [0, .05, .5, 1, 2]) for (const k of [1, 2, 3, 4, 5]) {
    for (const p of [.01, .5, .75, .8, 1]) for (const reverse of [false, true]) {
      for (const u of [0, .01, .5, .63, .82, .999]) {
        const { token, bars, lower, upper } = sample(u, t, k, p, reverse);
        assert(bars.length <= k && bars.some(([word]) => token === word));
        assert(Math.abs(bars.reduce((s, [, w]) => s + w, 0) - 1) < 1e-12);
        assert(lower <= u + 1e-14 && upper > u - 1e-14);
      }
    }
  }
});

test('the other workshop exercises reproduce the trace and failure cases', () => {
  const run = name => experiments.find(lab => lab.name === name).run;
  assert.equal(run('Top-p')(.8, true).answer, '4 kept · 90% covered');
  assert.equal(run('Two paths')(.2).answer, 'Tie');
  assert.equal(run('Stop rules')(8, false).answer, 'End token');
  assert.equal(run('Stop rules')(4, true).answer, 'Stop string matched');
  assert.equal(run('Streaming')(400, 50, 4).answer, '550 ms to finish');
  assert.equal(run('Story loop')(.63, .31).answer, 'The robot opened the box and');
  assert.equal(run('Evidence')('null', true).answer, 'Supported');
});
