import { adminGuard } from "../../../_lib/auth.ts";
import { adminProject } from "../../../_lib/dto.ts";
import { fail, json, readJsonObject, trimmed } from "../../../_lib/http.ts";
import { newId, newSlug } from "../../../_lib/ids.ts";
import type { Env, ProjectRow, VersionRow } from "../../../_lib/types.ts";

// All projects with their full version history, newest first. Small data, one round trip.
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const [projects, versions] = await Promise.all([
    env.DB.prepare("SELECT id, slug, artist, title, created_at FROM projects ORDER BY created_at DESC").all<ProjectRow>(),
    env.DB.prepare("SELECT id, project_id, number, note, filename, r2_key, content_type, size, created_at FROM versions ORDER BY number DESC").all<VersionRow>(),
  ]);
  const byProject = new Map<string, VersionRow[]>();
  for (const version of versions.results) {
    const list = byProject.get(version.project_id) ?? [];
    list.push(version);
    byProject.set(version.project_id, list);
  }
  return json({ ok: true, projects: projects.results.map((p) => adminProject(p, byProject.get(p.id) ?? [])) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const body = await readJsonObject(request, 2048);
  if (!body.ok) return body.response;
  const artist = trimmed(body.value.artist);
  const title = trimmed(body.value.title);
  if (!artist || !title) return fail("missing_fields", 400);
  if (artist.length > 120 || title.length > 160) return fail("field_too_long", 400);

  const project: ProjectRow = { id: newId(), slug: newSlug(), artist, title, created_at: new Date().toISOString() };
  await env.DB.prepare("INSERT INTO projects (id, slug, artist, title, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(project.id, project.slug, project.artist, project.title, project.created_at)
    .run();
  return json({ ok: true, project: adminProject(project, []) }, 201);
};
