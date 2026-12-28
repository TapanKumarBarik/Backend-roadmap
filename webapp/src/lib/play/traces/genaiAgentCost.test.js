import test from 'node:test';
import assert from 'node:assert/strict';
import { COVERS, DEFAULTS, breakEven, byHuman, compare, perRequest, table, verdict } from './genaiAgentCost.js';

// The expected text is what Program 3 of lesson 01 printed (every input a made-up round number).

test('the lesson table: cost and resolved share of both designs at the eight coverages, and which is cheaper', () => {
  const printed = [
    ['1.000', '0.150', '97.0', '0.720', '85.0', 'workflow'], ['0.950', '0.344', '92.2', '0.720', '85.0', 'workflow'], ['0.900', '0.538', '87.3', '0.720', '85.0', 'workflow'],
    ['0.850', '0.732', '82.5', '0.720', '85.0', 'agent'], ['0.800', '0.926', '77.6', '0.720', '85.0', 'agent'], ['0.700', '1.314', '67.9', '0.720', '85.0', 'agent'],
    ['0.600', '1.702', '58.2', '0.720', '85.0', 'agent'], ['0.500', '2.090', '48.5', '0.720', '85.0', 'agent']
  ];
  const rows = table(DEFAULTS);
  assert.equal(rows.length, 8);
  rows.forEach((r, i) => {
    const [cover, cw, rw, ca, ra, cheaper] = printed[i];
    assert.deepEqual([r.cover.toFixed(3), r.workflow.cost.toFixed(3), (r.workflow.resolved * 100).toFixed(1), r.agent.cost.toFixed(3), (r.agent.resolved * 100).toFixed(1), r.cheaper], [cover, cw, rw, ca, ra, cheaper], `cover ${cover}`);
  });
});

test('the break-even coverage is 0.853, and 0.691, 0.784, 0.853, 0.872 when a person costs 0.50, 1.00, 4.00, 20.00', () => {
  assert.equal(breakEven(DEFAULTS).toFixed(3), '0.853');
  assert.deepEqual(byHuman(DEFAULTS).map((x) => x.cover.toFixed(3)), ['0.691', '0.784', '0.853', '0.872']);
});

test('the worked example of section 3: 0.538 against 0.720 at 90% coverage, and the agent already cheaper (0.720 against 0.732) at 85%', () => {
  const c90 = compare(DEFAULTS, 0.9);
  assert.deepEqual([c90.workflow.cost.toFixed(3), c90.agent.cost.toFixed(3)], ['0.538', '0.720']);
  const c85 = compare(DEFAULTS, 0.85);
  assert.deepEqual([c85.workflow.cost.toFixed(3), c85.agent.cost.toFixed(3)], ['0.732', '0.720']);
});

test('at the break-even coverage the two costs are equal, and the agent cost does not depend on coverage', () => {
  const x = breakEven(DEFAULTS);
  const c = compare(DEFAULTS, x);
  assert.ok(Math.abs(c.workflow.cost - c.agent.cost) < 1e-12);
  assert.equal(perRequest(0.5, 0.12, 0.85, true, 4).cost, perRequest(1, 0.12, 0.85, true, 4).cost);
});

test('verdict: inside by default; an agent that is as cheap and as good as the workflow wins everywhere; a hopeless agent loses everywhere', () => {
  assert.equal(verdict(DEFAULTS).kind, 'inside');
  assert.equal(verdict({ ...DEFAULTS, costA: 0.03, pA: 0.97 }).kind, 'agentAlways');
  assert.equal(verdict({ ...DEFAULTS, pA: 0.01 }).kind, 'workflowAlways');
  assert.deepEqual(COVERS, [1, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5]);
});
