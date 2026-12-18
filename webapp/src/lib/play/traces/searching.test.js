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

test('the rotated list: the smallest item of [4, 5, 6, 7, 0, 1, 2] is found at place 4 in the looks the lecture prints', async () => {
  const { rotatedRun } = await import('./searching.js');
  const run = rotatedRun([4, 5, 6, 7, 0, 1, 2]);
  assert.equal(run.place, 4);
  assert.equal(run.value, 0);
  assert.deepEqual(run.steps.filter((s) => s.kind === 'look').map((s) => [s.mid, s.yes]), [[3, false], [5, true], [4, true]]);
  assert.equal(rotatedRun([1, 2, 3, 4]).place, 0, 'not rotated: the smallest is first');
  assert.equal(rotatedRun([9]).place, 0);
  const big = [];
  for (let v = 70000; v < 100000; v++) big.push(v);
  for (let v = 0; v < 70000; v++) big.push(v);
  const long = rotatedRun(big);
  assert.equal(long.place, 30000);
  assert.equal(long.looks, 16);
  let seed = 3;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 300; round++) {
    const set = new Set();
    const size = 1 + (next() % 9);
    while (set.size < size) set.add(next() % 40);
    const sorted = [...set].sort((x, y) => x - y);
    const cut = next() % sorted.length;
    const rotated = sorted.slice(cut).concat(sorted.slice(0, cut));
    assert.equal(rotatedRun(rotated).value, sorted[0], `${rotated}`);
  }
});

test('the answer search finds the square root of 50 as 7 and the 5th magical number for 2 and 3 as 8, as the lecture prints', async () => {
  const { answerRun, ANSWER_KINDS } = await import('./searching.js');
  assert.equal(ANSWER_KINDS.length, 2);
  const root = answerRun('sqrt', { n: 50 });
  assert.equal(root.result, 7);
  assert.equal(root.looks, 6, 'the lecture: 6 looks for n = 50');
  assert.equal(answerRun('sqrt', { n: 8 }).looks, 3);
  assert.equal(answerRun('sqrt', { n: 0 }).looks, 1);
  assert.equal(answerRun('sqrt', { n: 10 ** 9 }).result, 31622);
  assert.equal(answerRun('sqrt', { n: 10 ** 9 }).looks, 30);
  for (let n = 0; n < 3000; n++) assert.equal(answerRun('sqrt', { n }).result, Math.floor(Math.sqrt(n)), `n = ${n}`);
  const magic = answerRun('magical', { a: 5, b: 2, c: 3 });
  assert.equal(magic.result, 8);
  assert.equal(magic.looks, 3);
  assert.equal(answerRun('magical', { a: 100000, b: 4, c: 6 }).result, 300000);
  assert.equal(answerRun('magical', { a: 100000, b: 4, c: 6 }).looks, 18);
  assert.equal(answerRun('magical', { a: 10 ** 9, b: 40000, c: 39999 }).result, 20000000000000);
  for (let a = 1; a <= 40; a++) {
    for (let b = 1; b <= 8; b++) {
      for (let c = 1; c <= 8; c++) {
        let x = 0;
        let tally = 0;
        while (tally < a) { x++; if (x % b === 0 || x % c === 0) tally++; }
        assert.equal(answerRun('magical', { a, b, c }).result, x, `${a} ${b} ${c}`);
      }
    }
  }
});

test('the book split: [12, 34, 67, 90] for 2 students needs the limit 113, found in 7 questions, and the first limit tried, 146, needs 2', async () => {
  const { splitRun } = await import('./searching.js');
  const run = splitRun([12, 34, 67, 90], 2);
  assert.equal(run.limit, 113);
  assert.equal(run.looks, 7, 'the lecture: 7 questions');
  const first = run.steps.find((s) => s.kind === 'look');
  assert.equal(first.mid, 146, 'between 90 (the biggest book) and 203 (all the pages)');
  assert.deepEqual(first.loads, [113, 90]);
  assert.ok(first.ok);
  assert.deepEqual(first.group, [0, 0, 0, 1]);
  assert.equal(splitRun([5, 17, 100, 11], 4).limit, 100);
  assert.equal(splitRun([5, 17, 100, 11], 9).limit, 100, 'more students than books: the biggest book');
  // against trying every way to cut, for every list of up to 7 books
  const best = (pages, parts) => {
    const n = pages.length;
    let result = Infinity;
    const go = (start, left, biggest) => {
      if (left === 1) { result = Math.min(result, Math.max(biggest, pages.slice(start).reduce((s, p) => s + p, 0))); return; }
      for (let end = start + 1; end <= n - left + 1; end++) go(end, left - 1, Math.max(biggest, pages.slice(start, end).reduce((s, p) => s + p, 0)));
    };
    go(0, parts, 0);
    return result;
  };
  let seed = 3;
  const next = () => (seed = (seed * 75 + 74) % 65537);
  for (let round = 0; round < 200; round++) {
    const pages = Array.from({ length: 1 + (next() % 7) }, () => 1 + (next() % 20));
    for (let b = 1; b <= pages.length; b++) assert.equal(splitRun(pages, b).limit, best(pages, b), `${pages} ${b}`);
  }
});
