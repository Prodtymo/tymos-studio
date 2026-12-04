import { useState, type FormEvent } from "react";
import { BadgeCheck, Check, Copy, Loader2, Share2 } from "lucide-react";
import type { Lang } from "../lib/i18n";
import { versionLabel, type Approval, type ReviewVersion, type Stage, type Status } from "../lib/review-types";
import { Modal, modalGhostButton, modalPrimaryButton } from "./Modal";

type S = {
  statuses: Record<Status, string>;
  approveMix: string;
  approveMaster: string;
  approveTitle: (label: string) => string;
  mixBody: string;
  masterBody: string;
  nameLabel: string;
  unsent: string;
  confirm: string;
  cancel: string;
  approving: string;
  errName: string;
  errStale: string;
  errApprove: string;
  approvedMix: (by: string, date: string) => string;
  approvedMaster: (by: string, date: string) => string;
  share: string;
  shareTitle: string;
  shareWarning: string;
  shareBody: string;
  create: string;
  creating: string;
  copy: string;
  copied: string;
  turnOff: string;
  turnedOff: string;
  close: string;
  errShare: string;
};

const strings: Record<Lang, S> = {
  sk: {
    statuses: { mixing: "Mixuje sa", mastering: "Masteruje sa", finished: "Hotovo" },
    approveMix: "Schváliť tento mix",
    approveMaster: "Schváliť finálny master",
    approveTitle: (label) => `Schváliť ${label}?`,
    mixBody: "Tymovi tým dáš vedieť, že tento mix je finálny a môže ho začať masterovať. Tu sa to už nedá vrátiť späť, takže ak si nie si istý, radšej pošli spätnú väzbu.",
    masterBody: "Tymovi tým dáš vedieť, že master je finálny. Po zaplatení ti pošle finálny WAV v plnej kvalite. Tu sa to už nedá vrátiť späť.",
    nameLabel: "Tvoje meno (potvrdenie)",
    unsent: "Máš poznámky, ktoré si ešte neodoslal. Po schválení sa neodošlú. Ak sú dôležité, najprv ich odošli.",
    confirm: "Schváliť",
    cancel: "Zrušiť",
    approving: "Schvaľujem…",
    errName: "Napíš svoje meno.",
    errStale: "Medzitým bola nahraná novšia verzia. Obnov stránku.",
    errApprove: "Nepodarilo sa schváliť. Skús to znova.",
    approvedMix: (by, date) => `Mix schválil ${by} · ${date}`,
    approvedMaster: (by, date) => `Finálny master schválil ${by} · ${date}`,
    share: "Zdieľať",
    shareTitle: "Zdieľať s kamarátmi",
    shareWarning: "Každý, kto má tento odkaz, počuje tvoju nevydanú skladbu. Pošli ho len ľuďom, ktorým dôveruješ.",
    shareBody: "Kamaráti môžu len počúvať aktuálnu verziu. Nevidia poznámky, nemôžu nič schváliť ani sťahovať. Odkaz môžeš kedykoľvek vypnúť.",
    create: "Vytvoriť odkaz",
    creating: "Vytváram…",
    copy: "Kopírovať odkaz",
    copied: "Skopírované",
    turnOff: "Vypnúť odkaz",
    turnedOff: "Odkaz je vypnutý. Teraz už nefunguje.",
    close: "Zavrieť",
    errShare: "Nepodarilo sa. Skús to znova.",
  },
  en: {
    statuses: { mixing: "Mixing", mastering: "Mastering", finished: "Finished" },
    approveMix: "Approve this mix",
    approveMaster: "Approve the final master",
    approveTitle: (label) => `Approve ${label}?`,
    mixBody: "This tells Tymo this mix is final and he can start mastering it. It can't be undone here, so if you're not sure, send feedback instead.",
    masterBody: "This tells Tymo the master is final. Once it's paid he'll send you the full-quality WAV. It can't be undone here.",
    nameLabel: "Your name (to confirm)",
    unsent: "You have notes that haven't been sent. They won't be sent if you approve. If they matter, send them first.",
    confirm: "Approve",
    cancel: "Cancel",
    approving: "Approving…",
    errName: "Please type your name.",
    errStale: "A newer version was uploaded in the meantime. Refresh the page.",
    errApprove: "Couldn't approve. Please try again.",
    approvedMix: (by, date) => `Mix approved by ${by} · ${date}`,
    approvedMaster: (by, date) => `Final master approved by ${by} · ${date}`,
    share: "Share",
    shareTitle: "Share with friends",
    shareWarning: "Anyone who has this link can hear your unreleased song. Only send it to people you trust.",
    shareBody: "Friends can only listen to the current version. They can't see notes, approve anything or download. You can turn the link off any time.",
    create: "Create link",
    creating: "Creating…",
    copy: "Copy link",
    copied: "Copied",
    turnOff: "Turn off link",
    turnedOff: "The link is turned off. It doesn't work any more.",
    close: "Close",
    errShare: "Something went wrong. Please try again.",
  },
};

export const actionStrings = strings;

const statusStyle: Record<Status, string> = {
  mixing: "border-accent/40 bg-accent/15 text-accent-soft",
  mastering: "border-amber-400/40 bg-amber-400/10 text-amber-300",
  finished: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
};

export function ProjectStatusChip({ status, lang }: { status: Status; lang: Lang }) {
  return (
    <span className={`inline-block rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${statusStyle[status] ?? statusStyle.mixing}`}>
      {strings[lang].statuses[status] ?? status}
    </span>
  );
}

async function request(url: string, method: "POST" | "DELETE", body?: unknown): Promise<{ ok: boolean; error?: string; data?: { url?: string } }> {
  try {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = (await res.json().catch(() => ({}))) as { error?: string; url?: string };
    return { ok: res.ok, error: data.error, data };
  } catch {
    return { ok: false, error: "network" };
  }
}

// "Approve this mix" / "Approve the final master", with a typed name as the confirmation. No undo.
export function ApproveButton({
  slug,
  version,
  artist,
  hasUnsent,
  lang,
  onDone,
}: {
  slug: string;
  version: ReviewVersion;
  artist: string;
  hasUnsent: boolean;
  lang: Lang;
  onDone: () => Promise<void>;
}) {
  const t = strings[lang];
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(artist);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stage: Stage = version.stage;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError(t.errName);
    setBusy(true);
    setError("");
    const result = await request(`/api/review/${encodeURIComponent(slug)}/approve`, "POST", { version: version.number, stage, name: name.trim() });
    if (result.ok) {
      setOpen(false);
      await onDone();
    } else setError(result.error === "not_latest_version" ? t.errStale : result.error === "name_required" ? t.errName : t.errApprove);
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500/90 px-6 py-3 text-[15px] font-semibold text-white transition-transform duration-200 hover:bg-emerald-500 active:scale-[0.98] sm:w-auto"
      >
        <BadgeCheck className="h-5 w-5" /> {stage === "master" ? t.approveMaster : t.approveMix}
      </button>
      {open && (
        <Modal title={t.approveTitle(versionLabel(version))} onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-dim">{stage === "master" ? t.masterBody : t.mixBody}</p>
            {hasUnsent && <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-amber-200">{t.unsent}</p>}
            <label htmlFor="approve-name" className="mt-5 block text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-dim">{t.nameLabel}</label>
            <input
              id="approve-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoComplete="name"
              className="mt-1.5 w-full rounded-xl border border-border bg-bg/60 px-4 py-3 text-[15px] text-ink focus:border-accent/60 focus:outline-none"
            />
            {error && <p role="alert" className="mt-3 text-[13px] text-red-300">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => setOpen(false)} className={modalGhostButton}>{t.cancel}</button>
              <button type="submit" disabled={busy} className={modalPrimaryButton}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? t.approving : t.confirm}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export function ApprovalNote({ stage, approval, lang }: { stage: Stage; approval: NonNullable<Approval>; lang: Lang }) {
  const t = strings[lang];
  const date = new Date(approval.at).toLocaleDateString(lang === "sk" ? "sk-SK" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-[14px] font-medium text-emerald-300">
      <BadgeCheck className="h-4 w-4 shrink-0" /> {stage === "master" ? t.approvedMaster(approval.by, date) : t.approvedMix(approval.by, date)}
    </p>
  );
}

// The artist's way to let friends hear the song: a visible button, a warning, a revocable link.
export function ShareButton({ slug, existing, lang, onChanged }: { slug: string; existing: string | null; lang: Lang; onChanged: () => Promise<void> }) {
  const t = strings[lang];
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<string | null>(existing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [off, setOff] = useState(false);
  const base = `/api/review/${encodeURIComponent(slug)}/share`;
  const link = path ? `${window.location.origin}${path}` : "";

  function openDialog() {
    setPath(existing);
    setOff(false);
    setError("");
    setOpen(true);
  }

  async function create() {
    setBusy(true);
    setError("");
    const result = await request(base, "POST");
    if (result.ok && result.data?.url) {
      setPath(result.data.url);
      setOff(false);
      await onChanged();
    } else setError(t.errShare);
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setError("");
    const result = await request(base, "DELETE");
    if (result.ok) {
      setPath(null);
      setOff(true);
      await onChanged();
    } else setError(t.errShare);
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt(t.copy, link);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-[13px] font-medium text-ink transition-colors duration-200 hover:border-accent/50 hover:text-accent-soft"
      >
        <Share2 className="h-4 w-4" /> {t.share}
      </button>
      {open && (
        <Modal title={t.shareTitle} onClose={() => setOpen(false)}>
          <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-[14px] leading-relaxed text-amber-200">{t.shareWarning}</p>
          <p className="mt-3 text-[14px] leading-relaxed text-ink-dim">{t.shareBody}</p>
          {path ? (
            <div className="mt-5">
              <input
                readOnly
                value={link}
                aria-label={t.shareTitle}
                onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-xl border border-border bg-bg/60 px-3.5 py-3 text-[13px] text-ink-dim focus:border-accent/60 focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void copy()} className={modalPrimaryButton}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? t.copied : t.copy}
                </button>
                <button type="button" onClick={() => void turnOff()} disabled={busy} className="text-[13px] text-ink-dim underline underline-offset-2 hover:text-red-300 disabled:opacity-50">
                  {t.turnOff}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5">
              {off && <p role="status" className="mb-3 text-[14px] text-emerald-300">{t.turnedOff}</p>}
              <button type="button" onClick={() => void create()} disabled={busy} className={modalPrimaryButton}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} {busy ? t.creating : t.create}
              </button>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-[13px] text-red-300">{error}</p>}
          <div className="mt-6 flex justify-end">
            <button type="button" onClick={() => setOpen(false)} className={modalGhostButton}>{t.close}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
