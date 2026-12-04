import { contentDisposition, downloadFilename, extensionOf } from "../../../../_lib/audio.ts";
import { isAdmin } from "../../../../_lib/auth.ts";
import { fail, param } from "../../../../_lib/http.ts";
import { SLUG_RE } from "../../../../_lib/ids.ts";
import { stageLabel } from "../../../../_lib/stages.ts";
import type { Env } from "../../../../_lib/types.ts";

// Forces a download of a version's review copy and records that it happened.
// The filename comes from project data ("Artist - Song (Mix v2).mp3"), never the uploaded name.
export const onRequestGet: PagesFunction<Env, "slug" | "number"> = async ({ request, env, params }) => {
  const slug = param(params.slug);
  const numberText = param(params.number);
  if (!SLUG_RE.test(slug) || !/^\d{1,6}$/.test(numberText)) return fail("not_found", 404);
  const number = Number(numberText);

  const version = await env.DB.prepare(
    `SELECT v.id, v.r2_key, v.content_type, v.size, v.filename, v.stage, COALESCE(v.stage_number, v.number) AS stage_number, p.artist, p.title FROM versions v
     JOIN projects p ON p.id = v.project_id WHERE p.slug = ?1 AND v.number = ?2`,
  )
    .bind(slug, number)
    .first<{ id: string; r2_key: string; content_type: string; size: number; filename: string; stage: string; stage_number: number; artist: string; title: string }>();
  if (!version) return fail("not_found", 404);

  const object = await env.AUDIO.get(version.r2_key);
  if (!object) return fail("not_found", 404);

  // Only count the artist: Tymo grabbing his own files must not flip the label.
  if (!(await isAdmin(request, env))) {
    await env.DB.prepare("UPDATE versions SET download_count = download_count + 1, first_downloaded_at = COALESCE(first_downloaded_at, ?2) WHERE id = ?1")
      .bind(version.id, new Date().toISOString())
      .run();
  }

  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": version.content_type,
      "Content-Length": String(version.size),
      "Content-Disposition": contentDisposition(downloadFilename(version.artist, version.title, stageLabel(version.stage, version.stage_number), extensionOf(version.filename))),
      "Cache-Control": "no-store",
    },
  });
};
