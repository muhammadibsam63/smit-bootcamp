"use client";
import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  QrCode, ScanLine, Clock, LogIn, LogOut, Timer, CheckCircle2, ChevronRight, ShieldCheck, CalendarDays,
} from "lucide-react";
import { formatTime, durationBetween, formatMinutes } from "@/lib/attendance";
import { StudentScannerModal } from "@/components/StudentScannerModal";
import { QrAttendanceSuccess, type QrScanResult } from "@/components/QrAttendanceSuccess";

type TodayRecord = {
  status?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  method?: string;
} | null;

type ScannerPolicy = {
  timezone?: string;
  shiftStartLabel?: string;
  shiftEndLabel?: string;
  graceMinutes?: number;
  manualAttendanceEnabled?: boolean;
};

const INSTRUCTIONS = [
  "Press Open QR Scanner and allow camera access.",
  "Point your rear camera at the QR code shown by HR.",
  "The server checks your enrollment, batch and shift.",
  "First valid scan checks you in. The next scan checks you out.",
];

export function StudentQrScannerCard({
  batch,
  bootcamp,
  today,
  policy,
  manualEnabled = true,
  onUpdated,
}: {
  batch?: { name?: string; code?: string } | null;
  bootcamp?: { name?: string } | null;
  today?: TodayRecord;
  policy?: ScannerPolicy;
  manualEnabled?: boolean;
  onUpdated?: () => void;
}) {
  const reduce = useReducedMotion();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [success, setSuccess] = useState<QrScanResult | null>(null);

  const tz = policy?.timezone || "Asia/Karachi";
  const checkedIn = !!today?.checkInAt;
  const checkedOut = !!today?.checkOutAt;
  const statusLabel = checkedOut ? "Attendance complete" : checkedIn ? (today?.status === "late" ? "Checked in · Late" : "Checked in") : "Not checked in yet";
  const statusTone = checkedOut
    ? "bg-[#16A36A]/20 text-[#b9f3dd]"
    : checkedIn
      ? "bg-[#e3a94f]/25 text-[#fbe2b5]"
      : "bg-white/12 text-white/80";

  const handleSuccess = (result: QrScanResult) => {
    setScannerOpen(false);
    setSuccess(result);
    onUpdated?.();
  };

  return (
    <section
      id="attendance-scanner"
      aria-labelledby="attendance-scanner-title"
      className="relative scroll-mt-24 overflow-hidden rounded-[1.85rem] bg-gradient-to-br from-[#0B1F3A] via-[#0f2a50] to-[#1256B8] p-5 text-white shadow-[0_30px_70px_-34px_rgba(11,31,58,0.9)] sm:p-7"
    >
      <div className="pointer-events-none absolute inset-0 bg-grid opacity-15" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#1769E0]/40 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#e3a94f]/25 blur-3xl" aria-hidden="true" />

      <div className="relative grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
        {/* Left: scanner call to action */}
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-white/80 backdrop-blur">
            <ScanLine className="h-3.5 w-3.5 text-[#f3c987]" /> Attendance Scanner
          </span>
          <h2 id="attendance-scanner-title" className="mt-3 font-display text-[1.7rem] font-extrabold leading-tight tracking-[-0.03em] sm:text-[2.15rem]">
            Scan Attendance QR<span className="text-[#f3c987]">.</span>
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-white/80">
            Scan the QR displayed by HR to mark your attendance.
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            <motion.button
              type="button"
              onClick={() => setScannerOpen(true)}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-[15px] font-bold text-[#1256B8] shadow-lg shadow-black/20 transition hover:bg-[#f2f7fd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <QrCode className="h-5 w-5" /> Open QR Scanner
            </motion.button>
            {manualEnabled && (
              <Link
                href="/student/attendance"
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-5 text-sm font-semibold text-white/90 backdrop-blur transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                Enter attendance manually <ChevronRight className="h-4 w-4" />
              </Link>
            )}
          </div>
          <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-white/55">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#7ee2c0]" />
            {manualEnabled
              ? "Manual entry is HR's approved alternative. QR scans never use GPS."
              : "Manual entry is disabled by HR. Use the QR scanner only."}
          </p>

          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {INSTRUCTIONS.map((text, i) => (
              <div key={i} className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5 backdrop-blur">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1769E0] text-[11px] font-bold text-white">{i + 1}</span>
                <p className="text-[12px] leading-relaxed text-white/80">{text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right: today's status + shift */}
        <div className="space-y-3 rounded-[1.5rem] border border-white/12 bg-white/[0.07] p-4 backdrop-blur sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/65">
              <CalendarDays className="h-3.5 w-3.5" /> Today&apos;s attendance
            </p>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${statusTone}`} role="status" aria-live="polite">
              <span className={`h-1.5 w-1.5 rounded-full ${checkedOut ? "bg-[#7ee2c0]" : checkedIn ? "bg-[#f3c987]" : "bg-white/60"}`} />
              {statusLabel}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/10 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10.5px] font-medium text-white/60"><LogIn className="h-3 w-3" /> Check-in</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-white">{formatTime(today?.checkInAt, tz)}</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10.5px] font-medium text-white/60"><LogOut className="h-3 w-3" /> Check-out</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-white">{formatTime(today?.checkOutAt, tz)}</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10.5px] font-medium text-white/60"><Timer className="h-3 w-3" /> Duration</p>
              <p className="mt-1 truncate text-sm font-bold tabular-nums text-white">
                {today?.workedMinutes ? formatMinutes(today.workedMinutes) : durationBetween(today?.checkInAt, today?.checkOutAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 rounded-2xl bg-white/[0.08] px-3.5 py-2.5 text-[11.5px] text-white/80">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Clock className="h-3.5 w-3.5 text-[#f3c987]" /> Current shift:
            </span>
            <span>{policy?.shiftStartLabel || "5:00 PM"} – {policy?.shiftEndLabel || "11:00 PM"}</span>
            <span className="text-white/50">· {tz} · grace {policy?.graceMinutes ?? 15} min</span>
          </div>

          {(bootcamp?.name || batch?.name) && (
            <p className="px-1 text-[11px] text-white/55">
              {bootcamp?.name || "Bootcamp"}{batch?.name ? ` · ${batch.name}` : ""}
            </p>
          )}

          {checkedOut && (
            <p className="flex items-center gap-2 rounded-2xl bg-[#16A36A]/20 px-3.5 py-2.5 text-[12px] font-semibold text-[#b9f3dd]" role="status">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Today&apos;s attendance is already completed.
            </p>
          )}
        </div>
      </div>

      {scannerOpen && <StudentScannerModal onClose={() => setScannerOpen(false)} onSuccess={handleSuccess} />}

      {success && (
        <div className="fixed inset-0 z-[130] flex items-start justify-center overflow-y-auto bg-[#07152b]/85 p-4 py-8 backdrop-blur-sm sm:items-center">
          <QrAttendanceSuccess
            result={success}
            timezone={success.timezone || policy?.timezone}
            onBack={() => setSuccess(null)}
          />
        </div>
      )}
    </section>
  );
}
