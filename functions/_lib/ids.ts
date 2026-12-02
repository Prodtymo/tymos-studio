export const newId = (): string => crypto.randomUUID();

// 128 random bits as 22 URL-safe characters. This is the "password" inside a client's review link.
export function newSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const SLUG_RE = /^[A-Za-z0-9_-]{22}$/;
