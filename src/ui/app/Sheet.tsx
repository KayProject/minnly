"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import "./app.css";

/** A panel that rises from the bottom on phones and sits centred on wider screens. Closes on Escape, the backdrop or the X in its top right corner. */
export function Sheet({ open, onClose, title, children, hideTitle = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; hideTitle?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="ap-sheet"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ap-sheet-in">
        <span className="ap-sheet-grip" aria-hidden="true" />
        <button type="button" className="ap-sheet-x" aria-label="Close" onClick={onClose}>
          {/* Remix Icon. */}
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 10.586l4.95-4.95 1.414 1.414-4.95 4.95 4.95 4.95-1.414 1.414-4.95-4.95-4.95 4.95-1.414-1.414 4.95-4.95-4.95-4.95L7.05 5.636z" /></svg>
        </button>
        {!hideTitle && <h2 className="ap-sheet-title">{title}</h2>}
        <div className="ap-sheet-body">{children}</div>
      </div>
    </dialog>
  );
}

/** A quiet "Show details" link that opens its text in a sheet. */
export function Details({ children, label = "Show details", title = "Details" }: { children: ReactNode; label?: string; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ap-more" aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>{children}</Sheet>
    </>
  );
}
