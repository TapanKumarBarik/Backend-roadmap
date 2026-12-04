import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDiagramSteps } from './diagramStep.js';

test('extracts steps and optional %% step: captions from sequenceDiagram', () => {
  const src = `
sequenceDiagram
  autonumber
  %% step: Client asks DNS for the IP address
  Client->>DNS: Resolve api.example.com
  DNS-->>Client: 203.0.113.10
  Client->>API: GET /orders
  `;
  const res = extractDiagramSteps(src);
  assert.equal(res.kind, 'sequence');
  assert.equal(res.steps.length, 3);
  assert.equal(res.steps[0].caption, 'Client asks DNS for the IP address');
  assert.equal(res.steps[1].caption, 'DNS → Client: 203.0.113.10');
  assert.equal(res.steps[2].caption, 'Client → API: GET /orders');
});

test('extracts steps and optional %% step: captions from flowchart', () => {
  const src = `
flowchart LR
  %% step: Incoming request enters the load balancer
  Client[Client] -->|HTTPS| LB(Load Balancer)
  LB --> App[App Server]
  App -->|Cache miss| DB[(Database)]
  `;
  const res = extractDiagramSteps(src);
  assert.equal(res.kind, 'flowchart');
  assert.equal(res.steps.length, 3);
  assert.equal(res.steps[0].caption, 'Incoming request enters the load balancer');
  assert.equal(res.steps[1].caption, 'LB → App');
  assert.equal(res.steps[2].caption, 'App → DB: Cache miss');
});

test('returns null for unsupported diagram types or single-step diagrams', () => {
  assert.equal(extractDiagramSteps('erDiagram\n  A ||--o{ B : has'), null);
  assert.equal(extractDiagramSteps('flowchart LR\n  A --> B'), null);
});
