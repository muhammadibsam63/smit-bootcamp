"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle2, AlertCircle, QrCode, ArrowLeft } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

function ScanAttendancePageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const token = params.get("token");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      // Preserve token across login
      router.replace(`/login?next=${encodeURIComponent(`/student/attendance/scan?token=${token || ""}`)}`);
      return;
    }
    if (!token) { setStatus("err"); setMessage("No QR token found. Ask HR to show the code again."); return; }
    (async () => {
      setStatus("loading");
      try {
        const todayRes = await fetch("/api/attendance/today", { credentials: "include" });
        const todayJson = await todayRes.json();
        const next = todayJson?.data?.nextAction;
        if (next === "complete") { setStatus("ok"); setMessage("Attendance is already complete for today."); return; }
        const endpoint = next === "check_out" ? "/api/attendance/check-out" : "/api/attendance/check-in";
        const res = await fetch(endpoint, {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
          body: JSON.stringify({ token }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Attendance failed");
        setStatus("ok");
        setMessage(next === "check_out" ? "Checked out successfully via HR QR code." : "Checked in successfully via HR QR code.");
      } catch (e: any) {
        setStatus("err");
        setMessage(e.message || "Could not record attendance.");
      }
    })();
  }, [authLoading, user, token, router]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1256B8] to-[#1769E0] text-white shadow-lg"><QrCode className="h-6 w-6" /></span>
        <h2 className="mt-4 font-display text-xl font-extrabold text-primary">QR check-in</h2>
        {status === "loading" || status === "idle" ? (
          <div className="mt-6 flex flex-col items-center gap-3 text-muted">
            <Loader2 className="h-8 w-8 animate-spin text-royal" />
            <p className="text-sm">Checking you in…</p>
          </div>
        ) : status === "ok" ? (
          <div className="mt-6 space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#16A36A]/12 text-[#16A36A]"><CheckCircle2 className="h-6 w-6" /></div>
            <p className="text-sm font-semibold text-[#1f755b]">{message}</p>
            <Link href="/student/attendance" className="btn btn-primary mt-2">View attendance</Link>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#c94747]/12 text-[#a83a3a]"><AlertCircle className="h-6 w-6" /></div>
            <p className="text-sm font-semibold text-[#a83a3a]">{message}</p>
            <Link href="/student/attendance" className="btn btn-secondary mt-2"><ArrowLeft className="h-4 w-4" /> Back to attendance</Link>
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
