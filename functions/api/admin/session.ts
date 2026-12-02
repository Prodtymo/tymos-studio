import { isAdmin, passwordConfigured } from "../../_lib/auth.ts";
import { json } from "../../_lib/http.ts";
import type { Env } from "../../_lib/types.ts";

// Lets the admin page decide between "show login" and "show dashboard" without guessing.
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) =>
  json({ ok: true, admin: await isAdmin(request, env), configured: passwordConfigured(env) });
