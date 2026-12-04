import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import app from '../app.js';
import { MIGRATIONS_DIR, createEnv, createTestDb, migrationFiles, signedInAs } from './helpers.js';

test('activity heatmap requires authentication', async () => {
  const env = createEnv();
  const res = await app.fetch(new Request('http://localhost:4173/api/activity/heatmap'), env);
  assert.equal(res.status, 401);
});

test('marking progress records activity_days and updates heatmap + streaks', async () => {
  const env = createEnv();
  const cookie = await signedInAs('reader@example.com', { sub: 'u-heat-1' });

  const mark = await app.fetch(
    new Request('http://localhost:4173/api/progress/backend/01-http/01-intro/README.md', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'done' })
    }),
    env
  );
  assert.equal(mark.status, 204);

  const mark2 = await app.fetch(
    new Request('http://localhost:4173/api/progress/backend/01-http/02-rest/README.md', {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'wip' })
    }),
    env
  );
  assert.equal(mark2.status, 204);

  const res = await app.fetch(new Request('http://localhost:4173/api/activity/heatmap', { headers: { cookie } }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.days[data.today], 2);
  assert.equal(data.currentStreak, 1);
  assert.equal(data.longestStreak, 1);
});

test('0010_activity_days backfills existing module_progress history and /account deletes it', async () => {
  const db = createTestDb({ withMigrations: false });
  const files = migrationFiles();
  const idx10 = files.indexOf('0010_activity_days.sql');
  for (const name of files.slice(0, idx10)) {
    db.raw.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'));
  }
  await db.prepare(
    'INSERT INTO module_progress (user_id, path, status, updated_at) VALUES (?1, ?2, ?3, ?4)'
  ).bind('u-backfill', 'backend/01/README.md', 'done', '2026-11-20T12:00:00.000Z').run();

  for (const name of files.slice(idx10)) {
    db.raw.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'));
  }

  const env = createEnv({ DB: db });
  const cookie = await signedInAs('backfill@example.com', { sub: 'u-backfill' });

  const res = await app.fetch(new Request('http://localhost:4173/api/activity/heatmap', { headers: { cookie } }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.days['2026-11-20'], 1);

  const del = await app.fetch(new Request('http://localhost:4173/api/account', { method: 'DELETE', headers: { cookie } }), env);
  assert.equal(del.status, 204);
  const remaining = await db.prepare('SELECT COUNT(*) AS n FROM activity_days WHERE user_id = ?1').bind('u-backfill').first();
  assert.equal(remaining.n, 0);
});
