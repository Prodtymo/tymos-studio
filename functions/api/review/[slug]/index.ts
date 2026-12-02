import { extensionOf } from "../../../_lib/audio.ts";
import { fail, json, param } from "../../../_lib/http.ts";
import { SLUG_RE } from "../../../_lib/ids.ts";
import type { Env, ProjectRow } from "../../../_lib/types.ts";

// Public (unguessable link). Exposes only what a client needs: no filenames, no storage keys,
// and none of the played/downloaded tracking (that is for the admin only).
export const onRequestGet: PagesFunction<Env, "slug"> = async ({ env, params }) => {
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const project = await env.DB.prepare("SELECT id, slug, artist, title, created_at FROM projects WHERE slug = ?1").bind(slug).first<ProjectRow>();
  if (!project) return fail("not_found", 404);

  const versions = await env.DB.prepare("SELECT number, note, size, created_at, filename, peaks FROM versions WHERE project_id = ?1 ORDER BY number DESC")
    .bind(project.id)
    .all<{ number: number; note: string; size: number; created_at: string; filename: string; peaks: string | null }>();

  return json({
    ok: true,
    project: { artist: project.artist, title: project.title },
    versions: versions.results.map((v) => ({
      number: v.number,
      note: v.note,
      size: v.size,
      createdAt: v.created_at,
      format: extensionOf(v.filename),
      peaks: v.peaks,
      audioUrl: `/api/review/${slug}/audio/${v.number}`,
      downloadUrl: `/api/review/${slug}/download/${v.number}`,
    })),
  });
};
