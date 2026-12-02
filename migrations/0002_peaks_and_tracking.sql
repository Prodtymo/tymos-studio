-- Slice 1: waveform + "played / downloaded" labels.
-- Run ONCE in the D1 console, BEFORE deploying the matching code.
-- (Running it a second time just errors with "duplicate column name" and changes nothing.)

ALTER TABLE versions ADD COLUMN peaks TEXT;
ALTER TABLE versions ADD COLUMN first_played_at TEXT;
ALTER TABLE versions ADD COLUMN last_played_at TEXT;
ALTER TABLE versions ADD COLUMN first_downloaded_at TEXT;
ALTER TABLE versions ADD COLUMN download_count INTEGER NOT NULL DEFAULT 0;
