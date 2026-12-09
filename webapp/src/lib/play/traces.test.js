import test from 'node:test';
import assert from 'node:assert/strict';
import { BIT_OPS, bitsOf, valueOf, signed8, writtenAs, divisionSteps, xorSteps, mod, clockFacts, josephus, josephusEverySecond, doorPasses, divisorsOf } from './traces.js';
import { PLAYS, isPlay } from './registry.js';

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
    assert.ok(play.title && play.blurb.length > 40, `${name} has words`);
    assert.ok(isPlay(name));
  }
  for (const name of ['constructor', 'toString', '__proto__', 'nothing']) assert.equal(isPlay(name), false);
});
