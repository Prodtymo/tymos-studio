import { adminGuard } from "../../../_lib/auth.ts";
import { fail, json, param } from "../../../_lib/http.ts";
import type { Env } from "../../../_lib/types.ts";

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
