import { trimmed } from "./http.ts";

export const INCLUDED_REVISIONS = 2; // per stage (mixing and mastering are counted separately)
export const MAX_NOTE_BODY = 1000;
export const MAX_NOTES_PER_VERSION = 200;
export const MAX_TIME_SEC = 36000; // 10 hours, far beyond any song

export type NoteInput = { timeSec: number | null; body: string };

// `time` is a number of seconds, or null/missing for an overall note.
export function parseNoteInput(value: Record<string, unknown>): { ok: true; value: NoteInput } | { ok: false; error: string } {
  const body = trimmed(value.body);
  if (!body) return { ok: false, error: "empty_note" };
  if (body.length > MAX_NOTE_BODY) return { ok: false, error: "note_too_long" };
  let timeSec: number | null = null;
  if (value.time !== null && value.time !== undefined) {
    if (typeof value.time !== "number" || !Number.isFinite(value.time) || value.time < 0 || value.time > MAX_TIME_SEC) {
      return { ok: false, error: "invalid_time" };
    }
    timeSec = Math.round(value.time * 10) / 10;
  }
  return { ok: true, value: { timeSec, body } };
}

export interface NoteRow {
  id: string;
  version_id: string;
  time_sec: number | null;
  author: string;
  body: string;
  created_at: string;
  round_id: string | null;
  resolved_at: string | null;
}

export interface RoundRow {
  id: string;
  project_id: string;
  stage: string;
  number: number;
  version_id: string | null;
  version_number: number;
  extra: number;
  created_at: string;
}

export const NOTE_COLUMNS = "id, version_id, time_sec, author, body, created_at, round_id, resolved_at";
export const ROUND_COLUMNS = "id, project_id, stage, number, version_id, version_number, extra, created_at";

// Notes for the artist: no resolved/tick information, that is only for the admin.
export const publicNote = (n: NoteRow, roundNumbers: Map<string, number>) => ({
  id: n.id,
  time: n.time_sec,
  body: n.body,
  createdAt: n.created_at,
  sent: n.round_id !== null,
  round: n.round_id ? (roundNumbers.get(n.round_id) ?? null) : null,
});

export const adminNote = (n: NoteRow, roundNumbers: Map<string, number>) => ({
  ...publicNote(n, roundNumbers),
  resolvedAt: n.resolved_at,
});

export const fmtTime = (s: number): string => {
  const total = Math.max(0, Math.floor(s));
  const m = Math.floor(total / 60);
  return `${m}:${String(total % 60).padStart(2, "0")}`;
};
