"use client";
import { motion, useReducedMotion } from "framer-motion";
import { MapPin, Award, ClipboardCheck } from "@/components/icons";

/** Custom education-themed illustration: a learning workspace with live portal cards. */
export function HeroIllustration() {
  const reduce = useReducedMotion();
  const float = (delay = 0, range = 10) => (reduce ? {} : { animate: { y: [0, -range, 0] }, transition: { duration: 5.5, repeat: Infinity, ease: "easeInOut" as const, delay } });

  return (
    <div className="relative mx-auto w-full max-w-[540px]" aria-hidden="true">
      {/* Soft backdrop shapes */}
      <div className="absolute -left-8 -top-6 h-40 w-40 rounded-full bg-[#08745B]/20 blur-2xl animate-blob" />
      <div className="absolute -bottom-8 -right-4 h-48 w-48 rounded-full bg-[#F5C45E]/25 blur-2xl animate-blob" style={{ animationDelay: "-6s" }} />
      <svg className="absolute -right-6 -top-10 h-36 w-36 text-[#08745B]/35 animate-spin-slow" viewBox="0 0 100 100" fill="none">
        <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7" />
      </svg>

      {/* Main workspace panel */}
      <motion.div className="relative rounded-[1.75rem] border border-white/70 bg-card/90 p-4 shadow-[0_32px_70px_-30px_rgba(6,78,59,0.55)] backdrop-blur sm:p-5 dark:border-border" initial={reduce ? false : { opacity: 0, y: 26, rotate: -1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e57373]" /><span className="h-2.5 w-2.5 rounded-full bg-[#F5C45E]" /><span className="h-2.5 w-2.5 rounded-full bg-[#16A36A]" />
          </div>
          <span className="rounded-full bg-light-blue px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-royal-dark dark:text-royal">Learning Workspace</span>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-5 text-white shadow-lg shadow-[#075B49]/25">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">Today&apos;s Shift</p>
              <p className="mt-1.5 font-display text-xl font-extrabold sm:text-2xl">5:00 PM – 11:00 PM</p>
              <p className="mt-1 text-xs text-white/75">Asia/Karachi · Daily attendance</p>
            </div>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15"><MapPin className="h-5 w-5" /></span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
            {[
              { k: "Check-in", v: "5:04 PM" },
              { k: "Check-out", v: "10:58 PM" },
              { k: "Duration", v: "5h 54m" },
            ].map((x) => (
              <div key={x.k} className="rounded-xl bg-white/12 px-2 py-2.5">
                <p className="text-[10px] text-white/70">{x.k}</p>
                <p className="mt-0.5 text-[13px] font-bold tabular-nums">{x.v}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Code + progress mock */}
        <div className="mt-4 grid grid-cols-5 gap-3">
          <div className="col-span-3 rounded-2xl border border-border bg-bg/70 p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Build Progress</p>
              <span className="text-[11px] font-bold text-success">72%</span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-border">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-[#075B49] to-[#08745B]" initial={reduce ? { width: "72%" } : { width: 0 }} animate={{ width: "72%" }} transition={{ duration: 1.2, delay: 0.4, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-[10.5px] leading-relaxed text-muted">
              <p><span className="text-[#08745B]">const</span> learner = <span className="text-[#16A36A]">await</span> bootcamp.start();</p>
              <p><span className="text-[#08745B]">await</span> learner.checkIn();</p>
              <p><span className="text-[#08745B]">await</span> learner.build(project);</p>
              <p className="text-[#E6A23C]">{"// learn · build · innovate"}</p>
            </div>
          </div>
          <div className="col-span-2 flex flex-col gap-3">
            <div className="flex flex-1 flex-col justify-center rounded-2xl border border-border bg-bg/70 p-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E7F4ED] text-royal-dark dark:bg-[#1f2e3f] dark:text-royal"><ClipboardCheck className="h-4 w-4" /></span>
              <p className="mt-2 text-[15px] font-extrabold text-primary">Assignments</p>
              <p className="text-[11px] text-muted">Submit and get feedback</p>
            </div>
            <div className="flex flex-1 flex-col justify-center rounded-2xl border border-border bg-bg/70 p-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fdf3e3] text-[#E6A23C]"><Award className="h-4 w-4" /></span>
              <p className="mt-2 text-[15px] font-extrabold text-primary">Certificate</p>
              <p className="text-[11px] text-muted">Verifiable online</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Floating portal cards (kept inside the column so nothing is clipped) */}
      <motion.div className="absolute -bottom-8 right-4 hidden rounded-2xl border border-border bg-card/95 px-3.5 py-3 shadow-xl shadow-[#075B49]/10 backdrop-blur sm:block" {...float(1.1, 11)}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-light-blue text-royal-dark dark:text-royal"><Award className="h-4.5 w-4.5" /></span>
          <div>
            <p className="text-[12.5px] font-bold text-primary">Certificate verified</p>
            <p className="text-[10.5px] text-muted">Unique ID check passed</p>
          </div>
        </div>
      </motion.div>

      <motion.div className="absolute -top-5 right-8 hidden rounded-2xl border border-border bg-card/95 px-3 py-2.5 shadow-xl shadow-[#075B49]/10 backdrop-blur sm:block" {...float(0.6, 8)}>
        <p className="text-[11px] font-semibold text-muted">Mentor feedback</p>
        <div className="mt-1 flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i < 4 ? "bg-[#F5C45E]" : "bg-border"}`} />)}
        </div>
      </motion.div>
    </div>
  );
}
