import { fail, json, param, sameOrigin } from "../../../_lib/http.ts";
import { newSlug, SLUG_RE } from "../../../_lib/ids.ts";
import type { Env } from "../../../_lib/types.ts";

// The artist's "share with friends" link: listen-only, its own secret, revocable.
// POST gives the existing link (or makes one), DELETE turns it off. A new POST after that makes a NEW link.
export const onRequestPost: PagesFunction<Env, "slug"> = async ({ request, env, params }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const project = await env.DB.prepare("SELECT id, share_slug FROM projects WHERE slug = ?1").bind(slug).first<{ id: string; share_slug: string | null }>();
  if (!project) return fail("not_found", 404);
  if (project.share_slug) return json({ ok: true, url: `/listen/${project.share_slug}` });

  const share = newSlug();
  // Only fill an empty slot, so two simultaneous requests can't hand out two different links.
  const result = await env.DB.prepare("UPDATE projects SET share_slug = ?1 WHERE id = ?2 AND share_slug IS NULL").bind(share, project.id).run();
  if (!result.meta.changes) {
    const again = await env.DB.prepare("SELECT share_slug FROM projects WHERE id = ?1").bind(project.id).first<{ share_slug: string | null }>();
    if (!again?.share_slug) return fail("conflict_try_again", 409);
    return json({ ok: true, url: `/listen/${again.share_slug}` });
  }
  return json({ ok: true, url: `/listen/${share}` }, 201);
};

export const onRequestDelete: PagesFunction<Env, "slug"> = async ({ request, env, params }) => {
  if (!sameOrigin(request)) return fail("forbidden", 403);
  const slug = param(params.slug);
  if (!SLUG_RE.test(slug)) return fail("not_found", 404);
  const result = await env.DB.prepare("UPDATE projects SET share_slug = NULL WHERE slug = ?1").bind(slug).run();
  if (!result.meta.changes) return fail("not_found", 404);
  return json({ ok: true });
};
