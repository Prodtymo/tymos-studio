import { adminGuard } from "../../../../_lib/auth.ts";
import { fail, json, param } from "../../../../_lib/http.ts";
import type { Env } from "../../../../_lib/types.ts";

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
