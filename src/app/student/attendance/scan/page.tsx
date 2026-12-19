"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle2, AlertCircle, QrCode, ArrowLeft, Clock, LogIn } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

type ScanSuccess = {
  action: "check_in" | "check_out";
  status: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  nextAction?: "check_in" | "check_out" | "complete";
  message?: string;
  at?: string;
};

function fmtTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function ScanAttendancePageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const token = params.get("token");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ScanSuccess | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/student/attendance/scan?token=${token || ""}`)}`);
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    if (!token) {
      setStatus("err");
      setMessage("No QR token found. Ask HR to display the attendance QR again.");
      return;
    }
    (async () => {
      setStatus("loading");
      try {
        const res = await fetch("/api/attendance/qr-token/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Attendance could not be recorded.");
        setResult(json.data as ScanSuccess);
        setStatus("ok");
        setMessage(json.data?.message || (json.data?.action === "check_out" ? "Checked out successfully." : "Checked in successfully."));
      } catch (e: any) {
        setStatus("err");
        setMessage(e.message || "Could not record attendance.");
      }
    })();
  }, [authLoading, user, token, router]);

  const isCheckOut = result?.action === "check_out";

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-3 py-8 sm:px-4 sm:py-10">
      <div className="card relative w-full max-w-md overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0B1F3A] via-[#1769E0] to-[#e3a94f]" aria-hidden="true" />
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-white shadow-lg">
          <QrCode className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-display text-xl font-extrabold text-primary">QR attendance</h2>
        <p className="mt-1 text-sm text-muted">Scanning HR&apos;s attendance QR code</p>

        {status === "loading" || status === "idle" ? (
          <div className="mt-6 flex flex-col items-center gap-3 text-muted" role="status" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin text-royal" />
            <p className="text-sm">Verifying your session and QR code…</p>
            <div className="w-full space-y-2">
              <div className="skeleton mx-auto h-3 w-3/4" />
              <div className="skeleton mx-auto h-3 w-1/2" />
            </div>
          </div>
        ) : status === "ok" ? (
          <div className="mt-6 space-y-3" role="status" aria-live="polite">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#16A36A]/12 text-[#16A36A]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="font-display text-lg font-extrabold text-primary">{isCheckOut ? "Checked out" : "Checked in"}</p>
            <p className="text-sm font-medium text-muted">{message}</p>

            <div className="mx-auto grid w-full max-w-xs grid-cols-2 gap-2 text-left">
              <div className="rounded-xl border border-border bg-bg/40 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Check-in</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-primary">{fmtTime(result?.checkInAt)}</p>
              </div>
              <div className="rounded-xl border border-border bg-bg/40 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Check-out</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-primary">{fmtTime(result?.checkOutAt)}</p>
              </div>
            </div>

            {result?.status === "late" && (
              <p className="mx-auto flex w-full max-w-xs items-center justify-center gap-1.5 rounded-xl bg-[#e3a94f]/15 px-3 py-2 text-xs font-semibold text-[#8a5a16] dark:text-[#edc283]">
                <Clock className="h-3.5 w-3.5" /> Marked as late for this shift.
              </p>
            )}

            {result?.nextAction === "check_out" && (
              <p className="text-xs leading-relaxed text-muted">Your next scan of HR&apos;s QR will record check-out after the minimum working time.</p>
            )}

            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
              <Link href="/student/attendance" className="btn btn-primary">View my attendance</Link>
              <Link href="/student" className="btn btn-secondary">Go to home</Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-3" role="alert">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#c94747]/12 text-[#a83a3a]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#a83a3a]">{message}</p>
            <p className="text-xs leading-relaxed text-muted">No attendance was changed. Ask HR to show the current QR code and scan it again.</p>
            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
              {!user && (
                <Link href={`/login?next=${encodeURIComponent(`/student/attendance/scan?token=${token || ""}`)}`} className="btn btn-primary">
                  <LogIn className="h-4 w-4" /> Sign in to continue
                </Link>
              )}
              <Link href="/student/attendance" className="btn btn-secondary">
                <ArrowLeft className="h-4 w-4" /> Back to attendance
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ScanAttendancePage() {
  return (
    <Suspense fallback={null}>
      <ScanAttendancePageInner />
    </Suspense>
  );
}
