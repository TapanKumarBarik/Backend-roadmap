-- 0010: Day-by-day study activity counts for the My Learning heatmap and streak calendar.
-- Records how many learning actions (modules started/finished, quizzes, submissions, daily incidents)
-- a signed-in reader completed on each UTC calendar day (YYYY-MM-DD).
--
-- Tables and indexes only, each IF NOT EXISTS, and idempotent backfill via INSERT OR IGNORE
-- (api/tests/migrations.test.js runs every migration twice).

CREATE TABLE IF NOT EXISTS activity_days (
  user_id TEXT NOT NULL,
  day     TEXT NOT NULL,
  count   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_activity_days_user_day ON activity_days(user_id, day);

INSERT OR IGNORE INTO activity_days (user_id, day, count)
SELECT user_id, day, SUM(n) AS count
FROM (
  SELECT user_id, substr(updated_at, 1, 10) AS day, COUNT(*) AS n
  FROM module_progress
  WHERE status IN ('wip', 'done') AND updated_at IS NOT NULL AND length(updated_at) >= 10
  GROUP BY user_id, substr(updated_at, 1, 10)
  UNION ALL
  SELECT user_id, substr(created_at, 1, 10) AS day, COUNT(*) AS n
  FROM quiz_attempts
  WHERE created_at IS NOT NULL AND length(created_at) >= 10
  GROUP BY user_id, substr(created_at, 1, 10)
  UNION ALL
  SELECT user_id, substr(COALESCE(submitted_at, updated_at), 1, 10) AS day, COUNT(*) AS n
  FROM submissions
  WHERE status != 'draft' AND COALESCE(submitted_at, updated_at) IS NOT NULL AND length(COALESCE(submitted_at, updated_at)) >= 10
  GROUP BY user_id, substr(COALESCE(submitted_at, updated_at), 1, 10)
  UNION ALL
  SELECT user_id, substr(completed_at, 1, 10) AS day, COUNT(*) AS n
  FROM incident_completions
  WHERE completed_at IS NOT NULL AND length(completed_at) >= 10
  GROUP BY user_id, substr(completed_at, 1, 10)
)
GROUP BY user_id, day;
