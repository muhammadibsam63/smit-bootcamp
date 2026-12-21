"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BarChart3, Briefcase, GraduationCap, Layers, QrCode, Sparkles, UserPlus,
} from "@/components/icons";
import { Avatar, focusCls, pretty, str, sysStatus, TZ, type IconType, type OverviewData } from "./shared";

function karachiNow() {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(now)) % 24;
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).format(now);
  return { greeting, date, time };
}

const ACTIONS: Array<{ href: string; label: string; icon: IconType; primary?: boolean }> = [
  { href: "/hr/users?new=1", label: "Create Student", icon: UserPlus, primary: true },
  { href: "/hr/users?new=1", label: "Add Staff", icon: Briefcase },
  { href: "/hr/users?new=1", label: "Add Mentor", icon: GraduationCap },
  { href: "/hr/batches", label: "Create Batch", icon: Layers },
  { href: "/hr/attendance?tab=qr-display", label: "Display Attendance QR", icon: QrCode },
  { href: "/hr/reports", label: "View Reports", icon: BarChart3 },
];

function subscribeClock(onChange: () => void) {
  const t = setInterval(onChange, 1000);
  return () => clearInterval(t);
}
// Snapshot is the current second so React re-renders once per tick; the
// server snapshot is empty, keeping SSR output stable (no hydration clash).
const clockSnapshot = () => Math.floor(Date.now() / 1000);
const clockServerSnapshot = () => 0;

export function Hero({ data }: { data: OverviewData }) {
  const tick = useSyncExternalStore(subscribeClock, clockSnapshot, clockServerSnapshot);
  const clock = tick === 0 ? null : karachiNow();

  const hrName = str(data.hr?.name);
  const db = sysStatus(data.system?.database);
  const dbDot = db.key === "operational" ? "#7BE3B8" : db.key === "configured" ? "#F2D58A" : db.key === "error" ? "#F0A49E" : "#C9D6CE";

  return (
    <section
      aria-label="HR command center welcome"
      className="relative overflow-hidden rounded-3xl text-white shadow-[0_35px_80px_-35px_rgba(7,84,67,0.85)]"
      style={{
        background:
          "radial-gradient(55% 90% at 95% -10%, rgba(221,239,231,0.28), transparent 55%)," +
          "radial-gradient(45% 70% at 88% 110%, rgba(229,185,79,0.30), transparent 60%)," +
          "radial-gradient(60% 80% at -5% 105%, rgba(18,107,80,0.85), transparent 65%)," +
          "linear-gradient(128deg, #075443 0%, #126B50 48%, #087A60 100%)",
      }}
    >
      {/* Abstract motif: concentric rings + fine grid, purely decorative */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0 opacity-[0.13]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(221,239,231,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(221,239,231,0.5) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse 75% 90% at 85% 10%, #000 30%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse 75% 90% at 85% 10%, #000 30%, transparent 75%)",
          }}
        />
        <div className="absolute -right-24 -top-28 h-80 w-80 rounded-full border border-[#DDEFE7]/25" />
        <div className="absolute -right-10 -top-14 h-52 w-52 rounded-full border border-[#F2D58A]/35" />
        <div className="absolute right-6 top-2 h-24 w-24 rounded-full border border-dashed border-[#DDEFE7]/30" />
        <div className="absolute -bottom-32 left-[38%] h-64 w-64 rounded-full border border-[#DDEFE7]/15" />
        <span className="absolute right-[16%] top-10 h-1.5 w-1.5 rounded-full bg-[#E5B94F]" />
        <span className="absolute right-[30%] top-24 h-1 w-1 rounded-full bg-[#F2D58A]/80" />
        <span className="absolute bottom-10 right-[8%] h-1 w-1 rounded-full bg-[#DDEFE7]/70" />
      </div>

      <div className="relative p-5 sm:p-8 lg:p-9">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-[#F2D58A]" aria-hidden="true" />
            HR Command Center
          </p>
          <p
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold backdrop-blur"
            aria-label={`System status: database ${db.label}`}
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" style={{ background: dbDot }} />
              <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: dbDot }} />
            </span>
            Database · {db.label}
          </p>
        </div>

        <h1 className="mt-5 max-w-2xl font-display text-[1.7rem] font-extrabold leading-[1.12] tracking-tight sm:text-4xl">
          {clock ? clock.greeting : "Welcome"}{hrName ? <>, <span className="text-[#F2D58A]">{hrName}</span></> : null}
        </h1>
        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#DDEFE7]/90 sm:text-[15px]">
          Everything happening across your bootcamp ecosystem, beautifully organized in one place.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-[13px] text-[#DDEFE7]/90">
          <p aria-live="off">
            {clock ? <>{clock.date} · <span className="font-bold text-white tabular-nums">{clock.time}</span> <span className="text-[#DDEFE7]/70">(Karachi)</span></> : "Loading local time…"}
          </p>
          {(hrName || str(data.hr?.email)) && (
            <p className="flex min-w-0 items-center gap-2.5">
              <Avatar name={hrName || data.hr?.email} size="h-8 w-8" />
              <span className="min-w-0">
                <span className="block truncate font-bold leading-tight text-white">{hrName || "HR"}</span>
                <span className="block truncate text-xs leading-tight text-[#DDEFE7]/75">
                  {[pretty(data.hr?.role) || "HR", str(data.hr?.email)].filter(Boolean).join(" · ")}
                </span>
              </span>
            </p>
          )}
        </div>

        <nav aria-label="Quick actions" className="mt-6 flex flex-wrap gap-2.5">
          {ACTIONS.map((a) => (
            <Link
              key={a.label}
              href={a.href}
              className={
                a.primary
                  ? `inline-flex items-center gap-2 rounded-full bg-[#E5B94F] px-4 py-2.5 text-[13px] font-extrabold text-[#26342F] shadow-[0_14px_30px_-12px_rgba(229,185,79,0.8)] transition hover:-translate-y-0.5 hover:bg-[#F2D58A] ${focusCls}`
                  : `inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-[13px] font-bold text-white backdrop-blur transition hover:-translate-y-0.5 hover:border-[#F2D58A]/60 hover:bg-white/20 ${focusCls}`
              }
            >
              <a.icon className="h-4 w-4" aria-hidden="true" />
              {a.label}
            </Link>
          ))}
        </nav>
      </div>
      <div aria-hidden="true" className="relative h-1 bg-gradient-to-r from-[#E5B94F] via-[#F2D58A] to-transparent" />
    </section>
  );
}
