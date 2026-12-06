import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, advise, applies, designCost, runScenario, simulate, stressTest, verdict } from './designSim.js';

const n = (id, kind, replicas = 1, label) => ({ id, kind, label: label || kind, replicas });
const e = (id, from, to, kind = 'sync') => ({ id, from, to, kind });
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`);

const URL_LOAD = { rps: 6000, readRatio: 0.95 };

// The beginner's design: client, one service, one database.
const naive = { nodes: [n('c', 'client'), n('s', 'service'), n('d', 'db')], edges: [e('1', 'c', 's', 'write'), e('2', 's', 'd', 'write')] };
// A lean design: two load balancers, four services, a cache beside the database, a replica for reads.
const lean = {
  nodes: [n('c', 'client'), n('lb', 'lb', 2), n('s', 'service', 4), n('k', 'cache'), n('d', 'db'), n('r', 'replica')],
  edges: [e('1', 'c', 'lb'), e('2', 'lb', 's'), e('3', 's', 'k', 'read'), e('4', 's', 'd', 'write'), e('5', 's', 'r', 'read')]
};

// The lean design with the headroom a 3x launch needs.
const solid = { nodes: lean.nodes.map((x) => (x.id === 's' ? { ...x, replicas: 8 } : x.id === 'r' ? { ...x, replicas: 2 } : x)), edges: lean.edges };

test('one service below its capacity answers everything, in its base time stretched by queueing', () => {
  const model = { nodes: [n('c', 'client'), n('s', 'service')], edges: [e('1', 'c', 's')] };
  const r = simulate(model, { rps: 1000, readRatio: 1 });
  near(r.success, 1);
  near(r.nodes.get('s').util, 0.4);
  near(r.ms, 15 / (1 - 0.4));
  assert.equal(r.nodes.get('s').status, 'ok');
});

test('load above capacity is shed in proportion: at 200% the box serves half', () => {
  const model = { nodes: [n('c', 'client'), n('s', 'service')], edges: [e('1', 'c', 's')] };
  const r = simulate(model, { rps: 5000, readRatio: 1 });
  near(r.nodes.get('s').util, 2);
  near(r.success, 0.5);
  assert.equal(r.nodes.get('s').status, 'over');
  near(r.ms, 15 * 20);
});

test('the naive design: one service for 6,000 requests a second can serve 2,500 of them', () => {
  const r = simulate(naive, URL_LOAD);
  near(r.nodes.get('s').util, 2.4);
  near(r.success, 1 / 2.4);
  // what the service serves reaches the database: reads fall back to the only arrow, a "write" one
  near(r.nodes.get('d').inR, 5700 / 2.4);
  near(r.nodes.get('d').inW, 300 / 2.4);
  assert.equal(r.bottleneck.id, 's');
});

test('a good design survives the normal peak, with the cache taking nine reads in ten', () => {
  const r = simulate(lean, URL_LOAD);
  near(r.success, 1);
  near(r.nodes.get('k').inR, 5700);
  near(r.nodes.get('r').inR, 570, 1e-6);   // the misses go to the replica, not the primary
  near(r.nodes.get('d').inR, 0);
  near(r.nodes.get('d').inW, 300);
  assert.equal(r.nodes.get('d').status, 'ok');
});

test('a cache drawn beside the database sends its misses to the same store', () => {
  const beside = { nodes: [n('c', 'client'), n('s', 'service', 4), n('k', 'cache'), n('d', 'db')], edges: [e('1', 'c', 's'), e('2', 's', 'k', 'read'), e('3', 's', 'd', 'write')] };
  const r = simulate(beside, { rps: 4000, readRatio: 1 });
  near(r.nodes.get('d').inR, 400);
  assert.ok(r.edgeList.some((x) => x.virtual && x.from === 'k' && x.to === 'd'));
});

test('without the cache, the replica takes all the reads and gives out; with it, only the misses', () => {
  const noCache = runScenario(lean, URL_LOAD, 'cachedown');
  near(noCache.nodes.get('r').util, 5700 / 4000);
  assert.equal(noCache.nodes.get('r').status, 'over');
  assert.ok(noCache.success < 0.75);
  assert.equal(runScenario(lean, URL_LOAD, 'coldcache').nodes.get('r').status, 'over');
});

test('when the database fails, writes are lost and reads carry on from the replica', () => {
  const r = runScenario(lean, URL_LOAD, 'dbdies');
  near(r.writeSuccess, 0);
  near(r.readSuccess, 1);
  assert.equal(r.nodes.get('d').status, 'down');
  assert.equal(verdict(r.success), 'degraded');
});

test('one instance of four services dying leaves the rest in charge; a single instance is a single point of failure', () => {
  assert.equal(verdict(runScenario(lean, URL_LOAD, 'appdies').success), 'pass');
  const single = { nodes: [n('c', 'client'), n('lb', 'lb', 1), n('s', 'service', 4), n('d', 'db')], edges: [e('1', 'c', 'lb'), e('2', 'lb', 's'), e('3', 's', 'd')] };
  near(runScenario(single, { rps: 1000, readRatio: 0.9 }, 'lbdies').success, 0);
});

test('an async arrow loads the queue with a copy of the writes and costs the user nothing', () => {
  const model = { nodes: [n('c', 'client'), n('s', 'service'), n('d', 'db'), n('q', 'queue')], edges: [e('1', 'c', 's'), e('2', 's', 'd', 'write'), e('3', 's', 'q', 'async')] };
  const r = simulate(model, { rps: 1000, readRatio: 0.5 });
  near(r.nodes.get('q').bgW, 500);
  near(r.success, 1);
  const queueOnly = simulate({ nodes: model.nodes, edges: [e('1', 'c', 's'), e('3', 's', 'q', 'async')] }, { rps: 1000, readRatio: 0.5 });
  near(queueOnly.success, 1); // the service answers; the queue is background work
});

test('boxes in a loop of arrows are reported, not looped forever', () => {
  const model = { nodes: [n('c', 'client'), n('a', 'service'), n('b', 'service')], edges: [e('1', 'c', 'a'), e('2', 'a', 'b'), e('3', 'b', 'a')] };
  const r = simulate(model, { rps: 100, readRatio: 1 });
  assert.ok(r.warnings.some((w) => /loop/.test(w)));
  near(r.success, 0);
});

test('a load balancer with nothing behind it fails every request and says so', () => {
  const r = simulate({ nodes: [n('c', 'client'), n('lb', 'lb')], edges: [e('1', 'c', 'lb')] }, { rps: 100, readRatio: 1 });
  near(r.success, 0);
  assert.ok(r.warnings.some((w) => /no arrow onward/.test(w)));
});

test('no client box means no traffic, with a hint', () => {
  const r = simulate({ nodes: [n('s', 'service')], edges: [] }, { rps: 100, readRatio: 1 });
  assert.ok(r.warnings.some((w) => /no Client/.test(w)));
});

test('the stress test skips scenarios the design cannot have, and scores the rest', () => {
  const t = stressTest(naive, URL_LOAD);
  const skipped = t.runs.filter((x) => x.skipped).map((x) => x.scenario.id);
  assert.deepEqual(skipped.sort(), ['cachedown', 'coldcache', 'lbdies']);
  assert.equal(t.total, 4);
  assert.ok(t.score < 50);
  const mid = stressTest(lean, URL_LOAD);
  const g = stressTest(solid, URL_LOAD);
  assert.equal(g.total, 7);
  assert.ok(g.score >= 95, `the solid design scored ${g.score}`);
  assert.ok(g.score > mid.score && mid.score > t.score, `${t.score} < ${mid.score} < ${g.score}`);
  assert.equal(g.runs.find((x) => x.scenario.id === 'spike').verdict, 'pass');
  assert.equal(mid.runs.find((x) => x.scenario.id === 'spike').verdict, 'down');
});

test('applies() follows the kind of box a scenario needs', () => {
  const cacheScenario = SCENARIOS.find((s) => s.id === 'cachedown');
  assert.equal(applies(naive, cacheScenario), false);
  assert.equal(applies(lean, cacheScenario), true);
  assert.equal(applies(naive, SCENARIOS.find((s) => s.id === 'normal')), true);
});

test('cost counts every instance', () => {
  assert.equal(designCost({ nodes: [n('s', 'service', 3), n('d', 'db', 1), n('c', 'client', 5)] }), 3 * 2 + 6);
});

test('advice names the box that gave out and what to do about it', () => {
  const naiveAdvice = advise(naive, stressTest(naive, URL_LOAD));
  assert.match(naiveAdvice.text, /normal peak/);
  assert.match(naiveAdvice.text, /service/i);
  assert.match(naiveAdvice.text, /instances/);
  const noCache = { nodes: [n('c', 'client'), n('s', 'service', 4), n('d', 'db')], edges: [e('1', 'c', 's'), e('2', 's', 'd')] };
  assert.match(advise(noCache, stressTest(noCache, URL_LOAD)).text, /Cache/);
  assert.match(advise(lean, stressTest(lean, URL_LOAD)).text, /launch day/i);
  assert.match(advise(solid, stressTest(solid, URL_LOAD)).text, /database fails/i);
});

test('a single database with two instances shares writes between them', () => {
  const heavy = { nodes: [n('c', 'client'), n('d', 'db', 2)], edges: [e('1', 'c', 'd')] };
  near(simulate(heavy, { rps: 1000, readRatio: 0 }).nodes.get('d').util, 0.5);
  near(simulate({ ...heavy, nodes: [n('c', 'client'), n('d', 'db', 1)] }, { rps: 1000, readRatio: 0 }).nodes.get('d').util, 1);
});
