import { fail, param } from "../../../../_lib/http.ts";
import { SLUG_RE } from "../../../../_lib/ids.ts";
import { streamAudio } from "../../../../_lib/stream.ts";
import type { Env } from "../../../../_lib/types.ts";

async function serve(request: Request, env: Env, params: Record<string, string | string[]>, head: boolean): Promise<Response> {
  const slug = param(params.slug);
  const numberText = param(params.number);
  if (!SLUG_RE.test(slug) || !/^\d{1,6}$/.test(numberText)) return fail("not_found", 404);

  const version = await env.DB.prepare(
    `SELECT v.r2_key, v.content_type, v.size FROM versions v
     JOIN projects p ON p.id = v.project_id WHERE p.slug = ?1 AND v.number = ?2`,
  )
    .bind(slug, Number(numberText))
    .first<{ r2_key: string; content_type: string; size: number }>();
  if (!version) return fail("not_found", 404);
  return streamAudio(request, env, version, head);
}

export const onRequestGet: PagesFunction<Env, "slug" | "number"> = ({ request, env, params }) => serve(request, env, params, false);
export const onRequestHead: PagesFunction<Env, "slug" | "number"> = ({ request, env, params }) => serve(request, env, params, true);
