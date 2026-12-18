import test from 'node:test';
import assert from 'node:assert/strict';
import { halvingRun, singlePairsRun, HALVING_MODES } from './searching.js';

const LIST = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91];
const places = (run) => run.steps.filter((s) => s.kind === 'look').map((s) => s.mid);

test('the halving search looks where the lecture says: 23 in three looks (places 4, 7, 5) and 24 in four, then -1', () => {
  const found = halvingRun(LIST, 23, 'find');
  assert.deepEqual(places(found), [4, 7, 5]);
  assert.equal(found.result, 5);
  assert.equal(found.looks, 3);
  assert.equal(found.scan, 6, 'reading from the left takes six looks');
  const missing = halvingRun(LIST, 24, 'find');
  assert.deepEqual(places(missing), [4, 7, 5, 6]);
  assert.equal(missing.result, -1);
  assert.equal(missing.scan, 7);
});

test('the first place not smaller: the four insert positions of [1, 3, 5, 6], with the looks the lecture prints', () => {
  const at = (target) => { const r = halvingRun([1, 3, 5, 6], target, 'first'); return [r.result, r.looks]; };
  assert.deepEqual(at(5), [2, 2]);
  assert.deepEqual(at(2), [1, 3]);
  assert.deepEqual(at(7), [4, 2]);
  assert.deepEqual(at(0), [0, 3]);
});

test('the first place bigger ends a run of equal values: the range of 8 in [5, 7, 7, 8, 8, 10] is places 3 and 4', () => {
  const list = [5, 7, 7, 8, 8, 10];
  const first = halvingRun(list, 8, 'first').result;
  const after = halvingRun(list, 8, 'bigger').result;
  assert.deepEqual([first, after - 1], [3, 4]);
});

test('for 100,000 items the worst case is 17 looks, as the lecture prints', () => {
  const big = Array.from({ length: 100000 }, (_, i) => 2 * i);
  assert.equal(halvingRun(big, 199998, 'find').looks, 17);
  assert.equal(halvingRun(big, 7, 'find').looks, 17);
  assert.equal(halvingRun(big, 0, 'find').looks, 16);
  assert.equal(halvingRun(big, 99998, 'find').looks, 1);
  assert.equal(halvingRun(big, 199998, 'find').scan, 100000);
});

test('every mode agrees with a plain scan on random sorted lists with repeats', () => {
  let seed = 5;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 300; round++) {
    const list = Array.from({ length: next() % 14 }, () => next() % 12).sort((x, y) => x - y);
    for (let target = -1; target <= 12; target++) {
      const firstScan = list.findIndex((x) => x >= target);
      assert.equal(halvingRun(list, target, 'first').result, firstScan === -1 ? list.length : firstScan);
      const biggerScan = list.findIndex((x) => x > target);
      assert.equal(halvingRun(list, target, 'bigger').result, biggerScan === -1 ? list.length : biggerScan);
      const found = halvingRun(list, target, 'find').result;
      assert.equal(found !== -1, list.includes(target));
      if (found !== -1) assert.equal(list[found], target);
    }
  }
  assert.equal(HALVING_MODES.length, 3);
});

test('the single element: pairs 2, 1 and 0 of [1, 1, 2, 3, 3, 4, 4, 8, 8], and 16 looks for 99,999 items', () => {
  const run = singlePairsRun([1, 1, 2, 3, 3, 4, 4, 8, 8]);
  assert.deepEqual(run.steps.filter((s) => s.kind === 'look').map((s) => [s.mid, s.same]), [[2, false], [1, false], [0, true]]);
  assert.equal(run.value, 2);
  assert.equal(run.place, 2);
  assert.equal(run.scan, 2);
  const big = [];
  for (let v = 0; v < 50000; v++) { if (v === 35000) big.push(v); else big.push(v, v); }
  const long = singlePairsRun(big);
  assert.equal(big.length, 99999);
  assert.equal(long.value, 35000);
  assert.equal(long.looks, 16);
  assert.equal(long.scan, 35001);
});

test('the single element is found wherever it stands, for every list of up to 8 values', () => {
  for (let count = 1; count <= 8; count++) {
    for (let at = 0; at < count; at++) {
      const list = [];
      for (let k = 0; k < count; k++) { if (k === at) list.push(10 * k); else list.push(10 * k, 10 * k); }
      assert.equal(singlePairsRun(list).value, 10 * at, `${count} values, single at ${at}`);
    }
  }
});
