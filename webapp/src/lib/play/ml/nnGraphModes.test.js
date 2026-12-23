import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAPHS, evaluate, finiteDifference, forwardSteps, inputsOf, reverseSteps, sweepsNeeded } from './nnGraphModes.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
const byId = (id) => GRAPHS.find((g) => g.id === id);

test('the lesson function has the values and adjoints of the hand walk', () => {
  const g = byId('lesson');
  const { values, steps } = reverseSteps(g);
  near(values[8], 0.635335, 5e-7, 'L');
  near(values[7], 0.135335, 5e-7, 'exp(-2)');
  const final = steps[steps.length - 1].adjoints;
  near(final[0], 0.364665, 5e-7, 'x');
  near(final[1], 0.770671, 5e-7, 'y');
  near(final[3], 0.25, 1e-12, 'z');
  near(final[7], 1, 1e-12, 'v8');
  near(final[6], 0.135335, 5e-7, 'v7');
});

test('overwriting instead of adding loses the exp branch: x gets 0.5, y gets 0.5', () => {
  const g = byId('lesson');
  const final = reverseSteps(g, { overwrite: true }).steps.at(-1).adjoints;
  near(final[0], 0.5, 1e-12, 'x');
  near(final[1], 0.5, 1e-12, 'y');
  near(final[3], 0.25, 1e-12, 'z');
});

test('x*y + x: adding gives 3 and 3; overwriting loses the direct path and gives x = 2', () => {
  const g = byId('paths');
  assert.deepEqual(evaluate(g), [3, 2, 6, 9]);
  assert.deepEqual(reverseSteps(g).steps.at(-1).adjoints.slice(0, 2), [3, 3]);
  assert.deepEqual(reverseSteps(g, { overwrite: true }).steps.at(-1).adjoints.slice(0, 2), [2, 3]);
});

test('the reverse sweep agrees with central differences on every graph, and the forward sweep with each seed', () => {
  for (const g of GRAPHS) {
    const slow = finiteDifference(g);
    const adj = reverseSteps(g).steps.at(-1).adjoints;
    inputsOf(g).forEach((k, i) => {
      near(adj[k], slow[i], 1e-8, `${g.id} reverse ${k}`);
      const f = forwardSteps(g, k);
      near(f.steps.at(-1).tangents.at(-1), slow[i], 1e-8, `${g.id} forward ${k}`);
    });
  }
});

test('each reverse step adds to the nodes it used, and the steps cover the nodes from last to first', () => {
  const g = byId('lesson');
  const { steps } = reverseSteps(g);
  assert.equal(steps.length, g.nodes.length + 1);
  assert.equal(steps[0].seed, true);
  assert.deepEqual(steps.slice(1).map((s) => s.node), [8, 7, 6, 5, 4, 3, 2, 1, 0]);
  const x = steps.flatMap((s) => s.updates).filter((u) => u.to === 0);
  assert.equal(x.length, 2, 'x is used twice, so it receives two contributions');
  near(x[0].delta + x[1].delta, 0.364665, 5e-7, 'sum of the two');
});

test('sweeps needed: reverse is 1, forward is the number of inputs', () => {
  assert.deepEqual(sweepsNeeded(byId('neuron')), { reverse: 1, forward: 4 });
  assert.deepEqual(sweepsNeeded(byId('lesson')), { reverse: 1, forward: 3 });
  assert.deepEqual(sweepsNeeded(byId('paths')), { reverse: 1, forward: 2 });
});

test('the neuron graph: each weight slope is its input times sigma prime, and a constant still receives an adjoint', () => {
  const g = byId('neuron');
  const { values, steps } = reverseSteps(g);
  near(values.at(-1), 1 / (1 + Math.exp(0.2)), 1e-12, 'output');
  const s = values.at(-1) * (1 - values.at(-1));
  const adj = steps.at(-1).adjoints;
  near(adj[0], 1 * s, 1e-12, 'w1');
  near(adj[1], -2 * s, 1e-12, 'w2');
  near(adj[2], 0.5 * s, 1e-12, 'w3');
  near(adj[3], s, 1e-12, 'b');
  near(adj[4], 0.4 * s, 1e-12, 'x1 (a constant) receives w1 times sigma prime');
});
