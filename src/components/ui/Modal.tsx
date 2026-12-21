"use client";
import { X } from "@/components/icons";
import { ReactNode, useEffect } from "react";
export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; if (open) document.addEventListener("keydown", onKey); return () => document.removeEventListener("keydown", onKey); }, [open, onClose]);
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}><div role="dialog" aria-modal="true" aria-label={title} className="card w-full max-w-lg max-h-[90vh] overflow-auto p-6" onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-between mb-4"><h2 className="text-xl font-semibold text-primary">{title}</h2><button onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button></div>{children}</div></div>;
}