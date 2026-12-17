"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { QrCode, RefreshCw, Loader2, CheckCircle2, AlertCircle, Timer, ShieldCheck } from "lucide-react";

type QrData = { token: string; url: string; expiresAt: string; expiresInMinutes: number; issuer: string };

export function HrQrPanel() {
  const [data, setData] = useState<QrData | null>(null);
  const [qr, setQr] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const generatingRef = useRef(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const generate = useCallback(async () => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/attendance/qr-token", { method: "POST", credentials: "include" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not generate QR code");
      const d = json.data as QrData;
      const QRCode = (await import("qrcode")).default;
      const img = await QRCode.toDataURL(d.url, {
        width: 320, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0B1F3A", light: "#ffffff" },
      });
      setData(d); setQr(img);
    } catch (e: any) { setError(e.message || "Could not generate QR code"); }
    finally { generatingRef.current = false; setLoading(false); }
  }, []);

  // Auto-generate on first mount.
  useEffect(() => { void generate(); }, [generate]);

  const remaining = data ? Math.max(0, Math.ceil((new Date(data.expiresAt).getTime() - now) / 1000)) : 0;
  const expired = !!data && remaining <= 0;

  // Auto-refresh when expired so the screen stays usable.
  useEffect(() => {
    if (expired && data && !loading) {
      const t = window.setTimeout(() => { void generate(); }, 600);
      return () => window.clearTimeout(t);
    }
  }, [expired, data, loading, generate]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-light-blue/35 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><QrCode className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Attendance QR</h3>
              <p className="text-xs text-muted">Show this QR code. Students scan it with their phone camera.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${data && !expired ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-[#e3a94f]/18 text-[#a8701f]"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${data && !expired ? "animate-pulse bg-[#16A36A]" : "bg-[#a8701f]"}`} /> {data ? (expired ? "Expired" : "Active") : (loading ? "Loading" : "Inactive")}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex flex-col items-center">
            <div className={`rounded-3xl border-2 p-3 transition ${expired ? "border-[#c94747]/40 opacity-40" : "border-royal/25 bg-white shadow-[0_18px_40px_-20px_rgba(23,105,224,0.55)]"}`}>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="HR attendance QR code" className="h-64 w-64 rounded-2xl" />
              ) : (
                <div className="flex h-64 w-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-bg/40 text-center">
                  {loading ? <Loader2 className="h-8 w-8 animate-spin text-royal" /> : <QrCode className="h-10 w-10 text-royal/60" />}
                  <p className="mt-2 px-4 text-xs text-muted">{loading ? "Generating QR…" : "Press generate to create a QR code."}</p>
                </div>
              )}
            </div>

            {data && !expired && (
              <div className="mt-3 flex items-center gap-2 text-sm font-bold text-primary">
                <Timer className="h-4 w-4 text-royal" />
                Expires in <span className="inline-flex h-8 min-w-[2.4rem] items-center justify-center rounded-xl bg-light-blue px-2 font-display text-base font-extrabold tabular-nums text-royal-dark">{remaining}s</span>
              </div>
            )}
            {expired && <p className="mt-3 text-sm font-bold text-[#c94747]">QR expired. Generating a new one…</p>}

            <button onClick={() => void generate()} disabled={loading} className="btn btn-primary mt-4 w-full max-w-xs">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {loading ? "Generating…" : "Generate new QR"}
            </button>

            {error && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3 py-2 text-xs text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}

            <div className="mt-5 w-full rounded-2xl bg-light-blue/50 p-4 text-xs leading-relaxed text-muted">
              <p className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" /> The QR code is valid for about {data?.expiresInMinutes ?? 10} minutes. It is issued by {data?.issuer || "HR"}.</p>
              <p className="mt-2 flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" /> Students scan it with their phone camera. The portal opens and marks check-in or check-out automatically.</p>
              <p className="mt-2 flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-royal" /> Server time decides check-in and check-out. GPS is not required for QR scans.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 pb-0 pt-5 sm:px-6">
          <span className="icon-tile h-10 w-10 rounded-xl"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">How it works</h3>
            <p className="text-xs text-muted">Simple flow for HR and students.</p>
          </div>
        </div>
        <div className="p-5 sm:p-6 space-y-3 text-sm text-muted">
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-bg/40 p-3.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-royal text-white text-xs font-bold">1</span>
            <p>HR opens this Attendance QR tab. A fresh QR code is shown on the screen.</p>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-bg/40 p-3.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-royal text-white text-xs font-bold">2</span>
            <p>Students open their phone camera and point it at the QR code. The portal link opens automatically.</p>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-bg/40 p-3.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-royal text-white text-xs font-bold">3</span>
            <p>After signing in, the portal marks check-in or check-out based on their current status. No extra button press is needed.</p>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-bg/40 p-3.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-royal text-white text-xs font-bold">4</span>
            <p>The QR code expires after about 10 minutes and refreshes automatically. Old screenshots do not work.</p>
          </div>
          <div className="mt-4 rounded-2xl bg-[#e3a94f]/15 px-3.5 py-3 text-xs text-[#8a5a16] dark:text-[#edc283]">
            Students who cannot scan the QR can still use the &quot;Check In / Check Out&quot; buttons on their own portal, or show their personal QR to HR.
          </div>
        </div>
      </div>
    </div>
  );
}
