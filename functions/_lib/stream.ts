import { parseRange } from "./audio.ts";
import { fail } from "./http.ts";
import type { Env } from "./types.ts";

// Streams one stored audio file out of the private R2 bucket. Supports Range requests,
// which is what makes seeking and "jump to a note's time" work.
export async function streamAudio(
  request: Request,
  env: Env,
  file: { r2_key: string; content_type: string; size: number },
  head: boolean,
): Promise<Response> {
  const range = parseRange(request.headers.get("Range"), file.size);
  if (range === "unsatisfiable") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.size}` } });

  const headers: Record<string, string> = {
    "Content-Type": file.content_type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "Content-Disposition": "inline",
  };
  const status = range ? 206 : 200;
  headers["Content-Length"] = String(range ? range.length : file.size);
  if (range) headers["Content-Range"] = `bytes ${range.offset}-${range.offset + range.length - 1}/${file.size}`;

  if (head) return new Response(null, { status, headers });

  const object = await env.AUDIO.get(file.r2_key, range ? { range: { offset: range.offset, length: range.length } } : undefined);
  if (!object) return fail("not_found", 404);
  return new Response(object.body, { status, headers });
}
