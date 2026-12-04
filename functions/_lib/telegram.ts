import { fmtTime, type NoteRow } from "./notes.ts";
import type { Env } from "./types.ts";

// Plain text on purpose (no parse mode), so artist-typed text can never break the message.
export function feedbackMessage(opts: {
  stage?: string;
  artist: string;
  title: string;
  versionNumber: number;
  versionLabel?: string; // "Mix v3" / "Master v1"; falls back to "v<number>"
  round: number;
  included: number;
  extra: boolean;
  notes: Pick<NoteRow, "time_sec" | "body">[];
  link: string;
}): string {
  const stageName = opts.stage === "master" ? "Master" : "Mix";
  const version = opts.versionLabel ?? `v${opts.versionNumber}`;
  const head = opts.extra
    ? `New feedback from ${opts.artist} on "${opts.title}" (${version})\nEXTRA ${stageName.toLowerCase()} revision (round ${opts.round}, ${opts.included} included)`
    : `New feedback from ${opts.artist} on "${opts.title}" (${version})\n${stageName} revision ${opts.round} of ${opts.included}`;
  const sorted = [...opts.notes].sort((a, b) => (a.time_sec ?? Infinity) - (b.time_sec ?? Infinity));
  const lines: string[] = [];
  let used = head.length + opts.link.length + 40;
  let shown = 0;
  for (const n of sorted) {
    const line = `${n.time_sec === null ? "Overall" : fmtTime(n.time_sec)}: ${n.body}`;
    if (used + line.length + 1 > 3800) break;
    lines.push(line);
    used += line.length + 1;
    shown++;
  }
  const more = sorted.length - shown;
  if (more > 0) lines.push(`+ ${more} more on the website`);
  return `${head}\n\n${lines.join("\n")}\n\nOpen: ${opts.link}`;
}

export function approvalMessage(opts: { stage: string; artist: string; title: string; label: string; by: string; link: string }): string {
  const what = opts.stage === "master" ? "FINAL MASTER" : "MIX";
  return `${what} APPROVED: "${opts.title}" by ${opts.artist}\n${opts.label}, approved by ${opts.by}\n\nOpen: ${opts.link}`;
}

// Best effort: the artist's feedback is already saved, a Telegram hiccup must never fail the request.
export async function sendTelegram(env: Env, text: string): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return false;
  const base = env.TELEGRAM_API_BASE || "https://api.telegram.org";
  try {
    const res = await fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
