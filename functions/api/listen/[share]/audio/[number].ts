import { fail, param } from "../../../../_lib/http.ts";
import { SLUG_RE } from "../../../../_lib/ids.ts";
import { streamAudio } from "../../../../_lib/stream.ts";
import type { Env } from "../../../../_lib/types.ts";

// Only the newest version of a shared project can be streamed through a share link.
async function serve(request: Request, env: Env, params: Record<string, string | string[]>, head: boolean): Promise<Response> {
  const share = param(params.share);
  const numberText = param(params.number);
  if (!SLUG_RE.test(share) || !/^\d{1,6}$/.test(numberText)) return fail("not_found", 404);

  const version = await env.DB.prepare(
    `SELECT v.r2_key, v.content_type, v.size FROM versions v
     JOIN projects p ON p.id = v.project_id
     WHERE p.share_slug = ?1 AND v.number = ?2
       AND v.number = (SELECT MAX(number) FROM versions WHERE project_id = p.id)`,
  )
    .bind(share, Number(numberText))
    .first<{ r2_key: string; content_type: string; size: number }>();
  if (!version) return fail("not_found", 404);
  return streamAudio(request, env, version, head);
}

export const onRequestGet: PagesFunction<Env, "share" | "number"> = ({ request, env, params }) => serve(request, env, params, false);
export const onRequestHead: PagesFunction<Env, "share" | "number"> = ({ request, env, params }) => serve(request, env, params, true);
