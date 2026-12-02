// Bindings and secrets configured on the Cloudflare Pages project.
export interface Env {
  DB: D1Database; // D1 database binding
  AUDIO: R2Bucket; // R2 bucket binding (private, only reachable through these functions)
  ADMIN_PASSWORD?: string; // secret, at least 12 characters
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

export interface ProjectRow {
  id: string;
  slug: string;
  artist: string;
  title: string;
  created_at: string;
}

export interface VersionRow {
  id: string;
  project_id: string;
  number: number;
  note: string;
  filename: string;
  r2_key: string;
  content_type: string;
  size: number;
  created_at: string;
}
