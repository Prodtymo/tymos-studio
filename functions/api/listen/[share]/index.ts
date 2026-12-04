import { extensionOf } from "../../../_lib/audio.ts";
import { fail, json, param } from "../../../_lib/http.ts";
import { SLUG_RE } from "../../../_lib/ids.ts";
import type { Env } from "../../../_lib/types.ts";

// Listen-only page for friends. The link is a different secret from the artist's review link, can be
// revoked on its own, and only ever exposes the newest version for playing: no notes, no approvals,
// no downloads, no older versions, and nothing here counts as "played" for Tymo.
export const onRequestGet: PagesFunction<Env, "share"> = async ({ env, params }) => {
  const share = param(params.share);
  if (!SLUG_RE.test(share)) return fail("not_found", 404);
  const project = await env.DB.prepare("SELECT id, artist, title FROM projects WHERE share_slug = ?1").bind(share).first<{ id: string; artist: string; title: string }>();
  if (!project) return fail("not_found", 404);
  const version = await env.DB.prepare(
    "SELECT number, stage, COALESCE(stage_number, number) AS stage_number, size, peaks, filename FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1",
  )
    .bind(project.id)
    .first<{ number: number; stage: string; stage_number: number; size: number; peaks: string | null; filename: string }>();

  return json({
    ok: true,
    project: { artist: project.artist, title: project.title },
    version: version && {
      stage: version.stage,
      stageNumber: version.stage_number,
      size: version.size,
      format: extensionOf(version.filename),
      peaks: version.peaks,
      audioUrl: `/api/listen/${share}/audio/${version.number}`,
    },
  });
};
