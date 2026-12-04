import { adminGuard } from "../../../_lib/auth.ts";
import { adminArtist, cleanArtistName, findArtistByName, getArtist } from "../../../_lib/artists.ts";
import { fail, json, param, readJsonObject } from "../../../_lib/http.ts";
import { newSlug } from "../../../_lib/ids.ts";
import type { Env } from "../../../_lib/types.ts";

const countProjects = async (env: Env, id: string) =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM projects WHERE artist_id = ?1").bind(id).first<{ n: number }>())?.n ?? 0;

// Rename an artist (their projects follow), or reset their portal link (the old link stops working).
export const onRequestPatch: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  const body = await readJsonObject(request, 512);
  if (!body.ok) return body.response;
  const { name, resetCode } = body.value;
  if (name === undefined && resetCode !== true) return fail("invalid_payload", 400);
  if (!(await getArtist(env, id))) return fail("not_found", 404);

  const statements = [];
  if (name !== undefined) {
    const cleaned = cleanArtistName(name);
    if (!cleaned.ok) return fail(cleaned.error, 400);
    const other = await findArtistByName(env, cleaned.name);
    if (other && other.id !== id) return fail("artist_exists", 409);
    statements.push(env.DB.prepare("UPDATE artists SET name = ?1 WHERE id = ?2").bind(cleaned.name, id));
    statements.push(env.DB.prepare("UPDATE projects SET artist = ?1 WHERE artist_id = ?2").bind(cleaned.name, id));
  }
  if (resetCode === true) statements.push(env.DB.prepare("UPDATE artists SET code = ?1 WHERE id = ?2").bind(newSlug(), id));
  await env.DB.batch(statements);
  const updated = await getArtist(env, id);
  return json({ ok: true, artist: updated && adminArtist(updated, await countProjects(env, id)) });
};

// Only an artist with no projects can be deleted (nothing is ever orphaned).
export const onRequestDelete: PagesFunction<Env, "id"> = async ({ request, env, params }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const id = param(params.id);
  if (!(await getArtist(env, id))) return fail("not_found", 404);
  if ((await countProjects(env, id)) > 0) return fail("artist_has_projects", 409);
  await env.DB.prepare("DELETE FROM artists WHERE id = ?1").bind(id).run();
  return json({ ok: true });
};
