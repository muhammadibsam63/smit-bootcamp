"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertCircle, AlertTriangle, BadgeCheck, Building2, CalendarCheck, Camera, CameraOff,
  CheckCircle2, Clock, FileCheck2, Flashlight, FlashlightOff, Globe, History, Loader2,
  LogIn, LogOut, Pause, Percent, QrCode, RefreshCw, ScanLine, SwitchCamera, Timer,
  WifiOff, X, XCircle,
} from "@/components/icons";
import { mapScanError, mapScanSuccess, type ScanFeedback } from "@/lib/scan-feedback";

const KARACHI = "Asia/Karachi";
type CurrentState = "NOT_STARTED" | "CHECKED_IN" | "COMPLETED" | "MISSING_CHECKOUT";
type MyData = {
  profile: { name: string; role: string; avatarUrl?: string | null; batch?: { name: string } | null; bootcamp?: { name: string } | null; campus?: { name: string } | null };
  eligibility: { eligible: boolean; error: string | null };
  today: {
    date: string; status: string | null; checkInAt: string | null; checkOutAt: string | null;
    workedMinutes: number | null; currentState?: CurrentState; lateMinutes?: number;
    checkoutEligibleAt?: string | null; checkoutAvailable?: boolean;
  };
  history: { id: string; date: string; status: string; checkInAt: string | null; checkOutAt: string | null; workedMinutes: number | null; method: string | null }[];
  monthly: { present: number; late: number; absent: number; total: number; percentage: number };
  // Additive dashboard fields (optional so older API responses still render).
  scheduledShift?: { shiftStart: string; shiftEnd: string; graceMinutes: number; minWorkedMinutes?: number; label?: string } | null;
  currentState?: CurrentState;
  lateMinutes?: number;
  campusName?: string | null;
  policy?: { shiftStart: string; shiftEnd: string; graceMinutes: number; minWorkedMinutes: number } | null;
  monthlyPercentage?: number;
  missingCheckoutWarning?: { date: string; checkInAt: string | null; message: string } | null;
  correctionStatus?: { status: string; kind: string; date: string; createdAt: string | null; reviewNote?: string | null } | null;
  lastScan?: { action: string; status: string | null; at: string; confirmationRef: string | null } | null;
};
type Result = {
  action: "check_in" | "check_out" | "complete";
  status?: string | null; checkInAt?: string | null; checkOutAt?: string | null;
  workedMinutes?: number | null; at: string; confirmationRef?: string | null; message?: string;
};
type ScanFailure = ScanFeedback & { message: string };

const STATE_LABEL: Record<CurrentState, string> = {
  NOT_STARTED: "Not started",
  CHECKED_IN: "Checked in",
  COMPLETED: "Completed",
  MISSING_CHECKOUT: "Missing check-out",
};

function fmtTime(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", { timeZone: KARACHI, hour: "numeric", minute: "2-digit", hour12: true });
}
function fmtWorked(m?: number | null) {
  if (m === null || m === undefined) return "—";
  const h = Math.floor(m / 60); const min = Math.round(m % 60);
  return h > 0 ? `${h}h ${min}m` : `${min}m`;
}
function fmtShiftTime(hhmm?: string | null) {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}
function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export function RoleAttendanceScanner({ onChanged, showHistory = true }: { onChanged?: () => void; showHistory?: boolean }) {
  const [data, setData] = useState<MyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanFailure, setScanFailure] = useState<ScanFailure | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [lastScan, setLastScan] = useState<MyData["lastScan"]>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [online, setOnline] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lockRef = useRef(false);
  const cooldownRef = useRef<{ payload: string; until: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/session/my", { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || "Could not load your attendance.");
      setData(json.data); setLoadError("");
      if (json.data?.lastScan) setLastScan(json.data.lastScan);
    } catch (e: any) {
      setLoadError(e?.message || "Could not load your attendance.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
    setOnline(navigator.onLine);
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [load]);

  const stopScanner = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false); setTorchOn(false); setTorchSupported(false);
  }, []);
  useEffect(() => () => stopScanner(), [stopScanner]);

  const startScanner = useCallback(async (deviceId?: string) => {
    setCameraError(""); setScanFailure(null); setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser does not support camera access. Please use a recent Chrome, Edge, Safari or Firefox over HTTPS.");
      return;
    }
    setStarting(true);
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const video: MediaTrackConstraints = deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } };
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
      catch (e: any) {
        if (deviceId && (e?.name === "OverconstrainedError" || e?.name === "NotFoundError")) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        } else throw e;
      }
      streamRef.current = stream;
      setScanning(true);
      requestAnimationFrame(async () => {
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
      });
      const track = stream.getVideoTracks()[0] as any;
      setActiveDeviceId(track?.getSettings?.().deviceId || deviceId || "");
      setTorchSupported(Boolean(track?.getCapabilities?.()?.torch));
      setTorchOn(false);
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setCameras(devices.filter((d) => d.kind === "videoinput"));
    } catch (e: any) {
      setCameraError(
        e?.name === "NotAllowedError" ? "Camera permission was denied. Please allow camera access in your browser settings, then press Start Scanner again."
        : e?.name === "NotFoundError" ? "No camera was found on this device."
        : e?.name === "NotReadableError" ? "The camera is busy in another app. Please close that app and try again."
        : "Could not start the camera. Please check permissions and try again."
      );
      stopScanner();
    } finally { setStarting(false); }
  }, [stopScanner]);

  const submit = useCallback(async (payload: string) => {
    if (lockRef.current) return;
    const cd = cooldownRef.current;
    if (cd && cd.payload === payload && Date.now() < cd.until) return;
    if (!navigator.onLine) {
      const message = "You are offline. Reconnect to the internet, then scan again. No attendance was recorded.";
      setScanFailure({ ...mapScanError("NETWORK_ERROR", message), message });
      cooldownRef.current = { payload, until: Date.now() + 3000 };
      return;
    }
    lockRef.current = true; setBusy(true); setScanFailure(null);
    try {
      const res = await fetch("/api/attendance/session/scan", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ payload, requestId: crypto.randomUUID() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        const message = json.error || "This QR could not be verified. Scan the current QR shown by HR.";
        throw { ...mapScanError(json.code, message), message };
      }
      setResult(json.data);
      setLastScan({
        action: json.data.action, status: json.data.status ?? null,
        at: json.data.at, confirmationRef: json.data.confirmationRef ?? null,
      });
      cooldownRef.current = { payload, until: Date.now() + 6000 };
      stopScanner();
      await load();
      onChanged?.();
    } catch (e: any) {
      if (e?.heading && e?.message) {
        setScanFailure(e as ScanFailure);
      } else {
        // fetch() itself failed: no response from the server.
        const message = "Could not reach the server. Check your internet connection, then scan again. No attendance was recorded.";
        setScanFailure({ ...mapScanError("NETWORK_ERROR", message), message });
      }
      cooldownRef.current = { payload, until: Date.now() + 3500 };
    } finally { setBusy(false); lockRef.current = false; }
  }, [load, onChanged, stopScanner]);

  useEffect(() => {
    if (!scanning) return;
    let raf = 0; let stopped = false; let last = 0;
    const loop = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      if (lockRef.current || now - last < 80) return;
      last = now;
      const video = videoRef.current; const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
      if (code?.data) void submit(code.data);
    };
    raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [scanning, submit]);

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const idx = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    void startScanner(cameras[(idx + 1) % cameras.length].deviceId);
  };
  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0] as any;
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torchOn }] }); setTorchOn(!torchOn); }
    catch { setTorchSupported(false); }
  };

  if (loading) return <div className="skeleton h-[28rem]" aria-label="Loading attendance" />;

  const today = data?.today;
  const complete = !!(today?.checkInAt && today?.checkOutAt);
  const currentState: CurrentState =
    data?.currentState ?? today?.currentState ??
    (complete ? "COMPLETED" : today?.checkInAt ? "CHECKED_IN" : data?.missingCheckoutWarning ? "MISSING_CHECKOUT" : "NOT_STARTED");
  const shift = data?.scheduledShift ?? data?.policy ?? null;
  const lateMinutes = data?.lateMinutes ?? today?.lateMinutes ?? 0;
  const campusName = data?.campusName ?? data?.profile.campus?.name ?? null;
  const monthlyPercentage = data?.monthlyPercentage ?? data?.monthly.percentage ?? 0;
  const correction = data?.correctionStatus ?? null;
  const resultFeedback = result ? mapScanSuccess(result.action) : null;

  const headerCards = [
    { icon: CalendarCheck, label: "Today status", value: today?.status ? today.status.replace("_", " ") : "Not marked" },
    { icon: ScanLine, label: "Current state", value: STATE_LABEL[currentState] },
    { icon: Clock, label: "Scheduled shift", value: shift ? `${fmtShiftTime(shift.shiftStart)} – ${fmtShiftTime(shift.shiftEnd)}` : "—" },
    { icon: LogIn, label: "Check-in", value: fmtTime(today?.checkInAt) },
    { icon: LogOut, label: "Check-out", value: fmtTime(today?.checkOutAt) },
    { icon: Timer, label: "Completed duration", value: fmtWorked(today?.workedMinutes) },
    { icon: AlertTriangle, label: "Late", value: today?.checkInAt ? (lateMinutes > 0 ? `${lateMinutes} min late` : "On time") : "—" },
    { icon: Building2, label: "Campus", value: campusName || "—" },
    { icon: Percent, label: "This month", value: `${monthlyPercentage}%` },
    { icon: FileCheck2, label: "Correction", value: correction ? correction.status : "None" },
  ];

  return (
    <div className="card min-w-0 overflow-hidden" id="scan-qr">
      <div className="bg-gradient-to-br from-[#075443] to-[#087A60] p-4 text-white sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold">
            <ScanLine className="h-3.5 w-3.5" /> ATTENDANCE QR SCANNER
          </p>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold" role="status">
            {online ? <Globe className="h-3.5 w-3.5 text-[#E5B94F]" /> : <WifiOff className="h-3.5 w-3.5 text-[#E5B94F]" />}
            {online ? "Online" : "Offline"}
          </p>
        </div>
        <h3 className="mt-3 font-display text-xl font-extrabold tracking-tight sm:text-2xl">Scan the QR shown by HR</h3>
        <p className="mt-1 break-words text-sm text-white/80">
          {data?.profile.name} · <span className="capitalize">{data?.profile.role}</span>
          {data?.profile.batch?.name ? ` · ${data.profile.batch.name}` : ""}
          {campusName ? ` · ${campusName}` : ""}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm min-[420px]:grid-cols-3 lg:grid-cols-5">
          {headerCards.map((card) => (
            <div key={card.label} className="min-w-0 rounded-2xl bg-white/10 p-3">
              <card.icon className="mx-auto h-4 w-4 text-[#E5B94F]" />
              <p className="mt-1 break-words font-bold capitalize">{card.value}</p>
              <p className="text-xs text-white/75">{card.label}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 break-words text-sm font-semibold">
          {complete
            ? "Today's attendance is complete."
            : today?.checkInAt
              ? today.checkoutAvailable === false && today.checkoutEligibleAt
                ? `Checked in — check-out becomes available at ${fmtTime(today.checkoutEligibleAt)}.`
                : "Checked in — scan again when you leave to check out."
              : "Not checked in yet — scan the HR QR when you arrive."}
          {today?.status ? <span className="ml-2 rounded-full bg-[#E5B94F] px-2.5 py-0.5 text-xs font-bold capitalize text-[#075443]">{today.status}</span> : null}
        </p>
        {shift && (
          <p className="mt-1 text-xs text-white/75">
            Shift {fmtShiftTime(shift.shiftStart)} – {fmtShiftTime(shift.shiftEnd)}
            {typeof shift.graceMinutes === "number" ? ` · ${shift.graceMinutes} min grace` : ""}
            {data?.policy?.minWorkedMinutes ? ` · check-out after ${fmtWorked(data.policy.minWorkedMinutes)}` : ""}
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-4 p-4 sm:p-6">
        {data?.missingCheckoutWarning && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#E5B94F]/60 bg-[#E5B94F]/12 p-4 text-sm text-[#6B4E08]" role="alert">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words">
              <strong>Missing check-out:</strong> {fmtDate(data.missingCheckoutWarning.date)}
              {data.missingCheckoutWarning.checkInAt ? ` (checked in ${fmtTime(data.missingCheckoutWarning.checkInAt)})` : ""}.{" "}
              {data.missingCheckoutWarning.message}
            </span>
          </div>
        )}
        {correction && (
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-[#EDF6F0] p-4 text-sm text-[#075443]" role="status">
            <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words">
              Latest correction for {fmtDate(correction.date)} is <strong className="capitalize">{correction.status}</strong>
              {correction.reviewNote ? ` — ${correction.reviewNote}` : "."}
            </span>
          </div>
        )}
        {loadError && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
            <AlertCircle className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1 break-words">{loadError}</span>
            <button type="button" onClick={() => void load()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C94C4C] px-4 py-2.5 font-semibold text-white">
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          </div>
        )}
        {data && !data.eligibility.eligible && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#E5B94F]/50 bg-[#E5B94F]/12 p-4 text-sm text-[#6B4E08]" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="min-w-0 break-words"><strong>ACCOUNT NOT ELIGIBLE</strong><br />{data.eligibility.error}</span>
          </div>
        )}
        {!online && (
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-[#DDEFE7] p-4 text-sm text-[#075443]" role="status">
            <WifiOff className="mt-0.5 h-5 w-5 shrink-0" />
            <span><strong>NETWORK ERROR</strong><br />You are offline. Reconnect to the internet before scanning.</span>
          </div>
        )}

        {result && resultFeedback && (
          <div className={`rounded-[1.5rem] p-5 text-center sm:p-6 ${result.action === "complete" ? "bg-[#DDEFE7] text-[#075443]" : "bg-[#087A60] text-white"}`} role="status">
            {result.action === "complete" ? <BadgeCheck className="mx-auto h-12 w-12" /> : <CheckCircle2 className="mx-auto h-12 w-12" />}
            <p className="mt-3 break-words font-display text-xl font-extrabold tracking-tight sm:text-2xl">{resultFeedback.heading}</p>
            <p className="mt-1 break-words text-sm opacity-90">{result.message}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm font-semibold">
              <span className="rounded-full bg-white/15 px-3 py-1.5">In {fmtTime(result.checkInAt)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1.5">Out {fmtTime(result.checkOutAt)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1.5">{fmtWorked(result.workedMinutes)}</span>
              {result.confirmationRef && <span className="break-all rounded-full bg-white/15 px-3 py-1.5">{result.confirmationRef}</span>}
            </div>
            <button type="button" onClick={() => setResult(null)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 font-semibold"><X className="h-4 w-4" /> Done</button>
          </div>
        )}

        {scanFailure && (
          <div
            className={`rounded-[1.5rem] border p-5 text-center ${
              scanFailure.tone === "warning"
                ? "border-[#E5B94F]/60 bg-[#E5B94F]/12 text-[#6B4E08]"
                : scanFailure.tone === "info"
                  ? "border-border bg-[#DDEFE7] text-[#075443]"
                  : "border-[#C94C4C]/30 bg-[#C94C4C]/8 text-[#8F2D2D]"
            }`}
            role="alert"
          >
            {scanFailure.heading === "SESSION PAUSED" ? <Pause className="mx-auto h-10 w-10" />
              : scanFailure.heading === "NETWORK ERROR" ? <WifiOff className="mx-auto h-10 w-10" />
              : scanFailure.heading === "ALREADY COMPLETED" ? <BadgeCheck className="mx-auto h-10 w-10" />
              : <XCircle className="mx-auto h-10 w-10" />}
            <p className="mt-2 break-words font-display text-lg font-extrabold tracking-tight sm:text-xl">{scanFailure.heading}</p>
            <p className="mt-1 break-words text-sm">{scanFailure.message}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              {scanFailure.retryable && (
                <button
                  type="button"
                  disabled={starting || !online}
                  onClick={() => void startScanner()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#087A60] px-5 py-2.5 font-bold text-white disabled:opacity-60"
                >
                  <RefreshCw className="h-4 w-4" /> Retry scan
                </button>
              )}
              <button type="button" onClick={() => setScanFailure(null)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/60 px-4 py-2.5 font-semibold">
                <X className="h-4 w-4" /> Dismiss
              </button>
            </div>
          </div>
        )}
        {cameraError && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
            <CameraOff className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1 break-words">{cameraError}</span>
            <button type="button" onClick={() => void startScanner()} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#C94C4C] px-4 py-2.5 font-semibold text-white">
              <RefreshCw className="h-4 w-4" /> Retry
            </button>
          </div>
        )}

        {lastScan && !result && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-[#EDF6F0] px-4 py-3 text-sm text-[#075443]" role="status">
            <BadgeCheck className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">
              Last successful scan: <strong>{lastScan.action === "check_in" ? "Check-in" : lastScan.action === "check_out" ? "Check-out" : "Complete"}</strong>
              {" "}at {fmtTime(lastScan.at)}
              {lastScan.status ? ` · ${lastScan.status}` : ""}
              {lastScan.confirmationRef ? ` · ${lastScan.confirmationRef}` : ""}
            </span>
          </p>
        )}

        {scanning ? (
          <div className="min-w-0">
            <div className="relative mx-auto aspect-square w-full max-w-lg overflow-hidden rounded-[1.5rem] bg-black">
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Camera preview" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="aspect-square w-3/5 max-w-72 rounded-3xl border-4 border-[#E5B94F] shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
              </div>
              {busy && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
                  <span className="inline-flex items-center gap-2 font-semibold"><Loader2 className="h-6 w-6 animate-spin" /> Verifying…</span>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
            <p className="mt-3 text-center text-sm text-muted">Point your camera at the QR code shown by HR.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={stopScanner} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#C94C4C] px-5 py-3 font-bold text-white"><CameraOff className="h-5 w-5" /> Stop Scanner</button>
              {cameras.length > 1 && (
                <button type="button" onClick={switchCamera} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#DDEFE7] px-4 py-3 font-semibold text-[#075443]"><SwitchCamera className="h-5 w-5" /> Switch Camera</button>
              )}
              {torchSupported && (
                <button type="button" onClick={() => void toggleTorch()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#DDEFE7] px-4 py-3 font-semibold text-[#075443]">
                  {torchOn ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />} Flashlight
                </button>
              )}
            </div>
          </div>
        ) : (
          !result && (
            <button type="button" disabled={starting || !online} onClick={() => void startScanner()}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#087A60] px-6 py-4 font-display text-base font-bold text-white shadow transition hover:bg-[#075443] disabled:opacity-60">
              {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              {starting ? "Starting camera…" : complete ? "Scan QR Again" : today?.checkInAt ? "Scan QR to Check Out" : "Scan QR to Check In"}
            </button>
          )
        )}

        {data && (
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              { label: "This month", value: `${monthlyPercentage}%` },
              { label: "Present", value: data.monthly.present },
              { label: "Late", value: data.monthly.late },
              { label: "Absent", value: data.monthly.absent },
            ].map((s) => (
              <div key={s.label} className="min-w-0 rounded-2xl bg-[#EDF6F0] p-3">
                <p className="font-display text-lg font-extrabold text-[#075443]">{s.value}</p>
                <p className="text-xs text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {showHistory && data && (
          <div className="min-w-0">
            <h4 className="inline-flex items-center gap-2 font-display text-sm font-bold text-primary"><History className="h-4 w-4 text-[#087A60]" /> Recent history</h4>
            {!data.history.length ? (
              <p className="mt-3 rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted">No attendance records yet. Scan the HR QR to create your first record.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.history.slice(0, 7).map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-border bg-bg/40 px-4 py-3 text-sm">
                    <span className="font-semibold text-primary">{fmtDate(h.date)}</span>
                    <span className="min-w-0 break-words text-muted">In {fmtTime(h.checkInAt)} · Out {fmtTime(h.checkOutAt)} · {fmtWorked(h.workedMinutes)}</span>
                    <span className="badge bg-[#DDEFE7] capitalize text-[#075443]">{h.status}</span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => void load()} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#087A60]"><RefreshCw className="h-4 w-4" /> Refresh</button>
          </div>
        )}
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0" />
          Only scan the live QR displayed by HR at campus. Screenshots expire quickly and cannot mark attendance later.
        </p>
      </div>
    </div>
  );
}
