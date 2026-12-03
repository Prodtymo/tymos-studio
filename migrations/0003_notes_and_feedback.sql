-- Slice 2: notes on the latest version, feedback rounds (revision counting), ticks for the admin.
-- Run this in the Cloudflare D1 console BEFORE deploying the matching code.

-- Never used by the app; replaced by `notes` below.
DROP TABLE IF EXISTS comments;

-- One row each time the artist presses "Send feedback". Counting these per stage = revisions used.
-- version_id uses SET NULL so deleting a version never gives the artist a free revision back.
CREATE TABLE IF NOT EXISTS feedback_rounds (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'mix',
  number INTEGER NOT NULL,
  version_id TEXT REFERENCES versions(id) ON DELETE SET NULL,
  version_number INTEGER NOT NULL,
  extra INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (project_id, stage, number)
);

-- time_sec NULL = an overall note. round_id NULL = still a draft (not sent yet).
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
  time_sec REAL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  round_id TEXT REFERENCES feedback_rounds(id) ON DELETE CASCADE,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_notes_version ON notes (version_id, time_sec);
CREATE INDEX IF NOT EXISTS idx_rounds_project ON feedback_rounds (project_id, stage, number);
