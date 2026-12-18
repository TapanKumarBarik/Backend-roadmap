import test from 'node:test';
import assert from 'node:assert/strict';
import { lruRun } from './lru.js';

const ops = [
  { kind: 'put', key: 'a', value: 1 }, { kind: 'put', key: 'b', value: 2 }, { kind: 'get', key: 'a' },
  { kind: 'put', key: 'c', value: 3 }, { kind: 'get', key: 'b' }, { kind: 'get', key: 'a' }
];

test('the example of the lecture: b is evicted by c, get b misses, and the order ends c, a', () => {
  const run = lruRun(2, ops);
  assert.deepEqual(run.order, ['c', 'a']);
  assert.equal(run.hits, 2);
  assert.equal(run.misses, 1);
  assert.equal(run.evictions, 1);
  const evict = run.steps.find((s) => s.kind === 'put-new' && s.evicted);
  assert.equal(evict?.evicted, 'b');
});

test('a hit moves the key to the most recent end', () => {
  const run = lruRun(3, [{ kind: 'put', key: 'a', value: 1 }, { kind: 'put', key: 'b', value: 2 }, { kind: 'put', key: 'c', value: 3 }, { kind: 'get', key: 'a' }]);
  assert.deepEqual(run.order, ['b', 'c', 'a']);
});

test('writing a key that is already there replaces its value and evicts nothing', () => {
  const run = lruRun(2, [{ kind: 'put', key: 'a', value: 1 }, { kind: 'put', key: 'b', value: 2 }, { kind: 'put', key: 'a', value: 9 }]);
  assert.equal(run.evictions, 0);
  assert.deepEqual(run.order, ['b', 'a']);
  assert.equal(run.steps[run.steps.length - 1].values.a, 9);
});

test('the run agrees with a simple model on random operations', () => {
  let x = 7;
  for (let t = 0; t < 200; t++) {
    const capacity = 1 + (t % 4);
    /** @type {any[]} */
    const list = [];
    for (let i = 0; i < 30; i++) {
      x = (x * 7919 + 13) % 1000003;
      list.push(x % 3 === 0 ? { kind: 'get', key: 'abcdef'[Math.floor(x / 3) % 6] } : { kind: 'put', key: 'abcdef'[Math.floor(x / 3) % 6], value: x % 100 });
    }
    const run = lruRun(capacity, list);
    /** @type {string[]} */
    let order = [];
    for (const op of list) {
      if (op.kind === 'get') {
        if (order.includes(op.key)) order = [...order.filter((k) => k !== op.key), op.key];
      } else if (order.includes(op.key)) order = [...order.filter((k) => k !== op.key), op.key];
      else order = [...(order.length === capacity ? order.slice(1) : order), op.key];
    }
    assert.deepEqual(run.order, order, `case ${t}`);
    assert.ok(run.order.length <= capacity);
  }
});
