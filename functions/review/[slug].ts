import { param } from "../_lib/http.ts";
import { SLUG_RE } from "../_lib/ids.ts";
import type { Env } from "../_lib/types.ts";

const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Every review link serves the same app shell (the page loads its data afterwards), but chat apps
// build their link preview from the HTML alone. So the song's name and waveform picture are written
// into the shell here. Anything going wrong falls back to the plain shell: the page itself never breaks.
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
    const title = escape(`${project.title} | Tymo's Studio`);
    const description = escape(`${project.artist} · ${label} · Počúvaj a pridaj poznámky / Listen and leave your notes`);
    const image = `${url.origin}/og/review/${slug}.png?v=${latest?.number ?? 0}`;
    const page = `${url.origin}/review/${slug}`;
    const html = (await shell.text())
      .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
      .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*("\s*\/?>)/g, `$1${title}$2`)
      .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*("\s*\/?>)/g, `$1${description}$2`)
      .replace(/(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*("\s*\/?>)/g, `$1${image}$2`)
      .replace(/(<meta property="og:url" content=")[^"]*("\s*\/?>)/, `$1${page}$2`)
      .replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1${page}$2`)
      .replace(/(<meta property="og:image:height" content="630" \/>)/, `$1<meta property="og:image:alt" content="${escape(`Waveform of ${project.title}`)}" />`);
    const headers = new Headers(shell.headers);
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("cache-control", "no-cache");
    return new Response(html, { status: 200, headers });
  } catch {
    return shell;
  }
};
