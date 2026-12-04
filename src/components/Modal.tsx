import { useEffect, useRef, type ReactNode } from "react";

// Native <dialog>: the browser handles focus trapping, Escape and the backdrop for us.
// The caller mounts it to open it and unmounts it (in onClose) to close it.
export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && ref.current?.close()}
      aria-labelledby="modal-title"
      className={`m-auto ${wide ? "w-[min(94vw,42rem)]" : "w-[min(92vw,28rem)]"} rounded-2xl border border-border-strong bg-surface p-0 text-ink backdrop:bg-black/70 backdrop:backdrop-blur-sm`}
    >
      <div className="p-6 sm:p-7">
        <h2 id="modal-title" className="text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export const modalGhostButton =
  "rounded-full border border-border px-5 py-2.5 text-[14px] font-medium text-ink transition-colors duration-200 hover:border-accent/40 hover:text-accent-soft";
export const modalPrimaryButton =
  "inline-flex items-center gap-2 rounded-full bg-accent-2 px-5 py-2.5 text-[14px] font-semibold text-white transition-transform duration-200 active:scale-[0.97] disabled:opacity-60";
