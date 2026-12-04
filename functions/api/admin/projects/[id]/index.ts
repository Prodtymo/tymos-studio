import { adminGuard } from "../../../../_lib/auth.ts";
import { fail, json, param, readJsonObject, trimmed } from "../../../../_lib/http.ts";
import { cleanArtistName, findOrCreateArtist, getArtist, MAX_TITLE } from "../../../../_lib/artists.ts";
import { isStatus } from "../../../../_lib/stages.ts";
import type { Env } from "../../../../_lib/types.ts";

// Tymo's hand-set controls: song title, which artist it belongs to, the status
// (mixing / mastering / finished) and turning off the friends' share link.
export const onRequestPatch: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const body = await readJsonObject(request, 1024);
  if (!body.ok) return body.response;
  const { status, revokeShare, title, artistId, newArtist } = body.value;
  if (status === undefined && revokeShare !== true && title === undefined && artistId === undefined && newArtist === undefined) return fail("invalid_payload", 400);
  if (status !== undefined && !isStatus(status)) return fail("invalid_status", 400);
  const exists = await env.DB.prepare("SELECT id FROM projects WHERE id = ?1").bind(id).first();
  if (!exists) return fail("not_found", 404);

  const statements = [];
  if (title !== undefined) {
    const cleaned = trimmed(title);
    if (!cleaned) return fail("missing_fields", 400);
    if (cleaned.length > MAX_TITLE) return fail("field_too_long", 400);
    statements.push(env.DB.prepare("UPDATE projects SET title = ?1 WHERE id = ?2").bind(cleaned, id));
  }
  // Moving a project to another artist (pick a known one, or type a new name) fixes the typo for
  // good: the project joins that artist's portal and shows that artist's name everywhere.
  if (artistId !== undefined || newArtist !== undefined) {
    let artist = null;
    if (typeof artistId === "string" && artistId) {
      artist = await getArtist(env, artistId);
      if (!artist) return fail("artist_not_found", 404);
    } else {
      const cleaned = cleanArtistName(newArtist);
      if (!cleaned.ok) return fail(cleaned.error, 400);
      artist = await findOrCreateArtist(env, cleaned.name);
    }
    statements.push(env.DB.prepare("UPDATE projects SET artist_id = ?1, artist = ?2 WHERE id = ?3").bind(artist.id, artist.name, id));
  }
  if (status !== undefined) statements.push(env.DB.prepare("UPDATE projects SET status = ?1 WHERE id = ?2").bind(status, id));
  if (revokeShare === true) statements.push(env.DB.prepare("UPDATE projects SET share_slug = NULL WHERE id = ?1").bind(id));
  await env.DB.batch(statements);
  const updated = await env.DB.prepare("SELECT artist, artist_id, title, status FROM projects WHERE id = ?1").bind(id).first<{ artist: string; artist_id: string | null; title: string; status: string }>();
  return json({ ok: true, project: updated && { artist: updated.artist, artistId: updated.artist_id, title: updated.title, status: updated.status } });
};

// Deletes a project, all of its versions (files + rows) and their comments.
export const onRequestDelete: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const project = await env.DB.prepare("SELECT id FROM projects WHERE id = ?1").bind(id).first();
  if (!project) return fail("not_found", 404);

  const keys = (await env.DB.prepare("SELECT r2_key FROM versions WHERE project_id = ?1").bind(id).all<{ r2_key: string }>()).results.map((r) => r.r2_key);
  // Files first: if this throws, the rows survive and nothing is orphaned.
  if (keys.length) await env.AUDIO.delete(keys);
  await env.DB.prepare("DELETE FROM projects WHERE id = ?1").bind(id).run(); // cascades to versions + comments
  return json({ ok: true });
};
