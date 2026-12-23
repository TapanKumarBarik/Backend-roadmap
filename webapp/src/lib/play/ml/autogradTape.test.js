import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, describe, forward, gradients, layout, numericGradients, parseFormula, stateAt, timeline, MAX_NODES } from './autogradTape.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

function run(formula, values) {
  const graph = parseFormula(formula);
  assert.equal(graph.ok, true, graph.error);
  const { values: v } = forward(graph, values);
  const grads = gradients(graph, v);
  const byName = {};
  graph.nodes.forEach((n, i) => { if (n.op === 'var') byName[n.variable] = grads[i]; });
  return { graph, v, grads, byName };
}

test('the by-hand example of the lesson: L = a*b + a*a at a = 3, b = 4 gives L 21, dL/da 10, dL/db 3', () => {
  const { graph, v, byName } = run('a*b + a*a', { a: 3, b: 4 });
  assert.equal(v[graph.root], 21);
  assert.equal(byName.a, 10);
  assert.equal(byName.b, 3);
});

test('a variable used twice is one node, and its gradient is the sum of the two uses: a + a gives 2', () => {
  const { graph, byName } = run('a + a', { a: 2 });
  assert.equal(graph.nodes.filter((n) => n.op === 'var').length, 1);
  assert.equal(byName.a, 2);
});

test('the neuron of the lesson: tanh(x1*w1 + x2*w2 + b) = 0.7071 with gradients -1.5, 1, 0.5, 0, 0.5', () => {
  const p = PRESETS.find((x) => x.id === 'neuron');
  const { graph, v, byName } = run(p.formula, p.values);
  near(v[graph.root], 0.7071, 1e-4, 'out');
  near(byName.x1, -1.5, 1e-4, 'dx1');
  near(byName.w1, 1, 1e-4, 'dw1');
  near(byName.x2, 0.5, 1e-4, 'dx2');
  near(byName.w2, 0, 1e-12, 'dw2');
  near(byName.b, 0.5, 1e-4, 'db');
});

test('a named result is one node used twice: h = w*v; h + h*h at w = 3, v = 2 gives dw 26 and dv 39', () => {
  const { graph, byName, grads } = run('h = w*v; h + h*h', { w: 3, v: 2 });
  assert.equal(byName.w, 26);
  assert.equal(byName.v, 39);
  assert.equal(graph.nodes.filter((n) => n.op === '*').length, 2); // w*v once, h*h once
  const h = graph.nodes.find((n) => n.name === 'h');
  assert.equal(grads[h.id], 13); // 1 from the sum, 6 + 6 from h*h
});

test('written twice, w*v is two nodes, and the answer is the same', () => {
  const { graph, byName } = run('w*v + (w*v)^2', { w: 3, v: 2 });
  assert.equal(byName.w, 26);
  assert.equal(byName.v, 39);
  assert.equal(graph.nodes.filter((n) => n.op === '*').length, 2);
});

test('every preset agrees with central finite differences', () => {
  for (const p of PRESETS) {
    const { graph, byName } = run(p.formula, p.values);
    const num = numericGradients(graph, p.values);
    for (const name of graph.variables) near(byName[name], num[name], 1e-6 * Math.max(1, Math.abs(num[name])), `${p.id} d/d${name}`);
  }
});

test('all the operations agree with finite differences at a point where they are smooth', () => {
  const formulas = ['x/y', 'x - y*x', '-x + y', 'x^3 + y^-1', 'exp(x)*log(y)', 'sigmoid(x) - tanh(y)', 'relu(x - 1) + relu(1 - y)', 'x^0.5 * y'];
  for (const f of formulas) {
    const values = { x: 1.7, y: 0.6 };
    const { graph, byName } = run(f, values);
    const num = numericGradients(graph, values);
    for (const name of graph.variables) near(byName[name], num[name], 1e-6 * Math.max(1, Math.abs(num[name])), `${f} d/d${name}`);
  }
});

test('relu has gradient zero at 0 and below, one above', () => {
  assert.equal(run('relu(x)', { x: 0 }).byName.x, 0);
  assert.equal(run('relu(x)', { x: -2 }).byName.x, 0);
  assert.equal(run('relu(x)', { x: 2 }).byName.x, 1);
});

test('the timeline has one forward step per node, one seed, and one backward step per input use, and ends with complete gradients', () => {
  const { graph, v } = run('a*b + a*a', { a: 3, b: 4 });
  const steps = timeline(graph, v);
  assert.equal(steps.filter((s) => s.phase === 'forward').length, graph.nodes.length);
  assert.equal(steps.filter((s) => s.phase === 'seed').length, 1);
  assert.equal(steps.filter((s) => s.phase === 'backward').length, graph.nodes.reduce((n, node) => n + node.inputs.length, 0));
  const end = stateAt(graph, v, steps, steps.length);
  assert.deepEqual(end.shown, graph.nodes.map(() => true));
  const a = graph.nodes.findIndex((n) => n.variable === 'a');
  assert.equal(end.grads[a], 10);
  assert.equal(end.contributions[a].length, 3);
  assert.deepEqual(end.contributions[a].map((c) => c.add).sort(), [3, 3, 4]);
});

test('a node is visited only after every node that uses it: its gradient is complete when it sends gradients back', () => {
  for (const f of ['a*b + a*a', 'w*v + (w*v)^2', 'tanh(x*x + x) * x']) {
    const { graph, v } = run(f, { a: 3, b: 4, w: 3, v: 2, x: 0.5 });
    const steps = timeline(graph, v).filter((s) => s.phase === 'backward');
    const uses = graph.nodes.map(() => 0);
    graph.nodes.forEach((n) => n.inputs.forEach((i) => { uses[i] += 1; }));
    const received = graph.nodes.map(() => 0);
    for (const s of steps) {
      if (s.node !== graph.root) assert.equal(received[s.node], uses[s.node], `${f}: node ${s.node} sends before all ${uses[s.node]} uses reached it`);
      received[s.input] += 1;
    }
  }
});

test('at the start nothing is shown, and stepping forward reveals nodes in topological order', () => {
  const { graph, v } = run('a*b + a*a', { a: 3, b: 4 });
  const steps = timeline(graph, v);
  assert.deepEqual(stateAt(graph, v, steps, 0).shown, graph.nodes.map(() => false));
  const two = stateAt(graph, v, steps, 2);
  assert.equal(two.shown.filter(Boolean).length, 2);
  assert.ok(stateAt(graph, v, steps, graph.nodes.length).grads.every((g) => g === 0), 'no gradient before the seed');
  assert.equal(stateAt(graph, v, steps, graph.nodes.length + 1).grads[graph.root], 1);
});

test('describe writes the operation with the names of its inputs', () => {
  const graph = parseFormula('tanh(a*b)');
  assert.deepEqual(graph.nodes.map((n) => describe(graph, n)), ['a (input)', 'b (input)', 't1 = a * b', 'out = tanh(t1)']);
});

test('layout puts every node below the nodes it uses', () => {
  const graph = parseFormula('tanh(x1*w1 + x2*w2 + b)');
  const { pos } = layout(graph);
  graph.nodes.forEach((n, i) => n.inputs.forEach((j) => assert.ok(pos[i].level > pos[j].level)));
  assert.ok(pos.every((p) => p.x > 0 && p.x < 1));
});

test('bad formulas give a message and no graph', () => {
  for (const bad of ['', '   ', 'a +', 'h = a*b', 'tanh = a; tanh(a)', 'h = ; h + 1', 'a = 1; 2', '(a + b', 'a b', 'tanh a', 'a ^ b', 'a $ b', 'a*', '5', 'x']) {
    const result = parseFormula(bad);
    assert.equal(result.ok, false, `"${bad}" should not parse`);
    assert.ok(result.error.length > 0);
  }
});

test('a formula that makes too many nodes is refused', () => {
  const result = parseFormula(Array.from({ length: MAX_NODES }, (_, i) => `x${i}`).join(' + '));
  assert.equal(result.ok, false);
  assert.match(result.error, /more than/);
});

test('a value that is not a number (division by zero, log of a negative) is reported, not crashed on', () => {
  const graph = parseFormula('1/x');
  assert.equal(forward(graph, { x: 0 }).finite, false);
  assert.equal(forward(parseFormula('log(x)'), { x: -1 }).finite, false);
  assert.equal(forward(graph, { x: 2 }).finite, true);
});

test('operator precedence: * and / bind tighter than + and -, ^ tighter than unary minus on its base, brackets override', () => {
  assert.equal(forward(parseFormula('1 + 2*3'), {}).values.at(-1), 7);
  assert.equal(forward(parseFormula('(1 + 2)*3'), {}).values.at(-1), 9);
  assert.equal(forward(parseFormula('8 / 4 / 2'), {}).values.at(-1), 1);
  assert.equal(forward(parseFormula('10 - 3 - 2'), {}).values.at(-1), 5);
  assert.equal(forward(parseFormula('-2^2'), {}).values.at(-1), -4);
  assert.equal(forward(parseFormula('2^-1 * 4'), {}).values.at(-1), 2);
});
