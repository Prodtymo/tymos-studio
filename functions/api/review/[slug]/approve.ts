import { fail, json, param, readJsonObject, sameOrigin, trimmed } from "../../../_lib/http.ts";
import { SLUG_RE } from "../../../_lib/ids.ts";
import { approvalOf, isStage, MAX_APPROVER_NAME, PROJECT_COLUMNS, stageLabel } from "../../../_lib/stages.ts";
import { approvalMessage, sendTelegram } from "../../../_lib/telegram.ts";
import type { Env, ProjectRow } from "../../../_lib/types.ts";

// "Approve this mix" / "Approve the final master". It signs off the newest version, records who and
// when, moves the project to the next status, and pings Tymo. There is deliberately no undo.
export const onRequestPost: PagesFunction<Env, "slug"> = async ({ request, env, params, waitUntil }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const body = await readJsonObject(request, 1024);
  if (!body.ok) return body.response;
  const name = trimmed(body.value.name);
  if (name.length < 2) return fail("name_required", 400);
  if (name.length > MAX_APPROVER_NAME) return fail("name_too_long", 400);

  const project = await env.DB.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = ?1`).bind(slug).first<ProjectRow>();
  if (!project) return fail("not_found", 404);
  const latest = await env.DB.prepare("SELECT number, stage, COALESCE(stage_number, number) AS stage_number FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1")
    .bind(project.id)
    .first<{ number: number; stage: string; stage_number: number }>();
  if (!latest) return fail("no_versions", 409);
  // Only the version on screen can be approved, and the page must agree with the server on what that is.
  if (body.value.version !== latest.number) return fail("not_latest_version", 409);
  const stage = isStage(latest.stage) ? latest.stage : "mix";
  if (body.value.stage !== undefined && body.value.stage !== stage) return fail("wrong_stage", 409);
  if (approvalOf(project, stage)) return fail("already_approved", 409);

  const at = new Date().toISOString();
  // The `IS NULL` guard makes two quick clicks (or two devices) approve exactly once.
  const next = stage === "master" ? "finished" : "mastering";
  const sql =
    stage === "master"
      ? "UPDATE projects SET master_approved_at = ?1, master_approved_by = ?2, master_approved_version = ?3, status = ?4 WHERE id = ?5 AND master_approved_at IS NULL"
      : "UPDATE projects SET mix_approved_at = ?1, mix_approved_by = ?2, mix_approved_version = ?3, status = ?4 WHERE id = ?5 AND mix_approved_at IS NULL";
  const result = await env.DB.prepare(sql).bind(at, name, latest.stage_number, next, project.id).run();
  if (!result.meta.changes) return fail("already_approved", 409);

  waitUntil(
    sendTelegram(
      env,
      approvalMessage({
        stage,
        artist: project.artist,
        title: project.title,
        label: stageLabel(stage, latest.stage_number),
        by: name,
        link: `${new URL(request.url).origin}/admin?project=${project.id}`,
      }),
    ),
  );
  return json({ ok: true, stage, status: next });
};
