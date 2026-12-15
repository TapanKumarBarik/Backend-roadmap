import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteOneSteps, pairRemainderSteps, sieveSteps, smallestPrimeFactors, spfFactorSteps } from './numbers.js';

const slowPairs = (a, m) => {
  let count = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if ((a[i] + a[j]) % m === 0) count += 1;
  return count;
};

test('the pairs of [1, 2, 3, 4, 5, 6] with a sum divisible by 3 are counted as the lecture prints: 0, 1, 1, 2, 4, 5', () => {
  const run = pairRemainderSteps([1, 2, 3, 4, 5, 6], 3);
  assert.deepEqual(run.steps.map((s) => s.total), [0, 0, 1, 1, 2, 4, 5]);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.r, s.need, s.earlier]), [[1, 2, 0], [2, 1, 1], [0, 0, 0], [1, 2, 1], [2, 1, 2], [0, 0, 1]]);
  assert.deepEqual(run.steps[6].seen, [2, 2, 2]);
  assert.equal(run.total, 5);
});

test('a remainder that pairs with itself (0, or half of m) pairs only with earlier items, never with itself', () => {
  assert.equal(pairRemainderSteps([5, 10, 15, 20, 25], 5).total, 10, 'five items with remainder 0: 5 x 4 / 2 pairs');
  assert.equal(pairRemainderSteps([2, 6, 10, 14], 4).total, 6, 'four items with remainder 2 (half of 4): every pair sums to a multiple of 4');
  assert.equal(pairRemainderSteps([7], 7).total, 0, 'one item has no pair');
});

test('the carried counts agree with trying every pair, on 600 random lists', () => {
  let seed = 8;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 600; t++) {
    const items = Array.from({ length: 1 + (next() % 14) }, () => next() % 50);
    const m = 1 + (next() % 9);
    assert.equal(pairRemainderSteps(items, m).total, slowPairs(items, m), JSON.stringify([items, m]));
  }
});

const gcd2 = (a, b) => (b ? gcd2(b, a % b) : a);
const slowDelete = (a) => {
  let best = 0;
  let at = 0;
  for (let i = 0; i < a.length; i++) {
    let g = 0;
    for (let j = 0; j < a.length; j++) if (j !== i) g = gcd2(g, a[j]);
    if (g > best) { best = g; at = i; }
  }
  return [best, at];
};

test('deleting one of [24, 36, 12, 18]: the prefix and suffix gcds are as the lecture prints and the best is 12 at index 3', () => {
  const run = deleteOneSteps([24, 36, 12, 18]);
  assert.deepEqual(run.prefix, [0, 24, 12, 12, 6]);
  assert.deepEqual(run.suffix, [6, 6, 6, 18, 0]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.without), [6, 6, 6, 12]);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.left, s.right]), [[0, 6], [24, 6], [12, 18], [12, 0]]);
  assert.deepEqual([run.best, run.at], [12, 3]);
});

test('the first of equal winners is kept, and one item leaves the gcd of nothing, 0', () => {
  assert.deepEqual([deleteOneSteps([6, 6, 6]).best, deleteOneSteps([6, 6, 6]).at], [6, 0]);
  assert.equal(deleteOneSteps([7]).best, 0);
});

test('prefix and suffix gcds agree with trying every deletion, on 600 random lists', () => {
  let seed = 3;
  const next = () => { seed = (seed * 75 + 74) % 65537; return seed; };
  for (let t = 0; t < 600; t++) {
    const items = Array.from({ length: 2 + (next() % 6) }, () => 1 + (next() % 60));
    const run = deleteOneSteps(items);
    assert.deepEqual([run.best, run.at], slowDelete(items), JSON.stringify(items));
  }
});

test('the sieve up to 100 crosses out as the lecture prints: four primes sieve, 104 crossings, 25 primes left', () => {
  const run = sieveSteps(100);
  assert.deepEqual(run.steps.map((s) => s.p), [null, 2, 3, 5, 7, null]);
  assert.equal(run.steps[1].newly.length, 49, 'the even numbers from 4 to 100');
  assert.deepEqual(run.steps[2].newly.slice(0, 3), [9, 15, 21]);
  assert.deepEqual(run.steps[2].already.slice(0, 3), [12, 18, 24], 'the multiples of 6 were crossed out by 2');
  assert.equal(run.visited, 104);
  assert.equal(run.primes.length, 25);
  assert.deepEqual(run.primes.slice(0, 5), [2, 3, 5, 7, 11]);
  assert.equal(sieveSteps(1000).visited, 1411);
  assert.deepEqual(sieveSteps(30).steps.map((s) => s.p), [null, 2, 3, 5, null]);
});

test('the sieve leaves exactly the primes, for every n from 2 to 300', () => {
  const isPrime = (x) => { for (let d = 2; d * d <= x; d++) if (x % d === 0) return false; return x > 1; };
  for (let n = 2; n <= 300; n++) {
    const want = [];
    for (let x = 2; x <= n; x++) if (isPrime(x)) want.push(x);
    assert.deepEqual(sieveSteps(n).primes, want, `n = ${n}`);
  }
});

test('the smallest prime factor table and the factorization by reading it agree with dividing by 2, 3, 4, ...', () => {
  const spf = smallestPrimeFactors(30);
  assert.deepEqual(spf.slice(2), [2, 3, 2, 5, 2, 7, 2, 3, 2, 11, 2, 13, 2, 3, 2, 17, 2, 19, 2, 3, 2, 23, 2, 5, 2, 3, 2, 29, 2]);
  const run = spfFactorSteps(60, 99);
  assert.deepEqual(run.found, [2, 2, 3, 5]);
  assert.deepEqual(run.steps.map((s) => s.rest), [60, 30, 15, 5, 1]);
  assert.deepEqual(run.powers, [[2, 2], [3, 1], [5, 1]]);
  assert.equal(run.divisors, 12);
  assert.equal(spfFactorSteps(97, 99).found.length, 1, 'a prime reads itself');
  assert.equal(spfFactorSteps(360, 400).divisors, 24);
  assert.equal(spfFactorSteps(720720, 720720).divisors, 240);
  for (let x = 2; x <= 400; x++) {
    const want = [];
    let rest = x;
    for (let d = 2; d * d <= rest; d++) while (rest % d === 0) { want.push(d); rest /= d; }
    if (rest > 1) want.push(rest);
    assert.deepEqual(spfFactorSteps(x, 400).found, want, `x = ${x}`);
  }
});
