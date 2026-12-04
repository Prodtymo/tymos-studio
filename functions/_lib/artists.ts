import { newId, newSlug } from "./ids.ts";
import { trimmed } from "./http.ts";
import type { Env } from "./types.ts";

export interface ArtistRow {
  id: string;
  name: string;
  code: string;
  created_at: string;
}

export const ARTIST_COLUMNS = "id, name, code, created_at";
export const MAX_ARTIST_NAME = 120;
export const MAX_TITLE = 160;

// Names are compared without caring about capitals or stray spaces: "maty drion " is "Maty Drion".
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

export const cleanArtistName = (value: unknown): { ok: true; name: string } | { ok: false; error: string } => {
  const name = trimmed(value).replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "missing_fields" };
  if (name.length > MAX_ARTIST_NAME) return { ok: false, error: "field_too_long" };
  return { ok: true, name };
};

export const adminArtist = (a: ArtistRow, projectCount: number) => ({
  id: a.id,
  name: a.name,
  portalUrl: `/artist/${a.code}`,
  projectCount,
  createdAt: a.created_at,
});

export async function findArtistByName(env: Env, name: string): Promise<ArtistRow | null> {
  return env.DB.prepare(`SELECT ${ARTIST_COLUMNS} FROM artists WHERE lower(trim(name)) = lower(trim(?1))`).bind(name).first<ArtistRow>();
}

export async function createArtist(env: Env, name: string): Promise<ArtistRow> {
  const artist: ArtistRow = { id: newId(), name, code: newSlug(), created_at: new Date().toISOString() };
  await env.DB.prepare("INSERT INTO artists (id, name, code, created_at) VALUES (?1, ?2, ?3, ?4)").bind(artist.id, artist.name, artist.code, artist.created_at).run();
  return artist;
}

export async function findOrCreateArtist(env: Env, name: string): Promise<ArtistRow> {
  return (await findArtistByName(env, name)) ?? (await createArtist(env, name));
}

export const getArtist = (env: Env, id: string) => env.DB.prepare(`SELECT ${ARTIST_COLUMNS} FROM artists WHERE id = ?1`).bind(id).first<ArtistRow>();
