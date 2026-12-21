"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "@/components/icons";
import { CountUp } from "@/components/motion/CountUp";

/* ------------------------------------------------------------------ */
/* Palette (exact)                                                     */
/* Deep Emerald #075443 · Primary #087A60 · Forest #126B50             */
/* Soft Mint #DDEFE7 · Pale Mint #EDF6F0 · Ivory #F7F7F1               */
/* Premium Gold #E5B94F · Soft Gold #F2D58A · Charcoal #26342F         */
/* Secondary #74817B · Border #E4EAE5                                  */
/* ------------------------------------------------------------------ */
export const PALETTE = {
  deepEmerald: "#075443",
  primary: "#087A60",
  forest: "#126B50",
  softMint: "#DDEFE7",
  paleMint: "#EDF6F0",
  ivory: "#F7F7F1",
  gold: "#E5B94F",
  softGold: "#F2D58A",
  charcoal: "#26342F",
  secondary: "#74817B",
  border: "#E4EAE5",
  /** Semantic danger only (absent / critical) — no red exists in the palette. */
  danger: "#C0453E",
} as const;

export const TZ = "Asia/Karachi";

/* ------------------------------------------------------------------ */
/* API shape (all fields optional — the UI must never crash or fake)   */
/* ------------------------------------------------------------------ */
export type OverviewData = {
  generatedAt?: string | null;
  timezone?: string | null;
  hr?: { name?: string | null; email?: string | null; role?: string | null } | null;
  kpis?: Partial<Record<
    | "totalStudents" | "activeStudents" | "totalStaff" | "totalMentors"
    | "presentToday" | "absentToday" | "lateToday" | "pendingApplications"
    | "activeBootcamps" | "activeBatches" | "assignmentsPublished" | "certificatesIssued",
    number | null
  >> | null;
  attendance?: {
    range?: string | null;
    present?: number | null; absent?: number | null; late?: number | null; leave?: number | null;
    rate?: number | null;
    trend?: Array<{ label?: string | null; present?: number | null; absent?: number | null; late?: number | null }> | null;
    byBootcamp?: Array<{ name?: string | null; present?: number | null; absent?: number | null; late?: number | null; rate?: number | null }> | null;
    recentCheckIns?: Array<{
      id?: string | null; name?: string | null; role?: string | null;
      bootcamp?: string | null; batch?: string | null;
      checkInAt?: string | null; checkOutAt?: string | null; status?: string | null;
    }> | null;
  } | null;
  people?: {
    totalStudents?: number | null; activeStudents?: number | null;
    newRegistrations30d?: number | null; pendingVerification?: number | null;
    suspended?: number | null; deactivated?: number | null;
    staff?: number | null; mentors?: number | null;
    recentRegistrations?: Array<{
      id?: string | null; name?: string | null; email?: string | null;
      role?: string | null; status?: string | null; avatarUrl?: string | null; createdAt?: string | null;
    }> | null;
  } | null;
  academic?: {
    totalBootcamps?: number | null; activeBootcamps?: number | null;
    totalBatches?: number | null; activeBatches?: number | null;
    totalEnrollments?: number | null; activeEnrollments?: number | null;
    capacity?: number | null; capacityUtilization?: number | null;
    assignmentsPublished?: number | null; quizCount?: number | null; certificatesIssued?: number | null;
    bootcamps?: Array<{
      id?: string | null; name?: string | null; description?: string | null; status?: string | null;
      activeBatches?: number | null; batchCount?: number | null;
      enrolled?: number | null; capacity?: number | null; nextDate?: string | null;
    }> | null;
  } | null;
  activity?: Array<{
    id?: string | null; type?: string | null; description?: string | null;
    actor?: string | null; createdAt?: string | null; href?: string | null;
  }> | null;
  attention?: Array<{
    id?: string | null; severity?: string | null; title?: string | null;
    description?: string | null; createdAt?: string | null; href?: string | null;
  }> | null;
  system?: {
    database?: unknown; email?: unknown; cloudStorage?: unknown; backgroundJobs?: unknown;
    recentSecurityEvents?: Array<{ id?: string | null; description?: string | null; createdAt?: string | null }> | null;
    activeSessions?: number | null;
  } | null;
};

/* ------------------------------------------------------------------ */
/* Defensive helpers                                                   */
/* ------------------------------------------------------------------ */
export const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
export const hasNum = (v: unknown): v is number =>
  (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));
export const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" && v.trim() ? v.trim() : fallback;
export const arr = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);

/** Rates from the API are percentages (0–100; capacity may exceed 100). */
export function pct(v: unknown): number | null {
  if (!hasNum(v)) return null;
  return Math.max(0, Math.round(Number(v) * 10) / 10);
}
export const fmtPct = (v: number | null): string =>
  v === null ? "—" : `${Number.isInteger(v) ? v : v.toFixed(1)}%`;

const dtf = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...opts });

export function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dtf({ hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}
export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return dtf({ day: "numeric", month: "short", year: "numeric" }).format(d);
}
export function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${fmtDate(iso)}, ${fmtTime(iso)}`;
}
export function timeAgo(iso?: string | null): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return fmtDate(iso);
}
export const pretty = (v?: string | null): string =>
  str(v).replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function initials(name?: string | null): string {
  const parts = str(name).split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts.slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

/** Normalize a system-status value of unknown shape into an honest label. */
export type SysStatus = { key: "operational" | "configured" | "error" | "unknown"; label: string; detail?: string };
export function sysStatus(v: unknown): SysStatus {
  if (v === null || v === undefined || v === "") return { key: "unknown", label: "Unknown" };
  if (typeof v === "boolean") return v ? { key: "configured", label: "Configured" } : { key: "unknown", label: "Not configured" };
  let raw = "";
  let detail: string | undefined;
  if (typeof v === "string") raw = v;
  else if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    raw = str(o.status ?? o.state ?? o.health ?? o.value);
    detail = str(o.detail ?? o.message ?? o.description) || undefined;
    if (!raw && typeof o.ok === "boolean") return o.ok ? { key: "operational", label: "Operational", detail } : { key: "error", label: "Needs attention", detail };
    if (!raw && typeof o.configured === "boolean") return o.configured ? { key: "configured", label: "Configured", detail } : { key: "unknown", label: "Not configured", detail };
  }
  const s = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (["operational", "ok", "healthy", "online", "connected", "up", "running", "active", "ready", "available"].includes(s))
    return { key: "operational", label: "Operational", detail };
  if (["configured", "enabled", "set", "present"].includes(s))
    return { key: "configured", label: "Configured", detail };
  if (["error", "down", "offline", "failed", "failing", "unhealthy", "disconnected", "degraded", "warning"].includes(s))
    return { key: "error", label: s === "degraded" || s === "warning" ? "Degraded" : "Needs attention", detail };
  if (["unknown", "not_configured", "missing", "disabled", "none"].includes(s))
    return { key: "unknown", label: s === "unknown" ? "Unknown" : "Not configured", detail };
  return raw ? { key: "unknown", label: pretty(raw), detail } : { key: "unknown", label: "Unknown", detail };
}

/* ------------------------------------------------------------------ */
/* Shared UI                                                           */
/* ------------------------------------------------------------------ */
export const cardCls =
  "rounded-3xl border border-[#E4EAE5] bg-white shadow-[0_18px_45px_-28px_rgba(7,84,67,0.35)] dark:border-white/10 dark:bg-[#0C241C]";
export const focusCls =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087A60] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F7F7F1] dark:focus-visible:ring-offset-[#0C241C]";

export function SectionHeader({
  eyebrow, title, subtitle, href, hrefLabel = "View all",
}: { eyebrow?: string; title: string; subtitle?: string; href?: string; hrefLabel?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#087A60] dark:text-[#F2D58A]">
            <span className="h-px w-6 bg-[#E5B94F]" aria-hidden="true" />{eyebrow}
          </p>
        )}
        <h2 className="font-display text-xl font-extrabold tracking-tight text-[#26342F] dark:text-[#EDF6F0] sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-[#74817B] dark:text-[#A9BDB2]">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className={`group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E4EAE5] bg-[#EDF6F0] px-3.5 py-1.5 text-xs font-bold text-[#075443] transition hover:border-[#087A60]/40 hover:bg-[#DDEFE7] dark:border-white/10 dark:bg-white/5 dark:text-[#DDEFE7] ${focusCls}`}>
          {hrefLabel}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E4EAE5] bg-[#EDF6F0]/60 px-6 py-10 text-center dark:border-white/10 dark:bg-white/[0.03]">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#DDEFE7] text-[#087A60] dark:bg-white/10 dark:text-[#F2D58A]" aria-hidden="true">
        <span className="h-2 w-2 rounded-full bg-current" />
      </span>
      <p className="text-sm font-bold text-[#26342F] dark:text-[#EDF6F0]">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#74817B] dark:text-[#A9BDB2]">{hint}</p>}
    </div>
  );
}

export type IconType = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export function StatCard({
  label, value, caption, icon: Icon, href, accent = "emerald", suffix,
}: {
  label: string; value: number | null; caption?: string; icon: IconType;
  href?: string; accent?: "emerald" | "gold" | "danger" | "mint"; suffix?: string;
}) {
  const tones = {
    emerald: "bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]",
    gold: "bg-[#F2D58A]/45 text-[#8A6414] dark:bg-[#E5B94F]/20 dark:text-[#F2D58A]",
    danger: "bg-[#C0453E]/10 text-[#A83A34] dark:bg-[#C0453E]/20 dark:text-[#F0B8B4]",
    mint: "bg-[#EDF6F0] text-[#126B50] dark:bg-white/[0.07] dark:text-[#DDEFE7]",
  } as const;
  const bars = { emerald: "#087A60", gold: "#E5B94F", danger: "#C0453E", mint: "#126B50" } as const;
  const inner = (
    <>
      <span className="pointer-events-none absolute inset-x-5 top-0 h-[3px] rounded-b-full opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: bars[accent] }} aria-hidden="true" />
      <span className={`flex h-11 w-11 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105 ${tones[accent]}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-4 font-display text-[1.75rem] font-extrabold leading-none tracking-tight text-[#26342F] dark:text-[#EDF6F0]">
        {value === null ? "—" : <CountUp value={value} suffix={suffix ?? ""} />}
      </p>
      <p className="mt-1.5 text-[13px] font-bold text-[#26342F] dark:text-[#EDF6F0]">{label}</p>
      {caption && <p className="mt-0.5 text-xs leading-snug text-[#74817B] dark:text-[#A9BDB2]">{caption}</p>}
    </>
  );
  const cls = `${cardCls} group relative flex h-full flex-col overflow-hidden p-4 transition duration-300 hover:-translate-y-1 hover:shadow-[0_28px_55px_-28px_rgba(7,84,67,0.5)] sm:p-5`;
  return href ? (
    <Link href={href} aria-label={`${label}: ${value === null ? "not available" : value}. Open.`} className={`${cls} ${focusCls}`}>{inner}</Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function Avatar({ name, avatarUrl, size = "h-10 w-10" }: { name?: string | null; avatarUrl?: string | null; size?: string }) {
  if (str(avatarUrl)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={str(avatarUrl)} alt="" loading="lazy" className={`${size} shrink-0 rounded-2xl object-cover ring-1 ring-[#E4EAE5] dark:ring-white/10`} />
    );
  }
  return (
    <span aria-hidden="true" className={`${size} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#087A60] to-[#075443] font-display text-xs font-extrabold text-white`}>
      {initials(name)}
    </span>
  );
}

export function StatusPill({ status }: { status?: string | null }) {
  const s = str(status).toLowerCase();
  const tone =
    ["active", "present", "verified", "approved", "enrolled", "published", "completed"].includes(s)
      ? "bg-[#DDEFE7] text-[#075443] dark:bg-[#087A60]/25 dark:text-[#DDEFE7]"
      : ["late", "pending", "pending_verification", "invited", "planned", "draft"].includes(s)
        ? "bg-[#F2D58A]/50 text-[#7A5808] dark:bg-[#E5B94F]/20 dark:text-[#F2D58A]"
        : ["absent", "suspended", "rejected"].includes(s)
          ? "bg-[#C0453E]/10 text-[#A83A34] dark:bg-[#C0453E]/20 dark:text-[#F0B8B4]"
          : "bg-[#EDF6F0] text-[#74817B] dark:bg-white/[0.07] dark:text-[#A9BDB2]";
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${tone}`}>
      {pretty(status) || "—"}
    </span>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`${cardCls} p-5 sm:p-6 ${className}`}>{children}</section>;
}
