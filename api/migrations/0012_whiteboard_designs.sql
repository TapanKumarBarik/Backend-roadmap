-- 0012: Saved and shareable system design whiteboard diagrams.
--
-- Tables and indexes only, each IF NOT EXISTS (api/tests/migrations.test.js runs every migration twice).

CREATE TABLE IF NOT EXISTS whiteboard_designs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  problem_id TEXT NOT NULL,
  title      TEXT NOT NULL,
  model_json TEXT NOT NULL,
  shared     INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_whiteboard_user ON whiteboard_designs(user_id);
