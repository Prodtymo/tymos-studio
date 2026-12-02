import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useT, type Lang } from "../lib/i18n";
import { PageHeader } from "../components/PageHeader";

// Client-facing review page (private link, no login).
// Step 1: latest version on top + history below, plain players.
// Step 2 (next): waveform with timestamped comments.

type Version = { number: number; note: string; size: number; createdAt: string; audioUrl: string };
type Review = { project: { artist: string; title: string }; versions: Version[] };

const content: Record<Lang, { kicker: string; current: string; history: string; noVersions: string; notFoundTitle: string; notFoundBody: string; error: string; noNote: string }> = {
  sk: {
    kicker: "Kontrola mixu",
    current: "Aktuálna verzia",
    history: "Staršie verzie",
    noVersions: "Zatiaľ tu nie je nahraná žiadna verzia. Pozri sa sem čoskoro.",
    notFoundTitle: "Odkaz sa nenašiel",
    notFoundBody: "Skontroluj, či si skopíroval celý odkaz, alebo sa ozvi Tymovi.",
    error: "Nepodarilo sa načítať. Skús obnoviť stránku.",
    noNote: "Bez poznámky",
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
  },
};

export function Review() {
  const { slug = "" } = useParams();
  const { lang } = useT();
  const c = content[lang];
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [review, setReview] = useState<Review | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/review/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (res.status === 404) return cancelled || setState("missing");
        if (!res.ok) throw new Error();
        const data = (await res.json()) as Review;
        if (!cancelled) {
          setReview(data);
          setState("ready");
        }
      })
      .catch(() => cancelled || setState("error"));
    return () => { cancelled = true; };
  }, [slug]);

  const date = (iso: string) =>
    new Date(iso).toLocaleString(lang === "sk" ? "sk-SK" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const [latest, ...older] = review?.versions ?? [];

  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-5 pb-24 pt-32 sm:px-8">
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
            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight sm:text-5xl">{review.project.title}</h1>
            <p className="mt-2 text-lg text-ink-dim">{review.project.artist}</p>

            {!latest && <p className="mt-10 text-ink-dim">{c.noVersions}</p>}

            {latest && (
              <section className="mt-10 rounded-2xl border border-accent/30 bg-accent/10 p-6" aria-labelledby="current-heading">
                <h2 id="current-heading" className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{c.current}</h2>
                <p className="mt-3 text-2xl font-semibold">v{latest.number}</p>
                <p className="mt-1 text-[12px] text-ink-dim">{date(latest.createdAt)}</p>
                {latest.note && <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">{latest.note}</p>}
                <audio controls preload="metadata" src={latest.audioUrl} className="mt-5 w-full" />
              </section>
            )}

            {older.length > 0 && (
              <section className="mt-12" aria-labelledby="history-heading">
                <h2 id="history-heading" className="text-lg font-semibold">{c.history}</h2>
                <ol className="mt-4 space-y-4">
                  {older.map((v) => (
                    <li key={v.number} className="rounded-2xl border border-border bg-surface/60 p-5">
                      <div className="flex items-baseline gap-3">
                        <span className="font-semibold">v{v.number}</span>
                        <span className="text-[12px] text-ink-faint">{date(v.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-dim">{v.note || c.noNote}</p>
                      <audio controls preload="none" src={v.audioUrl} className="mt-3 w-full" />
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
