"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LogoMark } from "@/components/Logo";

const KEY = "smit_preloader_seen";
const DASHBOARD = ["/hr", "/staff", "/mentor", "/student"];

/**
 * First-load brand reveal. Runs at most once per browser tab session, never on
 * dashboard routes, and its progress follows real load events (document, window
 * load and font readiness). It is skippable.
 */
export function Preloader() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  const [progress, setProgress] = useState(18);
  const [exiting, setExiting] = useState(false);
  const minDone = useRef(false);

  const finish = useCallback(() => {
    try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode */ }
    document.documentElement.style.overflow = "";
    setExiting(true);
    window.setTimeout(() => setShow(false), 420);
  }, []);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(KEY) === "1"; } catch { /* ignore */ }
    const isDash = DASHBOARD.some((p) => pathname === p || pathname.startsWith(p + "/"));
    if (seen || reduce || isDash) { return; }

    setShow(true);
    setProgress(22);
    document.documentElement.style.overflow = "hidden";
    const startedAt = performance.now();
    let ready = false;

    const markReady = () => { if (ready) return; ready = true; setProgress(100); };
    const docReady = document.readyState === "complete"
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          const check = () => (document.readyState === "complete" ? resolve() : undefined);
          document.addEventListener("readystatechange", check);
          window.addEventListener("load", () => resolve(), { once: true });
        });
    docReady.then(() => {
      setProgress((p) => Math.max(p, 68));
      const fonts = (document as Document & { fonts?: FontFaceSet }).fonts?.ready ?? Promise.resolve();
      return fonts;
    }).then(() => {
      const wait = Math.max(0, 620 - (performance.now() - startedAt));
      window.setTimeout(() => {
        minDone.current = true;
        markReady();
        window.setTimeout(() => finish(), 260);
      }, wait);
    }).catch(markReady);

    return () => { document.documentElement.style.overflow = ""; };
    // Only run on first mount; the overlay must not replay on client navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden bg-[#1769E0]"
          style={{ background: "radial-gradient(70% 60% at 85% 0%, rgba(242,190,85,0.22), transparent 60%), radial-gradient(60% 60% at 0% 100%, rgba(11,31,58,0.45), transparent 65%), linear-gradient(140deg, #0B1F3A 0%, #1256B8 52%, #1769E0 100%)" }}
          initial={{ opacity: 1 }}
          animate={exiting ? { opacity: 0 } : { opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
          aria-label={`Loading SMIT BOOTCAMP, ${progress}%`}
        >
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-white/10 blur-3xl animate-blob" />
            <div className="absolute -right-16 bottom-6 h-80 w-80 rounded-full bg-[#F2BE55]/25 blur-3xl animate-blob" style={{ animationDelay: "-5s" }} />
            <div className="absolute inset-0 bg-dots opacity-20" />
          </div>

          <button
            type="button"
            onClick={finish}
            className="absolute right-5 top-5 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white/80 backdrop-blur transition hover:border-white/50 hover:bg-white/20 hover:text-white"
          >
            Skip
          </button>

          <motion.div
            initial={{ scale: 0.82, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative"
          >
            <div className="absolute -inset-5 rounded-[2.5rem] bg-white/20 blur-2xl" aria-hidden="true" />
            <div className="relative rounded-[2rem] border border-white/30 bg-white/10 p-3 shadow-2xl shadow-[#0B1F3A]/50 backdrop-blur-md">
              <LogoMark className="relative h-20 w-20" animated />
            </div>
          </motion.div>

          <motion.div
            className="relative mt-7 text-center"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.25 } } }}
          >
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {"SMIT".split("").map((c, i) => (
                <motion.span key={i} className="inline-block" variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}>{c}</motion.span>
              ))}
              <span className="inline-block w-[0.3em]" />
              <span className="bg-gradient-to-r from-white via-[#EAF2FF] to-[#F2BE55] bg-clip-text text-transparent">
                {"BOOTCAMP".split("").map((c, i) => (
                  <motion.span key={i} className="inline-block" variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}>{c}</motion.span>
                ))}
              </span>
            </h1>
            <motion.p className="mt-2 text-xs font-semibold uppercase tracking-[0.3em] text-[#F2BE55]" variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }}>
              Learn · Build · Innovate
            </motion.p>
          </motion.div>

          <div className="relative mt-9 w-56 sm:w-64">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-white via-[#EAF2FF] to-[#F2BE55]" style={{ width: `${progress}%` }} animate={{ width: `${progress}%` }} transition={{ duration: 0.45, ease: "easeOut" }} />
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-white/70">
              <span>{progress < 68 ? "Preparing your campus…" : progress < 100 ? "Loading fonts and assets…" : "Ready"}</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
