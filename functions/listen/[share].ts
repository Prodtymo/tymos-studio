import { param } from "../_lib/http.ts";
import { SLUG_RE } from "../_lib/ids.ts";
import { injectPreview, previewResponse } from "../_lib/preview.ts";
import type { Env } from "../_lib/types.ts";

// Same idea as the review link: the friends' listen link gets the song name and waveform in its preview.
// A turned-off link (no project has that code any more) just serves the plain shell, which says so.
export const onRequestGet: PagesFunction<Env, "share"> = async ({ request, env, params }) => {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new Request(new URL("/listen/", url), { headers: request.headers }));
  const share = param(params.share);
  if (!SLUG_RE.test(share) || !shell.ok) return shell;
  try {
    const project = await env.DB.prepare("SELECT id, artist, title FROM projects WHERE share_slug = ?1").bind(share).first<{ id: string; artist: string; title: string }>();
    if (!project) return shell;
    const latest = await env.DB.prepare("SELECT number FROM versions WHERE project_id = ?1 ORDER BY number DESC LIMIT 1").bind(project.id).first<{ number: number }>();
    const html = injectPreview(await shell.text(), {
      title: project.title,
      description: `${project.artist} · Počúvaj / Have a listen`,
      image: `${url.origin}/og/listen/${share}.png?v=${latest?.number ?? 0}`,
      page: `${url.origin}/listen/${share}`,
      alt: `Waveform of ${project.title}`,
    });
    return previewResponse(shell, html);
  } catch {
    return shell;
  }
};
