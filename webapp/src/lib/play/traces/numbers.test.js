import test from 'node:test';
import assert from 'node:assert/strict';
import { bitColumnSteps, bitCycleSteps, carryAddSteps, fibDoublingSteps, grayXorSteps, deleteOneSteps, longDivisionSteps, pairRemainderSteps, pascalRowSteps, permRankSteps, sieveSteps, smallestPrimeFactors, spfFactorSteps } from './numbers.js';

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

test('the in-place row for n = 6, r = 3 goes 1, 1 0 0, 1 2 1 0, 1 3 3 1, 1 4 6 4, 1 5 10 10, 1 6 15 20 as the lecture prints', () => {
  const run = pascalRowSteps(6, 3, 10**9);
  assert.deepEqual(run.steps.map((s) => s.row), [[1, 0, 0, 0], [1, 1, 0, 0], [1, 2, 1, 0], [1, 3, 3, 1], [1, 4, 6, 4], [1, 5, 10, 10], [1, 6, 15, 20]]);
  assert.deepEqual(run.steps[2].changed, [2, 1], 'from the right, so the left cell still has its old value');
  assert.deepEqual(run.steps[5].changed, [3, 2, 1], 'at most r cells');
  assert.equal(run.value, 20);
  assert.equal(pascalRowSteps(10, 3, 7).value, 1, '120 mod 7');
  assert.equal(pascalRowSteps(52, 5, 10**9 + 7).value, 2598960);
});

test('the in-place row agrees with the exact binomial coefficient for every n up to 25, r and four moduli', () => {
  const binomial = (n, k) => { let value = 1n; for (let i = 1n; i <= BigInt(k); i++) value = (value * (BigInt(n) - i + 1n)) / i; return value; };
  for (const m of [2, 7, 10, 1000]) {
    for (let n = 0; n <= 25; n++) {
      for (let r = 0; r <= n; r++) assert.equal(BigInt(pascalRowSteps(n, r, m).value), binomial(n, r) % BigInt(m), `C(${n}, ${r}) mod ${m}`);
    }
  }
});

test('the rank of "view" is 15 (2 x 3! + 1 x 2! + 1), and a word with all letters in order has the rank 1', () => {
  const run = permRankSteps('view');
  assert.deepEqual(run.steps.slice(1).map((s) => [s.smallerAt.length, s.factor, s.add]), [[2, 6, 12], [1, 2, 2], [0, 1, 0], [0, 1, 0]]);
  assert.deepEqual(run.steps.map((s) => s.rank), [1, 13, 15, 15, 15]);
  assert.deepEqual(run.steps[1].smallerAt, [1, 2], 'e and i come after v and are smaller');
  assert.equal(permRankSteps('abcde').rank, 1);
  assert.equal(permRankSteps('edcba').rank, 120);
});

test('the rank agrees with listing the permutations in dictionary order, for every permutation of abcde', () => {
  const all = (letters) => (letters.length <= 1 ? [letters.join('')] : letters.flatMap((ch, k) => all([...letters.slice(0, k), ...letters.slice(k + 1)]).map((tail) => ch + tail)));
  const listed = all([...'abcde']);
  listed.forEach((word, k) => assert.equal(permRankSteps(word).rank, k + 1, word));
});

test('11 + 6 takes four rounds of XOR and carry, as the lecture prints: 13 and 4, 9 and 8, 1 and 16, 17 and 0', () => {
  const run = carryAddSteps(11, 6);
  assert.deepEqual(run.steps.map((s) => [s.sum, s.carry]), [[11, 6], [13, 4], [9, 8], [1, 16], [17, 0]]);
  assert.deepEqual(run.steps[1].from, [11, 6]);
  assert.equal(run.steps[1].both, 2, 'only bit 1 is set in both, and it moves one place left to become 4');
  assert.equal(run.value, 17);
  assert.equal(carryAddSteps(7, 1).steps.length - 1, 4, 'the carry travels through three 1s');
  assert.equal(carryAddSteps(0, 0).steps.length, 1, 'no round is needed');
});

test('the XOR and carry rounds agree with + for every pair below 100, and with 2^30 - 1 plus 1 taking 31 rounds', () => {
  for (let a = 0; a < 100; a++) for (let b = 0; b < 100; b++) assert.equal(carryAddSteps(a, b).value, a + b, `${a} + ${b}`);
  assert.equal(carryAddSteps(2 ** 30 - 1, 1).steps.length - 1, 31);
});

test('the pairs that differ, bit by bit, are 0, 4, 4 for [1, 3, 5], 8 in all, and agree with trying every pair', () => {
  const run = bitColumnSteps([1, 3, 5], 3);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.ones, s.zeros, s.add]), [[3, 0, 0], [1, 2, 4], [1, 2, 4]]);
  assert.equal(run.total, 8);
  const popcount = (x) => { let c = 0; for (; x; x &= x - 1) c++; return c; };
  let seed = 6;
  for (let t = 0; t < 300; t++) {
    const items = [];
    seed = (seed * 75 + 74) % 65537;
    for (let k = 0; k < 1 + (seed % 9); k++) { seed = (seed * 75 + 74) % 65537; items.push(seed % 64); }
    let want = 0;
    for (const a of items) for (const b of items) want += popcount(a ^ b);
    assert.equal(bitColumnSteps(items, 6).total, want, JSON.stringify(items));
  }
});

test('the 1 bits of 0 to 13 are counted by cycles: 7, 6, 6, 6 for the bit positions 0 to 3, 25 in all, as the lecture prints', () => {
  const run = bitCycleSteps(13, 4);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.cycles, s.period, s.rest, s.ones]), [[7, 2, 0, 7], [3, 4, 2, 6], [1, 8, 6, 6], [0, 16, 14, 6]]);
  assert.deepEqual(run.steps.map((s) => s.total), [0, 7, 13, 19, 25]);
  assert.equal(run.total, 25);
});

test('counting by cycles agrees with adding the 1 bits of every number, for every A below 300', () => {
  const popcount = (x) => { let c = 0; for (; x; x &= x - 1) c++; return c; };
  let want = 0;
  for (let a = 0; a < 300; a++) {
    want += popcount(a);
    assert.equal(bitCycleSteps(a, 10).total, want, `A = ${a}`);
  }
});

test('53 / 5 by binary long division takes 40 and 10 away: the bits 8 and 2 of the quotient, 3 left', () => {
  const run = longDivisionSteps(53, 5, 4);
  assert.deepEqual(run.steps.slice(1).map((s) => [s.k, s.piece, s.fits, s.rest, s.quotient]), [[3, 40, true, 13, 8], [2, 20, false, 13, 8], [1, 10, true, 3, 10], [0, 5, false, 3, 10]]);
  assert.equal(run.quotient, 10);
  assert.equal(run.remainder, 3);
});

test('binary long division agrees with whole-number division for every pair of small numbers', () => {
  for (let a = 0; a < 120; a++) for (let b = 1; b < 20; b++) {
    const run = longDivisionSteps(a, b, 7);
    assert.equal(run.quotient, Math.floor(a / b), `${a} / ${b}`);
    assert.equal(run.remainder, a % b, `${a} % ${b}`);
  }
});

test('F(13) by doubling goes down 13, 6, 3, 1, 0 and back up through the pairs (0, 1), (1, 1), (2, 3), (8, 13), (233, 377), as the lecture prints', () => {
  const run = fibDoublingSteps(13);
  assert.deepEqual(run.levels, [13, 6, 3, 1, 0]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.pair), [[0, 1], [1, 1], [2, 3], [8, 13], [233, 377]]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.n), [0, 1, 3, 6, 13]);
  assert.deepEqual(run.steps[5].from, [8, 13]);
  assert.equal(run.steps[5].c, 144);
  assert.equal(run.steps[5].d, 233);
  assert.equal(run.value, 233);
  assert.equal(run.calls, 5);
});

test('fast doubling agrees with adding up the Fibonacci numbers for every n up to 70, in about log2(n) calls', () => {
  let [a, b] = [0, 1];
  for (let n = 0; n <= 70; n++) {
    const run = fibDoublingSteps(n);
    assert.equal(run.value, a, `F(${n})`);
    assert.deepEqual(run.steps[run.steps.length - 1].pair, [a, b], `pair for ${n}`);
    assert.equal(run.calls, n === 0 ? 1 : Math.floor(Math.log2(n)) + 2, `calls for ${n}`);
    [a, b] = [b, a + b];
  }
});

test('the Gray code i ^ (i >> 1) goes 0, 1, 3, 2, 6, 7, 5, 4 for 3 bits, each code one bit from the one before, and the bit that changes is the number of zeros at the end of i', () => {
  const run = grayXorSteps(3);
  assert.deepEqual(run.steps.map((s) => s.gray), [0, 1, 3, 2, 6, 7, 5, 4]);
  assert.deepEqual(run.steps.slice(1).map((s) => s.bit), [0, 1, 0, 2, 0, 1, 0]);
  for (let n = 1; n <= 10; n++) {
    const codes = grayXorSteps(n).steps;
    assert.equal(new Set(codes.map((s) => s.gray)).size, 2 ** n, 'all different');
    codes.slice(1).forEach((s) => {
      const changed = s.gray ^ /** @type {number} */ (s.prev);
      assert.equal(changed & (changed - 1), 0, 'a single bit is what changed');
      let zeros = 0;
      for (let x = s.i; x % 2 === 0; x /= 2) zeros++;
      assert.equal(s.bit, zeros, `bit for i = ${s.i}`);
    });
  }
});
