"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, PlusSquare, MoreVertical, X, Smartphone, CheckCircle2, ChevronLeft } from "@/components/icons";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const APK_URL = "/downloads/smit-bootcamp-android.apk";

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
 * Install control with two separate options:
 * 1. Download the real Android APK.
 * 2. Install as a PWA (browser prompt on Android/desktop, manual steps on iOS and unsupported browsers).
 */
export function InstallApp({ variant = "nav" }: { variant?: "nav" | "menu" | "cta" | "footer" }) {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);
  const [pwaSteps, setPwaSteps] = useState(false);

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

  const close = () => { setOpen(false); setPwaSteps(false); };

  const installPwa = async () => {
    if (deferred) {
      try { await deferred.prompt(); await deferred.userChoice; } catch { /* prompt unavailable; fall through to manual steps */ setDeferred(null); setPwaSteps(true); setOpen(true); return; }
      setDeferred(null);
      close();
      return;
    }
    setPwaSteps(true);
    setOpen(true);
  };

  return (
    <>
      {variant === "nav" ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted transition hover:bg-light-blue hover:text-primary" title="Install or download the SMIT BOOTCAMP app">
          <Download className="h-4 w-4" /> <span className="hidden xl:inline">Install App</span>
        </button>
      ) : variant === "footer" ? (
        <button type="button" onClick={installPwa} className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#087A60] px-4 py-3 text-center text-sm font-bold leading-snug text-white shadow-[0_14px_28px_-14px_rgba(8,122,96,0.9)] transition hover:bg-[#126B50] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2D58A] active:translate-y-px">
          <Smartphone className="h-4.5 w-4.5 shrink-0" /> Install Web App (PWA)
        </button>
      ) : variant === "cta" ? (
        <button type="button" onClick={() => setOpen(true)} className="btn btn-outline-light btn-lg">
          <Smartphone className="h-4 w-4" /> Install Web App (PWA)
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white">
          <Download className="h-4 w-4" /> Get the App
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[150] flex items-end justify-center bg-[#075443]/50 p-4 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div role="dialog" aria-modal="true" aria-label="Get the SMIT BOOTCAMP app" className="card w-full max-w-md p-6" initial={{ y: 24, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="icon-tile"><Smartphone className="h-5 w-5" /></span>
                  <div>
                    <h2 className="text-lg font-extrabold text-primary">Get SMIT BOOTCAMP</h2>
                    <p className="text-xs text-muted">Install the Android app, or use it as an installed web app.</p>
                  </div>
                </div>
                <button onClick={close} aria-label="Close" className="rounded-lg p-1.5 text-muted hover:bg-light-blue hover:text-primary"><X className="h-4 w-4" /></button>
              </div>

              {pwaSteps ? (
                <div className="mt-5">
                  <button type="button" onClick={() => setPwaSteps(false)} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-primary"><ChevronLeft className="h-3.5 w-3.5" /> Back</button>
                  <div className="space-y-3 text-sm">
                    {ios ? (
                      <>
                        <p className="flex items-start gap-2.5 text-primary"><Share className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Tap the <strong>Share</strong> button in Safari.</span></p>
                        <p className="flex items-start gap-2.5 text-primary"><PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Scroll and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</span></p>
                      </>
                    ) : android ? (
                      <>
                        <p className="flex items-start gap-2.5 text-primary"><Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Open this site in <strong>Chrome</strong> (not inside WhatsApp, Facebook or another app).</span></p>
                        <p className="flex items-start gap-2.5 text-primary"><MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Tap the Chrome menu (three dots, top right).</span></p>
                        <p className="flex items-start gap-2.5 text-primary"><PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then <strong>Install</strong>.</span></p>
                        <p className="flex items-start gap-2.5 text-xs text-muted"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> <span>No Install option? The old app is probably still installed — removing the home-screen icon does not uninstall it. Go to phone <strong>Settings → Apps → SMIT BOOTCAMP → Uninstall</strong>, then open this site in Chrome and install again. Your account and data stay safe.</span></p>
                      </>
                    ) : (
                      <p className="flex items-start gap-2.5 text-primary"><Download className="mt-0.5 h-4 w-4 shrink-0 text-royal" /> <span>Open your browser menu and choose <strong>Install SMIT BOOTCAMP</strong> or <strong>Apps → Install this site as an app</strong>.</span></p>
                    )}
                    <p className="flex items-start gap-2.5 text-xs text-muted"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> <span>This installs the web app (PWA). It opens from your home screen like an app.</span></p>
                  </div>
                  <button type="button" onClick={close} className="btn btn-primary mt-6 w-full">Got it</button>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {!ios && (
                    <a href={APK_URL} download onClick={close} className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#E5B94F] px-4 py-3 text-center text-sm font-bold leading-snug text-[#075443] shadow-[0_14px_28px_-14px_rgba(229,185,79,0.9)] transition hover:bg-[#F2D58A] active:translate-y-px">
                      <Download className="h-4.5 w-4.5 shrink-0" /> Download Android App (.APK)
                    </a>
                  )}
                  {!ios && (
                    <p className="text-xs text-muted">
                      {android
                        ? "Downloads the SMIT BOOTCAMP Android app. Open the downloaded file and allow installs from your browser if Android asks."
                        : "Android app file (.apk). Open this page on an Android phone to install it, or download the file and copy it to your phone."}
                    </p>
                  )}

                  <button type="button" onClick={installPwa} className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-[#087A60] px-4 py-3 text-center text-sm font-bold leading-snug text-white shadow-[0_14px_28px_-14px_rgba(8,122,96,0.9)] transition hover:bg-[#126B50] active:translate-y-px">
                    <Smartphone className="h-4 w-4" /> Install as Web App (PWA)
                  </button>
                  <p className="flex items-start gap-2.5 text-xs text-muted"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> <span>The PWA installs the website as an app. It is separate from the Android APK download.</span></p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
