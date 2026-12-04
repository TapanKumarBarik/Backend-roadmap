import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRubric } from './whiteboardReviewer.js';

const RUBRIC = [
  { id: 'r1', type: 'has_component', component: 'lb', label: 'Load Balancer', failText: 'Add a Load Balancer.' },
  { id: 'r2', type: 'cache_before_db', label: 'Cache in front of DB', failText: 'Wire a Cache.' },
  { id: 'r3', type: 'no_single_db', label: 'No single DB', failText: 'Single DB is a SPOF.' },
  { id: 'r4', type: 'writes_via_queue', label: 'Async writes via queue', failText: 'Add a queue.' }
];

test('evaluateRubric flags missing and risky parts on incomplete design', () => {
  const model = {
    nodes: [{ id: '1', kind: 'service', label: 'API' }, { id: '2', kind: 'db', label: 'Primary DB' }],
    edges: [{ id: 'e1', from: '1', to: '2', kind: 'write' }]
  };
  const res = evaluateRubric(model, RUBRIC);
  assert.equal(res.present.length, 0);
  assert.equal(res.missing.length, 2);
  assert.equal(res.risky.length, 2);
});

test('evaluateRubric passes all rules when LB, Cache, Replica, and Queue are wired', () => {
  const model = {
    nodes: [
      { id: '1', kind: 'lb', label: 'LB' },
      { id: '2', kind: 'service', label: 'API' },
      { id: '3', kind: 'cache', label: 'Redis' },
      { id: '4', kind: 'db', label: 'Primary DB' },
      { id: '5', kind: 'replica', label: 'Read Replica' },
      { id: '6', kind: 'queue', label: 'Kafka' }
    ],
    edges: [
      { id: 'e1', from: '2', to: '3', kind: 'read' },
      { id: 'e2', from: '3', to: '4', kind: 'read' },
      { id: 'e3', from: '2', to: '6', kind: 'async' }
    ]
  };
  const res = evaluateRubric(model, RUBRIC);
  assert.equal(res.present.length, 4);
  assert.equal(res.missing.length, 0);
  assert.equal(res.risky.length, 0);
});
