export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

export const fail = (error: string, status: number, headers: HeadersInit = {}) => json({ ok: false, error }, status, headers);

// Cookies are SameSite=Strict, but we also refuse cross-origin writes outright.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
}

export const param = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));

export const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

// Reads a small JSON object body, counting real bytes (Content-Length alone is untrusted).
export async function readJsonObject(
  request: Request,
  maxBytes = 4096,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; response: Response }> {
  if (!request.headers.get("Content-Type")?.includes("application/json")) return { ok: false, response: fail("invalid_content_type", 415) };
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, response: fail("invalid_json", 400) };
  const decoder = new TextDecoder();
  let raw = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, response: fail("body_too_large", 413) };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false, response: fail("invalid_payload", 400) };
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: fail("invalid_json", 400) };
  }
}
