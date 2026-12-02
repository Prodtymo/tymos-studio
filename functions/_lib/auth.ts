import { fail, sameOrigin } from "./http.ts";
import type { Env } from "./types.ts";

// Single-admin auth: one password (Cloudflare secret) -> signed, expiring, HttpOnly cookie.
// The cookie is signed with the password itself, so changing the password logs everyone out.
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const COOKIE_NAME = "admin_session";
export const MIN_PASSWORD_LENGTH = 12;
const encoder = new TextEncoder();

const toHex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sign(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

// Constant-time string comparison (hash both sides first so length can't leak).
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [da, db] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s)))));
  let diff = 0;
  for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i];
  return diff === 0;
}

export async function createSessionToken(secret: string, nowMs = Date.now()): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS;
  return `${exp}.${await sign(secret, `admin-session:${exp}`)}`;
}

export async function verifySessionToken(secret: string, token: string | null | undefined, nowMs = Date.now()): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, signature] = parts;
  if (!/^\d{1,12}$/.test(expStr) || !signature) return false;
  const exp = Number(expStr);
  if (exp < Math.floor(nowMs / 1000)) return false;
  return safeEqual(signature, await sign(secret, `admin-session:${exp}`));
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean, maxAge = SESSION_TTL_SECONDS): string {
  return [`${COOKIE_NAME}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`, secure ? "Secure" : ""].filter(Boolean).join("; ");
}

export const passwordConfigured = (env: Env): env is Env & { ADMIN_PASSWORD: string } =>
  typeof env.ADMIN_PASSWORD === "string" && env.ADMIN_PASSWORD.length >= MIN_PASSWORD_LENGTH;

export async function isAdmin(request: Request, env: Env): Promise<boolean> {
  if (!passwordConfigured(env)) return false;
  return verifySessionToken(env.ADMIN_PASSWORD, readCookie(request.headers.get("Cookie"), COOKIE_NAME));
}

// Returns a Response to send back if the caller is NOT allowed, or null if they are the admin.
export async function adminGuard(request: Request, env: Env): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) return fail("invalid_origin", 403);
  if (!(await isAdmin(request, env))) return fail("unauthorized", 401);
  return null;
}
