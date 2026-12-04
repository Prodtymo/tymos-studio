import { fail, json, param } from "../../_lib/http.ts";
import { SLUG_RE } from "../../_lib/ids.ts";
import type { Env } from "../../_lib/types.ts";

// An artist's portal: everything of theirs in one place, behind their own secret link.
// It shows each project's status and where to open it, nothing else (no filenames, notes or tracking).
export const onRequestGet: PagesFunction<Env, "code"> = async ({ env, params }) => {
  const code = param(params.code);
  if (!SLUG_RE.test(code)) return fail("not_found", 404);
  const artist = await env.DB.prepare("SELECT id, name FROM artists WHERE code = ?1").bind(code).first<{ id: string; name: string }>();
  if (!artist) return fail("not_found", 404);

  const [projects, versions] = await Promise.all([
    env.DB.prepare("SELECT id, slug, title, status, created_at FROM projects WHERE artist_id = ?1").bind(artist.id).all<{ id: string; slug: string; title: string; status: string; created_at: string }>(),
    env.DB.prepare(
      `SELECT project_id, number, stage, COALESCE(stage_number, number) AS stage_number, created_at FROM versions
       WHERE project_id IN (SELECT id FROM projects WHERE artist_id = ?1) ORDER BY number DESC`,
    )
      .bind(artist.id)
      .all<{ project_id: string; number: number; stage: string; stage_number: number; created_at: string }>(),
  ]);
  const latest = new Map<string, { stage: string; stageNumber: number; createdAt: string }>();
  for (const v of versions.results) if (!latest.has(v.project_id)) latest.set(v.project_id, { stage: v.stage, stageNumber: v.stage_number, createdAt: v.created_at });

  const rank: Record<string, number> = { mixing: 0, mastering: 1, finished: 2 };
  const items = projects.results
    .map((p) => ({ title: p.title, status: p.status, url: `/review/${p.slug}`, latest: latest.get(p.id) ?? null, updatedAt: latest.get(p.id)?.createdAt ?? p.created_at }))
    // Songs still being worked on first, then finished ones; newest activity first inside each group.
    .sort((a, b) => (rank[a.status] ?? 0) - (rank[b.status] ?? 0) || b.updatedAt.localeCompare(a.updatedAt));
  return json({ ok: true, artist: { name: artist.name }, projects: items });
};
