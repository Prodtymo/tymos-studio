import { adminGuard } from "../../../../_lib/auth.ts";
import { fail, json, param, readJsonObject } from "../../../../_lib/http.ts";
import { isStatus } from "../../../../_lib/stages.ts";
import type { Env } from "../../../../_lib/types.ts";

// Tymo's hand-set controls: the status (mixing / mastering / finished) and turning off the friends' share link.
export const onRequestPatch: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const body = await readJsonObject(request, 256);
  if (!body.ok) return body.response;
  const { status, revokeShare } = body.value;
  if (status === undefined && revokeShare !== true) return fail("invalid_payload", 400);
  if (status !== undefined && !isStatus(status)) return fail("invalid_status", 400);
  const statements = [];
  if (status !== undefined) statements.push(env.DB.prepare("UPDATE projects SET status = ?1 WHERE id = ?2").bind(status, id));
  if (revokeShare === true) statements.push(env.DB.prepare("UPDATE projects SET share_slug = NULL WHERE id = ?1").bind(id));
  const results = await env.DB.batch(statements);
  if (!results.some((r) => r.meta.changes)) return fail("not_found", 404);
  return json({ ok: true });
};

// Deletes a project, all of its versions (files + rows) and their comments.
export const onRequestDelete: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const project = await env.DB.prepare("SELECT id FROM projects WHERE id = ?1").bind(id).first();
  if (!project) return fail("not_found", 404);

  const keys = (await env.DB.prepare("SELECT r2_key FROM versions WHERE project_id = ?1").bind(id).all<{ r2_key: string }>()).results.map((r) => r.r2_key);
  // Files first: if this throws, the rows survive and nothing is orphaned.
  if (keys.length) await env.AUDIO.delete(keys);
  await env.DB.prepare("DELETE FROM projects WHERE id = ?1").bind(id).run(); // cascades to versions + comments
  return json({ ok: true });
};
