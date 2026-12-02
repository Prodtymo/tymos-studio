import type { ProjectRow, VersionRow } from "./types.ts";

// What the admin UI sees. Storage keys never leave the server.
export const adminVersion = (v: VersionRow) => ({
  id: v.id,
  number: v.number,
  note: v.note,
  filename: v.filename,
  size: v.size,
  createdAt: v.created_at,
});

export const adminProject = (p: ProjectRow, versions: VersionRow[]) => ({
  id: p.id,
  slug: p.slug,
  artist: p.artist,
  title: p.title,
  createdAt: p.created_at,
  versions: versions.map(adminVersion),
});
