import { sessionCookie } from "../../_lib/auth.ts";
import { fail, json, sameOrigin } from "../../_lib/http.ts";
import type { Env } from "../../_lib/types.ts";

export const onRequestPost: PagesFunction<Env> = async ({ request }) => {
  if (!sameOrigin(request)) return fail("invalid_origin", 403);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", new URL(request.url).protocol === "https:", 0) });
};
