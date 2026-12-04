import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, Loader2, Lock, Send, Trash2 } from "lucide-react";
import type { Lang } from "../lib/i18n";
import { formatClock, type ReviewNote, type ReviewVersion, type Stage } from "../lib/review-types";
import { colorMap } from "../lib/note-colors";
import { Modal, modalGhostButton, modalPrimaryButton } from "./Modal";

type Strings = {
  title: string;
  at: (time: string) => string;
  overall: string;
  placeholder: string;
  add: string;
  adding: string;
  locked: string;
  useNow: string;
  empty: string;
  drafts: string;
  sentRound: (n: number) => string;
  send: string;
  sending: string;
  jump: (time: string) => string;
  remove: string;
  policy: (used: number, included: number, stage: Stage) => string;
  closed: (stage: Stage) => string;
  confirmTitle: (n: number, included: number) => string;
  confirmBody: string;
  confirmYes: string;
  extraTitle: string;
  extraBody: string;
  extraYes: string;
  cancel: string;
  sentOk: string;
  errSave: string;
  errStale: string;
  errSend: string;
  noteCount: (n: number) => string;
};

const strings: Record<Lang, Strings> = {
  sk: {
    title: "Poznámky",
    at: (t) => `Čas ${t}`,
    overall: "Celkovo",
    placeholder: "Čo by sa malo zmeniť? Napr. spev je tu príliš hlasný",
    add: "Pridať poznámku",
    adding: "Ukladám…",
    locked: "Čas je zamknutý",
    useNow: "Použiť aktuálnu pozíciu",
    empty: "Zatiaľ žiadne poznámky. Pusti skladbu a pridaj prvú.",
    drafts: "Ešte neodoslané",
    sentRound: (n) => `Odoslané, revízia ${n}`,
    send: "Odoslať spätnú väzbu",
    sending: "Odosielam…",
    jump: (t) => `Skočiť na ${t}`,
    remove: "Zmazať poznámku",
    policy: (used, included, stage) =>
      `Kliknutím na „Odoslať spätnú väzbu“ použiješ jednu zo ${included} zahrnutých revízií (${included} pri mixe, ${included} pri masteringu). Použité pri ${stage === "master" ? "masteringu" : "mixe"}: ${used} z ${included}.`,
    closed: (stage) => `${stage === "master" ? "Master" : "Mix"} je schválený, takže poznámky sú uzavreté.`,
    confirmTitle: (n, included) => `Odoslať revíziu ${n} z ${included}?`,
    confirmBody: "Tymo dostane všetky neodoslané poznámky naraz a táto revízia sa započíta. Potom už poznámky nepôjde upraviť.",
    confirmYes: "Odoslať",
    extraTitle: "Ďalšia revízia nad rámec ceny",
    extraBody:
      "Dve revízie zahrnuté v cene už boli použité. Ďalšie revízie nie sú v cene. Tymo sa ti ozve a dohodnete sa, ako ďalej. Ak chceš, spätnú väzbu môžeš odoslať aj teraz.",
    extraYes: "Odoslať aj tak",
    cancel: "Zrušiť",
    sentOk: "Odoslané. Tymo dostal správu.",
    errSave: "Nepodarilo sa uložiť poznámku. Skús to znova.",
    errStale: "Medzitým bola nahraná novšia verzia. Obnov stránku.",
    errSend: "Nepodarilo sa odoslať. Skús to znova.",
    noteCount: (n) => (n === 1 ? "1 poznámka" : n >= 2 && n <= 4 ? `${n} poznámky` : `${n} poznámok`),
  },
  en: {
    title: "Notes",
    at: (t) => `At ${t}`,
    overall: "Overall",
    placeholder: "What should change? e.g. the vocal is too loud here",
    add: "Add note",
    adding: "Saving…",
    locked: "Time locked",
    useNow: "Use current position",
    empty: "No notes yet. Play the song and add your first one.",
    drafts: "Not sent yet",
    sentRound: (n) => `Sent, revision ${n}`,
    send: "Send feedback",
    sending: "Sending…",
    jump: (t) => `Jump to ${t}`,
    remove: "Delete note",
    policy: (used, included, stage) =>
      `Clicking “Send feedback” uses one of your ${included} included revisions (${included} for mixing, ${included} for mastering). ${stage === "master" ? "Mastering" : "Mixing"} revisions used: ${used} of ${included}.`,
    closed: (stage) => `This ${stage === "master" ? "master" : "mix"} is approved, so notes are closed.`,
    confirmTitle: (n, included) => `Send revision ${n} of ${included}?`,
    confirmBody: "Tymo gets all your unsent notes at once and this counts as a revision. Notes can't be edited after sending.",
    confirmYes: "Send",
    extraTitle: "Extra revision, not included in the price",
    extraBody:
      "The two revisions included in the price have been used. Extra revisions are not included. Tymo will get back to you and you'll agree on how to go on. You can still send this feedback now.",
    extraYes: "Send anyway",
    cancel: "Cancel",
    sentOk: "Sent. Tymo has been notified.",
    errSave: "Couldn't save the note. Please try again.",
    errStale: "A newer version was uploaded in the meantime. Refresh the page.",
    errSend: "Couldn't send. Please try again.",
    noteCount: (n) => (n === 1 ? "1 note" : `${n} notes`),
  },
};

export const notesStrings = strings;

// Overall notes first, then by position in the song.
const byPosition = (a: ReviewNote, b: ReviewNote) => (a.time ?? -1) - (b.time ?? -1) || a.createdAt.localeCompare(b.createdAt);

type Props = {
  slug: string;
  version: ReviewVersion;
  revisions: { stage: Stage; used: number; included: number };
  closed: boolean;
  playhead: number;
  lang: Lang;
  onJump: (seconds: number) => void;
  onChanged: () => Promise<void>;
};

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return { ok: true };
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: data.error };
  } catch {
    return { ok: false, error: "network" };
  }
}

export function NotesBoard({ slug, version, revisions, closed, playhead, lang, onJump, onChanged }: Props) {
  const t = strings[lang];
  const base = `/api/review/${encodeURIComponent(slug)}`;
  const [mode, setMode] = useState<"time" | "overall">("time");
  const [text, setText] = useState("");
  const [lockedAt, setLockedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<"add" | "send" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [dialog, setDialog] = useState<"confirm" | "extra" | null>(null);

  const drafts = useMemo(() => version.notes.filter((n) => !n.sent).sort(byPosition), [version.notes]);
  const sentRounds = useMemo(() => {
    const groups = new Map<number, ReviewNote[]>();
    for (const n of version.notes) if (n.sent) groups.set(n.round ?? 0, [...(groups.get(n.round ?? 0) ?? []), n]);
    return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([round, list]) => ({ round, list: list.sort(byPosition) }));
  }, [version.notes]);

  const colors = useMemo(() => colorMap(version.notes), [version.notes]);
  const chipTime = lockedAt ?? playhead;
  const extra = revisions.used >= revisions.included;

  function onType(value: string) {
    setText(value);
    setDone(false);
    // The time sticks to the moment they started typing, so playing on while writing doesn't move it.
    if (!value.trim()) setLockedAt(null);
    else if (lockedAt === null && mode === "time") setLockedAt(playhead);
  }

  async function addNote(event?: FormEvent) {
    event?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy("add");
    setError("");
    const result = await post(`${base}/notes`, { version: version.number, time: mode === "overall" ? null : chipTime, body: text.trim() });
    if (result.ok) {
      setText("");
      setLockedAt(null);
      await onChanged();
    } else setError(result.error === "not_latest_version" ? t.errStale : t.errSave);
    setBusy(null);
  }

  async function sendFeedback() {
    setBusy("send");
    setError("");
    const result = await post(`${base}/feedback`, { version: version.number, confirmExtra: extra });
    setDialog(null);
    if (result.ok) {
      setDone(true);
      await onChanged();
    } else setError(result.error === "not_latest_version" ? t.errStale : t.errSend);
    setBusy(null);
  }

  async function removeDraft(id: string) {
    setError("");
    try {
      const res = await fetch(`${base}/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error();
      await onChanged();
    } catch {
      setError(t.errSave);
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void addNote();
  };

  const noteRow = (n: ReviewNote, canDelete: boolean) => (
    <li key={n.id} className="flex items-start gap-3 rounded-xl border border-border bg-bg/40 px-3.5 py-3">
      {n.time === null ? (
        <span className="mt-0.5 shrink-0 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] font-medium text-ink-dim">{t.overall}</span>
      ) : (
        <button
          type="button"
          onClick={() => onJump(n.time as number)}
          aria-label={t.jump(formatClock(n.time))}
          style={{ color: colors.get(n.id), backgroundColor: `${colors.get(n.id)}26` }}
          className="mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums transition-[filter] hover:brightness-125"
        >
          {formatClock(n.time)}
        </button>
      )}
      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink">{n.body}</p>
      {canDelete && (
        <button
          type="button"
          onClick={() => void removeDraft(n.id)}
          aria-label={t.remove}
          className="mt-0.5 shrink-0 rounded-full p-1.5 text-ink-faint transition-colors hover:bg-white/10 hover:text-ink"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </li>
  );

  return (
    <div>
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{t.title}</h3>

      {closed && <p className="mt-4 text-[14px] leading-relaxed text-ink-dim">{t.closed(revisions.stage)}</p>}

      {!closed && (
      <form onSubmit={addNote} className="mt-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.title}>
          <button
            type="button"
            onClick={() => setMode("time")}
            aria-pressed={mode === "time"}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium tabular-nums transition-colors ${
              mode === "time" ? "border-accent/50 bg-accent/15 text-accent-soft" : "border-border text-ink-dim hover:text-ink"
            }`}
          >
            {mode === "time" && lockedAt !== null && <Lock className="h-3 w-3" aria-label={t.locked} />}
            {t.at(formatClock(chipTime))}
          </button>
          <button
            type="button"
            onClick={() => setMode("overall")}
            aria-pressed={mode === "overall"}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
              mode === "overall" ? "border-accent/50 bg-accent/15 text-accent-soft" : "border-border text-ink-dim hover:text-ink"
            }`}
          >
            {t.overall}
          </button>
          {mode === "time" && lockedAt !== null && (
            <button type="button" onClick={() => setLockedAt(null)} className="text-[12px] text-ink-faint underline-offset-2 hover:text-ink hover:underline">
              {t.useNow}
            </button>
          )}
        </div>
        <textarea
          value={text}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={1000}
          rows={3}
          placeholder={t.placeholder}
          aria-label={t.placeholder}
          className="mt-3 w-full resize-y rounded-xl border border-border bg-bg/60 px-3.5 py-3 text-[14px] leading-relaxed text-ink placeholder:text-ink-faint focus:border-accent/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || busy !== null}
          className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-5 py-2 text-[14px] font-semibold text-ink transition-[background-color,transform] duration-200 hover:bg-white/25 active:scale-[0.97] disabled:opacity-40"
        >
          {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {busy === "add" ? t.adding : t.add}
        </button>
      </form>
      )}

      {error && <p role="alert" className="mt-3 text-[13px] text-red-300">{error}</p>}

      <div className="mt-6 space-y-5">
        {drafts.length === 0 && sentRounds.length === 0 && <p className="text-[14px] text-ink-dim">{t.empty}</p>}
        {drafts.length > 0 && (
          <div>
            <h4 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-dim">{t.drafts} · {drafts.length}</h4>
            <ul className="mt-2.5 space-y-2">{drafts.map((n) => noteRow(n, !closed))}</ul>
          </div>
        )}
        {sentRounds.map((group) => (
          <div key={group.round}>
            <h4 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              <Check className="h-3.5 w-3.5" /> {t.sentRound(group.round)}
            </h4>
            <ul className="mt-2.5 space-y-2 opacity-70">{group.list.map((n) => noteRow(n, false))}</ul>
          </div>
        ))}
      </div>

      {!closed && (
      <>
      <button
        type="button"
        disabled={drafts.length === 0 || busy !== null}
        onClick={() => setDialog(extra ? "extra" : "confirm")}
        className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-2 px-6 py-3 text-[15px] font-semibold text-white transition-transform duration-200 active:scale-[0.98] disabled:opacity-40 sm:w-auto"
      >
        {busy === "send" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {busy === "send" ? t.sending : t.send}
      </button>
      {done && <p role="status" className="mt-3 text-[14px] text-emerald-300">{t.sentOk}</p>}
      <p className="mt-4 text-[12px] leading-relaxed text-ink-faint">{t.policy(Math.min(revisions.used, revisions.included), revisions.included, revisions.stage)}</p>
      </>
      )}

      {dialog === "confirm" && (
        <Modal title={t.confirmTitle(revisions.used + 1, revisions.included)} onClose={() => setDialog(null)}>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">{t.confirmBody}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setDialog(null)} className={modalGhostButton}>{t.cancel}</button>
            <button type="button" onClick={() => void sendFeedback()} autoFocus className={modalPrimaryButton}>{t.confirmYes}</button>
          </div>
        </Modal>
      )}
      {dialog === "extra" && (
        <Modal title={t.extraTitle} onClose={() => setDialog(null)}>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">{t.extraBody}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setDialog(null)} autoFocus className={modalGhostButton}>{t.cancel}</button>
            <button type="button" onClick={() => void sendFeedback()} className={modalPrimaryButton}>{t.extraYes}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Read-only list for older versions.
export function OldNotes({ notes, lang }: { notes: ReviewNote[]; lang: Lang }) {
  const t = strings[lang];
  const sorted = [...notes].sort(byPosition);
  if (!sorted.length) return null;
  return (
    <details className="mt-4 rounded-xl border border-border bg-bg/30 px-4 py-3">
      <summary className="cursor-pointer text-[13px] font-medium text-ink-dim">
        {t.title} · {t.noteCount(sorted.length)}
      </summary>
      <ul className="mt-3 space-y-2">
        {sorted.map((n) => (
          <li key={n.id} className="flex items-start gap-3 text-[13px] leading-relaxed">
            <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink-dim">
              {n.time === null ? t.overall : formatClock(n.time)}
            </span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-ink-dim">{n.body}</span>
            {!n.sent && <span className="shrink-0 text-[11px] text-ink-faint">{lang === "sk" ? "neodoslané" : "not sent"}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
