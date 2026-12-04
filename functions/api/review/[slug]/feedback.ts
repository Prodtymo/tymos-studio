import { fail, json, param, readJsonObject, sameOrigin } from "../../../_lib/http.ts";
import { newId, SLUG_RE } from "../../../_lib/ids.ts";
import { INCLUDED_REVISIONS, NOTE_COLUMNS, type NoteRow } from "../../../_lib/notes.ts";
import { feedbackMessage, sendTelegram } from "../../../_lib/telegram.ts";
import { approvalOf, isStage, PROJECT_COLUMNS, stageLabel } from "../../../_lib/stages.ts";
import type { Env, ProjectRow } from "../../../_lib/types.ts";

// "Send feedback": turns the drafts on the latest version into one numbered round, counts it as a
// revision, and pings Tymo once. Past the included revisions the artist must confirm it is an extra.
export const onRequestPost: PagesFunction<Env, "slug"> = async ({ request, env, params, waitUntil }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const body = await readJsonObject(request, 1024);
  if (!body.ok) return body.response;

  const project = await env.DB.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = ?1`).bind(slug).first<ProjectRow>();
  if (!project) return fail("not_found", 404);
  const latest = await env.DB.prepare("SELECT id, number, stage, COALESCE(stage_number, number) AS stage_number FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1")
    .bind(project.id)
    .first<{ id: string; number: number; stage: string; stage_number: number }>();
  if (!latest) return fail("no_versions", 409);
  if (body.value.version !== latest.number) return fail("not_latest_version", 409);
  const stage = isStage(latest.stage) ? latest.stage : "mix";
  // An approved stage is closed: the artist already signed it off.
  if (approvalOf(project, stage)) return fail("stage_approved", 409);

  const drafts = await env.DB.prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE version_id = ?1 AND round_id IS NULL ORDER BY time_sec, created_at`)
    .bind(latest.id)
    .all<NoteRow>();
  if (!drafts.results.length) return fail("no_notes", 409);

  const used = (await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback_rounds WHERE project_id = ?1 AND stage = ?2").bind(project.id, stage).first<{ n: number }>())?.n ?? 0;
  const extra = used >= INCLUDED_REVISIONS;
  if (extra && body.value.confirmExtra !== true) return fail("extra_revision_unconfirmed", 409);

  const roundId = newId();
  const createdAt = new Date().toISOString();
  const number = used + 1;
  try {
    // Round number comes from the database so two quick clicks can't both claim the same revision:
    // the UNIQUE(project, stage, number) constraint rejects the loser.
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO feedback_rounds (id, project_id, stage, number, version_id, version_number, extra, created_at)
         VALUES (?1, ?2, ?8, ?3, ?4, ?5, ?6, ?7)`,
      ).bind(roundId, project.id, number, latest.id, latest.number, extra ? 1 : 0, createdAt, stage),
      env.DB.prepare("UPDATE notes SET round_id = ?1 WHERE version_id = ?2 AND round_id IS NULL").bind(roundId, latest.id),
    ]);
  } catch {
    return fail("conflict_try_again", 409);
  }

  const origin = new URL(request.url).origin;
  waitUntil(
    sendTelegram(
      env,
      feedbackMessage({
        stage,
        artist: project.artist,
        title: project.title,
        versionNumber: latest.number,
        versionLabel: stageLabel(stage, latest.stage_number),
        round: number,
        included: INCLUDED_REVISIONS,
        extra,
        notes: drafts.results,
        link: `${origin}/admin?project=${project.id}`,
      }),
    ),
  );
  return json({ ok: true, round: number, extra, sent: drafts.results.length });
};
