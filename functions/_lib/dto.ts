import { extensionOf } from "./audio.ts";
import type { ProjectRow, VersionRow } from "./types.ts";

// What the admin UI sees. Storage keys never leave the server.
export const adminVersion = (v: VersionRow) => ({
  id: v.id,
  number: v.number,
  note: v.note,
  filename: v.filename,
  format: extensionOf(v.filename),
  size: v.size,
  createdAt: v.created_at,
  peaks: v.peaks,
  // Admin-only: whether the artist has listened to / downloaded this version.
  firstPlayedAt: v.first_played_at,
  lastPlayedAt: v.last_played_at,
  firstDownloadedAt: v.first_downloaded_at,
  downloadCount: v.download_count,
});

export const adminProject = (p: ProjectRow, versions: VersionRow[]) => ({
  id: p.id,
  slug: p.slug,
  artist: p.artist,
  title: p.title,
  createdAt: p.created_at,
  versions: versions.map(adminVersion),
});
