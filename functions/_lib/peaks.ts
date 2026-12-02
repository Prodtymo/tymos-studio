// Waveform bar heights arrive from the admin's browser as base64url (one byte per bar, 0-255).
// Only the shape is checked here (size and alphabet); a bad value is dropped, never fatal:
// a missing waveform must not block an upload.
const MIN_BYTES = 16;
const MAX_BYTES = 512;

export function validPeaks(value: string | null): string | null {
  if (!value || !/^[A-Za-z0-9_-]{22,700}$/.test(value)) return null;
  try {
    const std = value.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = atob(std + "=".repeat((4 - (std.length % 4)) % 4)).length;
    return bytes >= MIN_BYTES && bytes <= MAX_BYTES ? value : null;
  } catch {
    return null;
  }
}
