import { adminGuard } from "../../../_lib/auth.ts";
import { adminArtist, cleanArtistName, createArtist, findArtistByName } from "../../../_lib/artists.ts";
import { fail, json, readJsonObject } from "../../../_lib/http.ts";
import type { Env } from "../../../_lib/types.ts";

// Adds a known artist (so the project forms can offer them in a dropdown instead of retyping names).
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await adminGuard(request, env);
  if (denied) return denied;
  const body = await readJsonObject(request, 512);
  if (!body.ok) return body.response;
  const cleaned = cleanArtistName(body.value.name);
  if (!cleaned.ok) return fail(cleaned.error, 400);
  if (await findArtistByName(env, cleaned.name)) return fail("artist_exists", 409);
  return json({ ok: true, artist: adminArtist(await createArtist(env, cleaned.name), 0) }, 201);
};
