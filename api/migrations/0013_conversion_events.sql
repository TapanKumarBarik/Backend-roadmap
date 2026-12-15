-- Anonymous starts of a few learning and account actions. This deliberately
-- stores no user identity or referrer; it counts intent, not completed outcomes.
CREATE TABLE IF NOT EXISTS conversion_events (
  id         TEXT PRIMARY KEY,
  event      TEXT NOT NULL,
  path       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_conversion_events_created_at ON conversion_events(created_at);
