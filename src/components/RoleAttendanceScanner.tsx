"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  AlertCircle, BadgeCheck, Camera, CameraOff, CheckCircle2, Clock, Flashlight, FlashlightOff,
  History, Loader2, LogIn, LogOut, QrCode, RefreshCw, ScanLine, SwitchCamera, X, XCircle,
} from "@/components/icons";

const KARACHI = "Asia/Karachi";
type MyData = {
  profile: { name: string; role: string; avatarUrl?: string | null; batch?: { name: string } | null; bootcamp?: { name: string } | null; campus?: { name: string } | null };
  eligibility: { eligible: boolean; error: string | null };
  today: { date: string; status: string | null; checkInAt: string | null; checkOutAt: string | null; workedMinutes: number | null };
  history: { id: string; date: string; status: string; checkInAt: string | null; checkOutAt: string | null; workedMinutes: number | null; method: string | null }[];
  monthly: { present: number; late: number; absent: number; total: number; percentage: number };
};
type Result = {
  action: "check_in" | "check_out" | "complete";
  status?: string | null; checkInAt?: string | null; checkOutAt?: string | null;
  workedMinutes?: number | null; at: string; confirmationRef?: string | null; message?: string;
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

export function RoleAttendanceScanner({ onChanged, showHistory = true }: { onChanged?: () => void; showHistory?: boolean }) {
  const [data, setData] = useState<MyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanError, setScanError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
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
    setCameraError(""); setScanError(""); setResult(null);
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
      setScanError("You are offline. Reconnect to the internet, then scan again. No attendance was recorded.");
      cooldownRef.current = { payload, until: Date.now() + 3000 };
      return;
    }
    lockRef.current = true; setBusy(true); setScanError("");
    try {
      const res = await fetch("/api/attendance/session/scan", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ payload, requestId: crypto.randomUUID() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) throw new Error(json.error || "This QR could not be verified. Scan the current QR shown by HR.");
      setResult(json.data);
      cooldownRef.current = { payload, until: Date.now() + 6000 };
      stopScanner();
      await load();
      onChanged?.();
    } catch (e: any) {
      setScanError(e?.message || "This QR could not be verified. Scan the current QR shown by HR.");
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

  return (
    <div className="card overflow-hidden" id="scan-qr">
      <div className="bg-gradient-to-br from-[#075443] to-[#087A60] p-5 text-white sm:p-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold">
          <ScanLine className="h-3.5 w-3.5" /> ATTENDANCE QR SCANNER
        </p>
        <h3 className="mt-3 font-display text-xl font-extrabold tracking-tight sm:text-2xl">Scan the QR shown by HR</h3>
        <p className="mt-1 text-sm text-white/80">
          {data?.profile.name} · <span className="capitalize">{data?.profile.role}</span>
          {data?.profile.batch?.name ? ` · ${data.profile.batch.name}` : ""}
          {data?.profile.campus?.name ? ` · ${data.profile.campus.name}` : ""}
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-2xl bg-white/10 p-3"><LogIn className="mx-auto h-4 w-4 text-[#E5B94F]" /><p className="mt-1 font-bold">{fmtTime(today?.checkInAt)}</p><p className="text-xs text-white/75">Check-in</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><LogOut className="mx-auto h-4 w-4 text-[#E5B94F]" /><p className="mt-1 font-bold">{fmtTime(today?.checkOutAt)}</p><p className="text-xs text-white/75">Check-out</p></div>
          <div className="rounded-2xl bg-white/10 p-3"><Clock className="mx-auto h-4 w-4 text-[#E5B94F]" /><p className="mt-1 font-bold">{fmtWorked(today?.workedMinutes)}</p><p className="text-xs text-white/75">Duration</p></div>
        </div>
        <p className="mt-3 text-sm font-semibold">
          {complete ? "Today's attendance is complete." : today?.checkInAt ? "Checked in — scan again when you leave to check out." : "Not checked in yet — scan the HR QR when you arrive."}
          {today?.status ? <span className="ml-2 rounded-full bg-[#E5B94F] px-2.5 py-0.5 text-xs font-bold capitalize text-[#075443]">{today.status}</span> : null}
        </p>
      </div>

      <div className="space-y-4 p-5 sm:p-6">
        {loadError && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><span>{loadError}</span>
            <button type="button" onClick={() => void load()} className="ml-auto font-semibold underline">Retry</button>
          </div>
        )}
        {data && !data.eligibility.eligible && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#E5B94F]/50 bg-[#E5B94F]/12 p-4 text-sm text-[#6B4E08]" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" /><span>{data.eligibility.error}</span>
          </div>
        )}
        {!online && (
          <div className="rounded-2xl border border-border bg-[#DDEFE7] p-4 text-sm text-[#075443]" role="status">
            You are offline. Reconnect to the internet before scanning.
          </div>
        )}

        {result && (
          <div className={`rounded-[1.5rem] p-6 text-center ${result.action === "complete" ? "bg-[#DDEFE7] text-[#075443]" : "bg-[#087A60] text-white"}`} role="status">
            {result.action === "complete" ? <BadgeCheck className="mx-auto h-12 w-12" /> : <CheckCircle2 className="mx-auto h-12 w-12" />}
            <p className="mt-3 font-display text-2xl font-extrabold tracking-tight">
              {result.action === "check_in" ? "CHECK-IN SUCCESSFUL" : result.action === "check_out" ? "CHECK-OUT SUCCESSFUL" : "Attendance Complete"}
            </p>
            <p className="mt-1 text-sm opacity-90">{result.message}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm font-semibold">
              <span className="rounded-full bg-white/15 px-3 py-1.5">In {fmtTime(result.checkInAt)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1.5">Out {fmtTime(result.checkOutAt)}</span>
              <span className="rounded-full bg-white/15 px-3 py-1.5">{fmtWorked(result.workedMinutes)}</span>
              {result.confirmationRef && <span className="rounded-full bg-white/15 px-3 py-1.5">{result.confirmationRef}</span>}
            </div>
            <button type="button" onClick={() => setResult(null)} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 font-semibold"><X className="h-4 w-4" /> Done</button>
          </div>
        )}

        {scanError && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" /><span>{scanError}</span>
          </div>
        )}
        {cameraError && (
          <div className="flex items-start gap-3 rounded-2xl border border-[#C94C4C]/30 bg-[#C94C4C]/8 p-4 text-sm text-[#8F2D2D]" role="alert">
            <CameraOff className="mt-0.5 h-5 w-5 shrink-0" /><span>{cameraError}</span>
          </div>
        )}

        {scanning ? (
          <div>
            <div className="relative mx-auto aspect-[4/3] w-full max-w-lg overflow-hidden rounded-[1.5rem] bg-black">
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
              <button type="button" onClick={stopScanner} className="inline-flex items-center gap-2 rounded-xl bg-[#C94C4C] px-5 py-3 font-bold text-white"><CameraOff className="h-5 w-5" /> Stop Scanner</button>
              {cameras.length > 1 && (
                <button type="button" onClick={switchCamera} className="inline-flex items-center gap-2 rounded-xl bg-[#DDEFE7] px-4 py-3 font-semibold text-[#075443]"><SwitchCamera className="h-5 w-5" /> Switch Camera</button>
              )}
              {torchSupported && (
                <button type="button" onClick={() => void toggleTorch()} className="inline-flex items-center gap-2 rounded-xl bg-[#DDEFE7] px-4 py-3 font-semibold text-[#075443]">
                  {torchOn ? <FlashlightOff className="h-5 w-5" /> : <Flashlight className="h-5 w-5" />} Flashlight
                </button>
              )}
            </div>
          </div>
        ) : (
          !result && (
            <button type="button" disabled={starting || !online} onClick={() => void startScanner()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#087A60] px-6 py-4 font-display text-base font-bold text-white shadow transition hover:bg-[#075443] disabled:opacity-60">
              {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              {starting ? "Starting camera…" : complete ? "Scan QR Again" : today?.checkInAt ? "Scan QR to Check Out" : "Scan QR to Check In"}
            </button>
          )
        )}

        {data && (
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
            {[
              { label: "This month", value: `${data.monthly.percentage}%` },
              { label: "Present", value: data.monthly.present },
              { label: "Late", value: data.monthly.late },
              { label: "Absent", value: data.monthly.absent },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-[#EDF6F0] p-3">
                <p className="font-display text-lg font-extrabold text-[#075443]">{s.value}</p>
                <p className="text-xs text-muted">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {showHistory && data && (
          <div>
            <h4 className="inline-flex items-center gap-2 font-display text-sm font-bold text-primary"><History className="h-4 w-4 text-[#087A60]" /> Recent history</h4>
            {!data.history.length ? (
              <p className="mt-3 rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted">No attendance records yet. Scan the HR QR to create your first record.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.history.slice(0, 7).map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-bg/40 px-4 py-3 text-sm">
                    <span className="font-semibold text-primary">{new Date(h.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
                    <span className="text-muted">In {fmtTime(h.checkInAt)} · Out {fmtTime(h.checkOutAt)} · {fmtWorked(h.workedMinutes)}</span>
                    <span className="badge bg-[#DDEFE7] capitalize text-[#075443]">{h.status}</span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => void load()} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#087A60]"><RefreshCw className="h-4 w-4" /> Refresh</button>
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
