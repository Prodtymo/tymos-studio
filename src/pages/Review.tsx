import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Download, Loader2 } from "lucide-react";
import { useT, type Lang } from "../lib/i18n";
import { PageHeader } from "../components/PageHeader";
import { WaveformPlayer, type PlayerHandle } from "../components/WaveformPlayer";
import { Modal, modalGhostButton, modalPrimaryButton } from "../components/Modal";
import { NotesBoard, OldNotes } from "../components/NotesBoard";
import { noteMarkers } from "../lib/note-colors";
import { ApprovalNote, ApproveButton, ProjectStatusChip, ShareButton } from "../components/ReviewActions";
import { versionLabel, type Review as ReviewData, type ReviewVersion as Version } from "../lib/review-types";

// Client-facing review page (private link, no login).
// Slice 1: wide layout, waveform player, download with a heads-up popup.
// Slice 2: notes pinned to the song (or overall), Send feedback with revision counting.
// Slice 3: mix/master stages, status chip, approvals, listen-only share link for friends.

type Content = {
  kicker: string;
  current: string;
  history: string;
  noVersions: string;
  notFoundTitle: string;
  notFoundBody: string;
  error: string;
  noNote: string;
  play: string;
  pause: string;
  seek: string;
  download: string;
  dlTitle: string;
  dlBody: (format: string) => string;
  dlConfirm: string;
  dlCancel: string;
  tracking: string;
};

const content: Record<Lang, Content> = {
  sk: {
    kicker: "Kontrola mixu",
    current: "Aktuálna verzia",
    history: "Staršie verzie",
    noVersions: "Zatiaľ tu nie je nahraná žiadna verzia. Pozri sa sem čoskoro.",
    notFoundTitle: "Odkaz sa nenašiel",
    notFoundBody: "Skontroluj, či si skopíroval celý odkaz, alebo sa ozvi Tymovi.",
    error: "Nepodarilo sa načítať. Skús obnoviť stránku.",
    noNote: "Bez poznámky",
    play: "Prehrať",
    pause: "Pozastaviť",
    seek: "Pozícia v skladbe",
    download: "Stiahnuť",
    dlTitle: "Stiahnuť kontrolnú kópiu",
    dlBody: (format) => `Toto je kontrolná kópia na počúvanie (${format.toUpperCase()}). Finálny WAV v plnej kvalite ti pošlem, keď bude všetko hotové a zaplatené.`,
    dlConfirm: "Stiahnuť",
    dlCancel: "Zrušiť",
    tracking: "Tymo vidí, či si jednotlivé verzie prehral alebo stiahol.",
  },
  en: {
    kicker: "Mix review",
    current: "Current version",
    history: "Earlier versions",
    noVersions: "No version has been uploaded yet. Check back soon.",
    notFoundTitle: "Link not found",
    notFoundBody: "Check that you copied the whole link, or get in touch with Tymo.",
    error: "Couldn't load this page. Try refreshing.",
    noNote: "No note",
    play: "Play",
    pause: "Pause",
    seek: "Position in the song",
    download: "Download",
    dlTitle: "Download review copy",
    dlBody: (format) => `This is a review copy (${format.toUpperCase()}) for listening. I'll send you the final full-quality WAV once everything is finished and paid.`,
    dlConfirm: "Download",
    dlCancel: "Cancel",
    tracking: "Tymo can see whether you've played or downloaded each version.",
  },
};

function DownloadDialog({ version, c, onClose }: { version: Version; c: Content; onClose: () => void }) {
  function confirm() {
    // The server answers with "attachment", so the browser saves the file and stays on this page.
    const link = document.createElement("a");
    link.href = version.downloadUrl;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    onClose();
  }

  return (
    <Modal title={c.dlTitle} onClose={onClose}>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">{c.dlBody(version.format)}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onClose} className={modalGhostButton}>{c.dlCancel}</button>
        <button type="button" onClick={confirm} autoFocus className={modalPrimaryButton}>
          <Download className="h-4 w-4" /> {c.dlConfirm}
        </button>
      </div>
    </Modal>
  );
}

export function Review() {
  const { slug = "" } = useParams();
  const { lang } = useT();
  const c = content[lang];
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [review, setReview] = useState<ReviewData | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const playerRef = useRef<PlayerHandle>(null);
  const [pending, setPending] = useState<Version | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/review/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (res.status === 404) return setState("missing");
      if (!res.ok) throw new Error();
      setReview((await res.json()) as ReviewData);
      setState("ready");
    } catch {
      setState((current) => (current === "ready" ? current : "error"));
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const date = (iso: string) =>
    new Date(iso).toLocaleString(lang === "sk" ? "sk-SK" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // Tells Tymo's admin page "played" once a version has had a few seconds of real playback.
  const reportListened = (version: number) => () => {
    fetch(`/api/review/${encodeURIComponent(slug)}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version, kind: "play" }),
      keepalive: true,
    }).catch(() => {});
  };

  const labels = { play: c.play, pause: c.pause, seek: c.seek };
  const downloadButton = (version: Version) => (
    <button
      type="button"
      onClick={() => setPending(version)}
      className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-[13px] font-medium text-ink transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
    >
      <Download className="h-4 w-4" /> {c.download}
    </button>
  );

  const [latest, ...older] = review?.versions ?? [];

  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageHeader width="6xl" />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-5 pb-24 pt-32 sm:px-8 lg:px-12">
        {state === "loading" && <Loader2 className="h-6 w-6 animate-spin text-ink-dim" aria-label="Loading" />}
        {state === "error" && <p role="alert" className="text-ink-dim">{c.error}</p>}
        {state === "missing" && (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{c.notFoundTitle}</h1>
            <p className="mt-5 text-base leading-relaxed text-ink-dim sm:text-lg">{c.notFoundBody}</p>
          </>
        )}
        {state === "ready" && review && (
          <>
            <span className="inline-block rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{c.kicker}</span>
            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{review.project.title}</h1>
            <p className="mt-2 text-lg text-ink-dim sm:text-xl">{review.project.artist}</p>
            <p className="mt-4"><ProjectStatusChip status={review.project.status} lang={lang} /></p>

            {!latest && <p className="mt-10 text-ink-dim">{c.noVersions}</p>}

            {latest && (
              <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_27rem]">
                <section className="rounded-3xl border border-accent/30 bg-accent/10 p-6 sm:p-10" aria-labelledby="current-heading">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 id="current-heading" className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{c.current}</h2>
                      <p className="mt-3 text-3xl font-semibold sm:text-4xl">{versionLabel(latest)}</p>
                      <p className="mt-1 text-[13px] text-ink-dim">{date(latest.createdAt)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ShareButton slug={slug} existing={review.share?.url ?? null} lang={lang} onChanged={load} />
                      {downloadButton(latest)}
                    </div>
                  </div>
                  {latest.note && <p className="mt-4 max-w-3xl text-base leading-relaxed text-ink-dim sm:text-lg">{latest.note}</p>}
                  <div className="mt-8">
                    <WaveformPlayer
                      key={latest.number}
                      ref={playerRef}
                      large
                      src={latest.audioUrl}
                      peaks={latest.peaks}
                      size={latest.size}
                      labels={labels}
                      markers={noteMarkers(latest.notes)}
                      onTick={(tick) => setPlayhead(tick.time)}
                      onListened={reportListened(latest.number)}
                    />
                  </div>
                  <div className="mt-8">
                    {review.stageApproved && review.approvals[latest.stage] ? (
                      <ApprovalNote stage={latest.stage} approval={review.approvals[latest.stage] as NonNullable<typeof review.approvals.mix>} lang={lang} />
                    ) : (
                      <ApproveButton slug={slug} version={latest} artist={review.project.artist} hasUnsent={latest.notes.some((n) => !n.sent)} lang={lang} onDone={load} />
                    )}
                  </div>
                </section>
                <section className="rounded-3xl border border-border bg-surface/60 p-6 sm:p-7" aria-label="Notes">
                  <NotesBoard
                    key={latest.number}
                    slug={slug}
                    version={latest}
                    revisions={review.revisions}
                    closed={review.stageApproved}
                    playhead={playhead}
                    lang={lang}
                    onJump={(seconds) => playerRef.current?.seek(seconds, true)}
                    onChanged={load}
                  />
                </section>
              </div>
            )}

            {older.length > 0 && (
              <section className="mt-14" aria-labelledby="history-heading">
                <h2 id="history-heading" className="text-xl font-semibold">{c.history}</h2>
                <ol className="mt-5 grid gap-5 lg:grid-cols-2">
                  {older.map((v) => (
                    <li key={v.number} className="rounded-2xl border border-border bg-surface/60 p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-baseline gap-3">
                          <span className="text-lg font-semibold">{versionLabel(v)}</span>
                          <span className="text-[12px] text-ink-faint">{date(v.createdAt)}</span>
                        </div>
                        {downloadButton(v)}
                      </div>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-dim">{v.note || c.noNote}</p>
                      <div className="mt-5">
                        <WaveformPlayer src={v.audioUrl} peaks={v.peaks} size={v.size} labels={labels} onListened={reportListened(v.number)} />
                      </div>
                      <OldNotes notes={v.notes} lang={lang} />
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <p className="mt-14 text-[12px] text-ink-faint">{c.tracking}</p>
          </>
        )}
      </main>
      {pending && <DownloadDialog version={pending} c={c} onClose={() => setPending(null)} />}
    </div>
  );
}
