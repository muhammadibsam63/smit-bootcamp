"use client";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check, CalendarDays, Clock, Timer, UserRound, IdCard, GraduationCap, Users, QrCode, ArrowRight,
} from "lucide-react";

export type QrScanResult = {
  action: "check_in" | "check_out";
  status: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  nextAction?: "check_in" | "check_out" | "complete";
  nextSessionId?: string;
  message?: string;
  at?: string;
  date?: string;
  method?: string;
  timezone?: string;
  student?: { name: string; studentId: string };
  batch?: { name: string; code?: string };
  bootcamp?: { name: string };
};

const EASE = [0.22, 1, 0.36, 1] as const;

function fmtTime(value: string | null | undefined, tz: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(value));
}

function fmtDate(value: string | null | undefined, tz: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

function fmtDuration(minutes: number | null | undefined) {
  if (minutes == null) return "—";
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} min`;
  return rest === 0 ? `${h} hr` : `${h} hr ${rest} min`;
}

function statusLabel(status?: string) {
  if (!status) return "—";
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

type Row = { label: string; value: string; icon: typeof Clock; tone?: "ok" | "warn" | "plain" };

export function QrAttendanceSuccess({
  result,
  timezone,
  onBack,
  backHref = "/student",
  className = "",
}: {
  result: QrScanResult;
  timezone?: string;
  onBack?: () => void;
  backHref?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const tz = timezone || result.timezone || "Asia/Karachi";
  const isCheckOut = result.action === "check_out";
  const isLate = result.status === "late";
  const statusTone: Row["tone"] = isLate ? "warn" : "ok";

  const rows: Row[] = isCheckOut
    ? [
        { label: "Check-in time", value: fmtTime(result.checkInAt, tz), icon: Clock },
        { label: "Check-out time", value: fmtTime(result.checkOutAt || result.at, tz), icon: Clock },
        { label: "Total attendance duration", value: fmtDuration(result.workedMinutes), icon: Timer },
        { label: "Attendance status", value: statusLabel(result.status), icon: Check, tone: statusTone },
      ]
    : [
        { label: "Student name", value: result.student?.name || "—", icon: UserRound },
        { label: "Student ID", value: result.student?.studentId || "—", icon: IdCard },
        { label: "Bootcamp name", value: result.bootcamp?.name || "—", icon: GraduationCap },
        { label: "Batch name", value: result.batch?.name || "—", icon: Users },
        { label: "Date", value: fmtDate(result.checkInAt || result.at || result.date, tz), icon: CalendarDays },
        { label: "Check-in time", value: fmtTime(result.checkInAt || result.at, tz), icon: Clock },
        { label: "Attendance status", value: isLate ? "Late" : statusLabel(result.status || "present"), icon: Check, tone: statusTone },
        { label: "Attendance method", value: "HR QR Scan", icon: QrCode },
      ];

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, ease: EASE }}
      className={`card relative w-full max-w-md overflow-hidden p-6 text-center shadow-[0_30px_70px_-30px_rgba(11,31,58,0.45)] sm:p-8 ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#16A36A] via-[#1fbd7d] to-[#16A36A]" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#16A36A]/10 blur-3xl" aria-hidden="true" />

      <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
        {!reduce && (
          <>
            <motion.span
              className="absolute inset-0 rounded-full bg-[#16A36A]/20"
              animate={{ scale: [1, 1.75], opacity: [0.55, 0] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeOut" }}
              aria-hidden="true"
            />
            <motion.span
              className="absolute inset-1 rounded-full border-2 border-[#16A36A]/30"
              animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: "easeOut", delay: 0.35 }}
              aria-hidden="true"
            />
          </>
        )}
        <motion.span
          initial={reduce ? false : { scale: 0, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 18, delay: 0.08 }}
          className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#1fbd7d] to-[#16A36A] text-white shadow-[0_18px_36px_-14px_rgba(22,163,106,0.85)]"
        >
          <Check className="h-8 w-8" strokeWidth={3.2} />
        </motion.span>
      </div>

      <h1 className="mt-4 font-display text-[1.55rem] font-extrabold leading-tight tracking-[-0.02em] text-primary sm:text-[1.75rem]">
        {isCheckOut ? "Check-out Successfully!" : "Check-in Successfully!"}
      </h1>
      <p className="mt-1.5 text-sm text-muted">Your attendance has been recorded.</p>
      {isCheckOut && result.student?.name && (
        <p className="mt-1 text-xs font-semibold text-muted">
          {result.student.name}
          {result.student.studentId ? ` · ${result.student.studentId}` : ""}
        </p>
      )}

      <dl className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-bg/40 text-left">
        {rows.map((r, i) => (
          <motion.div
            key={r.label}
            initial={reduce ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: 0.12 + i * 0.05, ease: EASE }}
            className="flex items-center justify-between gap-3 px-4 py-2.5"
          >
            <dt className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted">
              <r.icon className="h-3.5 w-3.5 shrink-0 text-royal" aria-hidden="true" />
              <span className="truncate">{r.label}</span>
            </dt>
            <dd
              className={`shrink-0 text-right text-[13px] font-bold tabular-nums ${
                r.tone === "ok"
                  ? "text-[#16A36A]"
                  : r.tone === "warn"
                    ? "text-[#a8701f] dark:text-[#edc283]"
                    : "text-primary"
              }`}
            >
              {r.value}
            </dd>
          </motion.div>
        ))}
      </dl>

      {result.nextAction === "check_out" && !isCheckOut && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Your next scan of HR&apos;s QR code will record check-out.
        </p>
      )}
      {isCheckOut && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Attendance is complete for today. The HR screen has received a fresh QR code.
        </p>
      )}

      <div className="mt-5">
        {onBack ? (
          <button type="button" onClick={onBack} className="btn btn-primary w-full">
            Back to Dashboard <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <Link href={backHref} className="btn btn-primary w-full">
            Back to Dashboard <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </motion.div>
  );
}
