import { Link } from "react-router-dom";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";
import { LogoMark } from "./LogoMark";

// The header lines up with the page below it: narrow for text pages, wide for the review tools.
const WIDTHS = {
  "3xl": "max-w-3xl px-5 sm:px-8",
  "5xl": "max-w-5xl px-5 sm:px-8 lg:px-12",
  "6xl": "max-w-6xl px-5 sm:px-8 lg:px-12",
} as const;

export function PageHeader({ width = "3xl" }: { width?: keyof typeof WIDTHS }) {
  const { lang, setLang } = useT();

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-bg/70 backdrop-blur-xl">
      <nav className={cn("mx-auto flex h-16 items-center justify-between", WIDTHS[width])}>
        <Link to="/" className="flex items-center gap-3 font-display text-[15px] font-semibold tracking-tight text-ink">
          <LogoMark className="h-10 w-10 text-ink" />
          Tymo's <span className="text-accent-soft">Studio</span>
        </Link>

        <div className="flex items-center rounded-full border border-border bg-surface-2/60 p-0.5 text-[11px] font-semibold">
          {(["sk", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className={cn(
                "rounded-full px-2.5 py-1 uppercase transition-colors duration-200",
                lang === l ? "bg-accent-2 text-white" : "text-ink-faint hover:text-ink-dim"
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </nav>
    </header>
  );
}
