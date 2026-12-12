import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
import { useT, type Lang } from "../lib/i18n";
import { PageHeader } from "../components/PageHeader";
import { ProjectStatusChip } from "../components/ReviewActions";
import { cn } from "../lib/utils";
import { versionLabel, type Stage, type Status } from "../lib/review-types";

// An artist's own page (secret link): all their songs with a status chip and a way in.

type PortalProject = { title: string; status: Status; url: string; latest: { stage: Stage; stageNumber: number; createdAt: string } | null; isNew: boolean };
type Portal = { artist: { name: string }; projects: PortalProject[] };

const content: Record<Lang, { kicker: string; inProgress: string; finished: string; empty: string; open: string; updated: string; noVersion: string; newMix: string; newMaster: string; notFoundTitle: string; notFoundBody: string; error: string }> = {
  sk: {
    kicker: "Tvoje projekty",
    inProgress: "Rozpracované",
    finished: "Hotové",
    empty: "Zatiaľ tu nie je žiadny projekt.",
    open: "Otvoriť",
    updated: "Aktualizované",
    noVersion: "Zatiaľ bez verzie",
    newMix: "Nový mix",
    newMaster: "Nový master",
    notFoundTitle: "Odkaz sa nenašiel",
    notFoundBody: "Skontroluj, či si skopíroval celý odkaz, alebo sa ozvi Tymovi.",
    error: "Nepodarilo sa načítať. Skús obnoviť stránku.",
  },
  en: {
    kicker: "Your projects",
    inProgress: "In progress",
    finished: "Finished",
    empty: "There are no projects here yet.",
    open: "Open",
    updated: "Updated",
    noVersion: "No version yet",
    newMix: "New mix",
    newMaster: "New master",
    notFoundTitle: "Link not found",
    notFoundBody: "Check that you copied the whole link, or get in touch with Tymo.",
    error: "Couldn't load this page. Try refreshing.",
  },
};

export function ArtistPortal() {
  const { code = "" } = useParams();
  const { lang } = useT();
  const c = content[lang];
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [data, setData] = useState<Portal | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/artist/${encodeURIComponent(code)}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) return setState("missing");
        if (!res.ok) throw new Error();
        setData((await res.json()) as Portal);
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const date = (iso: string) => new Date(iso).toLocaleDateString(lang === "sk" ? "sk-SK" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

  const card = (p: PortalProject) => (
    <li key={p.url} className={cn("flex flex-col rounded-2xl border bg-surface/60 p-5 sm:p-6", p.isNew ? "border-accent/50 shadow-[0_0_28px_-4px_var(--color-accent-glow)]" : "border-border")}>
      <div className="flex flex-wrap items-center gap-2">
        <ProjectStatusChip status={p.status} lang={lang} />
        {p.isNew && (
          <span className="rounded-full border border-accent/70 bg-accent/25 px-2.5 py-0.5 text-[11px] font-bold text-accent-soft shadow-[0_0_14px_var(--color-accent-glow)]">
            {p.latest?.stage === "master" ? c.newMaster : c.newMix}
          </span>
        )}
      </div>
      <h3 className="mt-4 text-xl font-semibold leading-snug">{p.title}</h3>
      <p className="mt-1.5 text-[13px] text-ink-dim">
        {p.latest ? `${versionLabel(p.latest)} · ${c.updated} ${date(p.latest.createdAt)}` : c.noVersion}
      </p>
      <Link
        to={p.url}
        className="mt-6 inline-flex items-center justify-center gap-2 self-start rounded-full bg-accent-2 px-5 py-2.5 text-[14px] font-semibold text-white transition-transform duration-200 active:scale-[0.97]"
      >
        {c.open} <ArrowRight className="h-4 w-4" />
      </Link>
    </li>
  );

  // Songs with a new version you haven't listened to yet come first.
  const open = (data?.projects.filter((p) => p.status !== "finished") ?? []).sort((a, b) => Number(b.isNew) - Number(a.isNew));
  const done = data?.projects.filter((p) => p.status === "finished") ?? [];

  return (
    <div className="min-h-screen bg-bg text-ink">
      <PageHeader width="5xl" />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl px-5 pb-24 pt-32 sm:px-8 lg:px-12">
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
            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">{data.artist.name}</h1>
            {data.projects.length === 0 && <p className="mt-10 text-ink-dim">{c.empty}</p>}
            {open.length > 0 && (
              <section className="mt-10" aria-label={c.inProgress}>
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent-soft">{c.inProgress}</h2>
                <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{open.map(card)}</ul>
              </section>
            )}
            {done.length > 0 && (
              <section className="mt-12" aria-label={c.finished}>
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-dim">{c.finished}</h2>
                <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{done.map(card)}</ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
