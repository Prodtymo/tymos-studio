// Draws the link-preview picture (1200x630 PNG): the project's waveform on the studio's purple.
// Chat apps only show PNG/JPG previews, and Workers have no canvas, so this writes the PNG itself:
// an 8-bit indexed image (a tiny colour table) compressed with the built-in CompressionStream.
const W = 1200;
const H = 630;
const BARS = 56;
const BAR_W = 14;
const GAP = 6;
const MID = Math.floor(H / 2);
const MAX_HALF = 215;
const MIN_HALF = 10;

const BG_STEPS = 32;
const BAR_STEPS = 32;
const BASE_INDEX = BG_STEPS + BAR_STEPS;

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function buildPalette(): Uint8Array {
  const top = [34, 15, 82]; // deep violet
  const bottom = [10, 7, 20];
  const edge = [124, 92, 255]; // accent
  const core = [196, 178, 255]; // lighter accent, brightest at the centre line
  const out = new Uint8Array((BASE_INDEX + 1) * 3);
  for (let i = 0; i < BG_STEPS; i++) out.set(mix(top, bottom, i / (BG_STEPS - 1)), i * 3);
  for (let i = 0; i < BAR_STEPS; i++) out.set(mix(edge, core, 1 - i / (BAR_STEPS - 1)), (BG_STEPS + i) * 3);
  out.set([70, 52, 140], BASE_INDEX * 3);
  return out;
}

// Bar heights (0..1) from the saved base64url peaks; a gentle made-up shape when a version has none.
export function barHeights(peaks: string | null, seed: string): number[] {
  if (peaks) {
    try {
      const std = peaks.replace(/-/g, "+").replace(/_/g, "/");
      const raw = atob(std + "=".repeat((4 - (std.length % 4)) % 4));
      if (raw.length >= 2) {
        return Array.from({ length: BARS }, (_, i) => {
          const from = Math.floor((i * raw.length) / BARS);
          const to = Math.max(from + 1, Math.floor(((i + 1) * raw.length) / BARS));
          let max = 0;
          for (let j = from; j < to; j++) max = Math.max(max, raw.charCodeAt(j));
          return max / 255;
        });
      }
    } catch {
      // fall through to the placeholder shape
    }
  }
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Array.from({ length: BARS }, (_, i) => {
    h = Math.imul(h ^ i, 16777619) >>> 0;
    return 0.25 + 0.45 * Math.abs(Math.sin(i / 5)) + 0.25 * ((h % 100) / 100);
  });
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export async function renderPreviewPng(heights: number[]): Promise<Uint8Array> {
  const stride = W + 1; // each row starts with a filter byte (0 = none)
  const raw = new Uint8Array(stride * H);
  for (let y = 0; y < H; y++) raw.fill(Math.min(BG_STEPS - 1, Math.floor((y / H) * BG_STEPS)), y * stride + 1, (y + 1) * stride);

  const left = Math.floor((W - (BARS * BAR_W + (BARS - 1) * GAP)) / 2);
  heights.forEach((value, i) => {
    const half = Math.round(MIN_HALF + Math.min(1, Math.max(0, value)) * (MAX_HALF - MIN_HALF));
    const x0 = left + i * (BAR_W + GAP);
    for (let y = MID - half; y < MID + half; y++) {
      const dist = Math.abs(y - MID + 0.5) / MAX_HALF; // 0 at the centre line, 1 at the tallest edge
      const shade = BG_STEPS + Math.min(BAR_STEPS - 1, Math.floor(dist * BAR_STEPS));
      const at = y * stride + 1 + x0;
      raw.fill(shade, at, at + BAR_W);
    }
  });

  const zlib = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, W);
  view.setUint32(4, H);
  header.set([8, 3, 0, 0, 0], 8); // 8-bit, indexed colour
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("PLTE", buildPalette()), chunk("IDAT", zlib), chunk("IEND", new Uint8Array())];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    png.set(p, at);
    at += p.length;
  }
  return png;
}
