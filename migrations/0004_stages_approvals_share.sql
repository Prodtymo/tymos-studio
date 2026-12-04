-- Slice 3: mix/master stages, project status, approvals, listen-only share link.
-- Run this in the Cloudflare D1 console BEFORE deploying the matching code.

-- Every existing version is a mix. stage_number counts mix and master versions separately
-- (Mix v1, v2... and Master v1...). `number` stays the project-wide counter used in links.
ALTER TABLE versions ADD COLUMN stage TEXT NOT NULL DEFAULT 'mix';
ALTER TABLE versions ADD COLUMN stage_number INTEGER;
UPDATE versions SET stage_number = number WHERE stage_number IS NULL;

-- mixing -> mastering -> finished. Set by hand in admin, and moved forward by approvals.
ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'mixing';

-- Secret link for friends: player only. NULL = no link (never shared, or revoked).
ALTER TABLE projects ADD COLUMN share_slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_share_slug ON projects (share_slug) WHERE share_slug IS NOT NULL;

-- Approvals: who, when, and which version (its Mix/Master number). Final: there is no undo.
ALTER TABLE projects ADD COLUMN mix_approved_at TEXT;
ALTER TABLE projects ADD COLUMN mix_approved_by TEXT;
ALTER TABLE projects ADD COLUMN mix_approved_version INTEGER;
ALTER TABLE projects ADD COLUMN master_approved_at TEXT;
ALTER TABLE projects ADD COLUMN master_approved_by TEXT;
ALTER TABLE projects ADD COLUMN master_approved_version INTEGER;
