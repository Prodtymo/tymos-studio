import { colorMap, noteMarkers } from "../lib/note-colors";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Check, Copy, ExternalLink, Loader2, Lock, LogOut, Plus, Square, SquareCheckBig, Trash2, Upload } from "lucide-react";
import { PageHeader } from "../components/PageHeader";
import { WaveformPlayer, type PlayerHandle } from "../components/WaveformPlayer";
import { formatClock } from "../lib/review-types";
import { encodePeaks, peaksFromAudio } from "../lib/peaks";
import { cn } from "../lib/utils";

// Private admin tool for Tymo only. English on purpose: no i18n needed.

type AdminNote = {
  id: string;
  time: number | null;
  body: string;
  createdAt: string;
  round: number | null;
  resolvedAt: string | null;
};

type Stage = "mix" | "master";
type Status = "mixing" | "mastering" | "finished";
type Approval = { at: string; by: string; version: number } | null;

type Version = {
  id: string;
  number: number;
  stage: Stage;
  stageNumber: number;
  note: string;
  filename: string;
  format: string;
  size: number;
  createdAt: string;
  peaks: string | null;
  firstPlayedAt: string | null;
  lastPlayedAt: string | null;
  firstDownloadedAt: string | null;
  downloadCount: number;
  notes: AdminNote[];
};
const PLAYER_LABELS = { play: "Play", pause: "Pause", seek: "Position in the song" };
type Round = { stage: Stage; number: number; versionNumber: number; extra: boolean; createdAt: string };
type Project = {
  id: string;
  slug: string;
  artist: string;
  title: string;
  createdAt: string;
  status: Status;
  approvals: { mix: Approval; master: Approval };
  shareActive: boolean;
  rounds: Round[];
  versions: Version[];
};
const versionLabel = (v: Pick<Version, "stage" | "stageNumber">) => `${v.stage === "master" ? "Master" : "Mix"} v${v.stageNumber}`;
const nextStageNumber = (project: Project, stage: Stage) => Math.max(0, ...project.versions.filter((v) => v.stage === stage).map((v) => v.stageNumber)) + 1;
const STATUS_LABELS: Record<Status, string> = { mixing: "Mixing", mastering: "Mastering", finished: "Finished" };
const INCLUDED_REVISIONS = 2;
type ApiResult<T> = { ok: boolean; status: number; error?: string } & Partial<T>;

const ERRORS: Record<string, string> = {
  invalid_credentials: "Wrong password.",
  too_many_attempts: "Too many wrong attempts. Try again in 15 minutes.",
  not_configured: "ADMIN_PASSWORD isn't set on Cloudflare yet (needs 12+ characters).",
  unauthorized: "You've been logged out. Log in again.",
  unsupported_type: "Use an MP3, WAV, M4A or FLAC file.",
  file_too_large: "That file is over 90 MB. Export an MP3 for review instead.",
  field_too_long: "That text is too long.",
  missing_fields: "Fill in both fields.",
  network: "Network problem. Check your connection and try again.",
};
const explain = (code?: string) => (code && ERRORS[code]) || "Something went wrong. Try again.";

async function api<T = object>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<ApiResult<T>> {
  try {
    const { json, ...rest } = init;
    const res = await fetch(path, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
    const data = (await res.json().catch(() => ({}))) as Partial<T> & { error?: string };
    return { ...data, ok: res.ok, status: res.status, error: data.error };
  } catch {
    return { ok: false, status: 0, error: "network" } as ApiResult<T>;
  }
}

// fetch() can't report upload progress, XHR can. The raw file is the request body.
function uploadVersion(projectId: string, file: File, note: string, peaks: string | null, stage: Stage, onProgress: (fraction: number) => void): Promise<ApiResult<{ version: Version }>> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/admin/projects/${projectId}/versions?filename=${encodeURIComponent(file.name)}&stage=${stage}&note=${encodeURIComponent(note)}${peaks ? `&peaks=${peaks}` : ""}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: { error?: string; version?: Version } = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* non-JSON error page */ }
      resolve({ ...data, ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status });
    };
    xhr.onerror = () => resolve({ ok: false, status: 0, error: "network" });
    xhr.send(file);
  });
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const inputClass =
  "w-full rounded-xl border border-border bg-surface-2/60 px-4 py-3 text-[14px] text-ink placeholder:text-ink-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20";
const labelClass = "mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-dim";
const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent-2 px-5 py-2.5 text-[14px] font-semibold text-white transition-transform duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";
const ghostButton =
  "inline-flex items-center justify-center gap-2 rounded-full border border-border px-4 py-2 text-[13px] font-medium text-ink transition-colors duration-200 hover:border-accent/40 hover:text-accent-soft disabled:opacity-50";

// Simple, admin-only label: has the artist listened to / downloaded this version? No pings.
function StatusChip({ version, prefix }: { version: Version; prefix?: string }) {
  let tone = "border-border text-ink-faint";
  let text = "Not played yet";
  if (version.firstDownloadedAt) {
    tone = "border-emerald-400/30 bg-emerald-400/10 text-emerald-300";
    text = `Downloaded · ${formatDate(version.firstDownloadedAt)}${version.downloadCount > 1 ? ` · ${version.downloadCount}×` : ""}`;
  } else if (version.firstPlayedAt) {
    tone = "border-accent/30 bg-accent/10 text-accent-soft";
    text = `Played · ${formatDate(version.firstPlayedAt)}`;
  }
  return (
    <span className={cn("inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", tone)}>
      {prefix ? `${prefix} · ` : ""}
      {text}
    </span>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      <p className="text-[13px] leading-relaxed text-ink-dim">{message}</p>
    </div>
  );
}

function Login({ configured, onSuccess }: { configured: boolean; onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await api("/api/admin/login", { method: "POST", json: { password } });
    setBusy(false);
    if (res.ok) onSuccess();
    else setError(explain(res.error));
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-10 max-w-sm space-y-5 rounded-2xl border border-border bg-surface/60 p-6">
      <div className="flex items-center gap-3">
        <Lock className="h-5 w-5 text-accent-soft" />
        <h2 className="text-lg font-semibold">Admin login</h2>
      </div>
      {!configured && <ErrorBox message={explain("not_configured")} />}
      <div>
        <label htmlFor="admin-password" className={labelClass}>Password</label>
        <input id="admin-password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
      </div>
      {error && <ErrorBox message={error} />}
      <button type="submit" disabled={busy || !password} className={cn(primaryButton, "w-full")}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Log in
      </button>
    </form>
  );
}

function NewProject({ onCreated, onUnauthorized }: { onCreated: (project: Project) => void; onUnauthorized: () => void }) {
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await api<{ project: Project }>("/api/admin/projects", { method: "POST", json: { artist, title } });
    setBusy(false);
    if (res.status === 401) return onUnauthorized();
    if (res.ok && res.project) {
      setArtist("");
      setTitle("");
      onCreated(res.project);
    } else setError(explain(res.error));
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-surface/60 p-6">
      <h2 className="text-lg font-semibold">New project</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="np-artist" className={labelClass}>Artist</label>
          <input id="np-artist" required maxLength={120} value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Maty Drion" className={inputClass} />
        </div>
        <div>
          <label htmlFor="np-title" className={labelClass}>Song</label>
          <input id="np-title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nech To Tak" className={inputClass} />
        </div>
      </div>
      {error && <div className="mt-4"><ErrorBox message={error} /></div>}
      <button type="submit" disabled={busy || !artist.trim() || !title.trim()} className={cn(primaryButton, "mt-5")}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create project
      </button>
    </form>
  );
}

function UploadForm({ project, onUploaded, onUnauthorized }: { project: Project; onUploaded: (version: Version) => void; onUnauthorized: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // After the mix is approved (or the status says mastering), the next upload is most likely a master.
  const [stage, setStage] = useState<Stage>(project.status !== "mixing" || project.approvals.mix ? "master" : "mix");
  const nextLabel = versionLabel({ stage, stageNumber: nextStageNumber(project, stage) });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setError("");
    setProgress(0);
    // Work out the waveform bars here, so the artist's phone only has to draw them. If this browser
    // can't decode the file, upload anyway: the page falls back to working the bars out itself.
    setAnalysing(true);
    let peaks: string | null = null;
    try {
      peaks = encodePeaks(await peaksFromAudio(await file.arrayBuffer()));
    } catch {
      peaks = null;
    }
    setAnalysing(false);
    const res = await uploadVersion(project.id, file, note.trim(), peaks, stage, setProgress);
    setProgress(null);
    if (res.status === 401) return onUnauthorized();
    if (res.ok && res.version) {
      setFile(null);
      setNote("");
      if (inputRef.current) inputRef.current.value = "";
      onUploaded(res.version);
    } else setError(explain(res.error));
  }

  const uploading = progress !== null;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-surface-2/40 p-4">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const dropped = e.dataTransfer.files[0]; if (dropped) setFile(dropped); }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors",
          dragging ? "border-accent bg-accent/10" : "border-border-strong hover:border-accent/50",
        )}
      >
        <Upload className="h-5 w-5 text-accent-soft" />
        <span className="text-[14px] text-ink">{file ? file.name : `Drop the export for ${nextLabel} here, or click to choose`}</span>
        <span className="text-[12px] text-ink-faint">{file ? formatSize(file.size) : "MP3 recommended (320 kbps). WAV, M4A and FLAC work too. Max 90 MB."}</span>
        <input ref={inputRef} type="file" accept=".mp3,.wav,.m4a,.flac,audio/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <div role="group" aria-label="What is this export?" className="flex gap-2">
        {(["mix", "master"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setStage(option)}
            aria-pressed={stage === option}
            className={cn(
              "rounded-full border px-4 py-1.5 text-[13px] font-semibold transition-colors",
              stage === option ? "border-accent/50 bg-accent/15 text-accent-soft" : "border-border text-ink-dim hover:text-ink",
            )}
          >
            {option === "mix" ? "Mix" : "Master"}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor={`note-${project.id}`} className={labelClass}>What changed? (optional)</label>
        <textarea id={`note-${project.id}`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Vocals up 1.5 dB, less reverb on the snare" className={cn(inputClass, "resize-none")} />
      </div>
      {error && <ErrorBox message={error} />}
      {uploading && (
        <div role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-accent-2 transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      <button type="submit" disabled={!file || uploading} className={primaryButton}>
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {analysing ? "Analysing waveform…" : uploading ? `Uploading ${Math.round(progress * 100)}%` : `Upload as ${nextLabel}`}
      </button>
    </form>
  );
}

// The artist's sent notes for one version, grouped by revision. Ticks are for Tymo only.
function VersionNotes({ notes, onJump, onTick }: { notes: AdminNote[]; onJump: (seconds: number) => void; onTick: (note: AdminNote, resolved: boolean) => void }) {
  if (!notes.length) return null;
  const rounds = [...new Set(notes.map((n) => n.round ?? 0))].sort((a, b) => a - b);
  const open = notes.filter((n) => !n.resolvedAt).length;
  const colors = colorMap(notes);
  return (
    <div className="mt-4 rounded-xl border border-border bg-bg/40 p-4">
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-dim">
        Artist notes · {open === 0 ? "all done" : `${open} to do`}
      </p>
      {rounds.map((round) => (
        <div key={round} className="mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">Revision {round}</p>
          <ul className="mt-1.5 space-y-1.5">
            {notes
              .filter((n) => (n.round ?? 0) === round)
              .sort((a, b) => (a.time ?? -1) - (b.time ?? -1))
              .map((n) => (
                <li key={n.id} className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onTick(n, !n.resolvedAt)}
                    aria-label={n.resolvedAt ? "Mark as not done" : "Mark as done"}
                    aria-pressed={!!n.resolvedAt}
                    className="mt-0.5 shrink-0 text-ink-dim transition-colors hover:text-ink"
                  >
                    {n.resolvedAt ? <SquareCheckBig className="h-5 w-5 text-emerald-300" /> : <Square className="h-5 w-5" />}
                  </button>
                  {n.time === null ? (
                    <span className="mt-0.5 shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] font-medium text-ink-dim">Overall</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJump(n.time as number)}
                      aria-label={`Play from ${formatClock(n.time)}`}
                      style={{ color: colors.get(n.id), backgroundColor: `${colors.get(n.id)}26` }}
                      className="mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums transition-[filter] hover:brightness-125"
                    >
                      {formatClock(n.time)}
                    </button>
                  )}
                  <p className={cn("min-w-0 flex-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed", n.resolvedAt ? "text-ink-faint line-through" : "text-ink")}>{n.body}</p>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ProjectCard({ project, onChange, onUnauthorized }: { project: Project; onChange: (next: Project | null) => void; onUnauthorized: () => void }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const players = useRef(new Map<string, PlayerHandle>());
  const cardRef = useRef<HTMLElement>(null);
  const link = `${window.location.origin}/review/${project.slug}`;
  const currentStage: Stage = project.versions[0]?.stage ?? "mix";
  const revisionsUsed = project.rounds.filter((r) => r.stage === currentStage).length;
  const openNotes = project.versions.reduce((sum, v) => sum + v.notes.filter((n) => !n.resolvedAt).length, 0);

  // Telegram links open /admin?project=<id>: bring that project into view.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("project") === project.id) cardRef.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function tick(version: Version, note: AdminNote, resolved: boolean) {
    const apply = (resolvedAt: string | null) =>
      onChange({ ...project, versions: project.versions.map((v) => (v.id === version.id ? { ...v, notes: v.notes.map((n) => (n.id === note.id ? { ...n, resolvedAt } : n)) } : v)) });
    apply(resolved ? new Date().toISOString() : null); // instant, rolled back below if it fails
    const res = await api(`/api/admin/notes/${note.id}`, { method: "PATCH", json: { resolved } });
    if (res.status === 401) return onUnauthorized();
    if (!res.ok) {
      apply(note.resolvedAt);
      setError(explain(res.error));
    }
  }

  async function setStatus(status: Status) {
    const before = project.status;
    onChange({ ...project, status });
    const res = await api(`/api/admin/projects/${project.id}`, { method: "PATCH", json: { status } });
    if (res.status === 401) return onUnauthorized();
    if (!res.ok) {
      onChange({ ...project, status: before });
      setError(explain(res.error));
    }
  }

  async function revokeShare() {
    if (!window.confirm("Turn off the friends' listen link? Anyone who has it stops being able to listen.")) return;
    const res = await api(`/api/admin/projects/${project.id}`, { method: "PATCH", json: { revokeShare: true } });
    if (res.status === 401) return onUnauthorized();
    if (res.ok) onChange({ ...project, shareActive: false });
    else setError(explain(res.error));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", link);
    }
  }

  async function remove(path: string, message: string, apply: () => void) {
    if (!window.confirm(message)) return;
    setError("");
    const res = await api(path, { method: "DELETE" });
    if (res.status === 401) return onUnauthorized();
    if (res.ok) apply();
    else setError(explain(res.error));
  }

  return (
    <article ref={cardRef} id={`project-${project.id}`} className="scroll-mt-28 rounded-2xl border border-border bg-surface/60 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{project.artist} <span className="text-ink-dim">·</span> {project.title}</h3>
          <p className="mt-1 text-[12px] text-ink-faint">Created {formatDate(project.createdAt)} · {project.versions.length} {project.versions.length === 1 ? "version" : "versions"}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            {project.versions[0] && <StatusChip version={project.versions[0]} prefix={versionLabel(project.versions[0])} />}
            {revisionsUsed > 0 && (
              <span className={cn("inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", revisionsUsed > INCLUDED_REVISIONS ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-border text-ink-dim")}>
                {currentStage === "master" ? "Master" : "Mix"} revisions {revisionsUsed} of {INCLUDED_REVISIONS}
                {revisionsUsed > INCLUDED_REVISIONS ? ` · ${revisionsUsed - INCLUDED_REVISIONS} extra` : ""}
              </span>
            )}
            {openNotes > 0 && <span className="inline-block rounded-full border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-[11px] font-semibold text-accent-soft">{openNotes} {openNotes === 1 ? "note" : "notes"} to do</span>}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-ink-dim">
            <label className="flex items-center gap-2">
              <span className="font-semibold uppercase tracking-[0.1em]">Status</span>
              <select
                value={project.status}
                onChange={(e) => void setStatus(e.target.value as Status)}
                aria-label="Project status"
                className="rounded-lg border border-border bg-surface-2/60 px-2.5 py-1.5 text-[13px] text-ink focus:border-accent/60 focus:outline-none"
              >
                {(Object.keys(STATUS_LABELS) as Status[]).map((status) => (
                  <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                ))}
              </select>
            </label>
            {project.approvals.mix && (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <Check className="h-3.5 w-3.5" /> Mix v{project.approvals.mix.version} approved by {project.approvals.mix.by} · {formatDate(project.approvals.mix.at)}
              </span>
            )}
            {project.approvals.master && (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <Check className="h-3.5 w-3.5" /> Final master v{project.approvals.master.version} approved by {project.approvals.master.by} · {formatDate(project.approvals.master.at)}
              </span>
            )}
          </div>
        </div>
        <button type="button" onClick={() => remove(`/api/admin/projects/${project.id}`, `Delete "${project.artist} – ${project.title}" and ALL its versions? The client link stops working. This can't be undone.`, () => onChange(null))} className="text-ink-faint transition-colors hover:text-red-400" aria-label="Delete project">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-surface-2/60 px-3 py-2 text-[12px] text-ink-dim">{link}</code>
        <button type="button" onClick={copy} className={ghostButton}>
          {copied ? <Check className="h-4 w-4 text-accent-soft" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
        </button>
        <a href={link} target="_blank" rel="noopener noreferrer" className={ghostButton}>
          <ExternalLink className="h-4 w-4" /> Open
        </a>
      </div>
      {project.shareActive && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-dim">
          Friends listen link is on (the artist made it).
          <button type="button" onClick={() => void revokeShare()} className="text-ink underline underline-offset-2 hover:text-red-300">Turn it off</button>
        </p>
      )}

      <div className="mt-5">
        <UploadForm project={project} onUnauthorized={onUnauthorized} onUploaded={(version) => onChange({ ...project, versions: [version, ...project.versions] })} />
      </div>

      {error && <div className="mt-4"><ErrorBox message={error} /></div>}

      {project.versions.length > 0 && (
        <ol className="mt-6 space-y-4">
          {project.versions.map((v, index) => (
            <li key={v.id} className="rounded-xl border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{versionLabel(v)}</span>
                  {index === 0 && <span className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-accent-soft">Latest</span>}
                  <span className="text-[12px] text-ink-faint">{formatDate(v.createdAt)} · {formatSize(v.size)}</span>
                  <StatusChip version={v} />
                </div>
                <button type="button" onClick={() => remove(`/api/admin/versions/${v.id}`, `Delete ${versionLabel(v)}? Its file is removed for good.`, () => onChange({ ...project, versions: project.versions.filter((x) => x.id !== v.id) }))} className="text-ink-faint transition-colors hover:text-red-400" aria-label={`Delete ${versionLabel(v)}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {v.note && <p className="mt-2 text-[14px] leading-relaxed text-ink-dim">{v.note}</p>}
              <p className="mt-1 truncate text-[12px] text-ink-faint">{v.filename}</p>
              <div className="mt-4">
                <WaveformPlayer
                  ref={(handle) => {
                    if (handle) players.current.set(v.id, handle);
                    else players.current.delete(v.id);
                  }}
                  src={`/api/review/${project.slug}/audio/${v.number}`}
                  peaks={v.peaks}
                  size={v.size}
                  labels={PLAYER_LABELS}
                  markers={noteMarkers(v.notes)}
                />
              </div>
              <VersionNotes notes={v.notes} onJump={(seconds) => players.current.get(v.id)?.seek(seconds, true)} onTick={(note, resolved) => void tick(v, note, resolved)} />
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function Admin() {
  const [state, setState] = useState<"loading" | "out" | "in">("loading");
  const [configured, setConfigured] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadError, setLoadError] = useState("");

  const loadProjects = useCallback(async () => {
    setLoadError("");
    const res = await api<{ projects: Project[] }>("/api/admin/projects");
    if (res.status === 401) return setState("out");
    if (res.ok && res.projects) setProjects(res.projects);
    else setLoadError(explain(res.error));
  }, []);

  const checkSession = useCallback(async () => {
    const res = await api<{ admin: boolean; configured: boolean }>("/api/admin/session");
    setConfigured(res.configured !== false);
    if (res.admin) {
      setState("in");
      void loadProjects();
    } else setState("out");
  }, [loadProjects]);

  useEffect(() => { void checkSession(); }, [checkSession]);

  async function logout() {
    await api("/api/admin/logout", { method: "POST" });
    setProjects([]);
    setState("out");
  }

  const unauthorized = () => setState("out");

  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageHeader width="5xl" />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-5 pb-24 pt-32 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="inline-block rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-soft">Private</span>
            <h1 className="font-display mt-4 text-4xl font-bold tracking-tight sm:text-5xl">Mix review</h1>
          </div>
          {state === "in" && (
            <button type="button" onClick={logout} className={ghostButton}><LogOut className="h-4 w-4" /> Log out</button>
          )}
        </div>

        {state === "loading" && <Loader2 className="mt-12 h-6 w-6 animate-spin text-ink-dim" aria-label="Loading" />}
        {state === "out" && <Login configured={configured} onSuccess={checkSession} />}
        {state === "in" && (
          <div className="mt-10 space-y-6">
            <NewProject onUnauthorized={unauthorized} onCreated={(project) => setProjects((list) => [project, ...list])} />
            {loadError && <ErrorBox message={loadError} />}
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onUnauthorized={unauthorized}
                onChange={(next) => setProjects((list) => (next ? list.map((p) => (p.id === next.id ? next : p)) : list.filter((p) => p.id !== project.id)))}
              />
            ))}
            {projects.length === 0 && !loadError && <p className="text-[14px] text-ink-dim">No projects yet. Create the first one above.</p>}
          </div>
        )}
      </main>
    </div>
  );
}
