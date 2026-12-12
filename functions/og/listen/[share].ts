import { barHeights, renderPreviewPng } from "../../_lib/og-image.ts";
import { param } from "../../_lib/http.ts";
import { SLUG_RE } from "../../_lib/ids.ts";
import type { Env } from "../../_lib/types.ts";

// Waveform picture for the friends' listen-link preview. Only exists while the link is switched on.
export const onRequestGet: PagesFunction<Env, "share"> = async ({ env, params }) => {
  const share = param(params.share).replace(/\.png$/, "");
  const notFound = () => new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (!SLUG_RE.test(share)) return notFound();
  const row = await env.DB.prepare(
    "SELECT v.peaks AS peaks FROM projects p LEFT JOIN versions v ON v.project_id = p.id WHERE p.share_slug = ?1 ORDER BY v.number DESC LIMIT 1",
  )
    .bind(share)
    .first<{ peaks: string | null }>();
  if (!row) return notFound();
  const png = await renderPreviewPng(barHeights(row.peaks, share));
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
};
