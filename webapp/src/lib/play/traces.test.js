import test from 'node:test';
import { cacheBudget } from './widgets/cacheBudget.js';
import assert from 'node:assert/strict';
import { BIT_OPS, bitsOf, valueOf, signed8, writtenAs, divisionSteps, xorSteps, mod, clockFacts, josephus, josephusEverySecond, doorPasses, divisorsOf } from './traces.js';
import { PLAYS, isPlay } from './registry.js';
import { BLURBS } from './blurbs.js';

test('bits: a row of switches is a number, whichever way it is read', () => {
  assert.deepEqual(bitsOf(90), [0, 1, 0, 1, 1, 0, 1, 0]);
  for (let x = 0; x < 256; x += 1) assert.equal(valueOf(bitsOf(x)), x);
  assert.equal(signed8(255), -1);
  assert.equal(signed8(128), -128);
  assert.equal(signed8(127), 127);
  assert.deepEqual(writtenAs(90), { unsigned: '90', signed: '90', binary: '01011010', octal: '0o132', hex: '0x5A' });
  assert.equal(writtenAs(255).signed, '-1');
});

test('the eight-bit operations do what the operators do, and stay in eight bits', () => {
  for (let a = 0; a < 256; a += 7) {
    for (let b = 0; b < 256; b += 11) {
      assert.equal(BIT_OPS.and.run(a, b), a & b);
      assert.equal(BIT_OPS.or.run(a, b), a | b);
      assert.equal(BIT_OPS.xor.run(a, b), a ^ b);
    }
    for (const op of Object.values(BIT_OPS)) assert.ok(op.run(a, 5) >= 0 && op.run(a, 5) <= 255);
  }
  assert.equal(BIT_OPS.not.run(90), 165);
  assert.equal(BIT_OPS.not.run(255), 0);
  assert.equal(BIT_OPS.shl.run(200), 144, 'the top bit falls off');
  assert.equal(BIT_OPS.shr.run(90), 45);
  assert.equal(signed8(BIT_OPS.not.run(0)), -1, '~0 is -1 when read as signed');
});

test('converting by repeated division gives the digits JavaScript gives, and the steps are the divisions of the lecture', () => {
  for (let n = 0; n <= 300; n += 1) {
    for (let base = 2; base <= 16; base += 1) assert.equal(divisionSteps(n, base).digits, n.toString(base).toUpperCase(), `${n} in base ${base}`);
  }
  assert.equal(divisionSteps(1024, 2).digits, '10000000000', 'the lecture prints 1024 -> 10000000000');
  const ninety = divisionSteps(90, 2);
  assert.deepEqual(ninety.steps.map((s) => [s.value, s.quotient, s.remainder]), [[90, 45, 0], [45, 22, 1], [22, 11, 0], [11, 5, 1], [5, 2, 1], [2, 1, 0], [1, 0, 1]]);
  assert.equal(divisionSteps(0, 2).digits, '0');
  assert.throws(() => divisionSteps(-1, 2), RangeError);
  assert.throws(() => divisionSteps(5, 1), RangeError);
  assert.throws(() => divisionSteps(2.5, 2), RangeError);
});

test('XOR from the left leaves the one number without a partner, and says which bits met and cancelled', () => {
  const steps = xorSteps([4, 9, 4, 7, 9]);
  assert.deepEqual(steps.map((s) => s.after), [4, 13, 9, 14, 7]);
  assert.equal(steps.at(-1).after, 7);
  assert.equal(steps[2].cancelled, 4, 'the second 4 meets the first and the bit cancels');
  assert.equal(steps[0].cancelled, 0);
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
  for (let round = 0; round < 50; round += 1) {
    const pairs = Array.from({ length: 1 + (next() % 5) }, () => next() % 200);
    const single = 200 + (next() % 50);
    const list = [...pairs, ...pairs, single].sort(() => (next() % 3) - 1);
    assert.equal(xorSteps(list).at(-1).after, single);
  }
});

test('a remainder is never negative, and reducing before adding changes nothing', () => {
  assert.equal(mod(17, 12), 5);
  assert.equal(mod(-1, 12), 11);
  assert.equal(mod(-13, 12), 11);
  assert.equal(mod(24, 12), 0);
  assert.deepEqual(clockFacts(17, 12), { laps: 1, at: 5 });
  assert.deepEqual(clockFacts(5, 12), { laps: 0, at: 5 });
  for (let m = 2; m <= 24; m += 1) {
    for (let a = 0; a <= 100; a += 9) {
      for (let b = 0; b <= 100; b += 13) {
        assert.equal(mod(a + b, m), mod(mod(a, m) + mod(b, m), m));
        assert.equal(mod(a * b, m), mod(mod(a, m) * mod(b, m), m));
      }
      assert.equal(clockFacts(a, m).laps * m + clockFacts(a, m).at, a);
    }
  }
});

test('the circle of people: the survivor matches the formula, the recurrence and the answers of the lecture', () => {
  assert.equal(josephus(10, 2).survivor, 5);
  assert.equal(josephus(41, 3).survivor, 31, 'the classic: 41 people, every third');
  assert.equal(josephus(7, 3).survivor, 4);
  assert.equal(josephus(100, 2).survivor, 73);
  assert.equal(josephus(1, 5).survivor, 1);
  assert.deepEqual(josephus(1, 5).steps, []);
  for (let n = 1; n <= 200; n += 1) assert.equal(josephus(n, 2).survivor, josephusEverySecond(n), `n = ${n}`);
  for (const k of [2, 3, 4, 5, 7]) {
    for (let n = 1; n <= 60; n += 1) {
      let position = 0; // the recurrence: one person left is person 0, and each added person shifts the survivor by k
      for (let size = 2; size <= n; size += 1) position = (position + k) % size;
      assert.equal(josephus(n, k).survivor, position + 1, `n = ${n}, k = ${k}`);
    }
  }
  const run = josephus(10, 2);
  assert.deepEqual(run.order, [2, 4, 6, 8, 10, 3, 7, 1, 9]);
  assert.deepEqual([...run.order, run.survivor].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'everyone leaves once but the survivor');
  assert.deepEqual(run.steps[0], { counted: [1, 2], out: 2, left: [1, 3, 4, 5, 6, 7, 8, 9, 10] });
  assert.deepEqual(josephus(5, 7).steps[0].counted.length, 7, 'counting goes round the circle again when k is more than the people left');
  assert.throws(() => josephus(0, 2), RangeError);
  assert.throws(() => josephus(5, 0), RangeError);
});

test('the doors: only the perfect squares are open at the end, and a door is flipped once for each of its divisors', () => {
  const { passes, touched, openAtEnd } = doorPasses(100);
  assert.deepEqual(openAtEnd, [1, 4, 9, 16, 25, 36, 49, 64, 81, 100]);
  assert.equal(passes.length, 100);
  assert.deepEqual(passes[0].flipped.length, 100, 'pass 1 flips every door');
  assert.deepEqual(passes[0].open.length, 100);
  assert.deepEqual(passes[1].flipped.slice(0, 3), [2, 4, 6]);
  assert.deepEqual(passes[1].open.slice(0, 4), [1, 3, 5, 7], 'after pass 2 the even doors are shut again');
  for (let d = 1; d <= 100; d += 1) assert.equal(touched[d], divisorsOf(d).length, `door ${d}`);
  assert.equal(touched[36], 9);
  assert.deepEqual(divisorsOf(36), [1, 2, 3, 4, 6, 9, 12, 18, 36]);
  for (const n of [1, 2, 10, 50, 150]) assert.deepEqual(doorPasses(n).openAtEnd, Array.from({ length: Math.floor(Math.sqrt(n)) }, (_, i) => (i + 1) ** 2));
});

test('every piece a lecture can embed has a kind, a title and text for a reader without scripts', () => {
  for (const [name, play] of Object.entries(PLAYS)) {
    assert.ok(['Playground', 'Step through'].includes(play.kind), `${name} has a kind`);
    assert.ok(play.title && BLURBS[name].length > 40, `${name} has words`);
    assert.ok(isPlay(name));
  }
  for (const name of ['constructor', 'toString', '__proto__', 'nothing']) assert.equal(isPlay(name), false);
});

// ── lecture 4: the work, the factor pairs, the prime test ──

test('the work of each way grows as the lecture says, and the budget table is right about what fits in a second', async () => {
  const { workFor, formatSteps, formatTime } = await import('./traces.js');
  const fits = (n) => Object.fromEntries(workFor(n).map((w) => [w.key, w.fits]));
  assert.deepEqual(fits(100_000), { log: true, sqrt: true, n: true, nlogn: true, n2: false }, 'n up to 10⁵: one pass or a sort, never every pair');
  assert.equal(fits(5_000).n2, true, 'n up to 5,000: every pair');
  assert.equal(fits(10 ** 12).n, false, "Riya's n = 10¹²: the plain loop is hopeless");
  assert.equal(fits(10 ** 12).sqrt, true, '…and the loop to √n is not');
  const riya = Object.fromEntries(workFor(10 ** 12).map((w) => [w.key, w]));
  assert.equal(riya.sqrt.steps, 1_000_000, 'a million steps instead of a million million');
  assert.equal(riya.n.steps, 10 ** 12);
  assert.equal(Object.fromEntries(workFor(10 ** 18).map((w) => [w.key, w.fits])).log, true, '10¹⁸ needs halving each step');
  assert.equal(formatSteps(1_000_000), '10⁶');
  assert.equal(formatSteps(10 ** 12), '10¹²');
  assert.equal(formatSteps(3_200_000_000), '3.2 × 10⁹');
  assert.equal(formatSteps(9_990_000_000), '10¹⁰', 'rounding up carries into the exponent');
  assert.equal(formatSteps(316), '316');
  assert.equal(formatTime(0.00001), 'under a millisecond');
  assert.equal(formatTime(0.5), '500 ms');
  assert.equal(formatTime(1), '1 second');
  assert.equal(formatTime(90), '1.5 minutes');
  assert.equal(formatTime(10 ** 4), '2.8 hours', "Riya's loop: ten thousand seconds");
  assert.match(formatTime(10 ** 28), /years$/);
  assert.throws(() => workFor(1), RangeError);
});

test('the pairs loop reproduces the table of the lecture: factors, and the steps of the slow loop against the pairs loop', async () => {
  const { factorScan } = await import('./traces.js');
  const table = [[1, 1, 1, 1], [12, 6, 12, 3], [36, 9, 36, 6], [97, 2, 97, 9], [1_000_000, 49, 1_000_000, 1000]]; // n, factors, slow steps, pairs steps
  for (const [n, factors, slow, pairs] of table) {
    const run = factorScan(n);
    assert.deepEqual([run.count, run.slowSteps, run.steps.length], [factors, slow, pairs], `n = ${n}`);
    assert.equal(run.factors.length, run.count, 'the list of factors has as many as were counted');
    for (const f of run.factors) assert.equal(n % f, 0);
  }
  assert.deepEqual(factorScan(36).factors, [1, 2, 3, 4, 6, 9, 12, 18, 36]);
  assert.deepEqual(factorScan(100).factors, [1, 2, 4, 5, 10, 20, 25, 50, 100], 'the lecture\'s Practice 3: nine factors');
  assert.deepEqual(factorScan(36).steps.filter((s) => s.divides).map((s) => [s.i, s.other]), [[1, 36], [2, 18], [3, 12], [4, 9], [6, 6]], 'the five pairs of the lecture, the last one counted once');
  assert.equal(factorScan(36).steps.at(-1).square, true);
  assert.equal(factorScan(36).steps.at(-1).count, 9);
  assert.throws(() => factorScan(0), RangeError);
});

test('trial division decides the way the lecture says: the primes under 50, 91 is 7 × 13, 97 is prime, and 1 is not', async () => {
  const { primeScan } = await import('./traces.js');
  const primes = Array.from({ length: 50 }, (_, n) => n).filter((n) => primeScan(n).prime);
  assert.deepEqual(primes, [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]);
  assert.deepEqual(primeScan(1), { prime: false, reason: 'below', steps: [], factor: null });
  assert.deepEqual(primeScan(0), { prime: false, reason: 'below', steps: [], factor: null });
  assert.equal(primeScan(2).reason, 'small');
  assert.equal(primeScan(100).reason, 'even', 'every other even number has the factor 2');
  const ninetyOne = primeScan(91);
  assert.deepEqual([ninetyOne.prime, ninetyOne.factor, ninetyOne.steps.map((s) => s.i)], [false, 7, [3, 5, 7]], 'it stops at the first factor');
  const ninetySeven = primeScan(97);
  assert.deepEqual([ninetySeven.prime, ninetySeven.steps.map((s) => s.i)], [true, [3, 5, 7, 9]], 'odd i only, while i × i ≤ 97');
  assert.equal(primeScan(121).factor, 11, 'a perfect square: 11 × 11');
  assert.equal(primeScan(51).factor, 3);
  assert.equal(primeScan(999_999_999_989).prime, true, 'the lecture\'s largest prime below 10¹²');
  assert.throws(() => primeScan(-3), RangeError);
});

// ── lecture 6: the lowest 1 bit, Kernighan, subsets ──

const binary = (v) => v.toString(2).padStart(8, '0');

test('the two tricks print what the lecture prints for 180, and 0 and 255 do not break them', async () => {
  const { lowestBitRows } = await import('./traces.js');
  const rows = lowestBitRows(0b10110100);
  assert.deepEqual([rows.n, rows.minusOne, rows.cleared, rows.negated, rows.isolated].map(binary), ['10110100', '10110011', '10110000', '01001100', '00000100']);
  assert.deepEqual(lowestBitRows(0), { n: 0, minusOne: 255, cleared: 0, negated: 0, isolated: 0 }, '0 has no 1 bit: nothing to clear or keep');
  assert.equal(lowestBitRows(255).isolated, 1);
  for (let n = 0; n < 256; n += 1) {
    const r = lowestBitRows(n);
    assert.equal(r.cleared, n & (n - 1) & 255);
    assert.equal(r.isolated === 0 ? n : n - r.cleared, r.isolated === 0 ? 0 : r.isolated, 'what is cleared plus what is kept is n');
    assert.equal(r.isolated & (r.isolated - 1), 0, 'what is kept is at most one bit');
  }
});

test("Kernighan's loop runs once per 1 bit, and counts the same as counting every bit", async () => {
  const { kernighanSteps } = await import('./traces.js');
  const run = kernighanSteps(0b10110100);
  assert.deepEqual(run.steps.map((s) => binary(s.after)), ['10110000', '10100000', '10000000', '00000000']);
  assert.equal(run.ones, 4);
  assert.deepEqual(kernighanSteps(0), { steps: [], ones: 0 });
  assert.equal(kernighanSteps(128).ones, 1, 'a power of two takes one step');
  for (let n = 0; n < 256; n += 1) assert.equal(kernighanSteps(n).ones, n.toString(2).replaceAll('0', '').length, `n = ${n}`);
});

test('counting from 0 to 2ⁿ − 1 lists every subset once, in the order the lecture prints', async () => {
  const { subsetMasks } = await import('./traces.js');
  const run = subsetMasks(['ham', 'olives', 'peppers']);
  assert.deepEqual(run.map((r) => `${r.bits}  ${r.chosen.join(', ') || '(none)'}`), [
    '000  (none)', '001  ham', '010  olives', '011  ham, olives', '100  peppers', '101  ham, peppers', '110  olives, peppers', '111  ham, olives, peppers'
  ]);
  const four = subsetMasks(['a', 'b', 'c', 'd']);
  assert.equal(four.length, 16);
  assert.equal(new Set(four.map((r) => r.chosen.join())).size, 16, 'no subset twice');
});

test('cache budget: the minimum slider setting fits, and every lower setting overloads the database', () => {
  for (let reads = 100; reads <= 5000; reads += 100) {
    for (let budget = 0; budget <= 1000; budget += 25) {
      const { target } = cacheBudget(reads, 0, budget);
      assert.ok(Number.isInteger(target) && target >= 0 && target <= 100);
      for (let rate = 0; rate <= 100; rate++) {
        const result = cacheBudget(reads, rate, budget);
        assert.equal(result.hits + result.misses, reads);
        assert.equal(result.spare, budget - result.misses);
        assert.equal(result.spare >= 0, rate >= target);
      }
    }
  }
});
