"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import jsQR from "jsqr";
import {
  QrCode, X, Zap, ZapOff, SwitchCamera, CameraOff, Loader2, AlertCircle, ScanLine, ShieldCheck, RefreshCw,
} from "lucide-react";
import type { QrScanResult } from "@/components/QrAttendanceSuccess";

const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;
const DECODE_INTERVAL_MS = 140;
const SAME_CODE_COOLDOWN_MS = 4000;

/** Extract the token from HR's attendance QR (scan URL or raw token). */
export function extractQrToken(data: string): string | null {
  const raw = (data || "").trim();
  if (!raw) return null;
  if (TOKEN_RE.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const token = url.searchParams.get("token");
    if (token && TOKEN_RE.test(token)) return token;
  } catch { /* not a URL */ }
  const m = raw.match(/[?&]token=([A-Za-z0-9_-]{32,128})/);
  return m ? m[1] : null;
}

function cameraErrorMessage(e: any): string {
  const name = e?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Camera permission denied. Allow camera access in your browser settings and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "Camera unavailable. No camera was found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera unavailable. Another app is using the camera. Close it and try again.";
  }
  if (name === "AbortError") {
    return "Camera unavailable. The camera could not be started. Please try again.";
  }
  return "Camera unavailable. Check camera permissions and try again.";
}

export function StudentScannerModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (result: QrScanResult) => void;
}) {
  const reduce = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const lastDecodeRef = useRef(0);
  const lastHitRef = useRef<{ data: string; at: number } | null>(null);
  const startTokenRef = useRef(0);

  const [starting, setStarting] = useState(true);
  const [active, setActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [scanError, setScanError] = useState<"invalid" | "server" | "network" | "" >("");
  const [scanErrorText, setScanErrorText] = useState("");
  const [torchOn, setTorchOn] = useState(false);
  const [canTorch, setCanTorch] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceIndex, setDeviceIndex] = useState(0);
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  const stopStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    const stream = streamRef.current;
    if (stream) {
      try {
        const track = stream.getVideoTracks()[0];
        const caps: any = track?.getCapabilities?.() || {};
        if (caps.torch) void track.applyConstraints({ advanced: [{ torch: false }] } as any).catch(() => {});
      } catch { /* ignore */ }
      stream.getTracks().forEach((t) => t.stop());
    }
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setTorchOn(false);
    setCanTorch(false);
  }, []);

  const startCamera = useCallback(async (opts?: { deviceId?: string; facing?: "environment" | "user" }) => {
    const runId = ++startTokenRef.current;
    stopStream();
    setStarting(true);
    setCameraError("");
    setScanError("");
    setScanErrorText("");

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser does not support camera access. Open the portal in recent Chrome, Edge, Safari or Firefox over HTTPS.");
      setStarting(false);
      return;
    }

    const constraints: MediaTrackConstraints = opts?.deviceId
      ? { deviceId: { exact: opts.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: { ideal: opts?.facing ?? "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } };

    let stream: MediaStream | null = null;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
      } catch (e: any) {
        const name = e?.name || "";
        if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError" || name === "NotFoundError") {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw e;
        }
      }
      if (!mountedRef.current || runId !== startTokenRef.current) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        const cams = list.filter((d) => d.kind === "videoinput");
        if (mountedRef.current && runId === startTokenRef.current) setDevices(cams);
      } catch { /* enumerate is optional */ }
      const track = stream.getVideoTracks()[0];
      const caps: any = track?.getCapabilities?.() || {};
      if (mountedRef.current && runId === startTokenRef.current) {
        setCanTorch(!!caps.torch);
        setActive(true);
        setStarting(false);
      }
    } catch (e: any) {
      if (!mountedRef.current || runId !== startTokenRef.current) return;
      stopStream();
      setStarting(false);
      setCameraError(cameraErrorMessage(e));
    }
  }, [stopStream]);

  // Start the camera when the scanner opens; release it on close.
  useEffect(() => {
    mountedRef.current = true;
    busyRef.current = false;
    lastHitRef.current = null;
    void startCamera();
    return () => {
      mountedRef.current = false;
      startTokenRef.current++;
      stopStream();
    };
  }, [startCamera, stopStream]);

  // Lock page scroll and close on Escape while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const submitToken = useCallback(async (rawToken: string, rawData: string) => {
    busyRef.current = true;
    setSubmitting(true);
    setScanError("");
    setScanErrorText("");
    try {
      const res = await fetch("/api/attendance/qr-token/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({ token: rawToken }),
      });
      const json = await res.json().catch(() => null);
      if (!mountedRef.current) return;

      if (!res.ok || !json?.data) {
        setScanError("server");
        setScanErrorText(
          res.status === 401
            ? "Your session has ended. Sign in again, then scan the QR code."
            : json?.error || "Attendance could not be recorded. Please try again."
        );
        lastHitRef.current = { data: rawData, at: Date.now() };
        busyRef.current = false;
        setSubmitting(false);
        return;
      }
      // Success: close the camera immediately, then show the success screen.
      setSubmitting(false);
      stopStream();
      onSuccess(json.data as QrScanResult);
    } catch {
      if (!mountedRef.current) return;
      setScanError("network");
      setScanErrorText("Network connection error. Check your internet connection and try again.");
      lastHitRef.current = { data: rawData, at: Date.now() };
      busyRef.current = false;
      setSubmitting(false);
    }
  }, [onSuccess, stopStream]);

  // Decode QR frames while the camera preview is live.
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      const now = performance.now();
      if (!busyRef.current && now - lastDecodeRef.current >= DECODE_INTERVAL_MS) {
        lastDecodeRef.current = now;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const img = ctx.getImageData(0, 0, w, h);
            const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
            const data = code?.data?.trim();
            if (data) {
              const last = lastHitRef.current;
              const isDuplicate = !!last && last.data === data && Date.now() - last.at < SAME_CODE_COOLDOWN_MS;
              if (!isDuplicate) {
                const token = extractQrToken(data);
                if (token) {
                  lastHitRef.current = { data, at: Date.now() };
                  void submitToken(token, data);
                } else {
                  lastHitRef.current = { data, at: Date.now() };
                  setScanError("invalid");
                  setScanErrorText("Invalid QR code. Point the camera at the attendance QR displayed by HR.");
                }
              }
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [active, submitToken]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] } as any);
      setTorchOn(next);
    } catch {
      setCanTorch(false);
    }
  };

  const switchCamera = () => {
    if (busyRef.current) return;
    if (devices.length > 1) {
      const next = (deviceIndex + 1) % devices.length;
      setDeviceIndex(next);
      void startCamera({ deviceId: devices[next].deviceId });
    } else {
      const nextFacing = facing === "environment" ? "user" : "environment";
      setFacing(nextFacing);
      void startCamera({ facing: nextFacing });
    }
  };

  const showSwitch = devices.length > 1 || devices.length === 0;
  const canRetry = !!cameraError;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center bg-[#07152b]/90 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan attendance QR code"
    >
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#0B1F3A] text-white shadow-2xl sm:h-auto sm:max-h-[94vh] sm:rounded-[2rem]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1769E0] to-[#1256B8] text-white shadow-lg">
              <QrCode className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold text-white">Scan Attendance QR</p>
              <p className="truncate text-[11px] text-white/60">Point the rear camera at HR&apos;s screen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            aria-label="Close scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera viewfinder */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-black sm:aspect-square sm:flex-none">
          <video ref={videoRef} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`} />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* Scanning frame with corner indicators */}
          {active && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <div className="relative aspect-square w-[72%] max-w-[16.5rem]">
                <div className="absolute inset-0 rounded-[1.75rem] shadow-[0_0_0_9999px_rgba(7,21,43,0.55)] ring-1 ring-white/15" aria-hidden="true" />
                <span className="absolute left-0 top-0 h-9 w-9 rounded-tl-2xl border-l-4 border-t-4 border-[#4f9bff]" aria-hidden="true" />
                <span className="absolute right-0 top-0 h-9 w-9 rounded-tr-2xl border-r-4 border-t-4 border-[#4f9bff]" aria-hidden="true" />
                <span className="absolute bottom-0 left-0 h-9 w-9 rounded-bl-2xl border-b-4 border-l-4 border-[#4f9bff]" aria-hidden="true" />
                <span className="absolute bottom-0 right-0 h-9 w-9 rounded-br-2xl border-b-4 border-r-4 border-[#4f9bff]" aria-hidden="true" />
                {!reduce && !submitting && (
                  <motion.span
                    className="absolute inset-x-4 top-2 h-0.5 rounded-full bg-gradient-to-r from-transparent via-[#6fb0ff] to-transparent shadow-[0_0_14px_2px_rgba(79,155,255,0.8)]"
                    animate={{ y: ["0%", "calc(100% - 1rem)", "0%"] }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>
          )}

          {/* Starting camera */}
          {starting && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0B1F3A] text-white/80" role="status" aria-live="polite">
              <Loader2 className="h-8 w-8 animate-spin text-[#4f9bff]" />
              <p className="text-sm">Starting camera…</p>
              <p className="max-w-[16rem] text-center text-[11px] text-white/50">Allow camera access when your browser asks.</p>
            </div>
          )}

          {/* Camera error */}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0B1F3A] px-6 text-center" role="alert">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c94747]/20 text-[#ffb3b3]">
                <CameraOff className="h-7 w-7" />
              </span>
              <p className="font-display text-base font-bold text-white">Camera unavailable</p>
              <p className="max-w-xs text-xs leading-relaxed text-white/70">{cameraError}</p>
              <button type="button" onClick={() => void startCamera({ deviceId: devices[deviceIndex]?.deviceId, facing })} className="btn mt-1 bg-white text-[#0B1F3A] hover:bg-white/90">
                <RefreshCw className="h-4 w-4" /> Try again
              </button>
            </div>
          )}

          {/* Verifying overlay */}
          <AnimatePresence>
            {submitting && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07152b]/75 backdrop-blur-sm"
                role="status"
                aria-live="polite"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
                  <Loader2 className="h-7 w-7 animate-spin text-[#6fb0ff]" />
                </span>
                <p className="font-display text-base font-bold text-white">Verifying attendance…</p>
                <p className="text-[11px] text-white/60">Checking your enrollment, batch and shift on the server.</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Active hint chip */}
          {active && !submitting && !scanError && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#07152b]/75 px-3.5 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">
                <ScanLine className="h-3.5 w-3.5 text-[#6fb0ff]" /> Hold the QR code steady inside the frame
              </span>
            </div>
          )}
        </div>

        {/* Scan error banner */}
        <AnimatePresence>
          {scanError && scanErrorText && (
            <motion.div
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div role="alert" aria-live="assertive" className="mx-3 mt-3 flex items-start gap-2.5 rounded-2xl border border-[#ff9a9a]/25 bg-[#c94747]/20 px-3.5 py-3 text-left sm:mx-4">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ffb3b3]" />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold leading-snug text-white">{scanErrorText}</p>
                  <p className="mt-0.5 text-[11px] text-white/60">
                    {scanError === "network"
                      ? "No attendance was changed. Check your connection and scan again."
                      : "No attendance was changed. The scanner stays open for the next try."}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom controls */}
        <div className={`flex items-center justify-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] ${scanError ? "pt-3" : "pt-4"}`}>
          <button
            type="button"
            onClick={() => void toggleTorch()}
            disabled={!canTorch || !active || submitting}
            aria-pressed={torchOn}
            aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
            className={`flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:cursor-not-allowed disabled:opacity-35 ${torchOn ? "bg-[#e3a94f] text-[#0B1F3A]" : "bg-white/10 text-white hover:bg-white/20"}`}
          >
            {torchOn ? <Zap className="h-4.5 w-4.5" /> : <ZapOff className="h-4.5 w-4.5" />}
            {canTorch ? (torchOn ? "Light on" : "Flashlight") : "No flashlight"}
          </button>
          {showSwitch && (
            <button
              type="button"
              onClick={switchCamera}
              disabled={starting || submitting || !!cameraError}
              className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:cursor-not-allowed disabled:opacity-35"
              aria-label="Switch camera"
              title="Switch camera"
            >
              <SwitchCamera className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-[#0B1F3A] transition hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="h-4 w-4" /> Close
          </button>
        </div>

        <p className="flex items-center justify-center gap-1.5 px-4 pb-3.5 text-center text-[10.5px] text-white/45">
          <ShieldCheck className="h-3 w-3 shrink-0" /> The QR is checked and used only on the server. {canRetry ? "" : "No GPS is used for QR attendance."}
        </p>
      </motion.div>
    </div>
  );
}
