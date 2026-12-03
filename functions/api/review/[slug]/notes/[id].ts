import { fail, json, param, sameOrigin } from "../../../../_lib/http.ts";
import { SLUG_RE } from "../../../../_lib/ids.ts";
import type { Env } from "../../../../_lib/types.ts";

// Removes a draft. Notes that were already sent are part of the record and cannot be deleted.
export const onRequestDelete: PagesFunction<Env, "slug" | "id"> = async ({ request, env, params }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  const id = param(params.id);
  if (!SLUG_RE.test(slug) || !id) return fail("not_found", 404);
  const result = await env.DB.prepare(
    `DELETE FROM notes WHERE id = ?1 AND round_id IS NULL
       AND version_id IN (SELECT v.id FROM versions v JOIN projects p ON p.id = v.project_id WHERE p.slug = ?2)`,
  )
    .bind(id, slug)
    .run();
  if (!result.meta.changes) return fail("not_found", 404);
  return json({ ok: true });
};
