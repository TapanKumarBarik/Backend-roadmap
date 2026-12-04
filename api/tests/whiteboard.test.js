import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import { createEnv, signedInAs } from './helpers.js';

test('whiteboard save/load requires auth and shared link is publicly readable', async () => {
  const env = createEnv();
  const unauth = await app.fetch(new Request('http://localhost:4173/api/whiteboard/url-shortener'), env);
  assert.equal(unauth.status, 401);

  const cookie = await signedInAs('architect@example.com', { sub: 'u-wb-1' });
  const model = {
    nodes: [{ id: 'n1', kind: 'client', label: 'Client', x: 60, y: 120 }, { id: 'n2', kind: 'lb', label: 'Load Balancer', x: 240, y: 120 }],
    edges: [{ id: 'e1', from: 'n1', to: 'n2', kind: 'read' }]
  };

  const save = await app.fetch(
    new Request('http://localhost:4173/api/whiteboard/url-shortener', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'URL Shortener', model, shared: true })
    }),
    env
  );
  assert.equal(save.status, 200);
  const { design } = await save.json();
  assert.equal(design.shared, true);
  assert.equal(design.model.nodes.length, 2);

  // Public share URL
  const pub = await app.fetch(new Request(`http://localhost:4173/api/whiteboard/share/${design.id}`), env);
  assert.equal(pub.status, 200);
  const pubData = await pub.json();
  assert.equal(pubData.design.problemId, 'url-shortener');

  // Account deletion removes saved designs
  const del = await app.fetch(new Request('http://localhost:4173/api/account', { method: 'DELETE', headers: { cookie } }), env);
  assert.equal(del.status, 204);
  const after = await app.fetch(new Request(`http://localhost:4173/api/whiteboard/share/${design.id}`), env);
  assert.equal(after.status, 404);
});
