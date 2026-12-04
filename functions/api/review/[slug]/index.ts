import { extensionOf } from "../../../_lib/audio.ts";
import { fail, json, param } from "../../../_lib/http.ts";
import { SLUG_RE } from "../../../_lib/ids.ts";
import { INCLUDED_REVISIONS, NOTE_COLUMNS, publicNote, ROUND_COLUMNS, type NoteRow, type RoundRow } from "../../../_lib/notes.ts";
import { approvalsOf, isStage, PROJECT_COLUMNS } from "../../../_lib/stages.ts";
import type { Env, ProjectRow } from "../../../_lib/types.ts";

// Public (unguessable link). Exposes only what a client needs: no filenames, no storage keys,
// no played/downloaded tracking and no admin ticks (those are for the admin only).
export const onRequestGet: PagesFunction<Env, "slug"> = async ({ env, params }) => {
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const project = await env.DB.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = ?1`).bind(slug).first<ProjectRow>();
  if (!project) return fail("not_found", 404);

  const [versions, notes, rounds] = await Promise.all([
    env.DB.prepare("SELECT id, number, stage, COALESCE(stage_number, number) AS stage_number, note, size, created_at, filename, peaks FROM versions WHERE project_id = ?1 ORDER BY number DESC")
      .bind(project.id)
      .all<{ id: string; number: number; stage: string; stage_number: number; note: string; size: number; created_at: string; filename: string; peaks: string | null }>(),
    env.DB.prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE version_id IN (SELECT id FROM versions WHERE project_id = ?1) ORDER BY time_sec, created_at`)
      .bind(project.id)
      .all<NoteRow>(),
    env.DB.prepare(`SELECT ${ROUND_COLUMNS} FROM feedback_rounds WHERE project_id = ?1 ORDER BY number`).bind(project.id).all<RoundRow>(),
  ]);
  const approvals = approvalsOf(project);
  const latestStage = versions.results[0] && isStage(versions.results[0].stage) ? versions.results[0].stage : "mix";
  const roundNumbers = new Map(rounds.results.map((r) => [r.id, r.number]));
  const byVersion = new Map<string, NoteRow[]>();
  for (const n of notes.results) {
    const list = byVersion.get(n.version_id) ?? [];
    list.push(n);
    byVersion.set(n.version_id, list);
  }

  return json({
    ok: true,
    project: { artist: project.artist, title: project.title, status: project.status },
    approvals,
    // Revisions are counted per stage; what the artist sees is the stage of the newest version.
    revisions: { stage: latestStage, used: rounds.results.filter((r) => r.stage === latestStage).length, included: INCLUDED_REVISIONS },
    // Once the current stage is approved it is closed: no more notes or feedback on it.
    stageApproved: approvals[latestStage] !== null,
    share: project.share_slug ? { url: `/listen/${project.share_slug}` } : null,
    versions: versions.results.map((v) => ({
      number: v.number,
      stage: v.stage,
      stageNumber: v.stage_number,
      note: v.note,
      size: v.size,
      createdAt: v.created_at,
      format: extensionOf(v.filename),
      peaks: v.peaks,
      audioUrl: `/api/review/${slug}/audio/${v.number}`,
      downloadUrl: `/api/review/${slug}/download/${v.number}`,
      notes: (byVersion.get(v.id) ?? []).map((n) => publicNote(n, roundNumbers)),
    })),
  });
};
