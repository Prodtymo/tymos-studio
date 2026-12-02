// Review copies: MP3 recommended (small, fast), WAV/M4A/FLAC allowed. Browsers can play all four.
// Content type is derived from the extension, never trusted from the client.
export const MAX_UPLOAD_BYTES = 90 * 1024 * 1024; // Cloudflare's request body limit on the free plan is 100 MB
export const AUDIO_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  flac: "audio/flac",
};

export function extensionOf(filename: string): string {
  const match = /\.([A-Za-z0-9]{1,5})$/.exec(filename);
  return match ? match[1].toLowerCase() : "";
}

// Strips control characters and path separators; keeps the name readable for the history list.
export function cleanFilename(name: string): string {
  // eslint-disable-next-line no-control-regex
  return name.replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 200);
}

export type ByteRange = { offset: number; length: number };

// Single-range support only (what <audio> seeking needs). Anything else is ignored -> full response.
export function parseRange(header: string | null, size: number): ByteRange | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === "" && match[2] === "")) return null;
  if (size <= 0) return "unsatisfiable";
  if (match[1] === "") {
    const suffix = Number(match[2]);
    if (suffix === 0) return "unsatisfiable";
    const offset = Math.max(0, size - suffix);
    return { offset, length: size - offset };
  }
  const start = Number(match[1]);
  const end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  if (start >= size || end < start) return "unsatisfiable";
  return { offset: start, length: end - start + 1 };
}
