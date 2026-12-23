import test from 'node:test';
import assert from 'node:assert/strict';
import { DATASETS, bestMargin, initial, lineEnds, nextUpdate, novikoffBound, orderSpread, radius, runToEnd, score } from './nnPerceptron.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

// The four points of the lesson's section 1: (2,1) +, (1,3) -, (3,2) +, (0,2) -.
const HAND = [{ x: 2, y: 1, label: 1 }, { x: 1, y: 3, label: -1 }, { x: 3, y: 2, label: 1 }, { x: 0, y: 2, label: -1 }];
const IN_ORDER = [0, 1, 2, 3];

test('the by-hand run of the lesson: four mistakes, in this order, ending at w = (4, -2), b = 0', () => {
  const trace = [];
  let state = initial();
  while (!state.converged) {
    state = nextUpdate(state, HAND, IN_ORDER);
    if (state.last) trace.push([state.last.index, state.w[0], state.w[1], state.b]);
  }
  assert.deepEqual(trace, [[0, 2, 1, 1], [1, 1, -2, 0], [2, 4, 0, 1], [3, 4, -2, 0]]);
  assert.equal(state.updates, 4);
  assert.deepEqual(state.w, [4, -2]);
  assert.equal(state.b, 0);
});

test('a point with a zero score counts as a mistake, as in the lesson', () => {
  const state = nextUpdate(initial(), HAND, IN_ORDER);
  assert.equal(state.last.before, 0);
  assert.equal(state.updates, 1);
});

test('nextUpdate does not change the state it is given', () => {
  const start = initial();
  const frozen = JSON.stringify(start);
  nextUpdate(start, HAND, IN_ORDER);
  assert.equal(JSON.stringify(start), frozen);
});

test('once the run has converged every point has a positive margin and nothing moves any more', () => {
  const end = runToEnd(HAND, IN_ORDER);
  assert.ok(end.converged);
  for (const p of HAND) assert.ok(p.label * score(end, p) > 0);
  assert.equal(nextUpdate(end, HAND, IN_ORDER), end);
});

test('R and the best margin of the lesson points: sqrt(14), and about 1.01', () => {
  near(radius(HAND), Math.sqrt(14), 1e-12, 'R');
  const { gamma, u } = bestMargin(HAND);
  assert.ok(gamma > 1.01 && gamma < 1.02, `gamma ${gamma}`);
  near(Math.hypot(...u), 1, 1e-12, 'the separator has unit length');
});

test('the mistakes of every order of the four points stay within (R / gamma)^2, and the orders agree with the lesson: 2 to 5', () => {
  const perms = [];
  const permute = (rest, done) => (rest.length ? rest.forEach((v, i) => permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...done, v])) : perms.push(done));
  permute([0, 1, 2, 3], []);
  const counts = perms.map((order) => runToEnd(HAND, order).updates);
  assert.equal(Math.min(...counts), 2);
  assert.equal(Math.max(...counts), 5);
  assert.ok(Math.max(...counts) <= novikoffBound(HAND));
});

test('Iris setosa against versicolor on the two petal measurements: 4 updates in file order, as a Python run of the same rule gives', () => {
  const { points } = DATASETS.iris;
  assert.equal(points.length, 100);
  const end = runToEnd(points, points.map((_, i) => i));
  assert.equal(end.updates, 4);
  near(end.w[0], 0.5, 1e-9, 'w1');
  near(end.w[1], 0.8, 1e-9, 'w2');
  near(end.b, -2, 1e-9, 'b');
});

test('every separable dataset stays within its bound for 100 random orders', () => {
  for (const name of ['wide', 'narrow', 'iris']) {
    const { points } = DATASETS[name];
    const bound = novikoffBound(points);
    assert.ok(bound > 0, `${name} has a separating direction`);
    const spread = orderSpread(points, 100, 3);
    assert.equal(spread.capped, 0, `${name} converges for every order`);
    assert.ok(spread.max <= bound, `${name}: ${spread.max} updates against a bound of ${bound}`);
  }
});

test('XOR and the overlapping species have no separating direction, and the run never converges', () => {
  for (const name of ['xor', 'overlap']) {
    const { points } = DATASETS[name];
    assert.ok(bestMargin(points).gamma <= 0, `${name}: no margin`);
    assert.equal(novikoffBound(points), null);
    assert.equal(runToEnd(points, points.map((_, i) => i), 300).converged, false);
  }
});

test('the lesson points scaled by 3 still converge, within their own bound', () => {
  const scaled = HAND.map((p) => ({ x: 3 * p.x, y: 3 * p.y, label: p.label }));
  const end = runToEnd(scaled, IN_ORDER);
  assert.ok(end.converged);
  assert.ok(end.updates <= novikoffBound(scaled));
});

test('lineEnds clips a line to the picture: diagonal, vertical, horizontal, and a line outside', () => {
  const box = [0, 4, 0, 2];
  const diagonal = lineEnds([1, -1], 0, [0, 2, 0, 2]);
  assert.deepEqual(diagonal.map((q) => q.map((v) => Math.round(v * 1e9) / 1e9)).sort(), [[0, 0], [2, 2]]);
  assert.deepEqual(lineEnds([1, 0], -3, box).map((q) => q[0]), [3, 3]);
  assert.deepEqual(lineEnds([0, 2], -2, box).map((q) => q[1]), [1, 1]);
  assert.equal(lineEnds([1, 0], -9, box), null);
  assert.equal(lineEnds([0, 0], 1, box), null);
});
