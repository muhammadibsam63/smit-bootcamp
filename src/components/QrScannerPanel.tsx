"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import jsQR from "jsqr";
import { Camera, CameraOff, CheckCircle2, AlertCircle, Loader2, QrCode, UserCheck, Clock, RefreshCw, ShieldCheck } from "lucide-react";

type ScanResult = {
  user: { id: string; name: string; email: string; role: string; avatarUrl?: string };
  action: "check_in" | "check_out";
  status: string;
  checkInAt?: string;
  checkOutAt?: string;
  workedMinutes?: number;
  at: string;
};

export function QrScannerPanel() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastPayloadRef = useRef<{ payload: string; at: number } | null>(null);
  const busyRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanError, setScanError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [manual, setManual] = useState("");

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/qr/scan", { credentials: "include" });
      const json = await res.json();
      if (res.ok) setHistory(json.data?.items || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const stopScanner = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }, []);

  useEffect(() => () => { stopScanner(); }, [stopScanner]);

  const submitPayload = useCallback(async (payload: string) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setScanError("");
    try {
      const res = await fetch("/api/attendance/qr/scan", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Scan could not be verified");
      setResult(json.data as ScanResult);
      loadHistory();
    } catch (e: any) {
      setResult(null);
      setScanError(e.message || "Scan could not be verified");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [loadHistory]);

  // Decode camera frames only while the scanner is active.
  useEffect(() => {
    if (!scanning) return;
    let raf = 0;
    let stopped = false;
    const loop = () => {
      if (stopped) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (code?.data) {
            const now = Date.now();
            const last = lastPayloadRef.current;
            // Debounce identical payloads so one physical QR is not submitted repeatedly.
            if (!last || last.payload !== code.data || now - last.at > 4000) {
              lastPayloadRef.current = { payload: code.data, at: now };
              void submitPayload(code.data);
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [scanning, submitPayload]);

  const startScanner = async () => {
    setCameraError(""); setScanError(""); setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser does not support camera access. Use a recent Chrome, Edge, Safari or Firefox over HTTPS (or localhost).");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setScanning(true);
    } catch (e: any) {
      const msg = e?.name === "NotAllowedError" ? "Camera permission was denied. Allow camera access in your browser settings and try again."
        : e?.name === "NotFoundError" ? "No camera was found on this device."
        : e?.name === "NotReadableError" ? "The camera is busy in another app. Close it and try again."
        : "Could not start the camera. Check permissions and try again.";
      setCameraError(msg);
      stopScanner();
    }
  };

  const manualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual.trim()) return;
    await submitPayload(manual.trim());
    setManual("");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-light-blue/35 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><Camera className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">HR QR Scanner</h3>
              <p className="text-xs text-muted">Press Start Scanner. The camera turns on only after your explicit action.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${scanning ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-bg text-muted"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${scanning ? "animate-pulse bg-[#16A36A]" : "bg-muted/50"}`} /> {scanning ? "Camera active" : "Camera off"}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-[#0B1F3A]">
            <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${scanning ? "opacity-100" : "opacity-0"}`} />
            {!scanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-white/80">
                <QrCode className="h-12 w-12 text-white/50" />
                <p className="mt-2 max-w-xs px-4 text-xs leading-relaxed">Camera preview appears here. Students, staff and mentors open <strong className="text-white">My Attendance → Show My QR</strong> and hold it in front of the camera.</p>
              </div>
            )}
            {scanning && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-52 w-52 items-center justify-center rounded-3xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(11,31,58,0.45)]">
                  <span className="absolute h-px w-44 animate-pulse bg-[#1769E0]" />
                </div>
              </div>
            )}
            {busy && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#0B1F3A]/85 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying on server…
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden" />

          <div className="mt-4 flex flex-wrap gap-2">
            {!scanning ? (
              <button onClick={startScanner} className="btn btn-primary"><Camera className="h-4 w-4" /> Start Scanner</button>
            ) : (
              <button onClick={stopScanner} className="btn btn-secondary"><CameraOff className="h-4 w-4" /> Stop Scanner</button>
            )}
            <button onClick={loadHistory} className="btn btn-ghost btn-sm" type="button"><RefreshCw className="h-3.5 w-3.5" /> Refresh history</button>
          </div>

          {cameraError && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#c94747]/10 px-3.5 py-2.5 text-sm text-[#a83a3a]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{cameraError}</p>}

          <details className="mt-4 rounded-2xl border border-border bg-bg/40 p-3.5 text-xs">
            <summary className="cursor-pointer font-semibold text-primary">Camera does not work? Verify a QR payload manually</summary>
            <form onSubmit={manualSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input className="input flex-1 font-mono text-xs" placeholder="smitqr.…" value={manual} onChange={(e) => setManual(e.target.value)} aria-label="QR payload" />
              <button className="btn btn-secondary btn-sm" disabled={busy || !manual.trim()}>Verify</button>
            </form>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">The payload is still verified on the server with the same expiry, signature and one-time checks.</p>
          </details>

          <AnimatePresence>
            {scanError && (
              <motion.div role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 flex items-start gap-2 rounded-2xl border border-[#c94747]/25 bg-[#c94747]/8 px-4 py-3 text-sm text-[#a83a3a]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{scanError}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {result && (
              <motion.div
                key={result.at}
                initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
                className="mt-4 overflow-hidden rounded-2xl border border-[#16A36A]/30 bg-gradient-to-br from-[#16A36A]/10 to-[#1769E0]/5 p-4"
                role="status"
              >
                <div className="flex items-start gap-3">
                  {result.user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={result.user.avatarUrl} alt="" className="h-12 w-12 rounded-2xl object-cover shadow" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#16A36A] to-[#1769E0] font-display text-sm font-extrabold text-white">
                      {result.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#16A36A]"><CheckCircle2 className="h-3.5 w-3.5" /> QR verified</p>
                    <p className="mt-0.5 truncate font-display text-lg font-extrabold text-primary">{result.user.name}</p>
                    <p className="truncate text-xs text-muted">{result.user.email}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="chip capitalize">{result.user.role}</span>
                      <span className={`badge ${result.action === "check_in" ? "bg-[#1769E0]/12 text-royal-dark" : "bg-[#e3a94f]/20 text-[#a8701f]"}`}>
                        {result.action === "check_in" ? "Checked in" : "Checked out"} · {result.status.replace(/_/g, " ")}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted">
                        <Clock className="h-3.5 w-3.5" />
                        {result.action === "check_in" ? new Date(result.checkInAt || result.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : new Date(result.checkOutAt || result.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  </div>
                  <button onClick={() => setResult(null)} className="rounded-lg p-1.5 text-muted hover:bg-white/60 hover:text-primary" aria-label="Dismiss result"><AlertCircle className="h-4 w-4 rotate-45" /></button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-light-blue/55 p-3.5 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-royal" />
            <span>Each QR is a one-time server challenge valid for 45 seconds and is consumed atomically. A screenshot or replay fails. A dynamic QR still cannot fully prove physical presence, so use it with HR scanner sessions and optional campus geofencing.</span>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 pb-0 pt-5 sm:px-6">
          <span className="icon-tile h-10 w-10 rounded-xl"><UserCheck className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-[16px] font-bold text-primary">Recent scans</h3>
            <p className="text-xs text-muted">Latest QR verifications recorded by HR.</p>
          </div>
        </div>
        <div className="p-5 sm:p-6">
          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">No QR scans yet. Verified scans appear here with the user and action.</div>
          ) : (
            <div className="max-h-[30rem] space-y-2 overflow-y-auto pr-1">
              {history.map((h) => (
                <div key={h._id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-bg/40 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-primary">{h.userId?.name || "User"}</p>
                    <p className="truncate text-xs text-muted capitalize">{h.userId?.role} · {h.result?.action === "check_in" ? "Check in" : "Check out"} · by {h.consumedBy?.name || "HR"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-semibold text-primary">{new Date(h.result?.at || h.consumedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
                    <p className="text-[10.5px] text-muted">{new Date(h.result?.at || h.consumedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
