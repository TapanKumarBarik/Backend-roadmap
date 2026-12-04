import { test } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import pathsCatalog from '../generated/paths-catalog.json' with { type: 'json' };
import { createEnv, signedInAs } from './helpers.js';

const samplePath = Object.values(pathsCatalog).sort((a, b) => a.files.length - b.files.length)[0];

test('claiming a certificate requires authentication and server-verified path completion', async () => {
  const env = createEnv();
  const unauth = await app.fetch(
    new Request('http://localhost:4173/api/certificates', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pathId: samplePath.id })
    }),
    env
  );
  assert.equal(unauth.status, 401);

  const cookie = await signedInAs('learner@example.com', { sub: 'u-cert-1', name: 'Elena Rostova' });
  const incomplete = await app.fetch(
    new Request('http://localhost:4173/api/certificates', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ pathId: samplePath.id })
    }),
    env
  );
  assert.equal(incomplete.status, 400);
});

test('completed path issues a public certificate, 1200x630 share SVG, and deletes with /account', async () => {
  const env = createEnv();
  const cookie = await signedInAs('learner@example.com', { sub: 'u-cert-2', name: 'Marcus Chen' });

  for (const file of samplePath.files) {
    await env.DB.prepare(
      'INSERT INTO module_progress (user_id, path, status, updated_at) VALUES (?1, ?2, ?3, ?4)'
    ).bind('u-cert-2', file, 'done', '2026-12-04T10:00:00.000Z').run();
  }

  const issue = await app.fetch(
    new Request('http://localhost:4173/api/certificates', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ pathId: samplePath.id, projectUrl: 'https://github.com/example/milestone' })
    }),
    env
  );
  assert.equal(issue.status, 200);
  const { certificate } = await issue.json();
  assert.equal(certificate.holderName, 'Marcus Chen');
  assert.equal(certificate.pathId, samplePath.id);
  assert.equal(certificate.moduleCount, samplePath.files.length);
  assert.equal(certificate.projectUrl, 'https://github.com/example/milestone');

  // Publicly readable without auth
  const pub = await app.fetch(new Request(`http://localhost:4173/api/certificates/${certificate.id}`), env);
  assert.equal(pub.status, 200);
  const pubData = await pub.json();
  assert.equal(pubData.certificate.id, certificate.id);

  // 1200x630 SVG share image
  const img = await app.fetch(new Request(`http://localhost:4173/api/certificates/${certificate.id}/image.svg`), env);
  assert.equal(img.status, 200);
  const svg = await img.text();
  assert.match(svg, /width="1200" height="630"/);
  assert.match(svg, /Marcus Chen/);

  // Account deletion removes certificates
  const del = await app.fetch(new Request('http://localhost:4173/api/account', { method: 'DELETE', headers: { cookie } }), env);
  assert.equal(del.status, 204);
  const after = await app.fetch(new Request(`http://localhost:4173/api/certificates/${certificate.id}`), env);
  assert.equal(after.status, 404);
});
