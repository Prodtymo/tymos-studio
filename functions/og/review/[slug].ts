import { barHeights, renderPreviewPng } from "../../_lib/og-image.ts";
import { param } from "../../_lib/http.ts";
import { SLUG_RE } from "../../_lib/ids.ts";
import type { Env } from "../../_lib/types.ts";

// The picture chat apps show when a review link is pasted: this project's waveform. Public like the
// link itself (the slug is the secret), and it contains no text, notes or names.
export const onRequestGet: PagesFunction<Env, "slug"> = async ({ env, params }) => {
  const slug = param(params.slug).replace(/\.png$/, "");
  const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (!SLUG_RE.test(slug)) return notFound();
  const row = await env.DB.prepare(
    "SELECT v.peaks AS peaks FROM projects p LEFT JOIN versions v ON v.project_id = p.id WHERE p.slug = ?1 ORDER BY v.number DESC LIMIT 1",
  )
    .bind(slug)
    .first<{ peaks: string | null }>();
  if (!row) return notFound();
  const png = await renderPreviewPng(barHeights(row.peaks, slug));
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
};
