// Waveform helpers. A waveform is just 400 numbers (0-255), one per slice of the song.
// They are worked out once, in the browser that uploads the file, and stored as base64url so they
// travel in a URL and a JSON string. Phones then draw bars from 400 numbers instead of decoding audio.
export const PEAK_COUNT = 400;

// Loudest sample in each of `count` equal slices, scaled so the loudest slice of the whole song is 255.
export function bucketPeaks(channels: Float32Array[], count = PEAK_COUNT): Uint8Array {
  const out = new Uint8Array(count);
  const length = channels[0]?.length ?? 0;
  if (!length) return out;
  const raw = new Float32Array(count);
  let max = 0;
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * length) / count));
    let peak = 0;
    for (const channel of channels) {
      for (let j = start; j < end && j < channel.length; j++) {
        const v = Math.abs(channel[j]);
        if (v > peak) peak = v;
      }
    }
    raw[i] = peak;
    if (peak > max) max = peak;
  }
  if (max === 0) return out;
  for (let i = 0; i < count; i++) out[i] = Math.round((raw[i] / max) * 255);
  return out;
}

export function encodePeaks(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodePeaks(value: string | null | undefined): Uint8Array | null {
  if (!value) return null;
  try {
    const std = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(std + "=".repeat((4 - (std.length % 4)) % 4));
    if (binary.length < 16 || binary.length > 512) return null;
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

// Decodes the audio in the browser and reduces it to bars. Throws if the browser can't decode the file.
export async function peaksFromAudio(data: ArrayBuffer): Promise<Uint8Array> {
  const context = new OfflineAudioContext(1, 1, 44100);
  const buffer = await context.decodeAudioData(data); // takes ownership of `data`
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  return bucketPeaks(channels);
}
