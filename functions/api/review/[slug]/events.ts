import { isAdmin } from "../../../_lib/auth.ts";
import { fail, json, param, readJsonObject, sameOrigin } from "../../../_lib/http.ts";
import { SLUG_RE } from "../../../_lib/ids.ts";
import type { Env } from "../../../_lib/types.ts";

// The review page calls this once a version has really been listened to (a few seconds of actual
// playback, not just opening the page). It only ever stamps "played" on that version.
export const onRequestPost: PagesFunction<Env, "slug"> = async ({ request, env, params }) => {
  if (!sameOrigin(request)) return fail("invalid_origin", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);

  const body = await readJsonObject(request, 256);
  if (!body.ok) return body.response;
  const number = body.value.version;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > 999999 || body.value.kind !== "play") {
    return fail("invalid_payload", 400);
  }

  // Tymo opening a client link while logged in must never look like the artist listening.
  if (await isAdmin(request, env)) return json({ ok: true, ignored: true });

  const now = new Date().toISOString();
  const result = await env.DB.prepare(
    `UPDATE versions SET first_played_at = COALESCE(first_played_at, ?3), last_played_at = ?3
     WHERE number = ?2 AND project_id = (SELECT id FROM projects WHERE slug = ?1)`,
  )
    .bind(slug, number, now)
    .run();
  if (!result.meta.changes) return fail("not_found", 404);
  return json({ ok: true });
};
