"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, AlertCircle, QrCode, ArrowLeft, LogIn } from "lucide-react";
import { QrAttendanceSuccess, type QrScanResult } from "@/components/QrAttendanceSuccess";
import { useAuth } from "@/components/AuthContext";

function ScanAttendancePageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const token = params.get("token");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<QrScanResult | null>(null);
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
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.data) {
          if (res.status === 401) {
            router.replace(`/login?next=${encodeURIComponent(`/student/attendance/scan?token=${token}`)}`);
            return;
          }
          throw new Error(json?.error || "Attendance could not be recorded.");
        }
        setResult(json.data as QrScanResult);
        setStatus("ok");
        setMessage(json.data?.message || (json.data?.action === "check_out" ? "Checked out successfully." : "Checked in successfully."));
      } catch (e: any) {
        setStatus("err");
        setMessage(e.message || "Could not record attendance.");
      }
    })();
  }, [authLoading, user, token, router]);

  if (authLoading || status === "loading" || status === "idle") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-3 py-8 sm:px-4 sm:py-10">
        <div className="card relative w-full max-w-md overflow-hidden p-6 text-center sm:p-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0B1F3A] via-[#1769E0] to-[#F2BE55]" aria-hidden="true" />
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-white shadow-lg">
            <QrCode className="h-6 w-6" />
          </span>
          <h2 className="mt-4 font-display text-xl font-extrabold text-primary">QR attendance</h2>
          <p className="mt-1 text-sm text-muted">Scanning HR&apos;s attendance QR code</p>
          <div className="mt-6 flex flex-col items-center gap-3 text-muted" role="status" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin text-royal" />
            <p className="text-sm">Verifying your session and QR code…</p>
            <div className="w-full space-y-2">
              <div className="skeleton mx-auto h-3 w-3/4" />
              <div className="skeleton mx-auto h-3 w-1/2" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "ok" && result) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-3 py-8 sm:px-4 sm:py-10">
        <QrAttendanceSuccess result={result} timezone={result.timezone} backHref="/student" />
      </div>
    );
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-3 py-8 sm:px-4 sm:py-10">
      <div className="card relative w-full max-w-md overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0B1F3A] via-[#1769E0] to-[#F2BE55]" aria-hidden="true" />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#c94747]/12 text-[#a83a3a]">
          <AlertCircle className="h-6 w-6" />
        </div>
        <p className="mt-3 text-sm font-semibold text-[#a83a3a]">{message}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">No attendance was changed. Ask HR to show the current QR code and scan it again.</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {!user && (
            <Link href={`/login?next=${encodeURIComponent(`/student/attendance/scan?token=${token || ""}`)}`} className="btn btn-primary">
              <LogIn className="h-4 w-4" /> Sign in to continue
            </Link>
          )}
          <Link href="/student#attendance-scanner" className="btn btn-secondary">
            <QrCode className="h-4 w-4" /> Open scanner
          </Link>
          <Link href="/student/attendance" className="btn btn-secondary">
            <ArrowLeft className="h-4 w-4" /> Back to attendance
          </Link>
        </div>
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
