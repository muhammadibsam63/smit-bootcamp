"use client";
import { motion, useReducedMotion } from "framer-motion";
import { MapPin, Award, ClipboardCheck, QrCode, CheckCircle2, TrendingUp } from "@/components/icons";

/** Education-themed illustration: a learning workspace with live portal cards in Fresh Emerald. */
export function HeroIllustration() {
  const reduce = useReducedMotion();
  const float = (delay = 0, range = 10) =>
    reduce ? {} : { animate: { y: [0, -range, 0] }, transition: { duration: 5.5, repeat: Infinity, ease: "easeInOut" as const, delay } };

  return (
    <div className="relative mx-auto w-full max-w-[560px]" aria-hidden="true">
      {/* Soft backdrop shapes */}
      <div className="absolute -left-10 -top-8 h-48 w-48 rounded-full bg-[#DDEFE7]/35 blur-3xl animate-blob" />
      <div className="absolute -bottom-10 -right-6 h-56 w-56 rounded-full bg-[#E5B94F]/30 blur-3xl animate-blob" style={{ animationDelay: "-6s" }} />
      <svg className="absolute -right-6 -top-12 h-40 w-40 text-white/25 animate-spin-slow" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7" />
      </svg>
      <svg className="absolute -bottom-6 -left-10 h-28 w-28 text-[#E5B94F]/40 animate-spin-slow" viewBox="0 0 100 100" fill="none" style={{ animationDirection: "reverse" }}>
        <circle cx="50" cy="50" r="44" stroke="currentColor" strokeWidth="2" strokeDasharray="3 9" />
      </svg>

      {/* Main workspace panel */}
      <motion.div
        className="relative rounded-[2rem] border border-white/60 bg-white/95 p-4 shadow-[0_40px_90px_-36px_rgba(4,48,38,0.65)] backdrop-blur sm:p-5"
        initial={reduce ? false : { opacity: 0, y: 26, rotate: -1.5 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e57373]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#E5B94F]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#087A60]" />
          </div>
          <span className="rounded-full bg-[#EDF6F0] px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#075443]">
            Learning Workspace
          </span>
        </div>

        <div className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#087A60] via-[#126B50] to-[#075443] p-5 text-white shadow-[0_22px_40px_-22px_rgba(7,84,67,0.85)]">
          <div className="absolute inset-0 bg-grid opacity-20" />
          <div className="absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[#E5B94F]/25 blur-2xl" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Today&apos;s Shift <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold normal-case tracking-normal text-white/80">Sample</span></p>
              <p className="mt-1.5 font-display text-xl font-extrabold sm:text-2xl">5:00 PM – 11:00 PM</p>
              <p className="mt-1 text-xs text-white/75">Asia/Karachi · Daily attendance</p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <MapPin className="h-5 w-5" />
            </span>
          </div>
          <div className="relative mt-4 grid grid-cols-3 gap-2.5 text-center">
            {[
              { k: "Check-in", v: "5:04 PM" },
              { k: "Check-out", v: "10:58 PM" },
              { k: "Duration", v: "5h 54m" },
            ].map((x) => (
              <div key={x.k} className="rounded-xl bg-white/12 px-2 py-2.5 ring-1 ring-white/10">
                <p className="text-[10px] text-white/70">{x.k}</p>
                <p className="mt-0.5 text-[13px] font-bold tabular-nums">{x.v}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Code + progress mock */}
        <div className="mt-4 grid grid-cols-5 gap-3">
          <div className="col-span-3 rounded-2xl border border-[#D9E8E0] bg-[#F7F7F2] p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B64]">Build Progress</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#087A60]">
                <TrendingUp className="h-3 w-3" /> 72%
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#D9E8E0]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#075443] via-[#087A60] to-[#E5B94F]"
                initial={reduce ? { width: "72%" } : { width: 0 }}
                animate={{ width: "72%" }}
                transition={{ duration: 1.2, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-[10.5px] leading-relaxed text-[#5B6B64]">
              <p><span className="text-[#087A60]">const</span> learner = <span className="text-[#0879D5]">await</span> bootcamp.start();</p>
              <p><span className="text-[#087A60]">await</span> learner.checkIn();</p>
              <p><span className="text-[#087A60]">await</span> learner.build(project);</p>
              <p className="text-[#B88A2F]">{"// learn · build · innovate"}</p>
            </div>
          </div>
          <div className="col-span-2 flex flex-col gap-3">
            <div className="flex flex-1 flex-col justify-center rounded-2xl border border-[#D9E8E0] bg-[#F7F7F2] p-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EDF6F0] text-[#126B50] ring-1 ring-[#DDEFE7]">
                <ClipboardCheck className="h-4 w-4" />
              </span>
              <p className="mt-2 text-[15px] font-extrabold text-[#26332E]">Assignments</p>
              <p className="text-[11px] text-[#5B6B64]">Submit and get feedback</p>
            </div>
            <div className="flex flex-1 flex-col justify-center rounded-2xl border border-[#D9E8E0] bg-[#F7F7F2] p-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F2D58A] text-[#B88A2F] ring-1 ring-[#E5B94F]/50">
                <Award className="h-4 w-4" />
              </span>
              <p className="mt-2 text-[15px] font-extrabold text-[#26332E]">Certificate</p>
              <p className="text-[11px] text-[#5B6B64]">Verifiable online</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Floating portal cards */}
      <motion.div className="absolute -bottom-8 right-2 hidden rounded-2xl border border-[#D9E8E0] bg-white/95 px-4 py-3 shadow-[0_24px_48px_-20px_rgba(7,84,67,0.45)] backdrop-blur sm:block" {...float(1.1, 11)}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDF6F0] text-[#087A60] ring-1 ring-[#DDEFE7]">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[12.5px] font-bold text-[#26332E]">Certificate verified</p>
            <p className="text-[10.5px] text-[#5B6B64]">Unique ID check passed</p>
          </div>
        </div>
      </motion.div>

      <motion.div className="absolute -top-6 right-6 hidden rounded-2xl border border-[#D9E8E0] bg-white/95 px-3.5 py-3 shadow-[0_20px_44px_-20px_rgba(7,84,67,0.45)] backdrop-blur sm:block" {...float(0.6, 8)}>
        <p className="text-[11px] font-semibold text-[#5B6B64]">Mentor feedback</p>
        <div className="mt-1.5 flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={`h-1.5 w-5 rounded-full ${i < 4 ? "bg-[#E5B94F]" : "bg-[#D9E8E0]"}`} />
          ))}
        </div>
      </motion.div>

      <motion.div className="absolute -bottom-9 left-2 hidden items-center gap-2 rounded-2xl border border-[#D9E8E0] bg-white/95 px-3 py-2.5 shadow-[0_20px_44px_-20px_rgba(7,84,67,0.45)] backdrop-blur lg:flex" {...float(1.6, 9)}>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#087A60] to-[#075443] text-white shadow-md shadow-[#087A60]/30">
          <QrCode className="h-4 w-4" />
        </span>
        <div>
          <p className="text-[11.5px] font-bold text-[#26332E]">QR attendance</p>
          <p className="text-[10px] text-[#5B6B64]">Scanned by HR</p>
        </div>
      </motion.div>
    </div>
  );
}
