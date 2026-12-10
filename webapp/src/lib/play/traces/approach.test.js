import test from 'node:test';
import assert from 'node:assert/strict';
import { pairScan, moveCost, bestTargets, meanTarget, costCurve, subsetRoles } from './approach.js';

// the same fixed generator as the lecture's examples: x = x * 48271 mod 2147483647
function lecturePrices(count, seed, modulus) {
  let x = seed;
  const out = [];
  for (let k = 0; k < count; k++) {
    x = (x * 48271) % 2147483647;
    out.push(x % modulus);
  }
  return out;
}

const brutePairs = (a, limit) => {
  let count = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] + a[j] <= limit) count++;
  return count;
};

test('the scan counts 9 pairs for the six-value list, in 5 comparisons, adding 5, then 3, then 1', () => {
  const run = pairScan([4, 9, 1, 7, 3, 6], 10);
  assert.deepEqual(run.sorted, [1, 3, 4, 6, 7, 9]);
  assert.equal(run.count, 9);
  const compares = run.steps.filter((s) => s.kind === 'take' || s.kind === 'drop');
  assert.equal(compares.length, 5);
  assert.deepEqual(compares.filter((s) => s.kind === 'take').map((s) => s.added), [5, 3, 1]);
  assert.equal(run.steps[0].kind, 'start');
  assert.equal(run.steps.at(-1).kind, 'done');
  assert.equal(run.steps.at(-1).count, 9);
});

test('on the lecture\'s 2,000 numbers the scan finds 1,010,107 pairs in 1,999 steps, where every pair is 1,999,000 steps', () => {
  const a = lecturePrices(2000, 12345, 1000);
  const run = pairScan(a, 1000);
  assert.equal(run.count, 1010107);
  assert.equal(run.steps.length - 2, 1999, 'one comparison for each step of the scan');
  assert.equal((a.length * (a.length - 1)) / 2, 1999000);
  assert.equal(brutePairs(a, 1000), 1010107, 'the same answer as trying every pair');
});

test('the scan agrees with trying every pair on random small lists, and never makes more than n - 1 comparisons', () => {
  let x = 7;
  const draw = (m) => { x = (x * 48271) % 2147483647; return x % m; };
  for (let k = 0; k < 500; k++) {
    const a = Array.from({ length: 1 + draw(8) }, () => draw(10));
    const limit = draw(19);
    const run = pairScan(a, limit);
    assert.equal(run.count, brutePairs(a, limit), `${a} with limit ${limit}`);
    assert.ok(run.steps.length - 2 <= Math.max(0, a.length - 1));
  }
});

test('every frame of the scan keeps lo at or before hi, and the count only grows', () => {
  const run = pairScan([5, 5, 5, 5], 10);
  assert.equal(run.count, 6, 'four equal values make 6 pairs, as 3 + 2 + 1');
  for (let i = 0; i < run.steps.length; i++) {
    if (run.steps[i].kind !== 'done') assert.ok(run.steps[i].lo < run.steps[i].hi || run.steps[i].kind === 'start');
    if (i > 0) assert.ok(run.steps[i].count >= run.steps[i - 1].count);
  }
});

test('the heights the lecture tries cost what its program prints', () => {
  assert.deepEqual(bestTargets([7, 1, 9, 4, 4]), { low: 4, high: 4, cost: 11 });
  assert.deepEqual(bestTargets([2, 10, 4, 8]), { low: 4, high: 8, cost: 12 });
  assert.deepEqual(bestTargets([1, 1, 1, 1000]), { low: 1, high: 1, cost: 999 });
  assert.equal(meanTarget([1, 1, 1, 1000]), 251);
  assert.equal(moveCost([1, 1, 1, 1000], 251).total, 1499);
  assert.deepEqual(moveCost([7, 1, 9, 4, 4], 4).distances, [3, 3, 5, 0, 0]);
});

test('for an even count every target between the two middle values costs the same, and nothing is cheaper', () => {
  const values = [2, 10, 4, 8];
  for (let t = 4; t <= 8; t++) assert.equal(moveCost(values, t).total, 12, `target ${t}`);
  for (let t = 0; t <= 12; t++) assert.ok(moveCost(values, t).total >= 12);
});

test('the median is the cheapest target: nothing in the whole range beats it, on random lists', () => {
  let x = 3;
  const draw = (m) => { x = (x * 48271) % 2147483647; return x % m; };
  for (let k = 0; k < 200; k++) {
    const a = Array.from({ length: 1 + draw(9) }, () => draw(30));
    let best = Infinity;
    for (let t = Math.min(...a); t <= Math.max(...a); t++) best = Math.min(best, moveCost(a, t).total);
    assert.equal(bestTargets(a).cost, best, String(a));
  }
});

test('the cost curve goes through the heights, so a line between its points is the whole curve', () => {
  const curve = costCurve([2, 10, 4, 8]);
  assert.deepEqual(curve.map((p) => p.t), [2, 4, 8, 10]);
  assert.deepEqual(curve.map((p) => p.cost), [16, 12, 12, 16]);
  assert.deepEqual(costCurve([1, 1, 1, 1000]).map((p) => p.t), [1, 1000], 'repeated heights are one point');
});

test('the subsets of 1, 2, 3 add up to 6, built as -3 + 0 + 9, and the brute force agrees', () => {
  const run = subsetRoles([3, 1, 2]);
  assert.deepEqual(run.sorted, [1, 2, 3]);
  assert.equal(run.subsets.length, 7);
  assert.deepEqual(run.steps.map((s) => [s.asMax.length, s.asMin.length]), [[1, 4], [2, 2], [4, 1]]);
  assert.deepEqual(run.steps.map((s) => s.contribution), [-3, 0, 9]);
  assert.deepEqual(run.steps.map((s) => s.running), [-3, -3, 6]);
  assert.equal(run.total, 6);
  assert.equal(run.brute, 6);
});

test('the sum over the subsets matches the lecture for six values, and always matches counting subset by subset', () => {
  assert.equal(subsetRoles([5, 1, 9, 2, 2, 7]).total, 330);
  assert.equal(subsetRoles([4, 4, 4]).total, 0);
  let x = 11;
  const draw = (m) => { x = (x * 48271) % 2147483647; return x % m; };
  for (let k = 0; k < 100; k++) {
    const a = Array.from({ length: 1 + draw(7) }, () => draw(20));
    const run = subsetRoles(a);
    assert.equal(run.total, run.brute, String(a));
    // every subset has exactly one largest and one smallest position
    assert.equal(run.steps.reduce((n, s) => n + s.asMax.length, 0), run.subsets.length);
    assert.equal(run.steps.reduce((n, s) => n + s.asMin.length, 0), run.subsets.length);
  }
});
