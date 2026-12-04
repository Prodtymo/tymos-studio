import { adminGuard } from "../../../../_lib/auth.ts";
import { AUDIO_TYPES, cleanFilename, extensionOf, MAX_UPLOAD_BYTES } from "../../../../_lib/audio.ts";
import { adminVersion } from "../../../../_lib/dto.ts";
import { fail, json, param } from "../../../../_lib/http.ts";
import { newId } from "../../../../_lib/ids.ts";
import { validPeaks } from "../../../../_lib/peaks.ts";
import { isStage } from "../../../../_lib/stages.ts";
import { VERSION_COLUMNS, type Env, type VersionRow } from "../../../../_lib/types.ts";

const MAX_NOTE = 500;

// Upload a new version. The request body IS the audio file (raw bytes, not multipart), so it
// streams straight into R2 without being buffered in memory. Filename and note travel in the query.
export const onRequestPost: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;

  const projectId = param(params.id);
  const project = await env.DB.prepare("SELECT id FROM projects WHERE id = ?1").bind(projectId).first();
  if (!project) return fail("not_found", 404);

  const url = new URL(request.url);
  const filename = cleanFilename(url.searchParams.get("filename") ?? "");
  const note = (url.searchParams.get("note") ?? "").trim();
  const peaks = validPeaks(url.searchParams.get("peaks")); // optional: waveform bars worked out in the admin's browser
  const stage = url.searchParams.get("stage") ?? "mix"; // mix | master, picked by the toggle at upload
  if (!isStage(stage)) return fail("invalid_stage", 400);
  const contentType = AUDIO_TYPES[extensionOf(filename)];
  if (!filename || !contentType) return fail("unsupported_type", 415);
  if (note.length > MAX_NOTE) return fail("field_too_long", 400);

  const length = Number(request.headers.get("Content-Length"));
  if (!Number.isFinite(length) || length <= 0) return fail("length_required", 411);
  if (length > MAX_UPLOAD_BYTES) return fail("file_too_large", 413);
  if (!request.body) return fail("empty_body", 400);

  const id = newId();
  const key = `audio/${projectId}/${id}.${extensionOf(filename)}`;
  let size: number;
  try {
    const stored = await env.AUDIO.put(key, request.body, { httpMetadata: { contentType }, customMetadata: { filename } });
    size = stored.size;
  } catch {
    return fail("upload_failed", 502);
  }

  // Version number is assigned inside the INSERT itself (atomic); UNIQUE(project_id, number) is the backstop.
  const createdAt = new Date().toISOString();
  for (let attempt = 0; ; attempt++) {
    try {
      await env.DB.prepare(
        `INSERT INTO versions (id, project_id, number, stage, stage_number, note, filename, r2_key, content_type, size, created_at, peaks)
         VALUES (?1, ?2, (SELECT COALESCE(MAX(number), 0) + 1 FROM versions WHERE project_id = ?2), ?10,
                 (SELECT COALESCE(MAX(COALESCE(stage_number, number)), 0) + 1 FROM versions WHERE project_id = ?2 AND stage = ?10),
                 ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
      )
        .bind(id, projectId, note, filename, key, contentType, size, createdAt, peaks, stage)
        .run();
      break;
    } catch (error) {
      if (attempt < 2 && /UNIQUE/i.test(String(error))) continue;
      await env.AUDIO.delete(key); // don't leave an orphaned file behind
      return fail("save_failed", 500);
    }
  }

  const row = await env.DB.prepare(`SELECT ${VERSION_COLUMNS} FROM versions WHERE id = ?1`).bind(id).first<VersionRow>();
  return json({ ok: true, version: row ? adminVersion(row) : null }, 201);
};
