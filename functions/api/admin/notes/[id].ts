import { adminGuard } from "../../../_lib/auth.ts";
import { fail, json, param, readJsonObject } from "../../../_lib/http.ts";
import type { Env } from "../../../_lib/types.ts";

// Tymo's tick: marks a sent note as done / not done. The artist never sees this.
export const onRequestPatch: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const body = await readJsonObject(request, 256);
  if (!body.ok) return body.response;
  if (typeof body.value.resolved !== "boolean") return fail("invalid_payload", 400);
  const resolvedAt = body.value.resolved ? new Date().toISOString() : null;
  const result = await env.DB.prepare("UPDATE notes SET resolved_at = ?1 WHERE id = ?2 AND round_id IS NOT NULL").bind(resolvedAt, id).run();
  if (!result.meta.changes) return fail("not_found", 404);
  return json({ ok: true, resolvedAt });
};
