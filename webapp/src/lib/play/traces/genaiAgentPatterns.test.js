import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, PATTERNS, allPatterns, schedule } from './genaiAgentPatterns.js';

// The expected table is what Program 1 of lesson 14 printed (pattern, calls, tokens in, tokens out, virtual seconds).

test('the lesson table: calls, tokens in, tokens out and virtual seconds of the seven patterns', () => {
  const printed = [
    ['single', 1, 27, 30, '1.40'], ['chain', 3, 70, 38, '3.16'], ['routing', 2, 54, 31, '2.22'], ['sections', 4, 108, 33, '2.22'],
    ['orchestrator', 5, 51, 138, '3.96'], ['evaluator', 3, 192, 33, '3.06'], ['agent', 4, 111, 16, '3.52']
  ];
  assert.deepEqual(allPatterns().map((r) => [r.id, r.count, r.tin, r.tout, r.seconds.toFixed(2)]), printed);
});

test('parallel sections make 4 calls and take 2.22 s because the three checks overlap: the critical path is one check and the draft', () => {
  const r = schedule(PATTERNS.find((p) => p.id === 'sections'));
  assert.equal(r.count, 4);
  assert.equal(r.seconds.toFixed(2), '2.22');
  assert.equal(r.critical.size, 2, 'one check and the draft');
  assert.ok(r.critical.has(3));
  assert.equal(r.sequential.toFixed(2), '3.86', 'run one after another they would take the sum, 3 x 0.82 + 1.4');
  assert.equal(r.saved.toFixed(2), '1.64');
});

test('the orchestrator spends the most output tokens and its critical path is the split, one worker and the synthesiser', () => {
  const r = schedule(PATTERNS.find((p) => p.id === 'orchestrator'));
  assert.equal(Math.max(...allPatterns().map((x) => x.tout)), 138);
  assert.equal(r.tout, 138);
  assert.equal(r.critical.size, 3);
  assert.equal(r.seconds.toFixed(2), '3.96');
});

test('the single call is the cheapest at 1 call and 1.40 s; the chain is more than twice as long at 3.16 s because its calls cannot overlap', () => {
  const [single, chain] = allPatterns();
  assert.deepEqual([single.count, single.tin, single.tout, single.seconds.toFixed(2)], [1, 27, 30, '1.40']);
  assert.ok(chain.seconds > 2 * single.seconds);
  assert.equal(chain.saved, 0, 'a chain has nothing to overlap');
});

test('the evaluator-optimizer reads the most input (192 tokens) because each retry re-sends the growing draft', () => {
  assert.equal(allPatterns().reduce((a, b) => (b.tin > a.tin ? b : a)).id, 'evaluator');
});

test('the clock is a parameter: a free call (0 s base) leaves only the output tokens, and the counts do not move', () => {
  const fast = allPatterns({ base: 0, perToken: 0.02 });
  assert.equal(fast[0].seconds.toFixed(2), '0.60');
  assert.deepEqual(fast.map((r) => r.count), allPatterns().map((r) => r.count));
  assert.deepEqual(fast.map((r) => r.tin), allPatterns().map((r) => r.tin));
  assert.equal(CLOCK.base, 0.8);
});
