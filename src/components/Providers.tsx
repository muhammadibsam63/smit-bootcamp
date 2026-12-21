"use client";
import { useEffect, useState } from "react";
import { createContext, useContext } from "react";
import { AuthProvider } from "@/components/AuthContext";
import { ToastProvider } from "@/components/ui/Toast";

type Theme = "light" | "dark";
const ThemeCtx = createContext<{ theme: Theme; toggle: () => void }>({ theme: "light", toggle: () => {} });
export function useTheme() { return useContext(ThemeCtx); }

export function Providers({ children }: { children: React.ReactNode }) {
  // Dark mode removed: the app always uses the light brand theme.
  const [theme] = useState<Theme>("light");

  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let reg: ServiceWorkerRegistration | undefined;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((r) => {
        reg = r;
        r.update().catch(() => undefined);
        r.addEventListener("updatefound", () => {
          const worker = r.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            // New version installed while an old one controls the page: offer a refresh.
            if (worker.state === "installed" && navigator.serviceWorker.controller) setUpdateReady(true);
          });
        });
      }).catch(() => { /* PWA support is optional */ });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    const onVisible = () => { if (document.visibilityState === "visible") reg?.update().catch(() => undefined); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("load", register); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  return <ThemeCtx.Provider value={{ theme, toggle: () => {} }}><ToastProvider><AuthProvider>{children}
    {updateReady && (
      <div role="status" className="fixed bottom-4 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-3 rounded-full bg-[#075443] py-2 pl-5 pr-2 text-sm font-semibold text-white shadow-xl">
        <span>New version available</span>
        <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-[#E5B94F] px-4 py-1.5 font-bold text-[#26342F]">Refresh</button>
        <button type="button" aria-label="Dismiss" onClick={() => setUpdateReady(false)} className="px-2 text-white/80">✕</button>
      </div>
    )}
  </AuthProvider></ToastProvider></ThemeCtx.Provider>;
}
