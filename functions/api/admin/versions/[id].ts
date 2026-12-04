import { adminGuard } from "../../../_lib/auth.ts";
import { fail, json, param, readJsonObject } from "../../../_lib/http.ts";
import { isStage } from "../../../_lib/stages.ts";
import type { Env } from "../../../_lib/types.ts";

const MAX_NOTE = 500;

// Fixes a version's "what changed" note and/or its stage (Mix <-> Master). Switching stage renumbers
// that project's Mix and Master versions from 1, in upload order, so the labels stay gapless.
export const onRequestPatch: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const body = await readJsonObject(request, 2048);
  if (!body.ok) return body.response;
  const { note, stage } = body.value;
  if (note === undefined && stage === undefined) return fail("invalid_payload", 400);
  if (note !== undefined && (typeof note !== "string" || note.trim().length > MAX_NOTE)) return fail(typeof note === "string" ? "field_too_long" : "invalid_payload", 400);
  if (stage !== undefined && !isStage(stage)) return fail("invalid_stage", 400);

  const version = await env.DB.prepare("SELECT id, project_id FROM versions WHERE id = ?1").bind(id).first<{ id: string; project_id: string }>();
  if (!version) return fail("not_found", 404);

  const statements = [];
  if (note !== undefined) statements.push(env.DB.prepare("UPDATE versions SET note = ?1 WHERE id = ?2").bind((note as string).trim(), id));
  if (stage !== undefined) {
    statements.push(env.DB.prepare("UPDATE versions SET stage = ?1 WHERE id = ?2").bind(stage, id));
    statements.push(
      env.DB.prepare(
        `UPDATE versions SET stage_number = (
           SELECT COUNT(*) FROM versions v2 WHERE v2.project_id = versions.project_id AND v2.stage = versions.stage AND v2.number <= versions.number
         ) WHERE project_id = ?1`,
      ).bind(version.project_id),
    );
  }
  await env.DB.batch(statements);
  const row = await env.DB.prepare("SELECT note, stage, COALESCE(stage_number, number) AS stage_number FROM versions WHERE id = ?1").bind(id).first<{ note: string; stage: string; stage_number: number }>();
  // Every version of the project may have been renumbered: send them all back.
  const all = await env.DB.prepare("SELECT id, stage, COALESCE(stage_number, number) AS stage_number FROM versions WHERE project_id = ?1").bind(version.project_id).all<{ id: string; stage: string; stage_number: number }>();
  return json({
    ok: true,
    version: row && { note: row.note, stage: row.stage, stageNumber: row.stage_number },
    numbering: all.results.map((v) => ({ id: v.id, stage: v.stage, stageNumber: v.stage_number })),
  });
};

// Deletes one version (file + row + its comments). Other versions keep their numbers.
export const onRequestDelete: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const version = await env.DB.prepare("SELECT r2_key FROM versions WHERE id = ?1").bind(id).first<{ r2_key: string }>();
  if (!version) return fail("not_found", 404);
  await env.AUDIO.delete(version.r2_key);
  await env.DB.prepare("DELETE FROM versions WHERE id = ?1").bind(id).run();
  return json({ ok: true });
};
