import { fail, json, param, readJsonObject, sameOrigin } from "../../../../_lib/http.ts";
import { newId, SLUG_RE } from "../../../../_lib/ids.ts";
import { MAX_NOTES_PER_VERSION, parseNoteInput, publicNote, type NoteRow } from "../../../../_lib/notes.ts";
import { approvalOf, isStage, PROJECT_COLUMNS } from "../../../../_lib/stages.ts";
import type { Env, ProjectRow } from "../../../../_lib/types.ts";

// Saves a draft note on the latest version. Drafts stay private to the artist until "Send feedback".
export const onRequestPost: PagesFunction<Env, "slug"> = async ({ request, env, params }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const body = await readJsonObject(request, 4096);
  if (!body.ok) return body.response;
  const parsed = parseNoteInput(body.value);
  if (!parsed.ok) return fail(parsed.error, 400);

  const project = await env.DB.prepare(`SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = ?1`).bind(slug).first<ProjectRow>();
  if (!project) return fail("not_found", 404);
  const latest = await env.DB.prepare("SELECT id, number, stage FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1")
    .bind(project.id)
    .first<{ id: string; number: number; stage: string }>();
  if (!latest) return fail("no_versions", 409);
  // Notes only go on the latest version; a newer upload may have appeared while the page was open.
  if (body.value.version !== latest.number) return fail("not_latest_version", 409);
  if (approvalOf(project, isStage(latest.stage) ? latest.stage : "mix")) return fail("stage_approved", 409);

  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM notes WHERE version_id = ?1").bind(latest.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_NOTES_PER_VERSION) return fail("too_many_notes", 409);

  const note: NoteRow = {
    id: newId(),
    version_id: latest.id,
    time_sec: parsed.value.timeSec,
    author: project.artist,
    body: parsed.value.body,
    created_at: new Date().toISOString(),
    round_id: null,
    resolved_at: null,
  };
  await env.DB.prepare("INSERT INTO notes (id, version_id, time_sec, author, body, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(note.id, note.version_id, note.time_sec, note.author, note.body, note.created_at)
    .run();
  return json({ ok: true, note: publicNote(note, new Map()) }, 201);
};
