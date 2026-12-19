"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, PlusSquare, MoreVertical, X, Smartphone, CheckCircle2 } from "lucide-react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true;
}
function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;
}
function isAndroid() {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

/**
 * Real PWA install control. Shows the browser's install prompt when available;
 * on iOS (and other browsers without the prompt) it shows clear manual steps.
 * No APK link is shown because no verified APK exists.
 */
export function InstallApp({ variant = "nav" }: { variant?: "nav" | "menu" }) {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIOS());
    setAndroid(isAndroid());
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BIPEvent); };
    const onInstalled = () => { setInstalled(true); setDeferred(null); setOpen(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (installed) return null;

  const click = async () => {
    if (deferred) {
      await deferred.prompt();
      try { await deferred.userChoice; } catch { /* ignore */ }
      setDeferred(null);
      return;
    }
    setOpen(true);
  };

  return (
    <>
      {variant === "nav" ? (
        <button type="button" onClick={click} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition hover:bg-light-blue hover:text-primary" title="Install the SMIT BOOTCAMP app">
          <Download className="h-4 w-4" /> <span className="hidden xl:inline">Install App</span>
        </button>
      ) : (
        <button type="button" onClick={click} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-light-blue hover:text-primary">
          <Download className="h-4 w-4" /> Install App
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[150] flex items-end justify-center bg-[#0B1F3A]/45 p-4 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div role="dialog" aria-modal="true" aria-label="Install the SMIT BOOTCAMP app" className="card w-full max-w-md p-6" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile"><Smartphone className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-lg font-extrabold text-primary">Install SMIT BOOTCAMP</h2>
                    <p className="text-xs text-muted">Add the portal to your home screen. It opens like an app.</p>
                  </div>
                </div>
                <button onClick={() => setOpen(false)} aria-label="Close install instructions" className="rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary"><X className="h-4 w-4" /></button>
              </div>

              <div className="mt-5 space-y-3 text-sm">
                {ios ? (
                  <>
                    <p className="flex items-start gap-2.5 text-primary"><Share className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Tap the <strong>Share</strong> button in Safari.</span></p>
                    <p className="flex items-start gap-2.5 text-primary"><PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Scroll and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</span></p>
                  </>
                ) : android ? (
                  <>
                    <p className="flex items-start gap-2.5 text-primary"><MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Open your browser menu (three dots).</span></p>
                    <p className="flex items-start gap-2.5 text-primary"><PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</span></p>
                  </>
                ) : (
                  <>
                    <p className="flex items-start gap-2.5 text-primary"><Download className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Open your browser menu and choose <strong>Install SMIT BOOTCAMP</strong> or <strong>Apps → Install this site as an app</strong>.</span></p>
                  </>
                )}
                <p className="flex items-start gap-2.5 text-xs text-muted"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> <span>This installs the web app (PWA). It is not an Android APK download.</span></p>
              </div>

              <button onClick={() => setOpen(false)} className="btn btn-primary mt-6 w-full">Got it</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
