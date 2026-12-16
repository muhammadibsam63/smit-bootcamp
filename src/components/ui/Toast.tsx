"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export type ToastType = "success" | "error" | "info";
export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

interface ToastCtx {
  toast: (t: Omit<ToastItem, "id">) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const Ctx = createContext<ToastCtx | null>(null);

export function useToast(): ToastCtx {
  const c = useContext(Ctx);
  if (!c) {
    // Fallback no-op to avoid crashes outside provider
    return {
      toast: () => {},
      success: () => {},
      error: () => {},
      info: () => {},
    };
  }
  return c;
}

const icons: Record<ToastType, any> = { success: CheckCircle2, error: AlertCircle, info: Info };
const tones: Record<ToastType, string> = {
  success: "border-[#26896a]/30 bg-[#26896a]/10 text-[#1f755b]",
  error: "border-[#c94747]/30 bg-[#c94747]/10 text-[#a83a3a]",
  info: "border-royal/30 bg-light-blue text-royal-dark",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const remove = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((t: Omit<ToastItem, "id">) => {
    const id = Math.random().toString(36).slice(2);
    const duration = t.duration ?? 4000;
    setItems((prev) => [...prev, { ...t, id }]);
    if (duration > 0) setTimeout(() => remove(id), duration);
  }, [remove]);

  const success = useCallback((message: string, title?: string) => toast({ type: "success", message, title }), [toast]);
  const error = useCallback((message: string, title?: string) => toast({ type: "error", message, title }), [toast]);
  const info = useCallback((message: string, title?: string) => toast({ type: "info", message, title }), [toast]);

  return (
    <Ctx.Provider value={{ toast, success, error, info }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = icons[t.type];
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, x: 40, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-lg backdrop-blur ${tones[t.type]}`}
                role={t.type === "error" ? "alert" : "status"}
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  {t.title && <p className="text-sm font-bold">{t.title}</p>}
                  <p className="text-sm leading-snug">{t.message}</p>
                </div>
                <button
                  onClick={() => remove(t.id)}
                  className="shrink-0 rounded-lg p-1 opacity-70 transition hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
