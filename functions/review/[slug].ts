import { param } from "../_lib/http.ts";
import { SLUG_RE } from "../_lib/ids.ts";
import { injectPreview, previewResponse } from "../_lib/preview.ts";
import type { Env } from "../_lib/types.ts";

// Every review link serves the same app shell (the page loads its data afterwards); the song's name and
// waveform picture are written into it for chat-app link previews. Anything going wrong falls back to the
// plain shell: the page itself never breaks.
export const onRequestGet: PagesFunction<Env, "slug"> = async ({ request, env, params }) => {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new Request(new URL("/review/", url), { headers: request.headers }));
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug) || !shell.ok) return shell;
  try {
    const project = await env.DB.prepare("SELECT id, artist, title FROM projects WHERE slug = ?1").bind(slug).first<{ id: string; artist: string; title: string }>();
    if (!project) return shell;
    const latest = await env.DB.prepare("SELECT number, stage, COALESCE(stage_number, number) AS stage_number FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1")
      .bind(project.id)
      .first<{ number: number; stage: string; stage_number: number }>();
    const label = latest ? `${latest.stage === "master" ? "Master" : "Mix"} v${latest.stage_number}` : "Mix review";
    const html = injectPreview(await shell.text(), {
      title: project.title,
      description: `${project.artist} · ${label} · Počúvaj a pridaj poznámky / Listen and leave your notes`,
      image: `${url.origin}/og/review/${slug}.png?v=${latest?.number ?? 0}`,
      page: `${url.origin}/review/${slug}`,
      alt: `Waveform of ${project.title}`,
    });
    return previewResponse(shell, html);
  } catch {
    return shell;
  }
};
