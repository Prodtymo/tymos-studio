import { extensionOf } from "./audio.ts";
import { adminNote, type NoteRow, type RoundRow } from "./notes.ts";
import type { ProjectRow, VersionRow } from "./types.ts";

// What the admin UI sees. Storage keys never leave the server.
export const adminVersion = (v: VersionRow, notes: NoteRow[] = [], roundNumbers: Map<string, number> = new Map()) => ({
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
  notes: notes.map((n) => adminNote(n, roundNumbers)),
});

export const adminProject = (p: ProjectRow, versions: VersionRow[], notes: NoteRow[] = [], rounds: RoundRow[] = []) => {
  const roundNumbers = new Map(rounds.map((r) => [r.id, r.number]));
  const byVersion = new Map<string, NoteRow[]>();
  for (const n of notes) {
    // Drafts are the artist's private scratchpad until they press send; Tymo only sees sent notes.
    if (!n.round_id) continue;
    const list = byVersion.get(n.version_id) ?? [];
    list.push(n);
    byVersion.set(n.version_id, list);
  }
  return {
    id: p.id,
    slug: p.slug,
    artist: p.artist,
    title: p.title,
    createdAt: p.created_at,
    revisionsUsed: rounds.length,
    rounds: rounds.map((r) => ({ number: r.number, versionNumber: r.version_number, extra: r.extra === 1, createdAt: r.created_at })),
    versions: versions.map((v) => adminVersion(v, byVersion.get(v.id) ?? [], roundNumbers)),
  };
};
