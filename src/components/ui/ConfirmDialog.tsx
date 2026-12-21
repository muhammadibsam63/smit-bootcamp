"use client";
import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Loader2, X } from "@/components/icons";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  /** When set, the user must type this exact text to unlock the confirm button. */
  requireText?: string;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  requireText,
  children,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) { setTyped(""); setError(""); setBusy(false); }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const toneBtn = tone === "danger" ? "bg-[#DC4545] text-white hover:brightness-105" : tone === "warning" ? "bg-[#F5C45E] text-[#075B49] hover:brightness-105" : "btn-primary";
  const toneIcon = tone === "danger" ? "bg-[#DC4545]/12 text-[#DC4545]" : tone === "warning" ? "bg-[#F5C45E]/18 text-[#96600F]" : "bg-light-blue text-royal";
  const locked = !!requireText && typed.trim() !== requireText.trim();

  const submit = async () => {
    if (locked || busy) return;
    setBusy(true); setError("");
    try {
      await onConfirm();
      setBusy(false);
      onClose();
    } catch (e: any) {
      setError(e?.message || "Something went wrong. Please try again.");
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <motion.div className="absolute inset-0 bg-[#075B49]/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { if (!busy) onClose(); }} />
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <button onClick={() => { if (!busy) onClose(); }} className="absolute right-4 top-4 rounded-lg p-1.5 text-muted transition hover:bg-light-blue hover:text-primary" aria-label="Close dialog" disabled={busy}>
              <X className="h-4 w-4" />
            </button>
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneIcon}`}>
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h2 id="confirm-title" className="mt-4 font-display text-lg font-extrabold text-primary">{title}</h2>
            {description && <div className="mt-2 text-sm leading-relaxed text-muted">{description}</div>}
            {children}
            {requireText && (
              <div className="mt-4">
                <label className="label" htmlFor="confirm-text">Type <span className="font-mono text-primary">{requireText}</span> to confirm</label>
                <input id="confirm-text" className="input" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} />
              </div>
            )}
            {error && <p role="alert" className="mt-3 rounded-xl bg-[#DC4545]/10 px-3 py-2 text-sm text-[#B42323]">{error}</p>}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>{cancelLabel}</button>
              <button type="button" className={`btn ${toneBtn}`} onClick={submit} disabled={busy || locked}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? "Working…" : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
