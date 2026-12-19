"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QrCode, RefreshCw, Loader2, ShieldCheck, Timer, AlertCircle, CheckCircle2 } from "lucide-react";

type Challenge = { payload: string; expiresAt: string; ttlSeconds: number; qr: string };

/**
 * "Show My QR" — a fresh, short-lived, one-time QR challenge that HR scans with the HR scanner.
 * The QR contains only a random challenge id + HMAC signature (no personal data).
 */
export function MyQrCard({ onChanged }: { onChanged?: () => void }) {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [today, setToday] = useState<any>(null);
  const [statusLoaded, setStatusLoaded] = useState(false);

  const loadToday = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/today", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setToday(json.data);
    } catch { /* keep last */ }
    setStatusLoaded(true);
  }, []);

  useEffect(() => { loadToday(); }, [loadToday]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const remaining = challenge ? Math.max(0, Math.ceil((new Date(challenge.expiresAt).getTime() - now) / 1000)) : 0;
  const expired = !!challenge && remaining <= 0;

  // Clear an expired QR so an old screenshot cannot be reused.
  useEffect(() => {
    if (expired) {
      const t = window.setTimeout(() => setChallenge(null), 1500);
      return () => window.clearTimeout(t);
    }
  }, [expired]);

  const generate = async () => {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/attendance/qr/challenge", { method: "POST", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not generate QR");
      const QRCode = (await import("qrcode")).default;
      const qr = await QRCode.toDataURL(json.data.payload, {
        width: 280, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0B1F3A", light: "#ffffff" },
      });
      setChallenge({ payload: json.data.payload, expiresAt: json.data.expiresAt, ttlSeconds: json.data.ttlSeconds, qr });
      onChanged?.();
    } catch (e: any) { setError(e.message || "Could not generate QR"); }
    setLoading(false);
  };

  const rec = today?.record;
  const checkout = today?.checkout as { eligible: boolean; eligibleAt: string | null; message: string; action: string } | undefined;
  const statusText = rec?.checkOutAt ? "Checked out" : rec?.checkInAt ? "Checked in" : "Not checked in yet";
  const complete = !!rec?.checkOutAt;
  const checkoutLocked = !!rec?.checkInAt && !rec?.checkOutAt && !!checkout && !checkout.eligible;
  const canGenerate = !complete && !checkoutLocked;
  const qrLabel = complete ? "Attendance complete" : rec?.checkInAt ? (checkout?.eligible ? "Show Check-Out QR" : "Checkout locked") : "Show Check-In QR";
  const minHours = Math.round(((today?.policy?.minWorkedMinutes ?? 120) / 60) * 10) / 10;

  return (
    <div className="card overflow-hidden p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile h-10 w-10 rounded-xl bg-gradient-to-br from-[#0B1F3A] to-[#1769E0] text-white"><QrCode className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">My QR attendance</h3>
            <p className="text-xs text-muted">Backup method: show this QR to HR to record your check-in or check-out.</p>
          </div>
        </div>
      </div>

      {statusLoaded && today && (
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold ${rec?.checkOutAt ? "bg-[#16A36A]/12 text-[#16A36A]" : rec?.checkInAt ? "bg-light-blue text-royal-dark" : "bg-bg text-muted"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${rec?.checkOutAt ? "bg-[#16A36A]" : rec?.checkInAt ? "bg-royal" : "bg-muted/50"}`} /> {statusText}
          </span>
          {today.policy && <span className="chip"><Timer className="h-3 w-3" /> Shift {today.policy.shiftStartLabel} – {today.policy.shiftEndLabel}</span>}
        </div>
      )}

      <div className="mt-5 flex flex-col items-center">
        <AnimatePresence mode="wait">
          {challenge ? (
            <motion.div key={challenge.expiresAt} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="flex flex-col items-center">
              <div className={`rounded-3xl border-2 p-3 transition ${expired ? "border-[#c94747]/40 opacity-40" : "border-royal/25 bg-white shadow-[0_18px_40px_-20px_rgba(23,105,224,0.55)]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={challenge.qr} alt="Your one-time attendance QR code" className="h-56 w-56 rounded-2xl" />
              </div>
              {expired ? (
                <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-[#c94747]"><AlertCircle className="h-4 w-4" /> Code expired. Generate a new one.</p>
              ) : (
                <div className="mt-3 flex items-center gap-2 text-sm font-bold text-primary">
                  <Timer className="h-4 w-4 text-royal" />
                  Expires in <span className="inline-flex h-8 min-w-[2.4rem] items-center justify-center rounded-xl bg-light-blue px-2 font-display text-base font-extrabold tabular-nums text-royal-dark">{remaining}s</span>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex h-56 w-56 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-border bg-bg/40 text-center">
              <QrCode className="h-10 w-10 text-royal/60" />
              <p className="mt-2 px-4 text-xs text-muted">Press the button to create a fresh one-time QR code.</p>
            </motion.div>
          )}
        </AnimatePresence>

        {checkoutLocked && (
          <p role="status" className="mt-4 flex w-full items-start gap-2 rounded-xl bg-[#F2BE55]/15 px-3.5 py-2.5 text-xs font-medium text-[#8a5a16] dark:text-[#edc283]">
            <Timer className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Your checkout becomes available after completing {minHours} hour{minHours === 1 ? "" : "s"}.{checkout?.eligibleAt ? ` Available at ${new Date(checkout.eligibleAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}.` : ""}</span>
          </p>
        )}
        {rec?.checkInAt && !rec?.checkOutAt && checkout?.eligible && (
          <p role="status" className="mt-4 flex w-full items-center gap-2 rounded-xl bg-[#16A36A]/10 px-3.5 py-2.5 text-xs font-semibold text-[#16A36A]"><CheckCircle2 className="h-4 w-4 shrink-0" /> Checkout is now available.</p>
        )}

        <button onClick={generate} disabled={loading || !canGenerate} className="btn btn-primary mt-4 w-full max-w-xs">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : challenge ? <RefreshCw className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
          {loading ? "Generating…" : challenge ? "Generate new QR" : qrLabel}
        </button>

        {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3 py-2 text-xs text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}

        <ul className="mt-4 w-full space-y-1.5 rounded-2xl bg-light-blue/50 p-3.5 text-[11.5px] leading-relaxed text-muted">
          <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" /> The code works once and expires in 45 seconds. Server time decides check-in and checkout.</li>
          <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" /> The QR contains no personal data. A screenshot shared after expiry will not work.</li>
          <li className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal" /> Use this only if you cannot scan the HR QR code. You can also use Check In / Check Out directly.</li>
        </ul>
      </div>
    </div>
  );
}
