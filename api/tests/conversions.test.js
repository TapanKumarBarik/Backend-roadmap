import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import { OWNER_EMAIL, createEnv, signedInAs } from './helpers.js';

let env;
beforeEach(() => { env = createEnv(); });

async function track(event, path) {
  return app.request('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, path })
  }, env);
}

test('only the named anonymous start events are stored, without reader identity', async () => {
  assert.equal((await track('learning_path_opened', '/paths/backend/')).status, 204);
  assert.equal((await track('practice_started', '/practice/code/two-sum')).status, 204);
  assert.equal((await track('made_up_event', '/')).status, 400);
  assert.equal((await track('sign_in_started', '//outside.example')).status, 400);
  const rows = env.DB.raw.prepare('SELECT event, path, created_at FROM conversion_events ORDER BY event').all();
  assert.deepEqual(rows.map(({ event, path }) => [event, path]), [
    ['learning_path_opened', '/paths/backend/'],
    ['practice_started', '/practice/code/two-sum']
  ]);
  assert.ok(rows.every((row) => row.created_at));
});

test('conversion totals require an admin and count only events from the recent window', async () => {
  await track('sign_in_started', '/');
  await track('youtube_arrival', '/videos/OmFjKWBPmX4/');
  await track('youtube_pdf_click', '/videos/OmFjKWBPmX4/');
  env.DB.raw.prepare('INSERT INTO conversion_events (id, event, path, created_at) VALUES (?, ?, ?, ?)')
    .run('old-event', 'sign_in_started', '/', new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString());
  assert.equal((await app.request('/api/manage/conversions', {}, env)).status, 401);
  const cookie = await signedInAs(OWNER_EMAIL);
  const res = await app.request('/api/manage/conversions', { headers: { cookie } }, env);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).counts, {
    sign_in_started: 1,
    learning_path_opened: 0,
    practice_started: 0,
    youtube_arrival: 1,
    youtube_pdf_click: 1
  });
});
