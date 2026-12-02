import { parseRange } from "../../../../_lib/audio.ts";
import { fail, param } from "../../../../_lib/http.ts";
import { SLUG_RE } from "../../../../_lib/ids.ts";
import type { Env } from "../../../../_lib/types.ts";

// Streams a version's audio out of the private R2 bucket. Supports Range requests,
// which is what makes seeking (and later: jumping to a comment's timestamp) work.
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

  const range = parseRange(request.headers.get("Range"), version.size);
  if (range === "unsatisfiable") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${version.size}` } });

  const headers: Record<string, string> = {
    "Content-Type": version.content_type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "Content-Disposition": "inline",
  };
  const status = range ? 206 : 200;
  const length = range ? range.length : version.size;
  headers["Content-Length"] = String(length);
  if (range) headers["Content-Range"] = `bytes ${range.offset}-${range.offset + range.length - 1}/${version.size}`;

  if (head) return new Response(null, { status, headers });

  const object = await env.AUDIO.get(version.r2_key, range ? { range: { offset: range.offset, length: range.length } } : undefined);
  if (!object) return fail("not_found", 404);
  return new Response(object.body, { status, headers });
}

export const onRequestGet: PagesFunction<Env, "slug" | "number"> = ({ request, env, params }) => serve(request, env, params, false);
export const onRequestHead: PagesFunction<Env, "slug" | "number"> = ({ request, env, params }) => serve(request, env, params, true);
