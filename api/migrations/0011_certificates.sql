-- 0011: Issued completion certificates for finished learning paths.
-- Created only after the server verifies every module in the path is marked 'done' in module_progress.
--
-- Tables and indexes only, each IF NOT EXISTS (api/tests/migrations.test.js runs every migration twice).

CREATE TABLE IF NOT EXISTS certificates (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  path_id      TEXT NOT NULL,
  holder_name  TEXT NOT NULL,
  path_title   TEXT NOT NULL,
  module_count INTEGER NOT NULL,
  hours_text   TEXT NOT NULL,
  project_url  TEXT,
  issued_at    TEXT NOT NULL,
  UNIQUE(user_id, path_id)
);

CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id);
