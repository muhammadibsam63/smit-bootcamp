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

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => { navigator.serviceWorker.register("/sw.js").catch(() => { /* PWA support is optional */ }); };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return <ThemeCtx.Provider value={{ theme, toggle: () => {} }}><ToastProvider><AuthProvider>{children}</AuthProvider></ToastProvider></ThemeCtx.Provider>;
}
