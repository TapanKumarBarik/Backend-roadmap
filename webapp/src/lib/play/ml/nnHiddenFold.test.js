import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUTS, PRESETS, analyse, bestLine, hidden, meshImage, randomWeights, rng, sideOf } from './nnHiddenFold.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);

test('on the raw inputs no straight line gets more than 3 of the 4 XOR points right, and 3 is reachable', () => {
  const r = bestLine(INPUTS);
  assert.equal(r.correct, 3);
  assert.equal(r.separable, false);
});

test('AND and OR on the raw inputs are separable, XNOR is not', () => {
  const as = (labels) => INPUTS.map((p, i) => ({ ...p, label: labels[i] }));
  assert.equal(bestLine(as([0, 0, 0, 1])).correct, 4);
  assert.equal(bestLine(as([0, 1, 1, 1])).correct, 4);
  assert.equal(bestLine(as([1, 0, 0, 1])).correct, 3);
});

test('the lesson network: step units for NAND and OR give the hidden coordinates of the table and a line that gets all four right', () => {
  const { p, act } = PRESETS.orNand;
  assert.deepEqual(INPUTS.map((i) => hidden(p, act, i.x, i.y)), [[1, 0], [1, 1], [1, 1], [0, 1]]);
  const a = analyse(p, act);
  assert.equal(a.fold.correct, 4);
  assert.equal(a.fold.separable, true);
  assert.equal(a.distinct, 3);
  // The line it returns really does split the points.
  for (const pt of a.points) assert.equal(a.fold.line.nx * pt.x + a.fold.line.ny * pt.y > a.fold.line.c ? 1 : 0, pt.label);
});

test('the ReLU and tanh presets fold the square so that a line separates XOR', () => {
  assert.equal(analyse(PRESETS.reluFold.p, 'relu').fold.correct, 4);
  assert.equal(analyse(PRESETS.tanhFold.p, 'tanh').fold.correct, 4);
  assert.deepEqual(INPUTS.map((i) => hidden(PRESETS.reluFold.p, 'relu', i.x, i.y)), [[0, 0], [0, 2], [2, 0], [0, 1]]);
});

test('without an activation the hidden layer never helps: 500 random weight sets, never 4 of 4 (a linear map keeps lines lines)', () => {
  const random = rng(5);
  let threes = 0;
  for (let k = 0; k < 500; k += 1) {
    const p = Array.from({ length: 6 }, () => (random() - 0.5) * 6);
    const a = analyse(p, 'identity');
    assert.ok(a.fold.correct <= 3, `weights ${p} got ${a.fold.correct}`);
    if (a.fold.correct === 3) threes += 1;
  }
  assert.ok(threes > 400, `3 of 4 is the usual best (${threes} of 500)`);
});

test('all-zero weights send the four inputs to one point: the best line can only call everything one class, 2 of 4', () => {
  const a = analyse([0, 0, 0, 0, 0, 0], 'identity');
  assert.equal(a.distinct, 1);
  assert.equal(a.fold.correct, 2);
});

test('bestLine finds a split in random clouds that are separable by construction, and agrees with brute force on four random points', () => {
  const random = rng(11);
  for (let k = 0; k < 60; k += 1) {
    const pts = Array.from({ length: 12 }, (_, i) => {
      const label = i % 2;
      return { x: random() + (label ? 2 : 0), y: random(), label };
    });
    assert.equal(bestLine(pts).correct, 12);
  }
  // Brute force over a fine set of lines for 4 random points.
  for (let k = 0; k < 40; k += 1) {
    const pts = Array.from({ length: 4 }, () => ({ x: random(), y: random(), label: random() < 0.5 ? 1 : 0 }));
    let brute = 0;
    for (let a = 0; a < 3600; a += 1) {
      const nx = Math.cos((a * Math.PI) / 1800);
      const ny = Math.sin((a * Math.PI) / 1800);
      const vs = pts.map((p) => nx * p.x + ny * p.y);
      for (const cut of vs.flatMap((v) => [v - 1e-7, v + 1e-7])) {
        const right = pts.filter((p, i) => (vs[i] > cut ? 1 : 0) === p.label).length;
        brute = Math.max(brute, right, 4 - right);
      }
    }
    assert.equal(bestLine(pts).correct, brute, JSON.stringify(pts));
  }
});

test('meshImage maps every grid line and the identity preset keeps them straight', () => {
  const m = meshImage([1, 0, 0, 0, 1, 0], 'identity');
  assert.equal(m.vertical.length, 7);
  assert.equal(m.horizontal[0].length, 41);
  for (const line of m.vertical) near(line[0][0], line[40][0], 1e-12, 'a vertical line stays vertical under the identity map');
});

test('sideOf agrees with the line on the four inputs of the lesson network', () => {
  const { p, act } = PRESETS.orNand;
  const a = analyse(p, act);
  assert.deepEqual(INPUTS.map((i) => sideOf(p, act, a.fold.line, i.x, i.y)), [0, 1, 1, 0]);
});

test('randomWeights is seeded and stays in -2 to 2', () => {
  assert.deepEqual(randomWeights(3), randomWeights(3));
  assert.notDeepEqual(randomWeights(3), randomWeights(4));
  for (const v of randomWeights(9)) assert.ok(v >= -2 && v <= 2);
});

test('the line drawn for a separable fold keeps a clear distance from every point, not a hair', () => {
  for (const [name, preset] of [['orNand', PRESETS.orNand], ['reluFold', PRESETS.reluFold], ['tanhFold', PRESETS.tanhFold]]) {
    const a = analyse(preset.p, preset.act);
    const { nx, ny, c } = a.fold.line;
    const nearest = Math.min(...a.points.map((p) => Math.abs(nx * p.x + ny * p.y - c)));
    assert.ok(nearest > 0.1, `${name}: the closest point is only ${nearest} from the line`);
  }
});
