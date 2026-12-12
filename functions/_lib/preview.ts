// Link-preview tags. Chat apps build their preview card from the HTML alone (they don't run the page's
// JavaScript), so the private pages' shell gets the song's name and waveform picture written in here.
export const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export interface Preview {
  title: string; // plain text, escaped here
  description: string;
  image: string; // absolute URL
  page: string; // absolute URL of the link itself
  alt: string;
}

export function injectPreview(html: string, p: Preview): string {
  const title = escapeHtml(`${p.title} | Tymo's Studio`);
  const description = escapeHtml(p.description);
  return html
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*("\s*\/?>)/g, `$1${title}$2`)
    .replace(/(<meta (?:name="description"|property="og:description"|name="twitter:description") content=")[^"]*("\s*\/?>)/g, `$1${description}$2`)
    .replace(/(<meta (?:property="og:image"|name="twitter:image") content=")[^"]*("\s*\/?>)/g, `$1${p.image}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*("\s*\/?>)/, `$1${p.page}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1${p.page}$2`)
    .replace(/(<meta property="og:image:height" content="630" \/>)/, `$1<meta property="og:image:alt" content="${escapeHtml(p.alt)}" />`);
}

// Serve the shell with the preview written in; the page itself is unchanged and stays noindex.
export function previewResponse(shell: Response, html: string): Response {
  const headers = new Headers(shell.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("cache-control", "no-cache");
  return new Response(html, { status: 200, headers });
}
