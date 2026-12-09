// The console of the lessons' JavaScript runner (public/runner/js-console.js) must print what Node prints: a lecture shows Node's output under each example,
// and a reader who presses Run should see the same. So every value here is printed by the console under test and by Node's own util.format, and the two
// must agree character for character.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import util from 'node:util';
import vm from 'node:vm';
import { consoleSourcePath } from '../../../../scripts/lib/jsSandbox.mjs';

const installed = vm.runInThisContext(fs.readFileSync(consoleSourcePath, 'utf8'))(() => {}, {});
const mine = (args) => installed.format(args);

class Point { constructor(x, y) { this.x = x; this.y = y; } }
class Animal { constructor(name) { this.name = name; } }
class Dog extends Animal { constructor(name) { super(name); this.tricks = ['sit', 'roll']; } }
const circular = { name: 'loop' }; circular.self = circular;
const circularInArray = { a: [1, 2] }; circularInArray.a.push(circularInArray);
const nullPrototype = Object.create(null); nullPrototype.a = 1;
const sparse = [1, 2, 3, 4]; delete sparse[1]; delete sparse[2];
const withKey = [1, 2, 3]; withKey.extra = 'x';
function named() {}
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const long = 'x'.repeat(100);
const multi = 'line one is long enough\nline two is long enough too\nline three is also long enough';

const CASES = [
  [1], [-0], [1.5], [NaN], [Infinity], [10n], [true], [null], [undefined], ['hi'], ["it's"], ['say "hi"'], ["it's \"both\""], ['tab\there'],
  ['a', 'b', 1, 2], ['a', 1, [1, 2]], [[1, 2, 3]], [[]], [{}], [{ a: 1, b: 'two', c: [3] }], [[1, 'two', [3, [4]]]], [[undefined, null]],
  [{ 'key with space': 1, valid_id: 2, 3: 'x', '4a': 'y' }],
  [[1, 2, 3, 4, 5, 6]], [[1, 2, 3, 4, 5, 6, 7]], [many(30, (i) => i + 1)], [many(120, (i) => i)], [many(10, (i) => `item${i}`)], [many(26, (i) => String.fromCharCode(97 + i))],
  [[1.5, 2.25, 3.125, 4, 5, 6, 7, 8]], [[-1, -22, 333, -4444, 5, 6, 7, 8, 9]], [[10n, 20n, 30n, 40n, 50n, 60n, 70n]], [[true, false, true, false, true, false, true]],
  [[[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14]]], [many(5, (i) => many(5, (j) => i * 5 + j))],
  [new Map()], [new Map([['a', 1], ['b', [1, 2]]])], [new Set()], [new Set([1, 'x', [2]])], [new Map([[{ k: 1 }, new Set([1])]])],
  [new Point(1, 2)], [new Dog('Rex')], [[new Point(1, 2), new Point(3, 4)]], [nullPrototype], [circular], [circularInArray], [sparse], [withKey], [named], [Point], [Dog], [Math.max],
  [{ a: { b: { c: { d: 1 } } } }], [[[[[1]]]]], [{ a: { b: { c: {} } } }], [{ a: { b: { c: [] } } }],
  [new Date(0)], [new Date(NaN)], [/ab+c/gi], [new Number(3)], [new String('s')], [new Boolean(false)], [new Uint8Array([1, 2, 3])], [new Float64Array(3)],
  [long], [[long]], [{ s: long }], [multi], [{ m: multi }], [[multi, 1]],
  [{ f() {}, g: () => 1, h: function () {} }], [{ '': 1 }],
  ['%s is %d years', 'Ann', 30], ['%s', { a: 1 }], ['%s', [1, 2]], ['%s', 12n], ['%s', null], ['%s', undefined], ['%s', -0], ['%d', '42abc'], ['%i', 3.9], ['%f', '1.5x'], ['%j', { a: [1] }], ['%O', { a: 1 }],
  ['100%'], ['100%', 5], ['%% and %s', 'x'], ['%c styled', 'css'], ['%s %s', 'only one'], ['a %x b', 1], ['%d%%', 50], ['%s', new Point(1, 2)], ['%s', new Date(0)],
  [{ a: 'x'.repeat(30), b: 'y'.repeat(30), c: 'z'.repeat(30) }], [Object.fromEntries(many(26, (i) => [String.fromCharCode(97 + i), i]))],
  [[{ id: 1, name: 'Ann', tags: ['a', 'b'] }, { id: 2, name: 'Bob', tags: [] }]], [{ list: many(12, (i) => ({ i })) }],
  [Object.entries({ x: 1, y: 2 })], [[...'hello']], [[0.1 + 0.2, 1 / 3, 1e21, 1e-7, 2 ** 53]], [[Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, 2n ** 64n]], [new Array(3)], [new Array(200).fill(7)],
  [[function () {}, () => {}, class A {}]], [{ nested: { map: new Map([[1, { a: [1, 2, { b: 3 }] }]]) } }],
  [['é', 'ab', 'cd', 'ef', 'gh', 'ij', 'kl', 'mn']]
];

test('console.log prints the same text as Node, on handwritten values', () => {
  for (const args of CASES) assert.equal(mine(args), util.format(...args), util.inspect(args, { depth: 1, breakLength: 100 }).slice(0, 120));
});

test('console.log prints the same text as Node, on a thousand random nested values', () => {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const words = ['a', 'bb', 'ccc', 'hello', 'a longer string value', "it's", 'x'.repeat(25), '', 'tab\t'];
  const make = (depth) => {
    const k = rnd();
    if (depth > 4 || k < 0.35) return pick([() => Math.floor(rnd() * 1000) - 200, () => rnd() * 100, () => pick(words), () => rnd() < 0.5, () => null, () => undefined, () => BigInt(Math.floor(rnd() * 100)), () => -0])();
    if (k < 0.6) return many(Math.floor(rnd() * 14), () => make(depth + 1));
    if (k < 0.8) { const o = {}; for (let i = 0, n = Math.floor(rnd() * 7); i < n; i++) o[pick(['a', 'b', 'name', 'list', 'x y', 'k1', 'id', 'value', '9z'])] = make(depth + 1); return o; }
    if (k < 0.9) return new Set(many(Math.floor(rnd() * 6), () => make(depth + 2)));
    return new Map(many(Math.floor(rnd() * 5), () => [pick(words), make(depth + 2)]));
  };
  for (let i = 0; i < 1000; i++) {
    const args = pick([() => [make(0)], () => [make(0), make(0)], () => ['label', make(0)], () => [many(7 + Math.floor(rnd() * 40), () => pick([() => Math.floor(rnd() * 100000), () => pick(words), () => Math.floor(rnd() * 20) - 5])())]])();
    assert.equal(mine(args), util.format(...args), `case ${i}`);
  }
});

test('(1234.5).toLocaleString("en-US") works in an engine that has no Intl, and agrees with Node', () => {
  const numbers = [0, -0, 1, -1, 0.5, 1.005, 2.5, 1234.5, 1234567.891, 999.9995, 0.0005, 1e21, 1.5e-7, 5000050000, 91.25, 1157.4074074074074, 5981.920700956055, 99999.9999, 0.1 + 0.2, -2.5, -1234.5678, 182500000000, 1 / 3, 2 ** 53];
  const options = [undefined, { maximumFractionDigits: 0 }, { maximumFractionDigits: 1 }, { maximumFractionDigits: 2 }, { minimumFractionDigits: 2 }, { minimumFractionDigits: 1, maximumFractionDigits: 3 }, { useGrouping: false }, { maximumFractionDigits: 6 }];
  for (const n of numbers) for (const o of options) assert.equal(installed.localeNumber(n, 'en-US', o), n.toLocaleString('en-US', o), `${n} ${JSON.stringify(o)}`);
  for (const n of [0n, 5n, -5n, 1234n, 123456789012345678901234567890n, -1000n]) assert.equal(installed.localeNumber(n), n.toLocaleString('en-US'));
});
