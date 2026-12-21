"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import jsQR from "jsqr";
import {
  AlertCircle, BadgeCheck, Building2, Camera, CameraOff, CheckCircle2, Clock, Flashlight,
  FlashlightOff, GraduationCap, IdCard, Layers, Loader2, LogIn, LogOut, QrCode, RefreshCw,
  ScanLine, ShieldCheck, SwitchCamera, Timer, UserCheck, X,
} from "@/components/icons";

/* ------------------------------------------------------------------ types */

type Label = string | { name?: string; code?: string; title?: string } | null | undefined;
type RecommendedAction = "check_in" | "check_out" | "complete";

type ScanPreview = {
  user: {
    name: string;
    userCode?: string;
    role: string;
    avatarUrl?: string;
    department?: Label;
    batch?: Label;
    bootcamp?: Label;
  };
  today: {
    date?: string;
    status?: string;
    checkInAt?: string | null;
    checkOutAt?: string | null;
    workedMinutes?: number | null;
  };
  recommendedAction: RecommendedAction;
  message?: string;
  /** Optional backend hints, honoured when present (e.g. too-early check-out). */
  canConfirm?: boolean;
  eligible?: boolean;
  checkoutTooEarly?: boolean;
  checkout?: { eligible?: boolean; eligibleAt?: string | null; message?: string } | null;
};

type ConfirmResult = {
  user: { name: string; userCode?: string; role: string; avatarUrl?: string };
  action: "check_in" | "check_out";
  status?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  workedMinutes?: number | null;
  at: string;
  message?: string;
};

type RecentScan = {
  id: string;
  name: string;
  userCode?: string;
  role?: string;
  avatarUrl?: string;
  action?: string;
  status?: string;
  at?: string;
  scannedBy?: string;
};

/* ---------------------------------------------------------------- helpers */

const KARACHI = "Asia/Karachi";

function labelOf(v: Label): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return v.name || v.title || v.code || "";
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
}

function fmtTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", { timeZone: KARACHI, hour: "numeric", minute: "2-digit", hour12: true });
}

function fmtDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { timeZone: KARACHI, day: "numeric", month: "short", year: "numeric" });
}

function fmtWorked(minutes?: number | null) {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function statusLabel(status?: string | null) {
  if (!status) return "Not marked yet";
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const ROLE_TONES: Record<string, string> = {
  student: "bg-[#08745B]/12 text-[#075B49]",
  staff: "bg-[#0879D5]/15 text-[#065E9E]",
  mentor: "bg-[#16A36A]/12 text-[#08745B]",
  hr: "bg-[#075B49]/10 text-[#075B49]",
};

function roleTone(role?: string) {
  return ROLE_TONES[(role || "").toLowerCase()] || "bg-[#E7F4ED] text-[#075B49]";
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || "Something went wrong. Please try again.");
  return json.data;
}

/** Recent-scan rows are normalised so old and new backend shapes both render. */
function normalizeRecent(item: any, index: number): RecentScan {
  const user = item?.user || item?.userId || {};
  return {
    id: String(item?._id || item?.id || `${user?.name || "scan"}-${index}`),
    name: user?.name || item?.name || "User",
    userCode: user?.userCode || item?.userCode || undefined,
    role: user?.role || item?.role || undefined,
    avatarUrl: user?.avatarUrl || user?.profile?.avatarUrl || item?.avatarUrl || undefined,
    action: item?.action || item?.result?.action || undefined,
    status: item?.status || item?.result?.status || undefined,
    at: item?.at || item?.result?.at || item?.consumedAt || item?.createdAt || undefined,
    scannedBy: item?.consumedBy?.name || item?.scannedBy?.name || item?.scannedBy || undefined,
  };
}

type TorchTrack = MediaStreamTrack & {
  getCapabilities?: () => MediaTrackCapabilities & { torch?: boolean };
};

/* -------------------------------------------------------------- component */

export function QrScannerPanel({ onConfirmed }: { onConfirmed?: () => void }) {
  const reduceMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** Locked while a preview is open, a confirm is pending, or success shows. */
  const lockRef = useRef(false);
  /** Same physical QR is ignored until this time (after cancel / error / success). */
  const cooldownRef = useRef<{ payload: string; until: number } | null>(null);
  const payloadRef = useRef("");
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanError, setScanError] = useState("");
  const [previewBusy, setPreviewBusy] = useState(false);
  const [preview, setPreview] = useState<ScanPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [success, setSuccess] = useState<ConfirmResult | null>(null);
  const [history, setHistory] = useState<RecentScan[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [manual, setManual] = useState("");

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/qr/scan", { credentials: "include" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        const items = json.data?.items || json.data || [];
        if (Array.isArray(items)) setHistory(items.map(normalizeRecent));
      }
    } catch { /* history is best-effort; scanner still works */ }
    setHistoryLoading(false);
  }, []);

  useEffect(() => { void loadHistory(); }, [loadHistory]);

  /* ------------------------------------------------------------ camera */

  const stopScanner = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  // Camera always stops when this panel unmounts (tab switch / page leave).
  useEffect(() => () => {
    stopScanner();
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
  }, [stopScanner]);

  const startScanner = useCallback(async (deviceId?: string) => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser does not support camera access. Please use a recent Chrome, Edge, Safari or Firefox over HTTPS (or localhost).");
      return;
    }
    setStarting(true);
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const video: MediaTrackConstraints = deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      } catch (e: any) {
        // Chosen camera vanished / constraints too strict: fall back to any camera.
        if (deviceId && (e?.name === "OverconstrainedError" || e?.name === "NotFoundError")) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } }, audio: false,
          });
        } else throw e;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      const track = stream.getVideoTracks()[0] as TorchTrack | undefined;
      setActiveDeviceId(track?.getSettings?.().deviceId || deviceId || "");
      const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      setTorchSupported(Boolean(caps?.torch));
      setTorchOn(false);
      setScanning(true);
      // Labels are only available after permission is granted.
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setCameras(devices.filter((d) => d.kind === "videoinput"));
    } catch (e: any) {
      const msg = e?.name === "NotAllowedError"
        ? "Camera permission was denied. Please allow camera access in your browser settings, then press Start Scanner again."
        : e?.name === "NotFoundError" ? "No camera was found on this device."
        : e?.name === "NotReadableError" ? "The camera is busy in another app. Please close that app and try again."
        : "Could not start the camera. Please check permissions and try again.";
      setCameraError(msg);
      stopScanner();
    } finally {
      setStarting(false);
    }
  }, [stopScanner]);

  const switchCamera = useCallback(() => {
    if (cameras.length < 2) return;
    const idx = cameras.findIndex((c) => c.deviceId === activeDeviceId);
    const next = cameras[(idx + 1) % cameras.length];
    void startScanner(next.deviceId);
  }, [cameras, activeDeviceId, startScanner]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0] as TorchTrack | undefined;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setCameraError("Flashlight is not available on this camera.");
    }
  }, [torchOn]);

  /* ------------------------------------------------------ scan / confirm */

  const submitPayload = useCallback(async (payload: string, force = false) => {
    if (lockRef.current) return;
    const cooldown = cooldownRef.current;
    if (!force && cooldown && cooldown.payload === payload && Date.now() < cooldown.until) return;
    lockRef.current = true;
    payloadRef.current = payload;
    setPreviewBusy(true);
    setScanError("");
    setConfirmError("");
    try {
      // Preview only — the backend records nothing until HR confirms.
      const data = (await postJson("/api/attendance/qr/scan", { payload })) as ScanPreview;
      setPreview(data);
    } catch (e: any) {
      setPreview(null);
      setScanError(e?.message || "This QR code could not be verified. Ask the user to refresh their QR and try again.");
      cooldownRef.current = { payload, until: Date.now() + 3500 };
      lockRef.current = false;
    } finally {
      setPreviewBusy(false);
    }
  }, []);

  // Decode camera frames only while scanning and not locked on a preview.
  useEffect(() => {
    if (!scanning) return;
    let raf = 0;
    let stopped = false;
    let lastDecode = 0;
    const loop = (now: number) => {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      if (lockRef.current || now - lastDecode < 80) return;
      lastDecode = now;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) return;
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
      if (code?.data) void submitPayload(code.data);
    };
    raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [scanning, submitPayload]);

  const closePreview = useCallback(() => {
    if (confirming) return;
    cooldownRef.current = { payload: payloadRef.current, until: Date.now() + 3000 };
    setPreview(null);
    setConfirmError("");
    lockRef.current = false;
  }, [confirming]);

  const dismissSuccess = useCallback(() => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    setSuccess(null);
    lockRef.current = false;
  }, []);

  const confirm = useCallback(async () => {
    if (!preview || confirming || preview.recommendedAction === "complete" || preview.checkoutTooEarly) return;
    setConfirming(true);
    setConfirmError("");
    try {
      const data = (await postJson("/api/attendance/qr/confirm", {
        payload: payloadRef.current,
        action: preview.recommendedAction,
      })) as ConfirmResult;
      cooldownRef.current = { payload: payloadRef.current, until: Date.now() + 5000 };
      setPreview(null);
      setSuccess(data);
      setHistory((prev) => [normalizeRecent({
        user: data.user, action: data.action, status: data.status, at: data.at,
      }, 0), ...prev].slice(0, 25));
      onConfirmed?.();
      void loadHistory();
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => {
        setSuccess(null);
        lockRef.current = false;
      }, 2500);
    } catch (e: any) {
      setConfirmError(e?.message || "Attendance could not be recorded. Please scan the QR again.");
    } finally {
      setConfirming(false);
    }
  }, [preview, confirming, onConfirmed, loadHistory]);

  const manualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manual.trim()) return;
    const value = manual.trim();
    setManual("");
    await submitPayload(value, true);
  };

  // Check-out too early: the preview still recommends check_out, so gate on
  // explicit backend hints when present, else on the not-ready message
  // ("Your checkout becomes available after completing … (at …).").
  const checkoutTooEarly = Boolean(
    preview?.recommendedAction === "check_out" &&
    (preview.checkoutTooEarly === true ||
      preview.checkout?.eligible === false ||
      (preview.message &&
        !/^ready/i.test(preview.message) &&
        /becomes available|not available|too early|remaining/i.test(preview.message)))
  );
  const canConfirm = Boolean(
    preview && preview.recommendedAction !== "complete" && !checkoutTooEarly &&
    preview.canConfirm !== false && preview.eligible !== false
  );
  const isCheckIn = preview?.recommendedAction === "check_in";

  /* ------------------------------------------------------------------ UI */

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <section className="card overflow-hidden" aria-label="Scan user QR">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#E7F4ED]/60 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><ScanLine className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Scan User QR</h3>
              <p className="text-xs text-muted">Students, staff and mentors show their QR. You confirm before anything is recorded.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${scanning ? "bg-[#16A36A]/12 text-[#16A36A]" : "bg-bg text-muted"}`} role="status">
            <span className={`h-1.5 w-1.5 rounded-full ${scanning ? "bg-[#16A36A] motion-safe:animate-pulse" : "bg-muted/50"}`} />
            {scanning ? "Camera active" : "Camera off"}
          </span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl border border-border bg-[#075B49] shadow-inner sm:aspect-[16/10]">
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label="Camera preview for QR scanning"
              className={`h-full w-full object-cover transition-opacity duration-300 ${scanning ? "opacity-100" : "opacity-0"}`}
            />

            {!scanning && !preview && !success && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#075B49] via-[#075B49] to-[#08745B] px-6 text-center text-white">
                <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/10 ring-1 ring-white/25">
                  <QrCode className="h-8 w-8 text-white/85" />
                </span>
                <p className="mt-4 font-display text-lg font-bold">Ready to scan</p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-white/75">
                  Press Start Scanner. The rear camera is used on phones; a webcam works on desktop.
                  The camera turns on only after your press and stops when you leave this tab.
                </p>
              </div>
            )}

            {scanning && !preview && !success && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
                <div className="relative h-[min(62vw,17rem)] w-[min(62vw,17rem)] rounded-[2rem] shadow-[0_0_0_9999px_rgba(0,61,50,0.45)]">
                  <span className="absolute left-0 top-0 h-10 w-10 rounded-tl-[2rem] border-l-4 border-t-4 border-white" />
                  <span className="absolute right-0 top-0 h-10 w-10 rounded-tr-[2rem] border-r-4 border-t-4 border-white" />
                  <span className="absolute bottom-0 left-0 h-10 w-10 rounded-bl-[2rem] border-b-4 border-l-4 border-white" />
                  <span className="absolute bottom-0 right-0 h-10 w-10 rounded-br-[2rem] border-b-4 border-r-4 border-white" />
                  {!reduceMotion && (
                    <motion.span
                      className="absolute left-4 right-4 h-0.5 rounded-full bg-[#08745B] shadow-[0_0_14px_rgba(6,78,59,0.95)]"
                      animate={{ top: ["10%", "88%", "10%"] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                    />
                  )}
                </div>
                <p className="mt-4 rounded-full bg-[#075B49]/70 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur">
                  Hold the user&apos;s QR inside the frame
                </p>
              </div>
            )}

            {previewBusy && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#075B49]/85 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur" role="status">
                <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> Checking QR…
              </div>
            )}

            {/* ------------------------- confirmation screen ------------------------- */}
            <AnimatePresence>
              {preview && (
                <motion.div
                  key="preview"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 overflow-y-auto bg-gradient-to-br from-[#075B49] via-[#08745B] to-[#08745B] p-4 text-white sm:p-6"
                  role="dialog"
                  aria-modal="false"
                  aria-label={`Confirm attendance for ${preview.user.name}`}
                >
                  <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
                      <BadgeCheck className="h-4 w-4 text-[#16A36A]" /> QR verified — please confirm
                    </p>
                    <div className="mt-3 flex items-center gap-4">
                      {preview.user.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={preview.user.avatarUrl} alt="" className="h-16 w-16 shrink-0 rounded-3xl object-cover ring-2 ring-white/40" />
                      ) : (
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-[#16A36A] to-[#08745B] font-display text-xl font-extrabold ring-2 ring-white/40">
                          {initials(preview.user.name)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-display text-2xl font-extrabold leading-tight">{preview.user.name}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className={`badge capitalize ${roleTone(preview.user.role)}`}>{preview.user.role}</span>
                          {preview.user.userCode && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
                              <IdCard className="h-3.5 w-3.5" /> {preview.user.userCode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {(labelOf(preview.user.bootcamp) || labelOf(preview.user.batch) || labelOf(preview.user.department)) && (
                      <dl className="mt-4 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                        {labelOf(preview.user.bootcamp) && (
                          <div className="rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
                            <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60"><GraduationCap className="h-3.5 w-3.5" /> Bootcamp</dt>
                            <dd className="mt-0.5 truncate font-semibold">{labelOf(preview.user.bootcamp)}</dd>
                          </div>
                        )}
                        {labelOf(preview.user.batch) && (
                          <div className="rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
                            <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60"><Layers className="h-3.5 w-3.5" /> Batch</dt>
                            <dd className="mt-0.5 truncate font-semibold">{labelOf(preview.user.batch)}</dd>
                          </div>
                        )}
                        {labelOf(preview.user.department) && (
                          <div className="rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
                            <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-white/60"><Building2 className="h-3.5 w-3.5" /> Department</dt>
                            <dd className="mt-0.5 truncate font-semibold">{labelOf(preview.user.department)}</dd>
                          </div>
                        )}
                      </dl>
                    )}

                    <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                      <div className="rounded-2xl bg-white px-3 py-2.5 text-[#075B49]">
                        <dt className="text-[10px] font-bold uppercase tracking-wide text-muted">Today</dt>
                        <dd className="mt-0.5 truncate font-bold capitalize">{statusLabel(preview.today?.status)}</dd>
                      </div>
                      <div className="rounded-2xl bg-white px-3 py-2.5 text-[#075B49]">
                        <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted"><LogIn className="h-3.5 w-3.5" /> Check-in</dt>
                        <dd className="mt-0.5 font-bold">{fmtTime(preview.today?.checkInAt)}</dd>
                      </div>
                      <div className="rounded-2xl bg-white px-3 py-2.5 text-[#075B49]">
                        <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted"><LogOut className="h-3.5 w-3.5" /> Check-out</dt>
                        <dd className="mt-0.5 font-bold">{fmtTime(preview.today?.checkOutAt)}</dd>
                      </div>
                      <div className="rounded-2xl bg-white px-3 py-2.5 text-[#075B49]">
                        <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted"><Timer className="h-3.5 w-3.5" /> Worked</dt>
                        <dd className="mt-0.5 font-bold">{fmtWorked(preview.today?.workedMinutes)}</dd>
                      </div>
                    </dl>

                    {preview.message && (
                      <p className="mt-3 rounded-2xl bg-white/10 px-3.5 py-2.5 text-sm text-white/90 ring-1 ring-white/15" role="status">
                        {preview.message}
                      </p>
                    )}
                    {confirmError && (
                      <p className="mt-3 flex items-start gap-2 rounded-2xl bg-[#DC4545]/25 px-3.5 py-2.5 text-sm font-medium text-white ring-1 ring-[#DC4545]/40" role="alert">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {confirmError}
                      </p>
                    )}

                    {canConfirm ? (
                      <>
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => void confirm()}
                            disabled={confirming}
                            aria-label={isCheckIn ? `Confirm check-in for ${preview.user.name}` : `Confirm check-out for ${preview.user.name}`}
                            className={`btn btn-lg flex-1 font-extrabold uppercase tracking-wide text-white shadow-lg disabled:opacity-60 ${isCheckIn ? "bg-[#16A36A] hover:bg-[#128a59]" : "bg-[#F5C45E] !text-[#075B49] hover:bg-[#d99a35]"}`}
                          >
                            {confirming
                              ? <><Loader2 className="h-5 w-5 motion-safe:animate-spin" /> Recording…</>
                              : isCheckIn
                                ? <><LogIn className="h-5 w-5" /> Confirm Check-In</>
                                : <><LogOut className="h-5 w-5" /> Confirm Check-Out</>}
                          </button>
                          <button
                            type="button"
                            onClick={closePreview}
                            disabled={confirming}
                            aria-label="Cancel and resume scanning"
                            className="btn btn-lg btn-outline-light disabled:opacity-60"
                          >
                            <X className="h-5 w-5" /> Cancel
                          </button>
                        </div>
                        <p className="mt-2.5 text-center text-[11px] text-white/65">Nothing is recorded until you press confirm.</p>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={closePreview}
                        aria-label="Close and scan the next user"
                        className="btn btn-lg btn-white mt-4 w-full font-extrabold uppercase tracking-wide"
                      >
                        <ScanLine className="h-5 w-5" /> Scan Next User
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ----------------------------- success screen ----------------------------- */}
            <AnimatePresence>
              {success && (
                <motion.div
                  key="success"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#075B49] via-[#0d4d33] to-[#16A36A] px-6 text-center text-white"
                  role="status"
                  aria-live="polite"
                >
                  <motion.span
                    initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18 }}
                    className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/40"
                  >
                    <CheckCircle2 className="h-11 w-11" />
                  </motion.span>
                  <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-white/75">
                    {success.action === "check_in" ? "Checked in" : "Checked out"}
                    {success.status ? ` · ${statusLabel(success.status)}` : ""}
                  </p>
                  <p className="mt-1 max-w-full truncate font-display text-3xl font-extrabold">{success.user.name}</p>
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-white/90">
                    <Clock className="h-4 w-4" /> {fmtTime(success.at)} · {fmtDate(success.at)} (Karachi)
                  </p>
                  {success.action === "check_out" && success.workedMinutes != null && (
                    <p className="mt-1 text-xs text-white/75">Worked {fmtWorked(success.workedMinutes)} today</p>
                  )}
                  {success.message && <p className="mt-2 max-w-sm text-xs text-white/80">{success.message}</p>}
                  <button type="button" onClick={dismissSuccess} className="btn btn-white mt-5" aria-label="Scan the next user now">
                    <ScanLine className="h-4 w-4" /> Scan Next
                  </button>
                  <p className="mt-2 text-[11px] text-white/60">Returning to scanner automatically…</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* controls */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!scanning ? (
              <button type="button" onClick={() => void startScanner()} disabled={starting} className="btn btn-primary" aria-label="Start QR scanner camera">
                {starting ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Camera className="h-4 w-4" />}
                {starting ? "Starting camera…" : "Start Scanner"}
              </button>
            ) : (
              <button type="button" onClick={stopScanner} className="btn btn-secondary" aria-label="Stop QR scanner camera">
                <CameraOff className="h-4 w-4" /> Stop Scanner
              </button>
            )}
            {scanning && cameras.length > 1 && (
              <>
                <button type="button" onClick={switchCamera} className="btn btn-secondary" aria-label="Switch camera">
                  <SwitchCamera className="h-4 w-4" /> Switch Camera
                </button>
                <label className="sr-only" htmlFor="qr-camera-select">Choose camera</label>
                <select
                  id="qr-camera-select"
                  className="input !w-auto max-w-[13rem] !py-2 text-sm"
                  value={activeDeviceId}
                  onChange={(e) => void startScanner(e.target.value)}
                >
                  {cameras.map((c, i) => (
                    <option key={c.deviceId || i} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>
                  ))}
                </select>
              </>
            )}
            {scanning && torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-pressed={torchOn}
                aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
                className={`btn ${torchOn ? "btn-accent" : "btn-secondary"}`}
              >
                {torchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
                Flashlight {torchOn ? "On" : "Off"}
              </button>
            )}
          </div>

          {cameraError && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-[#DC4545]/10 px-3.5 py-2.5 text-sm text-[#B42323]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {cameraError}
            </p>
          )}

          <AnimatePresence>
            {scanError && (
              <motion.div
                role="alert"
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 flex items-start gap-2 rounded-2xl border border-[#DC4545]/25 bg-[#DC4545]/[0.08] px-4 py-3 text-sm font-medium text-[#B42323]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="flex-1">{scanError}</span>
                <button type="button" onClick={() => setScanError("")} aria-label="Dismiss scan error" className="rounded-lg p-1 hover:bg-white/60">
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <details className="mt-4 rounded-2xl border border-border bg-bg/40 p-3.5 text-xs">
            <summary className="cursor-pointer font-semibold text-primary">Camera does not work? Verify a QR payload manually</summary>
            <form onSubmit={manualSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                className="input flex-1 font-mono text-xs"
                placeholder="smitqr.…"
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                aria-label="QR payload"
              />
              <button className="btn btn-secondary btn-sm" disabled={previewBusy || !manual.trim()}>Verify</button>
            </form>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              The payload goes through the same server checks and confirmation screen as a camera scan.
            </p>
          </details>

          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-[#E7F4ED]/70 p-3.5 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-royal" />
            <span>
              Each QR is a short-lived, one-time server code. Scanning only shows a preview — attendance is
              recorded when you press confirm, so a wrong scan can always be cancelled.
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------ recent scans ------------------------------ */}
      <section className="card overflow-hidden" aria-label="Recent QR scans">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile h-10 w-10 rounded-xl"><UserCheck className="h-5 w-5" /></span>
            <div>
              <h3 className="font-display text-[16px] font-bold text-primary">Recent scans</h3>
              <p className="text-xs text-muted">Latest confirmed QR check-ins and check-outs.</p>
            </div>
          </div>
          <button type="button" onClick={() => void loadHistory()} className="btn btn-ghost btn-sm" aria-label="Refresh recent scans">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
        <div className="p-5 sm:p-6">
          {historyLoading ? (
            <div className="grid gap-2 sm:grid-cols-2" aria-label="Loading recent scans">
              {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-[4.25rem] rounded-2xl" />)}
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
              No QR scans yet. Confirmed scans appear here with the user, action and time.
            </div>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 rounded-2xl border border-border bg-bg/40 px-3.5 py-3">
                  {h.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={h.avatarUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#075B49] to-[#08745B] text-xs font-extrabold text-white">
                      {initials(h.name)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-primary">{h.name}</p>
                    <p className="truncate text-xs capitalize text-muted">
                      {[h.role, h.userCode, h.scannedBy ? `by ${h.scannedBy}` : ""].filter(Boolean).join(" · ") || "QR scan"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`badge ${h.action === "check_out" ? "bg-[#F5C45E]/20 text-[#96600F]" : "bg-[#16A36A]/12 text-[#16A36A]"}`}>
                      {h.action === "check_out" ? "Check out" : "Check in"}
                    </span>
                    <p className="mt-1 text-[11px] font-medium text-muted">{fmtTime(h.at)} · {fmtDate(h.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
