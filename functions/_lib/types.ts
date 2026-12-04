// Bindings and secrets configured on the Cloudflare Pages project.
export interface Env {
  DB: D1Database; // D1 database binding
  AUDIO: R2Bucket; // R2 bucket binding (private, only reachable through these functions)
  ADMIN_PASSWORD?: string; // secret, at least 12 characters
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_API_BASE?: string; // tests only: points at a fake Telegram server
}

export interface ProjectRow {
  id: string;
  slug: string;
  artist: string;
  title: string;
  created_at: string;
  artist_id: string | null; // known artist this project belongs to (null only for very old rows)
  status: string; // mixing | mastering | finished
  share_slug: string | null; // listen-only link for friends; null = none / revoked
  mix_approved_at: string | null;
  mix_approved_by: string | null;
  mix_approved_version: number | null;
  master_approved_at: string | null;
  master_approved_by: string | null;
  master_approved_version: number | null;
}

export interface VersionRow {
  id: string;
  project_id: string;
  number: number; // project-wide counter, used in links
  stage: string; // mix | master
  stage_number: number; // counted separately per stage: Mix v1, v2... Master v1...
  note: string;
  filename: string;
  r2_key: string;
  content_type: string;
  size: number;
  created_at: string;
  peaks: string | null; // base64url bar heights for the waveform, computed in the admin's browser at upload
  first_played_at: string | null;
  last_played_at: string | null;
  first_downloaded_at: string | null;
  download_count: number;
}

// One list so every query that builds a VersionRow stays in sync with the interface above.
export const VERSION_COLUMNS =
  "id, project_id, number, stage, COALESCE(stage_number, number) AS stage_number, note, filename, r2_key, content_type, size, created_at, peaks, first_played_at, last_played_at, first_downloaded_at, download_count";
