import { adminGuard } from "../../../_lib/auth.ts";
import { adminArtist, ARTIST_COLUMNS, cleanArtistName, findOrCreateArtist, getArtist, MAX_TITLE, type ArtistRow } from "../../../_lib/artists.ts";
import { adminProject } from "../../../_lib/dto.ts";
import { fail, json, readJsonObject, trimmed } from "../../../_lib/http.ts";
import { newId, newSlug } from "../../../_lib/ids.ts";
import { NOTE_COLUMNS, ROUND_COLUMNS, type NoteRow, type RoundRow } from "../../../_lib/notes.ts";
import { PROJECT_COLUMNS } from "../../../_lib/stages.ts";
import { VERSION_COLUMNS, type Env, type ProjectRow, type VersionRow } from "../../../_lib/types.ts";

// All projects with their full version history, newest first. Small data, one round trip.
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const [artists, projects, versions, notes, rounds] = await Promise.all([
    env.DB.prepare(`SELECT ${ARTIST_COLUMNS} FROM artists ORDER BY lower(name)`).all<ArtistRow>(),
    env.DB.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects ORDER BY created_at DESC`).all<ProjectRow>(),
    env.DB.prepare(`SELECT ${VERSION_COLUMNS} FROM versions ORDER BY number DESC`).all<VersionRow>(),
    env.DB.prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE round_id IS NOT NULL ORDER BY created_at, time_sec`).all<NoteRow>(),
    env.DB.prepare(`SELECT ${ROUND_COLUMNS} FROM feedback_rounds ORDER BY number`).all<RoundRow>(),
  ]);
  const byProject = new Map<string, VersionRow[]>();
  for (const version of versions.results) {
    const list = byProject.get(version.project_id) ?? [];
    list.push(version);
    byProject.set(version.project_id, list);
  }
  const versionProject = new Map(versions.results.map((v) => [v.id, v.project_id]));
  const notesByProject = new Map<string, NoteRow[]>();
  for (const n of notes.results) {
    const projectId = versionProject.get(n.version_id);
    if (!projectId) continue;
    const list = notesByProject.get(projectId) ?? [];
    list.push(n);
    notesByProject.set(projectId, list);
  }
  const roundsByProject = new Map<string, RoundRow[]>();
  for (const r of rounds.results) {
    const list = roundsByProject.get(r.project_id) ?? [];
    list.push(r);
    roundsByProject.set(r.project_id, list);
  }
  const counts = new Map<string, number>();
  for (const p of projects.results) if (p.artist_id) counts.set(p.artist_id, (counts.get(p.artist_id) ?? 0) + 1);
  return json({
    ok: true,
    artists: artists.results.map((a) => adminArtist(a, counts.get(a.id) ?? 0)),
    projects: projects.results.map((p) => adminProject(p, byProject.get(p.id) ?? [], notesByProject.get(p.id) ?? [], roundsByProject.get(p.id) ?? [])),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const body = await readJsonObject(request, 2048);
  if (!body.ok) return body.response;
  const title = trimmed(body.value.title);
  if (!title) return fail("missing_fields", 400);
  if (title.length > MAX_TITLE) return fail("field_too_long", 400);
  // Either pick a known artist (artistId) or type a name (artist): a name that already exists reuses
  // that artist, a new one creates it. So typos can't quietly split one artist into two.
  let known: ArtistRow | null = null;
  if (typeof body.value.artistId === "string" && body.value.artistId) {
    known = await getArtist(env, body.value.artistId);
    if (!known) return fail("artist_not_found", 404);
  } else {
    const cleaned = cleanArtistName(body.value.artist);
    if (!cleaned.ok) return fail(cleaned.error, 400);
    known = await findOrCreateArtist(env, cleaned.name);
  }
  const artist = known.name;

  const project: ProjectRow = {
    id: newId(),
    slug: newSlug(),
    artist,
    artist_id: known.id,
    title,
    created_at: new Date().toISOString(),
    status: "mixing",
    share_slug: null,
    mix_approved_at: null,
    mix_approved_by: null,
    mix_approved_version: null,
    master_approved_at: null,
    master_approved_by: null,
    master_approved_version: null,
  };
  await env.DB.prepare("INSERT INTO projects (id, slug, artist, artist_id, title, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(project.id, project.slug, project.artist, known.id, project.title, project.created_at)
    .run();
  return json({ ok: true, project: adminProject(project, []) }, 201);
};
