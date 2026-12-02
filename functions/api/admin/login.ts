import { createSessionToken, passwordConfigured, safeEqual, sessionCookie } from "../../_lib/auth.ts";
import { fail, json, readJsonObject, sameOrigin, trimmed } from "../../_lib/http.ts";
import type { Env } from "../../_lib/types.ts";

const MAX_FAILURES = 5;
const WINDOW_SECONDS = 15 * 60;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!sameOrigin(request)) return fail("invalid_origin", 403);
  if (!passwordConfigured(env)) return fail("not_configured", 503);

  const body = await readJsonObject(request, 2048);
  if (!body.ok) return body.response;
  // Not trimmed on purpose: spaces can be part of a password.
  const password = typeof body.value.password === "string" ? body.value.password : "";
  if (!trimmed(password)) return fail("invalid_credentials", 401);

  // Brute-force brake: 5 wrong passwords per IP per 15 minutes.
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const now = Math.floor(Date.now() / 1000);
  const since = now - WINDOW_SECONDS;
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?1 AND at > ?2").bind(ip, since).first<{ n: number }>();
  if ((recent?.n ?? 0) >= MAX_FAILURES) return fail("too_many_attempts", 429);

  if (!(await safeEqual(password, env.ADMIN_PASSWORD))) {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO login_attempts (ip, at) VALUES (?1, ?2)").bind(ip, now),
      env.DB.prepare("DELETE FROM login_attempts WHERE at < ?1").bind(since),
    ]);
    return fail("invalid_credentials", 401);
  }

  await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?1").bind(ip).run();
  const token = await createSessionToken(env.ADMIN_PASSWORD);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(token, new URL(request.url).protocol === "https:") });
};
