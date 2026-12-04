import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useT, type Lang } from "../lib/i18n";
import { PageHeader } from "../components/PageHeader";
import { WaveformPlayer } from "../components/WaveformPlayer";
import { versionLabel, type Stage } from "../lib/review-types";

// Listen-only page for friends of the artist (private link, revocable). Player only: no notes,
// no approvals, no downloads, and nothing here counts as "played" for Tymo.

type Listening = {
  project: { artist: string; title: string };
  version: { stage: Stage; stageNumber: number; size: number; peaks: string | null; audioUrl: string } | null;
};

const content: Record<Lang, { kicker: string; empty: string; notFoundTitle: string; notFoundBody: string; error: string; note: string; play: string; pause: string; seek: string }> = {
  sk: {
    kicker: "Len počúvanie",
    empty: "Zatiaľ tu nie je nič na počúvanie.",
    notFoundTitle: "Odkaz nefunguje",
    notFoundBody: "Tento odkaz bol vypnutý alebo je nesprávny. Opýtaj sa toho, kto ti ho poslal.",
    error: "Nepodarilo sa načítať. Skús obnoviť stránku.",
    note: "Toto je nevydaná skladba. Prosím, neposielaj odkaz ďalej.",
    play: "Prehrať",
    pause: "Pozastaviť",
    seek: "Pozícia v skladbe",
  },
  en: {
    kicker: "Listen only",
    empty: "There's nothing to listen to yet.",
    notFoundTitle: "This link doesn't work",
    notFoundBody: "It has been turned off or it's wrong. Ask whoever sent it to you.",
    error: "Couldn't load this page. Try refreshing.",
    note: "This is an unreleased song. Please don't pass the link on.",
    play: "Play",
    pause: "Pause",
    seek: "Position in the song",
  },
};

export function Listen() {
  const { share = "" } = useParams();
  const { lang } = useT();
  const c = content[lang];
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [data, setData] = useState<Listening | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/listen/${encodeURIComponent(share)}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) return setState("missing");
        if (!res.ok) throw new Error();
        setData((await res.json()) as Listening);
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [share]);

  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageHeader width="3xl" />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pb-24 pt-32 sm:px-8">
        {state === "loading" && <Loader2 className="h-6 w-6 animate-spin text-ink-dim" aria-label="Loading" />}
        {state === "error" && <p role="alert" className="text-ink-dim">{c.error}</p>}
        {state === "missing" && (
          <>
            <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{c.notFoundTitle}</h1>
            <p className="mt-5 text-base leading-relaxed text-ink-dim sm:text-lg">{c.notFoundBody}</p>
          </>
        )}
        {state === "ready" && data && (
          <>
            <span className="inline-block rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{c.kicker}</span>
            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight sm:text-5xl">{data.project.title}</h1>
            <p className="mt-2 text-lg text-ink-dim sm:text-xl">{data.project.artist}</p>
            {data.version ? (
              <section className="mt-10 rounded-3xl border border-accent/30 bg-accent/10 p-6 sm:p-8">
                <p className="mb-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{versionLabel(data.version)}</p>
                <WaveformPlayer large src={data.version.audioUrl} peaks={data.version.peaks} size={data.version.size} labels={{ play: c.play, pause: c.pause, seek: c.seek }} />
              </section>
            ) : (
              <p className="mt-10 text-ink-dim">{c.empty}</p>
            )}
            <p className="mt-8 text-[12px] text-ink-faint">{c.note}</p>
          </>
        )}
      </main>
    </div>
  );
}
