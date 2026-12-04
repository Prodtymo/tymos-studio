CREATE TABLE IF NOT EXISTS artists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
ALTER TABLE projects ADD COLUMN artist_id TEXT REFERENCES artists(id);
INSERT INTO artists (id, name, code, created_at)
  SELECT lower(hex(randomblob(16))), MIN(artist), substr(lower(hex(randomblob(16))), 1, 22), MIN(created_at)
  FROM projects GROUP BY lower(trim(artist));
UPDATE projects SET artist_id = (SELECT a.id FROM artists a WHERE lower(trim(a.name)) = lower(trim(projects.artist)));
UPDATE projects SET artist = (SELECT a.name FROM artists a WHERE a.id = projects.artist_id) WHERE artist_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_artist ON projects (artist_id);
